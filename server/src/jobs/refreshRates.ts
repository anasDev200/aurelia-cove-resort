import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { refreshRates } from '../services/exchangeRates.js';

try {
  await connectDb();
  const doc = await refreshRates();
  console.log(`Stored ${(doc.rates as unknown as Map<string, number>).size} rates from ${doc.source}.`);
} catch (err) {
  console.error('Refresh failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
