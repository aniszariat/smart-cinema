# Smart Cinema: Booking and seat holds

Status: agreed during planning (2026-12-25) · Version 1.2 (2026-12-30): payment in two steps, the card then a confirmation code, with one hold extension (approved with the D2 prototype on 2026-12-30) (1.1: when the page releases a hold; how "Best available" moves one)

This is the most critical part of the system. It explains how a seat is held, paid for, cancelled and checked in without ever being given to two people.

## 1. Goals

1. A seat can never be held by, or sold to, two people at the same time, even when requests arrive at the same millisecond.
2. Every viewer sees seat changes live (under 1 second).
3. Holds always expire after 8 minutes, even if a server restarts.
4. Guests can hold seats; signing in at checkout keeps the seats and the timer.
5. Every rule is enforced by the server and the database. The browser is never trusted.

## 2. The seat inventory

When a showtime is created, the API copies every active seat of the screen's current layout version into `showtime_seats`: one row per seat, all `available`. From then on, **`showtime_seats` is the only source of truth** for that showtime's seats.

Advantages:

- One small table answers "what does the seat map look like?" in one query.
- Each seat is one row, so PostgreSQL row locks give exact control over who changes it.
- Later layout edits don't affect showtimes that already exist.

Size check: about 2,000 showtimes over 14 days × 80–300 seats ≈ 400,000 rows, which is small for PostgreSQL.

## 3. Seat states

```mermaid
stateDiagram-v2
  [*] --> available
  available --> held: visitor picks the seat
  held --> available: visitor releases it, or the hold expires
  held --> booked: payment succeeds
  booked --> available: booking cancelled
  available --> blocked: admin blocks the seat
  blocked --> available: admin unblocks it
```

**Key rule:** a `held` seat whose `hold_expires_at` has passed counts as **available everywhere** (seat map, holds, reports), even before the sweeper has cleaned it up. Correctness never depends on a background task running on time.

Only `available` seats can be blocked by an admin. Held or booked seats must be released or cancelled first.

## 4. Checkouts

A **checkout** groups one visitor's held seats for one showtime.

| Property | Rule |
|---|---|
| Owner | A customer (`user_id`) or a guest (`guest_id` from the `sc_gid` cookie) |
| Created | When the visitor picks their first seat (`POST /api/checkouts`) |
| Timer | `expires_at = now() + 8 minutes`, set once at creation using the **database clock**. Adding seats never extends it. Every held seat carries the same `hold_expires_at`. |
| One at a time | A visitor has at most one active checkout (partial unique index). Starting a hold on another showtime needs `replaceExisting: true`, which releases the old checkout in the same transaction. The web app asks for confirmation first. |
| Ends as | `paid` (booking created), `expired` (timer ran out), or `released` (the visitor removed every seat or left) |

## 5. Holding seats

`POST /api/checkouts` (first seats) and `POST /api/checkouts/:id/seats` (more seats) both run this transaction:

```sql
BEGIN;  -- READ COMMITTED, PostgreSQL's default

-- 1. Lock the visitor's checkout (when adding seats) and check it is active and not expired.
SELECT id, status, expires_at FROM checkouts WHERE id = $checkoutId FOR UPDATE;

-- 2. Check the showtime is scheduled and sales are open (starts_at > now()).

-- 3. Lock the requested seats IN A FIXED ORDER, to avoid deadlocks.
SELECT seat_id, status, checkout_id, hold_expires_at
FROM showtime_seats
WHERE showtime_id = $showtimeId AND seat_id = ANY($seatIds)
ORDER BY seat_id
FOR UPDATE;

-- 4. In the service: every requested seat must be
--      available, OR held with hold_expires_at <= now(), OR already held by this checkout.
--    The people count after adding must be <= 10 (couple seats count as 2).
--    If any check fails: ROLLBACK and return 409 SEAT_UNAVAILABLE with the seat IDs.

-- 5. Hold them, with the checkout's own expiry time.
UPDATE showtime_seats
SET status = 'held', checkout_id = $checkoutId,
    hold_expires_at = $checkoutExpiresAt, updated_at = now()
WHERE showtime_id = $showtimeId AND seat_id = ANY($seatIds);

COMMIT;
-- 6. After commit only: broadcast seats:changed to the room showtime:<id>.
```

**Why this is safe**

- `FOR UPDATE` locks the seat rows. If two visitors ask for the same seat, the second transaction waits at step 3 until the first commits. It then sees the seat as `held` and is rejected. Exactly one wins.
- Locking in `seat_id` order means two visitors asking for overlapping sets (A wants F5–F7, B wants F6–F8) can never wait for each other in a circle (deadlock).
- The request is **all or nothing**: either every requested seat is held, or none is.
- Times come from the database's `now()`, so app servers with slightly different clocks can't disagree about expiry.
- A seat with an expired hold can be taken by someone else at step 4. The old checkout then no longer owns that seat, and its payment fails the check in section 9.

Seat-hold requests are rate-limited per visitor (for example 60 per minute) to stop someone from blocking a whole room.

## 6. Releasing seats

- **One seat:** `DELETE /api/checkouts/:id/seats/:seatId` sets the seat back to `available`, but only if this checkout holds it. If no seats are left, the checkout becomes `released`; the next pick starts a new checkout and a new timer.
- **Everything:** `DELETE /api/checkouts/:id`, or `POST /api/checkouts/:id/release` sent with `navigator.sendBeacon` when the visitor closes the page. This is best effort only: if it never arrives, expiry frees the seats anyway.
  - The beacon is sent when the seat map or the checkout of the held showtime closes or reloads (the browser's `pagehide`). Other pages leave the hold alone: the header's hold reminder leads back to it. A page restored from the back-forward cache reads its hold and seat map again.
- **Moving a hold ("Best available"):** the new seats are added before the others are released, so the checkout and its timer stay the same. When adding first would pass 10 people, the seats that are not kept are released first. Only when no seat is kept and adding first would pass 10 people is the hold released and a new one started, exactly as if the visitor had unpicked every seat.
- Both broadcast `seats:changed` after commit.

## 7. Expiry

Three layers make expiry reliable and visible:

1. **Database truth:** every query treats an expired hold as available (section 3).
2. **Sweeper:** every 5 seconds, each API server runs:

   ```sql
   WITH expired AS (
     UPDATE checkouts SET status = 'expired', updated_at = now()
     WHERE status = 'active' AND expires_at <= now()
     RETURNING id, user_id, guest_id
   )
   UPDATE showtime_seats ss
   SET status = 'available', checkout_id = NULL, hold_expires_at = NULL, updated_at = now()
   FROM expired e
   WHERE ss.checkout_id = e.id AND ss.status = 'held'
   RETURNING ss.showtime_id, ss.seat_id, e.id AS checkout_id, e.user_id, e.guest_id;
   ```

   Then it sends one `seats:changed` event per showtime (all freed seats together) and a `checkout:expired` event to each owner. It processes at most a few hundred checkouts per run to keep transactions short. Several servers can run it at once: row locks make sure each checkout is expired once.
3. **Countdown in the browser:** the API returns `expiresAt` together with `serverNow`. The browser computes the difference with its own clock, so the countdown is accurate even if the phone's clock is wrong. Warnings appear at 2:00 and 1:00. At 0:00 the page shows "Your seats were released" and refreshes the map.

## 8. From guest to customer at checkout

```mermaid
sequenceDiagram
  actor G as Guest
  participant W as Web app
  participant A as API
  participant D as PostgreSQL
  participant O as Other viewers
  G->>W: Clicks seat F7
  W->>A: POST /api/checkouts {showtimeId, seatIds:[F7]} with cookie sc_gid
  A->>D: lock and hold F7 (expires_at = now() + 8 min)
  A-->>W: 201 {checkoutId, expiresAt, serverNow}
  A--)O: seats:changed (F7 held)
  G->>W: Clicks "Continue"
  W->>G: Sign-in / register sheet over checkout (timer keeps running)
  G->>W: Registers
  W->>A: POST /api/auth/register
  A-->>W: access token + refresh cookie
  W->>A: POST /api/checkouts/{id}/claim (Bearer token + sc_gid)
  A->>D: set user_id (expires_at unchanged)
  G->>W: Clicks "Pay 24 TND"
  W->>A: POST /api/checkouts/{id}/pay (Idempotency-Key, expectedTotalTnd)
  A->>D: one transaction: check hold, create booking and payment, mark seats booked
  A-->>W: 201 booking with ticket
  A--)O: seats:changed (F7 booked)
  A->>D: queue ticket email (pg-boss)
```

**Claim rules** (`POST /api/checkouts/:id/claim`):

- The checkout must be `active` and not expired, and its `guest_id` must match the visitor's signed `sc_gid` cookie. Otherwise the API returns 404 (or 409 `HOLD_EXPIRED`).
- If the customer already has another active checkout (for example on another device), that one is released in the same transaction.
- `expires_at` is never changed, so signing in and out can't stretch a hold.
- Claiming a checkout that already belongs to this customer does nothing and succeeds.

## 9. Payment

Payment has two steps, both for a signed-in customer: the card, then a confirmation code sent by email or SMS (P-07, BR-18).

**Step 1: the card.** `POST /api/checkouts/:id/payment` with `card` (`number`, `expiry` as `MM/YY`, `securityCode`) and `expectedTotalTnd`. Zod checks the card's format first: digits with a valid check digit (Luhn), a month from 01 to 12 that isn't past, and 3 or 4 digits for the security code. Only the test card numbers listed on the page are accepted (`400 TEST_CARD_REQUIRED` otherwise), so a real card is never processed.

```sql
BEGIN;
SELECT * FROM checkouts WHERE id = $id FOR UPDATE;
--   Must be: status 'active', user_id = current user, expires_at > now().
--   Showtime scheduled and starts_at > now()                    else 409 SALES_CLOSED
--   Email verification rule (BR-11)                             else 403 EMAIL_NOT_VERIFIED

SELECT * FROM showtime_seats WHERE checkout_id = $id ORDER BY seat_id FOR UPDATE;
--   At least one seat; all 'held' with hold_expires_at > now()  else 409 HOLD_EXPIRED

--   Total from cinema_prices (format x seat type).
--   If it differs from expectedTotalTnd                         -> 409 PRICE_CHANGED (new total)

--   PaymentProvider.authorize(card)   simulated: the declined test card (development only)
--   Declined -> INSERT payment (failed), COMMIT, return 402 PAYMENT_DECLINED; seats stay held.

UPDATE payment_challenges SET status = 'replaced' WHERE checkout_id = $id AND status = 'pending';
INSERT INTO payment_challenges (...);  -- channel from the profile, masked destination, code hash,
                                       -- total, card brand and last 4 digits
--   Less than 2 minutes left and hold_extended_at IS NULL (BR-18):
UPDATE checkouts SET expires_at = now() + interval '2 minutes', hold_extended_at = now() WHERE id = $id;
UPDATE showtime_seats SET hold_expires_at = now() + interval '2 minutes' WHERE checkout_id = $id;
COMMIT;
-- After commit: queue the code (send-email or send-sms). Seats don't change, so nothing is broadcast.
```

The answer carries the challenge (`id`, `channel`, the masked `sentTo`, `codeExpiresAt`, `resendAt`, the card brand and last 4 digits) and the hold's `expiresAt`.

**A new code.** `POST /api/checkouts/:id/payment/code`, optionally with `channel: 'email'` to have an SMS code sent by email instead. It locks the checkout, then the pending challenge. Within 30 seconds of the last code it answers `429 PAYMENT_CODE_TOO_SOON` with the seconds left; after 3 codes, `409 PAYMENT_CODE_LIMIT` (the customer enters the card again). Otherwise it stores the new code's hash with a new 5-minute expiry, so the previous code stops working, extends a short hold as in step 1 (BR-18: once per checkout), and queues the message after commit.

**Step 2: the code.** `POST /api/checkouts/:id/payment/confirm` with `code` and an `Idempotency-Key` header (a UUID generated by the browser for each confirmation attempt).

```sql
BEGIN;
SELECT * FROM checkouts WHERE id = $id FOR UPDATE;
--   If status = 'paid': return the existing booking (repeat request), stop here.
--   Must be: status 'active', user_id = current user.

SELECT * FROM payment_challenges WHERE checkout_id = $id AND status = 'pending' FOR UPDATE;
--   None                                     -> 409 PAYMENT_CODE_LOCKED (enter the card again)
--   code_expires_at <= now()                 -> 409 PAYMENT_CODE_EXPIRED (ask for a new code)
--   HMAC differs (constant-time compare)     -> wrong_attempts + 1, COMMIT, then
--                                               400 PAYMENT_CODE_WRONG { attemptsLeft },
--                                               or at 3: status 'locked', 409 PAYMENT_CODE_LOCKED

--   Then the step 1 checks again, in the same order: expires_at > now(), sales open, every seat
--   still held, and the total equal to the challenge's total (else PRICE_CHANGED: back to step 1).

INSERT INTO bookings (...);          -- reference, random ticket_code, people_count, total_tnd
INSERT INTO booking_seats (...);     -- price snapshot per seat
INSERT INTO payments (...);          -- succeeded, idempotency_key, card brand and last 4 digits
UPDATE payment_challenges SET status = 'confirmed' WHERE id = $challengeId;
UPDATE showtime_seats SET status = 'booked', booking_id = $bookingId,
       checkout_id = NULL, hold_expires_at = NULL, updated_at = now()
WHERE checkout_id = $id;
UPDATE checkouts SET status = 'paid' WHERE id = $id;
COMMIT;
-- After commit: broadcast seats:changed (booked); queue the ticket email.
```

**Card data:** the card number and security code exist only in the step 1 request. They're never stored, logged (the logger redacts `card.*`) or returned; only the brand and last 4 digits are kept.

**No duplicates**

- A double click on "Confirm payment" sends the same idempotency key. The unique key on (`user_id`, `idempotency_key`) plus the checkout row lock mean the second request waits, then sees `paid` and returns the same booking.
- Two different keys for the same checkout also can't create two bookings, because the checkout lock serializes them.

**Race with expiry:** payment and the sweeper both lock the checkout row first. If payment wins, the seats are booked and the sweeper skips the checkout (no longer `active`). If the sweeper wins, payment sees `expired` and returns `HOLD_EXPIRED`.

**Simulated provider and future real payments:** the simulated `PaymentProvider` answers instantly, so authorizing inside the transaction is fine in v1. A real provider must not be called while database locks are held: its own check (3-D Secure) replaces our confirmation code, and payment confirms through the provider's webhook while the checkout is marked `paying` and its hold extended. The two steps and the `PaymentProvider` interface are designed for that change.

## 10. Cancellation

**By the customer** (`POST /api/bookings/:id/cancel`):

```sql
BEGIN;
SELECT b.*, s.starts_at FROM bookings b JOIN showtimes s ON s.id = b.showtime_id
WHERE b.id = $id FOR UPDATE OF b;
--   Must be: owner = current user, status 'confirmed', checked_in_at IS NULL,
--            s.starts_at - interval '3 hours' >= now()        else 409 CANCELLATION_CLOSED
UPDATE bookings SET status = 'cancelled', cancelled_at = now(), cancel_reason = 'customer' WHERE id = $id;
--   PaymentProvider.refund(...)   simulated
UPDATE payments SET status = 'refunded', refunded_at = now() WHERE booking_id = $id AND status = 'succeeded';
UPDATE showtime_seats SET status = 'available', booking_id = NULL, updated_at = now() WHERE booking_id = $id;
COMMIT;
-- After commit: broadcast seats:changed (available); queue the cancellation email.
```

- **By an admin:** the same, without the 3-hour rule, with `cancel_reason = 'admin'`, and recorded in the audit log.
- **Cancelled showtime:** the showtime becomes `cancelled` (which removes it from the overlap constraint), and a `showtime-cancelled` job cancels and refunds each booking with `cancel_reason = 'showtime_cancelled'` and emails each customer. Active checkouts for that showtime are released.

## 11. Check-in

`POST /api/checkin/scan` with the code read from the QR code:

```sql
UPDATE bookings b
SET checked_in_at = now(), checked_in_by = $staffId
FROM showtimes s
WHERE b.ticket_code = $code
  AND s.id = b.showtime_id
  AND b.status = 'confirmed'
  AND b.checked_in_at IS NULL
  AND s.cinema_id = $staffCinemaId
  AND now() BETWEEN s.starts_at - interval '60 minutes' AND s.starts_at + interval '30 minutes'
RETURNING b.*;
```

- If a row comes back, the ticket is **valid**: show the film, screen, time, seats and number of people.
- If not, a second read explains why: **already used** (with time and staff name), **cancelled**, **wrong cinema**, **too early**, **too late**, or **unknown ticket**.
- The single conditional `UPDATE` means two staff members scanning the same ticket at the same moment can't both accept it.
- A cancellation and a check-in at the same moment are also safe: both lock the booking row, so one wins and the other sees the result.

## 12. Live updates

- Viewers of a seat map join the Socket.IO room `showtime:<id>`.
- After every committed change, the server sends `seats:changed` with only the changed seats: `{ seatId, status }`, where status is `available`, `held`, `booked` or `blocked`.
- Broadcasts never say who holds a seat. The holder's browser already knows its own seats from the API responses, so it shows them as "selected by you".
- `checkout:expired` goes only to the owner's private room `holder:<id>`.
- After a reconnect, the browser joins the room again and reloads the full seat map (`GET /api/showtimes/:id/seats`). Events that were missed while offline then don't matter.

Seat map query (status as seen by the requester):

```sql
SELECT s.id, s.row_label, s.seat_number, s.grid_row, s.grid_col, s.type, s.capacity,
  CASE
    WHEN ss.status = 'held' AND ss.hold_expires_at <= now() THEN 'available'
    WHEN ss.status = 'held' AND ss.checkout_id = $requesterCheckoutId THEN 'mine'
    ELSE ss.status::text
  END AS status
FROM showtime_seats ss
JOIN seats s ON s.id = ss.seat_id
WHERE ss.showtime_id = $showtimeId;
```

## 13. Edge cases

| Situation | What happens |
|---|---|
| Two people click the same seat at the same instant | One gets it. The other gets `SEAT_UNAVAILABLE`, sees "Someone just took F7", and the map refreshes. |
| The hold expires while the guest is registering | Claim returns `HOLD_EXPIRED`. The customer goes back to the seat map with a message; the seats may still be free. |
| The visitor closes the browser | The beacon releases the seats at once; otherwise they're freed when the hold expires. |
| Same customer in two tabs | Both tabs use the same checkout and show the same seats as "selected by you". |
| The visitor starts a hold on another showtime | The web app asks for confirmation, then the old checkout is released (`replaceExisting`). |
| Payment arrives at the last second of the hold | Row locks decide: either booked or expired, never both. |
| Double click on "Confirm payment" | The same idempotency key returns the same booking. |
| Less than 2 minutes are left on the hold when the code is sent | The hold is extended to 2 minutes from then, once per checkout (BR-18), so the customer has time to type the code. |
| The hold runs out while the customer types the code | Confirm returns `HOLD_EXPIRED`; nothing is charged, and the seats are released. |
| Three wrong codes | The attempt is locked (`PAYMENT_CODE_LOCKED`); the customer enters the card again and gets a new code. |
| The customer asks for a new code | The previous code stops working at once. |
| An admin changes a price during a hold | Payment returns `PRICE_CHANGED` with the new total; the customer confirms again. |
| The showtime starts while seats are held | Payment returns `SALES_CLOSED`. |
| An 11th person is added (or a couple seat takes the count from 9 to 11) | `SEAT_LIMIT_REACHED` (400), and nothing is held. |
| An admin tries to block a held or booked seat | Refused with a clear message. |
| The showtime is cancelled during a hold | The checkout is released, and the visitor sees "This showtime was cancelled". |

## 14. Tests

These run against a real PostgreSQL database (`apps/api/test/concurrency`). Tests 1–5, 12 and 13 must pass before backend phase B2 (guest) is considered done; tests 6, 7, 9, 10, 14 and 15 belong to phase B3, and test 8 to phase B4. The frontend mock API (phases F1–F3) follows the same rules and error codes, but only these tests prove them.

1. **Same seat:** 50 guests request the same seat in parallel → exactly 1 success and 49 `SEAT_UNAVAILABLE`; exactly one held row in the database.
2. **Overlapping groups:** A (F5–F7) and B (F6–F8) in parallel, repeated 100 times → never both succeed, never a deadlock error, never a partial hold.
3. **Limit:** 11 people refused; a couple seat counts as 2.
4. **Expiry:** an expired hold shows as available, can be taken by another visitor, and the old checkout can't pay.
5. **Pay versus sweeper** at the expiry boundary → the result is either booked or expired, never inconsistent.
6. **Double payment** with the same idempotency key, in parallel → one booking, one payment.
7. **Two payment keys** for one checkout, in parallel → one booking.
8. **Cancel versus check-in** in parallel → exactly one succeeds.
9. **Cancellation window:** 3 h 1 min before the start → allowed; 2 h 59 min → `CANCELLATION_CLOSED`.
10. **Claim:** keeps `expires_at`; a wrong guest cookie → 404.
11. **Showtime overlap:** inserting an overlapping showtime (including cleaning time) fails at the database.
12. **Live events:** two Socket.IO clients in a room; a hold by one reaches the other in under 1 second.
13. **Two sweepers** running at once → each seat released once, one event per seat.
14. **Code tries:** three wrong codes sent in parallel → `wrong_attempts` ends at 3, the challenge is `locked`, and the right code is then refused.
15. **Code versus expiry:** confirming the code as the hold expires → booked or expired, never both; the one extension happens at most once even when two cards are entered in parallel.
