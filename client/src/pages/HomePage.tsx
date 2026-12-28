import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../features/auth/useAuth';

export default function HomePage() {
  const { user } = useAuth();
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<{ db: string }>('/health'), retry: false });

  return (
    <section className="hero">
      <h1>Aurelia Cove Resort</h1>
      <p className="tag">Where architecture meets tranquility.</p>
      <p className="actions">
        <Link className="btn" to="/stay">View accommodation</Link>
        <Link className="btn ghost" to="/experiences">Explore facilities</Link>
      </p>
      {!user && (
        <p className="actions">
          <Link className="btn" to="/signup">Create account</Link>
          <Link className="btn ghost" to="/login">Sign in</Link>
        </p>
      )}
      <p className="status" role="status">
        {health.isPending && 'Checking API…'}
        {health.isError && `API: ${health.error.message}`}
        {health.data && `API healthy · database ${health.data.db}`}
      </p>
    </section>
  );
}
