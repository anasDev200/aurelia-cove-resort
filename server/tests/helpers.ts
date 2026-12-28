import request from 'supertest';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User } from '../src/models/index.js';

export const API = '/api/v1';
export const GOOD_PASSWORD = 'Sunrise-Harbor-42';

export async function connect() {
  await mongoose.connect(process.env.MONGODB_URI!);
  await User.init();
}
export async function disconnect() {
  await mongoose.disconnect();
}
export const reset = () => Promise.all([User.deleteMany({}), mongoose.connection.collection('sessions').deleteMany({})]);

/** A cookie-keeping client that automatically sends the CSRF token on mutating requests. */
export async function client(app = createApp({ rateLimit: { authMax: 1000, loginFailMax: 1000 } })) {
  const agent = request.agent(app);
  let token = (await agent.get(`${API}/auth/csrf`)).body.data.csrfToken as string;
  const withToken = (r: request.Test) => r.set('X-CSRF-Token', token);
  const capture = (res: request.Response) => {
    if (res.body?.data?.csrfToken) token = res.body.data.csrfToken;
    return res;
  };
  return {
    agent,
    get: (url: string) => agent.get(`${API}${url}`),
    post: async (url: string, body?: unknown) => capture(await withToken(agent.post(`${API}${url}`)).send(body as object)),
    patch: async (url: string, body?: unknown) => capture(await withToken(agent.patch(`${API}${url}`)).send(body as object)),
    csrf: () => token,
    refreshCsrf: async () => {
      token = (await agent.get(`${API}/auth/csrf`)).body.data.csrfToken as string;
    },
  };
}

export const signupBody = (over: Record<string, unknown> = {}) => ({
  name: 'Test Guest', email: 'guest@example.test', password: GOOD_PASSWORD, ...over,
});

export async function createUser(over: Record<string, unknown> = {}) {
  return User.create({
    name: 'Seeded User', email: 'seeded@example.test', passwordHash: await bcrypt.hash(GOOD_PASSWORD, 4), role: 'guest', ...over,
  });
}
