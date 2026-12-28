export interface Quote {
  nights: number;
  nightlyPrice: number; // cents
  subtotal: number; // nights x nightly
  serviceChargePercent: number;
  serviceCharge: number;
  taxRatePercent: number;
  taxes: number; // on subtotal + service charge
  total: number; // what the guest pays, in EUR cents
}

const toBasisPoints = (percent: number) => Math.round(percent * 100); // 7.25% -> 725, avoids float drift
const applyBp = (amount: number, bp: number) => Math.round((amount * bp) / 10_000); // half up, whole cents

/**
 * Server-side price. Inputs come from the database, never from the browser.
 * serviceCharge = subtotal x room's service %, taxes = (subtotal + serviceCharge) x resort tax %.
 */
export function quote(args: { nightlyPrice: number; nights: number; serviceChargePercent: number; taxRatePercent: number }): Quote {
  const { nightlyPrice, nights, serviceChargePercent, taxRatePercent } = args;
  if (![nightlyPrice, nights].every(Number.isInteger) || nightlyPrice < 0 || nights < 1) throw new Error('Invalid pricing input.');
  const subtotal = nightlyPrice * nights;
  const serviceCharge = applyBp(subtotal, toBasisPoints(serviceChargePercent));
  const taxes = applyBp(subtotal + serviceCharge, toBasisPoints(taxRatePercent));
  return { nights, nightlyPrice, subtotal, serviceChargePercent, serviceCharge, taxRatePercent, taxes, total: subtotal + serviceCharge + taxes };
}
