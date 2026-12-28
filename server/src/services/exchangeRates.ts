import { env } from '../config/env.js';
import { BASE_CURRENCY } from '../config/resort.js';
import { COUNTRY_CURRENCY } from '../config/countries.js';
import { ExchangeRate } from '../models/index.js';

export const STALE_AFTER_MS = 72 * 3600 * 1000; // rates older than this are flagged to the UI
const REFRESH_AFTER_MS = 12 * 3600 * 1000;
const KEEP_SNAPSHOTS = 30;

/** Validates a provider response and returns clean { CODE: rate } with EUR = 1. Throws on anything suspicious. */
export function parseRates(json: unknown): Record<string, number> {
  if (!json || typeof json !== 'object') throw new Error('Rates response is not an object.');
  const body = json as { result?: unknown; base_code?: unknown; base?: unknown; rates?: unknown };
  if (body.result !== undefined && body.result !== 'success') throw new Error('Rates provider reported a failure.');
  const base = body.base_code ?? body.base;
  if (base !== undefined && base !== BASE_CURRENCY) throw new Error(`Rates are not based on ${BASE_CURRENCY}.`);
  if (!body.rates || typeof body.rates !== 'object' || Array.isArray(body.rates)) throw new Error('Rates response has no rates.');

  const clean: Record<string, number> = {};
  for (const [code, value] of Object.entries(body.rates as Record<string, unknown>)) {
    if (/^[A-Z]{3}$/.test(code) && typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1e9) clean[code] = value;
  }
  if (Object.keys(clean).length < 10 || !clean.USD) throw new Error('Rates response is incomplete.');
  clean[BASE_CURRENCY] = 1;
  return clean;
}

export async function fetchRates(fetchFn: typeof fetch = fetch, url = env.EXCHANGE_RATE_URL, timeoutMs = 10_000) {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Rates provider answered HTTP ${res.status}.`);
  return parseRates(await res.json());
}

/** Fetches fresh rates and stores a snapshot. On any failure the previous snapshot stays in use. */
export async function refreshRates(fetchFn: typeof fetch = fetch) {
  const rates = await fetchRates(fetchFn);
  const doc = await ExchangeRate.create({ base: BASE_CURRENCY, rates, source: new URL(env.EXCHANGE_RATE_URL).hostname, fetchedAt: new Date() });
  const old = await ExchangeRate.find().sort({ fetchedAt: -1 }).skip(KEEP_SNAPSHOTS).select('_id').lean();
  if (old.length) await ExchangeRate.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  return doc;
}

export async function getLatestRates() {
  const doc = await ExchangeRate.findOne().sort({ fetchedAt: -1 }).lean();
  if (!doc) return null;
  return { rates: doc.rates as unknown as Record<string, number>, fetchedAt: doc.fetchedAt };
}

export async function refreshIfStale(fetchFn: typeof fetch = fetch, maxAgeMs = REFRESH_AFTER_MS) {
  const latest = await getLatestRates();
  if (latest && Date.now() - latest.fetchedAt.getTime() < maxAgeMs) return false;
  await refreshRates(fetchFn);
  return true;
}

/** What the public /currencies endpoint returns. Never throws: with no rates, only EUR is offered. */
export async function currencySnapshot() {
  const latest = await getLatestRates();
  const rates = latest?.rates ?? { [BASE_CURRENCY]: 1 };
  const countries = Object.entries(COUNTRY_CURRENCY)
    .filter(([, currency]) => rates[currency] !== undefined)
    .map(([code, currency]) => ({ code, currency }))
    .sort((a, b) => a.code.localeCompare(b.code));
  return {
    base: BASE_CURRENCY,
    rates,
    countries,
    fetchedAt: latest?.fetchedAt ?? null,
    stale: !latest || Date.now() - latest.fetchedAt.getTime() > STALE_AFTER_MS,
    attribution: 'Rates By Exchange Rate API',
  };
}
