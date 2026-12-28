const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1';

export interface FieldError {
  path: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  errors: FieldError[];
  constructor(status: number, code: string, message: string, errors: FieldError[] = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

interface Envelope<T> {
  success: boolean;
  message: string;
  data?: T;
  code?: string;
  errors?: FieldError[];
}

// The CSRF token lives only in memory (never localStorage) and is re-issued by the server on login/logout.
let csrfToken: string | null = null;
export const setCsrfToken = (t: string | null) => {
  csrfToken = t;
};

async function request<T>(path: string, method: string, body: unknown, token: string | null): Promise<Envelope<T> & { status: number }> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-CSRF-Token': token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Check your connection and try again.');
  }
  let json: Envelope<T>;
  try {
    json = (await res.json()) as Envelope<T>;
  } catch {
    throw new ApiError(res.status, 'BAD_RESPONSE', 'The server sent an unexpected response.');
  }
  return { ...json, status: res.status };
}

async function fetchCsrf(): Promise<string> {
  const r = await request<{ csrfToken: string }>('/auth/csrf', 'GET', undefined, null);
  if (!r.success || !r.data) throw new ApiError(r.status, r.code ?? 'CSRF_UNAVAILABLE', r.message);
  csrfToken = r.data.csrfToken;
  return csrfToken;
}

/** Calls the API and returns `data`; throws ApiError for any failure. */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = (opts.method ?? 'GET').toUpperCase();
  const mutating = method !== 'GET' && method !== 'HEAD';
  let token = mutating ? (csrfToken ?? (await fetchCsrf())) : null;

  let r = await request<T>(path, method, opts.body, token);
  if (mutating && r.code === 'CSRF_INVALID') {
    // Session was replaced (logout, expiry): fetch a fresh token and retry once.
    token = await fetchCsrf();
    r = await request<T>(path, method, opts.body, token);
  }
  if (!r.success) throw new ApiError(r.status, r.code ?? 'ERROR', r.message, r.errors ?? []);
  return r.data as T;
}
