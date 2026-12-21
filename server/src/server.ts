import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));

connectDb()
  .then(() => console.log('MongoDB connected'))
  .catch((err: unknown) => {
    console.error('MongoDB connection failed:', err instanceof Error ? err.message : err);
    console.error('API is running, but /api/v1/health will report 503 until the database is reachable.');
  });
