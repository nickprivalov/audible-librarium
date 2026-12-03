// End-to-end smoke test: real server bundle + built web app + Postgres, fake library data.
// Prereqs: `npm run build`, a Postgres DB at E2E_DATABASE_URL (will be WIPED), Playwright + Chromium.
// Run: npm run e2e
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import postgres from 'postgres';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = resolve(import.meta.dirname, '..');
const DB_URL = process.env.E2E_DATABASE_URL ?? 'postgres://librarium:librarium@localhost:5432/librarium_e2e';
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;
const DATA_DIR = join(ROOT, 'test-results', 'e2e-data');
const SHOTS = join(ROOT, 'test-results', 'screenshots');
const PASSWORD = 'e2e-password';
const WEB_DIST = join(ROOT, 'web', 'dist', 'web', 'browser');

for (const p of [join(ROOT, 'server', 'dist', 'index.js'), join(WEB_DIST, 'index.html')]) {
  if (!existsSync(p)) throw new Error(`Missing ${p} — run \`npm run build\` first.`);
}

const BOOKS = [
  ['E2E0000001', 'Horus Rising', 'Dan Abnett', 1, { finished: true }],
  ['E2E0000002', 'False Gods', 'Graham McNeill', 2, { percent: 64 }],
  ['E2E0000003', 'Galaxy in Flames', 'Ben Counter', 3, {}],
  ['E2E0000004', 'The Flight of the Eisenstein', 'James Swallow', 4, {}],
  ['E2E0000005', 'Fulgrim', 'Graham McNeill', 5, {}],
  ['E2E0000006', 'Descent of Angels', 'Mitchel Scanlon', 6, {}],
  ['E2E0000007', 'Legion', 'Dan Abnett', 7, { unowned: true }],
  ['E2E0000011', 'Fallen Angels', 'Mike Lee', 11, {}],
];
const HUES = [190, 25, 210, 280, 330, 140, 0, 160];

const log = (...a) => console.log('▸', ...a);

async function seed(page) {
  const sql = postgres(DB_URL, { onnotice: () => {} });
  await sql.unsafe('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await sql.end();
  rmSync(DATA_DIR, { recursive: true, force: true });
  mkdirSync(join(DATA_DIR, 'covers'), { recursive: true });
  // Fake covers, pre-cached so the server never hits Amazon.
  for (const [i, [asin, title]] of BOOKS.entries()) {
    await page.setContent(`<div style="width:500px;height:500px;display:grid;place-items:center;font:700 44px Georgia;color:#fff;
      text-align:center;padding:40px;box-sizing:border-box;background:linear-gradient(135deg,hsl(${HUES[i]} 60% 30%),hsl(${HUES[i]} 70% 12%))">${title}</div>`);
    writeFileSync(join(DATA_DIR, 'covers', `${asin}.jpg`), await page.locator('div').screenshot({ type: 'jpeg', quality: 80 }));
  }
}

async function insertBooks() {
  const sql = postgres(DB_URL, { onnotice: () => {} });
  for (const [asin, title, author, pos, o] of BOOKS) {
    await sql`INSERT INTO books (asin, title, authors, narrators, series_name, series_position, series_sort, duration_minutes,
                cover_url, owned, is_finished, percent_complete, summary)
              VALUES (${asin}, ${title}, ${[author]}, ${['Toby Longworth']}, 'The Horus Heresy', ${String(pos)}, ${pos},
                ${500 + pos * 37}, 'http://cover.invalid/x.jpg', ${!o.unowned}, ${!!o.finished},
                ${o.finished ? 100 : (o.percent ?? null)}, ${`<p>Book ${pos} of the Horus Heresy.</p>`})`;
  }
  await sql.end();
}

function startServer() {
  const proc = spawn(process.execPath, ['server/dist/index.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATABASE_URL: DB_URL,
      APP_PASSWORD: PASSWORD,
      APP_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
      PORT: String(PORT),
      DATA_DIR,
      WEB_DIST,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  proc.stdout.on('data', (d) => (out += d));
  proc.stderr.on('data', (d) => (out += d));
  return {
    proc,
    output: () => out,
    ready: (async () => {
      for (let i = 0; i < 100; i++) {
        try {
          if ((await fetch(`${BASE}/api/health`)).ok) return;
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error(`Server did not start:\n${out}`);
    })(),
  };
}

const browser = await chromium.launch();
const server = { proc: null };
let ok = false;
try {
  mkdirSync(SHOTS, { recursive: true });
  const scratch = await browser.newPage();
  await seed(scratch);
  await scratch.close();

  const srv = startServer();
  server.proc = srv.proc;
  await srv.ready; // runs migrations
  await insertBooks();
  log('server up, data seeded');

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  // Offline-safe: external hosts (Google Fonts, Amazon) are aborted.
  await ctx.route((url) => url.hostname !== 'localhost', (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // --- login ---
  await page.goto(BASE);
  await page.waitForURL('**/login');
  await page.fill('input[type=password]', 'wrong');
  await page.click('button[type=submit]');
  await page.getByText('Wrong password').waitFor();
  await page.fill('input[type=password]', PASSWORD);
  await page.click('button[type=submit]');
  await page.waitForURL('**/library');
  log('login ok');

  // --- library ---
  await page.locator('tr.mat-mdc-row').first().waitFor();
  assert.equal(await page.locator('tr.mat-mdc-row').count(), BOOKS.length);
  await page.screenshot({ path: join(SHOTS, '01-library.png') });

  // --- book detail: rating, tag, notes autosave ---
  await page.getByText('Horus Rising', { exact: true }).click();
  await page.waitForURL('**/books/**');
  await page.locator('app-star-rating button').nth(4).click();
  await page.fill('input[placeholder="Add tag…"]', 'loken');
  await page.keyboard.press('Enter');
  await page.locator('textarea').fill('The galaxy burns. Start here.');
  await page.getByText('saved', { exact: true }).waitFor();
  await page.reload();
  assert.equal(await page.locator('textarea').inputValue(), 'The galaxy burns. Start here.');
  await page.locator('mat-chip-row', { hasText: 'loken' }).waitFor();
  await page.screenshot({ path: join(SHOTS, '02-book-detail.png') });
  log('book detail ok');

  // --- collections via UI ---
  await page.locator('button[mattooltip="New collection"], button:has(mat-icon:text("add"))').first().click();
  await page.getByLabel('Name').fill('Horus Heresy');
  await page.getByLabel('Description').fill('My path through the Heresy.');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForURL('**/collections/**');
  const hhId = page.url().split('/').pop();

  await page.getByRole('button', { name: 'Sub-collection' }).click();
  await page.getByLabel('Name').fill('Opening Trilogy');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.locator('.entry', { hasText: 'Opening Trilogy' }).waitFor();
  await page.locator('.entry a.title', { hasText: 'Opening Trilogy' }).click();
  await page.waitForURL((u) => !u.pathname.endsWith(hhId));
  const openingId = page.url().split('/').pop();

  await page.getByRole('button', { name: 'Add books' }).click();
  await page.getByLabel('Title, author, series…').fill('Horus');
  await page.locator('.item', { hasText: 'Horus Rising' }).getByRole('button', { name: 'Add' }).click();
  await page.locator('.item', { hasText: 'Horus Rising' }).locator('mat-icon', { hasText: 'check' }).waitFor();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.locator('.entry', { hasText: 'Horus Rising' }).waitFor();
  log('collection UI ok');

  // --- bulk the rest via API (same session cookie) ---
  const api = async (method, path, data) => {
    const r = await page.request.fetch(`${BASE}/api${path}`, { method, data });
    assert.ok(r.ok(), `${method} ${path} → ${r.status()} ${await r.text()}`);
    return r.json();
  };
  const books = Object.fromEntries((await api('GET', '/books')).map((b) => [b.title, b.id]));
  await api('POST', `/collections/${openingId}/entries`, { bookId: books['False Gods'], note: 'Davin: the fall begins' });
  await api('POST', `/collections/${openingId}/entries`, { bookId: books['Galaxy in Flames'] });
  await api('POST', `/collections/${hhId}/entries`, { bookId: books['The Flight of the Eisenstein'] });
  await api('POST', `/collections/${hhId}/entries`, { bookId: books['Fulgrim'] });
  const da = await api('POST', '/collections', { name: 'Dark Angels', parentId: hhId, isOrdered: false, note: 'Read in either order' });
  await api('POST', `/collections/${da.id}/entries`, { bookId: books['Descent of Angels'] });
  await api('POST', `/collections/${da.id}/entries`, { bookId: books['Fallen Angels'] });
  await api('POST', `/collections/${hhId}/entries`, { bookId: books['Legion'], note: 'Not owned yet' });

  // --- drag reorder in UI: move Fulgrim above Flight of the Eisenstein ---
  await page.goto(`${BASE}/collections/${hhId}`);
  await page.locator('.entry', { hasText: 'Fulgrim' }).waitFor();
  const handle = page.locator('.entry', { hasText: 'Fulgrim' }).locator('.handle');
  const target = page.locator('.entry', { hasText: 'The Flight of the Eisenstein' });
  const hb = await handle.boundingBox();
  const tb = await target.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2, hb.y - 10, { steps: 5 });
  await page.mouse.move(hb.x + hb.width / 2, tb.y + 5, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const order = (await api('GET', `/collections/${hhId}`)).entries.map((e) => e.book?.title ?? e.collection.name);
  assert.deepEqual(order, ['Opening Trilogy', 'Fulgrim', 'The Flight of the Eisenstein', 'Dark Angels', 'Legion']);
  // restore canonical order
  const ids = (await api('GET', `/collections/${hhId}`)).entries;
  await api('PUT', `/collections/${hhId}/order`, { entryIds: [ids[0], ids[2], ids[1], ids[3], ids[4]].map((e) => e.id) });
  await page.reload();
  await page.locator('.entry', { hasText: 'Legion' }).waitFor();
  await page.screenshot({ path: join(SHOTS, '03-collection.png') });
  log('drag reorder ok');

  // --- reading order ---
  await page.getByRole('link', { name: 'Reading order' }).click();
  await page.locator('li.book').first().waitFor();
  const steps = await page.locator('li.book .step').allTextContents();
  assert.deepEqual(steps.map((s) => s.trim()), ['1.1', '1.2', '1.3', '2', '3', '4.*', '4.*', '5']);
  await page.getByText('1 / 8 finished').waitFor();
  const md = await (await page.request.get(`${BASE}/api/collections/${hhId}/reading-order?format=md`)).text();
  assert.match(md, /## 1\. Opening Trilogy/);
  assert.match(md, /## 4\. Dark Angels _\(any order\)_/);
  await page.screenshot({ path: join(SHOTS, '04-reading-order.png') });
  log('reading order ok');

  // --- flowchart ---
  await page.getByRole('link', { name: 'Flowchart' }).click();
  await page.waitForFunction(() => window.__librariumCy?.nodes().length > 0);
  await page.waitForTimeout(800); // let cover images paint
  const stats = await page.evaluate(() => {
    const cy = window.__librariumCy;
    return {
      books: cy.nodes('[kind = "book"]').length,
      groups: cy.nodes('[kind = "collection"]').length,
      edges: cy.edges().length,
      toCompound: cy.edges().filter((e) => e.source().isParent() || e.target().isParent()).length,
    };
  });
  assert.deepEqual(stats, { books: 8, groups: 3, edges: 8, toCompound: 0 });
  await page.screenshot({ path: join(SHOTS, '05-flowchart.png') });

  // click a book node → metadata card
  const pos = await page.evaluate(() => {
    const n = window.__librariumCy.nodes('[kind = "book"]').filter((x) => x.data('book').title === 'False Gods')[0];
    return n.renderedPosition();
  });
  const box = await page.locator('[data-testid=flowchart-canvas]').boundingBox();
  await page.mouse.click(box.x + pos.x, box.y + pos.y);
  await page.locator('app-book-card').waitFor();
  await page.locator('app-book-card', { hasText: 'Davin: the fall begins' }).waitFor();
  await page.locator('app-book-card', { hasText: 'Graham McNeill' }).waitFor();
  await page.screenshot({ path: join(SHOTS, '06-flowchart-card.png') });
  log('flowchart card ok');

  // nodes are locked: dragging one leaves its model position unchanged
  const nodePos = () =>
    page.evaluate(() => {
      const n = window.__librariumCy.nodes('[kind = "book"]').filter((x) => x.data('book').title === 'False Gods')[0];
      return { ...n.position(), rendered: n.renderedPosition() };
    });
  const p0 = await nodePos();
  await page.mouse.move(box.x + p0.rendered.x, box.y + p0.rendered.y);
  await page.mouse.down();
  await page.mouse.move(box.x + p0.rendered.x + 120, box.y + p0.rendered.y + 80, { steps: 8 });
  await page.mouse.up();
  const p1 = await nodePos();
  assert.deepEqual([p1.x, p1.y], [p0.x, p0.y], 'book node should not move when dragged');
  assert.equal(await page.evaluate(() => window.__librariumCy.nodes().some((n) => n.grabbable())), false);
  log('nodes locked ok');

  // wheel zoom changes zoom level
  const z0 = await page.evaluate(() => window.__librariumCy.zoom());
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(200);
  const z1 = await page.evaluate(() => window.__librariumCy.zoom());
  assert.ok(z1 > z0, `zoom should increase (${z0} → ${z1})`);

  // collapse groups hides children
  await page.locator('button[mattooltip="Collapse groups"]').click();
  await page.waitForTimeout(300);
  const collapsed = await page.evaluate(() => ({
    collapsed: window.__librariumCy.nodes('.cy-expand-collapse-collapsed-node').length,
    visibleBooks: window.__librariumCy.nodes('[kind = "book"]').length,
  }));
  assert.equal(collapsed.collapsed, 2);
  assert.equal(collapsed.visibleBooks, 3);
  await page.screenshot({ path: join(SHOTS, '07-flowchart-collapsed.png') });
  await page.locator('button[mattooltip="Expand all"]').click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__librariumCy.nodes('[kind = "book"]').length), 8);
  log('zoom + collapse ok');

  // --- settings renders connect flow (no live Audible here) ---
  await page.goto(`${BASE}/settings`);
  await page.getByText('Connect your Audible account').waitFor();
  await page.screenshot({ path: join(SHOTS, '08-settings.png') });

  // --- mobile layout sanity ---
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/library`);
  await page.locator('tr.mat-mdc-row').first().waitFor();
  await page.screenshot({ path: join(SHOTS, '09-library-mobile.png') });

  assert.deepEqual(errors, [], `page errors: ${errors.join('\n')}`);
  ok = true;
  log(`ALL PASSED — screenshots in ${SHOTS}`);
} catch (e) {
  console.error('✖ E2E FAILED:', e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.proc?.kill();
  if (!ok) process.exitCode = 1;
}
