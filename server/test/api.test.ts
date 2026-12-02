import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate';
import { makeItem, setup } from './helpers';

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  t = await setup();
});
afterAll(async () => {
  await t.sql.end();
});

describe('migrations', () => {
  it('are idempotent', async () => {
    expect(await migrate(t.sql)).toEqual([]);
  });
});

describe('auth', () => {
  it('rejects requests without session', async () => {
    const res = await t.app.request('/api/books');
    expect(res.status).toBe(401);
  });
  it('rejects wrong password', async () => {
    const res = await t.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'nope' }),
    });
    expect(res.status).toBe(401);
  });
  it('accepts session cookie', async () => {
    expect((await t.req('GET', '/books')).status).toBe(200);
    expect((await t.req('GET', '/auth/me')).data).toEqual({ authenticated: true });
  });
  it('health is public', async () => {
    expect((await t.app.request('/api/health')).status).toBe(200);
  });
});

describe('audible connect + sync', () => {
  it('connects and stores encrypted credentials', async () => {
    expect((await t.req('GET', '/audible/status')).data.connected).toBe(false);
    const fin = await t.connect();
    expect(fin.status).toBe(200);
    expect(fin.data.connected).toBe(true);
    expect(t.state.registeredWith).toBe('ANcodeXYZ123');
    const [row] = await t.sql`SELECT credentials_enc FROM audible_account`;
    expect(row.credentialsEnc).not.toContain('PRIVATE-KEY-SECRET');
  });

  it('finish without start fails', async () => {
    const r = await t.req('POST', '/audible/login/finish', { redirectUrl: 'https://www.amazon.com/ap/maplanding?openid.oa2.authorization_code=abcdefghijk' });
    expect(r.status).toBe(409);
  });

  it('syncs library, keeps user fields, unowns removed books', async () => {
    t.state.library = [
      makeItem('B00000000A', { title: 'Horus Rising', series: { name: 'The Horus Heresy', position: 1 } }),
      makeItem('B00000000B', { title: 'False Gods', series: { name: 'The Horus Heresy', position: 2 } }),
      makeItem('B00000000C', { title: 'Galaxy in Flames', series: { name: 'The Horus Heresy', position: 3 }, listeningStatus: { isFinished: true } }),
    ];
    t.state.positions = [{ asin: 'B00000000A', positionMs: 300 * 60_000, lastUpdatedAt: new Date() }];
    t.state.nextToken = 'tok-2';
    const s1 = await t.req('POST', '/audible/sync');
    expect(s1.status).toBe(200);
    expect(s1.data).toMatchObject({ total: 3, added: 3, updated: 0, removed: 0 });

    const books = (await t.req('GET', '/books?sort=series')).data;
    expect(books.map((b: any) => b.title)).toEqual(['Horus Rising', 'False Gods', 'Galaxy in Flames']);
    expect(books[0]).toMatchObject({ owned: true, percentComplete: 50, isFinished: false, hasCover: true });
    expect(books[2].isFinished).toBe(true);

    await t.req('PATCH', `/books/${books[0].id}`, { notes: 'Loken!', rating: 5, tags: ['heresy', 'heresy', ' loken '] });

    t.state.library = t.state.library.slice(0, 2);
    const s2 = await t.req('POST', '/audible/sync');
    expect(s2.data).toMatchObject({ total: 2, added: 0, updated: 2, removed: 1 });

    const b0 = (await t.req('GET', `/books/${books[0].id}`)).data;
    expect(b0).toMatchObject({ notes: 'Loken!', rating: 5, tags: ['heresy', 'loken'] });
    expect((await t.req('GET', `/books/${books[2].id}`)).data.owned).toBe(false);
    expect((await t.req('GET', '/audible/status')).data.lastSyncAt).not.toBeNull();
  });

  it('adds catalog placeholders and links on later purchase', async () => {
    t.state.catalog.set('B00000000D', makeItem('B00000000D', { title: 'Fulgrim' }));
    const miss = await t.req('POST', '/audible/placeholder', { asin: 'B0000000ZZ' });
    expect(miss.status).toBe(404);
    const p = await t.req('POST', '/audible/placeholder', { asin: 'b00000000d' });
    expect(p.status).toBe(201);
    expect(p.data).toMatchObject({ asin: 'B00000000D', owned: false, title: 'Fulgrim' });
    const again = await t.req('POST', '/audible/placeholder', { asin: 'B00000000D' });
    expect(again.data.id).toBe(p.data.id);

    const look = await t.req('GET', '/audible/catalog/B00000000D');
    expect(look.data.bookId).toBe(p.data.id);
    const search = await t.req('GET', '/audible/search?q=Fulg');
    expect(search.data[0].asin).toBe('B00000000D');

    t.state.library = [...t.state.library, makeItem('B00000000D', { title: 'Fulgrim' })];
    await t.req('POST', '/audible/sync');
    expect((await t.req('GET', `/books/${p.data.id}`)).data.owned).toBe(true);
  });
});

describe('books', () => {
  it('filters and facets', async () => {
    expect((await t.req('GET', '/books?q=horus')).data.length).toBeGreaterThan(0);
    expect((await t.req('GET', '/books?tag=loken')).data.map((b: any) => b.title)).toEqual(['Horus Rising']);
    expect((await t.req('GET', '/books?owned=false')).data.map((b: any) => b.title)).toEqual(['Galaxy in Flames']);
    expect((await t.req('GET', '/books?q=100%')).status).toBe(200);
    const f = (await t.req('GET', '/books/facets')).data;
    expect(f.series).toEqual(['The Horus Heresy']);
    expect(f.tags).toEqual(['heresy', 'loken']);
  });
  it('validates patch and ids', async () => {
    const [b] = (await t.req('GET', '/books')).data;
    expect((await t.req('PATCH', `/books/${b.id}`, { rating: 9 })).status).toBe(400);
    expect((await t.req('PATCH', `/books/${b.id}`, { title: 'x' })).status).toBe(400);
    expect((await t.req('GET', '/books/not-a-uuid')).status).toBe(404);
    expect((await t.req('GET', '/books/00000000-0000-0000-0000-000000000000')).status).toBe(404);
  });
});

describe('collections + reading order', () => {
  const ids: Record<string, string> = {};
  let hh: string;
  let opening: string;
  let side: string;

  beforeAll(async () => {
    for (const b of (await t.req('GET', '/books')).data) ids[b.title] = b.id;
  });

  it('creates nested collections', async () => {
    hh = (await t.req('POST', '/collections', { name: 'Horus Heresy' })).data.id;
    opening = (await t.req('POST', '/collections', { name: 'Opening Trilogy', parentId: hh, note: 'Start here' })).data.id;
    side = (await t.req('POST', '/collections', { name: 'Side stories', parentId: hh, isOrdered: false })).data.id;
    const tree = (await t.req('GET', '/collections/tree')).data;
    expect(tree).toHaveLength(1);
    expect(tree[0].children.map((c: any) => c.name)).toEqual(['Opening Trilogy', 'Side stories']);
  });

  it('adds, dedupes, reorders entries', async () => {
    for (const title of ['False Gods', 'Horus Rising', 'Galaxy in Flames']) {
      expect((await t.req('POST', `/collections/${opening}/entries`, { bookId: ids[title] })).status).toBe(201);
    }
    expect((await t.req('POST', `/collections/${opening}/entries`, { bookId: ids['Horus Rising'] })).status).toBe(409);
    const detail = (await t.req('GET', `/collections/${opening}`)).data;
    expect(detail.ancestors).toEqual([{ id: hh, name: 'Horus Heresy' }]);
    const byTitle = Object.fromEntries(detail.entries.map((e: any) => [e.book.title, e.id]));
    const order = ['Horus Rising', 'False Gods', 'Galaxy in Flames'].map((x) => byTitle[x]);
    const re = await t.req('PUT', `/collections/${opening}/order`, { entryIds: order });
    expect(re.data.map((e: any) => e.book.title)).toEqual(['Horus Rising', 'False Gods', 'Galaxy in Flames']);
    expect((await t.req('PUT', `/collections/${opening}/order`, { entryIds: order.slice(1) })).status).toBe(422);

    await t.req('PATCH', `/collections/${opening}/entries/${byTitle['False Gods']}`, { note: 'Davin moon' });
    await t.req('POST', `/collections/${side}/entries`, { bookId: ids['Fulgrim'] });
    await t.req('POST', `/collections/${hh}/entries`, { bookId: ids['Fulgrim'], position: 0 });
    const top = (await t.req('GET', `/collections/${hh}`)).data.entries;
    expect(top.map((e: any) => e.book?.title ?? e.collection.name)).toEqual(['Fulgrim', 'Opening Trilogy', 'Side stories']);

    const book = (await t.req('GET', `/books/${ids['Fulgrim']}`)).data;
    expect(book.collections.map((c: any) => c.name).sort()).toEqual(['Horus Heresy', 'Side stories']);
  });

  it('prevents cycles and supports moving sub-collections', async () => {
    expect((await t.req('POST', `/collections/${opening}/entries`, { childCollectionId: hh })).status).toBe(422);
    expect((await t.req('POST', `/collections/${opening}/entries`, { childCollectionId: opening })).status).toBe(422);
    // move Side stories under Opening Trilogy, then back
    expect((await t.req('POST', `/collections/${opening}/entries`, { childCollectionId: side })).status).toBe(201);
    let tree = (await t.req('GET', '/collections/tree')).data;
    expect(tree[0].children.map((c: any) => c.name)).toEqual(['Opening Trilogy']);
    expect(tree[0].children[0].children.map((c: any) => c.name)).toEqual(['Side stories']);
    await t.req('POST', `/collections/${hh}/entries`, { childCollectionId: side });
    tree = (await t.req('GET', '/collections/tree')).data;
    expect(tree[0].children.map((c: any) => c.name)).toEqual(['Opening Trilogy', 'Side stories']);
    expect((await t.req('GET', `/collections/${hh}`)).data.entries.map((e: any) => e.position)).toEqual([0, 1, 2]);
  });

  it('builds reading order, tree and markdown', async () => {
    const ro = (await t.req('GET', `/collections/${hh}/reading-order`)).data;
    const labels = ro.rows.map((r: any) => (r.kind === 'book' ? `${r.step} ${r.book.title}` : `# ${r.step ?? ''} ${r.collection.name}`));
    expect(labels).toEqual([
      '#  Horus Heresy',
      '1 Fulgrim',
      '# 2 Opening Trilogy',
      '2.1 Horus Rising',
      '2.2 False Gods',
      '2.3 Galaxy in Flames',
      '# 3 Side stories',
      '3.* Fulgrim',
    ]);
    expect(ro.totalBooks).toBe(5);
    expect(ro.finishedBooks).toBe(1);

    const tree = (await t.req('GET', `/collections/${hh}/reading-order?format=tree`)).data;
    expect(tree.children[1].kind).toBe('collection');
    expect(tree.children[1].note).toBe('Start here');

    const md = await t.req('GET', `/collections/${hh}/reading-order?format=md`);
    expect(md.headers.get('content-type')).toContain('text/markdown');
    expect(md.data).toContain('# Horus Heresy');
    expect(md.data).toContain('## 3. Side stories _(any order)_');
    expect(md.data).toContain('- [x] `2.3` **Galaxy in Flames**');
    expect(md.data).toContain('  > Davin moon');
  });

  it('removing a sub-collection entry makes it a root; deleting removes subtree', async () => {
    const entries = (await t.req('GET', `/collections/${hh}`)).data.entries;
    const sideEntry = entries.find((e: any) => e.collection?.id === side);
    await t.req('DELETE', `/collections/${hh}/entries/${sideEntry.id}`);
    expect((await t.req('GET', '/collections/tree')).data.map((c: any) => c.name)).toEqual(['Horus Heresy', 'Side stories']);
    expect((await t.req('DELETE', `/collections/${hh}`)).data.deleted).toBe(2);
    expect((await t.req('GET', '/collections/tree')).data.map((c: any) => c.name)).toEqual(['Side stories']);
    expect((await t.req('GET', `/books/${ids['Horus Rising']}`)).status).toBe(200);
  });

  it('disconnect deregisters and clears creds', async () => {
    const r = await t.req('DELETE', '/audible');
    expect(r.data.connected).toBe(false);
    expect(t.state.deregistered).toBe(true);
    expect((await t.req('POST', '/audible/sync')).status).toBe(409);
  });
});
