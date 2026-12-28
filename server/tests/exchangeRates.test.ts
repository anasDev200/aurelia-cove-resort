import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import { COUNTRY_CURRENCY } from '../src/config/countries.js';
import { ExchangeRate } from '../src/models/index.js';
import { currencySnapshot, parseRates, refreshIfStale, refreshRates, STALE_AFTER_MS } from '../src/services/exchangeRates.js';
import { connect, disconnect } from './helpers.js';

const good = (over: Record<string, unknown> = {}) => ({
  result: 'success', base_code: 'EUR',
  rates: { EUR: 1, USD: 1.07, GBP: 0.85, PKR: 296, AED: 3.93, JPY: 173, CAD: 1.5, AUD: 1.6, CHF: 0.95, SEK: 11, NOK: 11.5, INR: 89, ...((over.rates as object) ?? {}) },
  ...over,
  ...(over.rates ? { rates: { EUR: 1, USD: 1.07, GBP: 0.85, PKR: 296, AED: 3.93, JPY: 173, CAD: 1.5, AUD: 1.6, CHF: 0.95, SEK: 11, NOK: 11.5, INR: 89, ...(over.rates as object) } } : {}),
});
const fakeFetch = (body: unknown, status = 200) => (async () => ({ ok: status < 400, status, json: async () => body }) as Response) as unknown as typeof fetch;

describe('parseRates', () => {
  it('accepts a valid response and forces EUR = 1', () => {
    const r = parseRates(good({ rates: { EUR: 5 } }));
    expect(r.EUR).toBe(1);
    expect(r.PKR).toBe(296);
  });
  it('accepts a provider that has no result/base fields', () => {
    expect(parseRates({ rates: good().rates }).USD).toBe(1.07);
  });
  it.each([
    ['null', null],
    ['a string', 'x'],
    ['no rates', { result: 'success' }],
    ['rates as array', { result: 'success', rates: [1, 2] }],
    ['provider error', { result: 'error', 'error-type': 'quota-reached' }],
    ['wrong base', { ...good(), base_code: 'USD' }],
    ['too few currencies', { result: 'success', rates: { USD: 1.1, GBP: 0.8 } }],
    ['no USD', { result: 'success', rates: Object.fromEntries('ABCDEFGHIJKLM'.split('').map((c) => [`${c}${c}${c}`, 2])) }],
  ])('rejects %s', (_l, body) => {
    expect(() => parseRates(body)).toThrow();
  });
  it('drops bad individual values but keeps the rest', () => {
    const r = parseRates(good({ rates: { XXX: -1, YYY: 0, ZZZ: NaN, WWW: '5', VVV: Infinity, lower: 3, TOOLONG: 2 } }));
    for (const k of ['XXX', 'YYY', 'ZZZ', 'WWW', 'VVV', 'lower', 'TOOLONG']) expect(r[k]).toBeUndefined();
    expect(r.USD).toBe(1.07);
  });
});

describe('country map', () => {
  it('uses valid, unique country codes and 3-letter currencies', () => {
    for (const [country, currency] of Object.entries(COUNTRY_CURRENCY)) {
      expect(country).toMatch(/^[A-Z]{2}$/);
      expect(currency).toMatch(/^[A-Z]{3}$/);
    }
    expect(COUNTRY_CURRENCY.PK).toBe('PKR');
    expect(COUNTRY_CURRENCY.DE).toBe('EUR');
    expect(COUNTRY_CURRENCY.US).toBe('USD');
    expect(COUNTRY_CURRENCY.GB).toBe('GBP');
  });
});

describe('stored rates', () => {
  beforeAll(connect);
  afterAll(disconnect);
  beforeEach(async () => {
    await ExchangeRate.deleteMany({});
  });

  it('falls back to EUR only when nothing is stored, and flags it stale', async () => {
    const s = await currencySnapshot();
    expect(s.rates).toEqual({ EUR: 1 });
    expect(s.fetchedAt).toBeNull();
    expect(s.stale).toBe(true);
    expect(s.countries.every((c) => c.currency === 'EUR')).toBe(true);
    expect(s.countries.find((c) => c.code === 'PK')).toBeUndefined();
  });

  it('stores a snapshot and offers only countries whose currency has a rate', async () => {
    await refreshRates(fakeFetch(good()));
    const s = await currencySnapshot();
    expect(s.stale).toBe(false);
    expect(s.countries.find((c) => c.code === 'PK')).toEqual({ code: 'PK', currency: 'PKR' });
    expect(s.countries.find((c) => c.code === 'BR')).toBeUndefined(); // BRL not in the response
  });

  it('keeps the old rates when the provider fails', async () => {
    await refreshRates(fakeFetch(good()));
    await expect(refreshRates(fakeFetch({}, 500))).rejects.toThrow();
    await expect(refreshRates(fakeFetch({ result: 'error' }))).rejects.toThrow();
    await expect(refreshRates((async () => { throw new TypeError('network'); }) as unknown as typeof fetch)).rejects.toThrow();
    expect(await ExchangeRate.countDocuments()).toBe(1);
    expect((await currencySnapshot()).rates.PKR).toBe(296);
  });

  it('serves the newest snapshot', async () => {
    await refreshRates(fakeFetch(good({ rates: { PKR: 290 } })));
    await new Promise((r) => setTimeout(r, 20));
    await refreshRates(fakeFetch(good({ rates: { PKR: 300 } })));
    expect((await currencySnapshot()).rates.PKR).toBe(300);
  });

  it('flags snapshots older than the stale limit', async () => {
    await refreshRates(fakeFetch(good()));
    await ExchangeRate.updateMany({}, { fetchedAt: new Date(Date.now() - STALE_AFTER_MS - 60_000) });
    expect((await currencySnapshot()).stale).toBe(true);
  });

  it('refreshIfStale only fetches when needed', async () => {
    let calls = 0;
    const counting = (async () => { calls++; return { ok: true, status: 200, json: async () => good() } as Response; }) as unknown as typeof fetch;
    expect(await refreshIfStale(counting)).toBe(true);
    expect(await refreshIfStale(counting)).toBe(false);
    expect(calls).toBe(1);
  });
});
