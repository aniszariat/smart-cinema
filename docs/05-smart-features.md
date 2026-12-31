# Smart Cinema: Smart features

Status: agreed during planning (2026-12-25) · Version 1.2 (2026-12-29): "You might also like" for every visitor; the conversation restarts on sign-in and sign-out (1.1: the assistant button beside the seat map's bar, follow-up chip, daily-limit state, how chosen seats reach the seat map)

Two features make Smart Cinema "smart": **personal recommendations** that always explain themselves, and an **AI assistant** that turns plain requests into real showtimes and seats.

---

## Part A: Recommendations

### A1. Principles

- **Explainable:** every recommendation shows one clear reason.
- **Useful with little data:** works for brand-new customers and guests.
- **Simple to run:** no machine-learning infrastructure in v1. A scoring function over a small set of films (under 100 candidates) is fast and easy to test.
- **Tunable:** weights live in one configuration file.

### A2. Candidates

A film is a candidate when it's published and either:

- **now showing:** it has scheduled showtimes in the next 14 days, or
- **coming soon:** it's released within the next 30 days.

Excluded: films the customer has already watched (booking not cancelled, showtime ended) or has already booked for an upcoming show.

### A3. Signals and weights

| Signal | Source | Effect on score |
|---|---|---|
| On the watchlist | `watchlist_items` | +5 |
| Similar to a film the customer liked | Films rated 4–5 stars, or watched and not rated low | Same director +3; each shared top-5 cast member +1 (max +3); genre overlap (Jaccard) × 4 |
| Favourite genres | `user_favourite_genres` | +2 per matching genre |
| Genre history | Genres of watched films, weighted by how recent (half-life 180 days) | Up to +3 |
| Disliked | Films rated 1–2 stars | Matching genres −2; same director −2 |
| Popularity | Tickets sold in the last 14 days, scaled 0–1 | × 1.5 |
| Quality | Average rating, smoothed so films with few ratings aren't over- or under-rated (minimum 5 ratings), scaled 0–1 | × 1 |
| Usual cinema | Shown at the cinema the customer books most | +1, and that cinema's showtimes are shown first |

**Score** = the sum of all effects. The top 10 are returned, with at most 3 films sharing the same main genre, to keep the list varied.

### A4. Reasons

Each signal suggests a reason along with how much it added to the score. The reason that added the most is shown.

| Strongest signal | Reason shown (translated into the 4 languages, with variables) |
|---|---|
| Watchlist | "On your watchlist" (plus "now showing at {cinema}" when relevant) |
| Similar film | "Because you watched {film}" or "Because you rated {film} {stars} stars". The source film is the one with the highest similarity. |
| Same director | "From {director}, director of {film}" |
| Favourite genre | "Because you like {genre}" |
| Popularity (new customers and guests) | "Popular this week at {cinema}" or "Popular this week" |
| Quality | "Highly rated by Smart Cinema audiences" |

### A5. Cold start

- **Guests and customers without history:** popularity + quality, at their last-used cinema if known, otherwise across the chain.
- **After choosing favourite genres** (offered on the first booking's confirmation page): the genre signal applies right away.

### A6. Where recommendations appear

- **Home page:** "Recommended for you", with the reason under each poster.
- **Film page:** "You might also like" uses film-to-film similarity only (director, cast, genres), with the reason "Similar to {film}". Guests see it too, since it needs no history.
- **AI assistant:** the `get_recommendations` tool.

### A7. How it's computed

1. SQL loads the customer's profile (watched, rated, watchlist, favourite genres, usual cinema) and the candidate films with their genres, credits, popularity and ratings.
2. A pure TypeScript function `scoreCandidates(profile, candidates, weights)` returns scored films with reasons. It's covered by unit tests with hand-made profiles.
3. Results are cached in memory per customer for 10 minutes. The cache is cleared when the customer books, rates, changes the watchlist or changes favourite genres.

### A8. Later improvements

- "Customers who watched X also watched Y" from booking patterns (collaborative filtering)
- A "Not interested" button that removes a film from recommendations
- Measuring clicks to tune weights

---

## Part B: AI assistant

### B1. The experience

- A chat button in the bottom corner of every customer page (bottom right in left-to-right languages, bottom left in Arabic). It's hidden when the AI isn't configured. On the seat map it sits above the booking bar on computers and steps aside on phones, where the bar takes the whole width.
- It opens a panel: a side panel on computers, a full-screen sheet on phones. The panel shows a greeting and three suggestion chips in the visitor's language, for example "Something funny tonight", "What's on in IMAX this weekend?", "A film for kids on Saturday".
- After a reply with showtime cards, one chip offers the next step ("Find 3 seats in the middle"); otherwise the three starting ideas come back.
- When the day's messages are used up, the panel says so and the message box is turned off until the next day.
- While it works, a typing indicator shows. Replies combine short text with **cards**:
  - **Showtime card:** poster, film, cinema, time, format, version, starting price, and a "Choose seats" button.
  - **Seat suggestion card:** seat labels (for example "F7, F8, F9"), total price, and a "Select these seats" button. The button opens the seat map and holds those seats on the customer's click; the 8-minute timer starts then. The seat IDs travel in the page's history state, are checked on arrival and used once; seats taken since are named, and the others are still held.
  - **Film card:** poster, title, rating, and a "See showtimes" button.
- The conversation is kept in the browser tab (session storage, `sc-assistant`), so the server stores no chat history. It is checked when read back. It restarts on sign-in and sign-out, so one person's bookings never show to the next. A signed-in customer is greeted by first name, with the chips "My next booking", "Recommend me a film" and "Something funny tonight".

### B2. How it works

```mermaid
sequenceDiagram
  actor C as Customer
  participant W as Web app
  participant A as API (assistant service)
  participant M as AI model (OpenAI-compatible)
  participant D as PostgreSQL
  C->>W: "A comedy tonight after 8pm for 3 people"
  W->>A: POST /api/assistant/chat {messages, locale}
  A->>A: check daily limit, build system prompt (date and time in Tunis, language)
  A->>M: messages + tool definitions
  M-->>A: call search_showtimes(genres: comedy, date: today, timeFrom: 20:00, minFreeTogether: 3)
  A->>D: run the query (read-only)
  A->>M: tool result (trimmed)
  M-->>A: final text reply
  A-->>W: {reply, cards: [showtime cards], remaining}
  W->>C: Reply with showtime cards
```

### B3. Provider settings

- Uses the `openai` npm package: `new OpenAI({ baseURL: AI_BASE_URL, apiKey: AI_API_KEY })`, with the model from `AI_MODEL`.
- Uses the **Chat Completions API with tools (function calling)**, the format most widely supported by OpenAI-compatible providers, so any such endpoint can be plugged in.
- **Requirement:** the chosen model must support function calling.
- The three values are **placeholders** in `.env.example`. While they're empty, `GET /api/assistant/status` returns `enabled: false` and the chat button is hidden.

### B4. System prompt (outline)

Written in English. The model is told:

- It is Smart Cinema's booking assistant for a chain of cinemas in Tunisia.
- The current date, time and day of the week in Africa/Tunis, so words like "tonight" or "this weekend" work.
- To reply in the language the customer writes in (default: the site language), keeping replies short and friendly.
- To use **only** information returned by tools for films, showtimes, seats and prices, and never to invent them.
- To ask one short question when something important is missing (for example the city, when nothing points to one).
- To suggest at most 3 options, with prices in whole TND.
- That it can't book, hold seats or take payment. The customer does that through the cards.
- To stay on cinema topics, and never to ask for passwords, payment details or other personal information.

### B5. Tools

All tools are **read-only**. Their arguments are validated with Zod before running, because model output is untrusted.

| Tool | Parameters | Returns |
|---|---|---|
| `list_cinemas` | `city?` | Cinemas with city and formats |
| `search_films` | `query?`, `genres?`, `status?` (now showing, coming soon) | Up to 10 films: title, genres, rating, runtime, age rating |
| `get_film` | `filmId` | Synopsis, credits, rating, next showtimes |
| `search_showtimes` | `filmId?`, `genres?`, `cinemaIds?`, `city?`, `date` (YYYY-MM-DD), `timeFrom?`, `timeTo?` (HH:mm, Tunis time), `formats?`, `audioLanguage?`, `minFreeTogether?` | Up to 10 showtimes: film, cinema, start, format, version, starting price, free seats, whether a block of `minFreeTogether` seats side by side exists |
| `suggest_seats` | `showtimeId`, `partySize`, `preference?` (center, back, front, couple) | Up to 3 seat groups: seat IDs, labels, total price |
| `get_recommendations` | `limit?` | Personal recommendations with reasons (popular films for guests) |
| `get_my_bookings` | none | Signed-in customer's upcoming bookings (signed-in only) |

**Tool loop:** at most 5 rounds of tool calls per message, a 20-second timeout per model call, and tool results trimmed to the fields the model needs. On any failure, the customer sees a friendly message ("I couldn't search showtimes right now. Try again in a moment.") and the browse pages remain available.

**Cards** are built by the server from the tool results of that turn (deduplicated, at most 5), not written by the model. That keeps their data accurate.

### B6. Safety, cost and privacy

- **No actions:** tools only read, so even a manipulated prompt can only produce a wrong answer, never a wrong action.
- **Limits:** guests 10 messages per day, customers 50 per day (`assistant_usage`, configurable); messages up to 500 characters; only the last 12 messages are sent with each request.
- **Privacy:** the model sees public catalogue data, plus, for signed-in customers, their first name and their own upcoming bookings. Never emails or other personal data.
- **Logging:** tool names, timing and errors are logged. Message text isn't logged outside development.

### B7. Example

> **Customer:** Find me a comedy tonight after 8pm for 3 people
>
> The assistant calls `search_showtimes` with comedy, today, from 20:00, 3 seats together. If the customer has a usual cinema it's preferred; otherwise results from several cinemas come back.
>
> **Assistant:** Here are three comedies tonight with 3 seats together: *Knives Out* at 20:30 at Ciné Jamil (10 TND), *Barbie* at 21:15 at Pathé Azur City (14 TND), *Back to the Future* at 20:45 at Le Colisée (8 TND). *(3 showtime cards)*
>
> **Customer:** Barbie, please, somewhere in the middle
>
> The assistant calls `suggest_seats(showtimeId, partySize: 3, preference: center)`.
>
> **Assistant:** F7, F8 and F9 are in the centre of row F, for 42 TND in total. *(seat suggestion card → "Select these seats")*

### B8. Best-seat algorithm (`suggest_seats`)

Deterministic, written once, and also used by the seat map's "Best available" button:

1. In each row, find runs of side-by-side available seats with no aisle gap whose total capacity equals the party size. Couple seats count as 2; for 2 people with the `couple` preference, a couple seat is preferred.
2. Score each run (lower is better):
   - distance of the run's centre from the screen's centre line
   - distance of the row from the ideal row (about 60–70% of the way back)
   - a penalty if it would leave one lonely empty seat next to the group
3. Return the 3 best runs from different rows where possible.

### B9. Testing

- Unit tests for every tool handler and for the best-seat algorithm.
- The chat loop is tested with a fake OpenAI-compatible client that returns scripted tool calls, so tests never call a real AI service.
- An evaluation script with about 20 sample requests across the 4 languages, to run manually once a real model is configured.

### B10. Later improvements

- Streaming replies word by word
- Voice input
- Remembering preferences between visits (with consent)
