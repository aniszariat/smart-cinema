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

These accounts exist only in the mock API and in development databases. Emails and text messages the mock "sends" (verification and reset links, tickets, payment codes) appear in the browser console and in `scMock.outbox`.

**Paying:** payment is simulated and accepts only test cards. Use `4242 4242 4242 4242` (Visa) or `5555 5555 5555 4444` (Mastercard) with any future date and any 3-digit security code, or press "Use the test card". `4000 0000 0000 0002` is always declined. A 6-digit code then goes by email, or by SMS when the account's preferences say so; with the mock, the payment form also shows it under "Development only".

Development controls:

- **Settings at startup:** `localStorage` key `sc-mock`, read when the page loads. For example, in the browser console:

  ```js
  localStorage.setItem('sc-mock', JSON.stringify({ holdSeconds: 30, visitors: false }))
  ```

  `holdSeconds` shortens the 8-minute hold, `visitors: false` stops the simulated other visitors, `assistant: false` hides the assistant as if the AI settings were empty. Remove the key to go back to the defaults.
  `accessSeconds` shortens the 15-minute access token.
- **While the app runs:** `scMock.loseNextSeat()` makes the next seat you pick be taken by someone else a moment earlier, and `scMock.settings` changes the settings above.
- **Payment and sessions:** `scMock.nextPayment('price-changed')` or `scMock.nextPayment('sales-closed')` makes the next card entry meet that problem; the test card `4000 0000 0000 0002` tries a declined card. `scMock.expireSession()` ends the access token, so the next request refreshes the session silently. `scMock.resetCustomers()` brings back the demo customers as on first use, and ends every hold and payment problem.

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
