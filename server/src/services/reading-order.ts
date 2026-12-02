import type { CollectionSummary, ReadingOrder, ReadingTreeNode } from '@librarium/shared';
import { toReadingOrder } from '@librarium/shared/reading-order';
export { flatten, toMarkdown, markdownFilename } from '@librarium/shared/reading-order';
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

export async function readingOrder(sql: Sql, rootId: string): Promise<ReadingOrder> {
  return toReadingOrder(await readingTree(sql, rootId));
}
