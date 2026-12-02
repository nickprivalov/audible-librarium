import type { Book, BookPatchBody, BookSummary } from '@librarium/shared';
import type { Sql } from '../db/client';
import { notFound } from '../lib/http';

/** Columns forming a BookSummary (b = books alias). */
export const SUMMARY_COLS = `b.id, b.asin, b.title, b.subtitle, b.authors, b.narrators, b.series_name, b.series_position,
  b.duration_minutes, (b.cover_url IS NOT NULL) AS has_cover, b.owned, b.percent_complete, b.is_finished, b.rating, b.tags`;

export interface BookQuery {
  q?: string;
  series?: string;
  author?: string;
  tag?: string;
  owned?: boolean;
  finished?: boolean;
  sort?: 'title' | 'series' | 'author' | 'purchased' | 'released';
}

const ORDER: Record<NonNullable<BookQuery['sort']>, string> = {
  title: 'b.title',
  series: 'b.series_name NULLS LAST, b.series_sort NULLS LAST, b.title',
  author: 'b.authors[1] NULLS LAST, b.series_name NULLS LAST, b.series_sort NULLS LAST, b.title',
  purchased: 'b.purchase_date DESC NULLS LAST, b.title',
  released: 'b.release_date DESC NULLS LAST, b.title',
};

export async function listBooks(sql: Sql, q: BookQuery = {}): Promise<BookSummary[]> {
  const like = q.q ? `%${q.q.replace(/[%_\\]/g, '\\$&')}%` : null;
  return sql<BookSummary[]>`
    SELECT ${sql.unsafe(SUMMARY_COLS)} FROM books b
    WHERE true
      ${like ? sql`AND (b.title ILIKE ${like} OR b.subtitle ILIKE ${like} OR b.series_name ILIKE ${like}
                     OR array_to_string(b.authors, ' ') ILIKE ${like} OR array_to_string(b.narrators, ' ') ILIKE ${like}
                     OR b.asin = ${q.q!.trim().toUpperCase()})` : sql``}
      ${q.series ? sql`AND b.series_name = ${q.series}` : sql``}
      ${q.author ? sql`AND ${q.author} = ANY (b.authors)` : sql``}
      ${q.tag ? sql`AND ${q.tag} = ANY (b.tags)` : sql``}
      ${q.owned !== undefined ? sql`AND b.owned = ${q.owned}` : sql``}
      ${q.finished !== undefined ? sql`AND b.is_finished = ${q.finished}` : sql``}
    ORDER BY ${sql.unsafe(ORDER[q.sort ?? 'title'])}`;
}

export async function bookFacets(sql: Sql) {
  const [series, authors, tags] = await Promise.all([
    sql<{ v: string }[]>`SELECT DISTINCT series_name AS v FROM books WHERE series_name IS NOT NULL ORDER BY 1`,
    sql<{ v: string }[]>`SELECT DISTINCT unnest(authors) AS v FROM books ORDER BY 1`,
    sql<{ v: string }[]>`SELECT DISTINCT unnest(tags) AS v FROM books ORDER BY 1`,
  ]);
  return { series: series.map((r) => r.v), authors: authors.map((r) => r.v), tags: tags.map((r) => r.v) };
}

export async function getBook(sql: Sql, id: string): Promise<Book> {
  const [row] = await sql<Omit<Book, 'collections'>[]>`
    SELECT ${sql.unsafe(SUMMARY_COLS)}, b.isbns, b.release_date::text AS release_date, b.purchase_date, b.summary,
           b.notes, b.synced_at, b.progress_synced_at
    FROM books b WHERE b.id = ${id}`;
  if (!row) throw notFound('Book not found');
  const collections = await sql<Book['collections']>`
    SELECT c.id AS collection_id, c.name, e.id AS entry_id, e.note
    FROM collection_entries e JOIN collections c ON c.id = e.collection_id
    WHERE e.book_id = ${id} ORDER BY c.name`;
  return { ...row, collections };
}

export async function getBookSummaries(sql: Sql, ids: string[]): Promise<Map<string, BookSummary>> {
  if (!ids.length) return new Map();
  const rows = await sql<BookSummary[]>`SELECT ${sql.unsafe(SUMMARY_COLS)} FROM books b WHERE b.id IN ${sql(ids)}`;
  return new Map(rows.map((r) => [r.id, r]));
}

export async function patchBook(sql: Sql, id: string, patch: BookPatchBody): Promise<Book> {
  const set: Record<string, unknown> = {};
  if (patch.notes !== undefined) set.notes = patch.notes;
  if (patch.rating !== undefined) set.rating = patch.rating;
  if (patch.tags !== undefined) set.tags = [...new Set(patch.tags.map((t) => t.trim()).filter(Boolean))];
  if (Object.keys(set).length) {
    const r = await sql`UPDATE books SET ${sql(set)}, updated_at = now() WHERE id = ${id} RETURNING id`;
    if (!r.length) throw notFound('Book not found');
  }
  return getBook(sql, id);
}

export async function bookIdsByAsin(sql: Sql, asins: string[]): Promise<Map<string, string>> {
  if (!asins.length) return new Map();
  const rows = await sql<{ id: string; asin: string }[]>`SELECT id, asin FROM books WHERE asin IN ${sql(asins)}`;
  return new Map(rows.map((r) => [r.asin, r.id]));
}
