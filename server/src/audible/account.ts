import type { AudibleLocaleCode, AudibleStatus } from '@librarium/shared';
import type { Sql } from '../db/client';
import { HttpError } from '../lib/http';
import { decrypt, encrypt } from './crypto';
import type { AudibleCredentials, AudibleGateway, AuthSession } from './gateway';

const PENDING_TTL_MS = 10 * 60_000;

/** Extracts the auth code from the pasted maplanding URL (or accepts a bare code). */
export function extractAuthCode(input: string): string {
  const s = input.trim();
  try {
    const code = new URL(s).searchParams.get('openid.oa2.authorization_code');
    if (code) return code;
  } catch {
    if (/^[A-Za-z0-9_-]{10,}$/.test(s)) return s;
  }
  throw new HttpError(400, 'No authorization code found. Paste the full URL of the page Amazon sent you to.');
}

export class AudibleAccount {
  private pending: { session: AuthSession; expiresAt: number } | null = null;

  constructor(
    private sql: Sql,
    private gw: AudibleGateway,
    private secret: string,
  ) {}

  async status(): Promise<AudibleStatus> {
    const [row] = await this.sql<{ locale: AudibleLocaleCode; lastSyncAt: Date | null }[]>`
      SELECT locale, last_sync_at FROM audible_account WHERE id = 1`;
    return {
      connected: !!row,
      locale: row?.locale ?? null,
      lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
    };
  }

  async startLogin(locale: AudibleLocaleCode) {
    const { loginUrl, session } = await this.gw.login(locale);
    const expiresAt = Date.now() + PENDING_TTL_MS;
    this.pending = { session, expiresAt };
    return { loginUrl, expiresAt: new Date(expiresAt).toISOString() };
  }

  async finishLogin(redirectUrl: string): Promise<AudibleStatus> {
    const p = this.pending;
    if (!p || p.expiresAt < Date.now()) {
      this.pending = null;
      throw new HttpError(409, 'Login session expired. Start again.');
    }
    const code = extractAuthCode(redirectUrl);
    let creds: AudibleCredentials;
    try {
      creds = await this.gw.register(code, p.session);
    } catch (e) {
      throw new HttpError(502, `Audible registration failed: ${(e as Error).message}`);
    }
    this.pending = null;
    await this.save(creds);
    return this.status();
  }

  async disconnect() {
    const creds = await this.load().catch(() => null);
    if (creds) await this.gw.deregister(creds).catch(() => {}); // best effort
    await this.sql`DELETE FROM audible_account WHERE id = 1`;
    this.pending = null;
  }

  async markSynced() {
    await this.sql`UPDATE audible_account SET last_sync_at = now() WHERE id = 1`;
  }

  /** Runs fn with stored creds; persists refreshed creds it returns. */
  async use<T extends { credentials: AudibleCredentials }>(fn: (c: AudibleCredentials) => Promise<T>): Promise<T> {
    const creds = await this.load();
    const res = await fn(creds);
    if (res.credentials && res.credentials.accessToken !== creds.accessToken) await this.save(res.credentials);
    return res;
  }

  private async load(): Promise<AudibleCredentials> {
    const [row] = await this.sql<{ credentialsEnc: string }[]>`
      SELECT credentials_enc FROM audible_account WHERE id = 1`;
    if (!row) throw new HttpError(409, 'Audible account not connected');
    const parsed = JSON.parse(decrypt(row.credentialsEnc, this.secret));
    return { ...parsed, expiresAt: new Date(parsed.expiresAt) };
  }

  private async save(creds: AudibleCredentials) {
    const enc = encrypt(JSON.stringify(creds), this.secret);
    await this.sql`
      INSERT INTO audible_account (id, locale, credentials_enc) VALUES (1, ${creds.locale}, ${enc})
      ON CONFLICT (id) DO UPDATE SET locale = EXCLUDED.locale, credentials_enc = EXCLUDED.credentials_enc, updated_at = now()`;
  }
}
