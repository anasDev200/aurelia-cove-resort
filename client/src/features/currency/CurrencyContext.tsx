import { createContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../auth/useAuth';

export interface CurrencySnapshot {
  base: 'EUR';
  rates: Record<string, number>;
  countries: { code: string; currency: string }[];
  fetchedAt: string | null;
  stale: boolean;
  attribution: string;
}

export interface CurrencyValue {
  currency: string; // currency being displayed
  rate: number; // 1 EUR = rate * currency
  country: string | null;
  countries: { code: string; currency: string }[];
  stale: boolean;
  attribution: string;
  /** null = use the default (EUR) */
  setCountry: (code: string | null) => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const CurrencyContext = createContext<CurrencyValue | null>(null);

const KEY = 'aurelia.country';
const DEFAULT_MARK = '-'; // the visitor explicitly chose the default (EUR)

// Remembering a display preference in localStorage is fine; it is not a secret (sessions never go there).
const read = (): string | null | undefined => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === DEFAULT_MARK) return null;
    return v && /^[A-Z]{2}$/.test(v) ? v : undefined;
  } catch {
    return undefined;
  }
};
const write = (code: string | null) => {
  try {
    localStorage.setItem(KEY, code ?? DEFAULT_MARK);
  } catch {
    /* private mode: the choice just will not persist */
  }
};

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const { user, setUser } = useAuth();
  const [choice, setChoice] = useState<string | null | undefined>(read);
  const snap = useQuery({ queryKey: ['currencies'], queryFn: () => api<CurrencySnapshot>('/currencies'), staleTime: 60 * 60_000, retry: 1 });

  const countries = snap.data?.countries ?? [];
  // Visitor's own choice wins, then the signed-in user's saved country, then the default.
  const country = choice !== undefined ? choice : (user?.country ?? null);
  const match = country ? countries.find((c) => c.code === country) : undefined;
  const currency = match?.currency ?? 'EUR';
  const rate = snap.data?.rates[currency] ?? 1;

  const setCountry = useCallback(
    (code: string | null) => {
      setChoice(code);
      write(code);
      if (!user) return;
      const cur = code ? countries.find((c) => c.code === code)?.currency : undefined;
      // Best effort: remember it on the account too. A failure must never block the visitor.
      api<{ user: typeof user }>('/auth/me', { method: 'PATCH', body: { country: code ?? '', preferredCurrency: cur ?? '' } })
        .then((r) => setUser(r.user))
        .catch(() => undefined);
    },
    [user, countries, setUser],
  );

  const value = useMemo<CurrencyValue>(
    () => ({
      currency, rate, country: match ? country : null, countries,
      stale: snap.data?.stale ?? true, attribution: snap.data?.attribution ?? '', setCountry,
    }),
    [currency, rate, country, match, countries, snap.data, setCountry],
  );
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}
