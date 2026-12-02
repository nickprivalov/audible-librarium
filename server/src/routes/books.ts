import { Hono } from 'hono';
import { BookPatchBody } from '@librarium/shared';
import type { Deps } from '../app';
import { body, uuidParam } from '../lib/http';
import { bookFacets, getBook, listBooks, patchBook, type BookQuery } from '../services/books';
import { getCover } from '../services/covers';

const bool = (v: string | undefined) => (v === 'true' ? true : v === 'false' ? false : undefined);
const SORTS = ['title', 'series', 'author', 'purchased', 'released'] as const;

export function bookRoutes({ sql, config }: Deps) {
  const r = new Hono();

  r.get('/', async (c) => {
    const q = c.req.query();
    const sort = SORTS.find((s) => s === q.sort);
    const query: BookQuery = {
      q: q.q?.trim() || undefined,
      series: q.series || undefined,
      author: q.author || undefined,
      tag: q.tag || undefined,
      owned: bool(q.owned),
      finished: bool(q.finished),
      sort,
    };
    return c.json(await listBooks(sql, query));
  });

  r.get('/facets', async (c) => c.json(await bookFacets(sql)));

  r.get('/:id', async (c) => c.json(await getBook(sql, uuidParam(c, 'id'))));

  r.patch('/:id', async (c) => c.json(await patchBook(sql, uuidParam(c, 'id'), await body(c, BookPatchBody))));

  r.get('/:id/cover', async (c) => {
    const buf = await getCover(sql, config.dataDir, uuidParam(c, 'id'));
    return c.body(new Uint8Array(buf), 200, {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=604800',
    });
  });

  return r;
}
