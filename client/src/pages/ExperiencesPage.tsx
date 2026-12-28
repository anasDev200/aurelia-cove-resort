import { RoomImage } from '../components/common/RoomImage';
import { ErrorBox, Loading } from '../components/common/states';
import { useFacilities } from '../features/content/api';
import { useTitle } from '../hooks/useTitle';

export default function ExperiencesPage() {
  useTitle('Experiences');
  const q = useFacilities();
  return (
    <>
      <h1>Facilities and experiences</h1>
      {q.isPending && <Loading label="Loading facilities…" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && q.data.length === 0 && <p className="banner">Facility details will be listed here soon.</p>}
      {q.data && q.data.length > 0 && (
        <ul className="grid">
          {q.data.map((f) => (
            <li key={f.id} className="tile">
              <RoomImage images={f.images} name={f.name} />
              <div className="tile-body">
                <h2>{f.name}</h2>
                {f.staffOnly && <p className="badge">Staff area, not open to guests</p>}
                <p>{f.summary}</p>
                <p className="meta">{f.description}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
