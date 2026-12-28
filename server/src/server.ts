import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import { startExchangeRateJob } from './jobs/exchangeRatesJob.js';
import { startBookingJobs } from './jobs/bookingJobs.js';

const app = createApp();

app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));

const RETRY_MS = 10_000;

async function connectWithRetry(): Promise<void> {
  for (;;) {
    try {
      await connectDb();
      console.log('MongoDB connected');
      startExchangeRateJob();
      startBookingJobs();
      return;
    } catch (err) {
      console.error('MongoDB connection failed:', err instanceof Error ? err.message : err);
      console.error(`/api/v1/health reports 503 until the database is reachable. Retrying in ${RETRY_MS / 1000}s...`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
}

void connectWithRetry();
