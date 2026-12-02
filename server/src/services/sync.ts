import type { CatalogItem, SyncResult } from '@librarium/shared';
import type { AudibleAccount } from '../audible/account';
import type { AudibleGateway, AudibleItem } from '../audible/gateway';
import type { Sql } from '../db/client';
import { HttpError } from '../lib/http';
import { bookIdsByAsin } from './books';

const BATCH = 500;

/** Prefer the 500px product image; fall back to largest, then coverUrl. */
export function pickCover(item: AudibleItem): string | null {
  const imgs = item.productImages ?? {};
  if (imgs['500']) return imgs['500'];
  const sizes = Object.keys(imgs).map(Number).filter(Number.isFinite).sort((a, b) => b - a);
  return sizes.length ? imgs[String(sizes[0])] : (item.coverUrl ?? null);
}

/** Synced (non-user) columns for a book row. */
export function itemToRow(item: AudibleItem) {
  const pos = item.series?.position;
  return {
    asin: item.asin,
    title: item.title,
    subtitle: item.subtitle ?? null,
    authors: item.authors ?? [],
    narrators: item.narrators ?? [],
    isbns: item.isbn ? [item.isbn] : [],
    seriesName: item.series?.name ?? null,
    seriesPosition: pos != null ? String(pos) : null,
    seriesSort: pos != null && Number.isFinite(Number(pos)) ? Number(pos) : null,
    durationMinutes: item.durationMinutes ?? null,
    releaseDate: item.releaseDate ?? null,
    purchaseDate: item.purchaseDate ?? null,
    coverUrl: pickCover(item),
    summary: item.summary ?? item.description ?? item.merchandisingSummary ?? null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    audibleRaw: item as any, // serialized as jsonb
  };
}

const SYNC_COLS = [
  'asin', 'title', 'subtitle', 'authors', 'narrators', 'isbns', 'seriesName', 'seriesPosition', 'seriesSort',
  'durationMinutes', 'releaseDate', 'purchaseDate', 'coverUrl', 'summary', 'audibleRaw',
  'owned', 'percentComplete', 'isFinished', 'progressSyncedAt', 'syncedAt',
] as const;

export function computeProgress(item: AudibleItem, positionMs: number | undefined) {
  const finished = item.listeningStatus?.isFinished ?? false;
  const durMs = (item.durationMinutes ?? 0) * 60_000;
  let percent: number | null = item.listeningStatus?.percentComplete ?? null;
  if (finished) percent = 100;
  else if (positionMs != null && durMs > 0) percent = Math.min(100, Math.round((positionMs / durMs) * 1000) / 10);
  return { isFinished: finished, percentComplete: percent };
}

export async function syncLibrary(sql: Sql, account: AudibleAccount, gw: AudibleGateway): Promise<SyncResult> {
  const { items: raw } = await account.use((c) => gw.library(c));
  const items = [...new Map(raw.map((i) => [i.asin, i])).values()];
  const asins = items.map((i) => i.asin);

  // Progress: lastPositions is the reliable signal; failure here must not fail the sync.
  const positions = new Map<string, number>();
  try {
    const { positions: ps } = await account.use((c) => gw.lastPositions(c, asins));
    for (const p of ps) positions.set(p.asin, p.positionMs);
  } catch (e) {
    console.warn('lastPositions failed:', (e as Error).message);
  }

  const now = new Date();
  const rows = items.map((i) => ({ ...itemToRow(i), owned: true, ...computeProgress(i, positions.get(i.asin)), progressSyncedAt: now, syncedAt: now }));

  let added = 0;
  let updated = 0;
  let removed = 0;
  await sql.begin(async (tx) => {
    for (let i = 0; i < rows.length; i += BATCH) {
      const res = await tx<{ inserted: boolean }[]>`
        INSERT INTO books ${tx(rows.slice(i, i + BATCH), ...SYNC_COLS)}
        ON CONFLICT (asin) DO UPDATE SET
          title = EXCLUDED.title, subtitle = EXCLUDED.subtitle, authors = EXCLUDED.authors,
          narrators = EXCLUDED.narrators, isbns = EXCLUDED.isbns, series_name = EXCLUDED.series_name,
          series_position = EXCLUDED.series_position, series_sort = EXCLUDED.series_sort,
          duration_minutes = EXCLUDED.duration_minutes, release_date = EXCLUDED.release_date,
          purchase_date = EXCLUDED.purchase_date, cover_url = EXCLUDED.cover_url, summary = EXCLUDED.summary,
          audible_raw = EXCLUDED.audible_raw, owned = true, percent_complete = EXCLUDED.percent_complete,
          is_finished = EXCLUDED.is_finished, progress_synced_at = EXCLUDED.progress_synced_at,
          synced_at = now(), updated_at = now()
        RETURNING (xmax = 0) AS inserted`;
      for (const r of res) r.inserted ? added++ : updated++;
    }
    // Empty library response is treated as a glitch: never mass-unown.
    if (asins.length) {
      const gone = await tx`UPDATE books SET owned = false, updated_at = now()
                            WHERE owned AND asin NOT IN ${tx(asins)} RETURNING id`;
      removed = gone.length;
    }
  });
  await account.markSynced();
  return {
    total: items.length,
    added,
    updated,
    removed,
    progressUpdated: rows.filter((r) => r.percentComplete != null).length,
  };
}

export function itemToCatalog(item: AudibleItem, bookId: string | null): CatalogItem {
  const r = itemToRow(item);
  return {
    asin: r.asin,
    title: r.title,
    subtitle: r.subtitle,
    authors: r.authors,
    narrators: r.narrators,
    seriesName: r.seriesName,
    seriesPosition: r.seriesPosition,
    durationMinutes: r.durationMinutes,
    coverUrl: r.coverUrl,
    releaseDate: item.releaseDate ? new Date(item.releaseDate).toISOString().slice(0, 10) : null,
    bookId,
  };
}

export async function catalogLookup(sql: Sql, account: AudibleAccount, gw: AudibleGateway, asin: string) {
  const { item } = await account.use((c) => gw.product(c, asin));
  if (!item) throw new HttpError(404, `ASIN ${asin} not found in this marketplace`);
  const ids = await bookIdsByAsin(sql, [item.asin]);
  return itemToCatalog(item, ids.get(item.asin) ?? null);
}

export async function catalogSearch(sql: Sql, account: AudibleAccount, gw: AudibleGateway, q: string) {
  const { items } = await account.use((c) => gw.search(c, q, 20));
  const ids = await bookIdsByAsin(sql, items.map((i) => i.asin));
  return items.map((i) => itemToCatalog(i, ids.get(i.asin) ?? null));
}

/** Adds a not-owned placeholder from the catalog (no-op if the ASIN is known). Returns the book id. */
export async function addPlaceholder(sql: Sql, account: AudibleAccount, gw: AudibleGateway, asin: string) {
  const norm = asin.toUpperCase();
  const existing = await bookIdsByAsin(sql, [norm]);
  if (existing.has(norm)) return existing.get(norm)!;
  const { item } = await account.use((c) => gw.product(c, norm));
  if (!item) throw new HttpError(404, `ASIN ${norm} not found in this marketplace`);
  const row = { ...itemToRow(item), owned: false, syncedAt: new Date() };
  const [r] = await sql<{ id: string }[]>`
    INSERT INTO books ${sql(row)} ON CONFLICT (asin) DO UPDATE SET asin = EXCLUDED.asin RETURNING id`;
  return r.id;
}
