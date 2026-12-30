# Smart Cinema: Implementation plan

Status: agreed during planning · Version 2.3 (2026-12-30): D3 is drawn on a design canvas, with language and theme artboards instead of a review bar (2.2: card payment with a confirmation code added to D2, F2 and B3; 2.1: a screen-design stage, approved by the user, comes before each frontend phase)

The build runs in two parts: **first the whole frontend, then the whole backend**. Each part follows the same order of workflows: guest, then customer, then admin panel. In the frontend part, each workflow's screens are **designed and approved first**, then built.

| Step | Phase | Result |
|---|---|---|
| First: frontend | **D1. Guest screen design** | Clickable prototype of every guest screen, approved by the user |
| | **0. Foundations** | Project skeleton, shared API contract, mock API |
| | **F1. Guest workflow** | Every guest screen, built to match D1, working against the mock API |
| | **D2. Customer screen design** | Clickable prototype of every customer screen, approved by the user |
| | **F2. Customer workflow** | Every customer screen, built to match D2, working against the mock API |
| | **D3. Admin panel screen design** | Clickable prototype of every back-office and door-staff screen, approved by the user |
| | **F3. Admin panel** | Every back-office and door-staff screen, built to match D3, working against the mock API |
| Second: backend | **B1. Database design** | Database, migrations, seed data, API skeleton |
| | **B2. Guest** | Guest APIs, seat holds, live updates; guest screens switched to the real API |
| | **B3. Customer** | Sign-in, payment, tickets, recommendations; customer screens switched to the real API |
| | **B4. Admin panel** | Back-office and check-in APIs; admin screens switched to the real API |
| Finish | **R. Release** | Docker, hardening, final end-to-end tests |

```mermaid
flowchart LR
  D1[D1 Guest design] --> P0[0 Foundations] --> F1[F1 Guest UI] --> D2[D2 Customer design] --> F2[F2 Customer UI] --> D3[D3 Admin design] --> F3[F3 Admin UI]
  F3 --> B1[B1 Database] --> B2[B2 Guest API] --> B3[B3 Customer API] --> B4[B4 Admin API] --> R[R Release]
```

## How screen design works

- **Format:** each design stage produces a clickable HTML prototype using the design system in [06](06-design-system.md): real fonts and Crimson velvet colours, phone and computer sizes.
- **Review controls:** a prototype bar switches language (French, Arabic, English, German), theme and device size, and triggers scenarios such as "another visitor takes a seat" or "the hold expires".
- **Where it lives:** the source is kept in `design/<stage>/` (plain HTML, CSS and JavaScript) and published as a private claude.ai page for review and comments.
- **From D3, a design canvas:** the admin panel screens are artboards on a private claude.ai design canvas. Each screen is its own artboard, clickable in Play mode and linked to the others. Instead of a review bar, Arabic (right to left), French, German, the light theme and phone sizes have their own artboards on a "Languages and themes" page, and interactive states (a showtime clash, a cancel confirmation, each scan result) are built into the screens. The canvas source is kept in `design/d3-admin/project/`.
- **Approval:** the user's approval closes the stage. The approved prototype is the visual reference for the next F phase, and the frontend must match it.
- **Changes after approval** are recorded as ✏️ Modified in `PROJECT_STATUS.md`.
- **Not production code:** the prototype is a reference only. The F phases rebuild the screens in React with the design-system components and the mock API.

## How frontend-first works

Building the frontend before the backend needs three things, set up in phase 0:

1. **A shared API contract.** Every endpoint's request and response shapes are written as Zod schemas in `packages/shared`, following the API overview in [02 §6](02-architecture.md#6-api-overview). The mock API and, later, the real API both use these same schemas, so they can't drift apart. Each frontend phase writes the contract for its own endpoints first.
2. **A mock API in the browser.** [MSW (Mock Service Worker)](02-architecture.md#83-mock-api-frontend-first) answers API requests in development, with in-memory state that follows the real business rules. For example, mocked seat holds expire after 8 minutes, there's a 10-person limit, and the mock returns the same error codes as the real API. A mock live-update client simulates other visitors holding seats.
3. **One set of demo data.** Cinemas, screens, seat layouts, films, prices and showtimes are defined once in `packages/demo-data`. The mock API uses them in the frontend phases, and the database seed uses the same data in phase B1.

Each backend phase ends by **switching its screens from the mock to the real API** and running that workflow's end-to-end tests again, this time against the real backend.

## Prerequisites

| Tool | Status on the dev machine |
|---|---|
| Node.js 24 LTS | Installed (v24.20.0) |
| Docker | Installed (29.0.1); Docker Desktop must be running from phase B1 |
| Git | Installed (2.56); the project folder isn't a Git repository yet; phase 0 creates it |

## How each phase runs

1. **Start:** re-read the docs the phase touches and confirm the scope.
2. **Build:** write tests alongside the code and make small commits.
3. **Finish:** lint, type checks and tests all pass. Show the result, update the docs if a decision changed, and get your approval before the next phase starts.

---

## Phase D1: Guest screen design

**Goal:** every guest screen designed and approved before any frontend code.

- [ ] Shared chrome: header, footer, language switcher, theme toggle, assistant button
- [ ] Home
- [ ] Film list with filters and search, including the no-results state
- [ ] Film page with the showtime picker (cinema → date → time)
- [ ] Cinema list and cinema page
- [ ] Seat map:
  - every seat state, and the countdown
  - "Best available" and the 10-person limit
  - lost-race message, expiry dialog, replace-hold dialog
- [ ] Checkout entry with the sign-in / register sheet
- [ ] AI assistant panel with showtime and seat-suggestion cards
- [ ] Phone and computer layouts; 4 languages including Arabic right-to-left; dark and light

**Done when:** the user approves the prototype.

## Phase 0: Foundations

**Goal:** a project skeleton where frontend work can start right away.

- [ ] `git init`, `.gitignore`, `.gitattributes` (LF line endings), README with setup steps
- [ ] npm workspaces: `apps/web`, `apps/api` (empty for now), `packages/shared`, `packages/demo-data`; shared strict TypeScript config
- [ ] ESLint + Prettier; Vitest in each package
- [ ] Web skeleton: Vite + React + TypeScript, React Router with the `/:lang` prefix, Tailwind CSS, TanStack Query, API client
- [ ] `packages/shared`: the contract structure (Zod schemas, error codes, shared constants such as hold minutes and the seat limit)
- [ ] Mock layer: MSW set up with handler groups per area (guest, customer, admin) switched on by `VITE_MOCK_AREAS`, plus a `RealtimeClient` interface with a mock implementation
- [ ] `packages/demo-data`: the 6 cinemas, their screens and seat layouts, price lists, about 24 films with translations and credits, and a showtime generator ([01 §8](01-product-requirements.md#8-dummy-data-for-development))
- [ ] Scripts: `dev`, `lint`, `typecheck`, `test`, `test:e2e` (Playwright installed)

**Done when:** after a fresh clone, `npm install` and `npm run dev` show the web app answering a sample request from the mock API. `npm test`, `npm run lint` and `npm run typecheck` pass.

---

# First: frontend

## Phase F1: Guest workflow

**Goal:** everything a visitor can do without an account, in the final look, against the mock API.

**Contract and mocks:** catalogue (cinemas, genres, films, showtimes), seat map, checkouts (holds), popular films, assistant (guest).

- [ ] Design system ([06](06-design-system.md)): dark and light tokens, self-hosted fonts, logo SVG files, base components
- [ ] Languages: i18next with French, Arabic, English, German; right-to-left layout; language switcher; theme toggle; translation-key check script
- [ ] Browsing pages:
  - home, with the "Popular this week" row
  - film list with filters and search
  - film page
  - cinema list and cinema page
  - showtime picker (cinema → date → time)
- [ ] Seat map ([04](04-booking-and-seat-holds.md)):
  - live seat states, with the mock simulating other visitors
  - an instant hold on click, and the 8-minute countdown with warnings at 2:00 and 1:00
  - the 10-person limit, and couple seats
  - "Best available"
  - "someone just took this seat" and "your seats were released" messages
  - confirmation before replacing a hold on another showtime; release when the page closes
  - the map always left-to-right
- [ ] Checkout entry: the summary with the countdown, and the sign-in / register sheet (its forms are completed in F2)
- [ ] AI assistant panel ([05 Part B](05-smart-features.md#part-b-ai-assistant)):
  - chat, suggestion chips, cards, and the daily-limit message
  - scripted mock replies
  - hidden when the assistant is turned off
- [ ] Playwright tests: browse in French and in Arabic; hold seats; hold expiry (with a shortened mock timer); lost-race message

**Done when:** the whole guest journey works on a 360 px wide phone screen, in 4 languages (Arabic right-to-left), in dark and light mode. The translation-key check and the Playwright tests pass.

## Phase D2: Customer screen design

**Goal:** every customer screen designed and approved before it's built.

- [ ] Sign-in and register (sheet and full pages), email verification, forgot and reset password
- [ ] Checkout payment (simulated) and its error states: hold expired, price changed, sales closed, email not verified, payment declined
- [ ] Confirmation page with the e-ticket, the favourite-genres prompt and "Add to calendar"
- [ ] My tickets (upcoming and past), ticket page, cancellation dialog
- [ ] Account page
- [ ] Film rating and screening-feedback forms; watchlist
- [ ] "Recommended for you" with reasons; "You might also like"
- [ ] Signed-in assistant extras
- [ ] Phone and computer layouts; 4 languages; dark and light
- [ ] Added 2026-12-30: card payment form with test cards, the confirmation code by email or SMS, and payment codes in the account

**Done when:** the user approves the prototype.

## Phase F2: Customer workflow

**Goal:** everything a signed-in customer can do, against the mock API.

**Contract and mocks:** authentication, claim and payment, bookings, profile, ratings, watchlist, screening feedback, personal recommendations, assistant (customer).

- [ ] Authentication ([02 §5](02-architecture.md#5-authentication-and-authorization)):
  - auth context with the token in memory and a silent refresh on page load
  - an API client that retries once after a refresh
  - the register and sign-in forms
  - the email-verification, forgot-password and reset-password pages
- [ ] Checkout:
  - claiming the guest's seats after sign-in, keeping the timer
  - the card form (test cards only; the declined test card in development), then the confirmation-code step, with a new idempotency key per confirmation attempt
  - clear handling of "hold expired", "price changed", "sales closed", "email not verified", "payment declined" and a wrong, expired or locked code
- [ ] Confirmation page with the e-ticket (QR code, reference), the favourite-genres prompt and "Add to calendar"
- [ ] "My tickets" (upcoming and past), the ticket page, and cancellation with the 3-hour rule spelled out
- [ ] Account: profile, language, theme, payment codes (email or SMS, mobile number), favourite genres, change password, delete account
- [ ] Ratings, watchlist and screening-feedback forms (reason required for scores of 3 or lower)
- [ ] "Recommended for you" with reasons on the home page; "You might also like" on film pages
- [ ] Signed-in assistant extras (upcoming bookings, personal recommendations)
- [ ] Playwright test: guest → seats → register at checkout → pay → ticket → cancel

**Done when:** the full customer journey works against the mock API in 4 languages, and the Playwright test passes.

## Phase D3: Admin panel screen design

**Goal:** every back-office and door-staff screen designed and approved before it's built.

- [ ] Back-office shell and menus for super admin and cinema manager
- [ ] Dashboard and reports
- [ ] Cinemas and screens; seat layout editor; price lists
- [ ] Films and the TMDB import
- [ ] Showtime planner
- [ ] Bookings, staff accounts, screening-feedback inbox, audit log
- [ ] Door-staff scanner and its result screens
- [ ] Computer layouts (tablet-friendly), scanner on phones; 4 languages; dark and light

**Done when:** the user approves the prototype.

## Phase F3: Admin panel

**Goal:** every back-office screen for super admins and cinema managers, plus the door-staff scanner, against the mock API.

**Contract and mocks:** every `/api/admin/...` endpoint and the check-in endpoints, with mock sessions for super admin, manager and door staff.

- [ ] Shell: sidebar, cinema switcher (super admin) or fixed cinema name (manager), menus by role
- [ ] Dashboard and reports: stat cards, charts, filters, CSV export
- [ ] Cinemas and screens; the seat layout editor (versions, customer-view preview); price lists
- [ ] Films: create and edit with translations, genres and credits; TMDB search and import screen (hidden when turned off)
- [ ] Showtime planner:
  - a day timeline per screen
  - create, repeat in bulk, cancel
  - block single seats
  - overlap errors that name the clashing showtime
- [ ] Bookings (search, details, cancel with refund), staff accounts and invitations, screening-feedback inbox, audit log
- [ ] Door-staff scanner: camera, large result screens for every scan result, manual reference lookup
- [ ] Playwright tests: a manager sees only their own cinema; showtime overlap message; saving a seat layout; scan results

**Done when:** every admin screen works against the mock API for both super admins and managers, and the scanner shows every result type.

---

# Second: backend

## Phase B1: Database design

**Goal:** the database, the demo data and the API skeleton.

- [ ] Docker Compose with PostgreSQL (pinned version) and Mailpit; `.env.example` with every variable, including placeholders for `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `TMDB_API_KEY` ([02 §4.4](02-architecture.md#44-configuration))
- [ ] API skeleton: Express 5, environment validation, pino logging with request IDs, the standard error format, `GET /api/health`
- [ ] Drizzle schema for every table in [03-data-model.md](03-data-model.md)
- [ ] Custom SQL migrations: `citext`, `btree_gist`, the showtime overlap constraint, CHECK constraints, partial unique indexes
- [ ] A helper that creates a showtime's seat inventory
- [ ] Seed from `packages/demo-data` (the same data the mocks used), plus staff, demo customers and their past activity (credentials in the seed configuration)
- [ ] Scripts: `db:migrate`, `db:seed`, `db:reset`; a separate test database

**Done when:** `docker compose up -d` and `npm run db:reset` build and seed the database from nothing, and `/api/health` reports the database as connected. Integration tests prove that overlapping showtimes, invalid seat states and a second active checkout per visitor are rejected by the database.

## Phase B2: Guest

**Goal:** the real guest APIs, including the seat-hold core, with the guest screens switched over.

- [ ] Catalogue endpoints (cinemas, genres, films with filters and search, film details, showtimes)
- [ ] Signed guest cookie `sc_gid`
- [ ] Seat map endpoint; `checkouts` module (create, add, release, release all, beacon, current; one active checkout per visitor; 10-person limit) ([04](04-booking-and-seat-holds.md))
- [ ] Sweeper; Socket.IO with showtime rooms and private holder rooms; events sent only after commit
- [ ] Best-seat algorithm; "Popular this week"
- [ ] Assistant API for guests: status, chat, read-only tools, server-built cards, daily limit; tests with a fake OpenAI-compatible client
- [ ] Rate limits on holds and the assistant
- [ ] Concurrency tests 1–5, 12 and 13 ([04 §14](04-booking-and-seat-holds.md#14-tests))
- [ ] Switch off the guest mocks and run the F1 Playwright tests against the real API

**Done when:** the concurrency tests pass. Two browsers see each other's holds in under 1 second. A hold ends at 8:00 and the seats become free for everyone. The F1 tests pass on the real API.

## Phase B3: Customer

**Goal:** the real customer APIs, with the customer screens switched over.

- [ ] Authentication: register, sign in, refresh (rotation + reuse detection), sign out, email verification, password reset, `requireAuth`
- [ ] pg-boss and the `send-email` job; React Email templates in 4 languages; Mailpit
- [ ] Claim; pricing service; payment in two steps (test card check, then the confirmation code; idempotency, price check, simulated provider, the one hold extension); booking reference and ticket code; QR code; ticket email; `.ics` file
- [ ] `send-sms` job and `SmsSender` (provider placeholders; Mailpit in development); payment-code email and SMS in 4 languages
- [ ] Cancellation with the 3-hour rule and simulated refund; email-verification rule for later bookings
- [ ] `/me` endpoints and favourite genres; ratings, watchlist, screening feedback; `showtime-ended` invitation job
- [ ] Recommendation engine: scoring, translated reasons, cache with invalidation ([05 Part A](05-smart-features.md#part-a-recommendations))
- [ ] Customer assistant tools (`get_my_bookings`, personal recommendations)
- [ ] Concurrency tests 6, 7, 9, 10, 14 and 15; ownership and token tests
- [ ] Switch off the customer mocks and run the F2 Playwright tests against the real API

**Done when:** the full journey works end to end on the real API. The ticket email in Mailpit shows the QR code. Double payments are impossible. The F2 tests pass.

## Phase B4: Admin panel

**Goal:** the real back-office and check-in APIs, with the admin screens switched over.

- [ ] `requireRole`, cinema scope on every back-office query, audit-log writes
- [ ] Cinemas, screens, seat layout versions, price lists
- [ ] Films with translations and credits; TMDB search and import (turned off without `TMDB_API_KEY`)
- [ ] Showtimes: create, bulk, cancel (with the `showtime-cancelled` job that refunds and emails), block seats
- [ ] Bookings (admin cancellation), staff accounts and invitation emails, feedback inbox, audit log
- [ ] Reports and CSV export
- [ ] Check-in endpoints (scan, lookup, manual) with the time-window and cinema rules; concurrency test 8
- [ ] Switch off the admin mocks and run the F3 Playwright tests against the real API

**Done when:**

- tests show managers only reach their own cinema
- cancelling a showtime refunds and emails every booking
- a ticket scans as valid once, then "already used"
- report figures match hand-checked test data
- the F3 tests pass on the real API

---

## Phase R: Release

- [ ] Dockerfiles for the API and the web app; `docker compose --profile app up` runs everything; production build with a strict Content Security Policy
- [ ] Mocks off by default (still available through `VITE_MOCK_AREAS` for UI work)
- [ ] Accessibility pass: keyboard only, screen reader on the main journey, contrast in both themes
- [ ] Performance pass: bundle size, indexes, repeated queries
- [ ] Security review against [02 §11](02-architecture.md#11-security-checklist); dependency audit
- [ ] Assistant evaluation script with sample requests in 4 languages, once you've filled in the AI model, base URL and API key
- [ ] The full end-to-end suite on the real API; README with setup steps and a demo script

**Done when:** the whole app runs in Docker with one command, every test passes, and the demo script works from start to finish.

---

## Risks

| Risk | How we handle it |
|---|---|
| Seat-hold concurrency is only tested in phase B2 | The design is fixed in [04](04-booking-and-seat-holds.md); the mock follows the same rules and error codes; B2 can't finish until every race test passes |
| The mock and the real API drift apart | One contract in `packages/shared` used by both; in development, responses are checked against the contract; each workflow's end-to-end tests run again on the real API |
| Screens rely on mock behaviour that the real API can't offer | Mock handlers only do what doc 04 and the contract describe; anything new goes into the docs first |
| Right-to-left layout added too late | Arabic is supported from phase F1, with logical CSS only and an Arabic end-to-end test |
| AI model behaviour varies between providers | Read-only tools, server-built cards, fake-client tests, an evaluation script per model |
| Scope creep | Every phase has fixed "done when" checks; new ideas go to a "later" list |
| Windows-specific issues (line endings, native modules) | `.gitattributes`, cross-platform scripts, bcrypt fallback if argon2 fails to install |
| Time-zone mistakes | UTC in the database, Africa/Tunis in one shared helper, tests around midnight and around 20:00 |
