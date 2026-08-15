# Retro Cine-Vault — working notes

90s video-store UI. React 19 + Vite 8 + Tailwind 4 + Framer Motion. No backend.

## Commands

```bash
npm run dev      # http://localhost:5173
npm run build
npm run lint
```

## Things worth knowing before editing

- **Tailwind 4, no `tailwind.config.js`.** The theme (colors like `--color-neon-yellow`,
  fonts, custom classes such as `texture-cardboard`, `shelf-back-panel`, `preserve-3d`)
  is defined in `src/index.css`. Add design tokens there, not in a config file.
- **Heavy 3D CSS.** Shelves and tapes rely on `preserve-3d`, `rotateX/Y`, and stacked
  absolute layers. Changing `overflow`, `transform`, or `z-index` on a shelf container
  will flatten the perspective — check the store visually after touching layout.
- **`src/lib/tmdb.js` is the only place that talks to TMDB.** Add new endpoints there and
  export a function; components never fetch directly.
- **Gemini is optional by design.** `hasApiKey` gates live calls; `FALLBACK_RESPONSES` in
  `src/lib/gemini.js` keeps the clerk in character without a key. Keep both paths working.
- **The clerk's `**Title**` convention is load-bearing.** `SullenClerkChat.jsx` parses
  those markers into buttons that search TMDB. Don't loosen that rule in the system prompt.
- **State is context + localStorage.** `WishlistContext` (key `cinevault-wishlist`) and
  `SessionContext` (keys `rentalBasket_<id>`, `recommendedMovie_<id>`, cross-tab via the
  `storage` event). No router — `App.jsx` switches pages with a `useState` string.

## Known rough edges

- TMDB key is hardcoded in `src/lib/tmdb.js` and duplicated in `tmdb-test.js`; should move
  to `VITE_TMDB_API_KEY`.
- `test.txt` is a leftover scratch file.
- Group "friends" in `SessionContext` are mock data, not real users.
