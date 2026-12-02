import { Hono } from 'hono';
import { AudibleLoginFinishBody, AudibleLoginStartBody, PlaceholderBody } from '@librarium/shared';
import type { Deps } from '../app';
import { body, HttpError } from '../lib/http';
import { addPlaceholder, catalogLookup, catalogSearch, syncLibrary } from '../services/sync';
import { getBook } from '../services/books';

export function audibleRoutes({ sql, account, gateway }: Deps) {
  const r = new Hono();
  let syncing: Promise<unknown> | null = null;

  r.get('/status', async (c) => c.json(await account.status()));

  r.post('/login/start', async (c) => {
    const { locale } = await body(c, AudibleLoginStartBody);
    return c.json(await account.startLogin(locale));
  });

  r.post('/login/finish', async (c) => {
    const { redirectUrl } = await body(c, AudibleLoginFinishBody);
    return c.json(await account.finishLogin(redirectUrl));
  });

  r.delete('/', async (c) => {
    await account.disconnect();
    return c.json(await account.status());
  });

  r.post('/sync', async (c) => {
    if (syncing) throw new HttpError(409, 'A sync is already running');
    const p = syncLibrary(sql, account, gateway);
    syncing = p;
    try {
      return c.json(await p);
    } finally {
      syncing = null;
    }
  });

  r.get('/catalog/:asin', async (c) =>
    c.json(await catalogLookup(sql, account, gateway, c.req.param('asin').toUpperCase())),
  );

  r.get('/search', async (c) => {
    const q = c.req.query('q')?.trim();
    if (!q) throw new HttpError(400, 'q is required');
    return c.json(await catalogSearch(sql, account, gateway, q));
  });

  r.post('/placeholder', async (c) => {
    const { asin } = await body(c, PlaceholderBody);
    const id = await addPlaceholder(sql, account, gateway, asin);
    return c.json(await getBook(sql, id), 201);
  });

  return r;
}
