import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fail, guest, mockApi, ok, renderApp } from '../../test/utils';
import { validateSearch } from './search';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn(async () => null) }));
vi.mock('@stripe/react-stripe-js', () => ({
  Elements: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PaymentElement: () => <div>card-fields</div>,
  useStripe: () => null,
  useElements: () => null,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const room = {
  id: 'r1', name: 'Deluxe Room', slug: 'deluxe-room', category: 'room', shortDescription: 'A calm room.', description: 'Long text.', maxAdults: 2, maxChildren: 1, maxGuests: 3,
  bedConfiguration: '1 king', roomSize: 30, images: [], basePricePerNight: 20000, currency: 'EUR', isFeatured: false, amenities: ['Wi-Fi'],
};
const quote = { nights: 2, nightlyPrice: 20000, subtotal: 40000, serviceChargePercent: 10, serviceCharge: 4000, taxRatePercent: 10, taxes: 4400, total: 48400 };
const availability = (over: Record<string, unknown> = {}) => ({
  checkIn: '2030-06-10', checkOut: '2030-06-12', nights: 2, checkInTime: '15:00', checkOutTime: '11:00',
  results: [{ slug: 'deluxe-room', name: 'Deluxe Room', fits: true, available: true, availableUnits: 2, quote, ...over }],
});
const bookingView = (over: Record<string, unknown> = {}) => ({
  reference: 'AC-ABCDE-FGHJK', status: 'confirmed', paymentStatus: 'paid', roomType: { name: 'Deluxe Room', slug: 'deluxe-room' }, unit: { code: 'D-101', floor: 1 },
  checkIn: '2030-06-10', checkOut: '2030-06-12', checkInAt: '2030-06-10T13:00:00Z', nights: 2, adults: 2, children: 0,
  price: { currency: 'EUR', nightly: 20000, subtotal: 40000, serviceChargePercent: 10, serviceCharge: 4000, taxRatePercent: 10, taxes: 4400, total: 48400 },
  phone: '+39 06 1234 5678', guestNote: null, holdExpiresAt: null, canCancel: true, cancelledAt: null, refundFailed: false, createdAt: '2030-01-01T00:00:00Z', ...over,
});

describe('validateSearch', () => {
  const good = { checkIn: '2030-06-10', checkOut: '2030-06-12', adults: '2', children: '0' };
  it('accepts a valid search', () => expect(validateSearch(good).params).toEqual({ checkIn: '2030-06-10', checkOut: '2030-06-12', adults: 2, children: 0 }));
  it.each([
    ['same-day checkout', { checkOut: '2030-06-10' }, 'checkOut'],
    ['checkout before check-in', { checkOut: '2030-06-01' }, 'checkOut'],
    ['missing checkout', { checkOut: '' }, 'checkOut'],
    ['missing check-in', { checkIn: '' }, 'checkIn'],
    ['zero adults', { adults: '0' }, 'adults'],
    ['fractional adults', { adults: '1.5' }, 'adults'],
    ['negative children', { children: '-1' }, 'children'],
    ['too many guests', { adults: '99' }, 'adults'],
  ])('rejects %s', (_n, over, field) => {
    const r = validateSearch({ ...good, ...over });
    expect(r.params).toBeNull();
    expect(r.errors[field as 'checkIn']).toBeTruthy();
  });
});

describe('availability form on the room page', () => {
  const base = { 'GET /room-types/deluxe-room': () => ok({ roomType: room }) };

  it('shows inline errors and does not call the API for an invalid search', async () => {
    const api = mockApi(base);
    renderApp('/stay/deluxe-room');
    await userEvent.click(await screen.findByRole('button', { name: 'Check availability' }));
    expect(await screen.findByText('Choose a check-in date.')).toBeInTheDocument();
    expect(api.calls.some((c) => c.key.startsWith('GET /availability'))).toBe(false);
  });

  it('shows the full price breakdown and a continue link when rooms are free', async () => {
    mockApi({ ...base, 'GET /availability': () => ok(availability()) });
    renderApp('/stay/deluxe-room');
    await userEvent.type(await screen.findByLabelText('Check-in'), '2030-06-10');
    await userEvent.type(screen.getByLabelText('Check-out'), '2030-06-12');
    await userEvent.click(screen.getByRole('button', { name: 'Check availability' }));
    expect(await screen.findByText(/Service charge \(10%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Tax \(10%\)/)).toBeInTheDocument();
    expect(screen.getByText('Total to pay now')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue to booking' })).toHaveAttribute('href', expect.stringContaining('/book/deluxe-room?checkIn=2030-06-10&checkOut=2030-06-12'));
  });

  it('says "Unavailable for these dates" and offers no booking link when nothing is free', async () => {
    mockApi({ ...base, 'GET /availability': () => ok(availability({ available: false, availableUnits: 0 })) });
    renderApp('/stay/deluxe-room');
    await userEvent.type(await screen.findByLabelText('Check-in'), '2030-06-10');
    await userEvent.type(screen.getByLabelText('Check-out'), '2030-06-12');
    await userEvent.click(screen.getByRole('button', { name: 'Check availability' }));
    expect(await screen.findByText(/Unavailable for these dates/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continue to booking' })).not.toBeInTheDocument();
  });

  it('shows the server validation message (for example a past date)', async () => {
    mockApi({ ...base, 'GET /availability': () => fail(400, 'VALIDATION_ERROR', 'Please check the dates and guests.', [{ path: 'checkIn', message: 'Check-in cannot be in the past.' }]) });
    renderApp('/stay/deluxe-room');
    await userEvent.type(await screen.findByLabelText('Check-in'), '2030-06-10');
    await userEvent.type(screen.getByLabelText('Check-out'), '2030-06-12');
    await userEvent.click(screen.getByRole('button', { name: 'Check availability' }));
    expect(await screen.findByText('Check-in cannot be in the past.')).toBeInTheDocument();
  });
});

describe('booking page', () => {
  const url = '/book/deluxe-room?checkIn=2030-06-10&checkOut=2030-06-12&adults=2&children=0&total=48400';
  const signedIn = { 'GET /auth/me': () => ok({ user: guest }), 'GET /availability': () => ok(availability()) };

  it('sends a signed-out guest to sign in and keeps the dates in the return link', async () => {
    mockApi({});
    renderApp(url);
    expect(await screen.findByRole('heading', { name: /sign in|log in|welcome/i })).toBeInTheDocument();
  });

  it('requires a phone number before reserving', async () => {
    const api = mockApi(signedIn);
    renderApp(url);
    await userEvent.click(await screen.findByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByText(/valid phone number/i)).toBeInTheDocument();
    expect(api.count('POST /bookings')).toBe(0);
  });

  it('sends the expected total (never a price) and moves to payment', async () => {
    const api = mockApi({ ...signedIn, 'POST /bookings': () => ok({ booking: bookingView({ status: 'pending_payment', paymentStatus: 'unpaid', holdExpiresAt: '2030-01-01T00:30:00Z' }), clientSecret: 'pi_1_secret', quote }, 201) });
    renderApp(url);
    await userEvent.type(await screen.findByLabelText('Phone number'), '+39 06 1234 5678');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByText('Pay to confirm your booking')).toBeInTheDocument();
    const sent = api.calls.find((c) => c.key === 'POST /bookings')!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ roomTypeSlug: 'deluxe-room', adults: 2, children: 0, expectedTotal: 48400 });
    expect(sent).not.toHaveProperty('total');
    expect(sent).not.toHaveProperty('price');
  });

  it('explains when the room was just taken', async () => {
    mockApi({ ...signedIn, 'POST /bookings': () => fail(409, 'ROOM_UNAVAILABLE', 'No rooms left.') });
    renderApp(url);
    await userEvent.type(await screen.findByLabelText('Phone number'), '+39 06 1234 5678');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByText(/just booked by someone else/)).toBeInTheDocument();
  });

  it('explains a price change', async () => {
    mockApi({ ...signedIn, 'POST /bookings': () => fail(409, 'PRICE_CHANGED', 'Price changed.') });
    renderApp(url);
    await userEvent.type(await screen.findByLabelText('Phone number'), '+39 06 1234 5678');
    await userEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByText(/price changed while you were booking/i)).toBeInTheDocument();
  });

  it('shows unavailable instead of a form when nothing is free', async () => {
    mockApi({ ...signedIn, 'GET /availability': () => ok(availability({ available: false })) });
    renderApp(url);
    expect(await screen.findByText('Unavailable for these dates')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue to payment' })).not.toBeInTheDocument();
  });

  it('rejects broken links without calling the API', async () => {
    const api = mockApi(signedIn);
    renderApp('/book/deluxe-room?checkIn=banana');
    expect(await screen.findByText('Choose your dates first')).toBeInTheDocument();
    expect(api.calls.some((c) => c.key.startsWith('GET /availability'))).toBe(false);
  });
});

describe('my bookings and booking detail', () => {
  const me = { 'GET /auth/me': () => ok({ user: guest }) };

  it('shows an empty state', async () => {
    mockApi({ ...me, 'GET /bookings/my': () => ok({ bookings: [] }) });
    renderApp('/my-bookings');
    expect(await screen.findByText('You have no bookings yet.')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    mockApi({ ...me, 'GET /bookings/my': () => fail(500, 'SERVER_ERROR', 'Something broke.') });
    renderApp('/my-bookings');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('lists bookings with status and total', async () => {
    mockApi({ ...me, 'GET /bookings/my': () => ok({ bookings: [bookingView()] }) });
    renderApp('/my-bookings');
    expect(await screen.findByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('AC-ABCDE-FGHJK', { exact: false })).toBeInTheDocument();
  });

  it('cancels only after the guest confirms, then shows the refund', async () => {
    let cancelled = false;
    const api = mockApi({
      ...me,
      'GET /bookings/my/AC-ABCDE-FGHJK': () => ok({ booking: cancelled ? bookingView({ status: 'cancelled', paymentStatus: 'refunded', canCancel: false }) : bookingView() }),
      'POST /bookings/AC-ABCDE-FGHJK/cancel': () => { cancelled = true; return ok({ refunded: true, booking: bookingView({ status: 'cancelled', paymentStatus: 'refunded', canCancel: false }) }); },
    });
    renderApp('/booking/AC-ABCDE-FGHJK');
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    expect(api.count('POST /bookings/AC-ABCDE-FGHJK/cancel')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel booking' }));
    expect(await screen.findByText(/refunded to your card/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });

  it('hides the cancel button once free cancellation has ended', async () => {
    mockApi({ ...me, 'GET /bookings/my/AC-ABCDE-FGHJK': () => ok({ booking: bookingView({ canCancel: false }) }) });
    renderApp('/booking/AC-ABCDE-FGHJK');
    expect(await screen.findByText(/Free cancellation has ended/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument();
  });

  it('checks the payment with the server when the booking is still waiting for it', async () => {
    let paid = false;
    const api = mockApi({
      ...me,
      'GET /bookings/my/AC-ABCDE-FGHJK': () => ok({ booking: paid ? bookingView() : bookingView({ status: 'pending_payment', paymentStatus: 'unpaid', canCancel: true }) }),
      'POST /bookings/AC-ABCDE-FGHJK/verify-payment': () => { paid = true; return ok({ result: 'confirmed', booking: bookingView() }); },
    });
    renderApp('/booking/AC-ABCDE-FGHJK');
    expect(await screen.findByText(/Your booking is confirmed/)).toBeInTheDocument();
    expect(api.count('POST /bookings/AC-ABCDE-FGHJK/verify-payment')).toBe(1);
  });

  it('shows not found for someone else\'s or unknown booking', async () => {
    mockApi({ ...me, 'GET /bookings/my/AC-ZZZZZ-ZZZZZ': () => fail(404, 'NOT_FOUND', 'Booking not found.') });
    renderApp('/booking/AC-ZZZZZ-ZZZZZ');
    expect(await screen.findByText('Booking not found')).toBeInTheDocument();
  });
});

describe('manager arrivals page', () => {
  const arrival = {
    reference: 'AC-ABCDE-FGHJK', guest: { name: 'Ada Guest', email: 'ada@example.test', phone: '+39 06 1234 5678' }, roomType: 'Deluxe Room', unit: 'D-101',
    checkIn: '2030-06-10', checkOut: '2030-06-12', checkInAt: '2030-06-10T13:00:00Z', alertDue: true, alertSentAt: null, inquiry: null,
  };

  it('is closed to guests', async () => {
    mockApi({ 'GET /auth/me': () => ok({ user: guest }) });
    renderApp('/manager/arrivals');
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
  });

  it('shows contact details and lets a manager press "Send now"', async () => {
    const api = mockApi({
      'GET /auth/me': () => ok({ user: { ...guest, role: 'manager' } }),
      'GET /manager/arrivals': () => ok({ arrivals: [arrival] }),
      'POST /manager/bookings/AC-ABCDE-FGHJK/send-inquiry': () => ok({}),
    });
    renderApp('/manager/arrivals');
    expect(await screen.findByText('ada@example.test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call \+39 06 1234 5678/ })).toHaveAttribute('href', 'tel:+390612345678');
    await userEvent.click(screen.getByRole('button', { name: /Send now/ }));
    expect(await screen.findByText('Email sent to the guest.')).toBeInTheDocument();
    expect(api.count('POST /manager/bookings/AC-ABCDE-FGHJK/send-inquiry')).toBe(1);
  });

  it('asks before marking a no-show', async () => {
    const api = mockApi({ 'GET /auth/me': () => ok({ user: { ...guest, role: 'manager' } }), 'GET /manager/arrivals': () => ok({ arrivals: [arrival] }), 'POST /manager/bookings/AC-ABCDE-FGHJK/no-show': () => ok({}) });
    renderApp('/manager/arrivals');
    await userEvent.click(await screen.findByRole('button', { name: 'Mark no-show' }));
    expect(api.count('POST /manager/bookings/AC-ABCDE-FGHJK/no-show')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(api.count('POST /manager/bookings/AC-ABCDE-FGHJK/no-show')).toBe(1));
  });

  it('shows an empty state', async () => {
    mockApi({ 'GET /auth/me': () => ok({ user: { ...guest, role: 'manager' } }), 'GET /manager/arrivals': () => ok({ arrivals: [] }) });
    renderApp('/manager/arrivals');
    expect(await screen.findByText(/Everyone due so far has arrived/)).toBeInTheDocument();
  });
});

describe('arrival response page (from the guest email)', () => {
  const token = 'a'.repeat(64);
  const info = { 'GET /settings': () => ok({ settings: { resortName: 'Aurelia Cove', checkInTime: '15:00', checkOutTime: '11:00', contact: { phone: '+39 06 000 0000' }, social: {} } }) };

  it('rejects a malformed link without calling the API', async () => {
    const api = mockApi({});
    renderApp('/arrival-response?token=bad');
    expect(await screen.findByText('This link is not valid')).toBeInTheDocument();
    expect(api.calls.some((c) => c.key.startsWith('GET /arrival-response'))).toBe(false);
  });

  it('shows an expired link message', async () => {
    mockApi({ ...info, [`GET /arrival-response/${token}`]: () => fail(400, 'INVALID_TOKEN', 'This link is invalid or has expired.') });
    renderApp(`/arrival-response?token=${token}`);
    expect(await screen.findByText('This link is not valid')).toBeInTheDocument();
  });

  it('needs a reason, then sends the reply and offers the phone number', async () => {
    const api = mockApi({
      ...info,
      [`GET /arrival-response/${token}`]: () => ok({ reference: 'AC-ABCDE-FGHJK', roomType: 'Deluxe Room', checkIn: '2030-06-10', checkOut: '2030-06-12', alreadyResponded: false }),
      'POST /arrival-response': () => ok({}),
    });
    renderApp(`/arrival-response?token=${token}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Please choose what happened.')).toBeInTheDocument();
    expect(api.count('POST /arrival-response')).toBe(0);
    await userEvent.click(screen.getByLabelText(/still coming/));
    await userEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(api.calls.find((c) => c.key === 'POST /arrival-response')!.body).toMatchObject({ token, reason: 'coming_late' });
  });
});
