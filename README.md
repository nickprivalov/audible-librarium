# Audible Librarium

Self-hosted manager for your Audible library: personal notes, ratings and tags per book,
nestable **collections** (ordered or any-order), generated **reading orders**, and an
interactive **flowchart** of each reading order. Built for untangling the Horus Heresy.

**Live demo:** https://nickprivalov.github.io/audible-librarium/. It runs entirely in your browser with a sample
library. Edits are saved in your browser only. Audible sync is disabled there.

## Stack

| Part | Tech |
|---|---|
| Web | Angular 22 (standalone, signals, zoneless), Angular Material M3 dark cyan/orange, Cytoscape.js + dagre |
| API | Node 22, [Hono](https://hono.dev), [postgres.js](https://github.com/porsager/postgres) (no ORM, plain SQL migrations) |
| DB | PostgreSQL 16 |
| Audible | [`audible-api-ts`](https://github.com/moifort/audible-api-ts), isolated in `server/src/audible/gateway.ts` |

```
shared/   zod request schemas + API response types (used by both sides)
server/   Hono API; serves the built web app in production
web/      Angular app
e2e/      browser smoke test
```

## Quick start (development)

1. Copy the env template and edit `APP_PASSWORD` / `APP_SECRET`:

   ```bash
   cp .env.example .env
   ```

2. Start Postgres:

   ```bash
   docker compose up -d db
   ```

3. Install and run API (`:3000`) + Angular dev server (`:4200`, proxies `/api`):

   ```bash
   npm install
   ```

   ```bash
   npm run dev
   ```

4. Open http://localhost:4200, log in with `APP_PASSWORD`.

Migrations run automatically when the API starts (`npm run migrate` runs them manually).

## Connecting Audible

Settings → **Audible & sync**:

1. Pick your marketplace → **Open sign-in** (opens Amazon in a new tab).
2. Sign in there (2FA/captcha happen on Amazon's page).
3. Amazon redirects to a **"Page not found"** page. That's expected.
4. Copy that page's full URL (`…/ap/maplanding?…`) and paste it into the app → **Connect**.

The app registers itself as an Audible device. Credentials are stored AES-256-GCM encrypted
with a key derived from `APP_SECRET` (changing the secret means reconnecting).
**Disconnect** deregisters the device. Then **Sync library** imports/updates books and listening progress.

Sync never touches your notes, ratings, tags or collections. Books that leave your library
are kept and flagged *not owned*.

## Collections & reading orders

- A collection holds books **and** sub-collections in one sequence.
- **Ordered** collections number their entries (`1`, `2`, `2.1` …). **Any-order** ones show `*` (`3.*`).
- Each entry can carry a note ("optional", "read after X").
- Books you don't own yet: **Add books → Audible catalog**, search or paste an ASIN → added as a placeholder.
  If you buy it later, the next sync links it automatically.
- **Reading order** view: numbered list, progress, Markdown export, print.
- **Flowchart** view: zoom/pan, click a cover for details, double-click a box (or its ⊖ cue) to collapse.

## Production (Docker)

```bash
docker compose --profile prod up -d --build
```

Runs two containers: `db` (Postgres) and `app` (API + web on `PORT`, default 3000).
Cover images are cached in the `appdata` volume. Set `COOKIE_SECURE=true` when serving over HTTPS
(put a reverse proxy such as Caddy or Traefik in front for TLS).

Backups: `docker compose exec db pg_dump -U librarium librarium > backup.sql`

## Demo build (GitHub Pages)

The `demo` build configuration swaps the HTTP backend for an in-browser fake API
(`web/src/app/demo/`) seeded with sample data and stored in `localStorage`. No server is needed.

```bash
npm run start:demo -w web
```

`.github/workflows/pages.yml` builds and deploys it on every push to `main`.
One-time setup: **Settings → Pages → Source: GitHub Actions**.

## Tests

```bash
npm test
```

Server tests need a Postgres database named `librarium_test` (override with `TEST_DATABASE_URL`). It is wiped on each run.

```bash
docker compose exec db createdb -U librarium librarium_test
```

End-to-end smoke test (builds required; wipes `librarium_e2e`; needs Playwright + Chromium):

```bash
npm run build && npm run e2e
```

Screenshots land in `test-results/screenshots/`.

## Environment variables

| Var | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `APP_PASSWORD` | Login password |
| `APP_SECRET` | ≥32 chars; signs sessions, encrypts Audible credentials |
| `PORT` | API port (default 3000) |
| `DATA_DIR` | Cover cache directory (default `./data`) |
| `WEB_DIST` | Built web app to serve (set in Docker image) |
| `COOKIE_SECURE` | `true` behind HTTPS |
