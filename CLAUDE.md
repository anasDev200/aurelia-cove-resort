# AURELIA COVE RESORT --- Project Master Specification

> **Repository:** `aurelia-cove-resort`\
> **Product:** Premium resort, hotel-room and private-apartment
> discovery and booking platform\
> **Brand line:** *Where architecture meets tranquility.*\
> **Document purpose:** This is the source of truth for Claude Code.
> Read it before writing code. Build the product in small, verified
> phases. Do not skip requirements or replace real functionality with
> mock UI.

------------------------------------------------------------------------

## 1. Product vision

Build a premium, cinematic, realistic 3D resort website with a complete,
production-minded booking platform and a secure admin dashboard.

The public website should feel like an interactive film: the visitor
explores the resort by scrolling. The resort is represented by a central
classical luxury building, landscaped grounds, pools, gardens and
surrounding facilities. As the visitor scrolls, the camera travels
through the environment and then into the building, revealing the lobby,
kitchen, guest rooms, dining/buffet area, pool views, gym, spa and kids'
play area. At the end of the experience, the visitor reaches a booking
flow.

This is not only a visual demo. Every important action must work:
accounts, sessions, availability, date validation, room/apartment
inventory, booking, checkout date, cancellation policy, admin
management, content editing, FAQs, privacy, terms and responsive
fallbacks.

### Core product principles

1.  **Real functionality first:** never show a button that does nothing.
2.  **One source of truth:** room inventory and booking availability
    must come from MongoDB through the API.
3.  **No double booking:** availability checks and booking creation must
    be safe against concurrent requests.
4.  **Secure by default:** validate all input on the server, protect
    admin routes and use secure cookies.
5.  **Honest UX:** show clear loading, empty, error, success and
    unavailable states.
6.  **Performance:** the 3D experience must not make the website
    unusable on mobile or slower devices.
7.  **No AI-generated filler copy:** write natural, specific,
    brand-appropriate content. Do not use generic AI-sounding paragraphs
    or fake testimonials/reviews.
8.  **Maintainability:** use reusable components, clear naming,
    consistent validation and documented API contracts.

------------------------------------------------------------------------

## 2. Brand and visual direction

-   **Brand:** Aurelia Cove Resort
-   **Descriptor:** Luxury Resort & Private Residences
-   **Tagline:** Where architecture meets tranquility.
-   **Repository:** `aurelia-cove-resort`
-   **Visual identity:** classical European / Mediterranean-inspired
    architecture, ivory stone, warm interior lighting, champagne-gold
    details, deep forest green, landscaped gardens and turquoise water.
-   **Palette (initial design tokens):**
    -   Ivory: `#F5F0E7`
    -   Warm white: `#FCFAF6`
    -   Champagne gold: `#B99A62`
    -   Deep forest: `#173B32`
    -   Charcoal: `#242522`
    -   Muted stone: `#A69D8F`
    -   Pool teal: `#4D9C9A`
-   **Typography direction:** elegant serif for large editorial
    headings; clean sans-serif for body, forms and dashboard.
-   Use real, licensed assets or original 3D models. Do not use random
    copyrighted hotel photos as if they depict this fictional property.
    Do not invent awards, certifications, customer ratings or
    testimonials.

------------------------------------------------------------------------

## 3. Technology stack

Keep the project aligned with a MERN developer workflow.

### Frontend

-   React + Vite
-   JavaScript or TypeScript: **prefer TypeScript** for safer booking
    and API models
-   React Router
-   Three.js with React Three Fiber and Drei for the 3D scene
-   GSAP + ScrollTrigger for scroll-driven camera, lighting and scene
    choreography
-   Motion for UI transitions and micro-interactions
-   Tailwind CSS (or CSS Modules if the team chooses; do not mix styling
    systems without a reason)
-   TanStack Query for server state and API caching
-   React Hook Form + Zod for forms and client-side schemas
-   Axios or a typed `fetch` wrapper for API requests
-   Accessible dialog/menu primitives where appropriate

### Backend

-   Node.js
-   Express
-   MongoDB + Mongoose
-   Zod or express-validator for request validation (choose one primary
    validation approach)
-   bcrypt for password hashing
-   `express-session` with a MongoDB-backed session store, or a
    carefully implemented signed access/refresh-token cookie strategy.
    **Preferred for this project:** server-side sessions stored in
    MongoDB, with an HttpOnly session cookie.
-   Helmet, CORS allowlist, rate limiting, secure headers
-   Central error handler and structured logging
-   Cloudinary (or another configured object-storage provider) for
    admin-uploaded images; never store large image binaries in MongoDB.

### Development and quality

-   Git + GitHub
-   ESLint + Prettier
-   `.env` files excluded from Git
-   Vitest / React Testing Library for frontend tests
-   Jest or Vitest + Supertest for API tests
-   Playwright for essential end-to-end booking and admin flows
-   Deployment target can be decided later; keep frontend and API
    deployable independently.

### Architecture rule

Do not introduce Next.js, Firebase, Supabase or a second backend
framework unless the owner explicitly changes this specification. The
intended stack is React/Vite + Express + MongoDB.

------------------------------------------------------------------------

## 4. Repository structure

Create a monorepo with separate frontend and backend applications:

``` text
aurelia-cove-resort/
├── client/
│   ├── public/
│   │   ├── models/
│   │   ├── textures/
│   │   ├── images/
│   │   └── fonts/
│   ├── src/
│   │   ├── app/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/
│   │   │   ├── layout/
│   │   │   ├── booking/
│   │   │   └── three/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── availability/
│   │   │   ├── bookings/
│   │   │   ├── rooms/
│   │   │   ├── resort-content/
│   │   │   └── admin/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── styles/
│   │   ├── types/
│   │   └── main.tsx
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── jobs/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── API.md
│   ├── DATABASE.md
│   ├── BOOKING-FLOW.md
│   └── CONTENT-MANAGEMENT.md
├── .gitignore
├── package.json
└── CLAUDE.md
```

Adjust names if needed, but preserve separation of frontend, backend,
documentation and environment configuration.

------------------------------------------------------------------------

## 5. Public website pages and navigation

### Public routes

-   `/` --- cinematic home / scroll experience
-   `/stay` --- all rooms, suites and apartments
-   `/stay/:slug` --- accommodation detail and availability
-   `/experiences` --- resort facilities and activities
-   `/dining` --- restaurant and buffet information
-   `/offers` --- active offers (only if configured in admin)
-   `/gallery` --- resort image gallery
-   `/about` --- resort story and information
-   `/contact` --- contact details and enquiry form
-   `/faq` --- frequently asked questions
-   `/privacy-policy` --- privacy policy
-   `/terms` --- booking and website terms
-   `/cancellation-policy` --- cancellation and refund rules
-   `/login`
-   `/signup`
-   `/forgot-password` and `/reset-password` if email delivery is
    configured
-   `/my-account` --- profile and guest dashboard
-   `/my-bookings` --- guest booking history and details
-   `/booking/:bookingReference` --- protected booking detail /
    confirmation

### Main navigation

Use a refined, minimal navigation: brand mark, Stay, Experiences,
Dining, About, Contact, account icon and a clear "Book your stay"
action. On scroll, navigation may become compact or change contrast
based on the scene.

### Footer

Include address (configured content, not invented), phone, email, social
links, opening/contact details, navigation, FAQ, privacy, terms,
cancellation policy and copyright year. Social links should be editable
in admin.

------------------------------------------------------------------------

## 6. Cinematic 3D scroll experience

### Intended scene sequence

The home page should tell one continuous visual story, not feel like
unrelated sections stitched together.

1.  **Opening / hero:** wide establishing view of the complete resort
    and grounds. Brand title and a concise line of copy overlay the
    scene.
2.  **Grounds:** camera glides past the entrance, landscaped gardens,
    pathways and outdoor pool.
3.  **Exterior building reveal:** camera frames the classical
    multi-storey building.
4.  **Floor lighting sequence:** as scroll progresses, warm lights
    switch on floor by floor, beginning at the top and moving down. The
    sequence must be synchronized to scroll progress.
5.  **Pause / focal moment:** camera settles on the building before
    entering.
6.  **Lobby:** camera transitions through a believable entrance into a
    detailed grand lobby with reception, marble/stone surfaces and
    chandelier.
7.  **Kitchen:** camera reveals a professional kitchen. Do not imply
    guest access if it is staff-only; label the area appropriately.
8.  **Accommodation:** camera explores a representative suite/room,
    including bed, seating, bathroom glimpse and window.
9.  **Dining / buffet:** camera moves into the restaurant/buffet area.
10. **Pool view:** show the outdoor pool through the restaurant or room
    window where the layout supports it.
11. **Gym and spa:** reveal fitness and relaxation facilities.
12. **Kids' play area:** show a safe, welcoming family facility.
13. **Booking transition:** scene eases into a clean booking interface.
    Background can soften/blur, but form text and controls must remain
    crisp and readable.
14. **Fallback content:** all key facilities and booking actions must
    remain accessible if WebGL is unavailable or reduced motion is
    enabled.

### Technical implementation rules

-   Build the 3D experience as a dedicated React component,
    e.g. `ResortScrollExperience`.
-   Use one coordinated GSAP timeline with ScrollTrigger and labelled
    sections.
-   Drive camera position, camera look-at/target, selected object
    visibility and light intensity from a normalized scroll progress.
-   Floor lights should be separate controllable lights or emissive
    materials with clearly named references.
-   Use `gsap.context()` and clean up ScrollTriggers/timelines on
    unmount.
-   Avoid creating a new timeline on every render.
-   Do not bind React state to every animation frame. Let Three.js/GSAP
    update the scene directly where possible.
-   Use a stable scene graph and reusable materials.
-   Use optimized GLB/GLTF models, compressed textures and sensible
    polygon counts.
-   Lazy-load heavy 3D assets; show a branded loading state with
    progress where available.
-   Provide an image/video/2D fallback for low-power devices, small
    screens, WebGL failure and reduced-motion preferences.
-   Do not force a long scroll animation on mobile if it makes booking
    difficult. Mobile can use shorter scene beats or a curated sequence
    of optimized images/video plus normal sections.
-   Respect `prefers-reduced-motion`. In reduced-motion mode, show
    static/short transitions and make all information directly
    accessible.
-   Keep keyboard navigation and screen-reader text independent from the
    canvas.
-   Test camera paths for clipping through walls, furniture, ceilings
    and floors. Avoid disorienting or physically impossible movements.
-   Do not use a single giant model if it prevents optimization. Split
    environment and interior assets logically.
-   Use Motion for UI-level transitions only; GSAP owns the scroll
    choreography to avoid competing animation systems.

### 3D asset plan

The resort can be a custom model or a set of coordinated models. Before
coding the final scene, define: - building dimensions and number of
floors; - camera path and scene landmarks; - light positions per
floor; - interior room layout; - pool and garden locations; - GLB asset
naming convention; - fallback images for every scene.

Claude must not claim a photorealistic result if the available
model/assets do not support it. Start with a functional greybox scene,
then improve materials, lighting and detail iteratively.

------------------------------------------------------------------------

## 7. Accommodation and inventory model

The system must support multiple accommodation types, not only one room.

Examples: - Standard Room - Deluxe Room - Premium Suite - Family Suite -
Private Apartment - Penthouse / Villa (optional)

### Important inventory decision

A room type is a category (e.g. Deluxe Room). A physical unit is an
actual bookable room/apartment (e.g. Deluxe-101, Deluxe-102). Store
both.

Use: - `RoomType` for shared title, description, amenities, capacity,
images and base price. - `AccommodationUnit` for an individual physical
room/apartment, its unit number/name, room type and operational
status. - `Booking` for the guest's reservation of a specific unit for a
date range.

This prevents the admin from accidentally selling more rooms than
physically exist.

### RoomType fields

-   `name`
-   `slug` (unique)
-   `category` (`room`, `suite`, `apartment`, `villa`)
-   `shortDescription`
-   `description`
-   `maxAdults`
-   `maxChildren`
-   `maxGuests`
-   `bedConfiguration`
-   `roomSize`
-   `amenities` (array)
-   `images` (array of URLs and alt text)
-   `basePricePerNight`
-   `currency` (configure one primary currency initially; do not mix
    currencies)
-   `isPublished`
-   `isFeatured`
-   `sortOrder`
-   `createdAt`, `updatedAt`

### AccommodationUnit fields

-   `roomType` (ObjectId reference)
-   `unitCode` (unique, e.g. D-101)
-   `floor`
-   `status` (`active`, `maintenance`, `inactive`)
-   `internalNotes` (admin only)
-   timestamps

### Pricing

For the first version, support a base nightly price and optional
date-specific price overrides. Do not build a complex yield-management
system until basic booking is correct.

An optional `RatePlan` can contain: - roomType; - name; - nightly price
or date range rules; - minimum nights; - included services; -
refundable/non-refundable setting; - active date range; - active status.

All displayed prices must be returned by the API and calculated on the
server at booking time. Never trust a price submitted by the browser.

------------------------------------------------------------------------

## 8. Booking rules and business logic

### Guest booking inputs

-   accommodation / room type;
-   check-in date;
-   check-out date;
-   adults;
-   children;
-   optional guest note;
-   optional special requests.

Check-out date is **required** for a confirmed overnight booking. The
admin may configure a day-use product later, but do not make checkout
optional for standard overnight stays. The checkout date is exclusive: a
guest checking out on 10 June does not occupy the room on the night of
10 June.

### Availability rules

For requested range `[checkIn, checkOut)`, a unit is unavailable if it
has an overlapping active booking or is blocked for maintenance.

Overlap condition:
`existing.checkIn < requested.checkOut AND existing.checkOut > requested.checkIn`

A room type is available if at least one active physical unit of that
type is available for the entire requested date range.

Do not mark an entire room type unavailable merely because one unit is
booked if other units of that type remain available.

### Booking lifecycle

Suggested statuses: - `pending_payment` (only if online payment is
implemented); - `confirmed`; - `checked_in`; - `checked_out`; -
`cancelled`; - `no_show`; - `expired`.

For the first release, support either: 1. confirmed reservations with
payment collected at property / manual payment status, or 2. an
integrated payment provider in test mode.

Do not pretend payment succeeded if no payment gateway is integrated.
Keep payment status separate from booking status.

### Booking creation flow

1.  Guest must be logged in.
2.  Guest chooses dates, guests and room type.
3.  Frontend calls availability endpoint.
4.  API returns available room types and the number of available units
    (do not expose private unit data).
5.  Guest chooses an option and submits booking.
6.  Server validates dates, guest capacity, active room type, current
    price and availability again.
7.  Server safely assigns one physical unit.
8.  Server creates booking with a unique booking reference and price
    snapshot.
9.  Server returns confirmation and booking reference.
10. Guest sees booking in My Bookings.
11. Admin sees the booking in dashboard and calendar/list.
12. If no matching unit remains, return a clear conflict response and
    ask the guest to choose another date or room type.

### Concurrency / double-booking protection

A simple "check then save" without concurrency protection is not enough.
Implement a transaction-based allocation flow using MongoDB transactions
on a replica-set-capable deployment, or an equivalent atomic
reservation/lock strategy. Explain local development requirements in
README. Re-check overlap inside the protected transaction before
creating the booking. Add tests that simulate two requests competing for
the same unit/date range. If the chosen deployment cannot support
transactions, document and implement a safe alternative rather than
silently weakening the rule.

### Cancellation

-   Store cancellation policy snapshot on the booking or reference a
    versioned policy.
-   Enforce configurable cancellation cutoff and refund rules if payment
    exists.
-   Guests can cancel only when policy and booking status allow it.
-   Admin can cancel with a reason and audit trail.
-   Do not delete bookings to represent cancellation.

### Checkout and check-in

Admin booking management must display check-in and check-out dates
clearly. Provide status actions for check-in, checked-out, cancellation
and no-show with permission checks and audit history. Checkout date is
mandatory for overnight reservations.

------------------------------------------------------------------------

## 9. Authentication, cookies and authorization

### Guest authentication

-   Sign up with name, email and password.
-   Login with email and password.
-   Logout.
-   Current-user endpoint.
-   Profile update.
-   Password change.
-   Password reset only when email provider is configured; otherwise
    show a clear not-configured message in development.

### Session and cookie requirements

Preferred approach: server-side sessions stored in MongoDB.

-   Cookie must be `HttpOnly`.
-   Set `Secure` in production over HTTPS.
-   Use an appropriate `SameSite` policy based on deployment topology.
-   Set a sensible expiry and session renewal policy.
-   Configure CORS with an explicit frontend origin and
    `credentials: true`.
-   Frontend requests must send credentials.
-   Never store session IDs, access tokens or refresh tokens in
    localStorage.
-   Use CSRF protection for state-changing requests when required by the
    cookie/CORS architecture (e.g. CSRF token pattern or strict
    same-site strategy).
-   Regenerate session on login to prevent session fixation.
-   Destroy session on logout.
-   Rate-limit login and signup.
-   Hash passwords using bcrypt with a suitable work factor.
-   Never return password hashes or session data in API responses.

### Roles

-   `guest`
-   `admin`
-   optionally `staff` later

Admin role must be assigned securely through a seed script or controlled
database operation. Never allow public signup to select the admin role.

### Route protection

-   Guest-only pages: account, booking, booking history.
-   Admin-only pages: all `/admin/*` routes and admin APIs.
-   Backend middleware is the real security boundary. Hiding a frontend
    button is not authorization.

------------------------------------------------------------------------

## 10. Admin dashboard

Admin dashboard must be a real content and operations management system.

### Admin routes

-   `/admin/login`
-   `/admin` --- overview
-   `/admin/bookings`
-   `/admin/bookings/:id`
-   `/admin/calendar`
-   `/admin/room-types`
-   `/admin/room-types/new`
-   `/admin/room-types/:id/edit`
-   `/admin/units`
-   `/admin/units/new`
-   `/admin/units/:id/edit`
-   `/admin/guests`
-   `/admin/facilities`
-   `/admin/offers`
-   `/admin/faqs`
-   `/admin/pages`
-   `/admin/media`
-   `/admin/settings`
-   `/admin/audit-log`

### Dashboard overview

Show real database values: - total bookings for selected period; -
confirmed bookings; - pending bookings (if applicable); - occupancy rate
for selected period; - available units; - upcoming check-ins; - upcoming
check-outs; - recent bookings.

Do not hardcode chart numbers. Empty states should be designed when
there is no data.

### Room type management

Admin can: - create room type; - edit title, slug, category,
descriptions; - set guest capacity, bed details, room size and
amenities; - upload/manage images; - set nightly price and optional rate
rules; - publish/unpublish; - feature/unfeature; - reorder listings; -
archive only when business rules allow it.

### Physical unit management

Admin can: - add individual room/apartment units; - assign each to a
room type; - set floor and unit code; - set active, maintenance or
inactive; - view current and upcoming bookings; - prevent maintenance
blocking if a confirmed booking overlaps unless admin explicitly
resolves it.

### Booking management

Admin can: - search by booking reference, guest name/email; - filter by
date, status and room type; - view guest and reservation details; - see
check-in/check-out; - assign/reassign a unit only after availability
validation; - check in / check out; - cancel with reason; - add internal
notes; - export CSV if implemented safely; - see an audit log of
important actions.

### Website content management

Admin should be able to update: - homepage hero title, subtitle and
CTA; - facility descriptions and images; - dining details; - contact
details; - social URLs; - FAQ entries; - privacy, terms and cancellation
policy content; - offers and promotional banners.

Do not let admin edit arbitrary code or raw HTML. Use validated
structured content or a safe rich-text editor with sanitization.

### Admin security

-   Role-based backend authorization.
-   Re-authentication for sensitive operations if appropriate.
-   Audit logs for price changes, room inventory changes, booking
    changes, admin role changes and policy updates.
-   Never expose internal notes or guest private data to public
    endpoints.

------------------------------------------------------------------------

## 11. Suggested MongoDB collections

At minimum:

1.  `users`
2.  `sessions` (managed by session store)
3.  `roomtypes`
4.  `accommodationunits`
5.  `bookings`
6.  `rateplans` (optional for first milestone)
7.  `facilities`
8.  `faqs`
9.  `pages` or structured site settings
10. `offers`
11. `media` (metadata only; actual files in object storage)
12. `auditlogs`
13. `blockedperiods` (optional if unit maintenance is represented
    separately)

### User

-   `name`
-   `email` (normalized, unique index)
-   `passwordHash`
-   `role`
-   `phone` (optional)
-   `isActive`
-   `emailVerifiedAt` (only if verification is implemented)
-   timestamps

### Booking

-   `bookingReference` (unique, non-guessable)
-   `user` (reference)
-   `roomType` (reference)
-   `unit` (reference)
-   `checkIn`
-   `checkOut`
-   `adults`
-   `children`
-   `guestDetails` snapshot as needed
-   `nightCount`
-   `currency`
-   `nightlyPriceSnapshot`
-   `subtotal`
-   `taxes`
-   `discount`
-   `total`
-   `bookingStatus`
-   `paymentStatus`
-   `paymentMethod`
-   `guestNote`
-   `adminNote` (never returned to guest)
-   `cancellation` details
-   `statusHistory`
-   timestamps

Store a price snapshot so a later room-price change does not rewrite an
old booking.

### Indexes

Create appropriate indexes, including: - unique normalized email; -
unique room type slug; - unique unit code; - unique booking reference; -
bookings by unit and date/status; - bookings by user and created date; -
room types by published/category/sort order.

Document any index limitations and test query performance with realistic
sample data.

------------------------------------------------------------------------

## 12. API design

Use `/api/v1` prefix. Keep controllers thin; put business rules in
service modules.

### Health

-   `GET /api/v1/health`

### Authentication

-   `POST /api/v1/auth/signup`
-   `POST /api/v1/auth/login`
-   `POST /api/v1/auth/logout`
-   `GET /api/v1/auth/me`
-   `PATCH /api/v1/auth/me`
-   `POST /api/v1/auth/change-password`
-   `POST /api/v1/auth/forgot-password` (only with email integration)
-   `POST /api/v1/auth/reset-password` (only with email integration)

### Public accommodation

-   `GET /api/v1/room-types`
-   `GET /api/v1/room-types/:slug`
-   `GET /api/v1/availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&adults=2&children=0`
-   `GET /api/v1/facilities`
-   `GET /api/v1/faqs`
-   `GET /api/v1/pages/:slug`
-   `GET /api/v1/offers`

### Guest bookings

-   `POST /api/v1/bookings`
-   `GET /api/v1/bookings/my`
-   `GET /api/v1/bookings/my/:bookingReference`
-   `POST /api/v1/bookings/:bookingReference/cancel`

### Admin

-   `GET /api/v1/admin/dashboard`
-   `GET /api/v1/admin/bookings`
-   `GET /api/v1/admin/bookings/:id`
-   `PATCH /api/v1/admin/bookings/:id/status`
-   `PATCH /api/v1/admin/bookings/:id/assign-unit`
-   `GET /api/v1/admin/room-types`
-   `POST /api/v1/admin/room-types`
-   `PATCH /api/v1/admin/room-types/:id`
-   `DELETE /api/v1/admin/room-types/:id` (prefer archive/disable when
    referenced)
-   CRUD `/api/v1/admin/units`
-   CRUD `/api/v1/admin/facilities`
-   CRUD `/api/v1/admin/faqs`
-   CRUD `/api/v1/admin/pages`
-   CRUD `/api/v1/admin/offers`
-   media upload endpoints
-   `GET /api/v1/admin/audit-logs`

### API response convention

Use a consistent response shape, for example:

``` json
{
  "success": true,
  "message": "Availability loaded.",
  "data": {}
}
```

For errors:

``` json
{
  "success": false,
  "message": "The selected dates are no longer available.",
  "code": "ROOM_UNAVAILABLE",
  "errors": []
}
```

Use correct HTTP status codes (400 validation, 401 unauthenticated, 403
forbidden, 404 not found, 409 booking conflict, 429 rate limited, 500
unexpected error). Never leak stack traces or database details in
production.

Document request bodies, query parameters, validation and response
examples in `docs/API.md`.

------------------------------------------------------------------------

## 13. Booking UI and form requirements

### Search availability form

-   Check-in date.
-   Check-out date.
-   Adults.
-   Children.
-   Search availability action.

Validation: - check-in cannot be in the past (according to resort
timezone); - check-out must be after check-in; - guest counts must be
positive/within allowed limits; - date range and maximum stay must obey
configured policy; - show inline field errors and accessible labels.

### Room selection

Show: - room name and category; - real images; - capacity; - bed
configuration; - room size; - amenities; - nightly price and total
estimate; - number of available units or clear availability status; -
cancellation/refund summary.

### Checkout / confirm reservation

Require login before final booking. If unauthenticated, preserve the
selected dates and room type through login/signup, then return to the
booking flow.

Before final submission show: - accommodation; - check-in and
check-out; - night count; - guest count; - price breakdown; - applicable
tax/fees; - cancellation summary; - guest contact details; - optional
request.

Do not collect card details unless a real payment provider is
integrated. Never store raw card data.

### Guest account

Guest can: - view upcoming/past/cancelled bookings; - open a booking
detail; - see booking reference and dates; - see assigned accommodation
information where appropriate; - cancel if policy permits; - update
profile and password; - log out.

A room type should show "Unavailable for these dates" only when no
physical unit of that type can be booked for the entire selected range.

------------------------------------------------------------------------

## 14. FAQ, privacy, terms and legal content

Create real, editable pages, not empty placeholder routes.

### FAQ topics

-   check-in and check-out times;
-   booking confirmation;
-   changing dates;
-   cancellation;
-   payment methods;
-   children and extra guests;
-   amenities and facilities;
-   accessibility;
-   pets (state policy only after owner decides);
-   parking and transport;
-   contact and special requests.

### Privacy policy

Explain what data is collected, why it is used, cookies/session
handling, booking records, data retention, third-party services,
security practices and contact method. Do not claim legal compliance
that has not been reviewed.

### Terms

Cover reservations, guest responsibilities, prices/taxes, availability,
property rules, changes, cancellations, liability limitations and
dispute/contact process. Mark as draft for legal review before
production.

### Cookie notice

Use only necessary session/security cookies by default. If analytics or
marketing cookies are later added, obtain appropriate consent and
provide settings. Do not add tracking scripts without approval.

------------------------------------------------------------------------

## 15. Content and sample data

Seed development data for: - 4--6 room types across room, suite and
apartment categories; - several physical units for each room type; -
facilities: lobby, restaurant, buffet, pool, gym, spa, garden, kids'
area; - 8--12 useful FAQs; - homepage and policy page draft content; -
one development admin account created through a seed script.

Use obviously fictional sample guest records. Do not seed fake public
reviews or claim that sample reservations are real.

The admin seed must read credentials from environment variables and must
never use a hardcoded production password.

------------------------------------------------------------------------

## 16. Security and reliability checklist

-   [ ] Validate and sanitize all incoming data.
-   [ ] Hash passwords; never log credentials.
-   [ ] Use secure, HttpOnly cookies.
-   [ ] Explicit CORS origin allowlist.
-   [ ] CSRF strategy for cookie-authenticated mutations.
-   [ ] Rate limit authentication and booking endpoints.
-   [ ] Helmet and secure production headers.
-   [ ] Restrict admin APIs by role on the server.
-   [ ] Prevent mass assignment; whitelist editable fields.
-   [ ] Prevent price tampering by calculating price server-side.
-   [ ] Prevent double booking with transaction/atomic strategy.
-   [ ] Use non-guessable booking references.
-   [ ] Do not expose admin notes or private guest information publicly.
-   [ ] Upload validation: file type, size, safe storage and access.
-   [ ] Central error handling and safe logs.
-   [ ] Environment secrets never committed.
-   [ ] Backups and retention strategy documented before production.
-   [ ] Add audit logs for critical admin actions.

------------------------------------------------------------------------

## 17. Accessibility, responsive design and performance

-   Responsive layouts for desktop, tablet and mobile.
-   Keyboard-accessible navigation, forms, menus and dialogs.
-   Visible focus states.
-   Semantic headings and landmarks.
-   Alt text for meaningful images.
-   Color contrast for text and controls.
-   Accessible validation and error messages.
-   Reduced-motion support.
-   3D fallback for WebGL-disabled devices.
-   Lazy-load images and models.
-   Use modern image formats and responsive image sizes.
-   Avoid layout shift; reserve media dimensions.
-   Compress GLB assets and textures.
-   Avoid huge JS bundles; split admin and 3D chunks.
-   Add loading, retry and error states for API requests.
-   Do not let the canvas cover or block interactive controls.

Performance targets should be measured, not guessed. Aim for strong Core
Web Vitals and a usable mobile experience; document any 3D trade-offs.

------------------------------------------------------------------------

## 18. Testing requirements

### Backend unit/integration tests

-   signup/login/logout/current user;
-   guest cannot access admin APIs;
-   admin can access allowed APIs;
-   invalid dates rejected;
-   checkout must be after check-in;
-   capacity rules enforced;
-   availability handles overlapping date ranges correctly;
-   adjacent stays are allowed when checkout equals next check-in;
-   maintenance units excluded;
-   price snapshot is correct;
-   cancellation rules enforced;
-   double-booking race condition test;
-   admin changes are audited.

### Frontend tests

-   date form validation;
-   room list loading/empty/error states;
-   unavailable room state;
-   login-required booking behavior;
-   booking confirmation state;
-   responsive navigation;
-   reduced-motion fallback.

### End-to-end test journeys

1.  Guest signs up, logs in, searches dates, selects an available room
    and books it.
2.  Guest opens My Bookings and sees the confirmed reservation.
3.  Another guest tries overlapping dates when only one unit exists and
    sees unavailable/conflict.
4.  Admin logs in, creates a room type and units.
5.  Admin sees a new booking and checks the guest in / out.
6.  Admin changes homepage or FAQ content and the public page reflects
    it.

Do not mark a phase complete until its tests pass and the relevant flow
has been manually checked.

------------------------------------------------------------------------

## 19. Implementation roadmap --- work phase by phase

Claude must work in the following order. Do not attempt to generate the
entire application in one response.

### Phase 0 --- Discovery and project plan

-   Read this entire file.
-   Summarize the product architecture and risks.
-   Identify decisions still requiring owner input (currency, timezone,
    check-in time, check-out time, cancellation policy, payment
    provider, property contact details, exact room inventory, hosting).
-   Do not block scaffolding on details that can safely be configured
    later.
-   Create a concise implementation checklist in `docs/`.

**Deliverable:** architecture summary, unresolved decisions list and
phase checklist.

### Phase 1 --- Repository and application setup

-   Create `client` React/Vite TypeScript app.
-   Create `server` Express TypeScript app.
-   Add root scripts if useful.
-   Configure ESLint, Prettier, `.gitignore` and `.env.example`.
-   Add `/api/v1/health`.
-   Connect MongoDB using environment variables.
-   Add basic error handling and CORS.
-   Confirm client can call server.

**Deliverable:** both apps run locally; health endpoint succeeds;
MongoDB connection works.

### Phase 2 --- Database models and seed data

-   Implement User, RoomType, AccommodationUnit, Booking and content
    models.
-   Add schema validation and indexes.
-   Add seed script for sample room types, units, facilities and FAQs.
-   Add development admin creation from environment variables.
-   Document models and seed commands.

**Deliverable:** database can be seeded and queried.

### Phase 3 --- Authentication and authorization

-   Signup, login, logout and `/auth/me`.
-   Secure session cookie and Mongo-backed session store.
-   Guest/admin role middleware.
-   CSRF/CORS/rate-limit configuration.
-   Frontend auth context/query integration.
-   Login/signup screens and protected routes.

**Deliverable:** guest and admin sessions work; unauthorized access is
rejected.

### Phase 4 --- Public accommodation and content APIs

-   Public room type listing and detail.
-   Facilities, FAQ, pages and offers APIs.
-   Frontend stay listing and detail pages.
-   Loading, error and empty states.

**Deliverable:** public content is served from MongoDB.

### Phase 5 --- Availability and booking engine

-   Availability service using correct date-overlap logic.
-   Unit allocation with transaction/atomic protection.
-   Server-side price calculation and price snapshot.
-   Booking creation, booking reference and status lifecycle.
-   Guest booking history and detail.
-   Cancellation policy enforcement.
-   Automated tests including competing booking attempts.

**Deliverable:** end-to-end booking works without double-booking.

### Phase 6 --- Admin dashboard and CMS

-   Admin overview with real metrics.
-   Room type CRUD.
-   Physical unit CRUD and maintenance status.
-   Booking search, filters, detail, status updates and unit assignment.
-   FAQ, facilities, pages, offers and site settings editing.
-   Media upload integration.
-   Audit logs.

**Deliverable:** admin can manage the resort and see guest reservations.

### Phase 7 --- Public visual design

-   Build polished responsive layout and brand system.
-   Create home, stay, room detail, facilities, dining, about, contact,
    FAQ and policy pages.
-   Add functional search and booking calls to action.
-   Connect every page to live API data.
-   Complete mobile navigation and footer.

**Deliverable:** all public pages are functional without the 3D layer.

### Phase 8 --- Three.js resort and scroll choreography

-   Create greybox exterior and floor layout.
-   Establish camera path and scroll sections.
-   Add top-to-bottom floor lighting.
-   Add lobby, kitchen, room, dining, pool, gym/spa and play-area scene
    beats.
-   Optimize models, textures and loading.
-   Add mobile and reduced-motion fallbacks.
-   Connect final booking transition to the real booking flow.

**Deliverable:** cinematic scroll experience works without breaking
navigation or booking.

### Phase 9 --- Motion polish and UX

-   Add Motion micro-interactions.
-   Add polished menus, modals, page transitions and form feedback.
-   Tune GSAP timing, easing and scroll lengths.
-   Verify no competing animations or scroll-jank.
-   Check accessibility and reduced motion.

**Deliverable:** coherent, polished interaction system.

### Phase 10 --- QA, security and deployment preparation

-   Run unit, integration and end-to-end tests.
-   Test booking edge cases and race conditions.
-   Test mobile, tablet and desktop.
-   Check accessibility and performance.
-   Review security configuration and environment variables.
-   Write setup, API, database and deployment documentation.
-   Prepare production build and deployment checklist.

**Deliverable:** release candidate with known limitations documented.

------------------------------------------------------------------------

## 20. How Claude Code must collaborate

Follow these rules in every session:

1.  Read `CLAUDE.md` before starting.
2.  First inspect the existing repository. Do not overwrite existing
    work without understanding it.
3.  Work on one phase or small task at a time.
4.  Before coding, explain the files to be created/changed and the
    reason.
5.  Give exact terminal commands for the current step and specify
    whether they run from the root, `client` or `server`.
6.  Do not assume a command succeeded. Ask the developer to share
    errors/output when required.
7.  After coding, explain what changed, how to run it and how to test
    it.
8.  Run lint, type checks and relevant tests where possible.
9.  Fix errors before moving on.
10. Keep `.env` secrets out of source control.
11. Never invent API responses, database fields or completed features.
12. Do not replace backend functionality with static arrays once the API
    exists.
13. Do not build a fake booking flow. Booking must use the actual
    availability and booking services.
14. Do not use placeholder links or buttons that do nothing.
15. Keep documentation updated when API, database or setup behavior
    changes.
16. If a requirement is ambiguous or a business decision affects money,
    dates, cancellation or guest privacy, ask the owner one clear
    question instead of inventing a policy.
17. Do not start the next phase until the current phase is verified by
    the developer.

### Required response format from Claude after each task

-   **Completed:** what was implemented.
-   **Files changed:** exact paths.
-   **Commands:** exact commands run and their working directory.
-   **Verification:** tests/checks performed and results.
-   **Manual test:** what the developer should do.
-   **Next step:** one small next task.
-   **Known issue:** anything incomplete or blocked.

------------------------------------------------------------------------

## 21. Decisions to confirm before production

Keep these configurable; do not invent final business policies.

-   Property's actual country, address, timezone and currency.
-   Check-in time and check-out time.
-   Tax and service-charge rules.
-   Cancellation and refund policy.
-   Payment provider and whether payment is online, at property or
    deposit-based.
-   Number of room types and actual physical units.
-   Adult/child age definitions and capacity rules.
-   Extra bed and additional guest charges.
-   Whether day-use bookings are supported.
-   Whether guests can modify confirmed bookings.
-   Email provider for confirmations and password reset.
-   SMS/WhatsApp provider, if required.
-   Hosting, domain, image storage and database provider.
-   Final 3D model source, licensing and asset budget.

------------------------------------------------------------------------

## 22. Definition of done

The project is not complete just because the homepage looks impressive.

The project is complete only when:

-   [ ] Public pages are responsive and connected to real content.
-   [ ] 3D scroll experience works on supported devices.
-   [ ] Mobile and reduced-motion fallbacks work.
-   [ ] Guest can sign up, log in and log out securely.
-   [ ] Guest can search dates and see true availability.
-   [ ] Guest can book a real physical unit.
-   [ ] Overlapping bookings cannot reserve the same unit.
-   [ ] Checkout date is mandatory for overnight stays.
-   [ ] Guest can view their bookings and permitted cancellation
    options.
-   [ ] Admin can create/edit room types and physical units.
-   [ ] Admin can see bookings, check-in and check-out details.
-   [ ] Admin can update facilities, FAQs and site content.
-   [ ] FAQ, privacy, terms and cancellation policy pages exist.
-   [ ] Backend authorization and validation are tested.
-   [ ] Tests, setup documentation and environment examples are present.
-   [ ] No secrets, fake payment claims or non-functional controls
    remain.

**Start with Phase 0 and Phase 1 only. Do not generate the whole
application at once.**
