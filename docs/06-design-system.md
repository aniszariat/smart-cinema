# Smart Cinema: Design system

Status: agreed during planning (2026-12-25), token names fixed in phase F1 (2026-12-28) · Version 1.14 (2026-12-30: the ticket scanner) · 1.13 (2026-12-30: bookings, staff, the screening-feedback inbox and the audit log) · 1.12 (2026-12-30: the showtime planner and the showtime page) · 1.11 (2026-12-30: the films pages and the TMDB import) · 1.10 (2026-12-30: the cinema pages and how the seat layout editor works) · 1.9 (2026-12-30: what the dashboard compares and the reports page's filters and exports) · 1.8 (2026-12-30: the back office's strings in their own translation set; its sidebar collapses to icons from 1024 px and opens as a drawer below) · 1.7 (2026-12-30: time axes stay left to right in every language, approved with the D3 prototype on 2026-12-30) · 1.6 (2026-12-30: card payment form and confirmation-code step, payment codes in the account; approved with the D2 prototype on 2026-12-30) · 1.5 (D2 customer screens) · 1.4 (sign-in at checkout) · Direction: **Crimson velvet**

## 1. Principles

- **Cinematic:** deep charcoal surfaces and a curtain-red accent. The films' own posters and backdrops bring the colour.
- **Content first:** large posters and backdrops; the interface stays calm around them.
- **One accent:** red marks the main action on each screen and nothing else competes with it.
- **Fast and clear booking:** every step shows where the customer is, what they've chosen and what it costs.
- **Made for everyone:** 4 languages, right-to-left Arabic, WCAG 2.2 AA, phone-first.

## 2. Brand

- **Name:** Smart Cinema.
- **Logo mark:** a crimson rounded square with a white play triangle and a small gold four-point spark in the top-right corner. The play button stands for cinema; the spark stands for the smart features.
- **Wordmark:** "Smart Cinema" in IBM Plex Sans Condensed Medium. "Smart" is in the text colour and "Cinema" in crimson.
- **Versions:** dark background (default) and light background. The light version uses the deeper button red for the mark.
- **Usage:**
  - minimum size 24 px for the mark
  - clear space around the logo equal to a quarter of the mark's width
  - the favicon is the mark alone
- **Files:** the mark is `apps/web/public/favicon.svg` (it follows the system light or dark setting) and the `LogoMark` component; the `Logo` component sets the wordmark in the self-hosted font, always left to right.

## 3. Colour tokens

All colours are CSS variables, switched by `data-theme="dark"` (default) or `data-theme="light"` on `<html>`. They live in `apps/web/src/styles/index.css` as Tailwind theme colours, so each one is also a utility (`bg-surface`, `text-muted`, `border-border-strong`); Tailwind's own palette is turned off.

| Token | Dark | Light | Used for |
|---|---|---|---|
| `--color-bg` | `#140F12` | `#FBF8F8` | Page background |
| `--color-surface` | `#22191D` | `#FFFFFF` | Cards, panels |
| `--color-surface-raised` | `#2C2126` | `#FFFFFF` + soft shadow | Sheets, menus, dialogs |
| `--color-border` | `#3A2B31` | `#EADFE1` | Borders and dividers |
| `--color-border-strong` | `#7A6670` | `#9C8A90` | Outlined buttons, inputs, chips |
| `--color-hover` | `#2C2126` | `#F4ECEE` | Hover background of plain buttons and menu items |
| `--color-text` | `#F7F2F3` | `#1C1417` | Main text |
| `--color-muted` | `#AC9DA3` | `#6E5F64` | Secondary text |
| `--color-brand` | `#E23A46` | `#E23A46` | Highlights, large decorative text |
| `--color-logo` | `#E23A46` | `#C8202E` | The logo mark's square |
| `--color-primary` | `#C8202E` | `#C8202E` | Filled buttons (white text) |
| `--color-primary-hover` | `#DB2F3D` | `#A91A26` | Button hover |
| `--color-link` | `#F26B74` | `#B01E2B` | Links and red text |
| `--color-gold` | `#F2B84B` | `#B7791F` | Star ratings and small highlights (icons and large numbers only) |
| `--color-success` | `#4CC38A` | `#1E7F4F` | Valid ticket, confirmations |
| `--color-warning` | `#F5A524` | `#9A5B00` | Timer warnings, "almost full" |
| `--color-danger` | `#FF7A7A` | `#B42318` | Errors; always shown with an icon and text, so it's never confused with the brand red |
| `--color-focus` | `#F26B74` | `#B01E2B` | Focus ring |
| `--color-inverse-success`, `-warning`, `-danger` | `#1E7F4F`, `#9A5B00`, `#B42318` | `#4CC38A`, `#F5A524`, `#FF7A7A` | Icons on toasts, which use the text colour as their background |
| `--color-scan-valid`, `-used`, `-refused` | `#1E7F4F`, `#9A5B00`, `#B42318` | the same | The scanner's full-screen results, with white text, in both themes |

**Why two reds:** white text on the bright crimson `#E23A46` isn't quite readable enough for small text, so filled buttons use the deeper `#C8202E` (contrast above 5:1). Red text on dark backgrounds uses the lighter `#F26B74` for the same reason.

### Seat colours

| Token | Dark | Light | Seat state | Extra cue (never colour alone) |
|---|---|---|---|---|
| `--color-seat-available` | outline `#AC9DA3` | outline `#8A7A80` | Free | Empty seat shape |
| `--color-seat-selected` | `#C8202E` | `#C8202E` | Selected by you | Check mark |
| `--color-seat-held` (icon `--color-seat-held-ink`) | `#6B2A30` (`#F3C9CD`) | `#F3C9CD` (`#6B2A30`) | Held by someone else | Small lock icon |
| `--color-seat-booked` (icon `--color-seat-booked-ink`) | `#3A2D32` (`#AC9DA3`) | `#DDD3D6` (`#6E5F64`) | Booked | Filled, not clickable |
| `--color-seat-booked` | `#3A2D32` | `#DDD3D6` | Blocked by the cinema | Small cross icon |

A couple seat is drawn as one wide seat (two units joined), with the same state colours.

## 4. Typography

| Use | Latin (FR, EN, DE) | Arabic |
|---|---|---|
| Headings | IBM Plex Sans Condensed | IBM Plex Sans Arabic |
| Text and interface | IBM Plex Sans | IBM Plex Sans Arabic |

All three are free, open-licence fonts. They're **self-hosted** through `@fontsource` packages, with no requests to Google at runtime, which is faster and more private.

| Level | Size / line height | Weight | Font |
|---|---|---|---|
| Display (hero titles) | 40 / 44 | 600 | Condensed |
| H1 | 32 / 40 | 600 | Condensed |
| H2 | 24 / 32 | 500 | Condensed |
| H3 | 20 / 28 | 600 | Sans |
| Body | 16 / 24 | 400 | Sans |
| Small | 14 / 20 | 400 | Sans |
| Caption | 12 / 16 | 400 | Sans |

- Arabic uses IBM Plex Sans Arabic at every level (there's no condensed Arabic) with about 10% more line height.
- Prices, times and the countdown use tabular figures (`font-variant-numeric: tabular-nums`) so digits don't jump.
- In code each level is a utility, `text-display` to `text-caption`, with its size, line height and weight; headings add `font-heading`. Tabular figures are the `num` utility.
- Text blocks are at most about 70 characters wide.

## 5. Layout and spacing

- **Base unit:** 4 px. Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- **Breakpoints:** 360 (smallest supported), 640, 768, 1024, 1280. Content is at most 1280 px wide.
- **Corner radius:** 8 px for controls, 12 px for cards, 16 px for sheets and dialogs, fully round for chips and pills.
- **Depth:** in dark mode, lighter surfaces plus borders; in light mode, borders plus a soft shadow on raised elements.
- **Touch targets:** at least 44 × 44 px. Seats can be smaller on the overview, but the map zooms so they're comfortable to tap.

## 6. Motion

- **Durations:** 120 ms (small feedback), 200 ms (standard), 320 ms (sheets and panels).
- **Easing:** `cubic-bezier(0.2, 0, 0, 1)` (fast start, gentle stop).
- Only `transform` and `opacity` are animated.
- **Moments:**
  - picking a seat gives a quick scale pulse
  - other people's seat changes fade in
  - sheets slide up on phones
  - the countdown turns to the warning colour at 2:00
  - the scanner's line sweeps down the viewfinder and back (2.4 s); with reduced motion it stays at the top
- With `prefers-reduced-motion`, there's no scaling or sliding, only instant changes or simple fades.

## 7. Languages and right-to-left

- **Language and direction:** `<html lang="…" dir="…">` follows the URL language (`/fr`, `/ar`, `/en`, `/de`).
- **Logical CSS only:** `margin-inline-start` rather than `margin-left`; Tailwind's `ms-*`, `pe-*`, `start-*`, `end-*` utilities.
- **Icons:** arrows and chevrons are mirrored in Arabic. The play icon, logos, QR codes and media controls are never mirrored.
- **The seat map always stays left-to-right** (`dir="ltr"` on the map), because it shows the real room as seen from the screen. Row labels and legends around it follow the language.
- **Time axes stay left-to-right too:** the showtime planner's day timeline and the revenue-per-day chart run from left to right in every language; their labels follow the language (approved with the D3 prototype on 2026-12-30).
- **Dates and times:** `Intl.DateTimeFormat` in the Africa/Tunis time zone, 24-hour clock, Latin digits in every language (`numberingSystem: 'latn'` for Arabic).
- **Prices:** one helper, `formatPrice`, used everywhere (TND, no decimals, Latin digits).
- **Long words:** German text runs about 30% longer, so buttons and chips size to their content and wrap cleanly.
- **Plurals:** i18next plural rules handle each language, including Arabic's six plural forms.
- **Checks:** a script checks that all 4 translation files have the same keys.
- **Back office:** its strings live in their own set (`locales/admin/{fr,ar,en,de}.json`, the i18next namespace `admin`), loaded with the back office so customers never download them. The scanner's strings have their own small set too (`locales/scanner`, namespace `scanner`), so door staff phones download neither the back office's nor more than they need. The check script checks the three sets.

## 8. Components

Built with Tailwind CSS and Radix UI primitives (for accessible dialogs, menus, popovers, tabs, tooltips):

| Group | Components |
|---|---|
| Actions | Button (primary, secondary, ghost, danger), IconButton (always with a tooltip and an accessible label) |
| Forms | TextField and Select (always with a visible label), Checkbox, RadioGroup, PasswordField, inline field errors |
| Selection | DateStrip (14 days), TimeChip (time + format + version), Chip, SegmentedControl |
| Display | FilmPoster card, Badge (format, version, age rating), RatingStars, Avatar, Skeleton, EmptyState |
| Feedback | Toast, inline Alert, CountdownTimer |
| Overlays | Sheet (phones), Dialog, Popover, Menu, Tooltip |
| Booking | SeatMap, SeatLegend, BookingSummary, QRTicket |
| Navigation | Header, LanguageSwitcher, ThemeToggle, Tabs, admin Sidebar |
| Back office | DataTable (sorting, filters, pagination), StatCard, chart wrappers, LayoutEditor, ShowtimeTimeline |
| Assistant | AssistantButton, AssistantPanel, message bubbles, assistant cards |

## 9. Key screens

### Customer (designed for phones first)

- **Home:**
  - header with the logo, language switcher and account (signed in: an initials button whose menu holds My tickets, Watchlist, Account and Sign out); while seats are held, a hold reminder on every other page (time left, turning to the warning colour at 2:00) that leads back to the seat map
  - the featured film's backdrop with "Book now"
  - a cinema and date picker
  - "Now showing" grid (2 columns on phones, 4–6 on computers)
  - "Recommended for you" row with the reason under each poster
  - "Coming soon" row
  - the assistant button
- **Film page:**
  - backdrop and poster, title, badges, rating, synopsis
  - a cast row with photos, and a "Watch trailer" button that opens the trailer page in a new tab (hidden when the film has none)
  - showtimes: cinema picker (last choice remembered), date strip, time chips grouped by format and version
- **Seat map:**
  - film, cinema and time at the top, then a curved screen line and the seat grid (pinch to zoom on phones) with its legend
  - a "Best available" button with a party-size picker
  - a sticky bottom bar: countdown, chosen seats ("F7, F8"), total, and a "Continue" button
- **Checkout:**
  - a summary card and the countdown
  - for a guest, the sign-in / register sheet opens on arrival; closed, it leaves a "Sign in to pay" card with "Sign in" and "Create account"
  - "Forgot password?" works inside the sheet, so the hold isn't lost; the full sign-in and register pages link to each other instead of using tabs
  - the sheet shows the time left on the hold; the header's "Sign in" button (in the menu on phones) opens the same sheet from any page
  - a payment card with the card form: card number (grouped by 4, the brand shown once recognised), expiry date (MM/YY) and security code, each with its own label and blur-first errors, all left to right in every language; a note says the payment is simulated and no money is taken, and gives the test card with a "Use the test card" button that fills the form; in development, the always-declined test card is listed under a "Development only" badge
  - "Pay 24 TND" checks the card and turns the card into the code step: "Enter the code we sent to y•••••@example.com" (or "by SMS to +216 •• ••• 456"), one 6-digit field (`autocomplete="one-time-code"`), "Confirm payment", "Send a new code" (counting down 30 seconds), "Send it by email instead" for an SMS code, and the card's brand and last 4 digits with "Change card"; with the mock API, a "Development only" notice shows the code
  - code errors sit under the field ("That code isn't right. 2 tries left."); after 3 wrong codes, or with no new code left, the card form comes back with an alert
  - payment errors appear above the card: "The price changed" shows the old total struck through beside the new one; "Confirm your email" offers "Resend the link" and "I've confirmed it", keeping the seats held
- **Ticket:**
  - a large QR code on a white tile, even in dark mode, so scanners read it easily, with a "turn up your brightness" hint
  - the booking reference and details, and "Add to calendar"
  - "Cancel booking" with the rule spelled out ("Free cancellation until 18:15")
- **My tickets:** "Upcoming" and "Past" tabs. Past bookings show "Rate the film" and "How was the screening?". Cancelled bookings are listed under Past, saying who cancelled and the refund.
- **Watchlist:** each film with its next showing or release date, "See showtimes" and "Remove"; films on it carry an "On your watchlist" badge elsewhere. Staff accounts don't keep a watchlist: they get no button on film pages and no link in the account menu, and the page takes them to the films.
- **Account:** profile; preferences (language, theme, and payment codes: email or SMS, with an optional mobile number); favourite genres; password; delete account.
- **Assistant panel:** see [05-smart-features.md](05-smart-features.md#b1-the-experience).

### Door staff (phones)

- A full-screen camera view with a large result screen after each scan:
  - green with a check mark for valid
  - amber for already used
  - red with a cross for every other problem
- Each result has a clear title, short details, and a vibration.
- A field to type a booking reference by hand.
- **As built (F3-08, the approved D3 screens):** `/:lang/staff/scan`, phone first; on a computer the camera fills the width and the controls stay in a centred column. Door staff, managers and super admins use it.
  - **Header:** the logo, "Ticket check", the cinema and the person's name ("All cinemas" for a super admin, who can check tickets at every cinema), the language menu, "Back office" for managers and super admins, and "Sign out". The header and the bottom panel follow the theme; the camera area is always dark.
  - **Camera:** the back camera fills the area, darkened around a 260 px viewfinder with a sweeping line; under it, on a dark backing, "Point the camera at the QR code on the ticket." and the entry window. "Checking the ticket…" shows in the viewfinder only if the answer takes more than a moment. When the camera can't open, the reason takes its place: blocked by the browser's permission, no camera, an http:// address (browsers open the camera only on https and localhost) or another app holding it, with "Try again" where it can help, and always the reference field below. The camera turns off on the result and lookup screens and while the page is hidden.
  - **One answer per ticket:** while a code is being checked, the camera keeps reading but sends nothing; after "Scan the next ticket", the ticket just answered is ignored for 3 seconds, as it is often still in front of the camera. A failed request shows "The ticket couldn't be checked…" and the same ticket is tried again after 2.5 seconds.
  - **Results:** the title, one sentence and the rows of the approved screens. Valid: "Let them in: 2 people." with the film, screen, time, seats (a line per seat type, couple seats named), people and check-in time. Already used: when ("today at 19:04") and by whom. Cancelled: who cancelled (the customer, the cinema, or the showtime was cancelled). Too early and too late: when entry opens or closed, with the 60 and 30 minutes. Wrong cinema: the ticket's cinema. Unknown: ask for the reference. Times say "Today", "Tomorrow" or "Yesterday", else the date. Vibration: one short buzz for valid, two for already used, two long ones for the rest. "Scan the next ticket" has the focus.
  - **Last scan:** the camera screen keeps the last answer ("Last scan: valid · 2 people", then film · screen · time · seats · at 19:12); tapping it shows that result again, without vibrating. A lookup's "See why" doesn't replace it.
  - **Lookup:** the reference field takes capitals and digits as typed, with or without "SC-" (typing the dash takes another keyboard on a phone), and opens with the keyboard. A wrong format or a reference that isn't a booking of the person's cinema says so under the field. A booking found shows its screen, time, seats, people and status, then "Check in 2 people" in green, or "See why" in the colour of the result it leads to, which opens that result screen.

### Back office (computers first, still usable on tablets)

- **Layout:** a sidebar that can collapse, and a top bar with a cinema switcher (super admin) or a fixed cinema name (manager).
  - from 1024 px the sidebar sits beside the page and collapses to a 72 px column of icons, each named in a tooltip; the choice is remembered
  - below 1024 px a menu button in the top bar opens the sidebar as a panel from the start side
  - the top bar wraps onto two lines on phones; below 1280 px the language select shows a globe instead of its "Language" text, which stays its accessible name
- **Dashboard:** for the cinema chosen in the top bar (a manager's own)
  - stat cards: revenue today and over the last 7 days, tickets today, average occupancy today, screening feedback score over the last 7 days. Each compares with the same weekday a week earlier, or with the 7 days before: a rise is green with an up arrow, a fall muted with a down arrow, and with nothing earlier to compare the card says so
  - charts: revenue by cinema over 7 days (shown only with every cinema), revenue per day over 14 days (each day's amount on hover, with the arrow keys, and as text for screen readers), top films and popular formats over 7 days
  - tonight's next showtimes, each with how full it is ("Almost full" as customers see it), and the 3 latest screening reviews with a link to the inbox
- **Reports:** period (typed, or last 7 days, this month, last month), cinema (super admins; the same choice as the top bar's) and film filters; the period and film stay in the address. Totals (revenue, tickets with the share of each format, average occupancy, refunds left out), revenue per cinema and per film (the top 8, then the rest added up), occupancy grouped by cinema, film, screen or showtime, and feedback per screen with complaint counts of 8 or more highlighted. "Export CSV" offers each report as a file named after it and its period (`revenue-2026-12-01-2026-12-30.csv`)
- **Lists:** data tables with filters, search and CSV export.
- **Films** (super admins): the list, newest release first, searches by title, director or actor and filters by status (now showing, coming soon, not showing, not published), genre and "missing translations only", kept in the address, 20 films a page; each row shows which languages have their title and synopsis. The film form has a tab per language, named in its own language and marked "Empty" or "Incomplete" (English needs a title), the details, the people (crew first, then the cast in billing order), publishing, and the poster, backdrop and trailer as links with a preview; a new film starts unpublished, and saving opens the tab of the first wrong field. "Import from TMDB" (shown only when a TMDB key is set) searches TMDB, shows a result's details and which languages TMDB has, and imports it unpublished once an age rating is chosen; a film already in the catalogue links to its page.
- **Cinemas:** the list (super admins) searches by name or city and filters by status. "Add a cinema" opens the cinema form in a side panel; a new cinema starts turned off, with 15 minutes of pre-show and of cleaning. A cinema's page holds its details (a form for super admins, read only for its manager), its screens (added and changed in a dialog: name unique in the cinema, at least one format, on or off) and its price list, one whole-dinar price per seat type for each format of its screens that have a seat layout.
- **Seat layout editor:**
  - a grid canvas with tools: standard seat, couple seat, eraser, and labels and numbers. The mouse can paint standard seats or erase by dragging; the arrow keys move between cells
  - row labels (A, B, C…) and seat numbers (1, 2, 3… in each row) follow the order unless typed in; two seats with the same name stop the save, with a message naming them
  - "Add a row" and "Add a column" grow the grid (at most 30 × 40; a screen without seats starts at 10 × 18); saving leaves out empty rows and columns at the edges
  - a live seat count and capacity, the saved versions with how many upcoming showtimes still use each, and a customer-view preview: the customers' seat map, where seats can be picked to try it out
  - "Save as new version"; leaving with unsaved changes asks first
- **Showtime planner:**
  - a timeline per screen for one day, with each show's cleaning time drawn as a hatched block, cancelled shows dashed and crossed out, and a line at the current time. The day is in the address (`?date=`, left out for today) and changes with previous/next, a date field and "Today". The hours stretch to fit every show, cleaning included (at least 10:00 to midnight). A super admin on "All cinemas" sees one timeline per cinema, under its name; each show links to its showtime page
  - "New showtime" opens the create form beside the timeline on wide screens and above it on narrower ones, without covering the page. Its date is the day the planner shows, so changing one changes the other. Choosing a screen fills an empty start with the screen's next free time after its last show, rounded up to 15 minutes. The language versions are VOSTFR, VF and VO, and only VO for a French film. While it's filled in, a dashed block previews the new show on the timeline: green when the screen is free, red when it clashes
  - when there's a conflict, the message names the clashing showtime, its times and, when only the cleaning is in the way, when cleaning ends. The page checks the day shown and refuses to send a clash (the start field gets the focus); the server checks every day of a repeat and the form lists each taken day with its showtime
  - bulk repeat: the days of the week (all chosen at first) and an "Until" date, the day itself by default, so the form creates one showtime unless "Until" is later; at most 5 weeks. After a create, the form stays open with the start moved to the screen's next free time
- **Showtime page:** a status (On sale, Playing now, Finished, Cancelled), the cinema (super admins), screen, date, times, format, version and seat layout version; booked, held and blocked counts and revenue; "See its bookings" (`bookings?showtime=<id>`); and the customers' seat map, kept live. "Block seats" makes free and blocked seats clickable, and each click saves the whole set of blocked seats at once. "Cancel showtime" asks first, giving the number of bookings it refunds; afterwards the page says when, by whom and how many bookings were refunded
- **Bookings:**
  - one search box: text starting with "SC-" looks for a reference, anything else for part of a customer's email; a showtime date (empty for every day) and a status. The filters, the page and the open booking stay in the address (`?q=`, `?date=`, `?status=`, `?booking=`); `?showtime=`, from the showtime page, shows as a chip that removes it
  - the table (reference, customer, showtime, people, total, status; the cinema shows only with "All cinemas") pages by 20, newest show first. The chosen booking, or the first result, opens beside the list from 1280 px and below it on narrower screens
  - the booking shows the customer, the showtime (linked to its page), the seats by type, the total, the payment ("Visa ending in 4242 · paid …", then "refunded …") and the entry (who checked it in, and when). A note says what can still happen: open, the show has started, the ticket was used, or who cancelled it and when
  - "Cancel with refund" asks first in a dialog naming the reference, the amount and the card; afterwards the booking says who cancelled it. Staff can cancel until the show starts; a manager never sees another cinema's bookings
- **Staff:** super admins see cinema managers and door staff ("Staff"); a manager sees the door staff of their cinema ("Door staff").
  - the team table: name and email, role and cinema (super admins), Active or Turned off, the last check-in, and "Turn off" / "Turn on", which happen at once with a message
  - "Waiting for a password": when the invitation was sent, "Valid until …" or "Expired", and "Send again" (a new link; the old one stops working)
  - the invitation form: first name, last name and email; super admins choose the role and the cinema, a manager's is fixed to door staff of their cinema. An email that already has an account is refused under the field. Beside it, the email they will receive, filled in as it's typed
- **Screening-feedback inbox:** filters for the screen (once a cinema is chosen in the top bar), the reason and a period (empty by default, so older new reviews are not hidden); tabs New, Acknowledged, Resolved and All with their counts (New first). The list shows the stars, where, when, the start of the comment and the reasons, 20 at a time with "Load more"; the chosen review, or the first, opens beside it from 1280 px. A review shows its stars, reasons, comment, the customer's first name and initial, and its booking (a link to it). "Mark as acknowledged", "Mark as resolved" and "Reopen" (back to acknowledged) change its status; an internal note (at most 1,000 characters, never shown to the customer) saves with "Save note", and the review says who last handled it
- **Audit log** (super admins): filters for the person, the type, a period, and the cinema chosen in the top bar; 20 entries a page, newest first. Each entry says when ("Today 10:05", "Yesterday 17:02", then the date), who with their role, and what as a sentence ("Cancelled SC-7K4Q2M with a refund of 56 TND"). An entry that changed fields opens a Field / Before / After table, with prices, minutes and on/off in words; a long text such as a synopsis only says it changed

## 10. Voice and wording

- Friendly, short and clear. Buttons start with a verb: "Choose seats", "Pay 24 TND", "Cancel booking", "Add to calendar".
- **Errors** say what happened and what to do next, without blaming: "Someone just took F7. Pick another seat."
- **Empty states** invite action: "No tickets yet. Find a film for tonight."
- No "Submit" or "OK" buttons, and no exclamation marks in system messages.

## 11. Accessibility checklist

- Contrast meets WCAG 2.2 AA in both themes.
- Seat state is never shown by colour alone (icons, patterns, labels).
- **Seat map keyboard use:** arrow keys move between seats; Space or Enter picks a seat. Each seat has a label such as "Row F, seat 7, standard, 14 TND, free".
- The countdown announces the 2-minute and 1-minute warnings through a polite live region.
- Visible focus ring everywhere (2 px, `--color-focus`, offset 2 px).
- Dialogs and sheets trap focus and return it when closed; Escape closes them.
- Every form field has a visible label; errors are linked to their fields.
- Images have text alternatives; decorative images are hidden from screen readers.
- Tested with a keyboard only and with a screen reader on the main journey.
