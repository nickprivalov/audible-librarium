// In-browser stand-in for the REST API (GitHub Pages demo). State lives in localStorage.
import type {
  Book,
  BookSummary,
  CatalogItem,
  CollectionDetail,
  CollectionEntry,
  CollectionSummary,
  CollectionTreeNode,
  ReadingTreeNode,
} from '@librarium/shared';
import { markdownFilename, toMarkdown, toReadingOrder, type CollectionTree } from '@librarium/shared/reading-order';
import { CATALOG_EXTRAS, SEED_BOOKS, SEED_COLLECTIONS, type SeedBook, type SeedCollection } from './demo-data';

const STORAGE_KEY = 'librarium.demo.v1';

type DemoBook = Omit<Book, 'collections'> & { hue: number };
interface DemoEntry {
  id: string;
  collectionId: string;
  position: number;
  bookId: string | null;
  childCollectionId: string | null;
  note: string;
  createdAt: number;
}
interface DemoState {
  version: 1;
  books: DemoBook[];
  collections: CollectionSummary[];
  entries: DemoEntry[];
}

export class DemoError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const notFound = (what = 'Not found') => new DemoError(404, what);

export interface DemoRequest {
  method: string;
  path: string; // without /api prefix and query
  query: Record<string, string>;
  body: unknown;
}
export interface DemoResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));

/** Stable uuid-shaped id from a key, so seed ids (and shared demo links) are identical for every visitor. */
export function stableId(key: string): string {
  let hex = '';
  for (let round = 0; hex.length < 32; round++) {
    let h = 0x811c9dc5 ^ round;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
    hex += (h >>> 0).toString(16).padStart(8, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function seedBook(s: SeedBook, owned = s.owned ?? true): DemoBook {
  return {
    id: stableId(`book:${s.asin}`),
    asin: s.asin,
    title: s.title,
    subtitle: null,
    authors: [s.author],
    narrators: [s.narrator],
    seriesName: s.series,
    seriesPosition: s.pos != null ? String(s.pos) : null,
    durationMinutes: s.minutes,
    hasCover: true,
    owned,
    percentComplete: s.finished ? 100 : (s.percent ?? null),
    isFinished: !!s.finished,
    rating: s.rating ?? null,
    tags: s.tags ?? [],
    isbns: [],
    releaseDate: s.released,
    purchaseDate: owned ? new Date(Date.parse(s.released) + 86400000 * 30).toISOString() : null,
    summary: s.summary ?? `<p>${s.series ? `${s.series}${s.pos ? `, book ${s.pos}` : ''}. ` : ''}Sample entry for the Librarium demo.</p>`,
    notes: s.notes ?? '',
    syncedAt: null,
    progressSyncedAt: null,
    hue: s.hue,
  };
}

export function seedState(): DemoState {
  const books = SEED_BOOKS.map((s) => seedBook(s));
  const byAsin = new Map(books.map((b) => [b.asin, b]));
  const state: DemoState = { version: 1, books, collections: [], entries: [] };
  let t = 0;
  const add = (c: SeedCollection, path = ''): string => {
    const key = `${path}/${c.name}`;
    const col: CollectionSummary = { id: stableId(`collection:${key}`), name: c.name, description: c.description ?? '', isOrdered: c.ordered };
    state.collections.push(col);
    c.items.forEach((item, position) => {
      const base = { id: stableId(`entry:${key}:${position}`), collectionId: col.id, position, createdAt: t++ };
      if (typeof item === 'string' || 'asin' in item) {
        const asin = typeof item === 'string' ? item : item.asin;
        const note = typeof item === 'string' ? '' : item.note;
        state.entries.push({ ...base, bookId: byAsin.get(asin)!.id, childCollectionId: null, note });
      } else {
        const childId = add(item, key);
        state.entries.push({ ...base, bookId: null, childCollectionId: childId, note: item.note ?? '' });
      }
    });
    return col.id;
  };
  SEED_COLLECTIONS.forEach((c) => add(c));
  return state;
}

// ---------- covers ----------
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    if ((cur + ' ' + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Generated square SVG cover (no external images in the demo). */
export function svgCover(title: string, author: string, hue: number, series: string | null): string {
  const lines = wrap(title, 13);
  const y0 = 150 - (lines.length - 1) * 19;
  const text = lines.map((l, i) => `<text x="150" y="${y0 + i * 38}">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,34%)"/><stop offset="1" stop-color="hsl(${hue},65%,10%)"/></linearGradient></defs>
<rect width="300" height="300" fill="url(#g)"/>
<rect x="12" y="12" width="276" height="276" fill="none" stroke="hsla(${hue},80%,80%,.35)" stroke-width="2"/>
<g font-family="Georgia,serif" font-weight="700" font-size="32" fill="#fff" text-anchor="middle">${text}</g>
<text x="150" y="262" font-family="Georgia,serif" font-size="17" fill="hsla(0,0%,100%,.8)" text-anchor="middle">${esc(author)}</text>
${series ? `<text x="150" y="44" font-family="Georgia,serif" font-size="13" letter-spacing="2" fill="hsla(0,0%,100%,.6)" text-anchor="middle">${esc(series.toUpperCase())}</text>` : ''}
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ---------- backend ----------
const SORTS: Record<string, (a: DemoBook, b: DemoBook) => number> = {
  title: (a, b) => a.title.localeCompare(b.title),
  series: (a, b) =>
    (a.seriesName ?? '￿').localeCompare(b.seriesName ?? '￿') ||
    Number(a.seriesPosition ?? 1e9) - Number(b.seriesPosition ?? 1e9) ||
    a.title.localeCompare(b.title),
  author: (a, b) => (a.authors[0] ?? '').localeCompare(b.authors[0] ?? '') || SORTS['series'](a, b),
  purchased: (a, b) => (b.purchaseDate ?? '').localeCompare(a.purchaseDate ?? '') || a.title.localeCompare(b.title),
  released: (a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || a.title.localeCompare(b.title),
};

export class DemoBackend {
  private state: DemoState;
  private coverCache = new Map<string, string>();

  constructor(private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = safeStorage()) {
    this.state = this.load();
    this.save(); // persist a fresh seed right away so reloads see the same state
  }

  private load(): DemoState {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as DemoState;
        if (s.version === 1) return s;
      }
    } catch {
      /* corrupted or unavailable: reseed */
    }
    return seedState();
  }

  private save() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* quota / private mode: keep in memory */
    }
  }

  reset() {
    try {
      this.storage?.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    this.state = seedState();
    this.coverCache.clear();
    this.save();
  }

  cover(bookId: string): string {
    let c = this.coverCache.get(bookId);
    if (!c) {
      const b = this.state.books.find((x) => x.id === bookId);
      c = b ? svgCover(b.title, b.authors[0] ?? '', b.hue, b.seriesName) : svgCover('?', '', 200, null);
      this.coverCache.set(bookId, c);
    }
    return c;
  }

  // ----- helpers -----
  private summary(b: DemoBook): BookSummary {
    const { id, asin, title, subtitle, authors, narrators, seriesName, seriesPosition, durationMinutes, hasCover, owned, percentComplete, isFinished, rating, tags } = b;
    return { id, asin, title, subtitle, authors, narrators, seriesName, seriesPosition, durationMinutes, hasCover, owned, percentComplete, isFinished, rating, tags };
  }
  private book(id: string): DemoBook {
    const b = this.state.books.find((x) => x.id === id);
    if (!b) throw notFound('Book not found');
    return b;
  }
  private collection(id: string): CollectionSummary {
    const c = this.state.collections.find((x) => x.id === id);
    if (!c) throw notFound('Collection not found');
    return c;
  }
  private entriesOf(collectionId: string) {
    return this.state.entries.filter((e) => e.collectionId === collectionId).sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
  }
  private compact(collectionId: string) {
    this.entriesOf(collectionId).forEach((e, i) => (e.position = i));
  }
  private bookCount(collectionId: string) {
    return this.state.entries.filter((e) => e.collectionId === collectionId && e.bookId).length;
  }
  private subtree(rootId: string): Set<string> {
    const out = new Set([rootId]);
    const walk = (id: string) =>
      this.state.entries.filter((e) => e.collectionId === id && e.childCollectionId).forEach((e) => {
        if (!out.has(e.childCollectionId!)) {
          out.add(e.childCollectionId!);
          walk(e.childCollectionId!);
        }
      });
    walk(rootId);
    return out;
  }
  private fullBook(b: DemoBook): Book {
    const { hue: _hue, ...rest } = b;
    const collections = this.state.entries
      .filter((e) => e.bookId === b.id)
      .map((e) => ({ collectionId: e.collectionId, name: this.collection(e.collectionId).name, entryId: e.id, note: e.note }))
      .sort((x, y) => x.name.localeCompare(y.name));
    return { ...rest, collections };
  }
  private entryView(e: DemoEntry): CollectionEntry {
    const child = e.childCollectionId ? this.collection(e.childCollectionId) : null;
    return {
      id: e.id,
      position: e.position,
      note: e.note,
      book: e.bookId ? this.summary(this.book(e.bookId)) : null,
      collection: child ? { ...child, bookCount: this.bookCount(child.id) } : null,
    };
  }
  private catalogItem(s: SeedBook | DemoBook): CatalogItem {
    const local = this.state.books.find((b) => b.asin === s.asin);
    const b = 'id' in s ? s : seedBook(s, false);
    return {
      asin: b.asin,
      title: b.title,
      subtitle: b.subtitle,
      authors: b.authors,
      narrators: b.narrators,
      seriesName: b.seriesName,
      seriesPosition: b.seriesPosition,
      durationMinutes: b.durationMinutes,
      coverUrl: svgCover(b.title, b.authors[0] ?? '', b.hue, b.seriesName),
      releaseDate: b.releaseDate,
      bookId: local?.id ?? null,
    };
  }
  private catalog(): (SeedBook | DemoBook)[] {
    const known = new Set(this.state.books.map((b) => b.asin));
    return [...this.state.books, ...CATALOG_EXTRAS.filter((c) => !known.has(c.asin))];
  }
  private readingTree(rootId: string, entryId: string | null = null, note = '', seen = new Set<string>()): CollectionTree {
    const c = this.collection(rootId);
    seen.add(rootId);
    return {
      kind: 'collection',
      entryId,
      note,
      collection: c,
      children: this.entriesOf(rootId).flatMap((e): ReadingTreeNode[] => {
        if (e.bookId) return [{ kind: 'book', entryId: e.id, note: e.note, book: this.summary(this.book(e.bookId)) }];
        if (seen.has(e.childCollectionId!)) return [];
        return [this.readingTree(e.childCollectionId!, e.id, e.note, seen)];
      }),
    };
  }
  private insertEntry(collectionId: string, e: { bookId?: string; childCollectionId?: string; note?: string; position?: number }) {
    const list = this.entriesOf(collectionId);
    const pos = e.position === undefined ? list.length : Math.max(0, Math.min(e.position, list.length));
    list.forEach((x) => {
      if (x.position >= pos) x.position++;
    });
    this.state.entries.push({
      id: uuid(),
      collectionId,
      position: pos,
      bookId: e.bookId ?? null,
      childCollectionId: e.childCollectionId ?? null,
      note: e.note ?? '',
      createdAt: Date.now(),
    });
  }

  // ----- request dispatch -----
  handle(req: DemoRequest): DemoResponse {
    const res = this.route(req);
    if (req.method !== 'GET') this.save();
    return res;
  }

  private route({ method, path, query, body }: DemoRequest): DemoResponse {
    const ok = (b: unknown, status = 200): DemoResponse => ({ status, body: b });
    const seg = path.split('/').filter(Boolean);
    const b = (body ?? {}) as Record<string, any>;
    const key = `${method} /${seg.map((s, i) => (i > 0 && /^[0-9a-f-]{36}$/i.test(s) ? ':id' : s)).join('/')}`;

    switch (key) {
      case 'GET /auth/me':
        return ok({ authenticated: true });
      case 'POST /auth/login':
      case 'POST /auth/logout':
        return ok({ ok: true });

      case 'GET /audible/status':
        return ok({ connected: false, locale: null, lastSyncAt: null });
      case 'GET /audible/search': {
        const q = (query['q'] ?? '').trim().toLowerCase();
        if (!q) throw new DemoError(400, 'q is required');
        return ok(this.catalog().filter((c) => `${c.title} ${'author' in c ? c.author : c.authors.join(' ')}`.toLowerCase().includes(q)).slice(0, 20).map((c) => this.catalogItem(c)));
      }
      case 'POST /audible/placeholder': {
        const asin = String(b['asin'] ?? '').toUpperCase();
        const existing = this.state.books.find((x) => x.asin === asin);
        if (existing) return ok(this.fullBook(existing), 201);
        const extra = CATALOG_EXTRAS.find((c) => c.asin === asin);
        if (!extra) throw notFound(`ASIN ${asin} not found in the demo catalog`);
        const nb = seedBook(extra, false);
        this.state.books.push(nb);
        return ok(this.fullBook(nb), 201);
      }
    }
    if (seg[0] === 'audible' && seg[1] === 'catalog' && method === 'GET') {
      const asin = (seg[2] ?? '').toUpperCase();
      const hit = this.catalog().find((c) => c.asin === asin);
      if (!hit) throw notFound(`ASIN ${asin} not found in the demo catalog`);
      return ok(this.catalogItem(hit));
    }
    if (seg[0] === 'audible') throw new DemoError(400, 'Audible connection is disabled in the demo. Run your own instance to sync a real library.');

    switch (key) {
      case 'GET /books': {
        const q = query['q']?.trim().toLowerCase();
        let list = this.state.books.filter((x) => {
          if (q && !`${x.title} ${x.subtitle ?? ''} ${x.seriesName ?? ''} ${x.authors.join(' ')} ${x.narrators.join(' ')} ${x.asin}`.toLowerCase().includes(q)) return false;
          if (query['series'] && x.seriesName !== query['series']) return false;
          if (query['author'] && !x.authors.includes(query['author'])) return false;
          if (query['tag'] && !x.tags.includes(query['tag'])) return false;
          if (query['owned'] && String(x.owned) !== query['owned']) return false;
          if (query['finished'] && String(x.isFinished) !== query['finished']) return false;
          return true;
        });
        list = [...list].sort(SORTS[query['sort'] ?? 'title'] ?? SORTS['title']);
        return ok(list.map((x) => this.summary(x)));
      }
      case 'GET /books/facets': {
        const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
        return ok({
          series: uniq(this.state.books.map((x) => x.seriesName)),
          authors: uniq(this.state.books.flatMap((x) => x.authors)),
          tags: uniq(this.state.books.flatMap((x) => x.tags)),
        });
      }
      case 'GET /books/:id':
        return ok(this.fullBook(this.book(seg[1])));
      case 'PATCH /books/:id': {
        const x = this.book(seg[1]);
        if (b['rating'] !== undefined && b['rating'] !== null && !(Number.isInteger(b['rating']) && b['rating'] >= 1 && b['rating'] <= 5)) {
          throw new DemoError(400, 'Validation failed');
        }
        if (b['notes'] !== undefined) x.notes = String(b['notes']);
        if (b['rating'] !== undefined) x.rating = b['rating'];
        if (Array.isArray(b['tags'])) x.tags = [...new Set((b['tags'] as string[]).map((t) => t.trim()).filter(Boolean))];
        return ok(this.fullBook(x));
      }

      case 'GET /collections/tree': {
        const childIds = new Set(this.state.entries.map((e) => e.childCollectionId).filter(Boolean));
        const node = (c: CollectionSummary): CollectionTreeNode => ({
          ...c,
          bookCount: this.bookCount(c.id),
          children: this.entriesOf(c.id).filter((e) => e.childCollectionId).map((e) => node(this.collection(e.childCollectionId!))),
        });
        return ok(
          this.state.collections
            .filter((c) => !childIds.has(c.id))
            .sort((x, y) => x.name.toLowerCase().localeCompare(y.name.toLowerCase()))
            .map(node),
        );
      }
      case 'POST /collections': {
        const name = String(b['name'] ?? '').trim();
        if (!name) throw new DemoError(400, 'Validation failed');
        const c: CollectionSummary = { id: uuid(), name, description: b['description'] ?? '', isOrdered: b['isOrdered'] ?? true };
        if (b['parentId']) this.collection(b['parentId']);
        this.state.collections.push(c);
        if (b['parentId']) this.insertEntry(b['parentId'], { childCollectionId: c.id, note: b['note'] });
        return ok(c, 201);
      }
      case 'GET /collections/:id':
        return ok(this.detail(seg[1]));
      case 'PATCH /collections/:id': {
        const c = this.collection(seg[1]);
        if (b['name'] !== undefined) c.name = String(b['name']).trim() || c.name;
        if (b['description'] !== undefined) c.description = b['description'];
        if (b['isOrdered'] !== undefined) c.isOrdered = !!b['isOrdered'];
        return ok(this.detail(c.id));
      }
      case 'DELETE /collections/:id': {
        this.collection(seg[1]);
        const doomed = this.subtree(seg[1]);
        this.state.collections = this.state.collections.filter((c) => !doomed.has(c.id));
        const parents = new Set(this.state.entries.filter((e) => e.childCollectionId && doomed.has(e.childCollectionId)).map((e) => e.collectionId));
        this.state.entries = this.state.entries.filter((e) => !doomed.has(e.collectionId) && !(e.childCollectionId && doomed.has(e.childCollectionId)));
        parents.forEach((p) => this.compact(p));
        return ok({ deleted: doomed.size });
      }
      case 'POST /collections/:id/entries': {
        const cid = seg[1];
        this.collection(cid);
        this.compact(cid);
        const hasBook = !!b['bookId'];
        if (hasBook === !!b['childCollectionId']) throw new DemoError(400, 'Provide exactly one of bookId or childCollectionId');
        if (hasBook) {
          this.book(b['bookId']);
          if (this.state.entries.some((e) => e.collectionId === cid && e.bookId === b['bookId'])) throw new DemoError(409, 'Book is already in this collection');
        } else {
          const child = b['childCollectionId'] as string;
          this.collection(child);
          if (this.subtree(child).has(cid)) throw new DemoError(422, 'A collection cannot contain itself or one of its ancestors');
          const old = this.state.entries.filter((e) => e.childCollectionId === child);
          this.state.entries = this.state.entries.filter((e) => e.childCollectionId !== child);
          old.forEach((o) => this.compact(o.collectionId));
        }
        this.insertEntry(cid, b);
        return ok(this.entriesOf(cid).map((e) => this.entryView(e)), 201);
      }
      case 'PATCH /collections/:id/entries/:id': {
        const e = this.state.entries.find((x) => x.id === seg[3] && x.collectionId === seg[1]);
        if (!e) throw notFound('Entry not found');
        e.note = String(b['note'] ?? '');
        return ok(this.entriesOf(seg[1]).map((x) => this.entryView(x)));
      }
      case 'DELETE /collections/:id/entries/:id': {
        const before = this.state.entries.length;
        this.state.entries = this.state.entries.filter((x) => !(x.id === seg[3] && x.collectionId === seg[1]));
        if (this.state.entries.length === before) throw notFound('Entry not found');
        this.compact(seg[1]);
        return ok(this.entriesOf(seg[1]).map((x) => this.entryView(x)));
      }
      case 'PUT /collections/:id/order': {
        const ids = (b['entryIds'] ?? []) as string[];
        const cur = this.entriesOf(seg[1]);
        if (ids.length !== cur.length || new Set(ids).size !== ids.length || !cur.every((e) => ids.includes(e.id))) {
          throw new DemoError(422, 'entryIds must list every entry of the collection exactly once');
        }
        cur.forEach((e) => (e.position = ids.indexOf(e.id)));
        return ok(this.entriesOf(seg[1]).map((x) => this.entryView(x)));
      }
      case 'GET /collections/:id/reading-order': {
        const tree = this.readingTree(seg[1]);
        if (query['format'] === 'tree') return ok(tree);
        const order = toReadingOrder(tree);
        if (query['format'] === 'md') {
          return { status: 200, body: toMarkdown(order), headers: { 'Content-Disposition': `attachment; filename="${markdownFilename(order)}"` } };
        }
        return ok(order);
      }
    }
    throw notFound();
  }

  private detail(id: string): CollectionDetail {
    const c = this.collection(id);
    const ancestors: { id: string; name: string }[] = [];
    let cur = id;
    for (let i = 0; i < 100; i++) {
      const parent = this.state.entries.find((e) => e.childCollectionId === cur);
      if (!parent) break;
      const p = this.collection(parent.collectionId);
      ancestors.unshift({ id: p.id, name: p.name });
      cur = p.id;
    }
    return { ...c, ancestors, entries: this.entriesOf(id).map((e) => this.entryView(e)) };
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Singleton used by the demo interceptor and cover resolver. */
export const demoBackend = new DemoBackend();
