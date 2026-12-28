import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { PriceBreakdown } from '../components/booking/PriceBreakdown';
import { PaymentForm } from '../components/booking/PaymentForm';
import { validateSearch } from '../features/bookings/search';
import { ErrorBox, Loading } from '../components/common/states';
import { TextField } from '../components/common/TextField';
import { useAuth } from '../features/auth/useAuth';
import { useAvailability, type BookingView, type Quote } from '../features/bookings/api';
import { api, ApiError } from '../lib/api';
import { useTitle } from '../hooks/useTitle';

const schema = z.object({
  phone: z.string().trim().regex(/^\+?[0-9 ()\-.]{7,20}$/, 'Enter a valid phone number, for example +39 06 1234 5678.').refine((v) => v.replace(/\D/g, '').length >= 7, 'Enter a valid phone number.'),
  guestNote: z.string().max(500, 'Please keep your note under 500 characters.'),
});
type Form = z.infer<typeof schema>;

interface Started { booking: BookingView; clientSecret: string }

export default function BookPage() {
  useTitle('Book your stay');
  const { slug = '' } = useParams();
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [started, setStarted] = useState<Started | null>(null);
  const [formError, setFormError] = useState('');

  const checked = validateSearch({ checkIn: sp.get('checkIn') ?? '', checkOut: sp.get('checkOut') ?? '', adults: sp.get('adults') ?? '', children: sp.get('children') ?? '' });
  const avail = useAvailability(checked.params);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { phone: user?.phone ?? '', guestNote: '' } });

  if (!checked.params) {
    return (
      <div className="card narrow">
        <h1>Choose your dates first</h1>
        <p>The dates or guests in this link are not valid.</p>
        <p className="links"><Link to={`/stay/${slug}`}>Pick dates for this accommodation</Link></p>
      </div>
    );
  }
  const params = checked.params;
  if (avail.isPending) return <Loading label="Checking availability…" />;
  if (avail.isError) return <ErrorBox error={avail.error} onRetry={() => void avail.refetch()} />;

  const result = avail.data.results.find((r) => r.slug === slug);
  const quote: Quote | undefined = result?.quote;

  if (started) {
    const b = started.booking;
    return (
      <div className="card narrow wide">
        <h1>Pay to confirm your booking</h1>
        <p className="banner" role="status">Your room is held for a short time while you pay. Reference <strong>{b.reference}</strong>.</p>
        <PriceBreakdown q={{ nights: b.nights, nightly: b.price.nightly, subtotal: b.price.subtotal, serviceChargePercent: b.price.serviceChargePercent, serviceCharge: b.price.serviceCharge, taxRatePercent: b.price.taxRatePercent, taxes: b.price.taxes, total: b.price.total }} />
        <PaymentForm clientSecret={started.clientSecret} reference={b.reference} total={b.price.total} />
        <p className="links"><Link to={`/booking/${b.reference}`}>Cancel or view this booking</Link></p>
      </div>
    );
  }

  if (!result || !result.fits || !result.available || !quote) {
    return (
      <div className="card narrow">
        <h1>Unavailable for these dates</h1>
        <p>{result && !result.fits ? 'This accommodation does not fit your party.' : 'This accommodation is not available for the dates you chose.'} Please choose other dates or another room.</p>
        <p className="links"><Link to={`/stay/${slug}`}>Change dates</Link> · <Link to="/stay">See all accommodation</Link></p>
      </div>
    );
  }

  const seenTotal = Number(sp.get('total'));
  const priceMoved = Number.isFinite(seenTotal) && seenTotal > 0 && seenTotal !== quote.total;

  const onSubmit = handleSubmit(async (values) => {
    setFormError('');
    try {
      const data = await api<{ booking: BookingView; clientSecret: string }>('/bookings', {
        method: 'POST',
        body: { roomTypeSlug: slug, ...params, phone: values.phone, ...(values.guestNote.trim() ? { guestNote: values.guestNote.trim() } : {}), expectedTotal: quote.total },
      });
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      setStarted({ booking: data.booking, clientSecret: data.clientSecret });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRICE_CHANGED') {
        void avail.refetch();
        setFormError('The price changed while you were booking. Please review the new total below and try again.');
      } else if (err instanceof ApiError && err.code === 'ROOM_UNAVAILABLE') {
        void avail.refetch();
        setFormError('Sorry, this room was just booked by someone else. Please choose other dates or another accommodation.');
      } else {
        setFormError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : 'Something went wrong. Please try again.');
      }
    }
  });

  return (
    <div className="two-col detail">
      <form onSubmit={onSubmit} noValidate className="card">
        <h1>Confirm your stay</h1>
        {formError && <p className="banner error" role="alert">{formError}</p>}
        <dl className="specs">
          <dt>Guest</dt><dd>{user?.name} ({user?.email})</dd>
          <dt>Accommodation</dt><dd>{result.name}</dd>
          <dt>Check-in</dt><dd>{params.checkIn}, from {avail.data.checkInTime}</dd>
          <dt>Check-out</dt><dd>{params.checkOut}, by {avail.data.checkOutTime}</dd>
          <dt>Guests</dt><dd>{params.adults} adults{params.children > 0 ? `, ${params.children} children` : ''}</dd>
        </dl>
        <TextField label="Phone number" type="tel" autoComplete="tel" hint="The resort uses this if it needs to reach you on arrival day." error={errors.phone?.message} {...register('phone')} />
        <div className="field">
          <label htmlFor="note">Special requests (optional)</label>
          <textarea id="note" rows={3} maxLength={500} aria-invalid={errors.guestNote ? true : undefined} {...register('guestNote')} />
          {errors.guestNote && <p className="error" role="alert">{errors.guestNote.message}</p>}
        </div>
        <button className="btn block" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Reserving…' : 'Continue to payment'}</button>
      </form>
      <aside className="card" aria-label="Price">
        {priceMoved && <p className="banner error" role="alert">The price has changed since you searched. The total below is the current price.</p>}
        <PriceBreakdown q={{ nights: quote.nights, nightly: quote.nightlyPrice, subtotal: quote.subtotal, serviceChargePercent: quote.serviceChargePercent, serviceCharge: quote.serviceCharge, taxRatePercent: quote.taxRatePercent, taxes: quote.taxes, total: quote.total }} />
        <p className="hint">You pay the full amount in euro now. Free cancellation with a full refund until check-in time. <Link to="/cancellation-policy">Cancellation policy</Link></p>
      </aside>
    </div>
  );
}
