# Booking flow (Phase 5)

All prices are EUR, stored as integer cents. Stripe is used in **test mode** until the owner goes live.

## Guest journey
1. **Search** (`GET /availability`): dates, adults, children. Returns, per room type, `fits`, `availableUnits`, `available` and a full price quote.
2. **Book** (`POST /bookings`, signed in): the server re-validates everything, picks one free physical unit inside a MongoDB transaction, stores the booking as `pending_payment` and returns a Stripe `clientSecret`. The room is **held for `BOOKING_HOLD_MINUTES` (default 30)**.
3. **Pay**: the browser shows Stripe's Payment Element. Card data never touches our server.
4. **Confirm**: two paths, both calling the same `confirmPayment`:
   - the browser calls `POST /bookings/:ref/verify-payment` after returning from Stripe;
   - Stripe calls `POST /webhooks/stripe` (signature verified).
   `confirmPayment` re-reads the payment from Stripe and checks amount, currency and booking reference. It is safe to call many times.
5. **Cancel** (`POST /bookings/:ref/cancel`): allowed until the check-in time, including on arrival day. A paid booking is refunded in full.

## Rules
- Minimum stay: 1 night. Check-out is required and exclusive. Maximum stay and advance window come from settings (30 nights default, 2 years ahead).
- Dates are calendar dates in the resort timezone. "Past" and "check-in time" are evaluated in that timezone (daylight saving safe).
- Overlap: `existing.checkIn < requested.checkOut && existing.checkOut > requested.checkIn`. Blocking bookings: `confirmed`, `checked_in`, and `pending_payment` whose hold has not expired. Adjacent stays are allowed.
- Maintenance and inactive units are never offered.
- **Price** (server only): `subtotal = nights x nightly`; `serviceCharge = subtotal x room.serviceChargePercent`; `taxes = (subtotal + serviceCharge) x resort taxRatePercent`; `total = subtotal + serviceCharge + taxes`. Rounded half up to whole cents. Service charge is set per room type, tax once for the resort country. The browser may send `expectedTotal`; if it differs the API answers `409 PRICE_CHANGED`.
- Each booking stores a snapshot of nightly price, service %, tax %, and totals.

## Double-booking protection
Booking creation runs in a transaction. Inside it the chosen unit's `lockVersion` is incremented, so two concurrent requests for the same unit write-conflict; one retries, sees the other's booking and gets `409 ROOM_UNAVAILABLE`. A unique `bookingReference` collision is retried. Tests: one unit and six simultaneous guests produce exactly one booking; three units and four guests produce three.
**Local development needs a replica set** (MongoDB Atlas free tier is one).

## Payment edge cases
| Situation | Behaviour |
|---|---|
| Stripe keys missing | `503 PAYMENTS_NOT_CONFIGURED`, no room is taken. Nothing pretends to be paid |
| Guest submits twice | Same pending booking is returned |
| More than 3 unpaid holds | `409 TOO_MANY_PENDING` |
| Hold expires unpaid | Job marks it `expired`, cancels the Stripe intent, room is free again |
| Payment arrives after hold expired, room still free | Booking is confirmed |
| Payment arrives after hold expired, room taken | Automatic full refund, booking `cancelled` |
| Amount, currency or reference mismatch | `409 PAYMENT_MISMATCH`, booking stays unconfirmed |
| Refund call fails | Booking is cancelled, `payment.refundStatus = failed`, shown to the guest and flagged in the history for manual follow-up |
| Cancel clicked twice | Claimed atomically; one succeeds, the other gets 409; one refund only |

## No-show handling
- A job runs every minute. For each `confirmed` booking whose check-in time + `noShowAlertMinutes` (default 120, admin-changeable via `PATCH /admin/settings`) has passed, **managers are emailed once** (fallback: admins) with the guest's name, email and phone.
- `/manager/arrivals` lists overdue guests. Actions: **Guest arrived**, **Send now** (emails the guest a private link; at most once per 30 minutes), **Mark no-show** (no refund).
- The guest link (`/arrival-response?token=...`) asks why they have not arrived (coming late, changed plans, had a problem, other) and shows the resort phone number to call. The reply is emailed to managers. Tokens are random, stored hashed, expire after 7 days and can be answered once.

## Roles
`guest`, `manager`, `admin`. Create a manager with `npm run seed:manager -w server` (reads `MANAGER_SEED_EMAIL` and `MANAGER_SEED_PASSWORD`).

## Placeholders the owner must set
Seed values are placeholders: tax rate (10%), per-room service charge (5 to 10%), check-in 15:00, check-out 11:00, timezone Europe/Rome, and the cancellation policy page text (marked draft). Change them before launch.
