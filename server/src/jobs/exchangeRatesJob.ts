import { refreshIfStale } from '../services/exchangeRates.js';

const EVERY_MS = 6 * 3600 * 1000;

async function tick() {
  try {
    if (await refreshIfStale()) console.log('Exchange rates refreshed.');
  } catch (err) {
    // Keep serving the last stored rates; try again next tick.
    console.error('Exchange rate refresh failed:', err instanceof Error ? err.message : err);
  }
}

export function startExchangeRateJob() {
  void tick();
  setInterval(() => void tick(), EVERY_MS).unref();
}
