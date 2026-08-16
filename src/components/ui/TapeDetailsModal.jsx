import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchMovieDetails } from '../../lib/tmdb';
import { X, BookmarkPlus, Check, CassetteTape } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { useSession } from '../../context/SessionContext';

export default function TapeDetailsModal({ movie, onClose, onSelect }) {
  const [details, setDetails] = useState(null);
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
  const { sessionId, groupBasket, addToGroupBasket } = useSession();

  const isSaved = movie ? isInWishlist(movie.id) : false;
  const inBasket = movie ? groupBasket.some(m => m.id === movie.id) : false;

  useEffect(() => {
    if (movie) {
      setDetails(null);
      fetchMovieDetails(movie.id).then(data => setDetails(data)).catch(() => setDetails(null));
    }
  }, [movie]);

  useEffect(() => {
    if (!movie) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movie, onClose]);

  const handleToggleWishlist = (e) => {
    e.stopPropagation();
    if (!movie) return;
    if (isSaved) {
      removeFromWishlist(movie.id);
    } else {
      addToWishlist(movie);
    }
  };

  return (
    <AnimatePresence>
      {movie && (
        <motion.div 
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 md:p-8 bg-black/80 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div 
            className="relative max-w-5xl w-full flex flex-col md:flex-row gap-8 items-center justify-center pointer-events-auto"
            initial={{ y: 50, scale: 0.9, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 20, scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
          >
            {/* Close Button */}
            <button 
              onClick={onClose}
              className="absolute -top-12 right-0 text-white opacity-60 hover:opacity-100 hover:text-[var(--color-neon-pink)] transition-all"
            >
              <X size={48} />
            </button>

            {/* Left: The VHS Front Box Art */}
            <div className="w-80 h-[480px] flex-shrink-0 relative shadow-[0_0_50px_rgba(0,0,0,0.8)] rounded-sm overflow-hidden edge-wear">
              <img 
                src={movie.poster_path || "https://images.unsplash.com/photo-1626814026160-2237a95fc5a0?q=80"} 
                alt={movie.title}
                className="absolute inset-0 w-full h-full object-cover "
              />
              <div className="absolute inset-0 texture-cardboard pointer-events-none bg-[#F4F1EA] -z-10"></div>
              <div className="absolute inset-0 texture-cardboard pointer-events-none"></div>
              <div className="absolute inset-0 texture-satin pointer-events-none"></div>

              {/* Price Tag Sticker */}
              <div className="absolute bottom-6 left-6 bg-[#FF5722] text-[#F4F1EA] text-xs font-bold px-3 py-2 transform -rotate-6 shadow-sm font-sans tracking-tight">
                $1.99<br/>2-DAY
              </div>
            </div>

            {/* Right: The Extracted Tape / Back Cover Information (High Contrast) */}
            <div className="flex-1 w-full relative bg-[#F4F1EA] rounded shadow-[0_0_80px_rgba(0,0,0,0.8)] p-8 border border-[#d0ccc0] transform rotate-1 max-h-[80vh] overflow-y-auto"
                 onClick={(e) => e.stopPropagation()}>
              
              {details ? (
                <div className="relative z-10 font-sans text-[#1A1A1A]">
                  <div className="flex justify-between items-start mb-4 pb-2 border-b-2 border-[#1A1A1A]">
                    <div className="flex-1 pr-4">
                      <h2 className="font-black uppercase text-4xl leading-none tracking-tighter text-[#1A1A1A]">
                        {movie.title} <span className="text-2xl text-black/50 font-medium align-text-bottom">({details.year})</span>
                      </h2>
                      <div className="flex flex-wrap gap-3 mt-3">
                        {details.imdb_id && (
                          <a 
                            href={`https://www.imdb.com/title/${details.imdb_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="bg-[#f5c518] text-black px-3 py-1 text-xs font-black rounded flex items-center shadow-md hover:bg-[#d4a017] transition-transform hover:scale-105"
                          >
                            IMDb {details.imdb_rating ? details.imdb_rating.toFixed(1) : ''}
                          </a>
                        )}
                        <button 
                          id="wishlist-toggle-btn"
                          onClick={handleToggleWishlist}
                          className={`px-3 py-1 text-xs font-black rounded flex items-center gap-1.5 shadow-md transition-transform hover:scale-105 ${isSaved ? 'bg-green-600 text-white' : 'bg-[#1A1A1A] text-white hover:bg-black'}`}
                        >
                          {isSaved ? <Check size={14} /> : <BookmarkPlus size={14} />}
                          {isSaved ? 'SAVED TO WISHLIST' : 'SAVE TO WISHLIST'}
                        </button>
                        
                        {sessionId && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!inBasket) addToGroupBasket(movie);
                            }}
                            disabled={inBasket}
                            className={`px-3 py-1 text-xs font-black rounded flex items-center gap-1.5 shadow-md transition-transform ${inBasket ? 'bg-[#ff0055] text-white opacity-80 cursor-not-allowed' : 'bg-white border-2 border-[#ff0055] text-[#ff0055] hover:bg-[#ff0055] hover:text-white hover:scale-105'}`}
                          >
                            <CassetteTape size={14} />
                            {inBasket ? 'IN GROUP BASKET' : 'TOSS IN BASKET'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <p className="opacity-90 text-sm leading-relaxed mb-6 font-medium">
                    {movie.overview}
                  </p>
                  
                  <div className="mb-6">
                    <h4 className="font-black text-xs uppercase mb-3 text-black/50 tracking-widest border-b border-black/10 pb-1 flex justify-between">
                      <span>Cast & Crew</span>
                      <span>Genres: {details.genres?.join(', ') || 'Unknown'}</span>
                    </h4>
                    <div className="flex flex-wrap gap-3">
                      {/* Director */}
                      <div className="flex items-center gap-2 bg-black/5 pr-4 py-1 rounded-full border border-black/10">
                        {details.director?.image ? (
                          <img src={details.director.image} alt={details.director.name} className="w-8 h-8 rounded-full object-cover shadow-inner ml-1" />
                        ) : (
                           <div className="w-8 h-8 rounded-full bg-black/20 flex items-center justify-center font-bold text-xs text-white ml-1">DIR</div>
                        )}
                        <div className="flex flex-col justify-center">
                          <p className="font-bold text-xs leading-none mb-0.5">{details.director?.name}</p>
                          <p className="text-[0.55rem] uppercase tracking-widest opacity-60 leading-none">Director</p>
                        </div>
                      </div>
                      {/* Actors */}
                      {details.actors?.map(actor => (
                        <div key={actor.name} className="flex items-center gap-2 bg-black/5 pr-4 py-1 rounded-full border border-black/10 w-fit">
                          {actor.image ? (
                            <img src={actor.image} alt={actor.name} className="w-8 h-8 rounded-full object-cover shadow-inner ml-1" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-black/20 flex items-center justify-center font-bold text-xs text-white ml-1">★</div>
                          )}
                          <div className="flex flex-col justify-center">
                            <p className="font-bold text-xs leading-none mb-0.5">{actor.name}</p>
                            <p className="text-[0.55rem] uppercase tracking-widest opacity-60 line-clamp-1 max-w-[80px] leading-none text-ellipsis overflow-hidden whitespace-nowrap">{actor.character}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-black/5 p-4 rounded mb-6 border-l-4 border-black/20 font-serif">
                    <p className="text-sm italic opacity-85 leading-relaxed">"{details.comment}"</p>
                    <p className="text-[0.65rem] font-bold uppercase mt-2 font-sans tracking-widest">- Rewind Review</p>
                  </div>

                  <div className="bg-[#1a0f0a] text-white p-4 rounded mb-6 transform -rotate-1 shadow-md">
                    <h4 className="font-black text-xs text-[var(--color-neon-yellow)] uppercase mb-3 tracking-widest">If you liked this, rent:</h4>
                    {/* The match badge sits on the poster's top edge, so the scroller needs
                        headroom — it used to be sliced off by the overflow box. */}
                    <div className="flex gap-4 overflow-x-auto overflow-y-hidden pt-3 pb-3 px-1 custom-scroll">
                      {details.similar?.length > 0 ? (
                        details.similar.map(sim => (
                          <div 
                            key={sim.id} 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelect) {
                                onSelect({ 
                                  id: sim.id, 
                                  title: sim.title, 
                                  poster_path: sim.poster, 
                                  overview: "Dusting off the VHS..." 
                                });
                              }
                            }}
                            className="flex-shrink-0 w-24 relative group cursor-pointer transition-transform hover:scale-105"
                          >
                            {sim.poster ? (
                              <img src={sim.poster} alt={sim.title} className="w-full h-36 object-cover rounded-sm shadow-md border border-[#333]" />
                            ) : (
                              <div className="w-full h-36 bg-[#222] rounded-sm shadow-md flex items-center justify-center text-xs text-center p-1 border border-[#333] font-bold">
                                {sim.title}
                              </div>
                            )}
                            <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-[var(--color-neon-pink)] text-white text-[0.6rem] font-black px-2 py-0.5 rounded shadow-lg transform rotate-3 outline outline-2 outline-black whitespace-nowrap">
                              {sim.match}% MATCH
                            </div>
                            <p className="text-[0.65rem] font-bold mt-1.5 text-center truncate px-1 text-white/90 group-hover:text-[var(--color-neon-yellow)]" title={sim.title}>{sim.title}</p>
                          </div>
                        ))
                      ) : (
                        <p className="font-bold text-sm opacity-50">Ask the clerk for recommendations!</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-8 pt-4 text-sm font-black tracking-widest opacity-60 border-t-2 border-[#1a1a1a]/20 flex flex-wrap gap-4">
                    <span>TIME: {details.runtime || "120 MIN"}</span>
                    <span>|</span>
                    <span>RATING: {movie.rating || "R"}</span>
                    <span>|</span>
                    <span>STOCK ID: {10000 + ((movie.id * 37) % 89999)}</span>
                  </div>
                </div>
              ) : (
                <div className="relative z-10 h-full min-h-[400px] flex flex-col items-center justify-center font-sans text-2xl font-black opacity-30 space-y-4 tracking-widest">
                  <div className="animate-spin w-12 h-12 border-8 border-[#1A1A1A] border-t-transparent rounded-full"></div>
                  <span>REWINDING TAPE...</span>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
