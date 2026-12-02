import { describe, expect, it } from 'vitest';
import { extractAuthCode } from '../src/audible/account';
import { decrypt, encrypt } from '../src/audible/crypto';
import { computeProgress, itemToRow, pickCover } from '../src/services/sync';
import { makeItem } from './helpers';

describe('crypto', () => {
  it('round-trips and rejects wrong secret', () => {
    const secret = 'x'.repeat(40);
    const enc = encrypt('hello', secret);
    expect(enc).not.toContain('hello');
    expect(decrypt(enc, secret)).toBe('hello');
    expect(() => decrypt(enc, 'y'.repeat(40))).toThrow();
  });
});

describe('extractAuthCode', () => {
  it('reads code from maplanding URL', () => {
    expect(extractAuthCode('https://www.amazon.com/ap/maplanding?openid.oa2.authorization_code=ABCdef123456&x=1')).toBe('ABCdef123456');
  });
  it('accepts a bare code', () => {
    expect(extractAuthCode('  ABCdef123456  ')).toBe('ABCdef123456');
  });
  it('rejects URL without code', () => {
    expect(() => extractAuthCode('https://www.amazon.com/ap/signin?foo=bar')).toThrow(/authorization code/);
  });
});

describe('item mapping', () => {
  it('maps series, isbn and cover', () => {
    const r = itemToRow(makeItem('B000000001', { series: { name: 'The Horus Heresy', position: 1.5 }, isbn: '978' }));
    expect(r.seriesName).toBe('The Horus Heresy');
    expect(r.seriesPosition).toBe('1.5');
    expect(r.seriesSort).toBe(1.5);
    expect(r.isbns).toEqual(['978']);
    expect(r.coverUrl).toBe('https://img.example/B000000001.jpg');
  });
  it('cover falls back to largest image then coverUrl', () => {
    expect(pickCover(makeItem('A', { productImages: { '252': 'a', '1024': 'b' } }))).toBe('b');
    expect(pickCover(makeItem('A', { productImages: {}, coverUrl: 'c' }))).toBe('c');
  });
  it('progress prefers finished, then last position', () => {
    const item = makeItem('A', { durationMinutes: 100, listeningStatus: { percentComplete: 5 } });
    expect(computeProgress(item, 50 * 60_000)).toEqual({ isFinished: false, percentComplete: 50 });
    expect(computeProgress(item, undefined)).toEqual({ isFinished: false, percentComplete: 5 });
    expect(computeProgress(makeItem('A', { listeningStatus: { isFinished: true } }), 1)).toEqual({ isFinished: true, percentComplete: 100 });
  });
});
