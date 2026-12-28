import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { createApiRouter } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import type { RateLimitOptions } from './middleware/rateLimit.js';

export function createApp(options: { rateLimit?: RateLimitOptions } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1); // correct client IPs + secure cookies behind a proxy
  app.use(helmet());
  app.use(cors({ origin: [env.CLIENT_ORIGIN], credentials: true }));
  app.use('/api/v1/webhooks/stripe', express.raw({ type: 'application/json', limit: '100kb' })); // raw bytes for signature checks
  app.use(express.json({ limit: '100kb' }));
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-csrf-token"]'], serializers: { req: (r) => ({ method: r.method, url: r.url }), res: (r) => ({ statusCode: r.statusCode }) } }));
  }
  app.use('/api/v1', createApiRouter(options.rateLimit));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
