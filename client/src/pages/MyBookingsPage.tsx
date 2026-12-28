import { Link } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/common/states';
import { Price } from '../components/common/Price';
import { useMyBookings } from '../features/bookings/api';
import { useTitle } from '../hooks/useTitle';
import { STATUS_LABEL } from '../features/bookings/search';

export default function MyBookingsPage() {
  useTitle('My bookings');
  const q = useMyBookings();
  if (q.isPending) return <Loading label="Loading your bookings…" />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  const rows = q.data;
  return (
    <div>
      <h1>My bookings</h1>
      {rows.length === 0 ? (
        <div className="card">
          <p>You have no bookings yet.</p>
          <p><Link className="btn" to="/stay">Find a room</Link></p>
        </div>
      ) : (
        <ul className="booking-list">
          {rows.map((b) => (
            <li key={b.reference} className="card">
              <h2><Link to={`/booking/${b.reference}`}>{b.roomType?.name ?? 'Accommodation'}</Link></h2>
              <p>{b.checkIn} → {b.checkOut} · {b.nights} {b.nights === 1 ? 'night' : 'nights'}</p>
              <p><span className={`badge ${b.status}`}>{STATUS_LABEL[b.status] ?? b.status}</span> · <Price cents={b.price.total} /> · {b.reference}</p>
              {b.status === 'pending_payment' && <p><Link to={`/booking/${b.reference}`}>Finish payment or cancel</Link></p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
