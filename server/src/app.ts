import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { AudibleAccount } from './audible/account';
import type { AudibleGateway } from './audible/gateway';
import { authRoutes, requireSession } from './auth/session';
import type { Config } from './config';
import type { Sql } from './db/client';
import { HttpError } from './lib/http';
import { audibleRoutes } from './routes/audible';
import { bookRoutes } from './routes/books';
import { collectionRoutes } from './routes/collections';

export interface Deps {
  sql: Sql;
  config: Config;
  gateway: AudibleGateway;
  account: AudibleAccount;
}

export function createApp(opts: { sql: Sql; config: Config; gateway: AudibleGateway; log?: boolean }) {
  const deps: Deps = { ...opts, account: new AudibleAccount(opts.sql, opts.gateway, opts.config.appSecret) };
  const app = new Hono();
  if (opts.log) app.use('*', logger());

  const api = new Hono();
  api.get('/health', (c) => c.json({ ok: true }));
  api.route('/auth', authRoutes(opts.config));
  api.use('*', requireSession(opts.config));
  api.route('/audible', audibleRoutes(deps));
  api.route('/books', bookRoutes(deps));
  api.route('/collections', collectionRoutes(deps));
  api.all('*', (c) => c.json({ error: 'Not found' }, 404));

  app.route('/api', api);

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message, ...(err.details ? { details: err.details } : {}) }, err.status);
    }
    console.error(err);
    return c.json({ error: 'Internal server error' }, 500);
  });

  return { app, deps };
}
