import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import VhsTape from '../components/ui/VhsTape';
import { fetchAllAisles } from '../lib/tmdb';
import { Map, Heart, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import TapeDetailsModal from '../components/ui/TapeDetailsModal';
import SullenClerkChat from '../components/features/SullenClerkChat';
import BargainBin from '../components/features/BargainBin';
import GroupRentalBasket from '../components/features/GroupRentalBasket';
import VcrTrackingKnob from '../components/ui/VcrTrackingKnob';
import { useWishlist } from '../context/WishlistContext';

// TMDB movie IDs for wall posters
const WALL_POSTER_MOVIES = [
  { id: 274, name: 'The Silence of the Lambs', rotation: '-2deg', top: '14%', left: '6%' },
  { id: 680, name: 'Pulp Fiction', rotation: '1.5deg', top: '10%', left: '48%' },
  { id: 218, name: 'The Terminator', rotation: '-1deg', top: '16%', left: '85%' },
];

function AisleShelf({ aisleTitle, aisleIndex, isEndcap, movies, passesFilter, onSelectMovie, onSwipeLeft, onSwipeRight }) {
  const handleDragEnd = (event, info) => {
    if (Math.abs(info.velocity.x) > 200 && Math.abs(info.offset.x) > 20) {
      if (info.velocity.x > 0) onSwipeRight();
      else onSwipeLeft();
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 100 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -100 }}
      transition={{ duration: 0.3 }}
      className={`relative ${isEndcap ? 'w-[400px]' : 'w-[90vw] max-w-[1400px]'} h-[480px] flex-shrink-0 flex flex-col items-center preserve-3d z-20 shelf-unit -mx-4`}
    >
      <div className="absolute inset-0 rounded-t-lg shelf-back-panel" />
      <div className="absolute inset-0 shadow-[inset_0_60px_80px_rgba(0,0,0,0.8)] pointer-events-none rounded-t-lg" />
      <div className="absolute bottom-0 left-0 right-0 h-8 shelf-base-board" />

      {isEndcap ? (
        <div className="absolute -top-14 bg-[#d0ccc0] text-black font-bold p-5 transform -rotate-6 text-2xl shadow-2xl border border-[#a8a395] z-30">
          <div className="absolute inset-0 texture-cardboard pointer-events-none"></div>
          <span className="relative z-10 font-sans tracking-tighter" style={{ fontFamily: "Comic Sans MS, cursive" }}>{aisleTitle}</span>
        </div>
      ) : (
        <div className="absolute -top-16 bg-[#001f3f] border-[4px] border-[#FFDC00] px-5 py-3 shadow-[0_10px_30px_rgba(0,0,0,0.8)] rounded-sm z-30 flex items-center gap-4">
          <div className="absolute top-0 left-0 w-full h-1/2 bg-white/10 pointer-events-none"></div>
          {aisleIndex > 0 && <ChevronLeft className="text-[#FFDC00] opacity-50 absolute -left-10" />}
          <h2 className="text-[#FFDC00] text-3xl font-black tracking-widest uppercase drop-shadow-[0_0_10px_rgba(255,220,0,0.4)]">
            AISLE {aisleIndex}: <span className="text-2xl text-white opacity-90">{aisleTitle}</span>
          </h2>
          <ChevronRight className="text-[#FFDC00] opacity-50 absolute -right-10" />
        </div>
      )}

      <div className="absolute top-0 bottom-8 left-0 w-16 bg-gradient-to-r from-black/80 to-transparent z-20 pointer-events-none rounded-tl-lg" />
      <div className="absolute top-0 bottom-8 right-0 w-16 bg-gradient-to-l from-black/80 to-transparent z-20 pointer-events-none rounded-tr-lg" />

      <div className="relative z-10 w-full h-full overflow-hidden preserve-3d cursor-grab active:cursor-grabbing">
        <motion.div 
          drag="x"
          dragConstraints={{ right: 0, left: -(Math.max(0, movies.length * 68 - (isEndcap ? 380 : 1200))) }}
          dragElastic={0.2}
          onDragEnd={handleDragEnd}
          className="absolute inset-y-0 left-0 flex items-end h-full pb-14 gap-[20px] px-24 preserve-3d w-max"
        >
          {movies.map((movie) => {
            const visible = passesFilter(movie);
            return (
              <div key={movie.id} className="relative w-12 h-80 group hover:z-50 cursor-pointer transition-opacity duration-[400ms] shrink-0" style={{ opacity: visible ? 1 : 0.05, filter: visible ? 'none' : 'grayscale(1) brightness(0.5)' }}>
                <div className="absolute bottom-0 left-0 transition-transform duration-[600ms] ease-out origin-left rotate-y-[85deg] group-hover:rotate-y-0 group-hover:-translate-y-8 group-hover:translate-x-[20px] preserve-3d">
                  <VhsTape movie={movie} onSelect={onSelectMovie} />
                </div>
                <div className="absolute -bottom-2 left-0 w-12 h-6 bg-black/80 blur-md rounded-full pointer-events-none transition-opacity duration-300 group-hover:opacity-0"></div>
              </div>
            );
          })}
        </motion.div>
      </div>
    </motion.div>
  );
}

export default function StoreFront({ onNavigate }) {
  const { wishlist } = useWishlist();
  const [aisles, setAisles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shuffling, setShuffling] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [wallPosters, setWallPosters] = useState([]);
  const [showStatic, setShowStatic] = useState(false);
  const [showBargainBin, setShowBargainBin] = useState(false);
  const [filter, setFilter] = useState({ key: 'year', value: 1970 });
  const [currentAisle, setCurrentAisle] = useState(0);
  const scrollRef = useRef(null);

  const [touchStart, setTouchStart] = useState(null);
  const isTransitioningRef = useRef(false);

  const handleFilterChange = useCallback((key, value) => {
    setFilter({ key, value });
  }, []);

  const handleStatic = useCallback((active) => {
    setShowStatic(active);
  }, []);

  const passesFilter = useCallback((movie) => {
    const year = movie.release_year;
    if (!year) return false;

    if (filter.key === 'year') {
      if (filter.value === 1970) return year >= 1970 && year <= 1979;
      if (filter.value === 1980) return year >= 1980 && year <= 1989;
      if (filter.value === 1990) return year >= 1990 && year <= 1999;
      return year >= filter.value;
    } else {
      if (filter.value <= 0) return true;
      return movie.vote_average && movie.vote_average >= filter.value;
    }
  }, [filter]);

  const loadInventory = useCallback((isShuffle = false) => {
    if (isShuffle) setShuffling(true);
    else setLoading(true);

    fetchAllAisles(isShuffle).then(data => {
      setAisles(data);
      setLoading(false);
      setShuffling(false);
    });
  }, []);

  useEffect(() => {
    loadInventory();

    const tmdbKey = '0c563f1d0a76068d46ee5ff142719949';
    Promise.all(
      WALL_POSTER_MOVIES.map(async (movie) => {
        try {
          const res = await fetch(`https://api.themoviedb.org/3/movie/${movie.id}?api_key=${tmdbKey}`);
          const data = await res.json();
          if (data.poster_path) {
            return { ...movie, url: `https://image.tmdb.org/t/p/w300${data.poster_path}` };
          }
        } catch (e) { /* ignore */ }
        return null;
      })
    ).then(results => setWallPosters(results.filter(Boolean)));
  }, [loadInventory]);

  const handleSwipeLeft = useCallback(() => {
    setCurrentAisle(prev => Math.min(aisles.length, prev + 1));
  }, [aisles.length]);

  const handleSwipeRight = useCallback(() => {
    setCurrentAisle(prev => Math.max(0, prev - 1));
  }, []);

  const jumpToAisle = (index) => {
    setCurrentAisle(index);
    setShowMap(false);
  };

  const triggerAisleChange = useCallback((direction) => {
    if (isTransitioningRef.current) return;
    
    isTransitioningRef.current = true;
    if (direction === 'left') {
      handleSwipeLeft();
    } else {
      handleSwipeRight();
    }
    
    setTimeout(() => {
      isTransitioningRef.current = false;
    }, 600);
  }, [handleSwipeLeft, handleSwipeRight]);

  const handleWheel = (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 20) {
      if (e.deltaX > 0) triggerAisleChange('left');
      else triggerAisleChange('right');
    }
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('.shelf-unit')) return;
    setTouchStart(e.clientX);
  };

  const handlePointerUp = (e) => {
    if (touchStart === null) return;
    const diff = touchStart - e.clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) triggerAisleChange('left');
      else triggerAisleChange('right');
    }
    setTouchStart(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0d0a1a' }}>
        <div className="text-[var(--color-neon-pink)] animate-pulse VT323 text-6xl drop-shadow-[0_0_15px_var(--color-neon-pink)]">
          LOADING STORE INVENTORY...
        </div>
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 overflow-hidden select-none" 
      ref={scrollRef} 
      style={{ background: '#0d0a1a' }}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setTouchStart(null)}
    >
      <div className="absolute inset-0 store-brick-wall" />
      <div className="absolute bottom-0 left-0 right-0 h-[40%] store-wood-panel" />
      <div className="absolute left-0 right-0 h-3 bg-gradient-to-b from-[#4a3525] via-[#6b4c35] to-[#3a2515] shadow-[0_4px_20px_rgba(0,0,0,0.6)]" style={{ top: '60%' }} />
      
      <div className="absolute inset-0 pointer-events-none" style={{
        background: `
          radial-gradient(ellipse 120% 40% at 50% 0%, rgba(100, 40, 180, 0.15) 0%, transparent 70%),
          radial-gradient(ellipse 80% 30% at 20% 0%, rgba(0, 100, 255, 0.1) 0%, transparent 60%),
          radial-gradient(ellipse 80% 30% at 80% 0%, rgba(180, 0, 255, 0.1) 0%, transparent 60%),
          radial-gradient(ellipse 40% 50% at 50% 100%, rgba(0, 0, 0, 0.5) 0%, transparent 80%)
        `
      }} />
      <div className="absolute top-0 left-0 right-0 h-1 neon-tube-purple" />

      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center">
        <h1 className="neon-sign-text text-5xl md:text-6xl font-black tracking-[0.15em] uppercase select-none" style={{ fontFamily: "'VT323', monospace" }}>
          VIDEO GALAXY
        </h1>
        <div className="neon-sign-sub text-sm md:text-base tracking-[0.5em] uppercase mt-0 select-none" style={{ fontFamily: "'VT323', monospace" }}>
          ★ OPEN LATE ★ 10,000+ TITLES ★
        </div>
      </div>

      <div className="absolute inset-0 pointer-events-none z-[1] overflow-hidden">
        {wallPosters.map((poster) => (
          <div
            key={poster.name}
            className="absolute poster-frame"
            style={{
              top: poster.top,
              left: poster.left,
              transform: `rotate(${poster.rotation})`,
              width: '120px',
            }}
          >
            <div className="relative">
              <div className="absolute inset-0 translate-x-2 translate-y-2 bg-black/50 blur-md" />
              <img 
                src={poster.url} 
                alt={poster.name}
                className="relative w-full h-auto rounded-sm border-[3px] border-[#3a2a1a] shadow-lg"
                style={{ filter: 'brightness(0.4) saturate(0.6) contrast(1.1)' }}
              />
              <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-3 bg-[#d4c8a0]/50 rounded-sm shadow-sm" />
            </div>
          </div>
        ))}
      </div>

      <div className="absolute top-[12%] right-[8%] z-[1] transform rotate-3 select-none">
        <div className="bg-[#f5e6c8] text-[#8b0000] px-4 py-2 rounded-sm shadow-lg border-2 border-[#c9b896] text-xl font-black" 
          style={{ fontFamily: "'VT323', monospace", filter: 'brightness(0.35) saturate(0.5)' }}>
          🎬 BE KIND<br/>REWIND!
        </div>
      </div>
      
      <div className="absolute top-[21%] right-[14%] z-[1] transform -rotate-2 select-none">
        <div className="bg-[#ff6600] text-black px-3 py-1.5 rounded-sm shadow-lg text-base font-black opacity-25" style={{ fontFamily: "'VT323', monospace" }}>
          ⚠️ LATE FEES: $1.50/DAY!
        </div>
      </div>
      
      <div className="absolute top-[15%] left-[35%] z-[1] transform -rotate-1 select-none">
        <div className="bg-[#1a1a2e] border border-[#4a4a6a] text-[#00ccff] px-4 py-2 rounded-sm shadow-lg text-base opacity-30"
          style={{ fontFamily: "'VT323', monospace", textShadow: '0 0 8px rgba(0, 200, 255, 0.2)' }}>
          HOURS: 10AM - MIDNIGHT / FRI & SAT TIL 2AM
        </div>
      </div>

      <div className="absolute bottom-[15%] left-[10%] z-20 transform -rotate-3 cursor-pointer group" onClick={() => setShowBargainBin(true)}>
        <div className="bg-[#ff0055] text-white px-6 py-4 rounded-sm shadow-[0_10px_30px_rgba(255,0,85,0.4)] border-4 border-dashed border-white text-2xl font-black transition-transform group-hover:scale-110 group-hover:-rotate-6" 
          style={{ fontFamily: "Comic Sans MS, cursive" }}>
          <div className="animate-pulse">↓ BARGAIN BIN ↓</div>
          <div className="text-sm font-normal text-center mt-1 text-black bg-white px-2 uppercase tracking-tight">Rummage Here!</div>
        </div>
      </div>

      <div className="absolute top-0 left-0 right-0 h-[10%] store-ceiling" />
      <div className="absolute bottom-0 left-0 right-0 h-[10%] store-floor" />

      <div className="absolute inset-0 z-10 perspective-[1000px] flex items-end justify-center preserve-3d" style={{ bottom: '10%', top: 'auto', height: '75%' }}>
        <AnimatePresence mode="wait">
          {shuffling ? (
            <div key="shuffle-static" className="w-[1200px] h-[480px] flex items-center justify-center">
              <div className="VT323 text-4xl text-white opacity-20 animate-pulse tracking-widest">RESTOCKING SHELVES...</div>
            </div>
          ) : currentAisle === 0 ? (
            <AisleShelf
              key="aisle-0"
              aisleTitle="Clerk's Picks!"
              isEndcap={true}
              movies={aisles[0]?.movies?.slice(0, 10) || []}
              passesFilter={passesFilter}
              onSelectMovie={setSelectedMovie}
              onSwipeLeft={handleSwipeLeft}
              onSwipeRight={handleSwipeRight}
            />
          ) : (
            <AisleShelf
              key={`aisle-${currentAisle}`}
              aisleTitle={aisles[currentAisle - 1]?.genre}
              aisleIndex={currentAisle}
              isEndcap={false}
              movies={aisles[currentAisle - 1]?.movies || []}
              passesFilter={passesFilter}
              onSelectMovie={setSelectedMovie}
              onSwipeLeft={handleSwipeLeft}
              onSwipeRight={handleSwipeRight}
            />
          )}
        </AnimatePresence>
      </div>

      <div className="fixed bottom-8 right-8 z-50 flex flex-col gap-3 items-end">
        {showMap && (
          <div className="absolute bottom-20 right-0 bg-[#0a0818]/95 border-2 border-[#333] p-5 shadow-[0_0_50px_rgba(0,0,0,0.9)] w-72 backdrop-blur-sm rounded-sm">
            <h3 className="text-[var(--color-neon-yellow)] text-2xl mb-4 border-b border-[#333] pb-2 drop-shadow-[0_0_5px_var(--color-neon-yellow)]">STORE DIRECTORY</h3>
            <ul className="space-y-3">
              <li>
                <button onClick={() => jumpToAisle(0)} className="text-white hover:text-[var(--color-neon-pink)] text-lg font-bold w-full text-left transition-colors flex items-center gap-2">
                  <span className="text-[var(--color-neon-pink)]">★</span> Staff Picks
                </button>
              </li>
              {aisles.map((aisle, i) => (
                <li key={aisle.genre}>
                  <button onClick={() => jumpToAisle(i + 1)} className="text-gray-400 hover:text-white hover:pl-2 text-lg w-full text-left transition-all duration-200">
                    Aisle {i + 1}: <span className="text-[var(--color-neon-blue)]">{aisle.genre}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button 
           onClick={() => loadInventory(true)}
           className="bg-[#1a1228]/80 border-2 border-[#ffdc00] text-[#ffdc00] p-4 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:bg-[#1a1228] hover:shadow-[0_0_25px_rgba(255,220,0,0.3)] transition-all flex items-center justify-center font-bold relative group rounded-sm"
        >
          <RefreshCw size={36} className={shuffling ? 'animate-spin' : ''} />
          <span className="absolute -top-10 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">Restock Shelves</span>
        </button>

        <button 
          id="wishlist-nav-btn"
          onClick={() => onNavigate && onNavigate('wishlist')}
          className="bg-[#1a1228]/80 border-2 border-[var(--color-neon-pink)] text-[var(--color-neon-pink)] p-4 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:bg-[#1a1228] hover:shadow-[0_0_25px_rgba(255,0,255,0.3)] transition-all flex items-center justify-center font-bold relative group rounded-sm"
        >
          <Heart size={36} />
          {wishlist.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-[var(--color-neon-yellow)] text-black text-xs font-black w-6 h-6 rounded-full flex items-center justify-center shadow-lg">
              {wishlist.length}
            </span>
          )}
          <span className="absolute -top-10 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">My Wishlist</span>
        </button>

        <button 
          onClick={() => setShowMap(!showMap)}
          className={`bg-[#1a1228]/80 border-2 ${showMap ? 'border-[var(--color-neon-pink)] text-[var(--color-neon-pink)]' : 'border-[var(--color-neon-yellow)] text-[var(--color-neon-yellow)]'} p-4 shadow-[0_0_20px_rgba(0,0,0,0.5)] hover:bg-[#1a1228] transition-colors flex items-center justify-center font-bold relative group rounded-sm`}
        >
          <Map size={36} />
          <span className="absolute -top-10 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-sm whitespace-nowrap transition-opacity pointer-events-none">Store Directory</span>
        </button>
      </div>

      <div className="fixed bottom-8 left-8 z-50">
        <VcrTrackingKnob onFilterChange={handleFilterChange} onStatic={handleStatic} />
      </div>

      <div className={`vhs-static-overlay ${showStatic ? 'active' : ''}`}>
        <div className="vhs-static-noise" />
        <div className="vhs-static-lines" />
        <div className="vhs-tracking-bar" />
        <div className="vhs-tracking-bar" style={{ animationDelay: '0.15s' }} />
      </div>

      <div className="pointer-events-none fixed inset-0 z-[100] opacity-5 mix-blend-screen" style={{ backgroundImage: 'url("https://www.transparenttextures.com/patterns/stardust.png")' }}></div>

      <TapeDetailsModal movie={selectedMovie} onClose={() => setSelectedMovie(null)} onSelect={setSelectedMovie} />
      <BargainBin isOpen={showBargainBin} onClose={() => setShowBargainBin(false)} onSelectMovie={setSelectedMovie} />
      <GroupRentalBasket onSelectMovie={setSelectedMovie} />
      <SullenClerkChat onSelectMovie={setSelectedMovie} />
    </div>
  );
}
