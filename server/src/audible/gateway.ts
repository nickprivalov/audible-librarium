// The ONLY runtime importer of audible-api-ts. Everything else uses AudibleGateway.
import * as audible from 'audible-api-ts';
import type { AudibleCredentials, AudibleItem, AudibleLocale, AuthSession, LastPosition } from 'audible-api-ts';

export type { AudibleCredentials, AudibleItem, AudibleLocale, AuthSession, LastPosition };

type WithCreds<T> = Promise<T & { credentials: AudibleCredentials }>;

export interface AudibleGateway {
  login(locale: AudibleLocale): Promise<{ loginUrl: string; session: AuthSession }>;
  register(code: string, session: AuthSession): Promise<AudibleCredentials>;
  library(c: AudibleCredentials): WithCreds<{ items: AudibleItem[] }>;
  lastPositions(c: AudibleCredentials, asins: string[]): WithCreds<{ positions: LastPosition[] }>;
  product(c: AudibleCredentials, asin: string): WithCreds<{ item: AudibleItem | undefined }>;
  search(c: AudibleCredentials, keywords: string, limit?: number): WithCreds<{ items: AudibleItem[] }>;
  deregister(c: AudibleCredentials): Promise<void>;
}

export const realGateway: AudibleGateway = {
  login: (locale) => audible.login(locale),
  register: (code, session) => audible.register(code, session),
  library: (c) => audible.library(c),
  lastPositions: (c, asins) => audible.lastPositions(c, asins),
  product: (c, asin) => audible.product(c, asin) as WithCreds<{ item: AudibleItem | undefined }>,
  search: (c, keywords, limit = 20) =>
    audible.search(c, { keywords, limit }) as WithCreds<{ items: AudibleItem[] }>,
  deregister: (c) => audible.deregister(c),
};
