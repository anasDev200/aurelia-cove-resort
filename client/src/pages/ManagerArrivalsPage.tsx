import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorBox, Loading } from '../components/common/states';
import { useArrivals, type Arrival } from '../features/bookings/api';
import { api, ApiError } from '../lib/api';
import { useTitle } from '../hooks/useTitle';

const REASON: Record<string, string> = { coming_late: 'Coming late', changed_plans: 'Changed plans', problem: 'Had a problem', other: 'Other' };
const fmt = (iso: string) => new Date(iso).toLocaleString();

function Row({ a }: { a: Arrival }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [confirmNoShow, setConfirmNoShow] = useState(false);

  async function act(action: 'arrived' | 'send-inquiry' | 'no-show', okMsg: string) {
    setBusy(action);
    setError('');
    setMsg('');
    try {
      await api(`/manager/bookings/${a.reference}/${action}`, { method: 'POST' });
      setMsg(okMsg);
      setConfirmNoShow(false);
      void qc.invalidateQueries({ queryKey: ['manager', 'arrivals'] });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not work. Please try again.');
    } finally {
      setBusy('');
    }
  }

  return (
    <li className="card">
      <h2>{a.guest.name} · {a.reference}</h2>
      <p>{a.roomType} · room {a.unit} · {a.checkIn} → {a.checkOut}</p>
      <p>Check-in time was {fmt(a.checkInAt)}{a.alertDue ? ' (alert sent)' : ''}</p>
      <p>
        <a href={`mailto:${a.guest.email}`}>{a.guest.email}</a>
        {a.guest.phone && <> · <a href={`tel:${a.guest.phone.replace(/[^+\d]/g, '')}`}>Call {a.guest.phone}</a></>}
      </p>
      {a.inquiry && <p className="hint">Email sent to guest {fmt(a.inquiry.sentAt)}.</p>}
      {a.inquiry?.response && (
        <p className="banner ok" role="status">Guest replied: <strong>{REASON[a.inquiry.response.reason] ?? a.inquiry.response.reason}</strong>{a.inquiry.response.message ? ` — “${a.inquiry.response.message}”` : ''}</p>
      )}
      {msg && <p className="banner ok" role="status">{msg}</p>}
      {error && <p className="banner error" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn small" disabled={Boolean(busy)} onClick={() => void act('arrived', 'Marked as arrived.')}>{busy === 'arrived' ? 'Saving…' : 'Guest arrived'}</button>{' '}
        <button className="btn small" disabled={Boolean(busy)} onClick={() => void act('send-inquiry', 'Email sent to the guest.')}>{busy === 'send-inquiry' ? 'Sending…' : 'Send now (email guest)'}</button>{' '}
        {confirmNoShow ? (
          <span role="alertdialog" aria-label="Confirm no-show">
            Mark as no-show (no refund)?{' '}
            <button className="btn small danger" disabled={Boolean(busy)} onClick={() => void act('no-show', 'Marked as no-show.')}>{busy === 'no-show' ? 'Saving…' : 'Yes'}</button>{' '}
            <button className="btn small" onClick={() => setConfirmNoShow(false)}>No</button>
          </span>
        ) : (
          <button className="btn small danger" disabled={Boolean(busy)} onClick={() => setConfirmNoShow(true)}>Mark no-show</button>
        )}
      </div>
    </li>
  );
}

export default function ManagerArrivalsPage() {
  useTitle('Guests not yet arrived');
  const q = useArrivals();
  if (q.isPending) return <Loading label="Loading arrivals…" />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <div>
      <h1>Guests who have not arrived</h1>
      <p className="hint">Confirmed guests whose check-in time has passed. This list refreshes every minute.</p>
      {q.data.length === 0 ? <p className="card">Everyone due so far has arrived or been handled.</p> : <ul className="booking-list">{q.data.map((a) => <Row key={a.reference} a={a} />)}</ul>}
    </div>
  );
}
