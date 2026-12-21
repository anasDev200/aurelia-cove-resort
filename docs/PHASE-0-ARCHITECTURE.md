# Phase 0 — Architecture, risks and open decisions

## Architecture
```
Browser (React/Vite/R3F/GSAP) --HTTPS, cookie session--> Express API (/api/v1) --> MongoDB (replica set)
                                                             |--> Cloudinary (admin images)
```
- **client/**: public site, 3D scroll scene, guest account, admin UI (admin chunk lazy-loaded).
- **server/**: thin controllers -> services (business rules) -> Mongoose models. Zod validates all input.
- **Auth**: server-side session in MongoDB, HttpOnly cookie, CSRF token on mutations, role middleware.
- **Inventory**: `RoomType` (category) -> `AccommodationUnit` (physical) -> `Booking` (unit + [checkIn, checkOut)).
- **Booking safety**: Mongo transaction re-checks overlap before insert. Needs a replica set (Atlas, or local `--replSet`).

## Top risks
| Risk | Mitigation |
|---|---|
| Double booking under concurrency | Transaction + overlap re-check + race test (Phase 5) |
| 3D scene too heavy / mobile unusable | Greybox first, split GLBs, lazy-load, 2D fallback, perf budget |
| No real 3D assets / licensing | Start greybox; decide model source before Phase 8 |
| Policy/money invented by mistake | Everything below stays configurable; ask owner |
| Cookie auth across origins (CORS/CSRF) | Same-site deploy or strict CORS allowlist + CSRF token |
| Local MongoDB has no transactions | Use Atlas free tier or single-node replica set locally |

## Decisions still needed from owner (configurable, do not block scaffolding)
1. Currency, country, address, timezone
2. Check-in / check-out times
3. Tax and service-charge rules
4. Cancellation and refund policy
5. Payment: online provider, pay-at-property, or deposit
6. Room types and physical unit counts
7. Adult/child age rules, extra bed/guest charges
8. Day-use bookings? Can guests modify bookings?
9. Email provider (confirmations, password reset); SMS/WhatsApp?
10. Hosting, domain, image storage, DB provider
11. 3D model source, licence, asset budget
12. MongoDB for development: Atlas or local replica set?
