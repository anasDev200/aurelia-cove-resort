import { formatApprox, formatEur } from '../../lib/money';
import { useCurrency } from '../../features/currency/useCurrency';

/** Shows the real EUR price, plus an approximate conversion when the visitor picked another country. */
export function Price({ cents, per }: { cents: number; per?: string }) {
  const { currency, rate, stale } = useCurrency();
  if (!Number.isFinite(cents) || cents <= 0) return <span className="price">Price on request</span>;
  const approx = currency !== 'EUR' ? formatApprox(cents, rate, currency) : null;
  return (
    <span className="price">
      <strong>{formatEur(cents)}</strong>
      {per && <span className="per"> {per}</span>}
      {approx && (
        <small className="approx">
          ≈ {approx}{per ? ` ${per}` : ''} · charged in EUR{stale ? ' · rates may be out of date' : ''}
        </small>
      )}
    </span>
  );
}
