import { describe, expect, it } from 'vitest';

const plain = (s: string | null) => s?.replace(/\u00a0/g, ' ') ?? null; // Intl uses a non-breaking space
import { countryName, formatApprox, formatEur } from './money';

describe('money', () => {
  it('formats euro cents without needless decimals', () => {
    expect(formatEur(19500)).toBe('€195');
    expect(formatEur(19550)).toBe('€195.50');
    expect(formatEur(5)).toBe('€0.05');
  });
  it('converts for display with rounding', () => {
    expect(plain(formatApprox(19500, 296, 'PKR'))).toBe('PKR 57,720');
    expect(formatApprox(19500, 1.07, 'USD')).toBe('$209');
    expect(formatApprox(19500, 173.2, 'JPY')).toBe('¥33,774');
  });
  it('refuses unusable rates', () => {
    for (const rate of [0, -1, NaN, Infinity]) expect(formatApprox(19500, rate, 'USD')).toBeNull();
    expect(formatApprox(NaN, 1.2, 'USD')).toBeNull();
  });
  it('does not throw for an unknown currency code', () => {
    expect(formatApprox(10000, 2, 'ZZZ')).toContain('200');
  });
  it('names countries and survives bad codes', () => {
    expect(countryName('PK')).toBe('Pakistan');
    expect(typeof countryName('??')).toBe('string');
  });
});
