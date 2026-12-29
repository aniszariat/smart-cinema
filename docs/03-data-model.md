# Smart Cinema: Data model

Status: agreed during planning (2026-12-25) · Version 1.2 (2026-12-30): mobile number and payment-code channel on `users`, `payment_challenges`, card brand and last 4 digits on `payments`, the one hold extension at payment (designed in D2, waiting for the user's approval) (1.1: `cities` table and `films.year` added with the F1 catalogue contract)

PostgreSQL, managed with Drizzle migrations. Names use `snake_case`. Every table has a `uuid` primary key (`gen_random_uuid()`) unless noted, plus `created_at` / `updated_at` (`timestamptz`, default `now()`) where useful.

## 1. Overview

```mermaid
erDiagram
  CITIES ||--o{ CINEMAS : "located in"
  CITIES ||--o{ CITY_TRANSLATIONS : "translated as"
  CINEMAS ||--o{ SCREENS : has
  CINEMAS ||--o{ CINEMA_PRICES : sets
  CINEMAS ||--o{ USERS : employs
  SCREENS ||--o{ SEATS : contains
  SCREENS ||--o{ SHOWTIMES : hosts
  FILMS ||--o{ SHOWTIMES : "shown in"
  FILMS ||--o{ FILM_TRANSLATIONS : "translated as"
  FILMS ||--o{ FILM_GENRES : tagged
  GENRES ||--o{ FILM_GENRES : tags
  FILMS ||--o{ FILM_CREDITS : credits
  PEOPLE ||--o{ FILM_CREDITS : "credited in"
  SHOWTIMES ||--o{ SHOWTIME_SEATS : "seat inventory"
  SEATS ||--o{ SHOWTIME_SEATS : "appears as"
  SHOWTIMES ||--o{ CHECKOUTS : "held in"
  USERS ||--o{ CHECKOUTS : starts
  CHECKOUTS ||--o{ SHOWTIME_SEATS : holds
  CHECKOUTS ||--o| BOOKINGS : becomes
  USERS ||--o{ BOOKINGS : makes
  SHOWTIMES ||--o{ BOOKINGS : "booked for"
  BOOKINGS ||--o{ BOOKING_SEATS : contains
  BOOKINGS ||--o{ PAYMENTS : "paid by"
  CHECKOUTS ||--o{ PAYMENT_CHALLENGES : "confirmed by"
  BOOKINGS ||--o| SCREENING_FEEDBACK : receives
  USERS ||--o{ RATINGS : gives
  FILMS ||--o{ RATINGS : receives
  USERS ||--o{ WATCHLIST_ITEMS : keeps
  FILMS ||--o{ WATCHLIST_ITEMS : "listed in"
```

## 2. Enums

| Enum | Values |
|---|---|
| `user_role` | `customer`, `door_staff`, `cinema_manager`, `super_admin` |
| `locale` | `fr`, `ar`, `en`, `de` |
| `film_format` | `2D`, `3D`, `IMAX`, `4DX` |
| `seat_type` | `standard`, `couple` |
| `seat_status` | `available`, `held`, `booked`, `blocked` |
| `showtime_status` | `scheduled`, `cancelled` |
| `checkout_status` | `active`, `paid`, `expired`, `released` |
| `booking_status` | `confirmed`, `cancelled` |
| `cancel_reason` | `customer`, `admin`, `showtime_cancelled` |
| `payment_status` | `succeeded`, `failed`, `refunded` |
| `credit_role` | `director`, `producer`, `writer`, `composer`, `cast` |
| `feedback_reason` | `sound`, `picture`, `noise`, `cleanliness`, `seat_comfort`, `temperature`, `staff`, `other` |
| `feedback_status` | `new`, `acknowledged`, `resolved` |
| `token_type` | `verify_email`, `reset_password`, `staff_invite` |
| `code_channel` | `email`, `sms` |
| `payment_challenge_status` | `pending`, `confirmed`, `replaced`, `locked` |

## 3. Cinemas, screens and seats

### `cities`

Cities are data, like genres, so their names can be translated and customers can filter by city.

| Table | Columns | Notes |
|---|---|---|
| `cities` | `slug` (text, unique) | e.g. `ben-arous` |
| `city_translations` | `city_id`, `locale`, `name` | PK (`city_id`, `locale`). Missing languages fall back to `en`, then `fr`. |

### `cinemas`

| Column | Type | Notes |
|---|---|---|
| `slug` | text, unique | Used in URLs, e.g. `pathe-azur-city` |
| `city_id` | FK → cities | |
| `name`, `address`, `phone` | text | The cinema's own name isn't translated |
| `latitude`, `longitude` | numeric(9,6) | Map links |
| `preshow_minutes` | integer, default 15 | Ads and trailers before the film |
| `cleaning_minutes` | integer, default 15 | Gap required before the next show |
| `is_active` | boolean | Inactive cinemas are hidden from customers |

### `screens`

| Column | Type | Notes |
|---|---|---|
| `cinema_id` | FK → cinemas | |
| `name` | text | e.g. "Salle 3"; unique per cinema |
| `formats` | `film_format[]` | Formats this screen can show |
| `current_layout_version` | integer | Version used for new showtimes |
| `is_active` | boolean | |

### `seats`

Seats are **never edited in place**. Saving a layout creates a new set of rows with a new `layout_version`, so showtimes created earlier keep the layout they were sold with.

| Column | Type | Notes |
|---|---|---|
| `screen_id` | FK → screens | |
| `layout_version` | integer | |
| `row_label` | text | "A", "B", … |
| `seat_number` | integer | Number shown to customers |
| `grid_row`, `grid_col` | integer | Position in the editor grid; empty cells are aisles. A couple seat takes 2 columns. |
| `type` | `seat_type` | |
| `capacity` | smallint, 1 or 2 | 2 for couple seats |

Unique: (`screen_id`, `layout_version`, `row_label`, `seat_number`) and (`screen_id`, `layout_version`, `grid_row`, `grid_col`).

### `cinema_prices`

| Column | Type | Notes |
|---|---|---|
| `cinema_id` | FK → cinemas | |
| `format` | `film_format` | |
| `seat_type` | `seat_type` | |
| `price_tnd` | integer, `CHECK > 0` | Whole dinars |

Primary key: (`cinema_id`, `format`, `seat_type`).

## 4. Films

### `films`

| Column | Type | Notes |
|---|---|---|
| `slug` | text, unique | e.g. `inception-2010` |
| `original_title` | text | |
| `original_language` | char(2) | e.g. `en` |
| `year` | smallint | Production year shown with the title, e.g. 2010 |
| `release_date` | date | Release in Tunisia; decides "coming soon" |
| `runtime_minutes` | integer | |
| `age_rating` | text | `all`, `12`, `16`, `18` |
| `poster_url`, `backdrop_url`, `trailer_url` | text | Trailer as a video link |
| `tmdb_id` | integer, unique, nullable | Set when imported |
| `is_published` | boolean | Unpublished films are hidden |

### Translations, genres, people

| Table | Columns | Notes |
|---|---|---|
| `film_translations` | `film_id`, `locale`, `title`, `tagline`, `synopsis` | PK (`film_id`, `locale`). Missing languages fall back to `en`. |
| `genres` | `slug` | e.g. `sci-fi` |
| `genre_translations` | `genre_id`, `locale`, `name` | PK (`genre_id`, `locale`) |
| `film_genres` | `film_id`, `genre_id` | PK (`film_id`, `genre_id`) |
| `people` | `name`, `photo_url`, `tmdb_id` | Actors, directors, producers… |
| `film_credits` | `film_id`, `person_id`, `role` (`credit_role`), `character_name`, `billing_order` | Cast and crew |

## 5. Showtimes and seat inventory

### `showtimes`

| Column | Type | Notes |
|---|---|---|
| `film_id` | FK → films | |
| `screen_id` | FK → screens | |
| `cinema_id` | FK → cinemas | Copied from the screen to make scope filters and reports simple |
| `starts_at` | timestamptz | |
| `ends_at` | timestamptz | `starts_at` + runtime + pre-show minutes |
| `blocked_until` | timestamptz | `ends_at` + cleaning minutes |
| `format` | `film_format` | Must be one of the screen's formats (checked by the service) |
| `audio_language` | char(2) | e.g. `en` |
| `subtitle_language` | char(2), nullable | e.g. `fr` → "VO, French subtitles" |
| `layout_version` | integer | Seat layout used |
| `capacity` | integer | Sum of seat capacities, for occupancy reports |
| `status` | `showtime_status` | |
| `created_by` | FK → users | |

**No overlaps, enforced by the database** (custom SQL migration, needs the `btree_gist` extension):

```sql
ALTER TABLE showtimes ADD CONSTRAINT showtimes_no_overlap
  EXCLUDE USING gist (
    screen_id WITH =,
    tstzrange(starts_at, blocked_until) WITH &&
  ) WHERE (status = 'scheduled');
```

Indexes: (`cinema_id`, `starts_at`), (`film_id`, `starts_at`), (`screen_id`, `starts_at`).

### `showtime_seats`: the seat inventory

One row per seat per showtime, created together with the showtime by copying the active seats of its layout version. **This table is the single source of truth for seat availability**; see [04-booking-and-seat-holds.md](04-booking-and-seat-holds.md).

| Column | Type | Notes |
|---|---|---|
| `showtime_id` | FK → showtimes | |
| `seat_id` | FK → seats | |
| `status` | `seat_status`, default `available` | |
| `checkout_id` | FK → checkouts, nullable | Set while held |
| `hold_expires_at` | timestamptz, nullable | Set while held |
| `booking_id` | FK → bookings, nullable | Set when booked |
| `updated_at` | timestamptz | |

- Primary key: (`showtime_id`, `seat_id`).
- `CHECK ((status = 'held') = (checkout_id IS NOT NULL AND hold_expires_at IS NOT NULL))`
- `CHECK ((status = 'booked') = (booking_id IS NOT NULL))`
- Partial index on (`hold_expires_at`) `WHERE status = 'held'`, used by the sweeper.
- Index on (`checkout_id`).

## 6. Users and sign-in

### `users`

| Column | Type | Notes |
|---|---|---|
| `email` | citext, unique | Case-insensitive |
| `password_hash` | text, nullable | Null until an invited staff member sets a password |
| `first_name`, `last_name` | text | |
| `role` | `user_role`, default `customer` | |
| `cinema_id` | FK → cinemas, nullable | Required for `door_staff` and `cinema_manager` (CHECK) |
| `preferred_locale` | `locale` | Used for emails |
| `theme` | text, `dark` or `light` | |
| `phone` | text, nullable | Tunisian mobile in E.164 (`+216` and 8 digits); used only for payment codes |
| `payment_code_channel` | `code_channel`, default `email` | CHECK: `sms` needs a `phone` |
| `email_verified_at`, `last_login_at`, `disabled_at`, `deleted_at` | timestamptz | Deleted accounts are anonymized (the phone is cleared); bookings kept for reports |

| Table | Columns | Notes |
|---|---|---|
| `user_favourite_genres` | `user_id`, `genre_id` | PK (`user_id`, `genre_id`) |
| `refresh_tokens` | `user_id`, `family_id`, `token_hash` (unique), `expires_at`, `revoked_at`, `replaced_by_id`, `user_agent`, `ip` | Rotation and reuse detection |
| `user_tokens` | `user_id`, `type` (`token_type`), `token_hash` (unique), `expires_at`, `used_at` | Email verification, password reset, staff invitation |

## 7. Checkouts, bookings and payments

### `checkouts`

A checkout is one visitor's set of held seats for one showtime.

| Column | Type | Notes |
|---|---|---|
| `showtime_id` | FK → showtimes | |
| `user_id` | FK → users, nullable | Set for customers, or when a guest signs in |
| `guest_id` | uuid, nullable | From the `sc_gid` cookie |
| `status` | `checkout_status` | |
| `expires_at` | timestamptz | `now()` + 8 minutes, set once when the checkout is created with its first seats; extended only once, at payment (BR-18) |
| `hold_extended_at` | timestamptz, nullable | When that one extension happened |

- `CHECK (user_id IS NOT NULL OR guest_id IS NOT NULL)`
- One active checkout per visitor (business rule BR-03), as partial unique indexes:
  - unique (`user_id`) `WHERE status = 'active' AND user_id IS NOT NULL`
  - unique (`guest_id`) `WHERE status = 'active' AND user_id IS NULL`

### `bookings`

| Column | Type | Notes |
|---|---|---|
| `reference` | text, unique | Short and readable, e.g. `SC-7KQ4M2` (random, no ambiguous characters) |
| `ticket_code` | text, unique | Random 128-bit value encoded in the QR code |
| `user_id` | FK → users | |
| `showtime_id` | FK → showtimes | |
| `checkout_id` | FK → checkouts, unique | |
| `status` | `booking_status` | |
| `people_count` | integer | Sum of seat capacities |
| `total_tnd` | integer | |
| `locale` | `locale` | Language of the ticket email |
| `checked_in_at` | timestamptz, nullable | |
| `checked_in_by` | FK → users, nullable | Door staff member |
| `cancelled_at` | timestamptz, nullable | |
| `cancel_reason` | `cancel_reason`, nullable | |

Indexes: (`user_id`, `created_at`), (`showtime_id`).

### `booking_seats`

Snapshot of what was sold, kept even after cancellation.

| Column | Type | Notes |
|---|---|---|
| `booking_id` | FK → bookings | |
| `seat_id` | FK → seats | |
| `seat_type` | `seat_type` | |
| `capacity` | smallint | |
| `price_tnd` | integer | Price at payment time |

Primary key: (`booking_id`, `seat_id`).

### `payments`

| Column | Type | Notes |
|---|---|---|
| `checkout_id` | FK → checkouts | |
| `booking_id` | FK → bookings, nullable | Null when the payment failed |
| `user_id` | FK → users | |
| `amount_tnd` | integer | |
| `status` | `payment_status` | |
| `provider` | text, default `simulated` | |
| `provider_ref` | text | Simulated reference |
| `idempotency_key` | text | From the `Idempotency-Key` header |
| `refunded_at` | timestamptz, nullable | |

| `card_brand` | text, nullable | `visa` or `mastercard`; null for refunds |
| `card_last4` | char(4), nullable | |

Unique: (`user_id`, `idempotency_key`).

### `payment_challenges`

One card entry waiting for its confirmation code ([04](04-booking-and-seat-holds.md) §9). The card number and security code are never stored.

| Column | Type | Notes |
|---|---|---|
| `checkout_id` | FK → checkouts | |
| `user_id` | FK → users | |
| `status` | `payment_challenge_status`, default `pending` | |
| `channel` | `code_channel` | Where the current code went |
| `sent_to` | text | Masked, as shown to the customer: `y•••••@example.com` or `+216 •• ••• 456` |
| `code_hash` | text | HMAC-SHA-256 of the current code |
| `code_expires_at` | timestamptz | 5 minutes after sending |
| `codes_sent` | smallint, default 1 | At most 3 |
| `last_sent_at` | timestamptz | A new code at most every 30 seconds |
| `wrong_attempts` | smallint, default 0 | 3 → `locked` |
| `total_tnd` | integer | The total the code confirms |
| `card_brand` | text | `visa` or `mastercard` |
| `card_last4` | char(4) | |

Partial unique index: one `pending` challenge per checkout.

## 8. Engagement

| Table | Columns | Rules |
|---|---|---|
| `ratings` | `user_id`, `film_id`, `stars` (1–5), `review` (≤ 1000 chars) | PK (`user_id`, `film_id`); allowed only after watching (checked by the service) |
| `watchlist_items` | `user_id`, `film_id`, `created_at` | PK (`user_id`, `film_id`) |
| `screening_feedback` | `booking_id` (unique), `user_id`, `showtime_id`, `cinema_id`, `screen_id`, `score` (1–5), `reasons` (`feedback_reason[]`), `comment` (≤ 1000 chars), `status` (`feedback_status`), `manager_note`, `handled_by` | `CHECK (score > 3 OR cardinality(reasons) > 0)`; within 7 days of the show (service) |

## 9. Assistant and audit

| Table | Columns | Notes |
|---|---|---|
| `assistant_usage` | `subject_key` (`user:<id>` or `guest:<id>`), `day` (date, Africa/Tunis), `messages` | PK (`subject_key`, `day`); daily limits |
| `audit_log` | `id` (bigserial), `actor_id`, `action`, `entity_type`, `entity_id`, `data` (jsonb), `created_at` | Back-office changes |

pg-boss creates and manages its own `pgboss` schema.

## 10. Migrations

- Drizzle schema files generate most migrations.
- **Custom SQL migrations** (`drizzle-kit generate --custom`) handle what Drizzle can't express:
  - the `citext` and `btree_gist` extensions
  - the showtime overlap exclusion constraint
  - any CHECK constraint or partial index that Drizzle's schema builder can't express
- Migrations run with `npm run db:migrate`; `npm run db:reset` drops, migrates and seeds the development database.
- Integration tests run against a separate test database, migrated before the test run.
