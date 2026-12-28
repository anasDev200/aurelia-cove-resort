import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, mockApi, ok, renderApp } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());
const TOKEN = 'a1'.repeat(32);

describe('forgot password', () => {
  it('validates the email before calling the API', async () => {
    const api = mockApi({});
    renderApp('/forgot-password');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'nope');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(api.count('POST /auth/forgot-password')).toBe(0);
  });

  it('shows the same confirmation without saying whether the account exists', async () => {
    const api = mockApi({ 'POST /auth/forgot-password': () => ok({}) });
    renderApp('/forgot-password');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), ' Ada@Example.test ');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(/If an account exists for ada@example.test/)).toBeInTheDocument();
    expect(api.calls.find((c) => c.key === 'POST /auth/forgot-password')!.body).toEqual({ email: 'ada@example.test' });
  });

  it('shows a rate-limit message', async () => {
    mockApi({ 'POST /auth/forgot-password': () => fail(429, 'RATE_LIMITED', 'Too many attempts. Please wait a few minutes and try again.') });
    renderApp('/forgot-password');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.test');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });
});

describe('reset password', () => {
  it.each([['no token', '/reset-password'], ['malformed token', '/reset-password?token=abc'], ['token with markup', '/reset-password?token=%3Cscript%3E']])(
    'rejects a link with %s without showing the form',
    async (_l, path) => {
      mockApi({});
      renderApp(path);
      expect(await screen.findByText('This reset link is invalid or has expired.')).toBeInTheDocument();
      expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
    },
  );

  it('checks the new password and confirmation', async () => {
    const api = mockApi({});
    renderApp(`/reset-password?token=${TOKEN}`);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('New password'), 'short');
    await user.type(screen.getByLabelText('Confirm new password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByText('Password must be at least 10 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(api.count('POST /auth/reset-password')).toBe(0);
  });

  it('sends the token and new password, then offers sign in', async () => {
    const api = mockApi({ 'POST /auth/reset-password': () => ok({}) });
    renderApp(`/reset-password?token=${TOKEN}`);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('New password'), 'Moonlit-Terrace-77');
    await user.type(screen.getByLabelText('Confirm new password'), 'Moonlit-Terrace-77');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeInTheDocument();
    expect(api.calls.find((c) => c.key === 'POST /auth/reset-password')!.body).toEqual({ token: TOKEN, newPassword: 'Moonlit-Terrace-77' });
    expect(screen.getAllByRole('link', { name: 'Sign in' }).length).toBeGreaterThan(0);
  });

  it('shows the expired-link page when the server rejects the token', async () => {
    mockApi({ 'POST /auth/reset-password': () => fail(400, 'INVALID_TOKEN', 'This reset link is invalid or has expired. Please request a new one.') });
    renderApp(`/reset-password?token=${TOKEN}`);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('New password'), 'Moonlit-Terrace-77');
    await user.type(screen.getByLabelText('Confirm new password'), 'Moonlit-Terrace-77');
    await user.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Request a new link' })).toBeInTheDocument());
  });
});
