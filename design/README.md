# Screen design prototypes

Clickable prototypes of each workflow's screens, built with the design system in `docs/06-design-system.md`. The user approves each one before its frontend phase starts (see `docs/07-implementation-plan.md`, "How screen design works"). They're the visual reference for the React build, not production code.

| Folder | Stage | Status |
|---|---|---|
| `d1-guest/` | D1 · Guest screens | ✅ Approved 2026-12-27 |
| `d2-customer/` | D2 · Customer screens (built on D1) | ✅ Approved 2026-12-29; card payment with a confirmation code added 2026-12-30, waiting for approval · private page: https://claude.ai/artifact/9BQ7jZSuPyqdzMER93HqQk |

## View locally

```
node design/serve.js
```

Then open http://localhost:5180/d2-customer/ (or /d1-guest/). No install needed.

## What's in a prototype

- A review bar at the top (English only): phone or computer size, a "Go to" list of every screen and state, and scenarios such as another visitor taking a seat or the hold expiring. From D2 it also switches the visitor: a guest, a new customer, or a returning customer with history. In D2, any email and password sign in (a "Prototype" note on the sign-in forms says so): signing in gives the returning customer, creating an account a new one.
- The app itself, in French by default, with Arabic (right to left), English and German, dark and light.
- Demo data generated from a fixed seed, so every visit shows the same showtimes and seat maps. Nothing is saved except the language, theme and device choice.
