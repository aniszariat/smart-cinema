# Smart Cinema

Cinema booking web app for a chain of cinemas in Tunisia: browse films → pick cinema and showtime → pick seats (8-minute hold) → simulated payment → e-ticket with QR code. Smart features: explained recommendations and an AI assistant.

**Status:** planning is complete. Build phase by phase following `docs/07-implementation-plan.md`: the frontend first, where each workflow's screens are designed as a clickable prototype in `design/` and approved by the user before being built (D1 guest design, phase 0, F1 guest, D2, F2 customer, D3, F3 admin panel) against a mock API, then the backend (B1 database, B2 guest, B3 customer, B4 admin panel), then release.

## Read before working

| Doc | When |
|---|---|
| `PROJECT_STATUS.md` | **At the start of every session:** progress, open issues, next steps |
| `docs/01-product-requirements.md` | Features, roles, business rules (BR-xx), seed data |
| `docs/02-architecture.md` | Stack, repo layout, API, auth (JWT), configuration |
| `docs/03-data-model.md` | Tables, enums, constraints |
| `docs/04-booking-and-seat-holds.md` | Anything touching seats, checkouts, payment, cancellation, check-in |
| `docs/05-smart-features.md` | Recommendations and the AI assistant |
| `docs/06-design-system.md` | Colours, fonts, components, RTL, screens |
| `docs/07-implementation-plan.md` | Phases and "done when" checks |

## Stack

TypeScript everywhere · npm workspaces (`apps/api`, `apps/web`, `packages/shared`) · Express 5 · PostgreSQL + Drizzle · Socket.IO · pg-boss · React 19 + Vite + React Router + TanStack Query · Tailwind CSS + Radix UI · i18next · Vitest, Supertest, Playwright · Docker Compose (PostgreSQL, Mailpit).

## Ground rules

- Work on one phase at a time. Meet its "done when" checks before moving on, and ask before adding anything the docs don't describe.
- When a decision changes, update the relevant doc in the same change.
- Strict TypeScript. Validate every input with Zod schemas from `packages/shared`.
- `packages/shared` is the API contract. The MSW mock API (`apps/web/src/mocks`) and the real API both follow it. Write a workflow's contract before its screens, and never give a mock behaviour the docs don't describe. Demo data lives once in `packages/demo-data`.
- Never trust the browser for prices, totals, times or permissions; the server recalculates everything.
- Money is integer TND (`*_tnd` columns). Times are `timestamptz` in UTC, shown in Africa/Tunis with a 24-hour clock. Hold timing uses the database `now()`.
- Seat state changes only through the checkout, booking and check-in services, inside transactions with row locks taken in `seat_id` order (doc 04). Broadcast events only after commit.
- Every back-office query applies role and cinema scope. Another cinema's data returns 404.
- No hardcoded UI text: every string goes through i18next in `fr`, `ar`, `en` and `de`. Use logical CSS properties only. The seat map stays `dir="ltr"`.
- Guests can browse and hold seats; authentication is required only at payment.
- AI assistant tools are read-only. The model, base URL and API key come from `AI_MODEL`, `AI_BASE_URL` and `AI_API_KEY` (placeholders the user fills in).
- Secrets live only in `.env`, which is never committed. `.env.example` holds placeholders.
- Tests: unit tests for business rules; integration tests against a real PostgreSQL test database (never mock the database); fakes for email, AI and TMDB.
- The dev machine runs Windows: npm scripts must be cross-platform.

## Project status (`PROJECT_STATUS.md`)

`PROJECT_STATUS.md` at the project root is the single source of truth for progress. `docs/07` describes the steps; don't tick its checkboxes.

- **Read it at the start of every session.**
- **Update it after each completed step:** set the step's status, Last Updated date and a short note.
- **Update it at the end of every session:** add a changelog entry and a session summary (work completed, key decisions, open issues, next steps).
- **Statuses:** ⬜ Pending · 🔄 In Progress · ✅ Done · ✏️ Modified · ⛔ Blocked.
- **Done means verified:** mark a step ✅ Done only when it's implemented and its tests or checks pass. Otherwise it stays 🔄 In Progress, or ⛔ Blocked with the reason in Notes.
- **Changed after done:** set ✏️ Modified and say what changed in Notes.
- **Changelog:** dated entries, newest first, each with what changed, why, and the files affected.
- **History:** keep entries concise and never delete past entries. Corrections are added as new entries.

## Commands

Planned; created in phase 0 (Docker and database commands in phase B1):

- `docker compose up -d`: start PostgreSQL and Mailpit
- `npm run dev`: API on :3000 and web app on :5173 (Mailpit inbox on :8025); `VITE_MOCK_AREAS` picks which areas use the mock API
- `npm run db:reset`: recreate, migrate and seed the database
- `npm test` · `npm run test:e2e` · `npm run lint` · `npm run typecheck`
