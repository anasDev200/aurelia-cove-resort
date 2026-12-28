import { describe, it, expect } from 'vitest';
import { Booking, RoomType, User } from '../src/models/index.js';
import { roomTypes } from '../src/seed/data.js';

const oid = () => '507f1f77bcf86cd799439011';

describe('model validation', () => {
  it('rejects a booking whose checkOut is not after checkIn', () => {
    const b = new Booking({
      bookingReference: 'AC-TEST', user: oid(), roomType: oid(), unit: oid(),
      checkIn: new Date('2027-06-10'), checkOut: new Date('2027-06-10'), nightCount: 1, adults: 1, checkInAt: new Date('2027-06-10T13:00:00Z'),
      guestDetails: { name: 'Test Guest', email: 'guest@example.test' },
      nightlyPriceSnapshot: 10000, subtotal: 10000, total: 10000,
    });
    expect(b.validateSync()?.errors.checkOut).toBeDefined();
  });

  it('accepts an adjacent-stay style booking and defaults to EUR / pending_payment / unpaid', () => {
    const b = new Booking({
      bookingReference: 'AC-TEST', user: oid(), roomType: oid(), unit: oid(),
      checkIn: new Date('2027-06-10'), checkOut: new Date('2027-06-12'), nightCount: 2, adults: 2, checkInAt: new Date('2027-06-10T13:00:00Z'),
      guestDetails: { name: 'Test Guest', email: 'guest@example.test' },
      nightlyPriceSnapshot: 10000, subtotal: 20000, total: 20000,
    });
    expect(b.validateSync()).toBeUndefined();
    expect(b.currency).toBe('EUR');
    expect(b.bookingStatus).toBe('pending_payment');
    expect(b.paymentStatus).toBe('unpaid');
  });

  it('rejects non-integer money and non-EUR currency on a room type', () => {
    const rt = new RoomType({ ...roomTypes[0], basePricePerNight: 99.5, currency: 'USD' });
    const errs = rt.validateSync()?.errors ?? {};
    expect(errs.basePricePerNight).toBeDefined();
    expect(errs.currency).toBeDefined();
  });

  it('rejects maxGuests below maxAdults', () => {
    const rt = new RoomType({ ...roomTypes[0], maxAdults: 4, maxGuests: 2 });
    expect(rt.validateSync()?.errors.maxGuests).toBeDefined();
  });

  it('does not allow an invalid role', () => {
    const u = new User({ name: 'X Y', email: 'a@b.test', passwordHash: 'h', role: 'superuser' });
    expect(u.validateSync()?.errors.role).toBeDefined();
  });

  it('seed room types are valid and sleep more than the adults they allow', () => {
    for (const { floors, prefix, ...rt } of roomTypes) {
      expect(floors.length, prefix).toBeGreaterThan(0);
      expect(new RoomType(rt).validateSync(), rt.slug).toBeUndefined();
    }
  });
});
