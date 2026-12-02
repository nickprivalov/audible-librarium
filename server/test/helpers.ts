import type { AudibleCredentials, AudibleGateway, AudibleItem } from '../src/audible/gateway';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createDb, type Sql } from '../src/db/client';
import { migrate } from '../src/db/migrate';

export function makeItem(asin: string, over: Partial<AudibleItem> = {}): AudibleItem {
  return {
    asin,
    title: `Book ${asin}`,
    authors: ['Dan Abnett'],
    narrators: ['Toby Longworth'],
    durationMinutes: 600,
    categories: [],
    keywords: [],
    relationships: [],
    isAdultProduct: false,
    productImages: { '500': `https://img.example/${asin}.jpg` },
    socialMediaImages: {},
    ...over,
  };
}

export function fakeCreds(token = 'tok-1'): AudibleCredentials {
  return {
    accessToken: token,
    refreshToken: 'refresh',
    adpToken: 'adp',
    devicePrivateKey: 'PRIVATE-KEY-SECRET',
    serial: 'SERIAL',
    locale: 'com',
    expiresAt: new Date(Date.now() + 3600_000),
  };
}

/** Mutable fake: tests set `library`, `catalog`, `positions`. */
export function fakeGateway() {
  const state = {
    library: [] as AudibleItem[],
    catalog: new Map<string, AudibleItem>(),
    positions: [] as { asin: string; positionMs: number; lastUpdatedAt: Date }[],
    nextToken: 'tok-1',
    registeredWith: null as string | null,
    deregistered: false,
  };
  const ret = <T>(v: T) => ({ ...v, credentials: fakeCreds(state.nextToken) });
  const gw: AudibleGateway = {
    login: async (locale) => ({
      loginUrl: `https://www.amazon.${locale}/ap/signin?x=1`,
      session: { codeVerifier: 'v', serial: 'SERIAL', locale, createdAt: new Date() },
    }),
    register: async (code) => {
      state.registeredWith = code;
      return fakeCreds();
    },
    library: async () => ret({ items: state.library }),
    lastPositions: async () => ret({ positions: state.positions }),
    product: async (_c, asin) => ret({ item: state.catalog.get(asin) }),
    search: async (_c, q) => ret({ items: [...state.catalog.values()].filter((i) => i.title.includes(q)) }),
    deregister: async () => {
      state.deregistered = true;
    },
  };
  return { gw, state };
}

export async function resetDb(sql: Sql) {
  await sql.unsafe('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(sql);
}

/** App + DB + logged-in request helper. */
export async function setup() {
  const config = loadConfig();
  const sql = createDb(config.databaseUrl, { max: 4 });
  await resetDb(sql);
  const { gw, state } = fakeGateway();
  const { app } = createApp({ sql, config, gateway: gw });

  const login = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: config.appPassword }),
  });
  const cookie = login.headers.get('set-cookie')!.split(';')[0];

  const req = async <T = any>(method: string, path: string, body?: unknown) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { cookie, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data: any = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* non-JSON */
    }
    return { status: res.status, data: data as T, headers: res.headers };
  };

  const connect = async () => {
    await req('POST', '/audible/login/start', { locale: 'com' });
    return req('POST', '/audible/login/finish', {
      redirectUrl: 'https://www.amazon.com/ap/maplanding?openid.oa2.authorization_code=ANcodeXYZ123&openid.mode=id_res',
    });
  };

  return { app, sql, config, gw, state, req, cookie, connect };
}
