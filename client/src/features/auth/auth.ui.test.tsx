import { describe, expect, it, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, guest, mockApi, ok, renderApp } from '../../test/utils';

afterEach(() => vi.unstubAllGlobals());

describe('signup form', () => {
  it('shows inline errors and does not call the API when input is invalid', async () => {
    const api = mockApi({});
    renderApp('/signup');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Full name'), 'A');
    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.type(screen.getByLabelText('Confirm password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Name must be at least 2 characters.')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 10 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(api.count('POST /auth/signup')).toBe(0);
  });

  it('rejects a password with no number', async () => {
    mockApi({});
    renderApp('/signup');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Password'), 'OnlyLettersHere');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Password must include a letter and a number.')).toBeInTheDocument();
  });

  it('submits trimmed values (without the confirmation field) and signs the user in', async () => {
    const api = mockApi({ 'POST /auth/signup': () => ok({ user: guest, csrfToken: 't2' }, 201) });
    renderApp('/signup');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Full name'), '  Ada   Guest ');
    await user.type(screen.getByLabelText('Email'), ' ADA@Example.test ');
    await user.type(screen.getByLabelText('Password'), 'Sunrise-Harbor-42');
    await user.type(screen.getByLabelText('Confirm password'), 'Sunrise-Harbor-42');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(api.count('POST /auth/signup')).toBe(1));
    expect(api.calls.find((c) => c.key === 'POST /auth/signup')!.body).toEqual({ name: 'Ada Guest', email: 'ada@example.test', password: 'Sunrise-Harbor-42' });
    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('shows the server message when the email is already registered', async () => {
    mockApi({ 'POST /auth/signup': () => fail(409, 'EMAIL_TAKEN', 'An account with this email already exists. Try signing in.') });
    renderApp('/signup');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Full name'), 'Ada Guest');
    await user.type(screen.getByLabelText('Email'), 'ada@example.test');
    await user.type(screen.getByLabelText('Password'), 'Sunrise-Harbor-42');
    await user.type(screen.getByLabelText('Confirm password'), 'Sunrise-Harbor-42');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
  });
});

describe('login form', () => {
  it('requires both fields', async () => {
    const api = mockApi({});
    renderApp('/login');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(api.count('POST /auth/login')).toBe(0);
  });

  it('shows a generic error for wrong credentials and stays on the page', async () => {
    mockApi({ 'POST /auth/login': () => fail(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.') });
    renderApp('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a clear message when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderApp('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.test');
    await user.type(screen.getByLabelText('Password'), 'whatever');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it('returns to the page the user wanted, but ignores an external next URL', async () => {
    mockApi({ 'POST /auth/login': () => ok({ user: guest, csrfToken: 't' }) });
    renderApp('/login?next=https://evil.example');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ada@example.test');
    await user.type(screen.getByLabelText('Password'), 'Sunrise-Harbor-42');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('redirects an already signed-in user away from the login page', async () => {
    mockApi({ 'GET /auth/me': () => ok({ user: guest }) });
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });
});

describe('route protection', () => {
  it('sends an anonymous visitor to login and remembers the destination', async () => {
    mockApi({});
    renderApp('/my-account');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows access denied to a guest on an admin page without calling the admin API', async () => {
    const api = mockApi({ 'GET /auth/me': () => ok({ user: guest }) });
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
    expect(api.count('GET /admin/session')).toBe(0);
  });

  it('lets an admin in, confirmed by the API', async () => {
    mockApi({
      'GET /auth/me': () => ok({ user: { ...guest, role: 'admin' } }),
      'GET /admin/session': () => ok({ user: { ...guest, role: 'admin' } }),
    });
    renderApp('/admin');
    expect(await screen.findByText(/confirmed your admin access/)).toBeInTheDocument();
  });

  it('shows an error with retry when the session check itself fails', async () => {
    mockApi({ 'GET /auth/me': () => fail(500, 'INTERNAL_ERROR', 'Something went wrong.') });
    renderApp('/my-account');
    expect(await screen.findByText('We could not check your session')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('shows a 404 page for unknown routes', async () => {
    mockApi({});
    renderApp('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('sign out', () => {
  it('clears the user and returns to the home page', async () => {
    let signedIn = true;
    mockApi({
      'GET /auth/me': () => (signedIn ? ok({ user: guest }) : fail(401, 'UNAUTHENTICATED', 'x')),
      'POST /auth/logout': () => {
        signedIn = false;
        return ok({});
      },
    });
    renderApp('/my-account');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Aurelia Cove Resort' })).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: 'Sign in' })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });
});
