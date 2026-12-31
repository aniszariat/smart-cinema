# Smart Cinema

Cinema booking web app for a chain of cinemas in Tunisia: browse films, pick a cinema and showtime, pick seats (held for 8 minutes), pay (simulated) and get an e-ticket with a QR code. Smart features: explained recommendations and an AI assistant.

The frontend is built first against a mock API, then the backend. Progress is tracked in [PROJECT_STATUS.md](PROJECT_STATUS.md); the plan is in [docs/07-implementation-plan.md](docs/07-implementation-plan.md).

## Requirements

- Node.js 24 LTS (npm 10 or newer)
- Git
- Docker Desktop, from phase B1 (database and email)

## Setup

```
git clone <repository-url> smart_cinema
cd smart_cinema
npm install
npx playwright install chromium
npm run dev
```

`npm run dev` starts the web app on http://localhost:5173. While the API isn't built yet, the web app answers `/api` requests from a mock API in the browser (MSW).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Web app on :5173 with hot reload (the API on :3000 joins in phase B1) |
| `npm test` | Unit tests (Vitest) in every package |
| `npm run test:e2e` | End-to-end tests (Playwright) against the dev server |
| `npm run lint` | ESLint on the whole repository, then the translation check |
| `npm run check:i18n` | Checks that the 4 translation files have the same keys, plural forms and placeholders |
| `npm run typecheck` | TypeScript checks in every package |
| `npm run format` | Format the code with Prettier |
| `npm run build` | Production build of the web app (no mocks included) |

## Mock API

`VITE_MOCK_AREAS` lists the areas answered by the mock API: `guest`, `customer`, `admin`. To change it, copy `.env.example` to `.env` at the repository root (`.env` is never committed). When the variable isn't set, every area is mocked in development; an empty value turns the mocks off and sends every request to the real API through the Vite proxy. The mocks are never part of the production build.

Seat holds live in the browser tab, so a reload starts fresh, and two tabs or two browsers don't see each other's holds: each runs its own mock. Shared, live seat holds come with the real API (phase B2). Accounts, bookings, ratings and the watchlist are saved in the browser (`localStorage` key `sc-mock-customers`), so a reload stays signed in.

**Demo customers** (created on first use, with bookings around that day; any new registration works too):

| Account | Email | Password | For trying |
|---|---|---|---|
| Yasmine | `yasmine.trabelsi@example.com` | `popcorn-night` | Upcoming, past and cancelled tickets, ratings, watchlist, personal recommendations |
| Karim | `karim.mansour@example.com` | `popcorn-night` | A new account: first booking, email not yet confirmed |

**Demo staff** (the back office at `/:lang/admin`, the ticket scanner at `/:lang/staff/scan`):

| Account | Email | Password | For trying |
|---|---|---|---|
| Sami, super admin | `sami.haddad@smartcinema.example` | `popcorn-night` | Every cinema: films and the TMDB import, cinemas, managers, the audit log |
| Ines, manager | `ines.gharbi@smartcinema.example` | `popcorn-night` | Pathé Azur City only: showtimes, screens and prices, bookings, feedback, door staff |
| Mourad, manager | `mourad.benali@smartcinema.example` | `popcorn-night` | Pathé Tunis City only, to compare the cinema scope |
| Walid, door staff | `walid.mejri@smartcinema.example` | `popcorn-night` | The ticket scanner at Pathé Azur City |

Every cinema has a manager and door staff; the other accounts are in `packages/demo-data/src/staff.ts`. Rim Jebali and Aziz Chaabane (Pathé Azur City) are invited but haven't chosen a password yet, and Firas Dridi is turned off: none of them can sign in. 38 generated regulars (`…@example.com`, same password) give the reports and the feedback inbox four weeks of history.

These accounts exist only in the mock API and in development databases. Emails and text messages the mock "sends" (verification, reset and invitation links, tickets, payment codes, cancellations) appear in the browser console and in `scMock.outbox`.

**Paying:** payment is simulated and accepts only test cards. Use `4242 4242 4242 4242` (Visa) or `5555 5555 5555 4444` (Mastercard) with any future date and any 3-digit security code, or press "Use the test card". `4000 0000 0000 0002` is always declined. A 6-digit code then goes by email, or by SMS when the account's preferences say so; with the mock, the payment form also shows it under "Development only".

Development controls:

- **Settings at startup:** `localStorage` key `sc-mock`, read when the page loads. For example, in the browser console:

  ```js
  localStorage.setItem('sc-mock', JSON.stringify({ holdSeconds: 30, visitors: false }))
  ```

  `holdSeconds` shortens the 8-minute hold, `visitors: false` stops the simulated other visitors, `assistant: false` hides the assistant as if the AI settings were empty, `tmdb: false` hides the TMDB import as if no TMDB key were set. Remove the key to go back to the defaults.
  `accessSeconds` shortens the 15-minute access token.
- **While the app runs:** `scMock.loseNextSeat()` makes the next seat you pick be taken by someone else a moment earlier, and `scMock.settings` changes the settings above.
- **Payment and sessions:** `scMock.nextPayment('price-changed')` or `scMock.nextPayment('sales-closed')` makes the next card entry meet that problem; the test card `4000 0000 0000 0002` tries a declined card. `scMock.expireSession()` ends the access token, so the next request refreshes the session silently. `scMock.resetCustomers()` brings back the demo customers as on first use, and ends every hold and payment problem.
- **Back office and scanner:** changes made in the back office are saved in the browser (`localStorage` key `sc-mock-admin`); `scMock.resetAdmin()` forgets them (reload afterwards). `scMock.sampleTicket('valid')` gives a ticket code and booking reference the scanner answers with that result; the other results are `'already_used'`, `'cancelled'`, `'wrong_cinema'`, `'too_early'`, `'too_late'` and `'unknown'`. Tickets are for Pathé Azur City unless a cinema is named, e.g. `scMock.sampleTicket('valid', 'pathe-sousse')`. A valid ticket needs a showtime opening for check-in (60 minutes before the start to 30 after), so it returns `null` late at night.
- **Trying the scanner:** browsers open the camera only on `https://` addresses and `localhost`, so the webcam of the dev machine works; another device opening the app over plain `http://` gets "The camera needs a secure connection" and can still type references. Show the webcam a ticket's QR code from "My tickets" on a phone, or look a booking up by the reference `scMock.sampleTicket(…)` gives (every result but `wrong_cinema` and `unknown`, which need a code).

## Repository layout

```
apps/
  web/              React app (Vite, React Router, TanStack Query, Tailwind CSS, i18next)
  api/              Express API (from phase B1)
packages/
  shared/           API contract: Zod schemas, enums, error codes, constants
  demo-data/        Demo cinemas, seat layouts, films, prices, showtime generator
design/             Approved clickable screen prototypes
docs/               Product, architecture and design documents
```

## Documents

| Doc | Topic |
|---|---|
| [01](docs/01-product-requirements.md) | Product requirements and business rules |
| [02](docs/02-architecture.md) | Architecture, API, authentication, configuration |
| [03](docs/03-data-model.md) | Data model |
| [04](docs/04-booking-and-seat-holds.md) | Booking and seat holds |
| [05](docs/05-smart-features.md) | Recommendations and the AI assistant |
| [06](docs/06-design-system.md) | Design system |
| [07](docs/07-implementation-plan.md) | Implementation plan |
