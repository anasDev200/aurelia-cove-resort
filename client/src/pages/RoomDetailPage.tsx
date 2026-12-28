import { Link, useParams } from 'react-router-dom';
import { Price } from '../components/common/Price';
import { RoomImage } from '../components/common/RoomImage';
import { ErrorBox, isNotFound, Loading, NotFoundCard } from '../components/common/states';
import { useRoom } from '../features/content/api';
import { useTitle } from '../hooks/useTitle';

export default function RoomDetailPage() {
  const { slug = '' } = useParams();
  const q = useRoom(slug);
  useTitle(q.data?.name ?? 'Stay');

  if (q.isPending) return <Loading label="Loading accommodation…" />;
  if (q.isError) {
    return isNotFound(q.error) ? <NotFoundCard what="Accommodation" backTo="/stay" backLabel="See all accommodation" /> : <ErrorBox error={q.error} onRetry={() => void q.refetch()} />;
  }
  const r = q.data;
  return (
    <article>
      <p><Link to="/stay">← All accommodation</Link></p>
      <h1>{r.name}</h1>
      <RoomImage images={r.images} name={r.name} large />
      <div className="two-col detail">
        <div>
          <p className="lead">{r.shortDescription}</p>
          {r.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          {r.amenities.length > 0 && (
            <>
              <h2>Amenities</h2>
              <ul className="amenities">{r.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
            </>
          )}
        </div>
        <aside className="card" aria-label="Details and price">
          <p><Price cents={r.basePricePerNight} per="per night" /></p>
          <dl className="specs">
            <dt>Size</dt><dd>{r.roomSize} m²</dd>
            <dt>Sleeps</dt><dd>up to {r.maxGuests} ({r.maxAdults} adults{r.maxChildren > 0 ? `, ${r.maxChildren} children` : ''})</dd>
            <dt>Beds</dt><dd>{r.bedConfiguration}</dd>
          </dl>
          <p className="hint">Online booking is not open yet. Prices shown are per night and charged in euro.</p>
        </aside>
      </div>
    </article>
  );
}
