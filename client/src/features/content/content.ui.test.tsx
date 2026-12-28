import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, guest, mockApi, ok, renderApp, withRates } from '../../test/utils';

const room = (over: Record<string, unknown> = {}) => ({
  id: '1', name: 'Deluxe Room', slug: 'deluxe-room', category: 'room', shortDescription: 'Space and a pool view.',
  maxAdults: 2, maxChildren: 1, maxGuests: 3, bedConfiguration: '1 king bed', roomSize: 34, images: [], basePricePerNight: 19500, currency: 'EUR', isFeatured: true, ...over,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('stay page', () => {
  it('shows a loading state, then the rooms with EUR prices', async () => {
    mockApi({ 'GET /room-types': () => ok({ roomTypes: [room(), room({ id: '2', name: 'Family Suite', slug: 'family-suite', basePricePerNight: 38050 })] }) });
    renderApp('/stay');
    expect(screen.getByRole('status')).toHaveTextContent('Loading accommodation');
    expect(await screen.findByRole('link', { name: 'Deluxe Room' })).toHaveAttribute('href', '/stay/deluxe-room');
    expect(screen.getByText('€195')).toBeInTheDocument();
    expect(screen.getByText('€380.50')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /coming soon/ })).toHaveLength(2); // placeholders, not broken images
  });

  it('shows a friendly empty state', async () => {
    mockApi({ 'GET /room-types': () => ok({ roomTypes: [] }) });
    renderApp('/stay');
    expect(await screen.findByText(/will be listed here soon/)).toBeInTheDocument();
  });

  it('shows the error and retries', async () => {
    let n = 0;
    // The first 3 calls fail (1 try + 2 automatic retries), so the error is shown; the 4th succeeds.
    mockApi({ 'GET /room-types': () => (++n <= 3 ? fail(500, 'INTERNAL_ERROR', 'Something went wrong.') : ok({ roomTypes: [room()] })) });
    renderApp('/stay');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Deluxe Room' })).toBeInTheDocument();
  });

  it('survives the API being unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderApp('/stay');
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it('filters by type and ignores junk in the URL', async () => {
    const api = mockApi({ 'GET /room-types': () => ok({ roomTypes: [room()] }) });
    renderApp('/stay?category=<script>');
    await screen.findByRole('link', { name: 'Deluxe Room' });
    expect(api.calls.find((c) => c.key === 'GET /room-types')).toBeTruthy();
    expect(api.calls.some((c) => c.key.includes('script'))).toBe(false);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Suites' }));
    await waitFor(() => expect(api.calls.some((c) => c.key === 'GET /room-types')).toBe(true));
    expect(screen.getByRole('button', { name: 'Suites' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says "Price on request" instead of showing €0', async () => {
    mockApi({ 'GET /room-types': () => ok({ roomTypes: [room({ basePricePerNight: 0 })] }) });
    renderApp('/stay');
    expect(await screen.findByText('Price on request')).toBeInTheDocument();
  });

  it('handles very long names without breaking', async () => {
    const long = 'Penthouse '.repeat(30).trim();
    mockApi({ 'GET /room-types': () => ok({ roomTypes: [room({ name: long })] }) });
    renderApp('/stay');
    expect(await screen.findByRole('link', { name: long })).toBeInTheDocument();
  });
});

describe('room detail', () => {
  it('shows the details and an honest note that online booking is not open', async () => {
    mockApi({ 'GET /room-types/deluxe-room': () => ok({ roomType: { ...room(), description: 'First paragraph.\n\nSecond paragraph.', amenities: ['Wi-Fi', 'Balcony'] } }) });
    renderApp('/stay/deluxe-room');
    expect(await screen.findByRole('heading', { name: 'Deluxe Room' })).toBeInTheDocument();
    expect(screen.getByText('Second paragraph.')).toBeInTheDocument();
    expect(screen.getByText('Balcony')).toBeInTheDocument();
    expect(screen.getByText(/up to 3 \(2 adults, 1 children\)/)).toBeInTheDocument();
    expect(screen.getByText(/Online booking is not open yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /book/i })).not.toBeInTheDocument(); // no dead buttons
  });

  it('shows "not found" for an unknown room and does not retry a 404', async () => {
    const api = mockApi({ 'GET /room-types/nope': () => fail(404, 'NOT_FOUND', 'Accommodation not found.') });
    renderApp('/stay/nope');
    expect(await screen.findByRole('heading', { name: 'Accommodation not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all accommodation' })).toHaveAttribute('href', '/stay');
    expect(api.count('GET /room-types/nope')).toBe(1);
  });

  it('shows an image with alt text when one exists, and falls back if it fails to load', async () => {
    mockApi({ 'GET /room-types/deluxe-room': () => ok({ roomType: { ...room({ images: [{ url: 'https://img.example/a.jpg', alt: 'A bright room' }] }), description: 'd', amenities: [] } }) });
    renderApp('/stay/deluxe-room');
    const img = await screen.findByAltText('A bright room');
    img.dispatchEvent(new Event('error'));
    expect(await screen.findByRole('img', { name: /coming soon/ })).toBeInTheDocument();
  });
});

describe('experiences and FAQ', () => {
  it('labels staff-only areas', async () => {
    mockApi({
      'GET /facilities': () => ok({ facilities: [
        { id: '1', name: 'Outdoor Pool', slug: 'pool', kind: 'pool', summary: 'A pool.', description: 'Hours confirmed by the resort.', images: [], staffOnly: false },
        { id: '2', name: 'Kitchen', slug: 'kitchen', kind: 'dining', summary: 'Behind the restaurant.', description: 'Staff only.', images: [], staffOnly: true },
      ] }),
    });
    renderApp('/experiences');
    expect(await screen.findByRole('heading', { name: 'Kitchen' })).toBeInTheDocument();
    expect(screen.getAllByText('Staff area, not open to guests')).toHaveLength(1);
  });

  it('groups FAQs by topic in order', async () => {
    mockApi({
      'GET /faqs': () => ok({ faqs: [
        { id: '1', topic: 'Stay', question: 'Check-in time?', answer: 'See your confirmation.' },
        { id: '2', topic: 'Payment', question: 'How do I pay?', answer: 'Options are shown at booking.' },
        { id: '3', topic: 'Stay', question: 'Late check-out?', answer: 'Ask us.' },
      ] }),
    });
    renderApp('/faq');
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent);
    expect(headings).toEqual(['Stay', 'Payment']);
    const stay = screen.getByRole('region', { name: 'Stay' });
    expect(within(stay).getAllByText(/\?$/)).toHaveLength(2);
  });

  it('shows an empty FAQ state', async () => {
    mockApi({ 'GET /faqs': () => ok({ faqs: [] }) });
    renderApp('/faq');
    expect(await screen.findByText(/will be added here soon/)).toBeInTheDocument();
  });
});

describe('policy pages', () => {
  it('shows the draft notice and renders text as text, never as HTML', async () => {
    mockApi({ 'GET /pages/terms': () => ok({ page: { slug: 'terms', title: 'Terms and Conditions', body: 'Line one.\n\n<script>alert(1)</script><img src=x onerror=alert(2)>', isDraft: true, updatedAt: '2026-12-01T00:00:00.000Z' } }) });
    const { container } = renderApp('/terms');
    expect(await screen.findByRole('heading', { name: 'Terms and Conditions' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('draft');
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(container.querySelector('main script')).toBeNull();
    expect(container.querySelector('main img')).toBeNull();
  });

  it('has no draft notice for a final page', async () => {
    mockApi({ 'GET /pages/about': () => ok({ page: { slug: 'about', title: 'About', body: 'Hello.', isDraft: false, updatedAt: '2026-12-01T00:00:00.000Z' } }) });
    renderApp('/about');
    await screen.findByRole('heading', { name: 'About' });
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('shows not found when the page does not exist', async () => {
    mockApi({ 'GET /pages/terms': () => fail(404, 'NOT_FOUND', 'Page not found.') });
    renderApp('/terms');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('currency', () => {
  const rooms = () => ok({ roomTypes: [room()] });

  it('shows euro only by default', async () => {
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates()) });
    renderApp('/stay');
    await screen.findByText('€195');
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });

  it('converts when a country is chosen, keeps it after reload, and says it is charged in EUR', async () => {
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates()) });
    const first = renderApp('/stay');
    await screen.findByText('€195');
    const select = await screen.findByLabelText('Show prices for');
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Pakistan (PKR)' })).toBeInTheDocument());
    await userEvent.setup().selectOptions(select, 'PK');
    expect(await screen.findByText(/≈ PKR 58,500 per night · charged in EUR/)).toBeInTheDocument();
    expect(screen.getByText('€195')).toBeInTheDocument(); // the real price never disappears
    first.unmount();

    renderApp('/stay'); // new visit: preference remembered
    expect(await screen.findByText(/≈ PKR 58,500/)).toBeInTheDocument();
  });

  it('can go back to the default', async () => {
    localStorage.setItem('aurelia.country', 'PK');
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates()) });
    renderApp('/stay');
    await screen.findByText(/≈ PKR/);
    await userEvent.setup().selectOptions(screen.getByLabelText('Show prices for'), '');
    await waitFor(() => expect(screen.queryByText(/≈/)).not.toBeInTheDocument());
  });

  it('falls back to euro if the saved country is no longer offered', async () => {
    localStorage.setItem('aurelia.country', 'BR');
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates()) });
    renderApp('/stay');
    await screen.findByText('€195');
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });

  it('ignores a corrupt saved value', async () => {
    localStorage.setItem('aurelia.country', '<b>x</b>');
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates()) });
    renderApp('/stay');
    await screen.findByText('€195');
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
  });

  it('still works in euro when the rates request fails', async () => {
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => fail(500, 'INTERNAL_ERROR', 'x') });
    renderApp('/stay');
    await screen.findByText('€195');
    expect(screen.getByLabelText('Show prices for')).toBeDisabled();
  });

  it('warns when rates are out of date', async () => {
    localStorage.setItem('aurelia.country', 'PK');
    mockApi({ 'GET /room-types': rooms, 'GET /currencies': () => ok(withRates({ stale: true })) });
    renderApp('/stay');
    expect(await screen.findByText(/rates may be out of date/)).toBeInTheDocument();
  });

  it('uses a signed-in user\'s saved country and saves a new choice to the account', async () => {
    const api = mockApi({
      'GET /auth/me': () => ok({ user: { ...guest, country: 'PK', preferredCurrency: 'PKR' } }),
      'GET /room-types': rooms,
      'GET /currencies': () => ok(withRates()),
      'PATCH /auth/me': () => ok({ user: { ...guest, country: 'US', preferredCurrency: 'USD' } }),
    });
    renderApp('/stay');
    expect(await screen.findByText(/≈ PKR 58,500/)).toBeInTheDocument();
    await userEvent.setup().selectOptions(screen.getByLabelText('Show prices for'), 'US');
    await waitFor(() => expect(api.count('PATCH /auth/me')).toBe(1));
    expect(api.calls.find((c) => c.key === 'PATCH /auth/me')!.body).toEqual({ country: 'US', preferredCurrency: 'USD' });
    expect(await screen.findByText(/≈ \$215/)).toBeInTheDocument();
  });
});

describe('footer', () => {
  it('shows only contact details that exist, and the legal links', async () => {
    mockApi({ 'GET /settings': () => ok({ settings: { resortName: 'Aurelia Cove Resort', checkInTime: '15:00', checkOutTime: '11:00', contact: { phone: '+39 06 1234 5678', email: '', address: '' }, social: {} } }) });
    renderApp('/');
    expect(await screen.findByRole('link', { name: '+39 06 1234 5678' })).toHaveAttribute('href', 'tel:+390612345678');
    expect(screen.queryByRole('link', { name: /@/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy-policy');
    expect(screen.getByRole('link', { name: 'Cancellation policy' })).toHaveAttribute('href', '/cancellation-policy');
  });

  it('does not invent contact details when none are configured', async () => {
    mockApi({});
    renderApp('/');
    await screen.findByRole('heading', { name: 'Aurelia Cove Resort' });
    expect(document.querySelector('address')).toBeNull();
  });
});
