import type { BookSummary, CollectionSummary, ReadingOrder, ReadingRow, ReadingTreeNode } from '@librarium/shared';
import type { Sql } from '../db/client';
import { notFound } from '../lib/http';
import { getBookSummaries } from './books';

type CollectionNode = Extract<ReadingTreeNode, { kind: 'collection' }>;

/** Loads the collection subtree (collections, entries, books) and nests it. */
export async function readingTree(sql: Sql, rootId: string): Promise<CollectionNode> {
  const cols = await sql<CollectionSummary[]>`
    WITH RECURSIVE sub AS (
      SELECT ${rootId}::uuid AS id
      UNION
      SELECT e.child_collection_id FROM collection_entries e JOIN sub ON e.collection_id = sub.id
      WHERE e.child_collection_id IS NOT NULL
    )
    SELECT c.id, c.name, c.description, c.is_ordered FROM collections c JOIN sub ON sub.id = c.id`;
  if (!cols.some((c) => c.id === rootId)) throw notFound('Collection not found');
  const entries = await sql<{ id: string; collectionId: string; bookId: string | null; childCollectionId: string | null; note: string }[]>`
    SELECT id, collection_id, book_id, child_collection_id, note FROM collection_entries
    WHERE collection_id IN ${sql(cols.map((c) => c.id))} ORDER BY position, created_at`;
  const books = await getBookSummaries(sql, entries.flatMap((e) => (e.bookId ? [e.bookId] : [])));
  const colMap = new Map(cols.map((c) => [c.id, c]));
  const byParent = new Map<string, (typeof entries)[number][]>();
  for (const e of entries) byParent.set(e.collectionId, [...(byParent.get(e.collectionId) ?? []), e]);

  const build = (c: CollectionSummary, entryId: string | null, note: string, seen: Set<string>): CollectionNode => ({
    kind: 'collection',
    entryId,
    note,
    collection: c,
    children: (byParent.get(c.id) ?? []).flatMap((e): ReadingTreeNode[] => {
      if (e.bookId) {
        const book = books.get(e.bookId);
        return book ? [{ kind: 'book', entryId: e.id, note: e.note, book }] : [];
      }
      const child = colMap.get(e.childCollectionId!);
      if (!child || seen.has(child.id)) return []; // defensive cycle guard
      return [build(child, e.id, e.note, new Set([...seen, child.id]))];
    }),
  });
  return build(colMap.get(rootId)!, null, '', new Set([rootId]));
}

/**
 * Depth-first flatten. Step labels are hierarchical: ordered children "1", "2", "2.1";
 * unordered children share the parent's prefix with "*" (e.g. "3.*") = any order.
 */
export function flatten(tree: CollectionNode): ReadingRow[] {
  const rows: ReadingRow[] = [];
  let seq = 0;
  const walk = (node: CollectionNode, depth: number, step: string | null) => {
    rows.push({ kind: 'section', depth, step, collection: node.collection, note: node.note });
    node.children.forEach((child, i) => {
      const own = node.collection.isOrdered ? String(i + 1) : '*';
      const childStep = step ? `${step}.${own}` : own;
      if (child.kind === 'book') {
        rows.push({ kind: 'book', depth: depth + 1, step: childStep, seq: ++seq, book: child.book, note: child.note });
      } else {
        walk(child, depth + 1, childStep);
      }
    });
  };
  walk(tree, 0, null);
  return rows;
}

export async function readingOrder(sql: Sql, rootId: string): Promise<ReadingOrder> {
  const tree = await readingTree(sql, rootId);
  const rows = flatten(tree);
  const bookRows = rows.filter((r): r is Extract<ReadingRow, { kind: 'book' }> => r.kind === 'book');
  return {
    tree,
    rows,
    totalBooks: bookRows.length,
    finishedBooks: bookRows.filter((r) => r.book.isFinished).length,
  };
}

const fmtDuration = (m: number | null) => (m == null ? '' : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`);

function bookLine(b: BookSummary): string {
  const parts = [`**${b.title}**`];
  if (b.subtitle) parts[0] += ` — _${b.subtitle}_`;
  if (b.authors.length) parts.push(b.authors.join(', '));
  if (b.seriesName) parts.push(`${b.seriesName}${b.seriesPosition ? ` #${b.seriesPosition}` : ''}`);
  if (b.durationMinutes != null) parts.push(fmtDuration(b.durationMinutes));
  if (!b.owned) parts.push('_not owned_');
  return parts.join(' · ');
}

const quote = (note: string, indent: string) =>
  note.trim() ? note.trim().split('\n').map((l) => `${indent}> ${l}`).join('\n') + '\n' : '';

export function toMarkdown(order: ReadingOrder): string {
  let md = '';
  for (const r of order.rows) {
    if (r.kind === 'section') {
      const level = '#'.repeat(Math.min(r.depth + 1, 6));
      const mode = r.collection.isOrdered ? '' : ' _(any order)_';
      md += `${md ? '\n' : ''}${level} ${r.step ? `${r.step}. ` : ''}${r.collection.name}${mode}\n\n`;
      if (r.depth === 0) md += `_${order.totalBooks} books · ${order.finishedBooks} finished_\n\n`;
      if (r.collection.description.trim()) md += `${r.collection.description.trim()}\n\n`;
      md += quote(r.note, '');
    } else {
      md += `- [${r.book.isFinished ? 'x' : ' '}] \`${r.step}\` ${bookLine(r.book)}\n${quote(r.note, '  ')}`;
    }
  }
  return md;
}
