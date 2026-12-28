import { describe, expect, it } from 'vitest';
import { safeNext } from './safeRedirect';

describe('safeNext', () => {
  it.each([
    ['/my-account', '/my-account'],
    ['/stay/deluxe-room?checkIn=2027-06-01', '/stay/deluxe-room?checkIn=2027-06-01'],
    ['/a#section', '/a#section'],
  ])('keeps the same-site path %s', (input, out) => expect(safeNext(input, '/x')).toBe(out));

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'my-account',
    '',
    '/foo\nbar',
    '/foo\\bar',
  ])('falls back for %j', (input) => expect(safeNext(input, '/x')).toBe('/x'));

  it('falls back for null and undefined', () => {
    expect(safeNext(null, '/x')).toBe('/x');
    expect(safeNext(undefined, '/x')).toBe('/x');
  });
});
