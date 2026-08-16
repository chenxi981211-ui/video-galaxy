# Retro Cine-Vault — working notes

90s video-store UI. React 19 + Vite 8 + Tailwind 4 + Framer Motion. No backend.

## Commands

```bash
npm run dev      # http://localhost:5199
npm run build
npm run lint
```

## Things worth knowing before editing

- **Tailwind 4, no `tailwind.config.js`.** The theme (`--color-neon-*`, `--spine-w`,
  `--spine-h`) and every physical-object style (shelves, spines, carpet, knob) live in
  `src/index.css`. Add design tokens there.
- **Tapes size themselves off the viewport.** `--spine-h: clamp(168px, 25vh, 290px)` keeps
  two shelves on screen at any window height; `.shelf-row` derives its height from it.
  Don't hardcode tape or row heights.
- **A spine is not a rotated poster.** `VhsTape` renders a printed spine label (studio band,
  vertical title via `writing-mode: vertical-rl`, catalogue number, barcode); `VhsCase` is
  the box art, used for the hover preview (`variant="row"`) and the bargain bin.
- **Filters are server-side.** The knob's decade/rating go into the TMDB query in
  `src/lib/tmdb.js` (`discoverParams`), not into a client-side "hide the tape" pass. If you
  add a filter, add it to the query — dimming non-matching tapes is what made the shelves
  look empty before.
- **`src/lib/tmdb.js` is the only place that talks to TMDB.** Add endpoints there and export
  a function; components never fetch directly.
- **Gemini is optional by design.** `hasApiKey` picks between the tool-calling agent and the
  sim-mode intent parser in `src/lib/gemini.js`. Both must keep working — sim mode is what
  most people will see. Both ground every recommendation in a real TMDB query.
- **Accuracy rules in `gemini.js`, learned from actual wrong answers:**
  - The AI path runs `verifyClaims` on its own output: every `**Title**` is checked against
    what the tools returned, years get rewritten from TMDB, and invented films trigger one
    corrective round. Year rewrites only happen on an *exact* title match — "Casino" has
    namesakes, and a fuzzy match would replace a right year with a wrong one.
  - Sim mode answers factual questions (`answerFact`) before it ever recommends. "Who
    directed Alien?" used to return a list of horror picks.
  - Intent is parsed from the message *with the named films removed*. "I loved Alien,
    something funny" read "alien" as a sci-fi request and ignored "funny". Only fragments
    that resolve to a real movie get scrubbed, or the intent words vanish too.
  - `resolveTitle` requires one normalized title to contain the other. Word-overlap was too
    loose — "something funny like that" matched **Funny Games**.
  - `satisfiesRequest` is the single gate every pick passes: decade, rating, genre
    membership, released-already, and a vote floor when no era was asked for.
- **The clerk's `**Title**` convention is load-bearing.** `SullenClerkChat.jsx` parses those
  markers into TMDB lookups. Don't loosen that rule in the system prompt.
- **State is context + localStorage.** `WishlistContext` (key `cinevault-wishlist`) and
  `SessionContext` (one key per session: `cinevault-session-<sid>` holding members, basket,
  votes, decision). No router — `App.jsx` switches pages with a `useState` string.
- **Group sync uses `BroadcastChannel` first, `storage` events as fallback.** Every mutation
  reads the fresh session state from localStorage before writing, so two tabs can't clobber
  each other's basket. Each tab identifies itself with a `sessionStorage` id, so a reload
  keeps the same person; the display name and avatar live in `localStorage` and follow the
  browser. `SessionContext` is the source of truth — components read `groupBasket`, `votes`,
  `members`, `decision`, `myVote`, and never touch localStorage themselves.

## Gotchas already hit

- **Don't wrap the shelf in `AnimatePresence mode="wait"`.** With frequent parent re-renders
  the outgoing shelf never finished exiting, so search results never appeared. A keyed
  `motion.div` alone gives the same slide-in.
- **The knob commits through a functional update.** Two clicks in one tick would otherwise
  both read the same stale prop and one step would be lost.
- **`justify-content: center` clips overflow in a scroll container.** `.shelf-tapes` centres
  a short row with `margin: 0 auto` instead.
- **Tailwind `fixed` + `relative` on the same element** silently wins for `relative` and
  parked the clerk's button in the top-left corner. Don't put both in one class list.
- **`background-clip: text` paints the fill as the element's *background*, i.e. the bottom
  layer**, so no pseudo-element can sit behind it — an outline on `::before` with
  `z-index: -1` simply buries the chrome. The logo puts the outline on the element and the
  chrome gradient on `::after`.
- **Never put `position` in a custom class that Tailwind also positions.** `.wall-sign` had
  `position: relative`, which beat the element's `absolute` and stretched a cream sign into
  a full-width white strip across the store. Same class of bug as the one above.
- **The hover preview lives in a fixed layer** (`.tape-preview-layer` in `StoreFront`), not
  inside the shelf — the shelf's `overflow-x: auto` would clip it.
- **Two shelf modes.** `ShelfUnit` picks by `aisle.isPicks`: the endcap is a horizontal
  two-row carousel (`.shelf-scroll-h`, side paddles), a genre aisle is a tall vertical unit
  (pager, one board per press). `scrollShelf` and the pager both branch on
  `shelfState.horizontal`. A horizontal scroller needs `scroll-padding-left` matching the
  row padding, or the first snap point sits inside the box and it never reads as "at start".
- **The group verdict lives in `src/lib/verdict.js`**, not in the context. It's pure and
  deterministic — same basket and votes give the same reasoning — and it composes at most
  three sentences from real facts. Basket entries must carry `genre_names` for the taste
  line to work.
- **The vertical shelf scrolls one board at a time.** Rows are `flex: 0 0 50%` of the
  scroll box so exactly two boards show; `perRow` is measured from the container width with
  a ResizeObserver rather than hardcoded.
- **This renderer dispatches no `scroll` events for programmatic scrolls**, so the pager's
  enabled state is computed right after assigning `scrollTop`, not from a listener. The
  listener is still attached for real wheel scrolling.
- **Don't animate the shelf scroll.** `scrollBy({behavior: 'smooth'})` is a no-op under
  "reduce motion", and an rAF tween never runs in renderers that don't fire animation
  frames; between them the arrow keys and paddles were dead. Assign `scrollLeft` directly.

## Deploying

Push to `main` and `.github/workflows/deploy.yml` publishes to GitHub Pages at
https://chenxi981211-ui.github.io/video-galaxy/. Two things bite on a project site:

- **Vite's `base` only rewrites HTML and CSS URLs**, not string literals in JSX. Anything
  in `public/` referenced from a component must go through `import.meta.env.BASE_URL` —
  a bare `/gary-avatar.png` resolves to the domain root and 404s.
- **`og:image` has to be an absolute URL.** A leading slash gets the base prefix but no
  host, which crawlers can't resolve.

## Known rough edges

- The TMDB key is public by construction: it's a browser-only app, so whatever key builds
  the site sits in the shipped bundle. Only a server-side proxy would actually hide it.
- `npm run lint` reports ~12 errors, all pre-existing patterns: several are a false-positive
  "'motion' is defined but never used" (the rule misses JSX member expressions), the rest are
  `setState` in effects in `SessionContext`/`BargainBin` and fast-refresh export warnings.
- Group "friends" in `SessionContext` are mock data.
- `test.txt` is a leftover scratch file.
