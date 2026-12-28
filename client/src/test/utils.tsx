import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { AuthProvider } from '../features/auth/AuthContext';
import { CurrencyProvider } from '../features/currency/CurrencyContext';
import App from '../App';

export type Handler = (body: unknown) => { status?: number; body: unknown };
type Routes = Record<string, Handler>; // key: "METHOD /path"

export const ok = (data: unknown, status = 200) => ({ status, body: { success: true, message: 'ok', data } });
export const fail = (status: number, code: string, message: string, errors: unknown[] = []) => ({
  status,
  body: { success: false, message, code, errors },
});
export const eurOnly = { base: 'EUR', rates: { EUR: 1 }, countries: [{ code: 'DE', currency: 'EUR' }], fetchedAt: null, stale: true, attribution: 'Rates By Exchange Rate API' };
export const withRates = (over: Record<string, unknown> = {}) => ({
  base: 'EUR', rates: { EUR: 1, PKR: 300, USD: 1.1 }, fetchedAt: new Date().toISOString(), stale: false, attribution: 'Rates By Exchange Rate API',
  countries: [{ code: 'DE', currency: 'EUR' }, { code: 'PK', currency: 'PKR' }, { code: 'US', currency: 'USD' }], ...over,
});
export const guest = { id: '1', name: 'Ada Guest', email: 'ada@example.test', role: 'guest', phone: null, country: null, preferredCurrency: null };

/** Mocks fetch. Unlisted CSRF requests succeed; unlisted /auth/me means "not signed in". */
export function mockApi(routes: Routes) {
  const calls: { key: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1', '');
    const key = `${init?.method ?? 'GET'} ${path}`;
    const body = init?.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ key, body });
    const handler =
      routes[key] ??
      (key === 'GET /auth/csrf' ? () => ok({ csrfToken: 'tok' })
        : key === 'GET /auth/me' ? () => fail(401, 'UNAUTHENTICATED', 'Please sign in.')
        : key === 'GET /currencies' ? () => ok(eurOnly)
        : key === 'GET /settings' ? () => fail(404, 'NOT_FOUND', 'Site settings not found.')
        : undefined);
    if (!handler) throw new Error(`Unmocked request: ${key}`);
    const r = handler(body);
    return { status: r.status ?? 200, json: async () => r.body } as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, count: (key: string) => calls.filter((c) => c.key === key).length };
}

export function renderApp(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <CurrencyProvider>
            <App />
          </CurrencyProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
