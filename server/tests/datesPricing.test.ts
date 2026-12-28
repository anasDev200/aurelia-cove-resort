import { describe, expect, it } from 'vitest';
import { addDays, nightsBetween, parseDateOnly, toDateOnly, todayIn, zonedTimeToUtc } from '../src/utils/dates.js';
import { quote } from '../src/services/pricing.js';

describe('parseDateOnly', () => {
  it('accepts real calendar dates', () => {
    expect(toDateOnly(parseDateOnly('2028-02-29')!)).toBe('2028-02-29');
  });
  it.each(['2027-02-29', '2027-13-01', '2027-00-10', '2027-04-31', '27-01-01', '2027/01/01', '2027-1-1', '', ' 2027-01-01', 'tomorrow', '2027-01-01T00:00:00Z'])('rejects %j', (v) => {
    expect(parseDateOnly(v)).toBeNull();
  });
});

describe('date helpers', () => {
  it('counts nights across month ends and leap days', () => {
    expect(nightsBetween(parseDateOnly('2028-02-28')!, parseDateOnly('2028-03-01')!)).toBe(2);
    expect(nightsBetween(parseDateOnly('2027-12-31')!, parseDateOnly('2028-01-01')!)).toBe(1);
    expect(toDateOnly(addDays(parseDateOnly('2027-12-31')!, 1))).toBe('2028-01-01');
  });
  it('reads "today" in the resort timezone, not the server timezone', () => {
    const instant = new Date('2027-06-10T22:30:00Z');
    expect(todayIn('Europe/Rome', instant)).toBe('2027-06-11');
    expect(todayIn('America/New_York', instant)).toBe('2027-06-10');
    expect(todayIn('Asia/Karachi', instant)).toBe('2027-06-11');
  });
  it('turns a local check-in time into the right instant, including daylight saving', () => {
    expect(zonedTimeToUtc(parseDateOnly('2027-01-15')!, '15:00', 'Europe/Rome').toISOString()).toBe('2027-01-15T14:00:00.000Z');
    expect(zonedTimeToUtc(parseDateOnly('2027-07-15')!, '15:00', 'Europe/Rome').toISOString()).toBe('2027-07-15T13:00:00.000Z');
    expect(zonedTimeToUtc(parseDateOnly('2027-07-15')!, '15:00', 'Asia/Karachi').toISOString()).toBe('2027-07-15T10:00:00.000Z');
  });
});

describe('quote', () => {
  it('adds the room service charge, then tax on both, in whole cents', () => {
    const q = quote({ nightlyPrice: 20000, nights: 3, serviceChargePercent: 10, taxRatePercent: 10 });
    expect(q).toMatchObject({ subtotal: 60000, serviceCharge: 6000, taxes: 6600, total: 72600 });
  });
  it('rounds half up and never produces fractions', () => {
    const q = quote({ nightlyPrice: 19999, nights: 1, serviceChargePercent: 7.5, taxRatePercent: 8.25 });
    for (const v of [q.subtotal, q.serviceCharge, q.taxes, q.total]) expect(Number.isInteger(v)).toBe(true);
    expect(q.total).toBe(q.subtotal + q.serviceCharge + q.taxes);
  });
  it('works with zero charges', () => {
    expect(quote({ nightlyPrice: 10000, nights: 2, serviceChargePercent: 0, taxRatePercent: 0 }).total).toBe(20000);
  });
  it.each([[{ nightlyPrice: 100.5, nights: 1 }], [{ nightlyPrice: -1, nights: 1 }], [{ nightlyPrice: 100, nights: 0 }], [{ nightlyPrice: 100, nights: 1.5 }]])('rejects bad input %j', (a) => {
    expect(() => quote({ ...a, serviceChargePercent: 0, taxRatePercent: 0 })).toThrow();
  });
});
