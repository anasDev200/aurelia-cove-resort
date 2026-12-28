import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorBox, Loading } from '../common/states';
import { ApiError } from '../../lib/api';
import { searchQs, useAvailability, type SearchParams } from '../../features/bookings/api';
import { validateSearch, type SearchErrors } from '../../features/bookings/search';
import { PriceBreakdown } from './PriceBreakdown';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Date and guest picker for one room. Prices and availability come from the API, never computed here. */
export function AvailabilityForm({ slug }: { slug: string }) {
  const [today] = useState(() => iso(new Date()));
  const [values, setValues] = useState({ checkIn: '', checkOut: '', adults: '2', children: '0' });
  const [errors, setErrors] = useState<SearchErrors>({});
  const [params, setParams] = useState<SearchParams | null>(null);
  const q = useAvailability(params);

  const set = (k: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const r = validateSearch(values);
    setErrors(r.errors);
    setParams(r.params);
  }

  const result = q.data?.results.find((r) => r.slug === slug);

  return (
    <div>
      <form onSubmit={onSubmit} noValidate className="avail-form" aria-label="Check availability">
        <div className="field">
          <label htmlFor="ci">Check-in</label>
          <input id="ci" type="date" min={today} value={values.checkIn} onChange={set('checkIn')} aria-invalid={errors.checkIn ? true : undefined} aria-describedby={errors.checkIn ? 'ci-err' : undefined} />
          {errors.checkIn && <p id="ci-err" className="error" role="alert">{errors.checkIn}</p>}
        </div>
        <div className="field">
          <label htmlFor="co">Check-out</label>
          <input id="co" type="date" min={values.checkIn || today} value={values.checkOut} onChange={set('checkOut')} aria-invalid={errors.checkOut ? true : undefined} aria-describedby={errors.checkOut ? 'co-err' : undefined} />
          {errors.checkOut && <p id="co-err" className="error" role="alert">{errors.checkOut}</p>}
        </div>
        <div className="field">
          <label htmlFor="ad">Adults</label>
          <input id="ad" type="number" inputMode="numeric" min={1} max={20} value={values.adults} onChange={set('adults')} aria-invalid={errors.adults ? true : undefined} aria-describedby={errors.adults ? 'ad-err' : undefined} />
          {errors.adults && <p id="ad-err" className="error" role="alert">{errors.adults}</p>}
        </div>
        <div className="field">
          <label htmlFor="ch">Children</label>
          <input id="ch" type="number" inputMode="numeric" min={0} max={20} value={values.children} onChange={set('children')} aria-invalid={errors.children ? true : undefined} aria-describedby={errors.children ? 'ch-err' : undefined} />
          {errors.children && <p id="ch-err" className="error" role="alert">{errors.children}</p>}
        </div>
        <button className="btn block" type="submit" disabled={q.isFetching}>{q.isFetching ? 'Checking…' : 'Check availability'}</button>
      </form>

      <div aria-live="polite">
        {params && q.isPending && <Loading label="Checking availability…" />}
        {q.isError && (q.error instanceof ApiError && q.error.status === 400
          ? <p className="banner error" role="alert">{q.error.errors[0]?.message ?? q.error.message}</p>
          : <ErrorBox error={q.error} onRetry={() => void q.refetch()} />)}
        {q.data && !result && <p className="banner error" role="alert">This accommodation is not available to book right now.</p>}
        {q.data && result && !result.fits && (
          <p className="banner error" role="alert">This accommodation does not fit {params?.adults} adults and {params?.children} children. Try a larger room.</p>
        )}
        {q.data && result && result.fits && !result.available && (
          <p className="banner error" role="alert">Unavailable for these dates. Please try other dates or another accommodation.</p>
        )}
        {q.data && result?.available && params && (
          <div className="avail-result">
            <p className="banner ok" role="status">
              {result.availableUnits === 1 ? 'Only 1 left' : `${result.availableUnits} available`} for {q.data.nights} {q.data.nights === 1 ? 'night' : 'nights'}.
              {' '}Check-in from {q.data.checkInTime}, check-out by {q.data.checkOutTime}.
            </p>
            <PriceBreakdown q={{ nights: result.quote.nights, nightly: result.quote.nightlyPrice, subtotal: result.quote.subtotal, serviceChargePercent: result.quote.serviceChargePercent, serviceCharge: result.quote.serviceCharge, taxRatePercent: result.quote.taxRatePercent, taxes: result.quote.taxes, total: result.quote.total }} />
            <p className="hint">Free cancellation until check-in time, with a full refund. <Link to="/cancellation-policy">Cancellation policy</Link></p>
            <Link className="btn block" to={`/book/${slug}?${searchQs(params)}&total=${result.quote.total}`}>Continue to booking</Link>
          </div>
        )}
      </div>
    </div>
  );
}
