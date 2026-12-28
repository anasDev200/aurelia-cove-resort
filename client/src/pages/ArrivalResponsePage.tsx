import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ErrorBox, Loading } from '../components/common/states';
import { useSettings } from '../features/content/api';
import { api, ApiError } from '../lib/api';
import { useTitle } from '../hooks/useTitle';

const REASONS = [
  { value: 'coming_late', label: 'I am still coming, but I will arrive late' },
  { value: 'changed_plans', label: 'My plans changed and I am not coming' },
  { value: 'problem', label: 'I had a problem (travel, health or other)' },
  { value: 'other', label: 'Something else' },
];

export default function ArrivalResponsePage() {
  useTitle('Your booking');
  const token = useSearchParams()[0].get('token') ?? '';
  const settings = useSettings();
  const info = useQuery({
    queryKey: ['arrival', token], enabled: /^[a-f0-9]{64}$/.test(token), retry: false,
    queryFn: () => api<{ reference: string; roomType: string; checkIn: string; checkOut: string; alreadyResponded: boolean }>(`/arrival-response/${token}`),
  });
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const phone = settings.data?.contact.phone;

  const invalid = (
    <div className="card narrow">
      <h1>This link is not valid</h1>
      <p>It may have expired or already been used.{phone ? <> You can call the resort on <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a>.</> : ' Please contact the resort.'}</p>
      <p className="links"><Link to="/">Back to the home page</Link></p>
    </div>
  );
  if (!/^[a-f0-9]{64}$/.test(token)) return invalid;
  if (info.isPending) return <Loading />;
  if (info.isError) return info.error instanceof ApiError && info.error.status === 400 ? invalid : <ErrorBox error={info.error} onRetry={() => void info.refetch()} />;
  const b = info.data;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) { setError('Please choose what happened.'); return; }
    setBusy(true);
    setError('');
    try {
      await api('/arrival-response', { method: 'POST', body: { token, reason, message: message.trim() } });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.errors[0]?.message ?? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done || b.alreadyResponded) {
    return (
      <div className="card narrow">
        <h1>Thank you</h1>
        <p role="status">We have your reply for booking {b.reference} and have passed it to the resort team.</p>
        {phone && <p>If you prefer to talk to someone, call <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a>.</p>}
      </div>
    );
  }

  return (
    <div className="card narrow">
      <h1>We were expecting you</h1>
      <p>Your booking {b.reference} ({b.roomType}, {b.checkIn} to {b.checkOut}) has not been checked in. Please tell us what happened.</p>
      <form onSubmit={(e) => void submit(e)} noValidate>
        {error && <p className="banner error" role="alert">{error}</p>}
        <fieldset className="field">
          <legend>What happened?</legend>
          {REASONS.map((r) => (
            <label key={r.value} className="radio"><input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} /> {r.label}</label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="msg">Message (optional)</label>
          <textarea id="msg" rows={3} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <button className="btn block" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reply'}</button>
      </form>
      {phone && <p>Prefer to talk? <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>Call the resort: {phone}</a></p>}
    </div>
  );
}
