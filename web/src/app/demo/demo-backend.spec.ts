import { DemoBackend, svgCover } from './demo-backend';

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe('DemoBackend', () => {
  let storage: ReturnType<typeof memoryStorage>;
  let be: DemoBackend;
  const call = (method: string, path: string, body?: unknown, query: Record<string, string> = {}) =>
    be.handle({ method, path, query, body }).body as any;
  const hh = () => call('GET', '/collections/tree').find((c: any) => c.name === 'Horus Heresy');

  beforeEach(() => {
    storage = memoryStorage();
    be = new DemoBackend(storage);
  });

  it('seeds a library and collection tree', () => {
    expect(call('GET', '/books').length).toBeGreaterThan(15);
    const tree = call('GET', '/collections/tree');
    expect(tree.map((c: any) => c.name)).toEqual(['Eisenhorn', 'Horus Heresy']);
    expect(hh().children.map((c: any) => c.name)).toEqual(['Opening Trilogy', 'Dark Angels', 'Prospero']);
  });

  it('builds the reading order with shared step labels', () => {
    const ro = call('GET', `/collections/${hh().id}/reading-order`);
    const steps = ro.rows.filter((r: any) => r.kind === 'book').map((r: any) => r.step);
    expect(steps.slice(0, 6)).toEqual(['1.1', '1.2', '1.3', '2', '3', '4.*']);
    expect(ro.finishedBooks).toBe(2);
    const md = be.handle({ method: 'GET', path: `/collections/${hh().id}/reading-order`, query: { format: 'md' }, body: null });
    expect(md.body).toContain('## 4. Dark Angels _(any order)_');
  });

  it('filters books and patches user fields', () => {
    expect(call('GET', '/books', undefined, { tag: 'dark-angels' }).length).toBe(2);
    expect(call('GET', '/books', undefined, { owned: 'false' }).map((b: any) => b.title)).toEqual(['Know No Fear']);
    const [b] = call('GET', '/books', undefined, { q: 'mechanicum' });
    const updated = call('PATCH', `/books/${b.id}`, { notes: 'Cog', rating: 4, tags: ['a', 'a', ' b '] });
    expect(updated).toMatchObject({ notes: 'Cog', rating: 4, tags: ['a', 'b'] });
    expect(() => call('PATCH', `/books/${b.id}`, { rating: 9 })).toThrow();
  });

  it('guards entries: duplicates, cycles, reorder permutations', () => {
    const root = hh();
    const opening = root.children[0];
    const detail = call('GET', `/collections/${opening.id}`);
    const bookId = detail.entries[0].book.id;
    expect(() => call('POST', `/collections/${opening.id}/entries`, { bookId })).toThrow(/already/);
    expect(() => call('POST', `/collections/${opening.id}/entries`, { childCollectionId: root.id })).toThrow(/ancestors/);
    const ids = detail.entries.map((e: any) => e.id).reverse();
    expect(call('PUT', `/collections/${opening.id}/order`, { entryIds: ids }).map((e: any) => e.id)).toEqual(ids);
    expect(() => call('PUT', `/collections/${opening.id}/order`, { entryIds: ids.slice(1) })).toThrow();
  });

  it('adds catalog placeholders', () => {
    const results = call('GET', '/audible/search', undefined, { q: 'outcast' });
    expect(results[0]).toMatchObject({ title: 'The Outcast Dead', bookId: null });
    const book = call('POST', '/audible/placeholder', { asin: results[0].asin });
    expect(book.owned).toBe(false);
    expect(call('GET', `/audible/catalog/${results[0].asin}`).bookId).toBe(book.id);
    expect(() => call('POST', '/audible/sync')).toThrow(/disabled in the demo/);
  });

  it('persists to storage and resets to seed', () => {
    const c = call('POST', '/collections', { name: 'Gaunt\'s Ghosts' });
    expect(new DemoBackend(storage).handle({ method: 'GET', path: `/collections/${c.id}`, query: {}, body: null }).body).toMatchObject({ name: "Gaunt's Ghosts" });
    be.reset();
    expect(call('GET', '/collections/tree')).toHaveLength(2);
    expect(storage.getItem('librarium.demo.v1')).not.toContain("Gaunt's Ghosts");
  });

  it('uses identical seed ids for every visitor (shareable links)', () => {
    const other = new DemoBackend(memoryStorage());
    const ids = (x: DemoBackend) => (x.handle({ method: 'GET', path: '/collections/tree', query: {}, body: null }).body as any[]).map((c) => c.id);
    expect(ids(other)).toEqual(ids(be));
    expect(ids(be)[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('deletes collection subtrees', () => {
    const root = hh();
    expect(call('DELETE', `/collections/${root.id}`).deleted).toBe(4);
    expect(call('GET', '/collections/tree').map((c: any) => c.name)).toEqual(['Eisenhorn']);
  });

  it('generates SVG data-URI covers', () => {
    const uri = svgCover('The Flight of the Eisenstein', 'James Swallow', 280, 'The Horus Heresy');
    expect(uri.startsWith('data:image/svg+xml')).toBe(true);
    expect(decodeURIComponent(uri)).toContain('Eisenstein');
  });
});
