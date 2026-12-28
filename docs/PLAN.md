# Aurelia Cove Resort — Complete Plan (0 → 100%)

Rule: one phase at a time. A phase is done only when its checks pass and the owner verifies it.
Source of truth for requirements: `CLAUDE.md`.

| % | Phase | Main output | Exit check |
|---|---|---|---|
| 0–5 | **0 Discovery** | Architecture, risks, decision list, this plan | Owner answers key decisions |
| 5–15 | **1 Setup** | client + server, lint, health endpoint, Mongo connect | `npm run dev:*` works, health 200, tests pass |
| 15–25 | **2 Models + seed** | User, RoomType, Unit, Booking, content models, indexes, seed script | Seed runs, queries return data |
| 25–35 | **3 Auth** | Signup/login/logout/me, Mongo sessions, roles, CSRF, rate limits, protected routes | Guest blocked from admin API (tested) |
| 35–42 | **4 Public APIs** | Room types, facilities, FAQ, pages, offers + stay pages | Pages load from MongoDB |
| 42–55 | **5 Booking engine** | Availability, transactional allocation, price snapshot, cancellation, history | Race test passes, no double booking |
| 55–68 | **6 Admin + CMS** | Dashboard, CRUD, booking ops, media upload, audit log | Admin runs the resort end-to-end |
| 68–76 | **7 Public design** | Brand system, all pages, responsive, live data (no 3D) | Site fully usable without 3D |
| 76–88 | **8 Three.js scroll** | Greybox -> lit floors -> interiors, fallbacks, booking handoff | 60fps desktop, mobile fallback works |
| 88–93 | **9 Motion polish** | Micro-interactions, transitions, reduced motion | No animation conflicts |
| 93–100 | **10 QA + release** | Full tests, a11y, perf, security review, docs, deploy checklist | Definition of Done (CLAUDE.md §22) all ticked |

## Phase checklists

### Phase 0 (done)
- [x] Read CLAUDE.md, summarise architecture/risks -> `PHASE-0-ARCHITECTURE.md`
- [x] List open decisions
- [x] Master plan

### Phase 1 (done, pending owner verification)
- [x] Vite React TS client, Express TS server, npm workspaces
- [x] ESLint + Prettier, `.gitignore`, `.env.example` (both apps)
- [x] `GET /api/v1/health`, Mongo connection, Helmet, CORS allowlist, error handler
- [x] Client calls health and shows loading/error/ok
- [ ] Owner: set `server/.env`, run both apps (see below)

### Phase 2 — Models and seed (code done, pending owner verification)
- [x] Mongoose models + indexes (users, roomtypes, accommodationunits, bookings, facilities, faqs, pages, offers, media, auditlogs)
- [x] `npm run seed` (4–6 room types, units, 8 facilities, 8–12 FAQs, draft policy pages)
- [x] `npm run seed:admin` from env vars (owner must run it)
- [x] `docs/DATABASE.md`
- [x] EUR base currency stored in cents; ExchangeRate model for display-only conversion

### Phase 3 — Auth (code done, pending owner verification)
- [x] express-session + connect-mongo, regenerate on login, destroy on logout
- [x] bcrypt, rate limit login/signup, CSRF token endpoint
- [x] `requireAuth`, `requireRole('admin')`
- [x] Client auth context (TanStack Query), login/signup, ProtectedRoute
- [x] Tests: guest vs admin access
- [x] Forgot/reset password by email (SMTP via Brevo; link printed in console when SMTP is unset)

### Phase 4 — Public content (code done, pending owner verification)
- [x] `/room-types`, `/facilities`, `/faqs`, `/pages/:slug`, `/offers`, `/settings`
- [x] `/currencies` (rates) + exchange-rate refresh job; country -> currency map
- [x] Stay list + detail, experiences, FAQ, about/privacy/terms/cancellation pages with loading/empty/error states
- [x] Country/currency selector; prices shown as approx. conversion, charged in EUR
- [ ] Offers page, dining, gallery, contact: Phase 7

### Phase 5 — Booking engine
- [x] Availability service (overlap rule, maintenance excluded, adjacent stays OK)
- [x] Transactional unit allocation, unique reference, price snapshot (service charge + tax)
- [x] Booking create/list/detail/cancel, status history, Stripe test-mode payment, webhook
- [x] No-show alerts to managers, "Send now" guest email, guest reply page
- [x] Tests: overlap, capacity, dates, price, cancellation, payment edge cases, **race condition**
- [x] `docs/BOOKING-FLOW.md`

### Phase 6 — Admin
- [ ] Overview metrics, room type CRUD, unit CRUD, booking ops, calendar
- [ ] FAQ/facility/page/offer/settings editors, Cloudinary upload
- [ ] Audit log for price, inventory, booking, policy changes

### Phase 7 — Public design
- [ ] Tokens, typography, layout, nav, footer; every route live; mobile menu
- [ ] Country/currency selector (default EUR, remembered per guest); prices shown as approx. conversion, charged in EUR

### Phase 8 — 3D
- [ ] Define dimensions, floors, camera path, GLB naming
- [ ] Greybox -> floor lights top-down -> lobby/kitchen/room/dining/pool/gym/spa/kids
- [ ] Loader, mobile + reduced-motion + WebGL fallback, booking handoff

### Phase 9 — Polish
- [ ] Motion UI transitions, GSAP tuning, jank check

### Phase 10 — Release
- [ ] Vitest + Supertest + Playwright (6 journeys), a11y, Lighthouse, security checklist (§16)
- [ ] README, API.md, deployment checklist, known limitations

## Run it (Phase 1)
```
npm install                      # root
cp server/.env.example server/.env   # set MONGODB_URI
cp client/.env.example client/.env
npm run dev:server               # terminal 1 -> http://localhost:5000/api/v1/health
npm run dev:client               # terminal 2 -> http://localhost:5173
npm run lint && npm run typecheck && npm test
```
