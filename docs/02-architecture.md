# Smart Cinema: Architecture

Status: agreed during planning (2026-12-25) · Version 1.16 (2026-12-30): what the back-office end-to-end tests cover and how the scanner test stands in for the camera (1.15: the camera QR library, `barcode-detector`) (1.14: back-office routes and the `sc-admin` browser key) (1.13: F3 back-office contract: `FILM_EXISTS`, `INVITE_ACCEPTED`, overlap details, the exact back-office endpoints (nothing is deleted), staff on `/me`, invitations accepted on the reset page, the mock back office) (1.12: staff invitation links last 72 hours (approved with the D3 prototype on 2026-12-30)) (1.11: card payment in two steps with a confirmation code by email or SMS, `SmsSender`, the `SMS_*` and `PAYMENT_CODE_SECRET` settings (approved with the D2 prototype on 2026-12-30) (1.10: account pages, the web client's one refresh-and-retry, `qrcode` pinned, the confirmation route (1.9: F2 customer contract: `INVALID_CREDENTIALS`, `LINK_INVALID`, `FEEDBACK_CLOSED`, `/me/films`, `/films/:slug/similar`, the decline option on the checkout; 1.8: D2 decisions: link lifetimes, `EMAIL_TAKEN`, `ACCOUNT_HAS_UPCOMING_BOOKINGS`; 1.7: the assistant conversation in session storage; 1.6: password length limits and email spelling; the account form rules are in the contract from F1; 1.5: remembered cinema; Tunis day and search-text helpers in `packages/shared`; 1.4: remembered language and theme; 1.3: F1 guest contract: language header, error details, cinema schedule endpoint, media addresses; 1.2: pinned versions, error code names and root `.env`; 1.1: mock API added for the frontend-first build)))

## 1. Overview

Smart Cinema is a **modular monolith**: one API server, made of modules with clear boundaries, plus a React single-page app. This is the simplest setup to run, test and reason about, and modules can be split into services later if needed.

```mermaid
flowchart LR
  subgraph Browser
    WEB["React app<br/>Vite + TypeScript"]
  end
  subgraph API["API server: Node.js + Express"]
    REST["REST API<br/>/api"]
    RT["Socket.IO<br/>live seat maps"]
    SWEEP["Hold sweeper<br/>every 5 s"]
    JOBS["Job workers<br/>pg-boss"]
    AI["Assistant service"]
  end
  DB[("PostgreSQL")]
  MAIL["Mailpit locally<br/>SMTP later"]
  LLM["OpenAI-compatible<br/>AI API"]
  TMDB["TMDB API<br/>film import"]

  WEB -->|JSON over HTTP| REST
  WEB <-->|WebSocket| RT
  REST --> DB
  REST -.->|events after commit| RT
  SWEEP --> DB
  SWEEP -.-> RT
  JOBS --> DB
  JOBS --> MAIL
  REST --> AI
  AI --> LLM
  AI --> DB
  REST --> TMDB
```

## 2. Technology choices

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node.js 24 LTS | Installed on the dev machine (v24.20) |
| Language | TypeScript, strict mode | Backend, frontend and shared package |
| Repository | npm workspaces | No extra tooling needed |
| HTTP API | Express 5 | Async errors handled natively |
| Validation | Zod | Schemas shared by API and web app |
| Database | PostgreSQL 17 or newer | Exact image version pinned in phase B1 |
| Database access | Drizzle ORM + drizzle-kit migrations, node-postgres driver | Close to SQL; custom SQL migrations for constraints Drizzle can't express |
| Real-time | Socket.IO | Rooms per showtime, automatic reconnection |
| Background jobs | pg-boss | Job queue stored in PostgreSQL: no extra server |
| Authentication | JWT access tokens + rotating refresh tokens; argon2id password hashing | See section 5 |
| Email | Nodemailer + React Email templates; Mailpit locally | SMTP settings are placeholders for production |
| QR codes | `qrcode` package | PNG for emails, SVG in the app |
| AI assistant | `openai` npm package, Chat Completions API with function calling | Model, base URL and API key are placeholders |
| Logging | pino | JSON logs with request IDs |
| Security middleware | helmet, cors, express-rate-limit, cookie-parser | |
| Web app | React 19 + Vite | |
| Routing | React Router | Language prefix in the URL |
| Server data | TanStack Query | Caching, refetching, loading states |
| Forms | React Hook Form + Zod | Same schemas as the API |
| Styling | Tailwind CSS with design tokens as CSS variables | Logical utilities (`ms-`, `pe-`, `start-`) for right-to-left |
| Accessible primitives | Radix UI | Dialogs, menus, tooltips, tabs |
| Translations | i18next + react-i18next | French, Arabic, English, German |
| Charts | Recharts | Back-office reports |
| QR scanning | The browser's Barcode Detection API where it reads QR codes (Chrome and Edge on Android, macOS and ChromeOS); elsewhere `barcode-detector`, the same API on ZXing compiled to WebAssembly, whose decoder file (`zxing-wasm`) is served by the app, never a CDN (chosen in F3-08) | Door staff scanner |
| Mock API (frontend-first) | MSW (Mock Service Worker) + a mock live-update client | Used while the frontend is built before the backend (section 8.3) |
| Tests | Vitest, Supertest, Playwright | See section 10 |
| Code quality | ESLint + Prettier | |
| Local infrastructure | Docker Compose | PostgreSQL, Mailpit, and optionally the whole app |

Exact library versions are pinned when the project is set up (phase 0), using the latest stable releases at that time. `.npmrc` saves exact versions, and `package-lock.json` is committed.

Pinned in phase 0 (2026-12-27):

| Package | Version | Note |
|---|---|---|
| typescript | 6.0.3 | Not 7: typescript-eslint supports TypeScript below 6.1 only. Move to 7 when it does. |
| @types/node | 24.19.5 | Matches the Node.js 24 LTS runtime |
| react, react-dom | 19.3.1 | |
| react-router | 8.5.5 | |
| @tanstack/react-query | 5.109.0 | |
| vite / @vitejs/plugin-react | 8.4.6 / 6.4.0 | |
| tailwindcss, @tailwindcss/vite | 4.3.5 | |
| zod | 4.6.7 | |
| i18next / react-i18next | 27.2.17 / 18.0.5 | |
| radix-ui | 1.10.1 | One package for every Radix primitive |
| @fontsource/ibm-plex-sans, -condensed, -arabic | 6.0.1, 6.0.1, 6.0.0 | Self-hosted fonts (docs/06 §4) |
| msw | 3.0.13 | Its Vite plugin serves the worker script on the dev server only |
| vitest | 5.1.2 | |
| @playwright/test | 1.66.1 | |
| eslint / typescript-eslint | 10.17.0 / 8.77.0 | Flat config, strict type-checked rules |
| prettier | 3.10.3 | |

Added in phase F2 (2026-12-29):

| Package | Version | Note |
|---|---|---|
| qrcode / @types/qrcode | 1.5.4 / 1.5.6 | E-ticket QR codes drawn as SVG in the web app; the API uses the same package for email PNGs |

Backend libraries are pinned the same way when phase B1 starts.

## 3. Repository layout

```
smart_cinema/
├── apps/
│   ├── api/                      Express API
│   │   ├── src/
│   │   │   ├── config/           Environment loading and validation
│   │   │   ├── db/               Drizzle schema, migrations, seed
│   │   │   ├── modules/          One folder per business module (see 4.1)
│   │   │   │   └── <module>/     routes.ts, service.ts, queries.ts, schemas.ts, *.test.ts
│   │   │   ├── realtime/         Socket.IO server, rooms, event broadcasting
│   │   │   ├── jobs/             pg-boss setup and job handlers
│   │   │   ├── mail/             Email templates (4 languages) and sender
│   │   │   ├── sms/              Text messages (4 languages) and the SmsSender (provider, or Mailpit in development)
│   │   │   ├── lib/              Errors, logger, auth middleware, permissions, time helpers
│   │   │   ├── app.ts            Express app (no listening; used by tests)
│   │   │   └── server.ts         Starts HTTP, Socket.IO, sweeper and job workers
│   │   └── test/                 Integration and concurrency tests, test helpers
│   └── web/                      React app
│       ├── public/
│       └── src/
│           ├── app/              Router, providers, layouts
│           ├── features/         browse, film, showtimes, seats, checkout, tickets,
│           │                     account, assistant, staff, admin/*
│           ├── components/       Design-system components (buttons, sheets, seat map…)
│           ├── lib/              API client, auth, realtime client, formatting helpers
│           ├── mocks/            MSW handlers and mock realtime client (development and tests only)
│           ├── i18n/             fr, ar, en, de translation files
│           └── styles/           Design tokens and global styles
├── packages/
│   ├── shared/                   API contract: Zod schemas, API types, enums, error codes, constants
│   └── demo-data/                Demo cinemas, layouts, films, prices, showtime generator
│                                 (used by the mock API, then by the database seed)
├── docs/                         These documents
├── docker-compose.yml
├── .env.example                  Every setting, with placeholders
└── CLAUDE.md                     Working rules for Claude Code
```

## 4. Backend design

### 4.1 Modules

| Module | Responsibility |
|---|---|
| `auth` | Register, sign in, refresh, sign out, email verification, password reset, guest identity |
| `users` | Profile, favourite genres, staff accounts and invitations |
| `cinemas` | Cinemas, screens, seat layouts and versions |
| `films` | Films, translations, genres, people, credits, TMDB import |
| `pricing` | Cinema price lists, price calculation |
| `showtimes` | Scheduling, overlap rules, seat inventory creation, cancellation, seat blocking |
| `checkouts` | Seat holds, timers, guest-to-customer claim (the concurrency core: [04-booking-and-seat-holds.md](04-booking-and-seat-holds.md)) |
| `payments` | `PaymentProvider` interface and the simulated provider; payment confirmation codes |
| `bookings` | Booking creation, tickets, QR codes, cancellation and refunds |
| `checkin` | Door staff scanning and lookup |
| `engagement` | Ratings, watchlist, screening feedback |
| `recommendations` | Scoring and reasons ([05-smart-features.md](05-smart-features.md)) |
| `assistant` | AI chat, tool calling, usage limits |
| `reports` | Dashboard figures and CSV export |
| `audit` | Audit log of back-office changes |

### 4.2 Layers

Each request goes through the same layers:

1. **Route:** checks authentication and role, validates input with Zod, calls one service function.
2. **Service:** applies business rules and opens database transactions. It never touches `req` or `res`.
3. **Queries:** Drizzle queries and raw SQL where needed (row locks).

Services publish **domain events** (for example `seats.changed`, `booking.confirmed`) that are sent only **after the transaction commits**, so a rolled-back change is never broadcast or emailed.

### 4.3 Error format

Every error uses the same JSON shape with a stable code, which the web app translates:

```json
{
  "error": {
    "code": "SEAT_UNAVAILABLE",
    "message": "One or more seats are no longer available.",
    "details": { "seatIds": ["…"] }
  }
}
```

| HTTP status | Used for |
|---|---|
| 400 | Invalid input (`VALIDATION_FAILED`, `SEAT_LIMIT_REACHED`, `TEST_CARD_REQUIRED`, `PAYMENT_CODE_WRONG`); a verification, reset or invitation link that is unknown, expired or used (`LINK_INVALID`) |
| 401 | Not signed in, or the token expired (`UNAUTHENTICATED`, the only code the web app answers with a refresh); sign-in failed or a wrong current password (`INVALID_CREDENTIALS`) |
| 402 | Simulated payment declined (`PAYMENT_DECLINED`) |
| 403 | Signed in but not allowed (`EMAIL_NOT_VERIFIED`; `FORBIDDEN` for a wrong role) |
| 404 | Not found, including resources of another cinema, so nothing leaks (`NOT_FOUND`) |
| 409 | Conflicts: `SEAT_UNAVAILABLE`, `HOLD_EXPIRED`, `ACTIVE_CHECKOUT_EXISTS`, `PRICE_CHANGED`, `SHOWTIME_OVERLAP`, `SALES_CLOSED`, `CANCELLATION_CLOSED`, `EMAIL_TAKEN`, `ACCOUNT_HAS_UPCOMING_BOOKINGS`, `FEEDBACK_CLOSED`, `PAYMENT_CODE_EXPIRED`, `PAYMENT_CODE_LOCKED`, `PAYMENT_CODE_LIMIT`, `FILM_EXISTS` (the TMDB film is already in the catalogue), `INVITE_ACCEPTED` (sending an invitation again to someone who already chose a password) |
| 429 | Rate limit (`RATE_LIMITED`), assistant limit (`ASSISTANT_LIMIT_REACHED`) reached, or a new payment code asked for too soon (`PAYMENT_CODE_TOO_SOON`) |
| 500 | Unexpected server error (`INTERNAL_ERROR`); details are logged, never sent |

The codes and statuses live in `packages/shared/src/errors.ts`.

`details` is set only for the errors the web app needs more from:

| Code | `details` |
|---|---|
| `VALIDATION_FAILED` | `{ issues: [{ path, message }] }`, one per invalid field; `path` joins field names with dots, e.g. `seatIds.0` |
| `PRICE_CHANGED` | `{ totalTnd }`, the total the server calculated |
| `SEAT_UNAVAILABLE` | `{ seatIds }`: the seats someone else took first |
| `SEAT_LIMIT_REACHED` | `{ maxPeople }` |
| `ACTIVE_CHECKOUT_EXISTS` | `{ checkoutId, showtimeId }`: the visitor's other checkout |
| `PAYMENT_CODE_WRONG` | `{ attemptsLeft }` |
| `PAYMENT_CODE_TOO_SOON` | `{ retryAfterSeconds }` |
| `SHOWTIME_OVERLAP` | `{ clashes: [{ date, showtimeId, filmTitle, startsAt, endsAt, blockedUntil }] }`: the showtimes in the way, one or more per day for a repeat |
| `FILM_EXISTS` | `{ filmId }`: the film already imported |

### 4.4 Configuration

All settings come from environment variables, validated with Zod at startup. The server refuses to start if a required value is missing or invalid. `.env.example` lists every variable with a placeholder.

| Variable | Example / default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://smart:smart@localhost:5432/smart_cinema` | Database connection |
| `PORT` | `3000` | API port |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed origin for CORS and links in emails |
| `JWT_ACCESS_SECRET` | *(long random string)* | Signs access tokens |
| `JWT_ACCESS_TTL` | `15m` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Refresh token lifetime |
| `COOKIE_SECRET` | *(long random string)* | Signs the guest cookie |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | `localhost`, `1025` (Mailpit) | Email server |
| `MAIL_FROM` | `Smart Cinema <tickets@smartcinema.local>` | Sender address |
| `AI_BASE_URL` | `<AI_BASE_URL>` | **Placeholder.** OpenAI-compatible endpoint |
| `AI_API_KEY` | `<AI_API_KEY>` | **Placeholder.** API key |
| `AI_MODEL` | `<AI_MODEL>` | **Placeholder.** Model name; must support function calling |
| `AI_GUEST_DAILY_LIMIT` | `10` | Assistant messages per guest per day |
| `AI_CUSTOMER_DAILY_LIMIT` | `50` | Assistant messages per customer per day |
| `TMDB_API_KEY` | `<TMDB_API_KEY>` | **Placeholder.** Film import (optional) |
| `HOLD_MINUTES` | `8` | Seat hold duration (only lowered in tests) |
| `PAYMENT_SIMULATE_FAILURES` | `false` | Accepts the always-declined test card and lists it on the payment form |
| `PAYMENT_CODE_SECRET` | *(long random string)* | Keys the HMAC that stores payment codes |
| `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER` | `<SMS_API_URL>`, `<SMS_API_KEY>`, `<SMS_SENDER>` | **Placeholders.** SMS provider for payment codes |
| `VITE_MOCK_AREAS` | `guest,customer,admin` | Development only: areas the mock API answers in the browser (section 8.3). Not set: every area; empty: none |
| `PLAYWRIGHT_CHANNEL` | *(empty)* | End-to-end tests: empty uses Playwright's Chromium; `msedge` or `chrome` uses a browser installed on the machine |

There is one `.env` at the repository root: the API reads it, and Vite reads it too (`envDir`), exposing only the `VITE_*` variables to the browser.

If the three `AI_*` values aren't filled in, the assistant is turned off and its button is hidden. If `TMDB_API_KEY` is empty, the import button is hidden. If the `SMS_*` values are empty, text messages go to Mailpit in development (as an email to `<number>@sms.localhost`, so codes can be read at :8025); in production, SMS codes are turned off and the account page offers email only.

### 4.5 Time and money

- **Time:** stored as `timestamptz` (UTC) in PostgreSQL and sent as ISO 8601 strings with an offset. The web app displays times in **Africa/Tunis** with a 24-hour clock. Words like "tonight" are worked out in Africa/Tunis. Seat-hold timing uses the database clock (`now()`) only, never the app server's clock. Calendar days (`YYYY-MM-DD`, such as the `date` filter and the 14-day strips) are Africa/Tunis days, counted with the helpers in `packages/shared/src/dates.ts`; text search ignores accents and case through `normalizeForSearch` in `packages/shared/src/text.ts`. The web app, the mock API and the API share both.
- **Money:** whole Tunisian dinars stored as `integer` columns named `*_tnd`. No floats anywhere. The server always calculates prices and totals itself; amounts sent by the browser are only used for the "price changed" check.

### 4.6 Language and media

- **Language of answers:** the web app sends the interface language in the `Accept-Language` header on every request (`fr`, `ar`, `en` or `de`, from the URL). The API answers with translated texts (film titles and synopses, genres, cities) in that language. Missing film texts fall back to English (BR-16), then French; an unsupported language gets French. The web app's query cache keys include the language. The assistant also receives the language in its request body (`locale`).
- **Media addresses:** poster, backdrop, photo and trailer addresses are absolute URLs (for example from TMDB) or paths on the API's own host. The demo films' generated posters and backdrops are SVG images under `/media/posters/<slug>.svg` and `/media/backdrops/<slug>.svg`: the seed writes them and the API serves them (the mock API draws the same images in development).
- **Contract:** every endpoint's path, query, body and answer is defined in `packages/shared/src/api/`; this section and §6 summarise it.

## 5. Authentication and authorization

### 5.1 Tokens (JWT)

```mermaid
sequenceDiagram
  participant W as Web app
  participant A as API
  W->>A: POST /api/auth/login (email, password)
  A-->>W: access token (JSON body) + refresh token (httpOnly cookie)
  W->>A: API calls with header Authorization: Bearer (access token)
  Note over W,A: 15 minutes later the access token expires
  W->>A: POST /api/auth/refresh (cookie sent automatically)
  A-->>W: new access token + new refresh token (old one revoked)
```

- **Access token:** a JWT signed with HS256, valid for 15 minutes. Claims: `sub` (user ID), `role`, `cinemaId` (staff and managers only). The web app keeps it **in memory only**, not in `localStorage`, so a malicious script can't easily steal it.
- **Refresh token:** a random 256-bit value in an `httpOnly`, `SameSite=Lax` cookie (also `Secure` in production), limited to the `/api/auth` path.
  - The database stores only its SHA-256 hash.
  - It's **replaced on every use**. If an old token is used again, the whole token family is revoked, because that signals theft.
  - It's valid for 30 days.
- **Page reload:** the app calls `POST /api/auth/refresh` to get a new access token if the cookie exists, so customers stay signed in.
- **Expired access token:** when a request answers 401 `UNAUTHENTICATED`, the web client refreshes once and repeats the request once. Requests that fail together share one refresh. If the refresh is refused, the app shows the visitor signed out.
- **Sign out:** revokes the token family and clears the cookie.
- **CSRF protection:** the refresh and sign-out endpoints accept only requests with the custom header `X-Requested-With: smart-cinema`, on top of `SameSite=Lax`. Every other endpoint uses the `Authorization` header, which browsers never send automatically.

### 5.2 Guest identity

Guests need an identity to hold seats and to count assistant messages. On the first request that needs one, the API sets a signed `httpOnly` cookie, `sc_gid`, containing a random UUID valid for 30 days. It isn't an account; it only links a guest to their checkout. At checkout, after sign-in, the checkout is moved to the customer's account (details in [04-booking-and-seat-holds.md](04-booking-and-seat-holds.md#8-from-guest-to-customer-at-checkout)).

### 5.3 Roles and cinema scope

- `requireAuth` and `requireRole(...)` middleware protect routes.
- For **cinema managers and door staff**, every back-office query is filtered by their `cinemaId`. Asking for another cinema's data returns 404. Super admins see every cinema, and can scan tickets at any of them (docs/01 §3).
- A wrong role gets `FORBIDDEN` (403): a door staff member in the back office, a manager editing films (managers can read them, to plan showtimes) or inviting a manager, anyone but a super admin on cinemas, films and the audit log.
- Customers can only read and change their own bookings, ratings, watchlist and feedback. Each service checks ownership. Staff accounts don't book, rate or keep a watchlist: those endpoints answer `FORBIDDEN`. `/me`, the password change and "resend the verification email" serve every signed-in account; `/me` also gives the role and, for managers and door staff, their cinema.
- Permission rules have their own integration tests.

### 5.4 Passwords and sign-in

- argon2id hashing (with bcrypt as a fallback if the native module gives trouble on Windows).
- 8 to 128 characters, kept exactly as typed. The upper limit keeps hashing cheap.
- Email addresses are trimmed and lower-cased, so one address is one account.
- The rules are Zod schemas in `packages/shared/src/api/auth.ts`, written in F1 for the sign-in sheet; F2 adds the auth endpoints to the same file.
- Rate limits on sign-in per IP address and per email.
- One message for every sign-in failure ("Email or password is incorrect"), so attackers can't tell which emails have accounts. "Forgot password" answers the same way whether or not the email has an account.
- Registering with an email that already has an account returns `EMAIL_TAKEN`, and the form offers to sign in or reset the password. This tells a visitor that the email has an account, a trade-off accepted for clarity; the registration rate limit slows anyone testing emails.
- A password reset link works for 60 minutes and only once; using it signs out every session. An email verification link works for 24 hours; "Resend" sends a fresh one. A staff invitation link works for 72 hours and only once; "Send again" sends a new link and the old one stops working (approved with the D3 prototype on 2026-12-30). The invitation link opens the reset page (`/:lang/auth/reset?token=…&invite=1`), which asks for a first password and sends it to `/auth/reset-password`; the account can sign in from then on.
- Deleting the account needs the current password and returns `ACCOUNT_HAS_UPCOMING_BOOKINGS` while a booking is upcoming.

## 6. API overview

All routes start with `/api`. "Visitor" means a guest or a signed-in customer.

### Catalogue (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/cinemas`, `/cinemas/:slug` | Cinemas with their city, formats and screens; one cinema adds its prices |
| GET | `/cinemas/:slug/showtimes?date=` | A cinema's schedule for one day, grouped by film, plus the days that have showtimes |
| GET | `/genres` | Genres (translated) |
| GET | `/films?status=&q=&genre=&city=&cinema=&date=&format=&version=` | Film list with filters and search; `genre`, `format` and `version` can repeat |
| GET | `/films/:slug` | Film details, credits, rating |
| GET | `/films/:slug/showtimes?cinema=&date=` | A film's showtimes for one day, grouped by cinema, plus the days that have showtimes |
| GET | `/showtimes/:id` | One showtime with prices |
| GET | `/showtimes/:id/seats` | Seat map with states as seen by the requester |
| GET | `/recommendations?limit=&cinema=` | Personal when signed in, popular otherwise; `cinema` is a guest's last chosen cinema |
| GET | `/films/:slug/similar?limit=` | "You might also like": film-to-film similarity, the same for every visitor |

### Authentication and account

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout` | Account and session |
| POST | `/auth/verify-email`, `/auth/resend-verification` | Email verification |
| POST | `/auth/forgot-password`, `/auth/reset-password` | Password reset |
| GET, PATCH, DELETE | `/me` | Profile (name, language, theme, mobile number, payment-code channel; role and cinema for staff); delete account (customers) |
| PUT | `/me/genres` | Favourite genres |
| POST | `/me/password` | Change password |
| GET | `/me/films` | Watchlist film ids, ratings and the films the customer can rate (watched), for badges and buttons |

### Checkout and bookings

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/checkouts` | Visitor | Create a checkout and hold the first seats (starts the 8 minutes) |
| GET | `/checkouts/current` | Visitor | The visitor's active checkout, if any |
| POST | `/checkouts/:id/seats` | Visitor | Hold more seats |
| DELETE | `/checkouts/:id/seats/:seatId` | Visitor | Release one seat |
| DELETE | `/checkouts/:id` | Visitor | Release everything |
| POST | `/checkouts/:id/release` | Visitor | Same, for `navigator.sendBeacon` when the page closes |
| POST | `/checkouts/:id/claim` | Customer | Move a guest checkout to the signed-in account |
| POST | `/checkouts/:id/payment` | Customer | Payment step 1: checks the checkout ([04](04-booking-and-seat-holds.md) §9) and the test card, then sends a confirmation code by email or SMS. The checkout's `canSimulateDecline` says whether the declined test card is accepted and listed (`PAYMENT_SIMULATE_FAILURES`) |
| POST | `/checkouts/:id/payment/code` | Customer | A new code, optionally by email instead of SMS (30-second wait, 3 codes per card entry) |
| POST | `/checkouts/:id/payment/confirm` | Customer | Payment step 2: the code, with an `Idempotency-Key` header; creates the booking |
| GET | `/bookings`, `/bookings/:id` | Customer | Own bookings and tickets |
| POST | `/bookings/:id/cancel` | Customer | Cancel (3-hour rule) with simulated refund |
| GET | `/bookings/:id/calendar.ics` | Customer | Calendar file |

### Engagement

| Method | Path | Purpose |
|---|---|---|
| PUT, DELETE | `/films/:id/rating` | Rate a film / remove the rating |
| GET | `/watchlist`; PUT, DELETE `/watchlist/:filmId` | Watchlist |
| POST | `/bookings/:id/feedback` | Screening feedback |

### Assistant

| Method | Path | Purpose |
|---|---|---|
| GET | `/assistant/status` | Whether it's turned on, and messages left today |
| POST | `/assistant/chat` | Send the conversation; get a reply and cards |

### Door staff

| Method | Path | Purpose |
|---|---|---|
| POST | `/checkin/scan` | Check a QR code and check the ticket in |
| GET | `/checkin/lookup?reference=` | Find a booking by reference |
| POST | `/checkin/bookings/:id` | Check in a booking found by lookup |

### Back office (`/api/admin/...`)

| Area | Endpoints |
|---|---|
| Cinemas and screens | GET/POST `/cinemas`, GET/PUT `/cinemas/:id`; POST `/cinemas/:id/screens`, PUT `/cinemas/:id/screens/:screenId`; GET/PUT `/screens/:id/layout` (saving creates a new version) |
| Films | GET/POST `/films` (`?q=&status=&genre=&missing=&page=`), GET/PUT `/films/:id`; GET `/films/tmdb/search?q=`; POST `/films/tmdb/import` (TMDB answers 404 while no key is set) |
| Prices | GET/PUT `/cinemas/:id/prices` |
| Showtimes | GET `/showtimes?date=&cinemaId=` (the planner's day); POST `/showtimes`; POST `/showtimes/bulk`; GET `/showtimes/:id`; POST `/showtimes/:id/cancel`; PUT `/showtimes/:id/blocked-seats` |
| Bookings | GET `/bookings?reference=&email=&showtimeId=&date=&status=&cinemaId=&page=`; GET `/bookings/:id`; POST `/bookings/:id/cancel` |
| Staff | GET/POST `/users` (managers and door staff; POST sends the invitation); PATCH `/users/:id` (turn off or on); POST `/users/:id/invite` (send again) |
| Feedback | GET `/feedback?status=&cinemaId=&screenId=&reason=&from=&to=&page=`; PATCH `/feedback/:id` (status and the internal note) |
| Reports | GET `/reports/revenue`, `/reports/occupancy`, `/reports/popular`, `/reports/feedback` (`?from=&to=&cinemaId=&filmId=`, at most 366 days); `&format=csv` for the same figures as a CSV file |
| Audit | GET `/audit-log?actorId=&cinemaId=&entityType=&from=&to=&page=` (super admin) |

Nothing in the back office is deleted, so bookings, reports and the audit log keep what they point to: cinemas and screens are turned off (`is_active`), films unpublished (`is_published`), showtimes cancelled (never edited once planned) and staff accounts turned off (`disabled_at`). Lists are paged (`page`, `pageSize`, 20 by default). Posters, backdrops and trailers are links (TMDB or any address); there is no image upload.

### Real-time events (Socket.IO)

| Direction | Event | Payload |
|---|---|---|
| Client → server | `showtime:join` / `showtime:leave` | `{ showtimeId }` |
| Server → room `showtime:<id>` | `seats:changed` | `{ showtimeId, changes: [{ seatId, status }] }` with status `available`, `held`, `booked` or `blocked` |
| Server → room `holder:<id>` | `checkout:expired` | `{ checkoutId }` |

On connection, the server reads the access token (sent in the handshake) or the guest cookie, and puts the socket in a private `holder:<id>` room. That's how the visitor's own seats show as "selected by you" and how expiry warnings reach the right person.

## 7. Background work

| Task | How | What it does |
|---|---|---|
| Hold sweeper | In-process timer, every 5 s | Releases expired holds, marks checkouts expired, broadcasts the freed seats. Safe to run on several servers at once. Correctness doesn't depend on it (see doc 04). |
| `send-email` | pg-boss job, retried with backoff | Tickets, welcome and verification, password reset, payment codes, cancellations, staff invitations |
| `send-sms` | pg-boss job, retried for up to 2 minutes (codes expire after 5) | Payment codes by SMS |
| `showtime-ended` | pg-boss job scheduled at each showtime's end | Sends the "rate the film and the screening" invitation |
| `showtime-cancelled` | pg-boss job | Cancels and refunds every booking of a cancelled showtime, then emails customers |
| `daily-cleanup` | pg-boss daily schedule | Deletes old refresh tokens, old expired checkouts, and assistant usage counters older than 30 days |

## 8. Web app design

### 8.1 Routes

The language is part of every URL (`/fr/...`, `/ar/...`, `/en/...`, `/de/...`), so links can be shared and indexed. `/` redirects to the language the visitor last picked with the language switcher, else to the browser's language when supported, otherwise to French. Switching language opens the same page in the other language.

| Area | Routes |
|---|---|
| Customer | `/:lang` (home), `/:lang/films`, `/:lang/films/:slug`, `/:lang/cinemas`, `/:lang/cinemas/:slug`, `/:lang/showtimes/:id/seats`, `/:lang/checkout/:checkoutId`, `/:lang/bookings`, `/:lang/bookings/:id`, `/:lang/bookings/:id/confirmed`, `/:lang/watchlist`, `/:lang/account`, `/:lang/auth/signin`, `/:lang/auth/register`, `/:lang/auth/forgot`, `/:lang/auth/verify`, `/:lang/auth/reset` |
| Door staff | `/:lang/staff/scan` |
| Back office | `/:lang/admin` (dashboard), `/:lang/admin/reports`, `/:lang/admin/showtimes`, `/:lang/admin/showtimes/:id`, `/:lang/admin/films`, `/:lang/admin/films/new`, `/:lang/admin/films/import`, `/:lang/admin/films/:id`, `/:lang/admin/cinemas`, `/:lang/admin/cinemas/:id` (screens and prices), `/:lang/admin/screens/:id/layout`, `/:lang/admin/bookings`, `/:lang/admin/feedback`, `/:lang/admin/staff`, `/:lang/admin/audit` |

Pages that need an account (bookings, watchlist, account) show the sign-in form in their place, with a line saying why, and the page itself once the visitor signs in. The back office does the same with a staff sign-in (no "Create an account": staff accounts come by invitation); signed in, door staff are sent to the scanner, customers are told the page is for staff, and a manager opening a super admin's page (films, all cinemas, audit log) is told it isn't part of their role. The sign-in and register pages take `?next=` to go back to a page of the site in the same language; any other value goes to the home page.

### 8.2 Main patterns

- **Server data:** TanStack Query. **App state:** a small React context for authentication (access token in memory) and the active checkout. No global state library.
- **API client:** a `fetch` wrapper that adds the bearer token. On a 401 it tries one refresh and repeats the request. Error codes become translated messages.
- **Code splitting:** the back office and the scanner are loaded only when opened, so customers don't download them. Each brings its own translations, and the scanner's WebAssembly decoder is downloaded only by browsers without a built-in QR reader.
- **Live seat map:** the Socket.IO connection opens on the seat map page only. After a reconnect, the page joins its room again and reloads the full seat map, so missed events don't matter.
- **Theme:** dark by default; light mode via `data-theme` on `<html>`, saved in the browser and in the profile. The browser keeps the theme, the last picked language and the last picked cinema (docs/01 C-04) in `localStorage` (`sc-theme`, `sc-lang`, `sc-cinema`; the back office keeps the super admin's chosen cinema and whether its menu is collapsed in `sc-admin`), and the assistant conversation for the tab in `sessionStorage` (`sc-assistant`); `public/boot.js`, a plain script allowed by the Content Security Policy, applies the theme and the URL's direction before the first paint.
- **Right-to-left:** `<html lang dir>` follows the language. The layout uses logical CSS properties only.

### 8.3 Mock API (frontend-first)

The frontend is built before the backend ([07](07-implementation-plan.md)), so in development the web app can run against a mock API:

- **MSW (Mock Service Worker)** intercepts requests to `/api/...` in the browser and in Playwright tests, and answers them from handlers in `apps/web/src/mocks/`.
- **Same contract:** handlers validate requests and responses with the Zod schemas from `packages/shared`, so the mock and the real API use exactly the same shapes and error codes.
- **Real rules:** handlers keep state that follows the documented rules:
  - seat holds that expire after 8 minutes (shorter in tests)
  - the 10-person limit and one active checkout per visitor
  - claim, payment checks in the order of [04](04-booking-and-seat-holds.md) §9, test cards, payment codes (BR-18), idempotency keys
  - the 3-hour cancellation rule, BR-11 email verification, BR-12 ratings and BR-13 feedback
  - roles and cinema scope
- **Customers between visits:** holds live in memory, so a reload starts fresh. Accounts (passwords hashed), bookings, ratings, watchlist and feedback are saved in `localStorage` (`sc-mock-customers`), and the browser's saved refresh token plays the httpOnly cookie, so a reload stays signed in. The demo customers of `packages/demo-data` are created on first use, with bookings around that day. Emails (verification and reset links, tickets, payment codes) and text messages go to the browser console and `scMock.outbox`, where Mailpit would show them; the payment form also shows the code in a "Development only" notice.
- **Back office between visits:** the demo staff of `packages/demo-data` (a super admin, a manager per cinema, door staff and two open invitations) sign in with the demo password. Changes made in the back office (cinemas, screens, layouts, prices, films, showtimes, cancellations, blocked seats, the audit log) are saved in `localStorage` (`sc-mock-admin`); staff accounts, bookings and feedback handling live with the customers. 38 generated regulars bring four weeks of past bookings and screening feedback, so the dashboard, reports and feedback inbox have data. Reports count the booked seats of each showtime at the cinema's current prices; the TMDB search answers from a small built-in catalogue, without images.
- **Live updates:** the web app talks to a `RealtimeClient` interface. The real implementation uses Socket.IO; the mock one simulates other visitors holding and releasing seats.
- **Development controls:** the hold length, the simulated visitors, whether the assistant is configured and the access token lifetime can be changed with the `localStorage` key `sc-mock`. In the browser console, `scMock.loseNextSeat()` loses the next seat to another visitor, `scMock.nextPayment('price-changed' | 'sales-closed')` makes the next payment meet that problem, `scMock.expireSession()` ends the access token so the next request refreshes, `scMock.resetCustomers()` restores the demo customers, `scMock.resetAdmin()` forgets the back-office changes, `scMock.sampleTicket(kind)` gives the scanner a ticket for each result, and the `sc-mock` setting `tmdb: false` hides the TMDB import as if no key were set (README, "Mock API"). Playwright tests use the same controls.
- **Data** comes from `packages/demo-data`, the same data the database seed uses later.
- **Switching areas:** `VITE_MOCK_AREAS` lists the mocked areas (`guest`, `customer`, `admin`). Other requests go to the real API through the Vite proxy. Each backend phase removes its area from the list.
- Mocks are never included in the production build: they're loaded behind `import.meta.env.DEV`, and MSW's Vite plugin serves the worker script on the dev server only.

## 9. Running locally

**Development mode (day to day):** PostgreSQL and Mailpit run in Docker; the API and the web app run on the host with hot reload.

**Full Docker mode:** `docker compose --profile app up` builds and runs the API and the web app in containers too, as a preview of a deployment.

| Service | Address |
|---|---|
| Web app (Vite) | http://localhost:5173 (forwards `/api` and `/socket.io` to the API, so both share one origin) |
| API | http://localhost:3000 |
| Mailpit inbox | http://localhost:8025 |
| PostgreSQL | localhost:5432 |

Planned scripts (created in phase 0; database scripts in phase B1): `npm run dev`, `npm run db:migrate`, `npm run db:seed`, `npm run db:reset`, `npm test`, `npm run test:e2e`, `npm run lint`, `npm run typecheck`. Scripts must work on Windows, macOS and Linux (no shell-specific syntax).

## 10. Testing strategy

| Level | Tools | Covers |
|---|---|---|
| Unit | Vitest | Pure logic: prices, cancellation window, seat suggestions, recommendation scoring, time helpers |
| Integration | Vitest + Supertest against a real PostgreSQL test database in Docker | Every endpoint, permissions and cinema scope, database constraints |
| Concurrency | Vitest, many parallel requests | Hold, pay, expiry and cancellation races ([04](04-booking-and-seat-holds.md#14-tests)) |
| End to end | Playwright | Guest browses → holds seats → registers at checkout → pays → sees ticket; cancellation; Arabic right-to-left check. Back office: a manager kept to their own cinema, showtime overlap (the page's check and the server's), saving a seat layout. Door scan: every result in each language, read by the app's own QR reader from a canvas the test hands the page in place of the camera, with the page clock at 19:00 in Tunis so a show is open for check-in. Run first against the mock API (phases F1–F3), then against the real API (B2–B4); there, the sample bookings that `scMock.sampleTicket` makes come from the test database's seed instead. |

Backend tests never mock the database. Outside services (email, AI, TMDB) are replaced by fakes at their boundary.

## 11. Security checklist

- Input validated with Zod on every route; Drizzle queries are parameterized.
- helmet headers, plus a strict Content Security Policy for the production build.
- CORS limited to `WEB_ORIGIN`.
- Rate limits on sign-in, registration, password reset, seat holds, payment, payment codes and the assistant.
- JWT access tokens in memory; refresh tokens rotated, hashed and checked for reuse.
- Role and cinema scope checked on every back-office request; ownership checked on every customer resource.
- Ticket codes are random 128-bit values; booking references are short but not guessable in sequence.
- No card numbers or security codes stored or logged (the logger redacts `card.*`); only test card numbers are accepted, in the browser and on the server; only the brand and last 4 digits are kept.
- Payment codes are random 6-digit values stored as an HMAC (`PAYMENT_CODE_SECRET`), valid 5 minutes, with 3 tries (BR-18).
- Secrets only in `.env`, which is never committed.
- Audit log for back-office changes.
- AI assistant tools are read-only, so a manipulated prompt can't change data ([05](05-smart-features.md#b6-safety-cost-and-privacy)).

## 12. Growing later

- **Several API servers:** add a Socket.IO adapter (PostgreSQL or Redis) so events reach every server. The sweeper and the locking design already work with several servers.
- **Real payments:** implement `PaymentProvider` for a real provider. The provider's own check (3-D Secure) replaces our confirmation code, payment confirms through the provider's webhook, and the hold is extended while a payment is pending.
- **Real SMS:** fill in the `SMS_*` settings for a provider; the `SmsSender` interface already separates it.
- **Deployment:** the same Docker images on any cloud, with managed PostgreSQL and a real email provider.
- **Images:** a CDN for posters and backdrops.
