import { useEffect, useState } from 'react';
import { api } from './lib/api';
import './App.css';

type Health = { uptime: number; db: string };
type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ok'; data: Health };

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    api<Health>('/health')
      .then((r) =>
        setState(r.success && r.data ? { status: 'ok', data: r.data } : { status: 'error', message: r.message }),
      )
      .catch(() => setState({ status: 'error', message: 'Cannot reach the API. Is the server running?' }));
  }, []);

  return (
    <main className="shell">
      <h1>Aurelia Cove Resort</h1>
      <p className="tag">Where architecture meets tranquility.</p>
      <section aria-live="polite" className="status">
        {state.status === 'loading' && <p>Checking API…</p>}
        {state.status === 'error' && <p role="alert">API: {state.message}</p>}
        {state.status === 'ok' && <p>API healthy · database {state.data.db}</p>}
      </section>
    </main>
  );
}
