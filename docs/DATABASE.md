# Database

MongoDB via Mongoose. Models live in `server/src/models/`.

## Money and currency rule
- Every price and booking total is stored as an **integer in minor units (cents) in EUR** (`BASE_CURRENCY` in `server/src/config/resort.ts`).
- The guest is **charged in EUR**. Their country/currency only changes what is *displayed*.
- Display conversion (Phase 4/7): `GET /api/v1/currencies` returns the latest `ExchangeRate` document; the client multiplies the EUR amount by the rate and labels it "approx." The booking API ignores any browser-supplied price and recomputes in EUR on the server.
- `Booking.displayPrice` optionally stores what the guest saw (currency, rate, amount, rate date) for support questions. It never affects the charge.
- Rates will come from a rates provider (to be chosen) refreshed by a job; `ExchangeRate.source` records where each snapshot came from.

## Collections
| Model | Collection | Notes |
|---|---|---|
| User | users | unique lowercase `email`; `passwordHash` is `select:false`; `role` guest/admin only; optional `country`, `preferredCurrency` |
| RoomType | roomtypes | unique `slug`; price in cents; `maxGuests >= maxAdults`; `isArchived` instead of deleting |
| AccommodationUnit | accommodationunits | unique `unitCode`; `status` active/maintenance/inactive; `internalNotes` `select:false` |
| Booking | bookings | unique `bookingReference`; `checkOut` exclusive and must be after `checkIn`; price snapshot; `adminNote` `select:false`; `statusHistory` |
| Facility | facilities | `staffOnly` marks areas guests cannot enter (kitchen) |
| Faq | faqs | |
| Page | pages | `isDraft` stays true until legal/owner review |
| Offer | offers | |
| Media | media | metadata only; files live in object storage |
| AuditLog | auditlogs | append-only |
| SiteSettings | sitesettings | one document, `key: 'main'`: timezone, check-in/out times, hero, contact |
| ExchangeRate | exchangerates | display-only rates, 1 EUR = rate |
| PasswordResetToken | passwordresettokens | SHA-256 hash of the emailed token, `expiresAt` TTL index, `usedAt` |
| (sessions) | sessions | created by the session store in Phase 3 |

## Booking dates
`checkIn` / `checkOut` are `Date`s at UTC midnight of the calendar date in the resort timezone. A booking occupies `[checkIn, checkOut)`. Blocking statuses: `pending_payment`, `confirmed`, `checked_in`.

## Indexes
users.email (unique) · roomtypes.slug (unique) · roomtypes {isPublished, category, sortOrder} · accommodationunits.unitCode (unique), roomType · bookings.bookingReference (unique), {unit, bookingStatus, checkIn, checkOut}, {roomType, checkIn, checkOut}, {user, createdAt:-1}, {bookingStatus, checkIn}.

**Limitation:** MongoDB cannot enforce "no overlapping date ranges" with an index. Double-booking is prevented in Phase 5 by a transaction that re-checks overlap before insert.

## Seed
Run from the repo root:
```
npm run seed -w server          # settings, 5 room types, 20 units, 9 facilities, 12 FAQs, 4 draft pages (idempotent)
npm run seed:admin -w server    # needs ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD (12+ chars) in server/.env
```
Sample values (prices, timezone `Europe/Rome`, check-in 15:00 / check-out 11:00, unit counts, floors) are **placeholders** for the owner to replace in the admin dashboard. No images, reviews or contact details are invented.

## Tests use their own database
`npm test` needs `MONGODB_TEST_URI` in `server/.env`: the same cluster is fine, but the database name **must end in `-test`** (e.g. `.../aurelia-test`). The test setup refuses to run otherwise and the tests delete data in that database. Sessions live in the `sessions` collection (TTL-expired by the store).

## Phase 5 additions
- `users.role`: `guest | manager | admin`.
- `roomtypes.serviceChargePercent` (0-100, per room type). `sitesettings.taxRatePercent` (0-50), `sitesettings.noShowAlertMinutes` (default 120).
- `accommodationunits.lockVersion`: incremented inside the booking transaction so concurrent bookings of one unit conflict.
- `bookings`: `checkInAt` (exact UTC instant of check-in, the cancellation and no-show cutoff), `holdExpiresAt`, `serviceCharge`, `serviceChargePercentSnapshot`, `taxRatePercentSnapshot`, `payment { provider, intentId, paidAt, refundId, refundedAt, refundStatus }`, `noShowAlertSentAt`, `arrivalInquiry { sentAt, sentBy, tokenHash (hidden), tokenExpiresAt, response }`. Default status is `pending_payment`.
- New indexes: `{ bookingStatus, checkInAt }`, sparse `arrivalInquiry.tokenHash`, `{ user, bookingStatus, holdExpiresAt }`.
