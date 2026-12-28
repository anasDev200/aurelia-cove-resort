import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AccommodationUnit, AuditLog, Booking, RoomType, SiteSettings, User } from '../src/models/index.js';
import { setGateway } from '../src/services/payments.js';
import { cancelBooking, confirmPayment, expireUnpaidHolds, REFERENCE_RE } from '../src/services/bookings.js';
import { testOutbox } from '../src/services/mailer.js';
import { runNoShowAlerts } from '../src/services/noShow.js';
import { settings as seedSettings } from '../src/seed/data.js';
import { addDays, toDateOnly, parseDateOnly, todayIn } from '../src/utils/dates.js';
import { API, client, connect, createUser, disconnect, GOOD_PASSWORD, reset } from './helpers.js';
import { FakeGateway, signedEvent } from './fakeGateway.js';

const TZ = 'Europe/Rome';
const day = (offset: number) => toDateOnly(addDays(parseDateOnly(todayIn(TZ))!, offset));
const app = createApp({ rateLimit: { authMax: 1000, loginFailMax: 1000, bookingMax: 1000 } });
let gw: FakeGateway;
type Client = Awaited<ReturnType<typeof client>>;

async function world(units = 1) {
  await Promise.all([RoomType, AccommodationUnit, Booking, SiteSettings, AuditLog].map((m) => m.deleteMany({})));
  await SiteSettings.create({ ...seedSettings, timezone: TZ, checkInTime: '15:00', checkOutTime: '11:00', taxRatePercent: 10, noShowAlertMinutes: 120, maxStayNights: 14 });
  const room = await RoomType.create({
    name: 'Deluxe Room', slug: 'deluxe-room', category: 'room', shortDescription: 'Short.', description: 'Long.', maxAdults: 2, maxChildren: 1, maxGuests: 3,
    bedConfiguration: '1 king', roomSize: 30, amenities: ['Wi-Fi'], basePricePerNight: 20000, serviceChargePercent: 10, isPublished: true, sortOrder: 1,
  });
  const created = [];
  for (let i = 1; i <= units; i++) created.push(await AccommodationUnit.create({ roomType: room._id, unitCode: `D-10${i}`, floor: 1, status: 'active' }));
  return { room, units: created };
}

async function signedIn(email = 'guest@example.test', role = 'guest'): Promise<Client> {
  await createUser({ email, role, name: 'Test Guest' });
  const c = await client(app);
  const res = await c.post('/auth/login', { email, password: GOOD_PASSWORD });
  expect(res.status).toBe(200);
  return c;
}

const body = (over: Record<string, unknown> = {}) => ({
  roomTypeSlug: 'deluxe-room', checkIn: day(10), checkOut: day(12), adults: 2, children: 0, phone: '+39 06 1234 5678', ...over,
});

beforeAll(connect);
afterAll(disconnect);
beforeEach(async () => {
  await reset();
  await Booking.deleteMany({});
  testOutbox.length = 0;
  gw = new FakeGateway();
  setGateway(gw);
});
afterEach(() => setGateway(undefined));

const book = (c: Client, over: Record<string, unknown> = {}) => c.post('/bookings', body(over));

/** Books and pays: returns the confirmed booking reference. */
async function bookAndPay(c: Client, over: Record<string, unknown> = {}) {
  const res = await book(c, over);
  expect(res.status).toBeLessThan(300);
  const ref = res.body.data.booking.reference as string;
  gw.pay(gw.lastIntent().id);
  const v = await c.post(`/bookings/${ref}/verify-payment`);
  expect(v.body.data.result).toBe('confirmed');
  return ref;
}

/** Inserts a booking straight into the database (no payment flow). */
async function insertBooking(userId: unknown, roomId: unknown, unitId: unknown, ref: string, ci: number, co: number, status = 'confirmed') {
  return Booking.create({
    bookingReference: ref, user: userId, roomType: roomId, unit: unitId, checkIn: parseDateOnly(day(ci)), checkOut: parseDateOnly(day(co)), checkInAt: new Date(),
    nightCount: co - ci, adults: 1, guestDetails: { name: 'A B', email: 'a@b.test', phone: '1234567' },
    nightlyPriceSnapshot: 20000, subtotal: 20000, total: 20000, bookingStatus: status,
  });
}

const avail = (q: Record<string, unknown>) => request(app).get(`${API}/availability`).query(q);

describe('availability search', () => {
  it('shows the price breakdown and counts free units', async () => {
    await world(2);
    const res = await avail({ checkIn: day(10), checkOut: day(12), adults: 2, children: 0 });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const r = res.body.data.results[0];
    expect(r).toMatchObject({ available: true, availableUnits: 2, fits: true });
    expect(r.quote).toMatchObject({ nights: 2, subtotal: 40000, serviceCharge: 4000, taxes: 4400, total: 48400 });
  });

  it('only reports a room type as unavailable when every unit is taken', async () => {
    const { units, room } = await world(2);
    const guest = await createUser();
    await insertBooking(guest._id, room._id, units[0]._id, 'AC-AAAAA-AAAAA', 10, 12);
    const q = { checkIn: day(10), checkOut: day(12), adults: 2, children: 0 };
    let r = (await avail(q)).body.data.results[0];
    expect(r).toMatchObject({ available: true, availableUnits: 1 });
    await insertBooking(guest._id, room._id, units[1]._id, 'AC-AAAAA-BBBBB', 11, 13);
    r = (await avail(q)).body.data.results[0];
    expect(r).toMatchObject({ available: false, availableUnits: 0 });
  });

  it('allows adjacent stays: check-out day equals the next check-in day', async () => {
    const { units, room } = await world(1);
    const guest = await createUser();
    await insertBooking(guest._id, room._id, units[0]._id, 'AC-BBBBB-BBBBB', 10, 12);
    const after = await avail({ checkIn: day(12), checkOut: day(14), adults: 1, children: 0 });
    const before = await avail({ checkIn: day(8), checkOut: day(10), adults: 1, children: 0 });
    const overlap = await avail({ checkIn: day(11), checkOut: day(13), adults: 1, children: 0 });
    expect(after.body.data.results[0].available).toBe(true);
    expect(before.body.data.results[0].available).toBe(true);
    expect(overlap.body.data.results[0].available).toBe(false);
  });

  it('excludes maintenance and inactive units, and unpublished rooms', async () => {
    const { units, room } = await world(2);
    await AccommodationUnit.updateOne({ _id: units[0]._id }, { status: 'maintenance' });
    await AccommodationUnit.updateOne({ _id: units[1]._id }, { status: 'inactive' });
    const q = { checkIn: day(10), checkOut: day(12), adults: 1, children: 0 };
    expect((await avail(q)).body.data.results[0].available).toBe(false);
    await AccommodationUnit.updateMany({}, { status: 'active' });
    await RoomType.updateOne({ _id: room._id }, { isPublished: false });
    expect((await avail(q)).body.data.results).toHaveLength(0);
  });

  it('flags rooms that cannot fit the party', async () => {
    await world(1);
    const r = (await avail({ checkIn: day(10), checkOut: day(12), adults: 3, children: 0 })).body.data.results[0];
    expect(r.fits).toBe(false);
    expect(r.available).toBe(false);
  });

  it.each([
    ['past check-in', { checkIn: day(-1), checkOut: day(2) }],
    ['check-out before check-in', { checkIn: day(10), checkOut: day(9) }],
    ['zero nights', { checkIn: day(10), checkOut: day(10) }],
    ['impossible date', { checkIn: '2027-02-30', checkOut: '2027-03-02' }],
    ['garbage date', { checkIn: 'soon', checkOut: day(5) }],
    ['stay longer than the maximum', { checkIn: day(10), checkOut: day(40) }],
    ['zero adults', { adults: 0 }],
    ['negative children', { children: -1 }],
    ['absurd adults', { adults: 500 }],
    ['fractional adults', { adults: 1.5 }],
    ['more than two years ahead', { checkIn: day(900), checkOut: day(902) }],
  ])('rejects %s', async (_n, over) => {
    await world(1);
    const res = await avail({ checkIn: day(10), checkOut: day(12), adults: 2, children: 0, ...over });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a missing check-out (checkout is mandatory)', async () => {
    await world(1);
    expect((await avail({ checkIn: day(10) })).status).toBe(400);
  });

  it('accepts a one-night stay', async () => {
    await world(1);
    const res = await avail({ checkIn: day(10), checkOut: day(11), adults: 1, children: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data.results[0].quote.nights).toBe(1);
  });
});

describe('creating a booking', () => {
  it('requires sign-in', async () => {
    await world(1);
    expect((await book(await client(app))).status).toBe(401);
  });

  it('holds the room as pending and returns a payment secret and the server-side price', async () => {
    await world(1);
    const c = await signedIn();
    const res = await book(c);
    expect(res.status).toBe(201);
    expect(res.body.data.clientSecret).toMatch(/_secret$/);
    const b = res.body.data.booking;
    expect(b.reference).toMatch(REFERENCE_RE);
    expect(b.status).toBe('pending_payment');
    expect(b.price).toMatchObject({ currency: 'EUR', subtotal: 40000, serviceCharge: 4000, taxes: 4400, total: 48400, serviceChargePercent: 10, taxRatePercent: 10 });
    expect(b.unit).toBeNull();
    expect(gw.lastIntent().amount).toBe(48400);
    expect(JSON.stringify(res.body)).not.toMatch(/adminNote|intentId|tokenHash/);
  });

  it('refuses prices sent by the browser and always uses the server price', async () => {
    await world(1);
    const c = await signedIn();
    expect((await book(c, { total: 1, subtotal: 1, nightlyPrice: 1 })).status).toBe(400);
    const ok = await book(c);
    expect(ok.body.data.booking.price.total).toBe(48400);
  });

  it('returns PRICE_CHANGED if the price moved since the guest saw it', async () => {
    await world(1);
    const c = await signedIn();
    const res = await book(c, { expectedTotal: 12345 });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PRICE_CHANGED');
    expect(await Booking.countDocuments()).toBe(0);
    expect((await book(c, { expectedTotal: 48400 })).status).toBe(201);
  });

  it('reuses the same pending booking if the guest submits twice', async () => {
    await world(2);
    const c = await signedIn();
    const a = await book(c);
    const b = await book(c);
    expect(b.body.data.booking.reference).toBe(a.body.data.booking.reference);
    expect(await Booking.countDocuments()).toBe(1);
    expect(gw.intents.size).toBe(1);
  });

  it('limits how many unpaid holds one guest can keep', async () => {
    await world(5);
    const c = await signedIn();
    for (const n of [10, 20, 30]) expect((await book(c, { checkIn: day(n), checkOut: day(n + 1) })).status).toBe(201);
    const res = await book(c, { checkIn: day(40), checkOut: day(41) });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TOO_MANY_PENDING');
  });

  it.each([
    ['missing phone', { phone: undefined }],
    ['bad phone', { phone: 'abc' }],
    ['past date', { checkIn: day(-2), checkOut: day(1) }],
    ['checkout before checkin', { checkIn: day(10), checkOut: day(8) }],
    ['missing checkout', { checkOut: undefined }],
    ['too many guests', { adults: 2, children: 2 }],
    ['unknown room', { roomTypeSlug: 'no-such-room' }],
    ['bad slug', { roomTypeSlug: '../etc' }],
    ['note too long', { guestNote: 'x'.repeat(501) }],
    ['adults as text', { adults: '2' }],
    ['zero adults', { adults: 0 }],
    ['extra field', { role: 'admin' }],
  ])('rejects %s', async (_n, over) => {
    await world(1);
    const c = await signedIn();
    const res = await book(c, over);
    expect([400, 404]).toContain(res.status);
    expect(await Booking.countDocuments()).toBe(0);
  });

  it('returns a clear conflict when nothing is left', async () => {
    await world(1);
    const a = await signedIn('a@example.test');
    const b = await signedIn('b@example.test');
    await bookAndPay(a);
    const res = await book(b);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROOM_UNAVAILABLE');
  });

  it('never double-books one unit under concurrent requests', async () => {
    await world(1);
    const clients = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => signedIn(`${n}@example.test`)));
    const results = await Promise.all(clients.map((c) => book(c)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect(await Booking.countDocuments({ bookingStatus: 'pending_payment' })).toBe(1);
  }, 120_000);

  it('gives different units to concurrent guests when several are free', async () => {
    await world(3);
    const clients = await Promise.all(['a', 'b', 'c', 'd'].map((n) => signedIn(`${n}@example.test`)));
    const results = await Promise.all(clients.map((c) => book(c)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(1);
    expect(await Booking.distinct('unit')).toHaveLength(3);
  }, 120_000);

  it('does not take a room when payments are not configured', async () => {
    await world(1);
    gw.configured = false;
    const c = await signedIn();
    const res = await book(c);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('PAYMENTS_NOT_CONFIGURED');
    expect(await Booking.countDocuments()).toBe(0);
  });

  it('releases the hold if the payment provider fails', async () => {
    await world(1);
    gw.failCreate = true;
    const c = await signedIn();
    expect((await book(c)).status).toBeGreaterThanOrEqual(500);
    gw.failCreate = false;
    expect((await book(await signedIn('other@example.test'))).status).toBe(201);
  });
});

describe('payment confirmation', () => {
  it('stays unconfirmed until the gateway says it is paid', async () => {
    await world(1);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    const res = await c.post(`/bookings/${ref}/verify-payment`);
    expect(res.body.data.result).toBe('not_paid');
    expect(res.body.data.booking.status).toBe('pending_payment');
    expect(testOutbox).toHaveLength(0);
  });

  it('confirms once paid, reveals the room and emails the guest once', async () => {
    await world(1);
    const c = await signedIn();
    const ref = await bookAndPay(c);
    const b = (await c.get(`/bookings/my/${ref}`)).body.data.booking;
    expect(b).toMatchObject({ status: 'confirmed', paymentStatus: 'paid', canCancel: true });
    expect(b.unit.code).toBe('D-101');
    const again = await c.post(`/bookings/${ref}/verify-payment`);
    expect(again.body.data.result).toBe('already_confirmed');
    expect(testOutbox.filter((m) => /confirm/i.test(m.subject))).toHaveLength(1);
  });

  it('refuses to confirm when the paid amount does not match', async () => {
    await world(1);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    gw.pay(gw.lastIntent().id, { amount: 100 });
    const res = await c.post(`/bookings/${ref}/verify-payment`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PAYMENT_MISMATCH');
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('pending_payment');
  });

  it('refuses to confirm when the intent belongs to another booking', async () => {
    await world(2);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    gw.pay(gw.lastIntent().id, { metadata: { bookingReference: 'AC-ZZZZZ-ZZZZZ' } });
    const res = await c.post(`/bookings/${ref}/verify-payment`);
    expect(res.body.code).toBe('PAYMENT_MISMATCH');
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('pending_payment');
  });

  it('refunds automatically when payment arrives after the hold expired and the room was taken', async () => {
    await world(1);
    const a = await signedIn('a@example.test');
    const b = await signedIn('b@example.test');
    const ref = (await book(a)).body.data.booking.reference;
    const firstIntent = gw.lastIntent().id;
    await Booking.updateOne({ bookingReference: ref }, { holdExpiresAt: new Date(Date.now() - 60_000) });
    expect(await expireUnpaidHolds()).toBe(1);
    await bookAndPay(b);
    gw.pay(firstIntent);
    expect(await confirmPayment(ref)).toBe('refunded');
    expect(gw.refunds).toContain(firstIntent);
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('cancelled');
  });

  it('still confirms a late payment when the room is still free', async () => {
    await world(1);
    const a = await signedIn();
    const ref = (await book(a)).body.data.booking.reference;
    await Booking.updateOne({ bookingReference: ref }, { holdExpiresAt: new Date(Date.now() - 60_000) });
    await expireUnpaidHolds();
    gw.pay(gw.lastIntent().id);
    expect(await confirmPayment(ref)).toBe('confirmed');
  });

  it("does not let a guest verify or read someone else's booking", async () => {
    await world(1);
    const a = await signedIn('a@example.test');
    const b = await signedIn('b@example.test');
    const ref = (await book(a)).body.data.booking.reference;
    expect((await b.get(`/bookings/my/${ref}`)).status).toBe(404);
    expect((await b.post(`/bookings/${ref}/verify-payment`)).status).toBe(404);
    expect((await b.post(`/bookings/${ref}/cancel`)).status).toBe(404);
    expect((await b.get('/bookings/my/not-a-reference')).status).toBe(404);
  });
});

describe('stripe webhook', () => {
  const post = (payload: string, header?: string) => {
    const r = request(app).post(`${API}/webhooks/stripe`).set('Content-Type', 'application/json');
    return (header ? r.set('stripe-signature', header) : r).send(payload);
  };

  it('confirms the booking from a correctly signed event', async () => {
    await world(1);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    gw.pay(gw.lastIntent().id);
    const { payload, header } = signedEvent('payment_intent.succeeded', gw.lastIntent());
    expect((await post(payload, header)).status).toBe(200);
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('confirmed');
  });

  it('works without a session or CSRF token, but rejects a wrong or missing signature', async () => {
    await world(1);
    const c = await signedIn();
    await book(c);
    gw.pay(gw.lastIntent().id);
    const { payload } = signedEvent('payment_intent.succeeded', gw.lastIntent());
    const bad = signedEvent('payment_intent.succeeded', gw.lastIntent(), 'whsec_wrong');
    expect((await post(payload, bad.header)).status).toBe(400);
    expect((await post(payload)).status).toBe(400);
    expect(await Booking.countDocuments({ bookingStatus: 'confirmed' })).toBe(0);
  });

  it('acknowledges events it does not care about', async () => {
    const { payload, header } = signedEvent('payment_intent.created', { id: 'pi_x', status: 'requires_payment_method', amount: 1, currency: 'eur', clientSecret: null, metadata: {} });
    expect((await post(payload, header)).status).toBe(200);
  });
});

describe('cancelling', () => {
  it('lets the guest cancel with a full refund before check-in time', async () => {
    await world(1);
    const c = await signedIn();
    const ref = await bookAndPay(c);
    const res = await c.post(`/bookings/${ref}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.data.booking).toMatchObject({ status: 'cancelled', canCancel: false });
    expect(gw.refunds).toHaveLength(1);
    expect((await Booking.findOne({ bookingReference: ref }))!.cancellation?.refundAmount).toBe(48400);
    await vi.waitFor(() => expect(testOutbox.some((m) => /cancel/i.test(m.subject))).toBe(true)); // emails go out in the background
    expect((await book(await signedIn('next@example.test'))).status).toBe(201);
  });

  it('cannot cancel twice or refund twice', async () => {
    await world(1);
    const c = await signedIn();
    const ref = await bookAndPay(c);
    const [one, two] = await Promise.all([c.post(`/bookings/${ref}/cancel`), c.post(`/bookings/${ref}/cancel`)]);
    expect([one.status, two.status].sort()).toEqual([200, 409]);
    expect(gw.refunds).toHaveLength(1);
  });

  it('can cancel on the day of arrival until the check-in time, but not after', async () => {
    await world(1);
    const c = await signedIn();
    const ref = await bookAndPay(c);
    await Booking.updateOne({ bookingReference: ref }, { checkInAt: new Date(Date.now() + 3600_000) }); // arrival day, check-in in an hour
    const doc = (await Booking.findOne({ bookingReference: ref }))!;
    const early = new Date(doc.checkInAt.getTime() - 60_000);
    const late = new Date(doc.checkInAt.getTime() + 60_000);
    await expect(cancelBooking(String(doc.user), ref, late)).rejects.toMatchObject({ code: 'CANCELLATION_NOT_ALLOWED' });
    expect((await cancelBooking(String(doc.user), ref, early)).refundFailed).toBe(false);
  });

  it('flags a failed refund for manual follow-up instead of hiding it', async () => {
    await world(1);
    const c = await signedIn();
    const ref = await bookAndPay(c);
    gw.failRefund = true;
    const res = await c.post(`/bookings/${ref}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.data.booking.refundFailed).toBe(true);
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('cancelled');
  });

  it('can cancel an unpaid hold without any refund', async () => {
    await world(1);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    expect((await c.post(`/bookings/${ref}/cancel`)).status).toBe(200);
    expect(gw.refunds).toHaveLength(0);
    expect(gw.cancelled).toHaveLength(1);
  });

  it('does not list expired holds in My bookings', async () => {
    await world(1);
    const c = await signedIn();
    const ref = (await book(c)).body.data.booking.reference;
    await Booking.updateOne({ bookingReference: ref }, { holdExpiresAt: new Date(Date.now() - 1000) });
    await expireUnpaidHolds();
    expect((await c.get('/bookings/my')).body.data.bookings).toHaveLength(0);
  });
});

describe('no-show alerts and manager tools', () => {
  async function dueBooking(c: Client) {
    const ref = await bookAndPay(c);
    await Booking.updateOne({ bookingReference: ref }, { checkInAt: new Date(Date.now() - 3 * 3600_000) }); // guest is now 3 hours past check-in time
    const doc = (await Booking.findOne({ bookingReference: ref }))!;
    return { ref, doc, afterAlert: new Date(doc.checkInAt.getTime() + 121 * 60_000) };
  }
  const overdue = async (_id?: unknown) => void _id; // dueBooking already moved the check-in time into the past

  it('emails managers once, only after check-in time plus the configured delay', async () => {
    await world(1);
    await createUser({ email: 'mgr@example.test', role: 'manager', name: 'Manager' });
    const c = await signedIn();
    const { doc, afterAlert } = await dueBooking(c);
    testOutbox.length = 0;
    expect(await runNoShowAlerts(new Date(doc.checkInAt.getTime() + 60 * 60_000))).toBe(0);
    expect(await runNoShowAlerts(afterAlert)).toBe(1);
    expect(await runNoShowAlerts(afterAlert)).toBe(0);
    const mails = testOutbox.filter((m) => m.to === 'mgr@example.test');
    expect(mails).toHaveLength(1);
    expect(mails[0].html).toContain('guest@example.test');
    expect(mails[0].html).toContain('1234');
  });

  it('respects a changed alert delay', async () => {
    await world(1);
    await createUser({ email: 'mgr@example.test', role: 'manager' });
    const c = await signedIn();
    const { doc } = await dueBooking(c);
    await SiteSettings.updateOne({ key: 'main' }, { noShowAlertMinutes: 30 });
    expect(await runNoShowAlerts(new Date(doc.checkInAt.getTime() + 31 * 60_000))).toBe(1);
  });

  it('falls back to admins when there is no manager', async () => {
    await world(1);
    await createUser({ email: 'boss@example.test', role: 'admin' });
    const c = await signedIn();
    const { afterAlert } = await dueBooking(c);
    testOutbox.length = 0;
    await runNoShowAlerts(afterAlert);
    expect(testOutbox.some((m) => m.to === 'boss@example.test')).toBe(true);
  });

  it('does not alert for guests marked arrived or whose booking is cancelled', async () => {
    await world(2);
    const mgr = await signedIn('mgr@example.test', 'manager');
    const a = await signedIn('a@example.test');
    const b = await signedIn('b@example.test');
    const one = await dueBooking(a);
    const two = await dueBooking(b);
    await overdue(one.doc._id);
    expect((await mgr.post(`/manager/bookings/${one.ref}/arrived`)).status).toBe(200);
    await Booking.updateOne({ bookingReference: two.ref }, { bookingStatus: 'cancelled' });
    expect(await runNoShowAlerts(two.afterAlert)).toBe(0);
  });

  it('lists overdue guests with contact details, to managers only', async () => {
    await world(1);
    const mgr = await signedIn('mgr@example.test', 'manager');
    const guest = await signedIn('guest2@example.test');
    const { doc, ref } = await dueBooking(guest);
    await overdue(doc._id);
    const res = await mgr.get('/manager/arrivals');
    expect(res.status).toBe(200);
    expect(res.body.data.arrivals[0]).toMatchObject({ reference: ref });
    expect(JSON.stringify(res.body.data.arrivals[0])).toContain('guest2@example.test');
    expect((await guest.get('/manager/arrivals')).status).toBe(403);
    expect((await (await client(app)).get('/manager/arrivals')).status).toBe(401);
  });

  it('"Send now" emails the guest a private link, which can be answered once', async () => {
    await world(1);
    const mgr = await signedIn('mgr@example.test', 'manager');
    const guest = await signedIn('g@example.test');
    const { doc, ref } = await dueBooking(guest);
    await overdue(doc._id);
    testOutbox.length = 0;
    expect((await mgr.post(`/manager/bookings/${ref}/send-inquiry`)).status).toBe(200);
    const mail = testOutbox.find((m) => m.to === 'g@example.test')!;
    const token = /token=([a-f0-9]{64})/.exec(mail.html)![1];
    expect((await mgr.post(`/manager/bookings/${ref}/send-inquiry`)).status).toBe(429);
    const anon = await client(app);
    expect((await anon.get(`/arrival-response/${token}`)).body.data.reference).toBe(ref);
    expect((await anon.get(`/arrival-response/${'0'.repeat(64)}`)).status).toBe(400);
    expect((await anon.get('/arrival-response/short')).status).toBe(400);
    expect((await anon.post('/arrival-response', { token, reason: 'nonsense' })).status).toBe(400);
    testOutbox.length = 0;
    const ok = await anon.post('/arrival-response', { token, reason: 'coming_late', message: 'Flight delayed, arriving at 11pm.' });
    expect(ok.status).toBe(200);
    expect(testOutbox.some((m) => m.to === 'mgr@example.test' && m.html.includes('Flight delayed'))).toBe(true);
    expect((await anon.post('/arrival-response', { token, reason: 'other', message: '' })).status).toBe(409);
  });

  it('refuses "Send now" before the guest is due, and for unknown references', async () => {
    await world(1);
    const mgr = await signedIn('mgr@example.test', 'manager');
    const guest = await signedIn();
    const ref = await bookAndPay(guest);
    expect((await mgr.post(`/manager/bookings/${ref}/send-inquiry`)).body.code).toBe('TOO_EARLY');
    expect((await mgr.post('/manager/bookings/AC-ZZZZZ-ZZZZZ/send-inquiry')).status).toBe(404);
    expect((await mgr.post('/manager/bookings/junk/send-inquiry')).status).toBe(404);
  });

  it('marks a no-show, which the guest can no longer cancel or get refunded', async () => {
    await world(1);
    const mgr = await signedIn('mgr@example.test', 'manager');
    const guest = await signedIn();
    const { doc, ref } = await dueBooking(guest);
    await overdue(doc._id);
    expect((await mgr.post(`/manager/bookings/${ref}/no-show`)).status).toBe(200);
    expect((await Booking.findOne({ bookingReference: ref }))!.bookingStatus).toBe('no_show');
    expect((await guest.post(`/bookings/${ref}/cancel`)).status).toBe(409);
    expect(gw.refunds).toHaveLength(0);
  });
});

describe('admin settings', () => {
  it('lets an admin change tax and the alert delay, and writes an audit entry', async () => {
    await world(1);
    const admin = await signedIn('admin@example.test', 'admin');
    expect((await admin.patch('/admin/settings', { taxRatePercent: 12.5, noShowAlertMinutes: 90 })).status).toBe(200);
    expect(await SiteSettings.findOne({ key: 'main' })).toMatchObject({ taxRatePercent: 12.5, noShowAlertMinutes: 90 });
    expect(await AuditLog.countDocuments({ action: 'settings.update' })).toBe(1);
    const q = (await avail({ checkIn: day(10), checkOut: day(11), adults: 1, children: 0 })).body.data.results[0].quote;
    expect(q.taxRatePercent).toBe(12.5);
  });

  it.each([[{ taxRatePercent: -1 }], [{ taxRatePercent: 80 }], [{ taxRatePercent: 'ten' }], [{ noShowAlertMinutes: -5 }], [{ noShowAlertMinutes: 5000 }], [{ noShowAlertMinutes: 1.5 }], [{ role: 'admin' }]])('rejects %j', async (payload) => {
    await world(1);
    const admin = await signedIn('admin@example.test', 'admin');
    expect((await admin.patch('/admin/settings', payload)).status).toBe(400);
  });

  it('is closed to guests and managers', async () => {
    await world(1);
    expect((await (await signedIn('g@example.test')).patch('/admin/settings', { taxRatePercent: 5 })).status).toBe(403);
    expect((await (await signedIn('m@example.test', 'manager')).patch('/admin/settings', { taxRatePercent: 5 })).status).toBe(403);
    expect(await User.countDocuments({ role: 'admin' })).toBe(0);
  });
});
