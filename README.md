# Retro Cine-Vault

A 1996 video-rental store, rebuilt in the browser. Browse aisles of VHS spines pulled live
from TMDB, dial the VCR tracking knob to a decade, dig through the bargain bin, and ask
Gary — a permanently unimpressed clerk — what to rent.

## Stack

- **React 19** + **Vite 8**
- **Tailwind CSS 4** (via `@tailwindcss/vite`, no config file — theme lives in `src/index.css`)
- **Framer Motion** for animation, **lucide-react** for icons
- **TMDB API** for the entire catalog
- **@google/generative-ai** (Gemini) for the clerk, with function calling over the catalog

## Group rentals

The **START GROUP RENTAL** button creates a session and drops the id in the URL. Anyone who
opens that URL joins the same room — everyone picks a name and avatar on first visit, then
sees each other in the live roster. Basket, votes and Gary's picks all sync in real time.

Voting is per-person: tap **VOTE** on a tape in the basket to cast (or **✓ VOTED** to
change your mind), then **DECIDE FOR US** picks the winner and explains itself.

The verdict is built from the actual basket, not a canned line (see `src/lib/verdict.js`):
how the vote landed (unanimous / majority / plurality / tie-break / nobody voted), how the
winner compares to everything else in the basket (best- or worst-rated, oldest, or a
runner-up that lost by one), and what the basket says about the group's taste. Ties break
on rating; if nobody votes, the clerk picks the best-rated film in whatever genre the
basket leans towards.

Sync is `BroadcastChannel` + `localStorage`, so it works instantly across tabs and windows
of the same browser. Cross-device sharing needs a server, which this project doesn't have —
send the URL and open it on the other end within the same browser session for a real demo.

## Getting started

```bash
npm install
cp .env.example .env   # add your TMDB key (required) and Gemini key (optional)
npm run dev
```

The app runs at http://localhost:5199.

### Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_GEMINI_API_KEY` | no | Turns Gary into a real AI. Without it he runs in **sim mode** (see below). |
| `VITE_TMDB_API_KEY` | **yes** | The catalog comes from TMDB, so the store is empty without it. Free key from [TMDB settings](https://www.themoviedb.org/settings/api). |

## The clerk

Gary has two brains, both of which recommend only films that actually exist in the catalog.

**With a Gemini key** — he's a tool-calling agent. The model gets five tools over TMDB and
is instructed never to recommend from memory:

| Tool | What it does |
| --- | --- |
| `browse_catalog` | genre + decade + minimum-rating browse |
| `search_catalog` | title/keyword search |
| `find_similar` | "something like **Alien**" |
| `look_up_movie` | facts for one film (year, cast, director, plot) |
| `bargain_bin` | well-reviewed but little-seen films |

Up to four rounds of tool calls run per message, and the chat shows what he's doing
("*walking the aisles...*"). Models are tried in order: `gemini-2.5-flash`, then
`gemini-2.0-flash`, then sim mode.

**Without a key (sim mode)** — an intent parser reads the message for genre synonyms
("creepy" → horror), decade ("80s", "1994"), quality ("critically acclaimed" → 7.5+), and
films you name ("I loved Blade Runner and Alien") — then queries TMDB and answers in
character with real titles, years and reasons. It's noticeably less conversational than
the Gemini path, but it is never a canned response.

Movie titles in his replies are clickable: they look the film up and open its tape.

## Browsing

- **Aisles** — eight genre aisles plus a **Cult & Indie** aisle, all filed spine-out, and a
  Clerk's Picks endcap that fronts its boxes. ~100 tapes per aisle across several shelves.
- **Genre aisles stack vertically.** Each board fills the width of the unit; the pager on
  the right (or `↑`/`↓`) climbs to the shelf above or below within the same aisle.
- **Clerk's Picks is a carousel.** Forty fronted boxes in two rows that push sideways with
  the paddles on either side — a display rack rather than a wall of shelving.
- **Stickers** — tapes get one shop sticker derived from their TMDB numbers: NEW RELEASE,
  FAN FAVOURITE, AWARD WINNER, CULT CLASSIC, MOST RENTED or STAFF PICK (see `badgeFor` in
  `VhsTape.jsx`).
- **Tracking bar** (under the search box) — decade and rating are labelled buttons, with a
  dial you can still drag. The filter goes into the TMDB query, so the shelves genuinely
  restock: set it to the 70s and every tape on the shelf is from the 70s. It also
  constrains search and the bargain bin.
- **Search** (`/`) — searches the whole catalog, respecting the knob.
- **Hover a spine** to pull the tape half out and see its box art, rating and blurb;
  click for the full back-of-the-box view.

| Key | Action |
| --- | --- |
| `←` `→` | previous / next aisle |
| `↑` `↓` | shelf above / below in this aisle |
| `1`–`9` | jump to an aisle |
| `/` | focus search |
| `Esc` | clear search / close a tape |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server on port 5199 |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | ESLint over the project |

## Layout

```
src/
  App.jsx                     page switch (store / wishlist) + WishlistProvider
  index.css                   Tailwind theme + all the store, shelf and VHS CSS
  pages/
    StoreFront.jsx            aisles, shelves, filters, search, hover preview
    Wishlist.jsx              saved tapes
  components/
    ui/VhsTape.jsx            the spine (shelf view) and VhsCase (box art)
    ui/TapeDetailsModal.jsx   cast, reviews, similar films
    ui/VcrTrackingKnob.jsx    decade / rating filter
    features/SullenClerkChat.jsx   Gary
    features/BargainBin.jsx        draggable pile of obscure films
    features/GroupRentalBasket.jsx shared basket + "clerk's choice"
  context/
    WishlistContext.jsx       wishlist, persisted to localStorage
    SessionContext.jsx        group session via ?session= + localStorage sync
  lib/
    tmdb.js                   every TMDB call, plus the decade/rating query builder
    gemini.js                 the clerk: persona, tools, agent loop, sim-mode parser
```

## Notes

- **No backend.** Wishlist and group sessions are localStorage only; a "group" is several
  tabs on one machine sharing a `?session=` id. The friends in `SessionContext` are mock data.
- **Keys are public in a browser-only app.** Whatever `VITE_TMDB_API_KEY` builds the site
  is readable in the shipped bundle — that's inherent to calling TMDB with no backend, not
  something the build hides. Use a key you're happy to expose and rotate it if it's abused.
  A real fix means proxying TMDB through a small server.

## Deploying

Pushing to `main` builds and publishes to GitHub Pages via
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The workflow sets
`BASE_PATH` to `/<repo>/` so a project site resolves its assets, copies `index.html` to
`404.html` for the single-page fallback, and reads `VITE_TMDB_API_KEY` /
`VITE_GEMINI_API_KEY` from repository secrets.
