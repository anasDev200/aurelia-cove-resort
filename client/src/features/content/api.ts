import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../../lib/api';

export interface Img { url: string; alt: string }

export interface RoomCard {
  id: string; name: string; slug: string; category: 'room' | 'suite' | 'apartment' | 'villa'; shortDescription: string;
  maxAdults: number; maxChildren: number; maxGuests: number; bedConfiguration: string; roomSize: number;
  images: Img[]; basePricePerNight: number; currency: 'EUR'; isFeatured: boolean;
}
export interface RoomDetail extends RoomCard { description: string; amenities: string[] }
export interface Facility { id: string; name: string; slug: string; kind: string; summary: string; description: string; images: Img[]; staffOnly: boolean }
export interface Faq { id: string; topic: string; question: string; answer: string }
export interface PageContent { slug: string; title: string; body: string; isDraft: boolean; updatedAt: string }
export interface SiteSettings {
  resortName: string; checkInTime: string; checkOutTime: string;
  contact: { address?: string; phone?: string; email?: string }; social: { instagram?: string; facebook?: string; x?: string };
}

// A missing resource (404) is an answer, not a transient failure, so it is never retried.
const retry = (count: number, err: unknown) => !(err instanceof ApiError && err.status < 500 && err.status !== 0) && count < 2;

export const useRooms = (category?: string) =>
  useQuery({ queryKey: ['rooms', category ?? 'all'], retry, queryFn: async () => (await api<{ roomTypes: RoomCard[] }>(`/room-types${category ? `?category=${encodeURIComponent(category)}` : ''}`)).roomTypes });
export const useRoom = (slug: string) =>
  useQuery({ queryKey: ['room', slug], retry, queryFn: async () => (await api<{ roomType: RoomDetail }>(`/room-types/${encodeURIComponent(slug)}`)).roomType });
export const useFacilities = () =>
  useQuery({ queryKey: ['facilities'], retry, queryFn: async () => (await api<{ facilities: Facility[] }>('/facilities')).facilities });
export const useFaqs = () =>
  useQuery({ queryKey: ['faqs'], retry, queryFn: async () => (await api<{ faqs: Faq[] }>('/faqs')).faqs });
export const usePage = (slug: string) =>
  useQuery({ queryKey: ['page', slug], retry, queryFn: async () => (await api<{ page: PageContent }>(`/pages/${encodeURIComponent(slug)}`)).page });
export const useSettings = () =>
  useQuery({ queryKey: ['settings'], retry, queryFn: async () => (await api<{ settings: SiteSettings }>('/settings')).settings });
