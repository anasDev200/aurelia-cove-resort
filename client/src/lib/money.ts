/** All stored prices are integer cents in EUR. Conversions here are for display only. */

function format(amount: number, currency: string, maxFraction: number, minFraction: number): string {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: maxFraction, minimumFractionDigits: minFraction }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(maxFraction)}`; // unknown currency code: still show something honest
  }
}

/** €195 for whole euros, €195.50 otherwise. */
export function formatEur(cents: number): string {
  const whole = cents % 100 === 0;
  return format(cents / 100, 'EUR', whole ? 0 : 2, whole ? 0 : 2);
}

/** Rounded approximation in another currency, e.g. "PKR 57,720". Returns null if the rate is unusable. */
export function formatApprox(cents: number, rate: number, currency: string): string | null {
  if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(cents)) return null;
  return format((cents / 100) * rate, currency, 0, 0);
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
