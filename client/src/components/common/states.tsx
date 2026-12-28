import { Link } from 'react-router-dom';
import { ApiError } from '../../lib/api';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p className="status" role="status">{label}</p>;
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
  return (
    <div className="banner error" role="alert">
      <p>{message}</p>
      {onRetry && <button className="btn small" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function NotFoundCard({ what, backTo, backLabel }: { what: string; backTo: string; backLabel: string }) {
  return (
    <div className="card narrow">
      <h1>{what} not found</h1>
      <p>It may have been removed or the link may be wrong.</p>
      <p className="links"><Link to={backTo}>{backLabel}</Link></p>
    </div>
  );
}

export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404;
