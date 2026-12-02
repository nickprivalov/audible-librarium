import type {
  CollectionCreateBody,
  CollectionDetail,
  CollectionEntry,
  CollectionPatchBody,
  CollectionSummary,
  CollectionTreeNode,
  EntryCreateBody,
} from '@librarium/shared';
import type { Sql } from '../db/client';
import { HttpError, notFound } from '../lib/http';
import { getBookSummaries } from './books';

type Tx = Sql;
type CollectionRow = CollectionSummary & { bookCount: number };

const COLS = `c.id, c.name, c.description, c.is_ordered`;

async function assertCollection(sql: Tx, id: string) {
  const [r] = await sql`SELECT 1 FROM collections WHERE id = ${id}`;
  if (!r) throw notFound('Collection not found');
}

/** All collections as a forest. Roots: not referenced as a child. Roots by name; children by position. */
export async function collectionTree(sql: Sql): Promise<CollectionTreeNode[]> {
  const cols = await sql<CollectionRow[]>`
    SELECT ${sql.unsafe(COLS)},
      (SELECT count(*)::int FROM collection_entries e WHERE e.collection_id = c.id AND e.book_id IS NOT NULL) AS book_count
    FROM collections c ORDER BY lower(c.name)`;
  const links = await sql<{ collectionId: string; childCollectionId: string }[]>`
    SELECT collection_id, child_collection_id FROM collection_entries
    WHERE child_collection_id IS NOT NULL ORDER BY position`;
  const nodes = new Map<string, CollectionTreeNode>(cols.map((c) => [c.id, { ...c, children: [] }]));
  const childIds = new Set<string>();
  for (const l of links) {
    const parent = nodes.get(l.collectionId);
    const child = nodes.get(l.childCollectionId);
    if (parent && child) {
      parent.children.push(child);
      childIds.add(child.id);
    }
  }
  return cols.filter((c) => !childIds.has(c.id)).map((c) => nodes.get(c.id)!);
}

export async function createCollection(sql: Sql, b: CollectionCreateBody): Promise<CollectionSummary> {
  return sql.begin(async (tx) => {
    const [c] = await tx<CollectionSummary[]>`
      INSERT INTO collections ${tx({ name: b.name, description: b.description ?? '', isOrdered: b.isOrdered ?? true })}
      RETURNING id, name, description, is_ordered`;
    if (b.parentId) {
      await assertCollection(tx as unknown as Sql, b.parentId);
      await insertEntry(tx as unknown as Sql, b.parentId, { childCollectionId: c.id, note: b.note ?? '' });
    }
    return c;
  }) as Promise<CollectionSummary>;
}

export async function getCollection(sql: Sql, id: string): Promise<CollectionDetail> {
  const [c] = await sql<CollectionSummary[]>`SELECT ${sql.unsafe(COLS)} FROM collections c WHERE c.id = ${id}`;
  if (!c) throw notFound('Collection not found');
  const ancestors = await sql<{ id: string; name: string; depth: number }[]>`
    WITH RECURSIVE up AS (
      SELECT e.collection_id AS id, 1 AS depth FROM collection_entries e WHERE e.child_collection_id = ${id}
      UNION ALL
      SELECT e.collection_id, up.depth + 1 FROM collection_entries e JOIN up ON e.child_collection_id = up.id
      WHERE up.depth < 100
    )
    SELECT c.id, c.name, up.depth FROM up JOIN collections c ON c.id = up.id ORDER BY up.depth DESC`;
  return { ...c, ancestors: ancestors.map(({ id, name }) => ({ id, name })), entries: await listEntries(sql, id) };
}

export async function listEntries(sql: Sql, collectionId: string): Promise<CollectionEntry[]> {
  const rows = await sql<{ id: string; position: number; note: string; bookId: string | null; childCollectionId: string | null }[]>`
    SELECT id, position, note, book_id, child_collection_id FROM collection_entries
    WHERE collection_id = ${collectionId} ORDER BY position, created_at`;
  const books = await getBookSummaries(sql, rows.flatMap((r) => (r.bookId ? [r.bookId] : [])));
  const childIds = rows.flatMap((r) => (r.childCollectionId ? [r.childCollectionId] : []));
  const children = childIds.length
    ? await sql<CollectionRow[]>`
        SELECT ${sql.unsafe(COLS)},
          (SELECT count(*)::int FROM collection_entries e WHERE e.collection_id = c.id AND e.book_id IS NOT NULL) AS book_count
        FROM collections c WHERE c.id IN ${sql(childIds)}`
    : [];
  const childMap = new Map(children.map((c) => [c.id, c]));
  return rows.map((r) => ({
    id: r.id,
    position: r.position,
    note: r.note,
    book: r.bookId ? (books.get(r.bookId) ?? null) : null,
    collection: r.childCollectionId ? (childMap.get(r.childCollectionId) ?? null) : null,
  }));
}

export async function patchCollection(sql: Sql, id: string, b: CollectionPatchBody): Promise<CollectionDetail> {
  const set: Record<string, unknown> = {};
  if (b.name !== undefined) set.name = b.name;
  if (b.description !== undefined) set.description = b.description;
  if (b.isOrdered !== undefined) set.isOrdered = b.isOrdered;
  if (Object.keys(set).length) {
    const r = await sql`UPDATE collections SET ${sql(set)}, updated_at = now() WHERE id = ${id} RETURNING id`;
    if (!r.length) throw notFound('Collection not found');
  }
  return getCollection(sql, id);
}

/** Deletes the collection and its whole sub-collection subtree (books themselves are kept). */
export async function deleteCollection(sql: Sql, id: string) {
  const r = await sql`
    WITH RECURSIVE sub AS (
      SELECT ${id}::uuid AS id
      UNION
      SELECT e.child_collection_id FROM collection_entries e JOIN sub ON e.collection_id = sub.id
      WHERE e.child_collection_id IS NOT NULL
    )
    DELETE FROM collections WHERE id IN (SELECT id FROM sub) RETURNING id`;
  if (!r.length) throw notFound('Collection not found');
  return r.length;
}

/** Is `candidate` the collection itself or one of its descendants? */
async function isInSubtree(sql: Sql, rootId: string, candidate: string): Promise<boolean> {
  const [r] = await sql<{ hit: boolean }[]>`
    WITH RECURSIVE sub AS (
      SELECT ${rootId}::uuid AS id
      UNION
      SELECT e.child_collection_id FROM collection_entries e JOIN sub ON e.collection_id = sub.id
      WHERE e.child_collection_id IS NOT NULL
    )
    SELECT EXISTS (SELECT 1 FROM sub WHERE id = ${candidate}) AS hit`;
  return r.hit;
}

async function compact(sql: Sql, collectionId: string) {
  await sql`
    UPDATE collection_entries e SET position = o.rn - 1
    FROM (SELECT id, row_number() OVER (ORDER BY position, created_at) AS rn
          FROM collection_entries WHERE collection_id = ${collectionId}) o
    WHERE e.id = o.id AND e.position <> o.rn - 1`;
}

async function insertEntry(
  sql: Sql,
  collectionId: string,
  b: { bookId?: string; childCollectionId?: string; note?: string; position?: number },
): Promise<string> {
  const [{ n }] = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n FROM collection_entries WHERE collection_id = ${collectionId}`;
  const pos = b.position === undefined ? n : Math.min(b.position, n);
  await sql`UPDATE collection_entries SET position = position + 1
            WHERE collection_id = ${collectionId} AND position >= ${pos}`;
  const [r] = await sql<{ id: string }[]>`
    INSERT INTO collection_entries ${sql({
      collectionId,
      position: pos,
      bookId: b.bookId ?? null,
      childCollectionId: b.childCollectionId ?? null,
      note: b.note ?? '',
    })} RETURNING id`;
  return r.id;
}

export async function addEntry(sql: Sql, collectionId: string, b: EntryCreateBody): Promise<CollectionEntry[]> {
  await sql.begin(async (txRaw) => {
    const tx = txRaw as unknown as Sql;
    await assertCollection(tx, collectionId);
    await compact(tx, collectionId);
    if (b.bookId) {
      const [book] = await tx`SELECT 1 FROM books WHERE id = ${b.bookId}`;
      if (!book) throw notFound('Book not found');
      const [dup] = await tx`SELECT 1 FROM collection_entries WHERE collection_id = ${collectionId} AND book_id = ${b.bookId}`;
      if (dup) throw new HttpError(409, 'Book is already in this collection');
    } else if (b.childCollectionId) {
      await assertCollection(tx, b.childCollectionId);
      if (await isInSubtree(tx, b.childCollectionId, collectionId)) {
        throw new HttpError(422, 'A collection cannot contain itself or one of its ancestors');
      }
      // Move: detach from current parent first.
      const old = await tx<{ collectionId: string }[]>`
        DELETE FROM collection_entries WHERE child_collection_id = ${b.childCollectionId} RETURNING collection_id`;
      for (const o of old) await compact(tx, o.collectionId);
    }
    await insertEntry(tx, collectionId, b);
  });
  return listEntries(sql, collectionId);
}

export async function patchEntry(sql: Sql, collectionId: string, entryId: string, note: string) {
  const r = await sql`UPDATE collection_entries SET note = ${note}
                      WHERE id = ${entryId} AND collection_id = ${collectionId} RETURNING id`;
  if (!r.length) throw notFound('Entry not found');
  return listEntries(sql, collectionId);
}

/** Removes the entry. A removed sub-collection becomes a root collection (not deleted). */
export async function deleteEntry(sql: Sql, collectionId: string, entryId: string) {
  await sql.begin(async (txRaw) => {
    const tx = txRaw as unknown as Sql;
    const r = await tx`DELETE FROM collection_entries WHERE id = ${entryId} AND collection_id = ${collectionId} RETURNING id`;
    if (!r.length) throw notFound('Entry not found');
    await compact(tx, collectionId);
  });
  return listEntries(sql, collectionId);
}

/** entryIds must be an exact permutation of the collection's entries. */
export async function reorder(sql: Sql, collectionId: string, entryIds: string[]) {
  await sql.begin(async (txRaw) => {
    const tx = txRaw as unknown as Sql;
    await assertCollection(tx, collectionId);
    const cur = await tx<{ id: string }[]>`SELECT id FROM collection_entries WHERE collection_id = ${collectionId}`;
    const curSet = new Set(cur.map((r) => r.id));
    if (entryIds.length !== curSet.size || new Set(entryIds).size !== entryIds.length || !entryIds.every((id) => curSet.has(id))) {
      throw new HttpError(422, 'entryIds must list every entry of the collection exactly once');
    }
    if (entryIds.length) {
      await tx`
        UPDATE collection_entries e SET position = v.pos
        FROM (SELECT unnest(${entryIds}::uuid[]) AS id, generate_series(0, ${entryIds.length - 1}) AS pos) v
        WHERE e.id = v.id`;
    }
  });
  return listEntries(sql, collectionId);
}
