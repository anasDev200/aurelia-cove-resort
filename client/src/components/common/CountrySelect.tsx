import { useMemo } from 'react';
import { countryName } from '../../lib/money';
import { useCurrency } from '../../features/currency/useCurrency';

export function CountrySelect() {
  const { countries, country, currency, setCountry } = useCurrency();
  const options = useMemo(
    () => countries.map((c) => ({ ...c, name: countryName(c.code) })).sort((a, b) => a.name.localeCompare(b.name)),
    [countries],
  );
  return (
    <div className="country-select">
      <label htmlFor="country-select">Show prices for</label>
      <select id="country-select" value={country ?? ''} onChange={(e) => setCountry(e.target.value || null)} disabled={options.length === 0}>
        <option value="">Euro (EUR), default</option>
        {options.map((o) => (
          <option key={o.code} value={o.code}>{o.name} ({o.currency})</option>
        ))}
      </select>
      <span className="sr-only" aria-live="polite">Prices shown in {currency}</span>
    </div>
  );
}
