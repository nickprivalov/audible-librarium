import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createApp } from './app';
import { realGateway } from './audible/gateway';
import { loadConfig } from './config';
import { createDb } from './db/client';
import { migrate } from './db/migrate';

const config = loadConfig();
const sql = createDb(config.databaseUrl);

const ran = await migrate(sql);
if (ran.length) console.log(`Migrations applied: ${ran.join(', ')}`);

const { app } = createApp({ sql, config, gateway: realGateway, log: true });

// Production: serve the Angular build; unknown non-API paths fall back to index.html (SPA routing).
if (config.webDist && existsSync(join(config.webDist, 'index.html'))) {
  const root = relative(process.cwd(), config.webDist) || '.';
  const indexHtml = readFileSync(join(config.webDist, 'index.html'), 'utf8');
  app.use('/*', serveStatic({ root }));
  app.get('*', (c) => c.html(indexHtml));
  console.log(`Serving web app from ${config.webDist}`);
}

const server = serve({ fetch: app.fetch, port: config.port }, (i) =>
  console.log(`Audible Librarium API listening on http://localhost:${i.port}`),
);

const shutdown = async () => {
  server.close();
  await sql.end({ timeout: 5 });
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
