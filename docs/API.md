# API (`/api/v1`)

All responses: `{ "success": true|false, "message": "...", "data": {} }`. Errors add `"code"` and `"errors": [{ "path", "message" }]`.

| Status | Meaning |
|---|---|
| 400 | Validation failed (`VALIDATION_ERROR`, `INVALID_JSON`) |
| 401 | Not signed in (`UNAUTHENTICATED`, `INVALID_CREDENTIALS`) |
| 403 | Forbidden (`FORBIDDEN`, `CSRF_INVALID`, `ACCOUNT_DISABLED`) |
| 409 | Conflict (`EMAIL_TAKEN`) |
| 413 | Body larger than 100 KB |
| 429 | Rate limited (`RATE_LIMITED`) |
| 501 | Not configured (`NOT_CONFIGURED`) |

## Sessions and CSRF
- Sign-in creates a server-side session (MongoDB `sessions`). The browser holds only an opaque cookie `aurelia.sid` (`HttpOnly`, `SameSite=Lax` by default, `Secure` in production). Nothing is stored in localStorage.
- Every `POST/PATCH/PUT/DELETE` must send header `X-CSRF-Token`. Get it from `GET /auth/csrf`; login, signup and change-password return a fresh one in `data.csrfToken`. After logout fetch a new one.
- The session ID is regenerated on login, signup and password change. The user is re-read from the database on every authenticated request, so disabling an account, changing a role or changing a password takes effect immediately.
- Send requests with `credentials: 'include'`. Only `CLIENT_ORIGIN` is allowed by CORS.

## Auth
| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/auth/csrf` | | Returns `{ csrfToken }` |
| POST | `/auth/signup` | `name`, `email`, `password`, optional `country`, `preferredCurrency` | 201. Always creates a `guest`. Unknown fields (e.g. `role`) are rejected |
| POST | `/auth/login` | `email`, `password` | Same 401 for unknown email and wrong password |
| POST | `/auth/logout` | | Always 200 |
| GET | `/auth/me` | | 401 when signed out |
| PATCH | `/auth/me` | any of `name`, `phone`, `country`, `preferredCurrency` (`""` clears) | Email and role cannot be changed here |
| POST | `/auth/change-password` | `currentPassword`, `newPassword` | Signs out all other sessions |
| POST | `/auth/forgot-password` | `email` | Always the same 200 reply, whether or not the account exists. Max 3 per 15 min per IP+email. 501 only in production without SMTP |
| POST | `/auth/reset-password` | `token` (64 hex chars from the email), `newPassword` | Token is single-use and expires (default 60 min). Does not sign the user in. Ends all existing sessions. Bad/expired/used token: 400 `INVALID_TOKEN` |

## Validation rules
- **name**: 2–100 chars after trimming/collapsing whitespace, must contain a letter, no `<` `>`.
- **email**: trimmed, lower-cased, valid, max 254.
- **password**: 10+ characters, max 72 bytes (bcrypt limit), at least one letter and one number, not a common password, not equal to the email.
- **phone**: 7–20 chars of digits/space/`+ - ( ) .`, at least 7 digits.
- **country**: ISO alpha-2. **preferredCurrency**: ISO 4217 code.

## Rate limits (per 15 minutes)
- 20 signup/login/change-password attempts per IP.
- 5 failed logins per IP + email.

## Admin
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/session` | 401 anonymous, 403 guest, 200 admin. Real admin APIs arrive in Phase 6 |

## Health
`GET /health` → 200 when MongoDB is connected, 503 otherwise. Does not touch sessions.

## Password reset
1. `POST /auth/forgot-password` creates a random 32-byte token, stores only its SHA-256 hash (`passwordresettokens`, auto-deleted when expired) and emails `CLIENT_ORIGIN/reset-password?token=...`. A new request invalidates older links.
2. The email is sent in the background so response time does not reveal whether the address is registered.
3. `POST /auth/reset-password` claims the token atomically (two simultaneous uses: one wins), sets the new password and sets `passwordChangedAt`, which logs out every session.
4. Email uses SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). Outside production, without SMTP the link is printed in the server console. Tests never send real email.

## Public content (no sign-in, no cookies, no CSRF)
Successful responses carry `Cache-Control: public, max-age=30`. Errors are never cached.

| Method | Path | Notes |
|---|---|---|
| GET | `/room-types` | Published, non-archived only, ordered by `sortOrder`. Optional `?category=room|suite|apartment|villa` (anything else: 400). Card fields only (no `description`/`amenities`). Prices are integer cents in EUR |
| GET | `/room-types/:slug` | Full detail. Unknown, unpublished, archived or malformed slug: 404 |
| GET | `/facilities` | Published only. `staffOnly: true` marks areas guests cannot enter (e.g. the kitchen) |
| GET | `/faqs` | Published only, in order |
| GET | `/pages/:slug` | `title`, plain-text `body`, `isDraft`, `updatedAt`. Unpublished/unknown: 404. The body is plain text; clients must not render it as HTML |
| GET | `/offers` | Only offers that are published and currently between `validFrom` and `validTo` |
| GET | `/settings` | Public subset: resort name, check-in/out times, timezone, hero, contact, social. 404 until seeded |
| GET | `/currencies` | `{ base: "EUR", rates, countries: [{ code, currency }], fetchedAt, stale, attribution }`. Never fails: with no stored rates it returns `rates: { EUR: 1 }` and `stale: true` |

### Currency
- Prices are stored and **charged in EUR**. `/currencies` lets the client show an approximate conversion for the visitor's country.
- Rates come from `open.er-api.com` (free, no key, about 160 currencies, attribution required: "Rates By Exchange Rate API"). Set `EXCHANGE_RATE_URL` to change provider.
- A background job refreshes rates when the stored snapshot is older than 12 hours (checked every 6 hours). Responses are validated; a failed or suspicious response is ignored and the previous snapshot keeps serving. `stale` becomes `true` after 72 hours.
- Manual refresh: `npm run rates:refresh -w server`.
- A country is offered only if its currency is in the latest rates (`server/src/config/countries.ts`).

## Booking (Phase 5)
All money is integer EUR cents. Errors use the standard envelope.

| Method | Path | Notes |
|---|---|---|
| GET | `/availability?checkIn&checkOut&adults&children` | Public, never cached. `results[]` with `fits`, `availableUnits`, `available`, `quote` |
| POST | `/bookings` | Signed in. Body: `roomTypeSlug, checkIn, checkOut, adults, children, phone, guestNote?, expectedTotal?`. Unknown fields rejected. 201 with `{ booking, clientSecret, quote }` (200 if the same pending booking is reused). Errors: 400 `VALIDATION_ERROR` / `CAPACITY_EXCEEDED`, 404, 409 `ROOM_UNAVAILABLE` / `PRICE_CHANGED` / `TOO_MANY_PENDING`, 503 `PAYMENTS_NOT_CONFIGURED` |
| GET | `/bookings/my` | Own bookings, expired holds hidden |
| GET | `/bookings/my/:reference` | Own booking only (others: 404). The unit is revealed only when confirmed |
| POST | `/bookings/:reference/verify-payment` | Returns `result`: `confirmed`, `already_confirmed`, `not_paid`, `refunded`. 409 `PAYMENT_MISMATCH` |
| POST | `/bookings/:reference/cancel` | Until check-in time, full refund if paid. 409 `CANCELLATION_NOT_ALLOWED` afterwards |
| POST | `/webhooks/stripe` | Stripe only. Raw body, signature checked (400 if invalid). No session or CSRF |
| GET | `/manager/arrivals` | manager or admin. Overdue guests with contact details |
| POST | `/manager/bookings/:reference/arrived` / `send-inquiry` / `no-show` | manager or admin. `send-inquiry` 409 `TOO_EARLY`, 429 `ALREADY_SENT_RECENTLY` |
| GET | `/arrival-response/:token` | Public (token is the credential). 400 `INVALID_TOKEN` |
| POST | `/arrival-response` | Body `{ token, reason: coming_late|changed_plans|problem|other, message? }`. 409 if already answered |
| PATCH | `/admin/settings` | admin. `{ taxRatePercent (0-50), noShowAlertMinutes (0-1440) }`, audited |
