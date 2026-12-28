import { Link, useSearchParams } from 'react-router-dom';
import { Price } from '../components/common/Price';
import { RoomImage } from '../components/common/RoomImage';
import { ErrorBox, Loading } from '../components/common/states';
import { useRooms } from '../features/content/api';
import { useTitle } from '../hooks/useTitle';

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'room', label: 'Rooms' },
  { value: 'suite', label: 'Suites' },
  { value: 'apartment', label: 'Apartments' },
  { value: 'villa', label: 'Villas' },
];

export default function StayPage() {
  useTitle('Stay');
  const [params, setParams] = useSearchParams();
  const raw = params.get('category') ?? '';
  const category = CATEGORIES.some((c) => c.value === raw) ? raw : ''; // ignore junk in the URL
  const rooms = useRooms(category || undefined);

  return (
    <>
      <h1>Rooms, suites and apartments</h1>
      <div className="filters" role="group" aria-label="Filter by type">
        {CATEGORIES.map((c) => (
          <button key={c.value} className={`chip${category === c.value ? ' on' : ''}`} aria-pressed={category === c.value} onClick={() => setParams(c.value ? { category: c.value } : {})}>
            {c.label}
          </button>
        ))}
      </div>

      {rooms.isPending && <Loading label="Loading accommodation…" />}
      {rooms.isError && <ErrorBox error={rooms.error} onRetry={() => void rooms.refetch()} />}
      {rooms.data && rooms.data.length === 0 && (
        <p className="banner">{category ? 'Nothing of this type is available to view right now.' : 'Our accommodation will be listed here soon.'}</p>
      )}
      {rooms.data && rooms.data.length > 0 && (
        <ul className="grid">
          {rooms.data.map((r) => (
            <li key={r.id} className="tile">
              <RoomImage images={r.images} name={r.name} />
              <div className="tile-body">
                <h2><Link to={`/stay/${r.slug}`}>{r.name}</Link></h2>
                <p>{r.shortDescription}</p>
                <p className="meta">{r.roomSize} m² · sleeps up to {r.maxGuests} · {r.bedConfiguration}</p>
                <p><Price cents={r.basePricePerNight} per="per night" /></p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
