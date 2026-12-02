import { Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createHash, timingSafeEqual } from 'node:crypto';
import { LoginBody } from '@librarium/shared';
import type { Config } from '../config';
import { body, HttpError } from '../lib/http';

const COOKIE = 'librarium_session';
const MAX_AGE_S = 30 * 24 * 3600;
const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 10;

const digest = (s: string) => createHash('sha256').update(s).digest();

export function passwordMatches(input: string, expected: string): boolean {
  return timingSafeEqual(digest(input), digest(expected));
}

export async function isAuthenticated(c: Parameters<MiddlewareHandler>[0], config: Config) {
  const v = await getSignedCookie(c, config.appSecret, COOKIE);
  return typeof v === 'string' && Number(v) > Date.now();
}

export function requireSession(config: Config): MiddlewareHandler {
  return async (c, next) => {
    if (!(await isAuthenticated(c, config))) throw new HttpError(401, 'Not logged in');
    await next();
  };
}

/** Single-password login with a stateless signed expiry cookie + naive per-IP throttle. */
export function authRoutes(config: Config) {
  const failures = new Map<string, { count: number; since: number }>();
  const r = new Hono();

  r.post('/login', async (c) => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
    const f = failures.get(ip);
    if (f && Date.now() - f.since < WINDOW_MS && f.count >= MAX_FAILURES) {
      throw new HttpError(429, 'Too many attempts. Try again later.');
    }
    const { password } = await body(c, LoginBody);
    if (!passwordMatches(password, config.appPassword)) {
      const cur = f && Date.now() - f.since < WINDOW_MS ? f : { count: 0, since: Date.now() };
      cur.count++;
      failures.set(ip, cur);
      throw new HttpError(401, 'Wrong password');
    }
    failures.delete(ip);
    await setSignedCookie(c, COOKIE, String(Date.now() + MAX_AGE_S * 1000), config.appSecret, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.cookieSecure,
      path: '/',
      maxAge: MAX_AGE_S,
    });
    return c.json({ ok: true });
  });

  r.post('/logout', (c) => {
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  r.get('/me', async (c) => c.json({ authenticated: await isAuthenticated(c, config) }));

  return r;
}
