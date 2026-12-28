import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../../lib/api';

export interface Quote {
  nights: number; nightlyPrice: number; subtotal: number; serviceChargePercent: number; serviceCharge: number;
  taxRatePercent: number; taxes: number; total: number;
}
export interface AvailabilityResult {
  slug: string; name: string; fits: boolean; available: boolean; availableUnits: number; quote: Quote;
}
export interface AvailabilityResponse {
  checkIn: string; checkOut: string; nights: number; checkInTime: string; checkOutTime: string; results: AvailabilityResult[];
}
export interface BookingView {
  reference: string; status: string; paymentStatus: string;
  roomType: { name: string; slug: string } | null; unit: { code: string; floor?: number } | null;
  checkIn: string; checkOut: string; checkInAt: string; nights: number; adults: number; children: number;
  price: { currency: string; nightly: number; subtotal: number; serviceChargePercent: number; serviceCharge: number; taxRatePercent: number; taxes: number; total: number };
  phone: string | null; guestNote: string | null; holdExpiresAt: string | null; canCancel: boolean; cancelledAt: string | null; refundFailed: boolean; createdAt: string;
}
export interface SearchParams { checkIn: string; checkOut: string; adults: number; children: number }

const noRetryOn4xx = (count: number, err: unknown) => !(err instanceof ApiError && err.status < 500 && err.status !== 0) && count < 2;

export const searchQs = (p: SearchParams) => new URLSearchParams({ checkIn: p.checkIn, checkOut: p.checkOut, adults: String(p.adults), children: String(p.children) }).toString();

export const useAvailability = (p: SearchParams | null) =>
  useQuery({
    queryKey: ['availability', p],
    enabled: p !== null,
    retry: noRetryOn4xx,
    staleTime: 0,
    queryFn: () => api<AvailabilityResponse>(`/availability?${searchQs(p!)}`),
  });

export const useMyBookings = () =>
  useQuery({ queryKey: ['bookings', 'my'], retry: noRetryOn4xx, queryFn: async () => (await api<{ bookings: BookingView[] }>('/bookings/my')).bookings });

export const useBooking = (reference: string) =>
  useQuery({ queryKey: ['bookings', 'my', reference], retry: noRetryOn4xx, queryFn: async () => (await api<{ booking: BookingView }>(`/bookings/my/${encodeURIComponent(reference)}`)).booking });

export interface Arrival {
  reference: string; guest: { name: string; email: string; phone: string | null }; roomType: string; unit: string;
  checkIn: string; checkOut: string; checkInAt: string; alertDue: boolean; alertSentAt: string | null;
  inquiry: { sentAt: string; response: { reason: string; message: string; respondedAt: string } | null } | null;
}
export const useArrivals = () =>
  useQuery({ queryKey: ['manager', 'arrivals'], retry: noRetryOn4xx, refetchInterval: 60_000, queryFn: async () => (await api<{ arrivals: Arrival[] }>('/manager/arrivals')).arrivals });
