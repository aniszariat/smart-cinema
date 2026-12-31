# Smart Cinema: Product requirements

Status: agreed during planning (2026-12-25) · Version 1.4 (2026-12-30): demo staff and customers as built for the back office in F3 (1.3: card payment with test cards and a confirmation code by email or SMS (approved with the D2 prototype on 2026-12-30)) (1.2: deleting an account needs the password and waits until no booking is upcoming; 1.1: the register form asks to accept the terms of use)

Rules marked with `*` are defaults proposed while writing these docs. They were not discussed explicitly and can be changed freely.

## 1. Vision

Smart Cinema is a booking web app for a chain of cinemas in Tunisia. Customers browse films, choose a cinema and showtime, pick seats on a live seat map, pay, and receive an e-ticket with a QR code.

Two "smart" features set it apart:

- **Personal recommendations** that explain themselves ("Because you watched Inception").
- **An AI assistant** that understands requests like "a comedy tonight after 8pm for 3 people".

Version 1 is built as a real product for cinemas: production-minded code, security and tests. Payment is simulated and the data is dummy data.

## 2. Scope of version 1

**In scope**

- Multi-cinema chain: several cinemas, each with its own screens and seat layouts
- Guest browsing; sign-in asked only at payment
- Live seat map with 8-minute seat holds and strict concurrency control
- Simulated card payment confirmed with a one-time code (by email or SMS), e-ticket with QR code (in the app and by email), cancellation with simulated refund
- Ratings, watchlist, screening feedback
- Personal recommendations with reasons; AI assistant
- Back office for super admins and cinema managers; ticket scanning for door staff
- Reports dashboard
- 4 languages (French, Arabic, English, German) with full right-to-left support for Arabic
- Dark and light themes; phone-first customer pages
- Runs locally with Docker

**Out of scope (later versions)**

- Real payment provider
- Snacks and drinks, promo codes, loyalty points
- Social sign-in (Google, Facebook)
- VIP seats and wheelchair spaces (only Standard and Couple seats in v1)
- Native mobile apps, offline tickets, wallet passes
- Partial check-in (one QR code covers the whole booking)
- Cloud deployment

## 3. Users and roles

| Role | Who | Main abilities |
|---|---|---|
| Guest | Anyone not signed in | Browse films, cinemas and showtimes; open seat maps; hold seats; use the AI assistant (limited). Must sign in or register to pay. |
| Customer | Registered person | Everything a guest can do, plus pay and book, view tickets, cancel, rate films, keep a watchlist, give screening feedback, get personal recommendations. |
| Door staff | Employee of one cinema | Scan tickets for their cinema; look up a booking by reference. |
| Cinema manager | Manages one cinema | Manage their cinema's screens, seat layouts, prices, showtimes, bookings, door staff, screening feedback and reports. Never sees other cinemas. |
| Super admin | Runs the whole chain | Everything: all cinemas, the film catalogue, managers and staff, all reports, audit log. |

The film catalogue is shared by the whole chain and managed by super admins. Cinema managers schedule films but don't edit film details. `*`

### Permission summary

| Action | Guest | Customer | Door staff | Manager | Super admin |
|---|:-:|:-:|:-:|:-:|:-:|
| Browse, hold seats, use assistant | ✓ | ✓ | ✓ | ✓ | ✓ |
| Pay and book, cancel own bookings | | ✓ | | | |
| Rate, watchlist, screening feedback | | ✓ | | | |
| Scan tickets | | | own cinema | own cinema | all |
| Screens, layouts, prices, showtimes | | | | own cinema | all |
| Bookings (view, cancel with refund) | | | | own cinema | all |
| Door staff accounts | | | | own cinema | all |
| Cinemas, films, managers | | | | | ✓ |
| Reports and feedback | | | | own cinema | all |
| Audit log | | | | | ✓ |

## 4. Customer journey

The site never starts with a login wall. Guests browse and pick seats freely; authentication (JWT) is asked for only when they reach payment.

```mermaid
flowchart LR
  A[Browse films] --> B[Pick cinema and showtime]
  B --> C[Pick seats<br/>8-minute hold starts]
  C --> D{Signed in?}
  D -- No --> E[Sign in or register<br/>over the checkout page]
  E --> F[Simulated card payment and confirmation code]
  D -- Yes --> F
  F --> G[E-ticket with QR code<br/>in the app and by email]
```

## 5. Functional requirements

### 5.1 Browsing (guests and customers)

- **C-01 Home page:** featured film, "Now showing", "Coming soon", and a recommendations row (personal when signed in, "Popular this week" for guests).
- **C-02 Film list:** filters by cinema or city, date, genre, format (2D, 3D, IMAX, 4DX) and language version; search by title, actor or director.
- **C-03 Film page:** backdrop, poster, title (translated and original), synopsis, runtime, age rating, genres, average rating, director, producers, cast, trailer, and showtimes grouped by cinema.
- **C-04 Choosing a showtime:** choose a cinema (the last choice is remembered), then a date from a 14-day strip, then a time. Each time shows its format, language version (for example "VO, French subtitles" or "VF"), starting price, and an "almost full" tag when fewer than 15% of seats are left. `*`
- **C-05 Cinema pages:** list of cinemas with city, address, map link and screens, plus each cinema's schedule.

### 5.2 Seat selection

- **S-01 Live seat map:** shows the screen position, row labels and seat states: free, selected by you, held by someone else, booked, blocked. Changes made by other visitors appear in under 1 second.
- **S-02 Instant hold:** clicking a free seat holds it right away for that visitor. Clicking it again releases it.
- **S-03 Hold timer:** the hold lasts **8 minutes from the first seat picked** and is shared by every seat in that checkout. Adding seats doesn't extend it. A countdown is always visible, with warnings at 2 minutes and 1 minute. When it runs out, the seats are released and the customer is told.
- **S-04 Seat limit:** at most **10 people** per booking. A couple seat counts as 2.
- **S-05 Couple seats:** one unit for two people, sold at one price.
- **S-06 Guests can hold seats.** The hold is kept when they sign in or register at checkout, and the timer doesn't restart.
- **S-07 One showtime at a time:** a visitor can hold seats for one showtime at a time. Starting a hold on another showtime releases the first, after a confirmation.
- **S-08 Lost race:** if someone else takes a seat a moment earlier, the customer sees a clear message and the map refreshes.
- **S-09 Best available:** a "Best available" button picks the best free seats for a chosen number of people (the same algorithm the AI assistant uses).

### 5.3 Checkout and payment

- **P-01 Summary:** film, cinema, screen, date and time, seats, price per seat, and total in TND.
- **P-02 Sign-in at checkout:** if the visitor isn't signed in, a sign-in / register sheet opens over the checkout page. Seats and timer are kept.
- **P-03 Simulated card payment:** a card form (card number, expiry date as MM/YY, security code) and a "Pay 24 TND" button. The page says clearly that the payment is simulated and no money is taken. Only the test card numbers listed on the page are accepted, in the browser and on the server, so a real card is never sent. The card number and security code are never stored or logged; only the card brand and its last 4 digits are kept. In development (`PAYMENT_SIMULATE_FAILURES`), a test card that is always declined is listed too.
- **P-04 No duplicates:** double clicks or retries never create two bookings or two payments.
- **P-05 Expired hold:** if the hold expires before payment, payment is refused and the customer goes back to the seat map.
- **P-06 Price check:** if a price changed while seats were held, the customer sees the new total before paying.
- **P-07 Confirmation code:** once the card is accepted, a 6-digit code goes to the customer's email, or by SMS to their mobile, as chosen in the account (A-07; email by default). Entering it confirms the payment and creates the booking. The customer can ask for a new code, have an SMS code sent by email instead, or change the card. Rules in BR-18.

### 5.4 E-tickets and bookings

- **T-01 Confirmation:** after payment, a confirmation page shows the e-ticket: QR code, booking reference (for example `SC-7KQ4M2`), film, cinema, screen, date and time, seats and total.
- **T-02 Email:** the same ticket is emailed in the customer's language, with the QR code included.
- **T-03 My tickets:** upcoming and past bookings. Past bookings invite the customer to rate the film and the screening.
- **T-04 One QR code per booking** covers all its seats.
- **T-05 Cancellation:** customers can cancel **up to 3 hours before the showtime**. They get a full simulated refund, the seats are freed immediately, and a cancellation email is sent.
- **T-06 Cancelled showtime:** if a cinema cancels a showtime, all its bookings are cancelled and refunded automatically, and customers are emailed.
- **T-07 Calendar:** customers can add the booking to their calendar (.ics file). `*`

### 5.5 Account

- **A-01 Register:** first name, last name, email, password, preferred language (the interface language when they register). The form also asks to accept the terms of use.
- **A-02 Favourite genres:** asked on the confirmation page after the first booking and editable in the profile. They aren't asked during checkout, because the hold timer is running. `*`
- **A-03 Sign in:** email and password, using JWT (details in [02-architecture.md](02-architecture.md#5-authentication-and-authorization)). Customers stay signed in for 30 days unless they sign out.
- **A-04 Email verification:** a link in the welcome email. The first booking is allowed before verification; later bookings require a verified email.
- **A-05 Password reset** by email.
- **A-06 Profile:** name, language, theme (dark or light), favourite genres, change password, delete account. Deleting asks for the password and is refused while the customer has an upcoming booking: they cancel it or wait until after the show.
- **A-07 Payment codes:** in the account preferences, "Send payment codes by email or SMS" and an optional Tunisian mobile number (+216 and 8 digits), used only for these codes. SMS needs a number. Email is the default. `*`

### 5.6 Ratings, watchlist and screening feedback

- **R-01 Ratings:** customers rate a film from 1 to 5 stars, with an optional short review, after watching it (they had a booking for that film and the showtime has ended).
- **R-02 Watchlist:** add or remove films. Films on the watchlist show an "On your watchlist" badge and feed recommendations.
- **R-03 Screening feedback:** after a showtime ends, the customer can rate the *screening experience* (not the film) from 1 to 5 and pick reasons: sound, picture, background noise, cleanliness, seat comfort, temperature, staff, other. They can add a comment. A score of 3 or lower requires at least one reason. Feedback is linked to the cinema, screen and showtime, is allowed once per booking, and only within 7 days of the show. `*`
- **R-04 Invitation:** after the show, an email invites the customer to rate the film and the screening.

### 5.7 Recommendations

- **RC-01** Signed-in customers see a "Recommended for you" row on the home page, and "You might also like" on film pages.
- **RC-02** Signals: past bookings, ratings, favourite genres, watchlist, popularity.
- **RC-03** Every recommendation shows its reason, for example "Because you watched Inception", "Because you like sci-fi", "On your watchlist", or "Popular this week at Pathé Sousse".
- **RC-04** Guests and new customers without history see popular and highly rated films.

Details: [05-smart-features.md](05-smart-features.md).

### 5.8 AI assistant

- **AI-01** A chat button on every customer page opens the assistant panel. It works in the 4 languages.
- **AI-02** It understands natural requests: type of film, date and time, cinema or city, number of people, format, language version.
- **AI-03** It answers only from real data (films, showtimes, seats, prices) fetched from the system, and never makes up showtimes.
- **AI-04** It returns cards: showtime cards ("Choose seats") and seat suggestions ("Select these seats"). Clicking a seat suggestion opens the seat map with those seats held; the customer reviews them and pays.
- **AI-05** The assistant never books, holds or pays by itself. Every action comes from the customer's own click.
- **AI-06** Usage limits: guests 10 messages per day, customers 50 per day (configurable). `*`
- **AI-07** If the AI settings (model, base URL, API key) aren't filled in, the chat button is hidden.

Details: [05-smart-features.md](05-smart-features.md).

### 5.9 Door staff

- **D-01** A scanner page uses the phone camera. Staff can only scan tickets for their own cinema.
- **D-02** Scan results:
  - **Valid:** shows the film, screen, time, seats and number of people
  - **Already used:** shows when and by whom
  - **Wrong cinema**
  - **Too early:** scanning opens 60 minutes before the start `*`
  - **Too late:** scanning closes 30 minutes after the start `*`
  - **Cancelled**
  - **Unknown ticket**
- **D-03** Manual lookup by booking reference.
- **D-04** A ticket can be checked in only once.

### 5.10 Back office

- **AD-01 Cinemas** (super admin): name, city, address, map coordinates, phone, pre-show minutes (ads and trailers before the film, default 15), cleaning minutes between shows (default 15), active or not.
- **AD-02 Screens:** name, supported formats (2D, 3D, IMAX, 4DX).
- **AD-03 Seat layout editor:**
  - a grid where the admin places Standard and Couple seats; empty cells are aisles
  - row labels and seat numbers are generated automatically and can be edited
  - a preview shows the map as customers will see it
  - saving creates a new layout version, used by showtimes created afterwards
- **AD-04 Films** (super admin): created by hand (text in 4 languages, genres, people, poster, backdrop, trailer, runtime, age rating, release date) or imported from TMDB by search. Imported data stays editable.
- **AD-05 Price lists:** one per cinema, with a price for each format and seat type, in whole TND.
- **AD-06 Showtimes:**
  - create a showtime: film, screen, date and time, format, language version
  - create repeating times over a date range in bulk
  - the end time is calculated from the runtime plus pre-show minutes
  - the system rejects overlaps, including cleaning time
  - a timeline view per screen and day
  - cancelling a showtime cancels and refunds its bookings
  - single seats can be blocked for a showtime (for example, a broken seat)
- **AD-07 Bookings:** search by reference, customer email or showtime; view details; cancel with refund (admins aren't limited by the 3-hour rule).
- **AD-08 Staff accounts:** super admins manage managers and door staff; managers manage door staff of their own cinema. New staff get an invitation email with a set-password link.
- **AD-09 Screening feedback inbox:** filter by cinema, screen, reason and date; mark as acknowledged or resolved; add an internal note.
- **AD-10 Reports dashboard** (see 5.11).
- **AD-11 Audit log:** who changed what and when, for every back-office change. Visible to super admins.

### 5.11 Reports

- **RP-01** Revenue per cinema and per film.
- **RP-02** Occupancy per showtime (people booked ÷ capacity), with averages per film, cinema and screen.
- **RP-03** Most popular films (tickets sold) and most popular screen types / formats (2D, 3D, IMAX, 4DX).
- **RP-04** Screening feedback summary: average score, and complaints by reason, per screen.
- **RP-05** Filters: date range, cinema (managers are locked to their own), film. CSV export.

Revenue counts confirmed bookings only; refunded bookings are excluded.

## 6. Business rules

| ID | Rule | Value |
|---|---|---|
| BR-01 | Seat hold duration | 8 minutes from the first seat picked; shared by the whole checkout (extended once at payment, see BR-18) |
| BR-02 | Maximum people per booking | 10 (a couple seat counts as 2) |
| BR-03 | Active holds per visitor | One showtime at a time |
| BR-04 | Customer cancellation | Up to 3 hours before the start; full simulated refund |
| BR-05 | Prices | Whole TND (integers, no decimals). Set per cinema × format × seat type. The price is saved on the booking at payment time. |
| BR-06 | Showtime end time | Start + film runtime + cinema pre-show minutes |
| BR-07 | Spacing between shows | The next show on the same screen can start only after the previous end + cleaning minutes |
| BR-08 | Ticket sales close | At the showtime start `*` |
| BR-09 | Check-in window | From 60 minutes before the start to 30 minutes after `*` |
| BR-10 | Ticket use | Once |
| BR-11 | Email verification | Not needed for the first booking; required for later bookings |
| BR-12 | Ratings | Only after watching; one per film per customer; editable |
| BR-13 | Screening feedback | One per booking, within 7 days; a score of 3 or lower requires a reason `*` |
| BR-14 | AI assistant limits | Guests 10 messages/day, customers 50/day `*` |
| BR-15 | Time zone and clock | Africa/Tunis; 24-hour clock |
| BR-16 | Languages | French, Arabic, English, German. Default French `*`. Missing film text falls back to English. |
| BR-17 | Digits | Latin digits (0–9) in every language, including Arabic `*` |
| BR-18 | Payment codes | 6 digits, valid 5 minutes. 3 wrong entries end the attempt: the card is entered again. A new code at most every 30 seconds and 3 codes per card entry; a new code replaces the previous one. If less than 2 minutes are left on the hold when a code is sent, the hold is extended to 2 minutes from then, once per checkout. `*` |

## 7. Non-functional requirements

- **Concurrency:** a seat can never be held by, or sold to, two people. Proven by automated tests.
- **Real-time:** seat changes reach other viewers in under 1 second.
- **Performance:** customer pages usable within 2.5 s on a mid-range phone over 4G; common API reads under 300 ms (p95, local).
- **Security:**
  - OWASP Top 10 basics
  - passwords hashed with argon2id
  - short-lived JWT access tokens with rotating refresh tokens
  - rate limits
  - role and cinema checks on every back-office request
- **Accessibility:** WCAG 2.2 AA. The seat map works with a keyboard and a screen reader.
- **Languages:** 4 languages, with a full right-to-left layout for Arabic.
- **Responsive:** customer pages phone-first (from 360 px wide), back office computer-first, scanner on phones.
- **Reliability:** holds expire correctly even after a server restart, because expiry is stored in the database.
- **Privacy:** minimal personal data; no card numbers or security codes stored (only the brand and last 4 digits); the mobile number is optional and used only for payment codes; account deletion available.
- **Maintainability:** strict TypeScript, automated tests, decisions documented in `docs/`.

## 8. Dummy data for development

All names below are used as demo data only. Screen counts, formats, addresses and prices are invented.

### Cinemas

| Cinema | City | Screens | Formats |
|---|---|---|---|
| Pathé Azur City | Ben Arous | 8 | 2D, 3D, IMAX, 4DX |
| Pathé Tunis City | Ariana | 7 | 2D, 3D, IMAX |
| Pathé Sousse | Sousse | 6 | 2D, 3D, 4DX |
| Le Colisée | Tunis | 1 | 2D |
| Ciné Jamil | El Menzah 6, Tunis | 2 | 2D, 3D |
| Ciné Madart | Carthage | 1 | 2D |

Seat layouts vary by screen size (roughly 80 to 300 seats), with couple seats in the back row of most screens.

### Example price lists (TND)

| Cinema | 2D std / couple | 3D std / couple | IMAX std / couple | 4DX std / couple |
|---|---|---|---|---|
| Pathé (all three) | 14 / 26 | 17 / 32 | 22 / 42 | 25 / 48 |
| Ciné Jamil | 10 / 18 | 12 / 22 | – | – |
| Le Colisée, Ciné Madart | 8 / 15 | – | – | – |

### Films

About 24 American films with real titles, directors, producers and cast. The seed sets some as "now showing" and some as "coming soon", with release dates relative to the day the seed runs.

| Film | Year | Director | Main cast | Genres |
|---|---|---|---|---|
| Inception | 2010 | Christopher Nolan | Leonardo DiCaprio, Joseph Gordon-Levitt, Elliot Page | Sci-fi, Thriller |
| Interstellar | 2014 | Christopher Nolan | Matthew McConaughey, Anne Hathaway, Jessica Chastain | Sci-fi, Drama |
| The Dark Knight | 2008 | Christopher Nolan | Christian Bale, Heath Ledger | Action, Crime |
| Oppenheimer | 2023 | Christopher Nolan | Cillian Murphy, Emily Blunt, Robert Downey Jr. | Drama, History |
| Dune: Part Two | 2024 | Denis Villeneuve | Timothée Chalamet, Zendaya, Austin Butler | Sci-fi, Adventure |
| La La Land | 2016 | Damien Chazelle | Ryan Gosling, Emma Stone | Musical, Romance |
| Whiplash | 2014 | Damien Chazelle | Miles Teller, J.K. Simmons | Drama, Music |
| The Shawshank Redemption | 1994 | Frank Darabont | Tim Robbins, Morgan Freeman | Drama |
| Pulp Fiction | 1994 | Quentin Tarantino | John Travolta, Uma Thurman, Samuel L. Jackson | Crime |
| Forrest Gump | 1994 | Robert Zemeckis | Tom Hanks, Robin Wright | Drama, Romance |
| Top Gun: Maverick | 2022 | Joseph Kosinski | Tom Cruise, Miles Teller | Action |
| Barbie | 2023 | Greta Gerwig | Margot Robbie, Ryan Gosling | Comedy, Fantasy |
| Everything Everywhere All at Once | 2022 | Daniel Kwan, Daniel Scheinert | Michelle Yeoh, Ke Huy Quan | Sci-fi, Comedy |
| Get Out | 2017 | Jordan Peele | Daniel Kaluuya | Horror, Mystery |
| A Quiet Place | 2018 | John Krasinski | Emily Blunt, John Krasinski | Horror, Sci-fi |
| Knives Out | 2019 | Rian Johnson | Daniel Craig, Ana de Armas | Mystery, Comedy |
| The Social Network | 2010 | David Fincher | Jesse Eisenberg, Andrew Garfield | Drama |
| The Matrix | 1999 | The Wachowskis | Keanu Reeves, Laurence Fishburne, Carrie-Anne Moss | Sci-fi, Action |
| Jurassic Park | 1993 | Steven Spielberg | Sam Neill, Laura Dern, Jeff Goldblum | Adventure, Sci-fi |
| Back to the Future | 1985 | Robert Zemeckis | Michael J. Fox, Christopher Lloyd | Sci-fi, Comedy |
| The Godfather | 1972 | Francis Ford Coppola | Marlon Brando, Al Pacino | Crime, Drama |
| Coco | 2017 | Lee Unkrich | (animation) | Animation, Family |
| Inside Out 2 | 2024 | Kelsey Mann | (animation) | Animation, Family |
| Spider-Man: Across the Spider-Verse | 2023 | Joaquim Dos Santos, Kemp Powers, Justin K. Thompson | (animation) | Animation, Action |

Producers, writers, composers, runtimes, age ratings and synopses (4 languages) are filled in by the seed script and checked when it's written.

**Images:** the seed uses generated placeholder posters (the title on a brand-coloured background), so no copyrighted images are stored. Real posters and backdrops come from the TMDB import once a TMDB API key is configured.

### People and activity

- 1 super admin, 1 manager per cinema, 1–2 door staff per cinema; Pathé Azur City, the cinema the demo manager runs, has 5 (one turned off) and 2 invitations waiting (one expired), as in the approved back-office design
- About 40 demo customers: 2 written by hand to try the customer area (one with upcoming, past and cancelled tickets, ratings and a watchlist; one new account), and 38 regulars generated around the day the data is made, each with a home cinema, 4 to 9 bookings over the past four weeks (mostly checked in, some no-shows and cancellations), a few upcoming ones and screening feedback, so the dashboard, reports and feedback inbox have data from day one. Over the last 10 days one screen (Pathé Azur City, Salle 3) collects sound complaints, which the feedback report highlights. Only the hand-written accounts rate films and keep a watchlist, so the recommendations shown to them stay predictable
- Showtimes for the next 14 days on every screen (4–5 shows per screen per day)
- Demo account emails and passwords are defined in the seed configuration, not in these docs
