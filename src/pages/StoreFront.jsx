import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import VhsTape, { VhsCase, VhsFace } from '../components/ui/VhsTape';
import { fetchAllAisles, searchMovies, DECADES, getDecade } from '../lib/tmdb';
import { Map, Heart, ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import TapeDetailsModal from '../components/ui/TapeDetailsModal';
import SullenClerkChat from '../components/features/SullenClerkChat';
import BargainBin from '../components/features/BargainBin';
import GroupRentalBasket from '../components/features/GroupRentalBasket';
import VcrTrackingKnob from '../components/ui/VcrTrackingKnob';
import { useWishlist } from '../context/WishlistContext';

// TMDB movie IDs for wall posters
const WALL_POSTER_MOVIES = [
  { id: 274, name: 'The Silence of the Lambs', rotation: '-2deg', top: '13%', left: '4%' },
  { id: 680, name: 'Pulp Fiction', rotation: '1.5deg', top: '11%', left: '27%' },
  { id: 218, name: 'The Terminator', rotation: '-1deg', top: '13%', left: '88%' },
];

const SHELF_ROWS = 2;

/** Split an aisle's tapes across the shelf boards, keeping the rows even. */
function intoRows(movies, rowCount = SHELF_ROWS) {
  const perRow = Math.ceil(movies.length / rowCount);
  return Array.from({ length: rowCount }, (_, i) => movies.slice(i * perRow, (i + 1) * perRow))
    .filter(row => row.length > 0);
}

function ShelfUnit({ aisle, onSelectMovie, onHoverTape, onHoverEnd, scrollRef }) {
  // The endcap fronts its boxes; the aisles file them spine-out, like a real store.
  const faceOut = !!aisle.isPicks;
  const rows = useMemo(
    () => intoRows(aisle.movies, faceOut ? 2 : SHELF_ROWS),
    [aisle.movies, faceOut]
  );

  if (!aisle.movies.length) {
    return (
      <div className="shelf-case w-full max-w-[1400px] h-full">
        <div className="shelf-empty">
          <div className="shelf-empty-title">SHELF'S EMPTY</div>
          <div className="shelf-empty-sub">
            Nothing in <span className="text-[var(--color-neon-yellow)]">{aisle.title}</span> matches your current
            tracking settings. Dial the knob to a different decade or drop the rating.
          </div>
        </div>
      </div>
    );
  }

  const railText = faceOut
    ? 'STAFF PICKS · ASK GARY · STAFF PICKS · ASK GARY · '
    : `${aisle.title} · $1.99 · 2-DAY · BE KIND REWIND · `;

  return (
    <div className="shelf-case w-full max-w-[1400px] h-full">
      {/* Aisle header board, the way a supermarket labels a run of shelving */}
      <div className="shelf-header">
        <span className="shelf-header-strip">{Array.from({ length: 14 }, () => aisle.title).join(' ★ ')}</span>
      </div>

      <div className="shelf-scroll" ref={scrollRef}>
        {rows.map((row, rowIndex) => (
          <div className={`shelf-row ${faceOut ? 'shelf-row-face' : ''}`} key={rowIndex}>
            <div className="shelf-tapes">
              {row.map(movie => (
                faceOut ? (
                  <VhsFace
                    key={movie.id}
                    movie={movie}
                    onSelect={onSelectMovie}
                    onHover={onHoverTape}
                    onHoverEnd={onHoverEnd}
                  />
                ) : (
                  <VhsTape
                    key={movie.id}
                    movie={movie}
                    onSelect={onSelectMovie}
                    onHover={onHoverTape}
                    onHoverEnd={onHoverEnd}
                  />
                )
              ))}
            </div>
            <div className="shelf-board">
              <span className="shelf-rail">{Array.from({ length: 12 }, () => railText).join('')}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StoreFront({ onNavigate }) {
  const { wishlist, addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();

  const [aisles, setAisles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shuffling, setShuffling] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [showMap, setShowMap] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [wallPosters, setWallPosters] = useState([]);
  const [showStatic, setShowStatic] = useState(false);
  const [showBargainBin, setShowBargainBin] = useState(false);
  const [currentAisle, setCurrentAisle] = useState(0);
  const [preview, setPreview] = useState(null);

  // Filters are pushed into the TMDB query, so a shelf under "70s" really is 70s tapes.
  const [filter, setFilter] = useState({ decade: 'all', minRating: 0 });
  const [searchTerm, setSearchTerm] = useState('');
  // Results are stamped with the query they came from, so "is this stale?" is derived,
  // not tracked with extra state.
  const [searchData, setSearchData] = useState({ query: '', results: null });

  const shelfScrollRef = useRef(null);
  const searchInputRef = useRef(null);
  const previewTimer = useRef(null);
  const shuffleRef = useRef(0);

  const decade = getDecade(filter.decade);

  /* ---------------- inventory ---------------- */

  const loadInventory = useCallback((isShuffle = false) => {
    if (isShuffle) setShuffling(true);
    else setLoading(true);
    setLoadError(null);

    const requestId = ++shuffleRef.current;
    fetchAllAisles({ shuffle: isShuffle, decade: filter.decade, minRating: filter.minRating })
      .then(data => {
        if (requestId !== shuffleRef.current) return; // a newer filter change won
        setAisles(data);
      })
      .catch(err => {
        console.error('Inventory load failed:', err);
        setLoadError("The store's computer is down again. (Check your connection and hit restock.)");
      })
      .finally(() => {
        if (requestId !== shuffleRef.current) return;
        setLoading(false);
        setShuffling(false);
      });
  }, [filter.decade, filter.minRating]);

  // Debounced so spinning the knob doesn't fire a request per click.
  useEffect(() => {
    const timer = setTimeout(() => loadInventory(false), 260);
    return () => clearTimeout(timer);
  }, [loadInventory]);

  useEffect(() => {
    let cancelled = false;
    const tmdbKey = import.meta.env.VITE_TMDB_API_KEY || '0c563f1d0a76068d46ee5ff142719949';
    Promise.all(
      WALL_POSTER_MOVIES.map(async (movie) => {
        try {
          const res = await fetch(`https://api.themoviedb.org/3/movie/${movie.id}?api_key=${tmdbKey}`);
          const data = await res.json();
          if (data.poster_path) return { ...movie, url: `https://image.tmdb.org/t/p/w300${data.poster_path}` };
        } catch { /* the wall just stays bare */ }
        return null;
      })
    ).then(results => {
      if (!cancelled) setWallPosters(results.filter(Boolean));
    });
    return () => { cancelled = true; };
  }, []);

  /* ---------------- search ---------------- */

  const trimmedTerm = searchTerm.trim();
  const searchKey = `${trimmedTerm}|${filter.decade}|${filter.minRating}`;
  const searchResults = trimmedTerm && searchData.query === searchKey ? searchData.results : null;
  const searching = !!trimmedTerm && searchData.query !== searchKey;

  useEffect(() => {
    if (!trimmedTerm) return undefined;

    const timer = setTimeout(() => {
      searchMovies(trimmedTerm, { decade: filter.decade, minRating: filter.minRating })
        .then(results => setSearchData({ query: searchKey, results }))
        .catch(() => setSearchData({ query: searchKey, results: [] }));
    }, 350);

    return () => clearTimeout(timer);
  }, [trimmedTerm, searchKey, filter.decade, filter.minRating]);

  const clearSearch = useCallback(() => setSearchTerm(''), []);

  /* ---------------- display model ---------------- */

  const displayAisles = useMemo(() => {
    const genreAisles = aisles.map(aisle => ({
      id: aisle.genre,
      title: aisle.genre,
      movies: aisle.movies,
    }));

    if (!genreAisles.length) return [];

    // Staff picks = the best-rated tapes across every aisle, deduped.
    const seen = new Set();
    const picks = genreAisles
      .flatMap(a => a.movies)
      .filter(m => (seen.has(m.id) ? false : seen.add(m.id)))
      .filter(m => m.vote_count > 300)
      .sort((a, b) => b.vote_average - a.vote_average)
      .slice(0, 40);

    return [{ id: 'picks', title: "CLERK'S PICKS", movies: picks, isPicks: true }, ...genreAisles];
  }, [aisles]);

  const searchAisle = useMemo(
    () => (searchResults
      ? { id: 'search', title: `SEARCH: ${trimmedTerm.toUpperCase()}`, movies: searchResults, isSearch: true }
      : null),
    [searchResults, trimmedTerm]
  );

  const activeAisle = searchAisle || displayAisles[Math.min(currentAisle, displayAisles.length - 1)] || null;

  useEffect(() => {
    // A new aisle should start at the left-hand end of the shelf.
    shelfScrollRef.current?.scrollTo({ left: 0, behavior: 'auto' });
  }, [activeAisle?.id]);

  /* ---------------- navigation ---------------- */

  const changeAisle = useCallback((direction) => {
    if (searchAisle) return;
    setCurrentAisle(prev => {
      const next = prev + direction;
      if (next < 0) return displayAisles.length - 1;
      if (next >= displayAisles.length) return 0;
      return next;
    });
  }, [displayAisles.length, searchAisle]);

  /**
   * Plain assignment on purpose. `scrollBy({behavior: 'smooth'})` does nothing at all under
   * "reduce motion", and an rAF tween is dead in renderers that don't run animation frames —
   * between them the arrow keys and the paddles were both no-ops. Setting scrollLeft always
   * works; the transition on the tapes keeps it from feeling abrupt.
   */
  const scrollShelf = useCallback((direction) => {
    const el = shelfScrollRef.current;
    if (!el) return;
    const distance = direction * Math.max(320, el.clientWidth * 0.7);
    el.scrollLeft = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, el.scrollLeft + distance));
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const typing = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA';

      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (searchTerm) clearSearch();
        setPreview(null);
        return;
      }
      if (typing) return;

      if (e.key === 'ArrowRight') { e.shiftKey ? changeAisle(1) : scrollShelf(1); }
      else if (e.key === 'ArrowLeft') { e.shiftKey ? changeAisle(-1) : scrollShelf(-1); }
      else if (/^[1-9]$/.test(e.key)) {
        const index = parseInt(e.key, 10) - 1;
        if (index < displayAisles.length) { clearSearch(); setCurrentAisle(index); }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [changeAisle, scrollShelf, displayAisles.length, searchTerm, clearSearch]);

  // Horizontal trackpad swipes scroll the shelf; that's what the gesture means here.
  const handleWheel = useCallback((e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && shelfScrollRef.current) {
      shelfScrollRef.current.scrollLeft += e.deltaX;
    }
  }, []);

  /* ---------------- hover preview ---------------- */

  const PREVIEW_W = 350;
  const PREVIEW_H = 190;

  const handleHoverTape = useCallback((movie, rect) => {
    clearTimeout(previewTimer.current);
    // Prefer above the tape; drop below only when there isn't room up there.
    const placeBelow = rect.top < PREVIEW_H + 20;
    setPreview({
      movie,
      x: Math.min(Math.max(rect.left + rect.width / 2, PREVIEW_W / 2 + 8), window.innerWidth - PREVIEW_W / 2 - 8),
      y: placeBelow
        ? Math.min(rect.bottom + 10, window.innerHeight - PREVIEW_H - 8)
        : rect.top - 10,
      below: placeBelow,
    });
  }, []);

  const handleHoverEnd = useCallback(() => {
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => setPreview(null), 120);
  }, []);

  useEffect(() => () => clearTimeout(previewTimer.current), []);

  const toggleWishlist = useCallback((movie) => {
    if (isInWishlist(movie.id)) removeFromWishlist(movie.id);
    else addToWishlist(movie);
  }, [isInWishlist, removeFromWishlist, addToWishlist]);

  /* ---------------- render ---------------- */

  if (loading && !aisles.length) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: '#0d0a1a' }}>
        <div className="text-[var(--color-neon-pink)] animate-pulse text-6xl drop-shadow-[0_0_15px_var(--color-neon-pink)]">
          LOADING STORE INVENTORY...
        </div>
        <div className="text-[#6f6688] text-xl tracking-[0.3em]">PLEASE REWIND</div>
      </div>
    );
  }

  const tapeCount = activeAisle?.movies.length || 0;

  return (
    <div className="fixed inset-0 overflow-hidden select-none" style={{ background: '#0d0a1a' }} onWheel={handleWheel}>
      {/* ---------- store interior ---------- */}
      <div className="absolute inset-0 store-brick-wall" />
      <div className="absolute bottom-0 left-0 right-0 h-[38%] store-wood-panel" />
      <div className="absolute left-0 right-0 h-3 bg-gradient-to-b from-[#4a3525] via-[#6b4c35] to-[#3a2515] shadow-[0_4px_20px_rgba(0,0,0,0.6)]" style={{ top: '62%' }} />
      <div className="absolute bottom-0 left-0 right-0 h-[14%] store-carpet" />
      <div className="absolute top-0 left-0 right-0 h-[9%] store-ceiling" />

      <div className="absolute top-0 left-0 right-0 h-[9%] pointer-events-none">
        <div className="ceiling-light" style={{ left: '12%' }} />
        <div className="ceiling-light" style={{ left: '42%' }} />
        <div className="ceiling-light" style={{ left: '72%' }} />
      </div>

      {/* Painted wall stripe, pegboard and side neon — the bones of a 90s rental unit */}
      <div className="wall-stripe" style={{ top: '16.5%' }} />
      <div className="wall-pegboard" style={{ left: 0, right: 0, top: '9%', height: '30%' }} />
      <div className="neon-tube-vert" style={{ left: '2%', top: '11%', height: '48%' }} />
      <div className="neon-tube-vert" style={{ right: '2%', top: '11%', height: '48%' }} />

      <div className="lightbox-sign" style={{ left: '2%', top: '10.5%' }}>
        NEW<small>RELEASES</small>
      </div>
      <div className="lightbox-sign" style={{ right: '2%', top: '10.5%' }}>
        RETURNS<small>DROP SLOT</small>
      </div>

      <div className="absolute inset-0 pointer-events-none" style={{
        background: `
          radial-gradient(ellipse 120% 40% at 50% 0%, rgba(100, 40, 180, 0.16) 0%, transparent 70%),
          radial-gradient(ellipse 80% 30% at 20% 0%, rgba(0, 100, 255, 0.1) 0%, transparent 60%),
          radial-gradient(ellipse 80% 30% at 80% 0%, rgba(180, 0, 255, 0.1) 0%, transparent 60%),
          radial-gradient(ellipse 60% 50% at 50% 100%, rgba(0, 0, 0, 0.55) 0%, transparent 80%)
        `,
      }} />
      <div className="absolute top-0 left-0 right-0 h-1 neon-tube-purple" />

      {/* ---------- wall dressing ---------- */}
      <div className="absolute inset-0 pointer-events-none z-[1] overflow-hidden">
        {wallPosters.map(poster => (
          <div key={poster.name} className="absolute poster-frame" style={{ top: poster.top, left: poster.left, transform: `rotate(${poster.rotation})`, width: '110px' }}>
            <div className="relative">
              <div className="absolute inset-0 translate-x-2 translate-y-2 bg-black/50 blur-md" />
              <img src={poster.url} alt="" className="relative w-full h-auto rounded-sm border-[3px] border-[#3a2a1a] shadow-lg" style={{ filter: 'brightness(0.42) saturate(0.6) contrast(1.1)' }} />
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-3 bg-[#d4c8a0]/40 rounded-sm" />
            </div>
          </div>
        ))}

        <div className="absolute top-[12%] right-[6%] rotate-3 wall-sign bg-[#f5e6c8] text-[#8b0000] text-lg font-black" style={{ filter: 'brightness(0.4) saturate(0.5)' }}>
          🎬 BE KIND<br />REWIND!
        </div>
        <div className="absolute top-[24%] right-[13%] -rotate-2 wall-sign bg-[#ff6600] text-black text-sm font-black opacity-30">
          ⚠️ LATE FEES: $1.50/DAY
        </div>
        <div className="absolute top-[14%] left-[47%] -rotate-1 wall-sign bg-[#1a1a2e] border border-[#4a4a6a] text-[#00ccff] text-sm opacity-40" style={{ textShadow: '0 0 8px rgba(0,200,255,0.25)' }}>
          HOURS: 10AM - MIDNIGHT / FRI & SAT TIL 2AM
        </div>
        <div className="absolute top-[20%] left-[6%] rotate-2 wall-sign bg-[#0f2b12] border border-[#2f6a35] text-[#7fff9b] text-sm opacity-35">
          MEMBERSHIP: $9.99/YR · 2 FREE RENTALS
        </div>
      </div>

      {/* ---------- marquee ---------- */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center">
        <h1 className="neon-sign-text text-4xl md:text-5xl font-black tracking-[0.15em] uppercase" style={{ fontFamily: "'VT323', monospace" }}>
          VIDEO GALAXY
        </h1>
        <div className="neon-sign-sub text-xs md:text-sm tracking-[0.5em] uppercase" style={{ fontFamily: "'VT323', monospace" }}>
          ★ OPEN LATE ★ 10,000+ TITLES ★
        </div>
      </div>

      {/* ---------- search + filter readout ---------- */}
      <div className="absolute top-[88px] inset-x-0 z-40 flex flex-col items-center gap-2 px-4">
        <div className="store-search">
          <Search size={16} className="text-[#6a6080]" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="SEARCH THE CATALOG   ( / )"
            aria-label="Search the catalog"
          />
          {searchTerm && (
            <button onClick={clearSearch} className="text-[#6a6080] hover:text-[var(--color-neon-pink)] transition-colors" aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>

      </div>

      {/* Filter faceplate, parked on the left wall so it never sits on top of the shelves */}
      <div className="fixed left-4 top-1/2 -translate-y-1/2 z-40">
        <VcrTrackingKnob
          decade={filter.decade}
          minRating={filter.minRating}
          tapeCount={searching ? '—' : tapeCount}
          onFilterChange={setFilter}
          onStatic={setShowStatic}
        />
      </div>

      {/* ---------- the aisle ---------- */}
      <div
        className="absolute inset-x-0 z-10 flex flex-col items-center"
        style={{ top: '146px', bottom: '84px', paddingLeft: '172px', paddingRight: '104px' }}
      >
        {/* Aisle sign */}
        <div className="flex items-center gap-4 mb-5 z-30">
          <button
            className="aisle-arrow !h-11 !w-9"
            onClick={() => changeAisle(-1)}
            disabled={!!searchAisle || displayAisles.length < 2}
            aria-label="Previous aisle"
          >
            <ChevronLeft size={22} />
          </button>

          <div className="aisle-sign min-w-[320px]">
            <div className="aisle-sign-number">
              {activeAisle?.isSearch ? 'CATALOG SEARCH' : activeAisle?.isPicks ? 'ENDCAP DISPLAY' : `AISLE ${currentAisle}`}
            </div>
            <div className="aisle-sign-name">{activeAisle?.title || '—'}</div>
            <div className="aisle-sign-count">
              {tapeCount} TAPES{decade.start ? ` · ${decade.long}` : ''}{filter.minRating > 0 ? ` · ★${filter.minRating}+` : ''}
            </div>
          </div>

          <button
            className="aisle-arrow !h-11 !w-9"
            onClick={() => changeAisle(1)}
            disabled={!!searchAisle || displayAisles.length < 2}
            aria-label="Next aisle"
          >
            <ChevronRight size={22} />
          </button>
        </div>

        {/* Shelf + horizontal paddles */}
        <div className="relative flex items-stretch justify-center z-20 w-full flex-1 min-h-0">
          <button className="shelf-paddle left-2" onClick={() => scrollShelf(-1)} aria-label="Scroll shelf left">
            <ChevronLeft size={26} />
          </button>

          {shuffling ? (
            <div className="shelf-case w-full max-w-[1400px] h-full flex items-center justify-center">
              <div className="text-3xl text-white/25 animate-pulse tracking-[0.3em]">RESTOCKING SHELVES...</div>
            </div>
          ) : loadError ? (
            <div className="shelf-case w-full max-w-[1400px] h-full">
              <div className="shelf-empty">
                <div className="shelf-empty-title">OUT OF ORDER</div>
                <div className="shelf-empty-sub">{loadError}</div>
              </div>
            </div>
          ) : activeAisle ? (
            /* Keyed so switching aisles remounts and replays the slide-in; no AnimatePresence,
               which would hold the outgoing shelf on screen while the new one is ready. */
            <motion.div
              key={activeAisle.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.22 }}
              className="h-full w-full min-w-0 flex items-stretch justify-center"
            >
              <ShelfUnit
                aisle={activeAisle}
                scrollRef={shelfScrollRef}
                onSelectMovie={setSelectedMovie}
                onHoverTape={handleHoverTape}
                onHoverEnd={handleHoverEnd}
              />
            </motion.div>
          ) : null}

          <button className="shelf-paddle right-2" onClick={() => scrollShelf(1)} aria-label="Scroll shelf right">
            <ChevronRight size={26} />
          </button>
        </div>

      </div>

      {/* ---------- bargain bin: sits on the floor in the middle of the aisle ---------- */}
      <button
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 -rotate-2 cursor-pointer group"
        onClick={() => setShowBargainBin(true)}
      >
        <div className="bg-[#ff0055] text-white px-5 py-2 rounded-sm shadow-[0_10px_30px_rgba(255,0,85,0.35)] border-4 border-dashed border-white text-lg font-black transition-transform group-hover:scale-105 group-hover:-rotate-4" style={{ fontFamily: "Comic Sans MS, cursive" }}>
          <div className="animate-pulse">↓ BARGAIN BIN ↓</div>
          <div className="text-[10px] font-normal text-center mt-0.5 text-black bg-white px-2 uppercase tracking-tight">
            Rummage for hidden gems
          </div>
        </div>
      </button>

      <div className="key-hint absolute bottom-5 left-[120px] z-30 hidden lg:block">
        <kbd>←</kbd><kbd>→</kbd> SHELF · <kbd>SHIFT</kbd>+<kbd>←</kbd><kbd>→</kbd> AISLE · <kbd>/</kbd> SEARCH
      </div>

      {/* ---------- hover preview ---------- */}
      {preview && (
        <div
          className="tape-preview-layer"
          style={{
            left: preview.x,
            top: preview.y,
            transform: preview.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          onMouseEnter={() => clearTimeout(previewTimer.current)}
          onMouseLeave={handleHoverEnd}
        >
          <VhsCase
            variant="row"
            movie={preview.movie}
            onSelect={setSelectedMovie}
            onToggleWishlist={toggleWishlist}
            isSaved={isInWishlist(preview.movie.id)}
          />
        </div>
      )}

      {/* ---------- right-hand controls ---------- */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 items-end">
        {showMap && (
          <div className="absolute bottom-20 right-0 bg-[#0a0818]/95 border-2 border-[#333] p-5 shadow-[0_0_50px_rgba(0,0,0,0.9)] w-72 backdrop-blur-sm rounded-sm max-h-[70vh] overflow-y-auto">
            <h3 className="text-[var(--color-neon-yellow)] text-2xl mb-4 border-b border-[#333] pb-2">STORE DIRECTORY</h3>
            <ul className="space-y-2">
              {displayAisles.map((aisle, i) => (
                <li key={aisle.id}>
                  <button
                    onClick={() => { clearSearch(); setCurrentAisle(i); setShowMap(false); }}
                    className={`w-full text-left text-lg transition-all hover:pl-2 ${i === currentAisle && !searchAisle ? 'text-[var(--color-neon-pink)]' : 'text-gray-400 hover:text-white'}`}
                  >
                    <span className="text-[#5a5270] mr-2">{i + 1}</span>
                    {aisle.isPicks ? '★ ' : `Aisle ${i}: `}
                    <span className={i === currentAisle && !searchAisle ? '' : 'text-[var(--color-neon-blue)]'}>{aisle.title}</span>
                    <span className="text-[#5a5270] text-sm ml-2">{aisle.movies.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          onClick={() => loadInventory(true)}
          className="bg-[#1a1228]/80 border-2 border-[#ffdc00] text-[#ffdc00] p-3 hover:bg-[#1a1228] hover:shadow-[0_0_25px_rgba(255,220,0,0.3)] transition-all flex items-center justify-center relative group rounded-sm"
          aria-label="Restock shelves"
        >
          <RefreshCw size={28} className={shuffling ? 'animate-spin' : ''} />
          <span className="absolute right-full mr-3 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">Restock Shelves</span>
        </button>

        <button
          id="wishlist-nav-btn"
          onClick={() => onNavigate && onNavigate('wishlist')}
          className="bg-[#1a1228]/80 border-2 border-[var(--color-neon-pink)] text-[var(--color-neon-pink)] p-3 hover:bg-[#1a1228] hover:shadow-[0_0_25px_rgba(255,0,255,0.3)] transition-all flex items-center justify-center relative group rounded-sm"
          aria-label="My wishlist"
        >
          <Heart size={28} />
          {wishlist.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-[var(--color-neon-yellow)] text-black text-xs font-black w-6 h-6 rounded-full flex items-center justify-center shadow-lg">
              {wishlist.length}
            </span>
          )}
          <span className="absolute right-full mr-3 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">My Wishlist</span>
        </button>

        <button
          onClick={() => setShowMap(!showMap)}
          className={`bg-[#1a1228]/80 border-2 ${showMap ? 'border-[var(--color-neon-pink)] text-[var(--color-neon-pink)]' : 'border-[var(--color-neon-yellow)] text-[var(--color-neon-yellow)]'} p-3 hover:bg-[#1a1228] transition-colors flex items-center justify-center relative group rounded-sm`}
          aria-label="Store directory"
        >
          <Map size={28} />
          <span className="absolute right-full mr-3 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">Store Directory</span>
        </button>
      </div>

      {/* CRT pass over the whole store — sits under the controls, above the scenery */}
      <div className="crt-overlay" />

      <div className={`vhs-static-overlay ${showStatic ? 'active' : ''}`}>
        <div className="vhs-static-noise" />
        <div className="vhs-static-lines" />
        <div className="vhs-tracking-bar" />
        <div className="vhs-tracking-bar" style={{ animationDelay: '0.15s' }} />
      </div>

      <TapeDetailsModal movie={selectedMovie} onClose={() => setSelectedMovie(null)} onSelect={setSelectedMovie} />
      <BargainBin isOpen={showBargainBin} decade={filter.decade} onClose={() => setShowBargainBin(false)} onSelectMovie={setSelectedMovie} />
      <GroupRentalBasket onSelectMovie={setSelectedMovie} />
      <SullenClerkChat onSelectMovie={setSelectedMovie} />
    </div>
  );
}
