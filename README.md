# Retro Cine-Vault

A 1996 video-rental store, rebuilt in the browser. Browse aisles of VHS tapes pulled live
from TMDB, twist a VCR tracking knob to filter by year or rating, dig through the bargain
bin, and get recommendations from Gary — a permanently unimpressed clerk powered by Gemini.

## Stack

- **React 19** + **Vite 8**
- **Tailwind CSS 4** (via `@tailwindcss/vite`, no config file — theme lives in `src/index.css`)
- **Framer Motion** for the shelf/tape animations
- **lucide-react** for icons
- **TMDB API** for movie data
- **@google/generative-ai** (Gemini) for the clerk chat

## Getting started

```bash
npm install
cp .env.example .env   # add your Gemini key
npm run dev
```

The app runs at http://localhost:5173.

### Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_GEMINI_API_KEY` | no | Enables live Gemini responses in the clerk chat. Without it, the chat falls back to pre-scripted in-character replies. |

Get a key at https://aistudio.google.com/app/apikey.

> The TMDB key is currently hardcoded in [`src/lib/tmdb.js`](src/lib/tmdb.js). Move it to
> `VITE_TMDB_API_KEY` before making this repo public.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | ESLint over the project |

## Layout

```
src/
  App.jsx                     page switch (store / wishlist) + WishlistProvider
  main.jsx                    React root
  index.css                   Tailwind theme + all the CRT/VHS custom CSS
  pages/
    StoreFront.jsx            the store: aisles, shelves, wall posters, filters
    Wishlist.jsx              saved tapes
  components/
    ui/VhsTape.jsx            a single tape on the shelf
    ui/TapeDetailsModal.jsx   movie detail view (cast, reviews, similar)
    ui/VcrTrackingKnob.jsx    draggable knob — filters by year or rating
    features/SullenClerkChat.jsx   Gary; movie titles in **bold** become clickable
    features/BargainBin.jsx        scattered pile of obscure/low-rated films
    features/GroupRentalBasket.jsx shared basket + "clerk's choice" pick
  context/
    WishlistContext.jsx       wishlist, persisted to localStorage
    SessionContext.jsx        group session via ?session= URL param + localStorage sync
  lib/
    tmdb.js                   all TMDB fetches (aisles, details, search, similar, obscure)
    gemini.js                 clerk system prompt, chat, and offline fallbacks
```

## Notes

- **No backend.** Wishlist and group sessions are localStorage only; a "group" is really
  several tabs on the same machine sharing a `?session=` id via the `storage` event.
  Friends in `SessionContext` are mock data.
- **Gary always works.** If `VITE_GEMINI_API_KEY` is unset, `src/lib/gemini.js` serves
  canned in-character lines, so the chat is never dead.
- Movie titles Gary mentions must be wrapped in `**double asterisks**` — that's what makes
  them clickable in the chat and looked up against TMDB.
