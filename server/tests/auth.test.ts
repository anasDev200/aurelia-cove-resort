import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/index.js';
import { API, GOOD_PASSWORD, client, connect, createUser, disconnect, reset, signupBody } from './helpers.js';

beforeAll(connect);
afterAll(disconnect);
beforeEach(reset);

const sidOf = (res: request.Response) =>
  ((res.headers['set-cookie'] as unknown as string[] | undefined) ?? []).find((c) => c.startsWith('aurelia.sid='))?.split(';')[0];

describe('CSRF', () => {
  it('rejects a mutating request with no token', async () => {
    const res = await request(createApp()).post(`${API}/auth/login`).send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('CSRF_INVALID');
  });
  it('rejects a wrong token', async () => {
    const c = await client();
    const res = await c.agent.post(`${API}/auth/login`).set('X-CSRF-Token', 'f'.repeat(64)).send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(403);
  });
  it('rejects a token of the wrong length without throwing', async () => {
    const c = await client();
    const res = await c.agent.post(`${API}/auth/login`).set('X-CSRF-Token', 'short').send({});
    expect(res.status).toBe(403);
  });
  it('does not require a token for GET', async () => {
    expect((await request(createApp()).get(`${API}/auth/me`)).status).toBe(401);
  });
});

describe('signup', () => {
  it('creates a guest, signs them in and never leaks secrets', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody({ email: '  Guest@Example.TEST ', name: '  Ada   Lovelace ' }));
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Ada Lovelace', email: 'guest@example.test', role: 'guest' });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    const stored = await User.findOne({ email: 'guest@example.test' }).select('+passwordHash');
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(stored?.passwordHash).not.toContain(GOOD_PASSWORD);
    expect((await c.get('/auth/me')).status).toBe(200);
  });

  it('ignores any attempt to choose a role (mass assignment)', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody({ role: 'admin' }));
    expect(res.status).toBe(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it.each([
    ['missing name', { name: undefined }],
    ['name too short', { name: 'A' }],
    ['name only whitespace', { name: '     ' }],
    ['name only digits', { name: '12345' }],
    ['name with angle brackets', { name: '<script>alert(1)</script>' }],
    ['name too long', { name: 'a'.repeat(101) }],
    ['name not a string', { name: { $gt: '' } }],
    ['invalid email', { email: 'not-an-email' }],
    ['email too long', { email: `${'a'.repeat(250)}@x.co` }],
    ['email as object (NoSQL injection)', { email: { $ne: null } }],
    ['password too short', { password: 'Ab1' }],
    ['password without number', { password: 'OnlyLettersHere' }],
    ['password without letter', { password: '1234567890123' }],
    ['password over 72 bytes', { password: `A1${'x'.repeat(80)}` }],
    ['multibyte password over 72 bytes', { password: `A1${'é'.repeat(40)}` }],
    ['common password', { password: 'Password1234' }],
    ['password equals email', { email: 'longenough1@example.test', password: 'longenough1@example.test' }],
    ['invalid country', { country: 'Pakistan' }],
    ['invalid currency', { preferredCurrency: 'EURO' }],
    ['unknown field', { isActive: false }],
  ])('rejects %s', async (_label, over) => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody(over));
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects an empty object', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', {});
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('returns per-field errors', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody({ email: 'bad', password: 'short' }));
    const paths = res.body.errors.map((e: { path: string }) => e.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('accepts a unicode name and stores country/currency normalised', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody({ name: 'José Müller-Łukasz', country: 'pk', preferredCurrency: 'pkr' }));
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'José Müller-Łukasz', country: 'PK', preferredCurrency: 'PKR' });
  });

  it('rejects a duplicate email regardless of case', async () => {
    const c = await client();
    expect((await c.post('/auth/signup', signupBody())).status).toBe(201);
    const c2 = await client();
    const res = await c2.post('/auth/signup', signupBody({ email: 'GUEST@example.test' }));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('lets only one of two simultaneous signups with the same email win', async () => {
    const [a, b] = await Promise.all([client(), client()]);
    const results = await Promise.all([a.post('/auth/signup', signupBody()), b.post('/auth/signup', signupBody())]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
  });
});

describe('request body edge cases', () => {
  it('rejects malformed JSON with 400', async () => {
    const c = await client();
    const res = await c.agent.post(`${API}/auth/login`).set('X-CSRF-Token', c.csrf()).set('Content-Type', 'application/json').send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });
  it('rejects a JSON array body', async () => {
    const c = await client();
    const res = await c.post('/auth/login', [1, 2]);
    expect(res.status).toBe(400);
  });
  it('rejects a non-JSON content type', async () => {
    const c = await client();
    const res = await c.agent.post(`${API}/auth/login`).set('X-CSRF-Token', c.csrf()).set('Content-Type', 'text/plain').send('email=a');
    expect(res.status).toBe(400);
  });
  it('rejects an oversized body with 413', async () => {
    const c = await client();
    const res = await c.post('/auth/signup', signupBody({ name: 'x'.repeat(200_000) }));
    expect(res.status).toBe(413);
  });
  it('returns the standard shape for unknown routes', async () => {
    const res = await request(createApp()).get(`${API}/does-not-exist`);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, code: 'NOT_FOUND' });
  });
  it('does not echo stack traces', async () => {
    const c = await client();
    const res = await c.agent.post(`${API}/auth/login`).set('X-CSRF-Token', c.csrf()).set('Content-Type', 'application/json').send('{bad');
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.(js|ts):\d+/);
  });
});

describe('login', () => {
  beforeEach(async () => {
    await createUser();
  });

  it('signs in with the right credentials, email case-insensitive', async () => {
    const c = await client();
    const res = await c.post('/auth/login', { email: '  SEEDED@example.test ', password: GOOD_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('seeded@example.test');
    expect((await c.get('/auth/me')).body.data.user.name).toBe('Seeded User');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const c = await client();
    const wrong = await c.post('/auth/login', { email: 'seeded@example.test', password: 'Wrong-Password-1' });
    const unknown = await c.post('/auth/login', { email: 'nobody@example.test', password: 'Wrong-Password-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
  });

  it.each([
    ['missing password', { email: 'seeded@example.test' }],
    ['empty password', { email: 'seeded@example.test', password: '' }],
    ['missing email', { password: GOOD_PASSWORD }],
    ['email as NoSQL operator', { email: { $ne: '' }, password: GOOD_PASSWORD }],
    ['password as NoSQL operator', { email: 'seeded@example.test', password: { $ne: '' } }],
    ['extra field', { email: 'seeded@example.test', password: GOOD_PASSWORD, role: 'admin' }],
    ['absurdly long password', { email: 'seeded@example.test', password: 'a'.repeat(5000) }],
  ])('rejects %s without signing in', async (_l, body) => {
    const c = await client();
    const res = await c.post('/auth/login', body);
    expect(res.status).toBe(400);
    expect((await c.get('/auth/me')).status).toBe(401);
  });

  it('refuses a disabled account even with the right password', async () => {
    await User.updateOne({ email: 'seeded@example.test' }, { isActive: false });
    const c = await client();
    const res = await c.post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_DISABLED');
  });

  it('issues a new session id on login (no session fixation)', async () => {
    const c = await client();
    const before = sidOf(await c.get('/auth/csrf'));
    const login = await c.post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD });
    const after = sidOf(login);
    expect(after).toBeTruthy();
    expect(after).not.toBe(before);
  });

  it('a pre-login session id cannot be reused after login', async () => {
    const attacker = await client();
    const planted = (await attacker.get('/auth/csrf')).headers['set-cookie'];
    const victim = await client();
    await victim.post('/auth/login', { email: 'seeded@example.test', password: GOOD_PASSWORD });
    const replay = await request(createApp()).get(`${API}/auth/me`).set('Cookie', planted as unknown as string[]);
    expect(replay.status).toBe(401);
  });
});

describe('session lifecycle', () => {
  it('logout ends the session and the old cookie stops working', async () => {
    const c = await client();
    const login = await c.post('/auth/signup', signupBody());
    const cookie = login.headers['set-cookie'] as unknown as string[];
    expect((await c.post('/auth/logout')).status).toBe(200);
    expect((await c.get('/auth/me')).status).toBe(401);
    const replay = await request(createApp()).get(`${API}/auth/me`).set('Cookie', cookie);
    expect(replay.status).toBe(401);
  });
  it('logout is idempotent when nobody is signed in', async () => {
    const c = await client();
    expect((await c.post('/auth/logout')).status).toBe(200);
    await c.refreshCsrf(); // the session is gone, so a client must fetch a new token
    expect((await c.post('/auth/logout')).status).toBe(200);
  });
  it('rejects a tampered session cookie', async () => {
    const res = await request(createApp()).get(`${API}/auth/me`).set('Cookie', 'aurelia.sid=s%3Aforged.signature');
    expect(res.status).toBe(401);
  });
  it('signs a user out as soon as their account is disabled', async () => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    await User.updateOne({ email: 'guest@example.test' }, { isActive: false });
    const res = await c.get('/auth/me');
    expect(res.status).toBe(401);
    expect((await c.get('/auth/me')).status).toBe(401);
  });
  it('signs a user out if their account is deleted', async () => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    await User.deleteMany({});
    expect((await c.get('/auth/me')).status).toBe(401);
  });
});

describe('profile', () => {
  it('requires sign-in', async () => {
    const c = await client();
    expect((await c.patch('/auth/me', { name: 'New Name' })).status).toBe(401);
  });
  it('updates, normalises and clears fields', async () => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    const res = await c.patch('/auth/me', { name: ' New   Name ', phone: '+44 20 7946 0958', country: 'gb', preferredCurrency: 'gbp' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ name: 'New Name', phone: '+44 20 7946 0958', country: 'GB', preferredCurrency: 'GBP' });
    const cleared = await c.patch('/auth/me', { phone: '' });
    expect(cleared.body.data.user.phone).toBeNull();
  });
  it.each([
    ['empty body', {}],
    ['email change', { email: 'other@example.test' }],
    ['role escalation', { role: 'admin' }],
    ['isActive', { isActive: true }],
    ['passwordHash', { passwordHash: 'x' }],
    ['bad phone', { phone: 'abc' }],
    ['phone too short', { phone: '12345' }],
    ['bad country', { country: 'XYZ' }],
    ['name too short', { name: 'A' }],
  ])('rejects %s', async (_l, body) => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    const res = await c.patch('/auth/me', body);
    expect(res.status).toBe(400);
    const u = await User.findOne({ email: 'guest@example.test' });
    expect(u?.role).toBe('guest');
  });
  it('cannot modify another user', async () => {
    const other = await createUser();
    const c = await client();
    await c.post('/auth/signup', signupBody());
    await c.patch('/auth/me', { name: 'Mine Only' });
    expect((await User.findById(other._id))?.name).toBe('Seeded User');
  });
});

describe('change password', () => {
  const NEW = 'Moonlit-Terrace-77';
  it('requires sign-in', async () => {
    const c = await client();
    expect((await c.post('/auth/change-password', { currentPassword: GOOD_PASSWORD, newPassword: NEW })).status).toBe(401);
  });
  it.each([
    ['wrong current password', { currentPassword: 'Nope-Nope-123', newPassword: NEW }, 'INVALID_CURRENT_PASSWORD'],
    ['same password', { currentPassword: GOOD_PASSWORD, newPassword: GOOD_PASSWORD }, 'VALIDATION_ERROR'],
    ['weak new password', { currentPassword: GOOD_PASSWORD, newPassword: 'short1' }, 'VALIDATION_ERROR'],
    ['missing current', { newPassword: NEW }, 'VALIDATION_ERROR'],
  ])('rejects %s', async (_l, body, code) => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    const res = await c.post('/auth/change-password', body);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe(code);
  });
  it('changes the password, keeps this device signed in and signs out others', async () => {
    const phone = await client();
    await phone.post('/auth/signup', signupBody());
    const laptop = await client();
    await laptop.post('/auth/login', { email: 'guest@example.test', password: GOOD_PASSWORD });
    expect((await laptop.get('/auth/me')).status).toBe(200);

    const res = await phone.post('/auth/change-password', { currentPassword: GOOD_PASSWORD, newPassword: NEW });
    expect(res.status).toBe(200);
    expect((await phone.get('/auth/me')).status).toBe(200);
    expect((await laptop.get('/auth/me')).status).toBe(401);

    const fresh = await client();
    expect((await fresh.post('/auth/login', { email: 'guest@example.test', password: GOOD_PASSWORD })).status).toBe(401);
    expect((await fresh.post('/auth/login', { email: 'guest@example.test', password: NEW })).status).toBe(200);
  });
});

describe('authorization', () => {
  it('rejects anonymous users from admin APIs with 401', async () => {
    const c = await client();
    expect((await c.get('/admin/session')).status).toBe(401);
  });
  it('rejects guests from admin APIs with 403', async () => {
    const c = await client();
    await c.post('/auth/signup', signupBody());
    const res = await c.get('/admin/session');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });
  it('lets an admin in, and takes access away when the role is removed', async () => {
    await createUser({ email: 'boss@example.test', role: 'admin' });
    const c = await client();
    await c.post('/auth/login', { email: 'boss@example.test', password: GOOD_PASSWORD });
    expect((await c.get('/admin/session')).status).toBe(200);
    await User.updateOne({ email: 'boss@example.test' }, { role: 'guest' });
    expect((await c.get('/admin/session')).status).toBe(403);
  });
});

describe('rate limiting', () => {
  it('throttles repeated wrong passwords for one account only', async () => {
    await createUser();
    await createUser({ email: 'other@example.test' });
    const app = createApp({ rateLimit: { authMax: 1000, loginFailMax: 3 } });
    const c = await client(app);
    const bad = { email: 'seeded@example.test', password: 'Wrong-Password-1' };
    for (let i = 0; i < 3; i++) expect((await c.post('/auth/login', bad)).status).toBe(401);
    const blocked = await c.post('/auth/login', bad);
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
    expect((await c.post('/auth/login', { email: 'other@example.test', password: GOOD_PASSWORD })).status).toBe(200);
  });
  it('caps total signup/login attempts per IP', async () => {
    const app = createApp({ rateLimit: { authMax: 3, loginFailMax: 100 } });
    const c = await client(app);
    for (let i = 0; i < 3; i++) await c.post('/auth/login', { email: 'x@example.test', password: 'Wrong-Password-1' });
    expect((await c.post('/auth/signup', signupBody())).status).toBe(429);
  });
});

describe('misc', () => {
  it('does not grant CORS access to other origins', async () => {
    const res = await request(createApp()).get(`${API}/auth/csrf`).set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('allows the configured client origin with credentials', async () => {
    const res = await request(createApp()).get(`${API}/auth/csrf`).set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
  it('keeps /health available without a session', async () => {
    const res = await request(createApp()).get(`${API}/health`);
    expect([200, 503]).toContain(res.status);
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
