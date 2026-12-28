import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';

/** Frontend gate for UX only. The API enforces access; this just avoids showing screens that would fail. */
export function ProtectedRoute({ role }: { role?: 'admin' }) {
  const { user, isLoading, error, refetch } = useAuth();
  const location = useLocation();

  if (isLoading) return <p className="status" role="status">Checking your session…</p>;
  if (error) {
    return (
      <div className="card" role="alert">
        <h1>We could not check your session</h1>
        <p>{error.message}</p>
        <button className="btn" onClick={refetch}>Try again</button>
      </div>
    );
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (role && user.role !== role) {
    return (
      <div className="card" role="alert">
        <h1>Access denied</h1>
        <p>Your account does not have permission to view this page.</p>
      </div>
    );
  }
  return <Outlet />;
}
