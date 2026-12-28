import session from 'express-session';
import MongoStore from 'connect-mongo';
import { env } from '../config/env.js';

export const SESSION_COOKIE = 'aurelia.sid';
const secure = env.NODE_ENV === 'production' || env.COOKIE_SAMESITE === 'none';

export function sessionMiddleware() {
  return session({
    name: SESSION_COOKIE,
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false, // no cookie until something (login / CSRF token) is stored
    rolling: true, // activity renews the expiry
    proxy: env.NODE_ENV === 'production',
    store: MongoStore.create({ mongoUrl: env.MONGODB_URI, collectionName: 'sessions', ttl: env.SESSION_MAX_AGE_DAYS * 86400, touchAfter: 60 }),
    cookie: {
      httpOnly: true,
      secure,
      sameSite: env.COOKIE_SAMESITE,
      maxAge: env.SESSION_MAX_AGE_DAYS * 86400 * 1000,
    },
  });
}

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    issuedAt?: number; // ms; compared with User.passwordChangedAt
    csrfToken?: string;
  }
}
