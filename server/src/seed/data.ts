// Development sample data. Names, prices and counts are fictional placeholders for the owner to replace.
// Prices are integer cents in EUR.

export const settings = {
  key: 'main',
  resortName: 'Aurelia Cove Resort',
  baseCurrency: 'EUR',
  taxRatePercent: 10, // placeholder: the owner sets the real rate for the resort's country
  noShowAlertMinutes: 120,
  timezone: 'Europe/Rome', // placeholder until the owner confirms the location
  checkInTime: '15:00', // placeholder
  checkOutTime: '11:00', // placeholder
  maxStayNights: 30,
  hero: {
    title: 'Where architecture meets tranquility.',
    subtitle: 'A luxury resort and private residences set among gardens and still water.',
    ctaLabel: 'Book your stay',
  },
  contact: { address: '', phone: '', email: '' }, // owner to provide; never invented
  social: { instagram: '', facebook: '', x: '' },
};

const amenitiesBase = ['Air conditioning', 'Free Wi-Fi', 'Safe', 'Daily housekeeping'];

export const roomTypes = [
  {
    name: 'Standard Room', slug: 'standard-room', serviceChargePercent: 5, category: 'room',
    shortDescription: 'A calm, well-lit room for one or two guests.',
    description: 'A compact room with a queen bed, a writing desk and a window over the gardens. Suited to short stays and solo travellers.',
    maxAdults: 2, maxChildren: 1, maxGuests: 3, bedConfiguration: '1 queen bed', roomSize: 24,
    amenities: [...amenitiesBase, 'Rain shower'], basePricePerNight: 14000, isPublished: true, sortOrder: 1,
    floors: [1, 1, 2, 2, 2, 3], prefix: 'S',
  },
  {
    name: 'Deluxe Room', slug: 'deluxe-room', serviceChargePercent: 6, category: 'room',
    shortDescription: 'More space, a seating area and views toward the pool.',
    description: 'A larger room with a king bed, a lounge corner and a bathroom with a soaking tub. Rooms face the pool terrace or the gardens.',
    maxAdults: 2, maxChildren: 2, maxGuests: 4, bedConfiguration: '1 king bed + sofa bed', roomSize: 34,
    amenities: [...amenitiesBase, 'Soaking tub', 'Minibar', 'Balcony'], basePricePerNight: 19500, isPublished: true, isFeatured: true, sortOrder: 2,
    floors: [2, 2, 3, 3, 3, 4], prefix: 'D',
  },
  {
    name: 'Premium Suite', slug: 'premium-suite', serviceChargePercent: 8, category: 'suite',
    shortDescription: 'A separate living room and a private terrace.',
    description: 'A one-bedroom suite with a living room, dressing area and a terrace. Designed for longer stays and for guests who want room to spread out.',
    maxAdults: 2, maxChildren: 2, maxGuests: 4, bedConfiguration: '1 king bed + sofa bed', roomSize: 52,
    amenities: [...amenitiesBase, 'Soaking tub', 'Minibar', 'Private terrace', 'Coffee machine'], basePricePerNight: 31000, isPublished: true, isFeatured: true, sortOrder: 3,
    floors: [3, 4, 4], prefix: 'P',
  },
  {
    name: 'Family Suite', slug: 'family-suite', serviceChargePercent: 8, category: 'suite',
    shortDescription: 'Two bedrooms connected by a shared living space.',
    description: 'A two-bedroom suite with a shared living area, built for families. One bedroom has a king bed; the other has twin beds.',
    maxAdults: 4, maxChildren: 3, maxGuests: 6, bedConfiguration: '1 king bed + 2 twin beds', roomSize: 68,
    amenities: [...amenitiesBase, 'Two bathrooms', 'Minibar', 'Kitchenette'], basePricePerNight: 38000, isPublished: true, sortOrder: 4,
    floors: [2, 3, 4], prefix: 'F',
  },
  {
    name: 'Private Apartment', slug: 'private-apartment', serviceChargePercent: 10, category: 'apartment',
    shortDescription: 'A residence with its own kitchen and garden terrace.',
    description: 'A private one-bedroom apartment with a full kitchen, a dining table and a garden terrace. Intended for stays of a week or longer.',
    maxAdults: 3, maxChildren: 2, maxGuests: 5, bedConfiguration: '1 king bed + sofa bed', roomSize: 85,
    amenities: [...amenitiesBase, 'Full kitchen', 'Washer-dryer', 'Garden terrace'], basePricePerNight: 45000, isPublished: true, sortOrder: 5,
    floors: [1, 1], prefix: 'A',
  },
] as const;

export const facilities = [
  { name: 'Grand Lobby', slug: 'grand-lobby', kind: 'lobby', summary: 'Reception, lounge and the main entrance hall.', description: 'The lobby holds reception, a concierge desk and a lounge. Staff can help with check-in, luggage and local arrangements.', sortOrder: 1 },
  { name: 'Restaurant', slug: 'restaurant', kind: 'dining', summary: 'Seated dining with views toward the pool.', description: 'The restaurant serves breakfast, lunch and dinner. Opening hours and menus are confirmed by the resort.', sortOrder: 2 },
  { name: 'Buffet Hall', slug: 'buffet-hall', kind: 'dining', summary: 'Self-service buffet for breakfast and selected meals.', description: 'A buffet hall for breakfast and selected meals. Service times are confirmed by the resort.', sortOrder: 3 },
  { name: 'Kitchen', slug: 'kitchen', kind: 'dining', summary: 'The professional kitchen behind the restaurant.', description: 'Shown in the resort film for context. This is a staff-only area and is not open to guests.', staffOnly: true, sortOrder: 4 },
  { name: 'Outdoor Pool', slug: 'outdoor-pool', kind: 'pool', summary: 'A turquoise pool surrounded by terraces and gardens.', description: 'The main outdoor pool with sun terraces. Opening hours and safety rules are confirmed by the resort.', sortOrder: 5 },
  { name: 'Gym', slug: 'gym', kind: 'wellness', summary: 'Cardio and strength equipment for guests.', description: 'A fitness room with cardio and strength equipment. Opening hours are confirmed by the resort.', sortOrder: 6 },
  { name: 'Spa', slug: 'spa', kind: 'wellness', summary: 'A quiet space for treatments and relaxation.', description: 'A spa area for relaxation and treatments. Treatments and prices are confirmed by the resort.', sortOrder: 7 },
  { name: 'Gardens', slug: 'gardens', kind: 'garden', summary: 'Landscaped grounds and walking paths.', description: 'Landscaped gardens and paths around the main building.', sortOrder: 8 },
  { name: "Kids' Play Area", slug: 'kids-play-area', kind: 'family', summary: 'A safe indoor play space for younger guests.', description: "A play area for children. Age limits and supervision rules are confirmed by the resort.", sortOrder: 9 },
] as const;

export const faqs = [
  { topic: 'Stay', question: 'What are the check-in and check-out times?', answer: 'The times are shown on your booking confirmation. If you need an earlier arrival or later departure, contact the resort before you travel and we will tell you what is possible.' },
  { topic: 'Booking', question: 'How do I know my booking is confirmed?', answer: 'After you book, you receive a booking reference and the reservation appears under My Bookings in your account.' },
  { topic: 'Booking', question: 'Can I change my dates?', answer: 'Contact the resort with your booking reference. Changes depend on availability for the new dates.' },
  { topic: 'Booking', question: 'What is your cancellation policy?', answer: 'The cancellation terms are shown before you confirm a booking and on the Cancellation Policy page.' },
  { topic: 'Payment', question: 'How do I pay?', answer: 'Available payment options are shown during booking. Prices are charged in euro (EUR); other currencies are shown as an estimate only.' },
  { topic: 'Payment', question: 'Why does the price show in my currency?', answer: 'We show an estimate in your local currency based on a recent exchange rate. Your booking is charged in euro, so the final amount in your own currency can differ slightly.' },
  { topic: 'Guests', question: 'Can children stay with us?', answer: 'Yes. Each accommodation lists how many adults and children it sleeps. The search form checks this for you.' },
  { topic: 'Facilities', question: 'Which facilities can guests use?', answer: 'Guests can use the lobby, restaurant, buffet hall, outdoor pool, gym, spa, gardens and the kids\' play area. Opening hours are listed on each facility page.' },
  { topic: 'Accessibility', question: 'Is the resort accessible for guests with reduced mobility?', answer: 'Please contact the resort before booking so we can confirm which accommodations and areas suit your needs.' },
  { topic: 'Policies', question: 'Are pets allowed?', answer: 'Our pet policy is being finalised. Please contact the resort before booking.' },
  { topic: 'Travel', question: 'Is parking or transport available?', answer: 'Contact the resort for current parking and transport arrangements.' },
  { topic: 'Contact', question: 'How do I make a special request?', answer: 'Add it in the notes field when you book, or contact the resort with your booking reference.' },
].map((f, i) => ({ ...f, sortOrder: i + 1 }));

const draftNote = 'DRAFT: for legal review before production.\n\n';
export const pages = [
  { slug: 'about', title: 'About Aurelia Cove', isDraft: true, body: 'Aurelia Cove is a resort of classical architecture, quiet gardens and still water, with private residences alongside the hotel rooms. The owner will replace this text with the resort\'s own story.' },
  { slug: 'privacy-policy', title: 'Privacy Policy', isDraft: true, body: draftNote + 'We collect your name, email, phone number and booking details to manage your reservation and contact you about it. We use a necessary session cookie to keep you signed in; we do not use advertising or analytics cookies. Booking records are kept as needed to run the resort and meet legal obligations. Contact the resort to ask about your data.' },
  { slug: 'terms', title: 'Terms and Conditions', isDraft: true, body: draftNote + 'These terms cover reservations, guest responsibilities, prices and taxes, availability, property rules, changes, cancellations, liability and how to raise a dispute. Final wording will be added after legal review.' },
  { slug: 'cancellation-policy', title: 'Cancellation Policy', isDraft: true, body: draftNote + 'Cancelling: you can cancel a confirmed booking yourself at any time up to the check-in time on the first day of your stay, including on the same day. You get a full refund of everything you paid, to the card you used. After the check-in time has passed the booking can no longer be cancelled online and is not refunded. If you do not arrive: the resort contacts you on the email and phone number in your booking to find out whether you are still coming. A booking marked as a no-show is not refunded. Payment: you pay the full amount online when you book. Prices are in euros. Before you pay, the booking page shows the nightly rate, the room service charge, the tax and the total, and the total is exactly what is charged. Currency conversions shown for other currencies are estimates only. Minimum stay is one night. The booking is confirmed only once the payment has gone through; an unpaid booking holds the room for a short time and is then released.' },
];
