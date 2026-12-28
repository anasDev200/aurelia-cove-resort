import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setCsrfToken } from './api';

const res = (status: number, body: unknown) => ({ status, json: async () => body }) as Response;

afterEach(() => {
  setCsrfToken(null);
  vi.unstubAllGlobals();
});

describe('api()', () => {
  it('sends credentials and the CSRF token on mutations', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(res(200, { success: true, message: '', data: { csrfToken: 't1' } }))
      .mockResolvedValueOnce(res(200, { success: true, message: '', data: { ok: 1 } }));
    vi.stubGlobal('fetch', f);
    await api('/x', { method: 'POST', body: { a: 1 } });
    const init = f.mock.calls[1]![1] as RequestInit;
    expect(init.credentials).toBe('include');
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('t1');
  });

  it('refreshes the token and retries once when the server says CSRF_INVALID', async () => {
    setCsrfToken('stale');
    const f = vi.fn()
      .mockResolvedValueOnce(res(403, { success: false, message: 'bad', code: 'CSRF_INVALID' }))
      .mockResolvedValueOnce(res(200, { success: true, message: '', data: { csrfToken: 'fresh' } }))
      .mockResolvedValueOnce(res(200, { success: true, message: '', data: { done: true } }));
    vi.stubGlobal('fetch', f);
    await expect(api('/x', { method: 'POST' })).resolves.toEqual({ done: true });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('does not retry forever', async () => {
    setCsrfToken('stale');
    const f = vi.fn(async (url: string) =>
      String(url).endsWith('/auth/csrf')
        ? res(200, { success: true, message: '', data: { csrfToken: 'x' } })
        : res(403, { success: false, message: 'bad', code: 'CSRF_INVALID' }));
    vi.stubGlobal('fetch', f);
    await expect(api('/x', { method: 'POST' })).rejects.toMatchObject({ code: 'CSRF_INVALID' });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('turns a network failure into a friendly ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('handles a non-JSON response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 502, json: async () => { throw new Error('no json'); } }));
    const err = await api('/health').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('BAD_RESPONSE');
  });

  it('exposes field errors from the server', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res(400, { success: false, message: 'Bad', code: 'VALIDATION_ERROR', errors: [{ path: 'email', message: 'Nope' }] })));
    await expect(api('/x')).rejects.toMatchObject({ errors: [{ path: 'email', message: 'Nope' }] });
  });
});
