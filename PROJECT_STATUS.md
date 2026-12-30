# Smart Cinema: Project status

The single source of truth for project progress. The steps come from [docs/07-implementation-plan.md](docs/07-implementation-plan.md); progress is tracked only here.

**Statuses:** ⬜ Pending · 🔄 In Progress · ✅ Done · ✏️ Modified · ⛔ Blocked

A step is ✅ Done only when it's implemented **and** verified (its tests or checks pass). ✏️ Modified marks a done step that was changed later; the note says what changed.

**Current state (2026-12-30):** planning, the D1 design stage, phase 0 and phase F1 (guest workflow frontend) are done. D2 and F2 (customer workflow frontend) were done on 2026-12-29, reopened on 2026-12-30 for card payment with a confirmation code by email or SMS, and are done again: the design was approved on the D2 page (https://claude.ai/artifact/9BQ7jZSuPyqdzMER93HqQk, D2-13) and built in F2 (F2-12, F2-13). D3, the admin panel screen design, was drawn on a private design canvas (https://claude.ai/artifact/CBwp5T2j2VUGBvX4SsHSCh) and approved by the user (D3-10). F3, the admin panel frontend, is in progress: its contract and mock API (F3-01), the back-office shell (F3-02), the dashboard and reports (F3-03) the cinemas, screens, seat layout editor and price lists (F3-04) the films with the TMDB import (F3-05), the showtime planner (F3-06) and the bookings, staff, screening-feedback and audit log pages (F3-07) are done; the door-staff scanner comes next. `main` holds the docs and the approved D1 design; `develop_frontend_v1` holds the frontend and the D2 prototype, is not merged into `main`, and there is no remote yet.

## Phase overview

| Phase | Status | Steps done |
|---|---|---|
| PL. Planning | ✅ Done | 5 / 5 |
| D1. Guest screen design | ✅ Done | 11 / 11 |
| 0. Foundations | ✅ Done | 9 / 9 |
| F1. Guest workflow (frontend) | ✅ Done | 9 / 9 |
| D2. Customer screen design | ✅ Done | 13 / 13 |
| F2. Customer workflow (frontend) | ✅ Done | 13 / 13 |
| D3. Admin panel screen design | ✅ Done | 10 / 10 |
| F3. Admin panel (frontend) | 🔄 In Progress | 7 / 10 |
| B1. Database design (backend) | ⬜ Pending | 0 / 8 |
| B2. Guest (backend) | ⬜ Pending | 0 / 10 |
| B3. Customer (backend) | ⬜ Pending | 0 / 10 |
| B4. Admin panel (backend) | ⬜ Pending | 0 / 9 |
| R. Release | ⬜ Pending | 0 / 8 |

## 1. Implementation steps

### PL. Planning

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| PL-01 | Requirements and decisions (planning rounds 1–5, brand) | ✅ Done | 2026-12-25 | Recorded in docs 01–06 |
| PL-02 | Planning docs 01–06 | ✅ Done | 2026-12-27 | Files exist; doc 02 v1.1 adds the mock API, docs 04 and 06 phase references updated |
| PL-03 | Implementation plan (doc 07) | ✏️ Modified | 2026-12-27 | v1 on 2026-12-25; v2 reordered as frontend first, then backend; v2.1 adds the design stages D1–D3, each approved by the user before its frontend phase |
| PL-04 | `CLAUDE.md` working rules | ✏️ Modified | 2026-12-27 | Created 2026-12-25; build order, mock-API rule and status-file rules added |
| PL-05 | `PROJECT_STATUS.md` | ✅ Done | 2026-12-27 | This file |

### D1. Guest screen design

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| D1-01 | Shared chrome: header, footer, language switcher, theme toggle, assistant button | ✅ Done | 2026-12-27 | Checked in the browser: header, footer, language menu, theme toggle, hold chip, assistant button |
| D1-02 | Home | ✅ Done | 2026-12-27 | Hero, quick showtime finder, now showing, popular with reasons, coming soon |
| D1-03 | Film list with filters, search, no-results state | ✅ Done | 2026-12-27 | Search, Filters sheet with live count, active chips, no-results state |
| D1-04 | Film page with showtime picker | ✅ Done | 2026-12-27 | Cinema picker, 14-day date strip, times by format and version, coming-soon state, About tab |
| D1-05 | Cinema list and cinema page | ✅ Done | 2026-12-27 | List with search, Filters and pager; cinema page with schedule, prices and screens |
| D1-06 | Seat map: states, countdown, best available, limit, lost race, expiry, replace hold | ✅ Done | 2026-12-27 | All states and scenarios tested in the browser |
| D1-07 | Checkout entry with sign-in / register sheet | ✅ Done | 2026-12-27 | Opens automatically at checkout for guests; blur-first validation; payment card after sign-in |
| D1-08 | AI assistant panel with cards | ✅ Done | 2026-12-27 | Scripted replies with showtime and seat cards; "Select these seats" holds them; 10-message counter |
| D1-09 | Phone and computer layouts, 4 languages, Arabic RTL, dark and light | ✅ Done | 2026-12-27 | Checked phone and computer, FR and AR (right to left), dark and light; all keys present in 4 languages |
| D1-10 | Prototype published for review | ✅ Done | 2026-12-27 | Private claude.ai page: https://claude.ai/artifact/6FsCNEPGsAdMgqCtHqhVYP |
| D1-11 | User approval | ✅ Done | 2026-12-27 | Approved by the user without changes; closes the stage |

### 0. Foundations

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| 0-01 | `git init`, `.gitignore`, `.gitattributes` (LF), README | ✅ Done | 2026-12-27 | Repository created: `main` has the docs and approved designs (f1e8641); phase 0 is on `develop_frontend_v1`. README has requirements, setup steps, scripts, mock API and layout. `notes.txt` is left untracked |
| 0-02 | npm workspaces (`apps/web`, `apps/api`, `packages/shared`, `packages/demo-data`) + strict TS config | ✅ Done | 2026-12-27 | `tsconfig.base.json`: strict plus `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, unused-code checks. TypeScript pinned to 6.0.3 because typescript-eslint doesn't support 7 yet (doc 02 §2). `.npmrc` saves exact versions; `apps/api` stays empty until B1 |
| 0-03 | ESLint + Prettier; Vitest in each package | ✅ Done | 2026-12-27 | Flat config with typescript-eslint strict and stylistic type-checked rules, React hooks and fast-refresh rules for the web app; Prettier for code (Markdown keeps its layout); Vitest config and `test` script in each package |
| 0-04 | Web skeleton: Vite, React, React Router (`/:lang`), Tailwind, TanStack Query, API client | ✅ Done | 2026-12-27 | Vite 8, React 19, React Router 8, Tailwind 4, TanStack Query. `/` goes to the browser language or French; a path without a language gets one; `<html lang dir>` follows it. API client fills paths from the contract, validates responses and raises `ApiError` with the error code. Minimal i18next with the skeleton strings in 4 languages. 12 tests |
| 0-05 | `packages/shared` contract structure (Zod, error codes, constants) | ✅ Done | 2026-12-27 | Constants (hold minutes, 10-person limit, cancellation and check-in windows, assistant limits, locales), enums of doc 03, primitives (uuid, slug, ISO times, whole-dinar prices), error codes with statuses (6 code names added to doc 02 §4.3), real-time event schemas, `defineEndpoint`, and `GET /api/health`. 10 tests |
| 0-06 | Mock layer: MSW handler groups (`VITE_MOCK_AREAS`) + mock `RealtimeClient` | ✅ Done | 2026-12-27 | MSW 3 handler groups guest, customer, admin (not set = all, empty = none); unhandled requests go to the API through the Vite proxy. Answers are checked against the contract. `RealtimeClient` interface with a mock client and hub. Dev only: the production build was searched and holds no mock code or worker. 15 tests |
| 0-07 | `packages/demo-data`: cinemas, layouts, prices, films, showtime generator | ✅ Done | 2026-12-27 | Ported from the approved D1 data: 6 cinemas, 5 seat layouts (92–280 people), price lists, 16 genres, 24 films with synopses in 4 languages, directors and cast (producers, writers and composers come with the seed in B1, doc 01 §8). Generator: every screen, 14 days, 4–5 shows a day, no overlaps, new releases open on about half the screens. 26 tests, also run for 5 start dates |
| 0-08 | Scripts: `dev`, `lint`, `typecheck`, `test`, `test:e2e` (Playwright) | ✅ Done | 2026-12-27 | Root scripts `dev`, `build`, `lint`, `format`, `format:check`, `typecheck`, `test`, `test:e2e`, all plain npm commands. Playwright 1.66.1 with 4 smoke tests; `PLAYWRIGHT_CHANNEL` can use an installed browser instead of Playwright's Chromium |
| 0-09 | Phase 0 "done when" checks verified | ✅ Done | 2026-12-27 | From a fresh clone of `develop_frontend_v1`: `npm install` (12 s), `npm test` (63 tests pass), `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm run build` pass; `npm run dev` showed the home page answering `GET /api/health` from the mock API in the browser; `npm run test:e2e` passed 4/4 in Edge |

### F1. Guest workflow (frontend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| F1-01 | Contract + mocks: catalogue, seat map, checkouts, popular films, assistant (guest) | ✅ Done | 2026-12-28 | Contract in `packages/shared` (catalogue, popular films, checkouts, assistant, best-seat search, `Accept-Language`); docs 02 v1.3 and 03 v1.1 add cities with translations, `films.year`, the cinema schedule endpoint, `details` shapes and media addresses. In-browser mock server following doc 04 (8-minute hold, 10-person limit, one checkout per visitor, all-or-nothing holds, expiry, lost race), simulated visitors on open seat maps, a scripted assistant in 4 languages and generated SVG posters and backdrops. Dev controls (`sc-mock`, `scMock`) in the README. Tests: shared 33, demo data 29, web 40; checked in the browser |
| F1-02 | Design system: tokens (dark/light), fonts, logo SVG, base components | ✅ Done | 2026-12-28 | Dark and light tokens from D1 as Tailwind theme colours (Tailwind palette off), type scale with taller Arabic lines, self-hosted IBM Plex fonts, logo mark, wordmark and favicon. Components in `apps/web/src/components` on Radix UI: Button, IconButton with tooltip, fields with linked errors, Chip, SegmentedControl, Badge, RatingStars, Card, Skeleton, EmptyState, Alert, Toast, Dialog, ConfirmDialog, Sheet, Tabs, Menu; `formatPrice` and `formatNumber`. 12 component tests; checked in the browser in both themes, in Arabic and at 375 px. Doc 06 v1.1 fixes the token names |
| F1-03 | i18n (FR, AR, EN, DE), RTL, language switcher, theme toggle, key-check script | ✅ Done | 2026-12-28 | Header (skip link, nav, language menu, theme button; phone menu sheet with language chips and theme control) and footer. Switching language opens the same page in the other language and is remembered for `/`; the theme is remembered and applied before the first paint by `public/boot.js`. i18next starts in the URL's language. `npm run check:i18n` (also run by `npm run lint`) checks keys, each language's plural forms and placeholders; tried with broken files. 7 new tests; Playwright smoke tests pass; checked in the browser in Arabic at 375 px and in both themes |
| F1-04 | Browsing pages: home, film list, film page, cinemas, showtime picker | ✅ Done | 2026-12-28 | Home (newest film as the hero, showtime finder, now showing, popular this week, coming soon), film list (now / coming soon, search, filters sheet, removable chips; filters live in the address), film page (cinema → 14-day date strip → time chips grouped by format and version; about tab), cinema list (table, search, filters) and cinema page (schedule, prices and screens). The chosen cinema is remembered (`sc-cinema`). Requests send `Accept-Language` and query keys include the language. Pages load as separate chunks; scroll is restored on back and forward. Tunis day helpers and `normalizeForSearch` moved to `packages/shared`. 13 page tests against the mock API through MSW in Node; checked in the browser in fr, ar, de at 375 px and 1024 px, dark and light |
| F1-05 | Seat map: live states, instant hold, 8-min countdown, limits, best available, messages | ✅ Done | 2026-12-29 | `/:lang/showtimes/:id/seats`: room drawn left to right with aisles, row labels and the curved screen; a click shows at once and the requests go one at a time; live `seats:changed` and `checkout:expired` through the real-time client; countdown counted from `expiresAt − serverNow` on the device clock, warnings at 2:00 and 1:00, "Time’s up" dialog; 10-person limit with couple seats as 2; "Best available" with a party picker (moves the hold, keeping its timer); lost-race message with a ring on the seat; confirmation before replacing another showtime's hold; beacon release on `pagehide`; arrow keys, spoken seat labels, zoom buttons and pinch; header hold reminder on other pages. 9 unit and 15 page tests; checked in the browser in fr, ar (375 px), en, dark and light |
| F1-06 | Checkout entry: summary + sign-in/register sheet (UI) | ✅ Done | 2026-12-29 | `/:lang/checkout/:checkoutId`: summary with the server's prices, seats grouped by type, total, countdown; "Change seats"; empty state without a hold; an old link goes to the current checkout; the hold is released when the page closes. The sign-in / register sheet opens on arrival and from the header (the menu on phones), shows the time left, and checks each field on blur and all on submit with the rules in `packages/shared/src/api/auth.ts`. **Until F2:** a valid form shows "Accounts open in the next version of this demo" (key `auth.later`, removed in F2). 7 page tests and 3 contract tests; checked in fr, ar (375 px and 1100 px), dark and light |
| F1-07 | AI assistant panel (guest) | ✅ Done | 2026-12-29 | Chat button in the bottom corner (left in Arabic), hidden when the assistant is off, above the seat map's bar on computers and hidden there on phones; side panel on computers, full screen on phones; greeting, three idea chips and a follow-up chip, typing dots, showtime / seat / film cards, messages left, daily-limit message with the box turned off, a friendly error; the conversation kept in session storage; "Select these seats" hands the seat ids to the seat map, which holds them on arrival (`pickSeats`, shared with "Best available"). 6 page and 4 unit tests; checked in fr, en, ar (375 px), assistant off |
| F1-08 | Playwright tests: browse FR/AR, holds, expiry, lost race | ✅ Done | 2026-12-29 | `e2e/guest.spec.ts`: French browse → hold 2 seats → header reminder → checkout with the sign-in sheet; Arabic on a 360 px phone (right to left, map left to right, no overflow); expiry with an 8-second mock hold; the 1:00 warning with a 63-second hold; the lost race. Simulated visitors off. 9/9 with the smoke tests, twice in a row (Edge) |
| F1-09 | Phase F1 "done when" checks verified | ✅ Done | 2026-12-29 | The guest journey (home → films → film → cinemas → cinema → seat map → hold → checkout with the sign-in sheet) fits a 360 px screen in fr (dark), ar (light, right to left), en (light) and de (dark): a Playwright journey per language checks for no sideways scroll on each page. Also checked by hand in the browser at 360–375 px (ar, de light) and 1280 px. `npm run lint` (translation check: 234 keys in 4 languages), `npm run typecheck`, `npm run format:check`, `npm test` (demo-data 29, shared 41, web 129) and `npm run test:e2e` (13/13, Edge) pass; `npm run build` passes |

### D2. Customer screen design

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| D2-01 | Sign-in, register, email verification, forgot and reset password | ✏️ Modified | 2026-12-29 | Modified after done: the sign-in and create-account forms (sheet and pages) now carry a "Prototype" note, in English and the review bar's colours, saying any email and password work and which customer each gives, requested by the user during review. `design/d2-customer/`, built on the approved D1 prototype. Signed-in header with an account menu (My tickets, Watchlist, Account, Sign out), also in the phone menu; full sign-in and create-account pages (private pages show sign-in in place, then open after sign-in); the "wrong email or password" and "email already registered" errors; forgot password as a page and inside the checkout sheet (the hold timer stays visible); reset password from the email link, its success and expired states; email confirmed and confirmation link expired; a "Confirm your email" banner for later pages. Review bar: a Visitor switch (guest, new customer, returning customer). Checked in the browser in fr, en and ar (phone) |
| D2-02 | Checkout payment and its error states | ✅ Done | 2026-12-29 | Signed-in payment card: "Paying…" with the button disabled (no double payments), the development-only "Simulate a declined payment" switch (`PAYMENT_SIMULATE_FAILURES`). Errors in the server's order (docs/04 §9): sales closed (dialog, seats released, "See other showtimes"), email not confirmed for a second booking (BR-11: "Resend the link", "I've confirmed it"), hold expired (dialog, back to the seat map), price changed (new total shown, old one struck through, pay again), declined (seats stay held). Each can be forced from the review bar. Checked in the browser in en and ar (phone) |
| D2-03 | Confirmation page with e-ticket, genres prompt, add to calendar | ✅ Done | 2026-12-29 | Step 3 of 3: "You're booked", the emailed note, the e-ticket (stand-in QR code on a white tile, reference, brightness hint, cinema, screen, date, seats, people, amount paid), "Add to calendar" (an .ics download in the app; downloads are blocked in the preview, so the review bar explains it), "See my tickets", the cancellation rule ("Free cancellation until 17:20"), and after a first booking the favourite-genres prompt (A-02: "Save genres" / "Not now"). Checked in en and ar (phone) |
| D2-04 | My tickets, ticket page, cancellation dialog | ✅ Done | 2026-12-29 | My tickets: "Upcoming" and "Past" tabs with counts; rows with poster, date, cinema, screen, seats and reference; "Today" and "Cancelled" badges; cancelled bookings sit in Past with who cancelled and the refund; empty states ("No tickets yet. Find a film for tonight."). Ticket page in four states: valid (QR, add to calendar, cancellation box with the rule and refund), within 3 hours (cancellation closed), used ("Used at 20:12", QR greyed), cancelled by the customer or the cinema (QR replaced, refund note). Cancel dialog names the booking, focuses "Keep booking", frees the seats at once. Checked in en and de (phone) |
| D2-05 | Account page | ✅ Done | 2026-12-29 | Settings layout: profile (names, email read-only with "Confirmed" / "Not confirmed"), preferences (language, also used for emails; theme), favourite genres, change password (with a "wrong current password" scenario), sign out, delete account (password confirmation dialog that focuses "Keep account"; blocked while upcoming bookings exist, a proposal awaiting approval). Checked in en and ar (phone, light) |
| D2-06 | Rating, screening feedback, watchlist | ✅ Done | 2026-12-29 | the film rating sheet (1–5 stars as a radio group, optional review with a 0/1000 counter, save, change, remove; offered only once the showtime has ended) and the screening feedback sheet (1–5 score, reasons required at 3 or lower, optional comment, once per booking within 7 days, "Feedback sent" / "Feedback closed" afterwards). Watchlist: a toggle on the film page (a guest gets the sign-in sheet and the film is added after signing in), an "On your watchlist" badge on film cards and the film page, and the Watchlist page (next showing or release date, see showtimes, remove; empty state). Checked in en and ar (phone, light) |
| D2-07 | Recommendations with reasons | ✅ Done | 2026-12-29 | Home "Recommended for you" replaces "Popular this week" for customers, scored with the docs/05 signals (watchlist, similar films, director, favourite genres, popularity, quality; at most 3 per main genre) and showing the strongest reason ("On your watchlist", "From Christopher Nolan, director of Inception", "Because you like sci-fi", "Because you watched Oppenheimer"). New customers get popularity and quality; saved genres apply at once. Film page "You might also like" ("Similar to {film}") for every visitor, and "Rate this film" / "Your rating: 5/5" once watched |
| D2-08 | Signed-in assistant extras | ✅ Done | 2026-12-29 | Greets the customer by first name; starting chips "My next booking", "Recommend me a film", "Something funny tonight"; booking cards (film, cinema, screen, time, seats, reference, "Show ticket") and film cards (rating, the recommendation reason, "See showtimes"); 50 messages a day instead of 10. A guest asking for bookings is told to sign in. The conversation restarts on sign-in and sign-out |
| D2-09 | Phone and computer layouts, 4 languages, dark and light | ✅ Done | 2026-12-29 | Every D2 screen and layer (26 review-bar entries) swept on phone and computer in fr, ar, en and de with no page overflow (only the sideways-scrolling date strip extends, by design); spot checks in dark and light, Arabic right to left with references and seat labels kept left to right |
| D2-10 | Prototype published for review | ✅ Done | 2026-12-29 | Private claude.ai page: https://claude.ai/artifact/9BQ7jZSuPyqdzMER93HqQk (updated the same day with the sign-in note) |
| D2-11 | User approval | ✅ Done | 2026-12-29 | Approved by the user after one change (the "Prototype" note on the sign-in forms), together with the 11 proposals, now recorded in docs 01, 02, 05 and 06; closes the stage |
| D2-12 | Card payment with a confirmation code (change asked for on 2026-12-30) | ✅ Done | 2026-12-30 | The checkout's payment card becomes a card form (number, expiry, security code; test cards only, "Use the test card", the declined test card under "Development only") and then a code step (6 digits by email or SMS, wrong-code count, new code after 30 s, "Send it by email instead", "Change card", the one 2-minute hold extension). Account › Preferences gains "Send payment codes by email or SMS" and an optional +216 mobile number. Review bar: "Checkout: card form" for both channels, "Checkout: confirmation code step", "Account: payment codes", scenario "Next code: expired". Docs 01 (P-03, P-07, A-07, BR-18), 02, 03, 04 §9, 06 and 07 updated as proposals. The D2 page was updated |
| D2-13 | User approval of the card payment | ✅ Done | 2026-12-30 | Approved by the user with its proposals (test cards only, BR-18 code rules, decline before any code, the one 2-minute hold extension, the form on the checkout page); closes the stage again |

### F2. Customer workflow (frontend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| F2-01 | Contract + mocks: auth, claim/pay, bookings, profile, engagement, recommendations, assistant | ✅ Done | 2026-12-29 | Contract in `packages/shared` (auth, account, engagement, bookings, claim and pay, similar films, booking cards). Mock customer area with saved accounts, bookings, ratings, watchlist and feedback; demo customers Yasmine and Karim in `packages/demo-data`; dev controls for payment problems and sessions. 60 mock tests pass |
| F2-02 | Authentication UI: auth context, silent refresh, forms, verify/reset pages | ✅ Done | 2026-12-29 | Token in memory with a silent refresh on load; the API client refreshes once and repeats the request on `UNAUTHENTICATED`. The sign-in sheet really signs in and registers, with forgot password inside it. Pages for sign in, register, forgot, reset and verify, a sign-in gate for account pages, the "confirm your email" banner, and the account menu in the header and phone menu. Theme and language changes are saved to the profile. 13 auth tests, 6 API client tests; 168 unit and 13 Playwright tests pass |
| F2-03 | Checkout: claim, simulated payment, idempotency key, error handling | ✅ Done | 2026-12-29 | After sign-in the guest's hold moves to the account with the same end time. The pay card sends a new idempotency key per attempt, offers the decline switch in development, and handles declined payments, price changes (old total struck through), unconfirmed email (resend, check again), ended holds and closed sales. 6 payment tests |
| F2-04 | Confirmation page: e-ticket QR, genres prompt, add to calendar | ✅ Done | 2026-12-29 | `/:lang/bookings/:id/confirmed`: ticket card with a real QR code (`qrcode` 1.5.4, ticket code), reference and details, "Add to calendar" (.ics download), the 3-hour rule in words, the email banner and the favourite-genres question after a first booking. 4 confirmation tests; 178 unit and 13 Playwright tests pass |
| F2-05 | My tickets, ticket page, cancellation (3-hour rule) | ✅ Done | 2026-12-29 | `/:lang/bookings` with Upcoming and Past tabs (`?tab=past`), `/:lang/bookings/:id` with the e-ticket, "Add to calendar", and the cancellation card: the 3-hour rule in words, refund line and "Cancel booking" behind a confirmation whose safe choice comes first. Cancelled bookings say who cancelled and the refund. Tests pin the mock clock to 15:00 so the "starts soon" demo booking always exists |
| F2-06 | Account page | ✅ Done | 2026-12-29 | `/:lang/account`: profile (name, email with its confirmed state), language and theme saved to the profile, favourite genres, change password (wrong current password said above the form), sign out, and delete account behind a password dialog, refused while a booking is upcoming. 7 tests |
| F2-07 | Ratings, watchlist, screening-feedback forms | ✅ Done | 2026-12-29 | Rating sheet (stars, optional review with a counter, change or remove) from past bookings and the film page; screening-feedback sheet (reasons required for 3 or lower). Watchlist button on film pages (a guest signs in first, then the film is added), "On your watchlist" on film cards, `/:lang/watchlist` with next showtimes and removal that keeps focus. Tests for each |
| F2-08 | Recommendations UI with reasons | ✅ Done | 2026-12-29 | Home shows "Recommended for you" when the picks are personal (else "Popular this week"), each film with its reason sentence (all 8 reason kinds of docs/05 §A4, including "On your watchlist · Now showing at {cinema}"). Film pages show "You might also like" with "Similar to {film}" for every visitor |
| F2-09 | Signed-in assistant extras | ✅ Done | 2026-12-29 | Greeting by name, "My next booking" and "Recommend me a film" ideas, booking cards with "Show ticket", reasons on recommended films, and the customer's own end-of-day message. 4 tests; 208 unit and 13 Playwright tests pass |
| F2-10 | Playwright journey: guest → register at checkout → pay → ticket → cancel | ✅ Done | 2026-12-29 | `apps/web/e2e/customer.spec.ts` runs the journey once in each of fr, ar, en and de, reading every label from that language's translation file, and checks that nothing overflows the screen |
| F2-11 | Phase F2 "done when" checks verified | ✅ Done | 2026-12-29 | The full customer journey works against the mock API in the 4 languages (Playwright, 4 runs) and in the browser; 209 web, 50 shared and 32 demo-data unit tests and 17 Playwright tests pass in Edge; typecheck, lint (448 translation keys in each language) and formatting are clean |
| F2-12 | Card payment and the confirmation-code step; payment codes in the account | ✅ Done | 2026-12-30 | Contract: `startPayment`, `resendPaymentCode`, `confirmPayment` replace `payCheckout`; card and code rules in `packages/shared/src/payment.ts` (test cards, Luhn, expiry in Tunisia's month, masks); 6 new error codes; `Me` and `updateMe` gain `phone` and `paymentCodeChannel`. Mock: challenges in memory (BR-18 tries, 30 s, 3 codes, 5 minutes, the one 2-minute extension), codes in `scMock.outbox` by email or SMS. Screens: `CardStep`, `CodeStep`, `PayCard` in `features/checkout`; Account › Preferences › payment codes. Tests: shared 61, mock 66, checkout 15, account 8, rules 6; the Playwright journey pays with the test card and the code in fr, ar, en and de |
| F2-13 | Phase F2 "done when" checks verified again | ✅ Done | 2026-12-30 | npm test (web 227, shared 61, demo-data 32), typecheck, lint ("Translations OK: 491 keys"), Prettier and Playwright 17/17 in Edge pass. Checked in the browser in Arabic at phone size: card form, test card button, code step (masked email, countdown, wrong-code message in the dual form, "Development only" code), booking, account payment codes; card numbers and masked addresses stay left to right on one line |

### D3. Admin panel screen design

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| D3-01 | Back-office shell and menus by role | ✅ Done | 2026-12-30 | Sidebar and top bar components: menu groups by role (super admin: overview, programme, customers, administration; manager: overview, programme, customers, team), cinema switcher for the super admin, fixed cinema name for the manager, language, theme and account controls, in 4 languages and both themes |
| D3-02 | Dashboard and reports | ✅ Done | 2026-12-30 | Dashboard: 5 stat cards, revenue by cinema and per day, top films, popular formats, tonight's occupancy, latest feedback. Reports: date and cinema/film filters, CSV export, totals with refunds apart, revenue per cinema and per film, occupancy by cinema/film/screen/showtime, feedback reasons per screen |
| D3-03 | Cinemas, screens, seat layout editor, price lists | ✅ Done | 2026-12-30 | Cinema list; one cinema with its details, screens and price list; the seat layout editor (standard, couple, aisle and row-label tools, customer view, live capacity, save as a new version, version list) |
| D3-04 | Films and TMDB import | ✅ Done | 2026-12-30 | Film list with translation status; film editor with 4-language tabs (Arabic shows the English fallback), details, genres, people, poster, backdrop and a Published switch (`films.is_published`); TMDB search, preview and import (imported unpublished, age rating chosen by hand) |
| D3-05 | Showtime planner | ✅ Done | 2026-12-30 | Day timeline per screen with cleaning time hatched; new-showtime panel with computed end, a live clash check naming the clashing show (drawn on the timeline) and repeat on chosen weekdays over a date range; one showtime with live seat states, blocking single seats and a named cancel-and-refund confirmation |
| D3-06 | Bookings, staff, feedback inbox, audit log | ✅ Done | 2026-12-30 | Bookings search with a detail panel and cancel with refund (no 3-hour limit for staff); feedback inbox by status with filters, acknowledge/resolve and one internal note (`manager_note`); door staff list with turn off/on, pending invitations and the invitation email; audit log with filters and before/after details |
| D3-07 | Door-staff scanner and results | ✅ Done | 2026-12-30 | Phone scanner, reference lookup and a full-colour result screen for valid (green), already used (amber) and wrong cinema, too early, too late, cancelled and unknown ticket (red), each with icon, title, details and "Scan the next ticket" |
| D3-08 | Layouts, 4 languages, dark and light | ✅ Done | 2026-12-30 | Computer layouts that reflow down to tablet width, scanner at phone size; dashboard in Arabic right to left, bookings in German in the light theme, scan results in Arabic, French and German. Read-through check: text and frame heights estimated, every value traced to its logic, logical CSS (the planner timeline stays left to right on purpose) |
| D3-09 | Prototype published for review | ✅ Done | 2026-12-30 | Design canvas with 31 artboards on 3 pages (back office, door staff, languages and themes), private page https://claude.ai/artifact/CBwp5T2j2VUGBvX4SsHSCh; source in `design/d3-admin/project/` |
| D3-10 | User approval | ✅ Done | 2026-12-30 | The user approved the canvas without changes, with its proposals: staff invitation links last 72 hours (doc 02), time axes stay left to right in every language (doc 06). Stage closed; the canvas is the visual reference for F3 |

### F3. Admin panel (frontend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| F3-01 | Contract + mocks: admin endpoints, check-in, role sessions | ✅ Done | 2026-12-30 | `packages/shared/src/api/admin/*` and `checkin.ts`; demo staff and 38 generated regulars in `packages/demo-data`; the mock back office (`mocks/server/admin`) with roles and cinema scope, saved in `sc-mock-admin`; `scMock.resetAdmin()`, `sampleTicket(kind)`, `tmdb` setting. 18 new handler tests; 338 tests, lint and typecheck pass |
| F3-02 | Shell: sidebar, cinema switcher, menus by role | ✅ Done | 2026-12-30 | `/:lang/admin` loads its own chunk and translations (`admin` namespace); staff sign-in in place, door staff to the scanner, customers and other roles told why; sidebar by role with the new-feedback badge, collapsible to icons (remembered in `sc-admin`) and a drawer under 1024 px; top bar with the cinema switcher or fixed cinema, language, theme, account. Each section shows its heading until its step. 7 shell tests; 345 tests and 17 Playwright journeys pass |
| F3-03 | Dashboard and reports (charts, filters, CSV) | ✅ Done | 2026-12-30 | Dashboard: 5 key figures against the same weekday last week or the 7 days before, revenue by cinema (every cinema only) and per day (14 days, keyboard and screen-reader readable, time left to right), top films, formats, tonight's next showtimes with "Almost full", latest reviews. Reports: period, quick ranges, cinema (the top bar's) and film filters in the address; totals with format shares, revenue per cinema and film, occupancy by cinema/film/screen/showtime, feedback per screen; CSV menu for the 4 reports. Checked in the browser in English, Arabic, dark and light; 5 new page tests, 9 unit tests |
| F3-04 | Cinemas, screens, seat layout editor, price lists | ✅ Done | 2026-12-30 | Cinemas list (search, status filter, "Add a cinema" side panel; a new cinema starts turned off). Cinema page: details form (super admins) or read-only details (managers), screens table with add/edit dialog (unique name, at least one format), price list per format and seat type. Seat layout editor: standard, couple, eraser, labels and numbers tools, drag painting, arrow keys, add row/column, problems named before saving, live capacity, versions with the upcoming showtimes on each, customer view with the real seat map, warning before leaving unsaved changes. Checked in the browser in English and Arabic (grid left to right); 4 page tests, 4 unit tests; Playwright 17/17 |
| F3-05 | Films + TMDB import screen | ✅ Done | 2026-12-30 | Films list (newest release first, search, status, genre and missing-translations filters in the address, 20 a page, languages done per film). Film form for adding and editing: a tab per language with "Empty"/"Incomplete" marks, details, people, publishing, poster/backdrop/trailer links with previews; the first wrong field's tab opens on save. TMDB import: search, details, languages on TMDB, age rating, import unpublished, "already in the catalogue" link; hidden and closed when no TMDB key is set. Checked in the browser in English and Arabic; 5 page tests, 3 unit tests; Playwright 17/17 |
| F3-06 | Showtime planner (timeline, bulk, cancel, block seats, overlap errors) | ✅ Done | 2026-12-30 | Day timeline per screen (one per cinema for "All cinemas"), the day in the address, cleaning hatched, cancelled shows crossed out, a line at the current time. Create form beside the timeline with a live preview block, the screen's next free time, VOSTFR/VF/VO, repeat by weekday up to 5 weeks; clashes named on the page for the day shown and per day by the server. Showtime page: status, figures, live seat map, block and free seats, cancel with refunds. Checked in the browser in English and Arabic, at 1024 and 1440 px; 4 page tests, 12 unit tests; Playwright 17/17 |
| F3-07 | Bookings, staff and invitations, feedback inbox, audit log | ✅ Done | 2026-12-30 | Bookings: one search box (an "SC-" reference or part of an email), date and status filters and the open booking in the address, the showtime page's `?showtime=` as a removable chip, the booking beside the list from 1280 px, cancel with refund after a dialog. Staff: the team (turn off and on), people waiting for a password (send again), the invitation form with a preview of the email; super admins choose the role and cinema. Feedback inbox: status tabs with counts, filters, "Load more", acknowledge, resolve, reopen and an internal note. Audit log (super admins): filters, sentences per action, an expandable Field / Before / After table. Checked in Edge on the dev server (screenshots) in English and Arabic, at 1024 and 1440 px, as a super admin and a manager; 10 page tests, 7 unit tests; Playwright 17/17 |
| F3-08 | Door-staff scanner | ⬜ Pending | — | |
| F3-09 | Playwright tests: manager scope, overlap, layout save, scan results | ⬜ Pending | — | |
| F3-10 | Phase F3 "done when" checks verified | ⬜ Pending | — | |

### B1. Database design (backend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| B1-01 | Docker Compose (PostgreSQL, Mailpit) + `.env.example` with placeholders | ⬜ Pending | — | |
| B1-02 | API skeleton: Express 5, env validation, logging, error format, `/api/health` | ⬜ Pending | — | |
| B1-03 | Drizzle schema for all tables (doc 03) | ⬜ Pending | — | |
| B1-04 | Custom SQL migrations: extensions, overlap constraint, checks, partial indexes | ⬜ Pending | — | |
| B1-05 | Showtime seat-inventory helper | ⬜ Pending | — | |
| B1-06 | Seed from `packages/demo-data` + staff, customers, activity | ⬜ Pending | — | |
| B1-07 | `db:migrate`, `db:seed`, `db:reset`; test database | ⬜ Pending | — | |
| B1-08 | Phase B1 "done when" checks verified | ⬜ Pending | — | |

### B2. Guest (backend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| B2-01 | Catalogue endpoints | ⬜ Pending | — | |
| B2-02 | Signed guest cookie `sc_gid` | ⬜ Pending | — | |
| B2-03 | Seat map endpoint + `checkouts` module (doc 04) | ⬜ Pending | — | |
| B2-04 | Hold sweeper + Socket.IO rooms, events after commit | ⬜ Pending | — | |
| B2-05 | Best-seat algorithm + "Popular this week" | ⬜ Pending | — | |
| B2-06 | Assistant API (guest): tools, cards, limits, fake-client tests | ⬜ Pending | — | |
| B2-07 | Rate limits on holds and assistant | ⬜ Pending | — | |
| B2-08 | Concurrency tests 1–5, 12, 13 | ⬜ Pending | — | Required before B2 is done |
| B2-09 | Guest mocks off; F1 Playwright tests on the real API | ⬜ Pending | — | |
| B2-10 | Phase B2 "done when" checks verified | ⬜ Pending | — | |

### B3. Customer (backend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| B3-01 | Auth API: register, sign in, refresh rotation, sign out, verify, reset | ⬜ Pending | — | |
| B3-02 | pg-boss, `send-email` job, React Email templates (4 languages) | ⬜ Pending | — | |
| B3-03 | Claim, pricing, payment, bookings, QR, ticket email, `.ics` | ⬜ Pending | — | |
| B3-04 | Cancellation + refund; email-verification rule (BR-11) | ⬜ Pending | — | |
| B3-05 | `/me`, genres, ratings, watchlist, feedback, `showtime-ended` job | ⬜ Pending | — | |
| B3-06 | Recommendation engine (scoring, reasons, cache) | ⬜ Pending | — | |
| B3-07 | Customer assistant tools | ⬜ Pending | — | |
| B3-08 | Concurrency tests 6, 7, 9, 10; ownership and token tests | ⬜ Pending | — | |
| B3-09 | Customer mocks off; F2 Playwright tests on the real API | ⬜ Pending | — | |
| B3-10 | Phase B3 "done when" checks verified | ⬜ Pending | — | |

### B4. Admin panel (backend)

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| B4-01 | `requireRole`, cinema scope, audit-log writes | ⬜ Pending | — | |
| B4-02 | Cinemas, screens, layout versions, prices | ⬜ Pending | — | |
| B4-03 | Films + TMDB import | ⬜ Pending | — | Needs `TMDB_API_KEY` to test the real import |
| B4-04 | Showtimes: create, bulk, cancel (+ job), block seats | ⬜ Pending | — | |
| B4-05 | Admin bookings, staff invitations, feedback, audit log | ⬜ Pending | — | |
| B4-06 | Reports + CSV export | ⬜ Pending | — | |
| B4-07 | Check-in endpoints + concurrency test 8 | ⬜ Pending | — | |
| B4-08 | Admin mocks off; F3 Playwright tests on the real API | ⬜ Pending | — | |
| B4-09 | Phase B4 "done when" checks verified | ⬜ Pending | — | |

### R. Release

| ID | Task | Status | Last Updated | Notes |
|---|---|---|---|---|
| R-01 | Dockerfiles, `docker compose --profile app up`, CSP | ⬜ Pending | — | |
| R-02 | Mocks off by default | ⬜ Pending | — | |
| R-03 | Accessibility pass | ⬜ Pending | — | |
| R-04 | Performance pass | ⬜ Pending | — | |
| R-05 | Security review + dependency audit | ⬜ Pending | — | |
| R-06 | Assistant evaluation in 4 languages | ⬜ Pending | — | Needs the user's `AI_MODEL`, `AI_BASE_URL`, `AI_API_KEY` |
| R-07 | Full end-to-end suite, README, demo script | ⬜ Pending | — | |
| R-08 | Phase R "done when" checks verified | ⬜ Pending | — | |

## 2. Changelog

Newest first.

| Date | What changed | Why | Files |
|---|---|---|---|
| 2026-12-30 | F3-07: the bookings page (search, booking details, cancel with refund), the staff page (team, invitations waiting for a password, the invitation form and its email preview), the screening-feedback inbox and the audit log, replacing the last placeholder pages. Back-office dates say "Today" and "Yesterday" in lists. Mock fixes to match the contract: price changes in the audit log use the field code `price.<format>.<seat type>` (they used "3D standard"), and a review gives the customer's first name and initial ("Yasmine T.", it gave the full name). Decisions within the approved design: the booking search finds a reference or an email, not a film (docs/01 AD-07 names only those); the date is empty by default so a search finds any booking; cancelling asks in the shared dialog rather than an inline box; the invitation asks for the first and last name separately, as the contract does, and says "Valid until …" rather than "Valid for 72 hours"; the feedback period is empty by default (the design filled in the last 7 days) so older new reviews aren't hidden; the cinema filter of the inbox and the audit log is the top bar's choice, as in reports; only audit entries that changed fields can be opened. The cancel message shows as soon as the booking is cancelled, and the lists refresh after it. Doc 06 v1.13 | Phase F3: the bookings and administration screens of the approved D3 design (docs/01 AD-07, AD-08, AD-09, AD-11) | `apps/web/src/features/admin/{bookings,staff,feedback,audit}/**`, `apps/web/src/features/admin/shell/StateChip.tsx`, `apps/web/src/features/admin/{bookings.test.tsx,team.test.tsx,format.ts,format.test.ts,pages.ts,routes.tsx}`, `apps/web/src/features/admin/showtimes/queries.ts`, `apps/web/src/features/admin/SectionPage.tsx` (removed), `apps/web/src/mocks/server/admin/AdminMock.ts`, `apps/web/src/i18n/locales/admin/*.json`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-06: the showtime planner (day timeline, create form with repeat and clash messages) and the showtime page (figures, live seat map, blocking seats, cancelling with refunds). The customers' seat map and legend take options so the back office reuses them (which seats can be clicked, seat labels, which legend items). `tunisLocalToUtc` moved from the demo data to the shared package, for the planner's times. Mock fix: cancelling a showtime now also frees the seats the simulated visitors hold, as docs/04 §10 says (only checkouts were released). Decisions within the approved design: the create form doesn't cover the page and its date follows the day shown; the create button stays clickable and a clash moves the focus to the start time (the design greyed it out); "See its bookings" opens `bookings?showtime=<id>` for F3-07. Doc 06 v1.12 | Phase F3: the programme screens of the approved D3 design (docs/01 AD-06, BR-06, BR-07, docs/04 §10) | `apps/web/src/features/admin/showtimes/**`, `apps/web/src/features/admin/{showtimes.test.tsx,pages.ts,routes.tsx,queries.ts}`, `apps/web/src/features/booking/{SeatMap.tsx,SeatLegend.tsx}`, `apps/web/src/mocks/server/MockServer.ts`, `apps/web/src/i18n/locales/admin/*.json`, `packages/shared/src/dates.ts`, `packages/demo-data/src/time.ts`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-05: the films list, the film form (add and edit) and the TMDB import screen. A shared pager for long back-office lists. The mock's film list now sorts newest release first, as the contract says (it sorted by title). Back-office table scroll boxes are positioned, so hidden screen-reader text in a scrolled-away column no longer widens the page in Arabic. As the contract decided, the poster and backdrop are links typed into the form rather than the design's upload buttons; the form also asks for the year and original language, which the contract needs. Doc 06 v1.11 (films pages and TMDB import) | Phase F3: the catalogue screens of the approved D3 design (docs/01 AD-04) | `apps/web/src/features/admin/films/**`, `apps/web/src/features/admin/{films.test.tsx,pages.ts,routes.tsx}`, `apps/web/src/features/admin/shell/{Pagination.tsx,table.ts}`, `apps/web/src/mocks/server/admin/AdminMock.ts`, `apps/web/src/i18n/locales/admin/*.json`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-04: the cinemas list, the cinema page (details, screens, price list) and the seat layout editor with its customer view. The seat map takes the prices as an optional prop, so the editor shows it without prices. Shared admin pieces: breadcrumbs on the page header, form rules, an admin path helper. Back-office pages no longer widen past the window when a table is wide. A new cinema starts turned off; the labels tool also edits seat numbers (AD-03); the price list needs a standard and a couple price for each format. Doc 06 v1.10 (cinema pages and the seat layout editor) | Phase F3: the programme screens of the approved D3 design (docs/01 AD-01 to AD-05) | `apps/web/src/features/admin/cinemas/**`, `apps/web/src/features/admin/{cinemas.test.tsx,form.ts,paths.ts,pages.ts,routes.tsx}`, `apps/web/src/features/admin/shell/AdminPage.tsx`, `apps/web/src/features/booking/{SeatMap,SeatsPage}.tsx`, `apps/web/src/components/Icon.tsx`, `apps/web/src/i18n/locales/{,admin/}*.json`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-03: the dashboard and reports pages, built on the report endpoints and the planner and feedback lists. Shared back-office pieces: panels, tables, stat cards, bar lists, a per-day column chart, occupancy meters, and a "time ago" formatter. Each back-office page now loads as its own chunk. The reports page adds each format's share to the tickets total (RP-03 with the filters), and its single "Export CSV" button became a menu of the four reports. Doc 06 v1.9 (what the dashboard compares, the reports filters and exports) | Phase F3: the overview and reporting screens of the approved D3 design (docs/01 §5.11) | `apps/web/src/features/admin/{dashboard,reports,charts}/*`, `apps/web/src/features/admin/{format.ts,pages.ts,routes.tsx,queries.ts,scopeName.ts}`, `apps/web/src/features/admin/shell/{Panel.tsx,Loaded.tsx,table.ts}`, `apps/web/src/features/admin/{dashboard,reports}.test.tsx`, `apps/web/src/lib/format{,.test}.ts`, `apps/web/src/components/Icon.tsx`, `apps/web/src/i18n/locales/admin/*.json`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-02: the back-office shell. The customer site moved into its own layout under `/:lang`, so the back office has its own frame; the back office and its translations load only when opened; sign-in in place for staff (no "Create an account"), door staff sent to the scanner, customers and managers told when a page isn't for them; the sidebar by role (new-feedback badge, collapsible to icons, drawer on tablets) and the top bar (cinema switcher or fixed cinema, language, theme, account); every section route with its heading. Signing out also forgets back-office data. The translation check covers the back office's set. Page tests wait up to 8 s and Playwright up to 10 s, since the suites slowed past the defaults beside the dev server. Doc 02 v1.14 (routes, `sc-admin`), doc 06 v1.8 (admin translations, sidebar behaviour) | Phase F3: the frame every admin screen sits in, matching the approved D3 sidebar and top bar | `apps/web/src/app/{LanguageLayout.tsx,SiteLayout.tsx,PageLoading.tsx,router.tsx,pages.ts}`, `apps/web/src/features/admin/**`, `apps/web/src/features/auth/{authContext.ts,AuthProvider.tsx,AuthPages.tsx}`, `apps/web/src/components/Icon.tsx`, `apps/web/src/i18n/locales/admin/*.json`, `apps/web/scripts/check-translations.mjs`, `apps/web/src/test/app.tsx`, `apps/web/{vite.config.ts,playwright.config.ts}`, `docs/02-architecture.md`, `docs/06-design-system.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F3-01: the back-office and check-in contract (cinemas, screens, layout versions, prices, films and the TMDB import, the planner, bulk and cancelled showtimes, blocked seats, bookings, feedback, staff and invitations, reports with CSV, audit log, scan and lookup), new error codes `FILM_EXISTS` and `INVITE_ACCEPTED` with overlap details, `/me` with the role and cinema; demo staff (`staff.ts`) and 38 generated regulars with four weeks of bookings and feedback (`regulars.ts`); the mock back office with roles and cinema scope, its handlers, dev controls and tests. Staff can't use the customer-only endpoints. Generated showtimes and regulars are cached per day, so the mock starts in about 80 ms instead of 320. Doc 01 v1.4 (demo people), doc 02 v1.13 (codes, roles, invitations on the reset page, exact back-office endpoints with nothing deleted, links instead of uploads, mock back office), README (demo staff, controls) | Phase F3 builds the admin screens against the mock API; the contract comes before the screens | `packages/shared/src/{errors.ts,constants.ts,api/auth.ts,api/index.ts,api/checkin.ts,api/admin/*}`, `packages/demo-data/src/{staff.ts,regulars.ts,customers.ts,showtimes.ts,time.ts,index.ts}`, `apps/web/src/mocks/{controls.ts,handlers/{admin.ts,admin.test.ts,customer.ts,guest.ts,index.ts,handlers.test.ts},server/{MockServer.ts,accounts.ts,catalogue.ts,customers.ts,inventory.ts,admin/*}}`, `apps/web/src/lib/api.test.ts`, `docs/01-product-requirements.md`, `docs/02-architecture.md`, `README.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | D3-10: the user approved the admin panel design without changes, with its proposals; stage D3 closed; the "waiting for approval" notes in docs 02 and 06 now say approved | It's now the visual reference for phase F3 | `docs/02-architecture.md`, `docs/06-design-system.md`, `design/README.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | D3-01 to D3-09: the admin panel screens drawn on a private design canvas (https://claude.ai/artifact/CBwp5T2j2VUGBvX4SsHSCh): back office for both roles, door-staff scanner and results, and language and theme artboards; source kept in `design/d3-admin/project/`. Doc 07 v2.3 says D3 uses a design canvas instead of a review bar; proposals waiting for approval: staff invitation links last 72 hours (doc 02 v1.12) and time axes stay left to right in every language (doc 06 v1.7) | Stage D3: the user approves the admin screens before F3 is built | `design/d3-admin/**`, `design/README.md`, `docs/02-architecture.md`, `docs/06-design-system.md`, `docs/07-implementation-plan.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | F2-12 and F2-13: card payment built against the mock API: the contract's two payment steps and code endpoint, card and code rules, the profile's mobile number and code channel; the mock's challenges and messages; the card form, code step and account payment codes; tests and the Playwright journey with a code. docs/04 says a resent code also extends a short hold (BR-18 already said "when a code is sent"); README lists the test cards. F2 closed again | The approved D2 design (D2-13) | `packages/shared/src/{payment.ts,payment.test.ts,constants.ts,enums.ts,errors.ts,index.ts}`, `packages/shared/src/api/{checkouts.ts,auth.ts,account.ts,customer.test.ts}`, `apps/web/src/mocks/{controls.ts,server/MockServer.ts,server/accounts.ts,handlers/customer.ts,handlers/customer.test.ts}`, `apps/web/src/features/checkout/{PayCard.tsx,CardStep.tsx,CodeStep.tsx,card.ts,card.test.ts,payment.test.tsx}`, `apps/web/src/features/account/{AccountPage.tsx,phone.ts,account.test.tsx}`, `apps/web/src/components/Icon.tsx`, `apps/web/src/lib/api.test.ts`, `apps/web/src/i18n/locales/*.json`, `apps/web/e2e/customer.spec.ts`, `docs/04-booking-and-seat-holds.md`, `README.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | D2-13: the user approved the card payment design and its proposals; D2 closed again; the "waiting for approval" notes in docs 01, 02, 03, 04 and 06 now say approved | D2 steps | `docs/01-product-requirements.md`, `docs/02-architecture.md`, `docs/03-data-model.md`, `docs/04-booking-and-seat-holds.md`, `docs/06-design-system.md`, `design/README.md`, `PROJECT_STATUS.md` |
| 2026-12-30 | D2-12: card payment with test cards and a confirmation code by email or SMS designed in the D2 prototype; the docs describe it as proposals (doc 01 v1.3: P-03, P-07, A-07, BR-18; doc 02 v1.11: two payment endpoints and a code endpoint, new error codes, `SMS_*` and `PAYMENT_CODE_SECRET`, `send-sms`; doc 03 v1.2: `users.phone`, `users.payment_code_channel`, `payment_challenges`, card brand and last 4 on `payments`, `checkouts.hold_extended_at`; doc 04 v1.2: §9 in two steps, edge cases, tests 14 and 15; doc 06 v1.6; doc 07 v2.2). D2 and F2 reopened (D2-13, F2-12, F2-13) | The user asked for a card form and a code sent by email or SMS following the customer's preference; they chose the account page for the number, a fake SMS sender until a provider is picked, and the prototype first | `docs/01-product-requirements.md`, `docs/02-architecture.md`, `docs/03-data-model.md`, `docs/04-booking-and-seat-holds.md`, `docs/06-design-system.md`, `docs/07-implementation-plan.md`, `design/d2-customer/{app.js,i18n-customer.js,index.html,styles.css}`, `PROJECT_STATUS.md` |
| 2026-12-30 | README: two tabs or two browsers don't see each other's seat holds in the mock; shared live holds come with the real API in B2 | The user held the same seats from two browsers; the mock keeps holds per tab by design (docs/07 B2 "done when"), so the user chose to leave it for B2 | `README.md` |
| 2026-12-29 | F2-10 and F2-11: the Playwright customer journey in the four languages; F2 closed. Two fixes found on the way: the assistant conversation now restarts on sign-in and sign-out (docs/05 §B1 asked for it, the frontend didn't do it yet), and the mock's "Find 3 seats" now tries each showtime it just suggested instead of only the first (late in the evening the first was nearly full and the reply said nothing was found) | F2 steps; docs/05 §B1 | `apps/web/e2e/customer.spec.ts`, `apps/web/src/features/assistant/{chat.ts,useAssistantChat.ts,assistant.test.tsx}`, `apps/web/src/mocks/server/assistant.ts`, `PROJECT_STATUS.md` |
| 2026-12-29 | F2-06 to F2-09: account page, watchlist (film page button, film card tag, watchlist page), personal recommendations with reasons on home, "You might also like" on film pages, rating from the film page, and the assistant's signed-in extras. New shared pieces: `ReasonLine`/`reasonText`, `useWatchlist`, `ConfirmFormDialog`, `useFormAlert` (moved out of the auth forms), a filled bookmark icon | F2 steps | `apps/web/src/features/{account,engagement,recommendations,assistant}/**`, `apps/web/src/features/browse/{HomePage,FilmPage,FilmCard,queries}.ts(x)`, `apps/web/src/features/auth/{AuthForms,useFormAlert}.tsx`, `apps/web/src/components/{Dialog,Icon}.tsx`, `apps/web/src/app/{pages.ts,router.tsx}`, `apps/web/src/i18n/locales/*.json`, `PROJECT_STATUS.md` |
| 2026-12-29 | F2-05 and part of F2-07: My tickets (tabs, rows, empty states), ticket page with cancellation behind a confirmation, rating and screening-feedback sheets. New shared pieces: a text area with a character counter, a danger badge and a destructive confirm dialog. 9 tests | F2 steps | `apps/web/src/features/tickets/{TicketsPage,TicketPage,PastActions,tickets.test}.tsx`, `apps/web/src/features/engagement/**`, `apps/web/src/components/{Field,Badge,Dialog}.tsx`, `apps/web/src/app/{pages.ts,router.tsx}`, `apps/web/src/i18n/locales/*.json`, `PROJECT_STATUS.md` |
| 2026-12-29 | F2-03 and F2-04 payment and confirmation: hold claim after sign-in, pay card with idempotency keys and the five payment errors, confirmation page with the e-ticket QR, calendar download, cancellation rule and genres question. `qrcode` 1.5.4 added (doc 02 v1.10 pins it and adds the confirmation route). The mock's customer reset also ends holds and payment problems | F2 steps | `apps/web/src/features/{checkout,tickets,booking}/**`, `apps/web/src/features/auth/{ResendButton,AuthPages,VerifyBanner}.tsx`, `apps/web/src/app/{pages.ts,router.tsx}`, `apps/web/src/i18n/locales/*.json`, `apps/web/src/mocks/server/MockServer.ts`, `apps/web/package.json`, `package-lock.json`, `docs/02-architecture.md`, `README.md` |
| 2026-12-29 | F2-02 sign-in and account access: in-memory session with silent refresh, one refresh-and-retry in the API client, real sign-in and register in the sheet with forgot password inside it, account pages (sign in, register, forgot, reset, verify), sign-in gate, email banner, account menu, D2 icons, theme and language saved to the profile. The F1 "accounts open in the next phase" notice is gone. Doc 02 v1.10 adds the account routes and the refresh rule | F2 step | `apps/web/src/{lib/{api,session}.ts, features/auth/**, app/{App,Header,MobileMenu,AccountMenu}.tsx, app/{account,language,pages,preferences}.ts, app/router.tsx, components/{Icon,Menu}.tsx, i18n/locales/*.json, test/app.tsx}`, `docs/02-architecture.md` |
| 2026-12-29 | F2-01 mocks: the mock API answers the customer area (sessions with refresh and CSRF header, email links, account, claim and payment in the order of doc 04 §9, bookings, cancellation, calendar file, ratings, watchlist, feedback, personal recommendations, similar films, the signed-in assistant). Customers are saved in `localStorage`; demo customers live in `packages/demo-data`; new dev controls `scMock.nextPayment`, `expireSession`, `resetCustomers`, `outbox`. A slow seat-map test gets a longer timeout. Doc 02 §8.3 and the README describe the saved customers, demo accounts and controls | F2 step | `apps/web/src/mocks/**`, `packages/demo-data/src/{customers.ts, index.ts, demo-data.test.ts}`, `apps/web/src/features/booking/seats.test.tsx`, `docs/02-architecture.md`, `README.md` |
| 2026-12-29 | F2-01 contract: auth, account, engagement, bookings, claim and pay, similar films, assistant booking cards, error codes `INVALID_CREDENTIALS`, `LINK_INVALID`, `FEEDBACK_CLOSED` (doc 02 v1.9) | F2 step | `packages/shared/src/**`, `docs/02-architecture.md` |
| 2026-12-29 | D2 approved (D2-11). Its proposals are recorded: link lifetimes, `EMAIL_TAKEN` and `ACCOUNT_HAS_UPCOMING_BOOKINGS` (doc 02 v1.8), account deletion rule (doc 01 v1.2), "You might also like" for guests and the assistant restarting on sign-in and sign-out (doc 05 v1.2), the account menu, sign-in sheet, payment errors, My tickets and Watchlist screens (doc 06 v1.5) | The user approved D2 | `docs/01..06`, `design/README.md`, `PROJECT_STATUS.md` |
| 2026-12-29 | D2-01 modified: a "Prototype" note on the sign-in and create-account forms says any email and password work, and that signing in gives a returning customer and creating an account a new one; the review page is updated | The user asked how to test booking and payment without demo credentials | `design/d2-customer/{app.js, styles.css}`, `design/README.md` |
| 2026-12-29 | D2-10: the D2 prototype is a private claude.ai page for the user's review; session 6 summary | D2 steps, status | `PROJECT_STATUS.md`, `design/README.md` |
| 2026-12-29 | D2-08 and D2-09: the signed-in assistant (greeting by first name, my bookings, personal recommendations, 50 messages a day) and the phone, language and theme sweep of every D2 screen | D2 steps | `design/d2-customer/{app.js, i18n-customer.js, index.html}` |
| 2026-12-29 | D2-05, D2-06 and D2-07: account page, watchlist (film-page toggle, badges, Watchlist page), recommendations with reasons on the home page, "You might also like" on the film page | D2 steps | `design/d2-customer/{app.js, i18n-customer.js, index.html, styles.css}` |
| 2026-12-29 | D2-04 and part of D2-06: My tickets (Upcoming and Past tabs), the ticket page in its four states, the cancel dialog, the film rating sheet and the screening feedback sheet; review-bar shortcuts to each | D2 steps | `design/d2-customer/{app.js, i18n-customer.js, index.html, styles.css}` |
| 2026-12-29 | D2-02 and D2-03: payment card with its five error states and a development-only decline switch; confirmation page with the e-ticket, add to calendar, the cancellation rule and the favourite-genres prompt; review-bar scenarios for each payment outcome | D2 steps | `design/d2-customer/{app.js, i18n-customer.js, index.html, styles.css}` |
| 2026-12-29 | D2-01: the D2 prototype starts from a copy of D1; sign-in, create account, forgot and reset password, email confirmation pages; account menu; Visitor switch in the review bar. `design/serve.js` uses ES module syntax, because the root `package.json` (phase 0) makes `.js` files modules | Start of D2 | `design/d2-customer/**`, `design/serve.js`, `design/README.md` |
| 2026-12-29 | F1-09: phase F1 verified; a 360 px journey per language and theme added to the Playwright tests; phase F1 marked done | F1's "done when" | `apps/web/e2e/guest.spec.ts`, `PROJECT_STATUS.md` |
| 2026-12-29 | F1-08: Playwright journeys for the guest workflow; the e2e TypeScript setup knows browser types for code run in the page | Done-when of F1 needs them | `apps/web/e2e/guest.spec.ts`, `apps/web/tsconfig.node.json` |
| 2026-12-29 | F1-07: the assistant button and panel with cards, chips and the daily limit; seats chosen in the assistant are held by the seat map on arrival; the seat map's bar height is shared as `--bottom-bar` (toasts and the assistant button sit above it); an `ActionChip` for one-off suggestions; doc 05 v1.1, doc 02 v1.7 (`sc-assistant` in session storage) | The guest can ask the assistant and act on its cards | `apps/web/src/features/assistant/**`, `apps/web/src/features/booking/{SeatsPage.tsx,useSeatHold.ts,handoff.ts}`, `apps/web/src/components/{bottomBar.ts,Chip.tsx,Toast.tsx}`, `apps/web/src/app/LanguageLayout.tsx`, `apps/web/src/styles/index.css`, `apps/web/src/i18n/locales/*.json`, `docs/05-smart-features.md`, `docs/02-architecture.md` |
| 2026-12-29 | F1-06: the checkout page and the sign-in / register sheet (one sheet for the app, opened by the checkout, the header and the phone menu); the account form rules in the shared contract; the `Sheet` component can send focus elsewhere on closing; doc 01 v1.1 (terms of use on the register form), doc 02 v1.6 (password 8–128 characters, email spelling, where the rules live), doc 06 v1.4 (sign-in at checkout) | The guest reaches checkout and is asked to sign in, with the seats kept | `apps/web/src/features/checkout/**`, `apps/web/src/features/auth/**`, `apps/web/src/app/{Header,MobileMenu,LanguageLayout,pages,router}.tsx`, `apps/web/src/components/Sheet.tsx`, `apps/web/src/i18n/locales/*.json`, `packages/shared/src/api/{auth,index,api.test}.ts`, `docs/01-product-requirements.md`, `docs/02-architecture.md`, `docs/06-design-system.md` |
| 2026-12-29 | F1-05: the seat map with live holds, the hold countdown and warnings on every page (`HoldProvider`), the header hold reminder, toasts lifted above the booking bar (`--toast-offset`), tests get the mock's real-time client; doc 04 v1.1 (when the page releases a hold, how "Best available" moves one), doc 06 v1.3 (hold reminder in the header) | The guest can pick seats and hold them for 8 minutes | `apps/web/src/features/booking/**`, `apps/web/src/app/{Header,LanguageLayout,pages,router}.tsx`, `apps/web/src/components/toastOffset.ts`, `apps/web/src/styles/index.css`, `apps/web/src/i18n/locales/*.json`, `apps/web/src/test/app.tsx`, `docs/04-booking-and-seat-holds.md`, `docs/06-design-system.md` |
| 2026-12-28 | F1-04: home, film list, film page, cinema list and cinema page against the mock API; the API client sends the interface language; page chunks, scroll restoration and page titles; the mock worker no longer logs each request; the phase 0 API status placeholder and its texts are gone; doc 02 v1.5 (remembered cinema, shared day and search helpers), doc 06 v1.2 (the trailer opens its page instead of a dialog) | The guest can browse films and cinemas and pick a showtime | `apps/web/src/features/browse/**`, `apps/web/src/app/{router,pages,LanguageLayout,preferences,documentTitle}.*`, `apps/web/src/lib/{api,format}.ts`, `apps/web/src/components/layout.ts`, `apps/web/src/test/app.tsx`, `apps/web/src/i18n/locales/*.json`, `apps/web/src/mocks/{browser.ts,server/*}`, `apps/web/e2e/smoke.spec.ts`, `packages/shared/src/{dates,text,index}.ts`, `packages/demo-data/src/time.ts`, `docs/02-architecture.md`, `docs/06-design-system.md` |
| 2026-12-28 | F1-03: header and footer with the language menu, theme button and phone menu; remembered language and theme; the translation check (`npm run check:i18n`, part of `npm run lint`); overlays stop their opening animation when closing so Radix unmounts them at once; doc 02 v1.4 | Every page of F1 sits in this layout, in 4 languages | `apps/web/src/app/**`, `apps/web/public/boot.js`, `apps/web/scripts/check-translations.mjs`, `apps/web/src/i18n/**`, `apps/web/src/components/{Tooltip,Menu,Dialog,Sheet,overlay}.*`, `apps/web/index.html`, `package.json`, `apps/web/package.json`, `eslint.config.js`, `README.md`, `docs/02-architecture.md` |
| 2026-12-28 | F1-02: design tokens for both themes, self-hosted fonts, logo files and the base components on Radix UI; `/media` is proxied to the API like `/api`; doc 06 v1.1 gives the token names used in code (`--color-muted`, `--color-border-strong`, `--color-hover`, `--color-logo`, `--color-seat-*`), doc 02 pins radix-ui and the font packages | The pages of F1-04 to F1-07 are built from these components | `apps/web/src/styles/index.css`, `apps/web/src/components/**`, `apps/web/src/lib/format.ts`, `apps/web/src/i18n/locales/*.json`, `apps/web/public/favicon.svg`, `apps/web/index.html`, `apps/web/vite.config.ts`, `apps/web/package.json`, `docs/06-design-system.md`, `docs/02-architecture.md` |
| 2026-12-28 | F1-01: the guest API contract and the mock API that answers it in the browser (catalogue, seat maps, holds, popular films, assistant, generated film artwork, development controls); docs 02 and 03 gain cities, `films.year`, the cinema schedule endpoint, error `details`, language and media rules | Phase F1 builds its screens against this contract; the backend (B2) must follow the same one | `packages/shared/src/**`, `packages/demo-data/src/{cities,artwork,cinemas,types,index}.ts`, `apps/web/src/mocks/**`, `docs/02-architecture.md`, `docs/03-data-model.md`, `README.md` |
| 2026-12-27 | Phase 0 built on branch `develop_frontend_v1`, one commit per step: workspaces, strict TypeScript, ESLint/Prettier/Vitest, shared contract, demo data, web skeleton, MSW mock layer, scripts and Playwright smoke tests; doc 02 records the pinned versions (TypeScript 6.0.3), the error code names, the root `.env` and the mock settings | The user asked to start phase 0 on its own branch with regular commits | `package.json`, `tsconfig.base.json`, `eslint.config.js`, `.env.example`, `README.md`, `apps/web/**`, `apps/api/**`, `packages/shared/**`, `packages/demo-data/**`, `docs/02-architecture.md`, `.claude/launch.json` |
| 2026-12-27 | Created the Git repository: `main` with the docs, project rules and approved designs; branch `develop_frontend_v1` for the frontend | The user asked for a repository with the project structure on `main` and a frontend branch | `.gitignore`, `.gitattributes` |
| 2026-12-27 | Stage D1 closed: the user approved the guest-screens prototype without changes | It's now the visual reference for phase F1 | `PROJECT_STATUS.md`, `design/README.md` |
| 2026-12-27 | Built the D1 guest-screens clickable prototype (review bar with screens and scenarios) and a local preview server; saved it as a private claude.ai page | Stage D1: the user approves the guest screens before F1 is built | `design/d1-guest/*`, `design/serve.js`, `design/README.md`, `.claude/launch.json` |
| 2026-12-27 | Added the screen-design stages D1, D2 and D3 before each frontend phase | The user asked to design and approve each workflow's screens before they're built | `docs/07-implementation-plan.md`, `PROJECT_STATUS.md`, `CLAUDE.md` |
| 2026-12-27 | Created this status file; added its rules to `CLAUDE.md` | A single source of truth for progress, kept up to date every session | `PROJECT_STATUS.md`, `CLAUDE.md` |
| 2026-12-27 | Reordered the implementation plan: phase 0 → frontend (F1–F3) → backend (B1–B4) → release; added the MSW mock API, shared contract and `packages/demo-data` | The user asked for frontend first, then backend, each in guest → customer → admin order | `docs/07-implementation-plan.md`, `docs/02-architecture.md`, `docs/04-booking-and-seat-holds.md`, `docs/06-design-system.md`, `CLAUDE.md` |
| 2026-12-25 | Wrote the planning documents and project rules | Planning rounds finished; requirements, architecture and design agreed | `docs/01`–`docs/07`, `CLAUDE.md` |

## 3. Session summaries

### Session 9 (2026-12-30)

- **Work completed:**
  - F3, the admin panel frontend, built one step at a time at the user's request against the mock API, each step with its tests, a browser check in English and Arabic, and its own commit: the contract and mock API (F3-01), the back-office shell (F3-02), the dashboard and reports (F3-03), cinemas, screens, the seat layout editor and price lists (F3-04), films and the TMDB import (F3-05), the showtime planner and showtime page (F3-06), and bookings, staff, the screening-feedback inbox and the audit log (F3-07)
- **Key decisions:**
  - the screens follow the approved D3 canvas; where the contract or docs differ from the drawing, the contract wins and the difference is written in the step's changelog entry and in doc 06 (now v1.13)
  - mock behaviour was corrected wherever it didn't match the contract (film order, held seats freed when a showtime is cancelled, audit price field codes, the customer's short name on reviews)
- **Open issues:**
  - seat holds aren't shared between tabs or browsers until B2 (by design for the mock)
  - the demo audit log starts with only three entries; it fills as the demo is used
  - the user's own `.gitignore` change is left uncommitted; `develop_frontend_v1` isn't merged into `main`; no remote
- **Next steps:** F3-08, the door-staff scanner, then the F3 Playwright tests (F3-09) and the "done when" checks (F3-10).

### Session 8 (2026-12-30)

- **Work completed:**
  - looked into the user's report that two browsers could hold the same seats: each tab runs its own mock, so holds aren't shared until the real API (B2); the user chose to leave it for B2, and the README now says so
  - designed card payment with a confirmation code in the D2 prototype (D2-12) and wrote it into docs 01, 02, 03, 04, 06 and 07; updated the private D2 page
  - the user approved it (D2-13); built it in F2 against the mock API with tests and the Playwright journey (F2-12) and verified F2 again (F2-13)
  - started D3 at the user's request with a design canvas (D3-01 to D3-09): 31 artboards for the back office (super admin and the Pathé Azur City manager), the door-staff scanner with its seven results, and Arabic, French, German and light-theme versions; read through for text fit, frame heights, logic and logical CSS, and matched against the data model; the user approved it without changes (D3-10)
- **Key decisions:**
  - from the user: the mobile number and the email/SMS choice live in the account preferences (email by default); SMS uses a fake sender until a provider is chosen (`SMS_*` placeholders, Mailpit in development, the code in a "Development only" notice with the mock); the change is designed and approved before it's built
  - proposals approved with the prototype: only test card numbers accepted (in the browser and on the server); the card number and security code never stored or logged; 6-digit codes valid 5 minutes, 3 wrong tries, a new code every 30 s and 3 per card entry; a declined card is refused before any code is sent; the hold is extended to 2 minutes once if less is left when the code goes out
  - in the build: the "Development only" code is read from the mock's outbox (`scMock`), so the contract carries no code; a resent code extends a short hold too (BR-18); the demo customers keep codes by email, and SMS is tried by adding a number in the account
  - D3: drawn on a design canvas, so languages and themes are shown as their own artboards rather than with a review bar (doc 07); screens follow the data model as it stands (one internal note per feedback, no reason on blocked seats, the film's Published switch); proposals for the user: invitation links last 72 hours, and the planner timeline and revenue-per-day chart stay left to right in Arabic
- **Open issues:**
  - seat holds aren't shared between tabs or browsers until B2 (by design for the mock)
  - the user's own `.gitignore` change is left uncommitted; `develop_frontend_v1` isn't merged into `main`; no remote
- **Next steps:** F3, the admin panel frontend: the admin and check-in contract and mocks first, then the screens built to match the approved D3 canvas.

### Session 7 (2026-12-29)

- **Work completed:**
  - built phase F2, the customer workflow frontend, on `develop_frontend_v1` against the mock API, following the approved D2 prototype, with a commit per step: the customer API contract and its mocks (F2-01); sign-in, registration, email confirmation, password reset and the checkout sheet (F2-02); payment with its errors and the confirmation page with the e-ticket (F2-03, F2-04); My tickets, the ticket page and cancellation (F2-05); the account page (F2-06); ratings, screening feedback and the watchlist (F2-07); recommendations with reasons and "You might also like" (F2-08); the signed-in assistant (F2-09)
  - the Playwright customer journey (guest → register at checkout → pay → ticket → cancel) in fr, ar, en and de (F2-10) and the F2 "done when" checks (F2-11)
- **Key decisions:**
  - the Playwright journey reads its labels from the translation files, so one test proves each language end to end
  - the stored assistant conversation records whose it is (an account id or `guest`); it restarts when that changes and survives a reload
  - unit tests that depend on the time of day pin the mock clock (15:00 Tunis time)
- **Open issues:**
  - the user's own `.gitignore` change is left uncommitted
  - `develop_frontend_v1` isn't merged into `main` and the repository has no remote
  - carried over: the main script size (revisit at release), Playwright runs in Edge, and the defaults marked `*` in doc 01 still haven't been reviewed by the user
- **Next steps:** D3, the admin panel screen design: a clickable prototype of the back-office shell and menus by role, dashboard and reports, cinemas and screens with the seat layout editor and price lists, films and TMDB import, the showtime planner, bookings, staff, the feedback inbox and audit log, and the door-staff scanner, for the user to approve before F3.

### Session 6 (2026-12-29)

- **Work completed:**
  - designed D2, the customer screens, in `design/d2-customer/` (built on the approved D1 prototype) with a commit per step: sign-in, registration, email confirmation and password reset (D2-01); payment and its errors (D2-02); the confirmation and e-ticket with its QR code (D2-03); My tickets, the ticket page and cancellation (D2-04); the account page (D2-05); ratings, screening feedback and the watchlist (D2-06); recommendations with reasons (D2-07); the signed-in assistant (D2-08)
  - the review bar gained a visitor switch (guest, new customer Karim, returning customer Yasmine with seven bookings in every state), "Go to" entries for every D2 screen and scenarios for each payment error and a wrong current password
  - swept every D2 screen on phone and computer in fr, ar, en and de (D2-09) and created the private page for review (D2-10)
- **Key decisions (proposals, waiting for the user's approval with the prototype):**
  - a password reset link is valid for 60 minutes and an email confirmation link for 24 hours (to record in doc 02 §5.4 once approved)
  - an account can't be deleted while it has upcoming bookings; the customer cancels them or waits until after the show
  - cancelled bookings are listed in the Past tab of My tickets, with who cancelled and the refund
  - the account menu sits in the header (initials button) with My tickets, Watchlist, Account and Sign out
  - the full-page sign-in and registration link to each other; the checkout sheet keeps its two tabs, and "Forgot password?" works inside the sheet without losing the hold
  - registering with an email that already has an account says so and offers to sign in
  - after a first booking without email confirmation, the next payment asks for it with "Resend email" and "I've confirmed it"
  - the price-change error shows the old total struck through next to the new one
  - the "simulate a declined payment" switch shows on the payment card when `PAYMENT_SIMULATE_FAILURES` is on
  - "You might also like" on the film page is shown to guests too (film-to-film similarity needs no history)
  - the assistant conversation restarts on sign-in and sign-out, so one person's bookings never show to the next
- **Open issues:**
  - D2 waits for the user's approval (D2-11); F2 starts after it
  - the user's own `.gitignore` change is left uncommitted
  - `develop_frontend_v1` isn't merged into `main` and the repository has no remote; the approved D2 prototype goes to `main` only when the user asks
  - carried over: the main script size (revisit at release), Playwright runs in Edge, and the defaults marked `*` in doc 01 still haven't been reviewed by the user
- **Next steps:** the user reviews the D2 page. On approval: record the approved proposals in the docs (doc 02 §5.4 link lifetimes, doc 01 account deletion), mark D2-11 done, then start F2 (customer workflow frontend): its contract in `packages/shared`, the mocks, then the screens following the D2 prototype.

### Session 5 (2026-12-28 to 2026-12-29)

- **Work completed:**
  - built phase F1 (guest workflow frontend) on `develop_frontend_v1` with a commit per step (F1-01 to F1-08), then verified its "done when" checks (F1-09)
  - the guest can browse films and cinemas, pick a showtime, hold seats with a live 8-minute countdown, reach the checkout and its sign-in sheet, and ask the assistant, in 4 languages, dark and light, from 360 px up
- **Key decisions:**
  - the home page's featured film is the newest film now showing; the trailer is a link to an outside site
  - cities and `films.year` added to the data model (doc 03); the language travels in the `Accept-Language` header; error `details` list the wrong fields (doc 02)
  - `normalizeForSearch` and the Africa/Tunis date helpers moved to `packages/shared` so the API uses the same ones
  - the film page shows the original title and the producers
  - reloading or leaving the seat map or the checkout releases the hold (doc 04 §6)
  - the account form rules are in `packages/shared/src/api/auth.ts` (password 8–128 characters); registering asks to accept the terms of use (doc 01 A-01)
  - the assistant offers a follow-up chip after showtimes; "Select these seats" hands the seat ids to the seat map, which holds them on arrival; the conversation stays in the tab (`sc-assistant`, doc 05 v1.1)
  - pages load on demand (code splitting); the generated film posters use system fonts
- **Open issues:**
  - submitting the sign-in sheet shows "Accounts open in the next version" (`auth.later`) until F2 builds sign-in
  - the main script is 735 kB (230 kB compressed), almost all of it React, the router, TanStack Query, Radix and i18next, because the hold reminder, sign-in sheet and assistant are on every page; Vite warns above 500 kB. Revisit at release (R)
  - the user's own `.gitignore` change is left uncommitted
  - Playwright's Chromium isn't downloaded; the end-to-end tests run in Edge (`PLAYWRIGHT_CHANNEL=msedge`)
  - `develop_frontend_v1` isn't merged into `main` and the repository has no remote
  - the defaults marked `*` in doc 01 still haven't been reviewed by the user
  - resolved from session 4: the language header, error `details` and cities were settled with the F1 contract
- **Next steps:** D2, the customer screen design: a clickable prototype of sign-in and registration, payment and its errors, the confirmation and e-ticket, my tickets and cancellation, the account page, ratings and watchlist, recommendations and the signed-in assistant, for the user's approval before F2.

### Session 4 (2026-12-27)

- **Work completed:**
  - created the Git repository: `main` holds the docs, rules and approved designs; `develop_frontend_v1` holds phase 0
  - built phase 0 step by step with a commit per step (0-01 to 0-08), then verified the "done when" checks from a fresh clone (0-09)
  - checked the app in the browser: `/` picks the language, `/ar` is right to left, the home page shows the mock API's answer; the production build has no mock code
- **Key decisions:**
  - TypeScript 6.0.3, not 7: typescript-eslint doesn't support 7 yet (recorded in doc 02 §2 with every pinned version)
  - error codes named for every status (`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `RATE_LIMITED`, `ASSISTANT_LIMIT_REACHED`, `INTERNAL_ERROR`), recorded in doc 02 §4.3
  - one `.env` at the repository root for the API and Vite; `VITE_MOCK_AREAS` not set means every area is mocked
  - MSW's own Vite plugin serves the worker on the dev server only; mocks load behind `import.meta.env.DEV`
  - the `RealtimeClient` is created through a factory the mock registers at startup (the Socket.IO client registers in B2)
  - demo ids are stable UUIDs derived from keys; showtime plans are seeded by date
  - shared packages are used as TypeScript source through package `exports` (no build step)
- **Open issues:**
  - Playwright's Chromium isn't downloaded on this machine; the end-to-end tests were run in Edge (`PLAYWRIGHT_CHANNEL=msedge`). Run `npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL=msedge` in `.env`
  - the web bundle is 500 kB minified (154 kB gzipped), just over Vite's warning size; revisit with code splitting as pages arrive (F1, F3)
  - to decide with the F1 contract: how the language reaches the API, the `details` shape of `VALIDATION_FAILED`, and translated city names (doc 03 stores one `city` text)
  - `develop_frontend_v1` isn't merged into `main` and the repository has no remote; `notes.txt` is untracked
  - the defaults marked `*` in doc 01 still haven't been reviewed by the user
- **Next steps:** phase F1 (guest workflow): write the catalogue, seat map, checkout and assistant contract in `packages/shared`, then the mocks, then the screens following the approved D1 prototype.

### Session 3 (2026-12-27)

- **Work completed:**
  - added the design stages D1–D3 to doc 07, `CLAUDE.md` and this file
  - built the D1 guest-screens prototype in plain HTML, CSS and JavaScript (`design/d1-guest/`)
  - checked every screen in the browser with no script errors; tested holds, best available, lost race, expiry, replace hold, sign-in, assistant cards, Arabic right to left, light theme and phone size
  - saved it as a private claude.ai page for review
- **Key decisions:**
  - prototypes are plain HTML pages in `design/<stage>/`, not the Design canvas type, so they stay in the repo and can be fully clickable
  - demo showtimes and seat maps are generated from a fixed seed, so every visit shows the same data
  - the assistant button is hidden on the phone seat map (Best available covers seat help there)
  - when no IMAX show is left this weekend, the assistant offers next weekend
- **Open issues:**
  - the prototype keeps holds only in memory; reloading the page clears them
  - the defaults marked `*` in doc 01 still haven't been reviewed by the user
- **Next steps:** the user reviews D1 and asks for changes or approves it; then phase 0 and F1.
- **Update (end of session):** the user approved D1 without changes. Next: phase 0, once the user says to start.

### Session 2 (2026-12-27)

- **Work completed:** reordered the implementation plan; updated docs 02, 04 and 06 and `CLAUDE.md` to match; created this status file and added its rules to `CLAUDE.md`.
- **Key decisions:**
  - frontend is built first, against an MSW mock API that follows the shared Zod contract
  - each backend phase switches its screens to the real API
  - the door-staff scanner belongs to the admin panel phases
  - a final release phase is kept
- **Open issues:**
  - the seat-race tests now run only in phase B2
  - the defaults marked `*` in doc 01 haven't been reviewed by the user yet
- **Next steps:** the user approves starting phase 0.

### Session 1 (2026-12-25)

- **Work completed:** five planning rounds (product, booking flow, admin and smart features, architecture, design); brand proposal; docs 01–07 and `CLAUDE.md` written.
- **Key decisions:**
  - cinema chain with Tunisian demo cinemas and American films
  - guests browse and hold seats, with JWT sign-in only at payment
  - 8-minute seat holds enforced in PostgreSQL
  - simulated payment
  - 4 languages with Arabic right-to-left
  - Crimson velvet design
  - AI assistant through the OpenAI library with placeholder settings
- **Open issues:**
  - `AI_MODEL`, `AI_BASE_URL` and `AI_API_KEY` are still placeholders for the user to fill in
  - `TMDB_API_KEY` is optional
- **Next steps:** the user reviews the docs.
