import { resolve } from 'node:path';

export interface Config {
  databaseUrl: string;
  appPassword: string;
  appSecret: string;
  port: number;
  dataDir: string;
  webDist: string | null;
  cookieSecure: boolean;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

export function loadConfig(env = process.env): Config {
  const appSecret = required('APP_SECRET');
  if (appSecret.length < 32) throw new Error('APP_SECRET must be at least 32 characters');
  return {
    databaseUrl: required('DATABASE_URL'),
    appPassword: required('APP_PASSWORD'),
    appSecret,
    port: Number(env.PORT ?? 3000),
    dataDir: resolve(env.DATA_DIR ?? './data'),
    webDist: env.WEB_DIST ? resolve(env.WEB_DIST) : null,
    cookieSecure: env.COOKIE_SECURE === 'true',
  };
}
