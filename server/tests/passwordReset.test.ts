import crypto from 'node:crypto';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { PasswordResetToken, User } from '../src/models/index.js';
import { testOutbox } from '../src/services/mailer.js';
import { GOOD_PASSWORD, client, connect, createUser, disconnect, reset } from './helpers.js';

const NEW = 'Moonlit-Terrace-77';

beforeAll(connect);
afterAll(disconnect);
beforeEach(async () => {
  await reset();
  await PasswordResetToken.deleteMany({});
  testOutbox.length = 0;
});

/** The route replies before the email is sent, so wait for it. */
async function waitForMail(count = 1) {
  for (let i = 0; i < 100 && testOutbox.length < count; i++) await new Promise((r) => setTimeout(r, 50));
  return testOutbox;
}
const tokenFrom = (mail: { text: string }) => /token=([a-f0-9]{64})/.exec(mail.text)![1]!;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

async function requestToken(email = 'seeded@example.test') {
  const c = await client();
  expect((await c.post('/auth/forgot-password', { email })).status).toBe(200);
  const outbox = await waitForMail();
  return { c, token: tokenFrom(outbox[outbox.length - 1]!) };
}

describe('POST /auth/forgot-password', () => {
  it('emails a reset link to a registered user and stores only a hash', async () => {
    await createUser({ name: 'Ada <b>Bold</b>' });
    const { token } = await requestToken();
    expect(testOutbox).toHaveLength(1);
    const mail = testOutbox[0]!;
    expect(mail.to).toBe('seeded@example.test');
    expect(mail.text).toContain('http://localhost:5173/reset-password?token=');
    expect(mail.html).not.toContain('<b>Bold</b>'); // name is HTML-escaped
    const stored = await PasswordResetToken.findOne();
    expect(stored?.tokenHash).toBe(sha(token));
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('gives the same answer for unknown emails and sends nothing', async () => {
    await createUser();
    const c = await client();
    const known = await c.post('/auth/forgot-password', { email: 'seeded@example.test' });
    const unknown = await c.post('/auth/forgot-password', { email: 'nobody@example.test' });
    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    await waitForMail();
    await new Promise((r) => setTimeout(r, 300));
    expect(testOutbox).toHaveLength(1);
    expect(JSON.stringify(known.body)).not.toMatch(/[a-f0-9]{64}/); // never returns the token
  });

  it('sends nothing for a disabled account', async () => {
    await createUser({ isActive: false });
    const c = await client();
    expect((await c.post('/auth/forgot-password', { email: 'seeded@example.test' })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 400));
    expect(testOutbox).toHaveLength(0);
    expect(await PasswordResetToken.countDocuments()).toBe(0);
  });

  it('invalidates the previous link when a new one is requested', async () => {
    await createUser();
    const first = await requestToken();
    testOutbox.length = 0;
    const second = await requestToken();
    expect(second.token).not.toBe(first.token);
    expect((await second.c.post('/auth/reset-password', { token: first.token, newPassword: NEW })).status).toBe(400);
    expect((await second.c.post('/auth/reset-password', { token: second.token, newPassword: NEW })).status).toBe(200);
  });

  it.each([
    ['missing email', {}],
    ['invalid email', { email: 'nope' }],
    ['email as object', { email: { $ne: '' } }],
    ['extra field', { email: 'a@b.co', role: 'admin' }],
  ])('rejects %s', async (_l, body) => {
    const c = await client();
    expect((await c.post('/auth/forgot-password', body)).status).toBe(400);
  });

  it('limits repeated requests for one address', async () => {
    await createUser();
    const c = await client(createApp({ rateLimit: { authMax: 1000, loginFailMax: 1000, forgotMax: 2 } }));
    for (let i = 0; i < 2; i++) expect((await c.post('/auth/forgot-password', { email: 'seeded@example.test' })).status).toBe(200);
    const blocked = await c.post('/auth/forgot-password', { email: 'seeded@example.test' });
    expect(blocked.status).toBe(429);
    expect((await c.post('/auth/forgot-password', { email: 'other@example.test' })).status).toBe(200);
  });
});

describe('POST /auth/reset-password', () => {
  beforeEach(async () => {
    await createUser();
  });

  it('sets the new password, ends all sessions and cannot be reused', async () => {
    const laptop = await client();
    await laptop.post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD });
    expect((await laptop.get('/auth/me')).status).toBe(200);

    const { c, token } = await requestToken();
    const res = await c.post('/auth/reset-password', { token, newPassword: NEW });
    expect(res.status).toBe(200);
    expect(await PasswordResetToken.countDocuments()).toBe(0);

    expect((await laptop.get('/auth/me')).status).toBe(401); // old session is gone
    const fresh = await client();
    expect((await fresh.post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD })).status).toBe(401);
    expect((await fresh.post('/auth/login', { email: 'seeded@example.test', password: NEW })).status).toBe(200);

    const again = await c.post('/auth/reset-password', { token, newPassword: 'Another-Pass-99' });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe('INVALID_TOKEN');
  });

  it('does not sign the user in by itself', async () => {
    const { c, token } = await requestToken();
    await c.post('/auth/reset-password', { token, newPassword: NEW });
    expect((await c.get('/auth/me')).status).toBe(401);
  });

  it('rejects a token that was never issued', async () => {
    const c = await client();
    const res = await c.post('/auth/reset-password', { token: 'a'.repeat(64), newPassword: NEW });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('rejects an expired token', async () => {
    const { c, token } = await requestToken();
    await PasswordResetToken.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });
    const res = await c.post('/auth/reset-password', { token, newPassword: NEW });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_TOKEN');
    expect((await (await client()).post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD })).status).toBe(200);
  });

  it.each([
    ['too short', 'a'.repeat(10)],
    ['not hex', `${'g'.repeat(64)}`],
    ['uppercase', 'A'.repeat(64)],
    ['too long', 'a'.repeat(65)],
    ['empty', ''],
  ])('rejects a malformed token (%s)', async (_l, token) => {
    const c = await client();
    const res = await c.post('/auth/reset-password', { token, newPassword: NEW });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a token sent as an object (NoSQL injection)', async () => {
    await requestToken();
    const c = await client();
    const res = await c.post('/auth/reset-password', { token: { $ne: '' }, newPassword: NEW });
    expect(res.status).toBe(400);
    expect(await PasswordResetToken.countDocuments({ usedAt: { $exists: true } })).toBe(0);
  });

  it('rejects a weak password without using up the token', async () => {
    const { c, token } = await requestToken();
    for (const weak of ['short1', 'OnlyLettersHere', '1234567890123', 'Password1234']) {
      expect((await c.post('/auth/reset-password', { token, newPassword: weak })).status).toBe(400);
    }
    expect((await c.post('/auth/reset-password', { token, newPassword: NEW })).status).toBe(200);
  });

  it('rejects missing fields and unknown fields', async () => {
    const { c, token } = await requestToken();
    expect((await c.post('/auth/reset-password', { token })).status).toBe(400);
    expect((await c.post('/auth/reset-password', { newPassword: NEW })).status).toBe(400);
    expect((await c.post('/auth/reset-password', { token, newPassword: NEW, email: 'x@y.co' })).status).toBe(400);
  });

  it('lets only one of two simultaneous requests use the token', async () => {
    const { token } = await requestToken();
    const [a, b] = await Promise.all([client(), client()]);
    const results = await Promise.all([
      a.post('/auth/reset-password', { token, newPassword: NEW }),
      b.post('/auth/reset-password', { token, newPassword: 'Another-Pass-99' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('refuses to reset an account that was disabled after the email was sent', async () => {
    const { c, token } = await requestToken();
    await User.updateOne({ email: 'seeded@example.test' }, { isActive: false });
    expect((await c.post('/auth/reset-password', { token, newPassword: NEW })).status).toBe(400);
  });

  it('requires a CSRF token', async () => {
    const { token } = await requestToken();
    const c = await client();
    const res = await c.agent.post('/api/v1/auth/reset-password').send({ token, newPassword: NEW });
    expect(res.status).toBe(403);
  });
});
