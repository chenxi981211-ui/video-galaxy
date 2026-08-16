import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { motion } from 'framer-motion';
import VhsTape, { VhsCase, VhsFace } from '../components/ui/VhsTape';
import { fetchAllAisles, searchMovies, DECADES, getDecade } from '../lib/tmdb';
import { Map, Heart, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RefreshCw, Search, X } from 'lucide-react';
import TapeDetailsModal from '../components/ui/TapeDetailsModal';
import SullenClerkChat from '../components/features/SullenClerkChat';
import BargainBin from '../components/features/BargainBin';
import GroupRentalBasket from '../components/features/GroupRentalBasket';
import VcrTrackingKnob from '../components/ui/VcrTrackingKnob';
import { useWishlist } from '../context/WishlistContext';

/** Two shelf boards are visible at a time; the rest of the unit is below the fold. */
const VISIBLE_ROWS = 2;

/**
 * The aisle reserves room for the filter panel on the left and the button stack on the
 * right. The store sign and the search bar use the same gutters so everything down the
 * middle of the screen shares one centre line.
 */
const AISLE_GUTTERS = { paddingLeft: '172px', paddingRight: '104px' };


/** Fill each board to the width of the unit, then start the next one underneath. */
function intoRows(movies, perRow) {
  if (perRow < 1) return [movies];
  const rows = [];
  for (let i = 0; i < movies.length; i += perRow) rows.push(movies.slice(i, i + perRow));
  return rows;
}

function ShelfUnit({ aisle, onSelectMovie, onHoverTape, onHoverEnd, scrollRef, onRowCount }) {
  /*
   * Two shelf styles, because they hold different things:
   *  - the endcap fronts ~40 hand-picked boxes, which reads best as a display rack you
   *    push sideways, the way a store fronts its picks;
   *  - a genre aisle holds ~100 spines, too many for one strip, so it's a tall unit you
   *    climb a board at a time.
   */
  const faceOut = !!aisle.isPicks;
  const horizontal = faceOut;
  const [perRow, setPerRow] = useState(faceOut ? 7 : 24);

  // How many tapes fit on one board depends on the window, so measure rather than guess.
  useEffect(() => {
    if (horizontal) return undefined;
    const el = scrollRef.current;
    if (!el) return undefined;

    const measure = () => {
      const root = getComputedStyle(document.documentElement);
      const spineW = parseFloat(root.getPropertyValue('--spine-w')) || 40;
      const usable = el.clientWidth - 48; // shelf padding either side
      setPerRow(Math.max(3, Math.floor(usable / (spineW + 3))));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [horizontal, scrollRef, aisle.id]);

  const rows = useMemo(
    // The carousel is always exactly two rows; it grows sideways instead of downwards.
    () => intoRows(aisle.movies, horizontal ? Math.ceil(aisle.movies.length / 2) : perRow),
    [aisle.movies, perRow, horizontal]
  );

  // The parent tracks the scroll position itself; it just needs to know the shape.
  useEffect(() => {
    onRowCount?.({ rowCount: rows.length, horizontal });
  }, [rows.length, horizontal, onRowCount]);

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

      <div className={`shelf-scroll ${horizontal ? 'shelf-scroll-h' : ''}`} ref={scrollRef}>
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
              <span className="shelf-rail">
                {`SHELF ${rowIndex + 1} · `}{Array.from({ length: 12 }, () => railText).join('')}
              </span>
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
  const [showStatic, setShowStatic] = useState(false);
  const [showBargainBin, setShowBargainBin] = useState(false);
  const [currentAisle, setCurrentAisle] = useState(0);
  const [preview, setPreview] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shelfState, setShelfState] = useState({ atStart: true, atEnd: true, rowCount: 0, horizontal: false });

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
        setLoadError(err?.message === 'MISSING_TMDB_KEY'
          ? 'No TMDB API key. Copy .env.example to .env, add VITE_TMDB_API_KEY, and restart the dev server.'
          : "The store's computer is down again. (Check your connection and hit restock.)");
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

  // Search is hidden until you ask for it — the `/` key or the SEARCH button on the filter.
  const openSearch = useCallback(() => {
    setSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 20);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchTerm('');
  }, []);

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
   * Move the unit one board at a time, revealing the shelf above or below within the same
   * aisle. Plain assignment on purpose: `scrollBy({behavior:'smooth'})` does nothing under
   * "reduce motion", and an rAF tween is dead in renderers that don't run animation frames.
   */
  const syncShelfState = useCallback(() => {
    const el = shelfScrollRef.current;
    if (!el) return;
    setShelfState(prev => (prev.horizontal
      ? {
          ...prev,
          atStart: el.scrollLeft <= 2,
          atEnd: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2,
        }
      : {
          ...prev,
          atStart: el.scrollTop <= 2,
          atEnd: el.scrollTop + el.clientHeight >= el.scrollHeight - 2,
        }));
  }, []);

  /** One board down for a tall aisle, one screenful across for the endcap carousel. */
  const scrollShelf = useCallback((direction) => {
    const el = shelfScrollRef.current;
    if (!el) return;
    if (shelfState.horizontal) {
      const step = Math.max(240, el.clientWidth * 0.8);
      el.scrollLeft = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, el.scrollLeft + direction * step));
    } else {
      const rowHeight = el.clientHeight / VISIBLE_ROWS;
      el.scrollTop = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, el.scrollTop + direction * rowHeight));
    }
    syncShelfState();
  }, [syncShelfState, shelfState.horizontal]);

  const handleRowCount = useCallback(({ rowCount, horizontal }) => {
    setShelfState(prev => ({ ...prev, rowCount, horizontal }));
    syncShelfState();
  }, [syncShelfState]);

  // Wheel and trackpad scrolling still emit events in a normal browser; keep them in sync.
  useEffect(() => {
    const el = shelfScrollRef.current;
    if (!el) return undefined;
    el.addEventListener('scroll', syncShelfState, { passive: true });
    return () => el.removeEventListener('scroll', syncShelfState);
  }, [syncShelfState, shelfState.rowCount]);

  // A new aisle starts at the top board of the unit.
  useEffect(() => {
    if (shelfScrollRef.current) {
      shelfScrollRef.current.scrollTop = 0;
      shelfScrollRef.current.scrollLeft = 0;
    }
    syncShelfState();
  }, [activeAisle?.id, syncShelfState]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const typing = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA';

      if (e.key === '/' && !typing) {
        e.preventDefault();
        openSearch();
        return;
      }
      if (e.key === 'Escape') {
        if (searchOpen) closeSearch();
        setPreview(null);
        return;
      }
      if (typing) return;

      // Left/right walks the aisles, up/down climbs the shelves within one.
      if (e.key === 'ArrowRight') { e.preventDefault(); changeAisle(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); changeAisle(-1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); scrollShelf(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); scrollShelf(-1); }
      else if (/^[1-9]$/.test(e.key)) {
        const index = parseInt(e.key, 10) - 1;
        if (index < displayAisles.length) { closeSearch(); setCurrentAisle(index); }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [changeAisle, scrollShelf, displayAisles.length, searchOpen, openSearch, closeSearch]);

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
    <div className="fixed inset-0 overflow-hidden select-none" style={{ background: '#0d0a1a' }}>
      {/* ---------- clean store interior — bare walls, no clutter ---------- */}
      <div className="absolute inset-0 store-brick-wall opacity-95" />
      <div className="absolute bottom-0 left-0 right-0 h-[36%] store-wood-panel" />
      <div className="absolute left-0 right-0 h-2 bg-gradient-to-b from-[#4a3525] via-[#6b4c35] to-[#3a2515] shadow-[0_4px_20px_rgba(0,0,0,0.55)]" style={{ top: '64%' }} />
      <div className="absolute bottom-0 left-0 right-0 h-[12%] store-carpet" />

      {/* Just the room lighting — no fixtures, signs, pegboard, or lightboxes */}
      <div className="absolute inset-0 pointer-events-none" style={{
        background: `
          radial-gradient(ellipse 100% 35% at 50% 0%, rgba(120, 50, 200, 0.14) 0%, transparent 70%),
          radial-gradient(ellipse 60% 45% at 50% 100%, rgba(0, 0, 0, 0.55) 0%, transparent 80%)
        `,
      }} />
      <div className="absolute top-0 left-0 right-0 h-1 neon-tube-purple" />

      {/* ---------- storefront sign: shares the aisle's gutters so it lines up with the
                     category sign directly beneath it ---------- */}
      <div className="absolute top-3 inset-x-0 z-40 flex justify-center" style={AISLE_GUTTERS}>
        {/* Chrome wordmark on a yellow triangle and a striped slab — the 80s/90s
            video-store lockup. `data-text` drives the outline layer behind each word. */}
        <div className="brand" role="img" aria-label="Video Galaxy — video rental">
          <span className="brand-tri" aria-hidden="true" />
          <span className="brand-slab" aria-hidden="true" />
          <h1 className="brand-words">
            <span className="brand-line brand-line-a" data-text="VIDEO">VIDEO</span>
            <span className="brand-line brand-line-b" data-text="GALAXY">GALAXY</span>
          </h1>
          <span className="brand-tag" aria-hidden="true">VIDEO RENTAL</span>
        </div>
      </div>

      {/* ---------- search: only here when asked for ---------- */}
      {searchOpen && (
        <div className="absolute top-[116px] inset-x-0 z-40 flex justify-center" style={AISLE_GUTTERS}>
          <div className="store-search">
            <Search size={16} className="text-[#6a6080]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="SEARCH THE CATALOG"
              aria-label="Search the catalog"
            />
            <button
              onClick={closeSearch}
              className="text-[#6a6080] hover:text-[var(--color-neon-pink)] transition-colors"
              aria-label="Close search"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Filter faceplate, parked on the left wall so it never sits on top of the shelves */}
      <div className="fixed left-4 top-1/2 -translate-y-1/2 z-40">
        <VcrTrackingKnob
          decade={filter.decade}
          minRating={filter.minRating}
          tapeCount={searching ? '—' : tapeCount}
          searchTerm={searchOpen ? trimmedTerm : ''}
          onSearchClick={searchOpen ? closeSearch : openSearch}
          onFilterChange={setFilter}
          onStatic={setShowStatic}
        />
      </div>

      {/* ---------- the aisle ---------- */}
      <div
        className="absolute inset-x-0 z-10 flex flex-col items-center"
        style={{ top: '150px', bottom: '84px', ...AISLE_GUTTERS }}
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

        {/* Shelf + vertical pagers */}
        <div className="relative flex items-stretch justify-center z-20 w-full flex-1 min-h-0">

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
                onRowCount={handleRowCount}
              />
            </motion.div>
          ) : null}

          {/* Climb the unit: each press slides to the shelf above or below, same aisle */}
          {shelfState.horizontal ? (
            <>
              <button
                className="shelf-paddle left-2"
                onClick={() => scrollShelf(-1)}
                disabled={shelfState.atStart}
                aria-label="Earlier picks"
                title="Earlier picks (↑ / ←)"
              >
                <ChevronLeft size={26} />
              </button>
              <button
                className="shelf-paddle right-2"
                onClick={() => scrollShelf(1)}
                disabled={shelfState.atEnd}
                aria-label="More picks"
                title="More picks (↓ / →)"
              >
                <ChevronRight size={26} />
              </button>
            </>
          ) : shelfState.rowCount > VISIBLE_ROWS && (
            <div className="shelf-pager">
              <button
                onClick={() => scrollShelf(-1)}
                disabled={shelfState.atStart}
                aria-label="Shelf above"
                title="Shelf above (↑)"
              >
                <ChevronUp size={22} />
              </button>
              <span className="shelf-pager-count">{shelfState.rowCount}</span>
              <button
                onClick={() => scrollShelf(1)}
                disabled={shelfState.atEnd}
                aria-label="Shelf below"
                title="Shelf below (↓)"
              >
                <ChevronDown size={22} />
              </button>
            </div>
          )}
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
        <kbd>←</kbd><kbd>→</kbd> AISLE · <kbd>↑</kbd><kbd>↓</kbd> SHELF · <kbd>1</kbd>–<kbd>9</kbd> JUMP · <kbd>/</kbd> SEARCH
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
                    onClick={() => { closeSearch(); setCurrentAisle(i); setShowMap(false); }}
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
