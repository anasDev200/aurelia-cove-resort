import { Price } from '../common/Price';

interface Lines {
  nights: number;
  nightly: number;
  subtotal: number;
  serviceChargePercent: number;
  serviceCharge: number;
  taxRatePercent: number;
  taxes: number;
  total: number;
}

const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)}%`;

/** The full price the guest will pay, line by line. Always EUR; other currencies are approximations only. */
export function PriceBreakdown({ q }: { q: Lines }) {
  return (
    <dl className="breakdown" aria-label="Price breakdown">
      <dt>{q.nights} {q.nights === 1 ? 'night' : 'nights'} × <Price cents={q.nightly} /></dt>
      <dd><Price cents={q.subtotal} /></dd>
      {q.serviceCharge > 0 && (
        <>
          <dt>Service charge ({pct(q.serviceChargePercent)})</dt>
          <dd><Price cents={q.serviceCharge} /></dd>
        </>
      )}
      {q.taxes > 0 && (
        <>
          <dt>Tax ({pct(q.taxRatePercent)})</dt>
          <dd><Price cents={q.taxes} /></dd>
        </>
      )}
      <dt className="total">Total to pay now</dt>
      <dd className="total"><Price cents={q.total} /></dd>
    </dl>
  );
}
