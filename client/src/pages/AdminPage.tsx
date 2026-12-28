import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { User } from '../features/auth/AuthContext';

export default function AdminPage() {
  // Asks the API, which is the real authority, rather than trusting the role held in the browser.
  const q = useQuery({ queryKey: ['admin', 'session'], queryFn: () => api<{ user: User }>('/admin/session'), retry: false });
  return (
    <div className="card">
      <h1>Admin</h1>
      {q.isPending && <p role="status">Verifying admin access…</p>}
      {q.isError && <p className="banner error" role="alert">{q.error.message}</p>}
      {q.data && <p role="status">Signed in as {q.data.user.name} ({q.data.user.email}). The API has confirmed your admin access.</p>}
    </div>
  );
}
