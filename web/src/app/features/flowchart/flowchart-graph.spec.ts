import type { BookSummary } from '@librarium/shared';
import { buildElements, type CollectionNode } from './flowchart-graph';

const book = (id: string, over: Partial<BookSummary> = {}): BookSummary => ({
  id, asin: id.toUpperCase().padEnd(10, '0'), title: `Title ${id}`, subtitle: null, authors: [], narrators: [],
  seriesName: null, seriesPosition: null, durationMinutes: 60, hasCover: true, owned: true, percentComplete: null,
  isFinished: false, rating: null, tags: [], ...over,
});
const b = (id: string, over: Partial<BookSummary> = {}) => ({ kind: 'book' as const, entryId: `e${id}`, note: '', book: book(id, over) });
const col = (id: string, isOrdered: boolean, children: CollectionNode['children'], entryId: string | null = `ec${id}`): CollectionNode => ({
  kind: 'collection', entryId, note: '', collection: { id, name: `C${id}`, description: '', isOrdered }, children,
});

const edges = (els: ReturnType<typeof buildElements>) =>
  els.filter((e) => e.group === 'edges').map((e) => `${e.data['source']}>${e.data['target']}`);
const node = (els: ReturnType<typeof buildElements>, id: string) => els.find((e) => e.data.id === id)?.data;

describe('buildElements', () => {
  const cover = (id: string) => `/cover/${id}`;

  it('chains an ordered collection and nests nodes in a compound', () => {
    const els = buildElements(col('root', true, [b('1'), b('2'), b('3')], null), cover);
    expect(edges(els)).toEqual(['b:e1>b:e2', 'b:e2>b:e3']);
    expect(node(els, 'b:e2')).toMatchObject({ parent: 'c:root', step: '2', label: '2 · Title 2', cover: '/cover/2' });
    expect(node(els, 'c:root')).toMatchObject({ kind: 'collection', depth: 0, label: 'Croot', bookCount: 3 });
  });

  it('fans an unordered group in and out', () => {
    const tree = col('root', true, [b('1'), col('g', false, [b('2'), b('3')]), b('4')], null);
    const els = buildElements(tree, cover);
    expect(edges(els).sort()).toEqual(['b:e1>b:e2', 'b:e1>b:e3', 'b:e2>b:e4', 'b:e3>b:e4'].sort());
    expect(node(els, 'c:g')).toMatchObject({ parent: 'c:root', depth: 1, label: '2. Cg (any order)' });
    expect(node(els, 'b:e3')).toMatchObject({ step: '2.*', parent: 'c:g' });
  });

  it('uses a junction between two parallel groups', () => {
    const tree = col('root', true, [col('a', false, [b('1'), b('2')]), col('c', false, [b('3'), b('4')])], null);
    const els = buildElements(tree, cover);
    expect(els.filter((e) => e.data['kind'] === 'junction')).toHaveLength(1);
    expect(edges(els)).toHaveLength(4);
    expect(edges(els).every((e) => e.includes('j:0'))).toBe(true);
  });

  it('nests steps, flags finished/unowned, omits missing covers', () => {
    const tree = col('root', true, [col('s', true, [b('1', { isFinished: true }), b('2', { owned: false, hasCover: false })])], null);
    const els = buildElements(tree, cover);
    expect(node(els, 'b:e1')).toMatchObject({ step: '1.1', finished: true, label: '✓ 1.1 · Title 1' });
    expect(node(els, 'b:e2')).toMatchObject({ step: '1.2', owned: false });
    expect(node(els, 'b:e2')!['cover']).toBeUndefined();
    expect(edges(els)).toEqual(['b:e1>b:e2']);
  });

  it('keeps empty collections in the flow with a placeholder', () => {
    const tree = col('root', true, [b('1'), col('empty', true, []), b('2')], null);
    const els = buildElements(tree, cover);
    expect(node(els, 'x:empty')).toMatchObject({ kind: 'empty', parent: 'c:empty' });
    expect(edges(els)).toEqual(['b:e1>x:empty', 'x:empty>b:e2']);
  });

  it('never connects edges to compound nodes', () => {
    const tree = col('root', false, [col('a', true, [b('1'), col('b', false, [b('2'), b('3')])]), b('4')], null);
    const els = buildElements(tree, cover);
    for (const e of els.filter((x) => x.group === 'edges')) {
      expect(String(e.data['source']).startsWith('c:')).toBe(false);
      expect(String(e.data['target']).startsWith('c:')).toBe(false);
    }
  });
});
