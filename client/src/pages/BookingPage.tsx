import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PriceBreakdown } from '../components/booking/PriceBreakdown';
import { ErrorBox, isNotFound, Loading, NotFoundCard } from '../components/common/states';
import { useBooking, type BookingView } from '../features/bookings/api';
import { STATUS_LABEL } from '../features/bookings/search';
import { api, ApiError } from '../lib/api';
import { useTitle } from '../hooks/useTitle';

function useCountdown(until: string | null) {
  const [left, setLeft] = useState(() => (until ? new Date(until).getTime() - Date.now() : 0));
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setLeft(new Date(until).getTime() - Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return Math.max(0, Math.floor(left / 1000));
}

function Hold({ until }: { until: string }) {
  const s = useCountdown(until);
  return <p className="banner" role="timer">{s > 0 ? `Your room is held for ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} more minutes.` : 'The hold on your room has ended.'}</p>;
}

export default function BookingPage() {
  const { reference = '' } = useParams();
  useTitle(`Booking ${reference}`);
  const qc = useQueryClient();
  const q = useBooking(reference);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const verified = useRef(false);

  const status = q.data?.status;
  // After the guest returns from the payment page (or reloads while payment is still being confirmed), ask the server to check with Stripe.
  useEffect(() => {
    if (verified.current || status !== 'pending_payment') return;
    verified.current = true;
    setChecking(true);
    api<{ result: string; booking: BookingView }>(`/bookings/${encodeURIComponent(reference)}/verify-payment`, { method: 'POST' })
      .then((d) => {
        qc.setQueryData(['bookings', 'my', reference], d.booking);
        void qc.invalidateQueries({ queryKey: ['bookings', 'my'] });
        if (d.result === 'not_paid') setNote('We have not received your payment yet. If you have just paid, this page updates in a moment.');
        if (d.result === 'refunded') setNote('Your payment arrived after the room was released, and it has been refunded automatically.');
      })
      .catch((e: unknown) => setNote(e instanceof ApiError ? e.message : 'We could not check your payment. Please refresh in a moment.'))
      .finally(() => setChecking(false));
  }, [status, reference, qc]);

  if (q.isPending) return <Loading label="Loading your booking…" />;
  if (q.isError) return isNotFound(q.error) ? <NotFoundCard what="Booking" backTo="/my-bookings" backLabel="Back to my bookings" /> : <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const b = q.data;

  async function cancel() {
    setCancelling(true);
    setCancelError('');
    try {
      const d = await api<{ booking: BookingView }>(`/bookings/${encodeURIComponent(reference)}/cancel`, { method: 'POST' });
      qc.setQueryData(['bookings', 'my', reference], d.booking);
      void qc.invalidateQueries({ queryKey: ['bookings', 'my'] });
      setConfirming(false);
    } catch (e) {
      setCancelError(e instanceof ApiError ? e.message : 'We could not cancel the booking. Please try again.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <article className="card wide">
      <p><Link to="/my-bookings">← My bookings</Link></p>
      <h1>Booking {b.reference}</h1>
      {b.status === 'confirmed' && <p className="banner ok" role="status">Your booking is confirmed. A confirmation email is on its way.</p>}
      {b.status === 'pending_payment' && (checking ? <Loading label="Checking your payment…" /> : <p className="banner" role="status">Payment is not complete yet.</p>)}
      {b.status === 'pending_payment' && b.holdExpiresAt && <Hold until={b.holdExpiresAt} />}
      {b.status === 'expired' && <p className="banner error" role="alert">This booking expired because it was not paid in time. <Link to={`/stay/${b.roomType?.slug ?? ''}`}>Book again</Link></p>}
      {b.status === 'cancelled' && <p className="banner" role="status">This booking was cancelled{b.paymentStatus === 'refunded' ? ' and the full amount has been refunded to your card' : ''}.</p>}
      {b.refundFailed && <p className="banner error" role="alert">Your refund needs a manual check. The resort will contact you.</p>}
      {b.status === 'no_show' && <p className="banner error" role="alert">This booking was marked as a no-show. Please contact the resort if this is a mistake.</p>}
      {note && <p className="banner" role="status">{note}</p>}

      <dl className="specs">
        <dt>Status</dt><dd>{STATUS_LABEL[b.status] ?? b.status}</dd>
        <dt>Accommodation</dt><dd>{b.roomType?.name ?? '—'}{b.unit ? ` · room ${b.unit.code}` : ''}</dd>
        <dt>Check-in</dt><dd>{b.checkIn}</dd>
        <dt>Check-out</dt><dd>{b.checkOut}</dd>
        <dt>Guests</dt><dd>{b.adults} adults{b.children > 0 ? `, ${b.children} children` : ''}</dd>
        {b.guestNote && (<><dt>Your request</dt><dd>{b.guestNote}</dd></>)}
      </dl>
      <PriceBreakdown q={{ nights: b.nights, nightly: b.price.nightly, subtotal: b.price.subtotal, serviceChargePercent: b.price.serviceChargePercent, serviceCharge: b.price.serviceCharge, taxRatePercent: b.price.taxRatePercent, taxes: b.price.taxes, total: b.price.total }} />

      {b.canCancel ? (
        <section aria-label="Cancel booking">
          <p className="hint">You can cancel until the check-in time on {b.checkIn}{b.paymentStatus === 'paid' ? ' for a full refund' : ''}. <Link to="/cancellation-policy">Cancellation policy</Link></p>
          {cancelError && <p className="banner error" role="alert">{cancelError}</p>}
          {confirming ? (
            <div role="alertdialog" aria-label="Confirm cancellation" className="banner">
              <p>Cancel this booking{b.paymentStatus === 'paid' ? ' and refund the full amount' : ''}? This cannot be undone.</p>
              <button className="btn danger" onClick={() => void cancel()} disabled={cancelling}>{cancelling ? 'Cancelling…' : 'Yes, cancel booking'}</button>{' '}
              <button className="btn small" onClick={() => setConfirming(false)} disabled={cancelling}>Keep booking</button>
            </div>
          ) : (
            <button className="btn danger" onClick={() => setConfirming(true)}>Cancel booking</button>
          )}
        </section>
      ) : (b.status === 'confirmed' && <p className="hint">Free cancellation has ended. To change this booking, please contact the resort.</p>)}
    </article>
  );
}
