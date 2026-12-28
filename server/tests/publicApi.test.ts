import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { ExchangeRate, Facility, Faq, Offer, Page, RoomType, SiteSettings } from '../src/models/index.js';
import { API, connect, disconnect } from './helpers.js';

const app = createApp();
const get = (path: string) => request(app).get(`${API}${path}`);

const room = (over: Record<string, unknown> = {}) => ({
  name: 'Deluxe Room', slug: 'deluxe-room', category: 'room', shortDescription: 'Short.', description: 'Long description.',
  maxAdults: 2, maxChildren: 1, maxGuests: 3, bedConfiguration: '1 king', roomSize: 30, amenities: ['Wi-Fi'], basePricePerNight: 19500,
  isPublished: true, sortOrder: 1, ...over,
});
const day = 86_400_000;

beforeAll(connect);
afterAll(disconnect);
beforeEach(async () => {
  await Promise.all([RoomType, Facility, Faq, Page, Offer, SiteSettings, ExchangeRate].map((m) => m.deleteMany({})));
});

describe('GET /room-types', () => {
  it('returns published rooms in sort order with no internal fields', async () => {
    await RoomType.create([room({ name: 'B', slug: 'b', sortOrder: 2 }), room({ name: 'A', slug: 'a', sortOrder: 1 })]);
    const res = await get('/room-types');
    expect(res.status).toBe(200);
    expect(res.body.data.roomTypes.map((r: { slug: string }) => r.slug)).toEqual(['a', 'b']);
    const r = res.body.data.roomTypes[0];
    expect(r).toMatchObject({ basePricePerNight: 19500, currency: 'EUR', maxGuests: 3 });
    expect(r).not.toHaveProperty('isPublished');
    expect(r).not.toHaveProperty('isArchived');
    expect(r).not.toHaveProperty('__v');
    expect(r).not.toHaveProperty('description'); // list cards stay small
  });

  it('hides unpublished and archived rooms', async () => {
    await RoomType.create([room({ slug: 'live' }), room({ slug: 'draft', isPublished: false }), room({ slug: 'old', isArchived: true })]);
    const res = await get('/room-types');
    expect(res.body.data.roomTypes.map((r: { slug: string }) => r.slug)).toEqual(['live']);
  });

  it('filters by category and rejects unknown categories and operator injection', async () => {
    await RoomType.create([room({ slug: 'r' }), room({ slug: 's', category: 'suite' })]);
    expect((await get('/room-types?category=suite')).body.data.roomTypes).toHaveLength(1);
    expect((await get('/room-types?category=castle')).status).toBe(400);
    expect((await get('/room-types?category=room&category=suite')).status).toBe(400); // repeated key becomes an array
    const operator = await get('/room-types?category[$ne]=room'); // never reaches MongoDB as an operator
    expect(operator.status).toBe(200);
    expect(operator.body.data.roomTypes).toHaveLength(2);
  });

  it('returns an empty list, not an error, when there are no rooms', async () => {
    const res = await get('/room-types');
    expect(res.status).toBe(200);
    expect(res.body.data.roomTypes).toEqual([]);
  });

  it('sets no cookie and allows short caching', async () => {
    const res = await get('/room-types');
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.headers['cache-control']).toMatch(/public/);
  });
});

describe('GET /room-types/:slug', () => {
  it('returns full detail', async () => {
    await RoomType.create(room());
    const res = await get('/room-types/deluxe-room');
    expect(res.status).toBe(200);
    expect(res.body.data.roomType).toMatchObject({ slug: 'deluxe-room', description: 'Long description.', amenities: ['Wi-Fi'] });
  });
  it.each(['missing', 'UPPER', 'has space', 'a'.repeat(200), '%00', '..%2f..%2fetc', '{"$ne":null}', '-bad-', 'a--b'])('404 for %j', async (slug) => {
    await RoomType.create(room());
    expect((await get(`/room-types/${encodeURIComponent(slug)}`)).status).toBe(404);
  });
  it('404 for an unpublished or archived room', async () => {
    await RoomType.create([room({ slug: 'draft', isPublished: false }), room({ slug: 'old', isArchived: true })]);
    expect((await get('/room-types/draft')).status).toBe(404);
    expect((await get('/room-types/old')).status).toBe(404);
  });
  it('never caches a 404 and never caches non-public routes', async () => {
    expect((await get('/room-types/missing')).headers['cache-control'] ?? '').not.toMatch(/public/);
    expect((await get('/auth/me')).headers['cache-control'] ?? '').not.toMatch(/public/);
  });
});

describe('facilities and FAQs', () => {
  it('lists published facilities, flagging staff-only areas', async () => {
    await Facility.create([
      { name: 'Pool', slug: 'pool', kind: 'pool', summary: 's', description: 'd', sortOrder: 2 },
      { name: 'Kitchen', slug: 'kitchen', kind: 'dining', summary: 's', description: 'd', staffOnly: true, sortOrder: 1 },
      { name: 'Hidden', slug: 'hidden', kind: 'other', summary: 's', description: 'd', isPublished: false },
    ]);
    const res = await get('/facilities');
    expect(res.body.data.facilities.map((f: { slug: string }) => f.slug)).toEqual(['kitchen', 'pool']);
    expect(res.body.data.facilities[0].staffOnly).toBe(true);
  });
  it('lists published FAQs in order', async () => {
    await Faq.create([
      { topic: 'B', question: 'Second?', answer: 'two', sortOrder: 2 },
      { topic: 'A', question: 'First?', answer: 'one', sortOrder: 1 },
      { topic: 'A', question: 'Draft?', answer: 'x', sortOrder: 0, isPublished: false },
    ]);
    const res = await get('/faqs');
    expect(res.body.data.faqs.map((f: { question: string }) => f.question)).toEqual(['First?', 'Second?']);
  });
});

describe('pages', () => {
  beforeEach(async () => {
    await Page.create([
      { slug: 'terms', title: 'Terms', body: 'Draft text', isDraft: true },
      { slug: 'hidden', title: 'Hidden', body: 'x', isPublished: false },
    ]);
  });
  it('returns a page with its draft flag', async () => {
    const res = await get('/pages/terms');
    expect(res.body.data.page).toMatchObject({ slug: 'terms', title: 'Terms', isDraft: true });
  });
  it('404 for unpublished, unknown or malformed slugs', async () => {
    for (const s of ['hidden', 'nope', 'BAD', '%20', 'a/b']) expect((await get(`/pages/${encodeURIComponent(s)}`)).status).toBe(404);
  });
});

describe('offers', () => {
  it('shows only published offers that are currently valid', async () => {
    const base = { summary: 's', isPublished: true };
    await Offer.create([
      { ...base, title: 'Now', slug: 'now', validFrom: new Date(Date.now() - day), validTo: new Date(Date.now() + day) },
      { ...base, title: 'Expired', slug: 'expired', validFrom: new Date(Date.now() - 3 * day), validTo: new Date(Date.now() - day) },
      { ...base, title: 'Soon', slug: 'soon', validFrom: new Date(Date.now() + day), validTo: new Date(Date.now() + 3 * day) },
      { ...base, title: 'Draft', slug: 'draft', isPublished: false, validFrom: new Date(Date.now() - day), validTo: new Date(Date.now() + day) },
    ]);
    const res = await get('/offers');
    expect(res.body.data.offers.map((o: { slug: string }) => o.slug)).toEqual(['now']);
  });
});

describe('settings and currencies', () => {
  it('returns public settings, 404 when none exist', async () => {
    expect((await get('/settings')).status).toBe(404);
    await SiteSettings.create({ key: 'main', resortName: 'Aurelia Cove Resort', timezone: 'Europe/Rome', checkInTime: '15:00', checkOutTime: '11:00' });
    const res = await get('/settings');
    expect(res.body.data.settings).toMatchObject({ resortName: 'Aurelia Cove Resort', baseCurrency: 'EUR', checkInTime: '15:00' });
    expect(res.body.data.settings).not.toHaveProperty('_id');
  });
  it('always answers /currencies, even with no stored rates', async () => {
    const res = await get('/currencies');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ base: 'EUR', rates: { EUR: 1 }, stale: true, fetchedAt: null });
  });
  it('returns stored rates and eligible countries', async () => {
    await ExchangeRate.create({ rates: { EUR: 1, USD: 1.07, PKR: 296 }, source: 'test', fetchedAt: new Date() });
    const res = await get('/currencies');
    expect(res.body.data.stale).toBe(false);
    expect(res.body.data.rates.PKR).toBe(296);
    expect(res.body.data.countries).toContainEqual({ code: 'PK', currency: 'PKR' });
    expect(res.body.data.countries).toContainEqual({ code: 'DE', currency: 'EUR' });
    expect(res.body.data.countries.find((c: { code: string }) => c.code === 'GB')).toBeUndefined();
  });
});
