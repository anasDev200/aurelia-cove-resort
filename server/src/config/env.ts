import 'dotenv/config';
import { z } from 'zod';

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    // lax works when client and API share a site (localhost, or one parent domain).
    // Use "none" only for a cross-site deployment; it forces Secure cookies.
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    SESSION_MAX_AGE_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    EXCHANGE_RATE_URL: z.string().url().default('https://open.er-api.com/v6/latest/EUR'),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    BOOKING_HOLD_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
    RESET_TOKEN_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
    // Email (optional). Without SMTP_* the reset link is printed in the server console outside production.
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().optional(),
  })
  .refine((e) => ![e.SMTP_HOST, e.SMTP_USER, e.SMTP_PASS, e.MAIL_FROM].some(Boolean) || [e.SMTP_HOST, e.SMTP_USER, e.SMTP_PASS, e.MAIL_FROM].every(Boolean), {
    message: 'Set all of SMTP_HOST, SMTP_USER, SMTP_PASS and MAIL_FROM, or none of them.',
    path: ['SMTP_HOST'],
  })
  .refine((e) => e.NODE_ENV !== 'production' || !e.SESSION_SECRET.startsWith('dev-'), {
    message: 'Use a real random SESSION_SECRET in production.',
    path: ['SESSION_SECRET'],
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
