const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  code?: string;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  return (await res.json()) as ApiResponse<T>;
}
