import { createContext, useCallback, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setCsrfToken } from '../../lib/api';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'guest' | 'manager' | 'admin';
  phone: string | null;
  country: string | null;
  preferredCurrency: string | null;
}

interface AuthPayload {
  user: User;
  csrfToken: string;
}

export interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  /** Set when the session check itself failed (server down), as opposed to "not signed in". */
  error: ApiError | null;
  login: (input: { email: string; password: string }) => Promise<User>;
  signup: (input: { name: string; email: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
  refetch: () => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthContextValue | null>(null);

const ME_KEY = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();

  const me = useQuery<User | null, ApiError>({
    queryKey: ME_KEY,
    retry: false,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      try {
        return (await api<{ user: User }>('/auth/me')).user;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null; // not signed in is a normal state
        throw e;
      }
    },
  });

  const accept = useCallback(
    (p: AuthPayload) => {
      setCsrfToken(p.csrfToken);
      qc.setQueryData(ME_KEY, p.user);
      return p.user;
    },
    [qc],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: me.data ?? null,
      isLoading: me.isPending,
      error: me.error,
      login: async (input) => accept(await api<AuthPayload>('/auth/login', { method: 'POST', body: input })),
      signup: async (input) => accept(await api<AuthPayload>('/auth/signup', { method: 'POST', body: input })),
      logout: async () => {
        try {
          await api('/auth/logout', { method: 'POST' });
        } finally {
          // Even if the request failed, drop local state so the UI never shows a stale signed-in user.
          setCsrfToken(null);
          // Drop everything the previous user could see, but keep the live session query so the UI updates.
          qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' });
          qc.setQueryData(ME_KEY, null);
        }
      },
      setUser: (u) => qc.setQueryData(ME_KEY, u),
      refetch: () => void me.refetch(),
    }),
    [me, qc, accept],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
