import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Sql } from '../db/client';
import { HttpError, notFound } from '../lib/http';

const inflight = new Map<string, Promise<Buffer>>();

/** Returns cover bytes, fetching + caching to <dataDir>/covers/<asin>.jpg on first request. */
export async function getCover(sql: Sql, dataDir: string, bookId: string): Promise<Buffer> {
  const [b] = await sql<{ asin: string; coverUrl: string | null }[]>`SELECT asin, cover_url FROM books WHERE id = ${bookId}`;
  if (!b) throw notFound('Book not found');
  if (!b.coverUrl) throw notFound('No cover');
  const dir = join(dataDir, 'covers');
  const file = join(dir, `${b.asin.replace(/[^A-Za-z0-9]/g, '')}.jpg`);
  try {
    return await readFile(file);
  } catch {
    /* not cached */
  }
  let p = inflight.get(file);
  if (!p) {
    p = (async () => {
      const res = await fetch(b.coverUrl!, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new HttpError(502, `Cover fetch failed: ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await mkdir(dir, { recursive: true });
      await writeFile(file, buf);
      return buf;
    })().finally(() => inflight.delete(file));
    inflight.set(file, p);
  }
  return p;
}
