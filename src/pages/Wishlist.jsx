import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Trash2, ShoppingBag } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import TapeDetailsModal from '../components/ui/TapeDetailsModal';

export default function Wishlist({ onNavigate }) {
  const { wishlist, removeFromWishlist } = useWishlist();
  const [selectedMovie, setSelectedMovie] = useState(null);

  return (
    <div className="relative min-h-screen text-white pb-16" style={{ background: '#0d0a1a' }}>
      {/* Same store interior as the shop floor, so this reads as the hold shelf behind the counter */}
      <div className="absolute inset-0 store-brick-wall opacity-70 pointer-events-none" />
      <div className="absolute bottom-0 left-0 right-0 h-[22%] store-carpet pointer-events-none" />
      <div className="absolute inset-0 pointer-events-none" style={{
        background: 'radial-gradient(ellipse 120% 50% at 50% 0%, rgba(100,40,180,0.18) 0%, transparent 70%)',
      }} />

      {/* Header */}
      <div className="relative bg-[#1a0f0a] border-b-4 border-[#FFDC00]/30 shadow-[0_10px_50px_rgba(0,0,0,0.8)]">
        <div className="max-w-6xl mx-auto px-8 py-10 flex items-center gap-6">
          <button
            id="back-to-store"
            onClick={() => onNavigate('store')}
            className="bg-[#222] border-2 border-[var(--color-neon-yellow)] text-[var(--color-neon-yellow)] p-3 hover:bg-[#111] transition-colors shadow-lg flex-shrink-0"
          >
            <ArrowLeft size={28} />
          </button>
          <div>
            <h1 className="text-5xl md:text-6xl font-black tracking-widest uppercase text-[var(--color-neon-yellow)] drop-shadow-[0_0_15px_rgba(255,220,0,0.3)]">
              MY WISHLIST
            </h1>
            <p className="text-white/50 text-lg mt-1 tracking-wider">
              {wishlist.length} {wishlist.length === 1 ? 'tape' : 'tapes'} saved for later
            </p>
          </div>
        </div>
        {/* Decorative VHS tracking line */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--color-neon-pink)] to-transparent opacity-40"></div>
      </div>

      {/* Content */}
      <div className="relative max-w-6xl mx-auto px-8 py-12">
        {wishlist.length === 0 ? (
          /* Empty State */
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-32 text-center"
          >
            <ShoppingBag size={80} className="text-white/10 mb-6" />
            <h2 className="text-4xl font-black tracking-widest text-white/20 uppercase mb-4">
              YOUR SHELF IS EMPTY
            </h2>
            <p className="text-white/40 text-xl mb-8 max-w-md">
              Browse the store and save some tapes you'd like to rent later!
            </p>
            <button
              onClick={() => onNavigate('store')}
              className="bg-[var(--color-neon-pink)] text-white px-8 py-4 text-xl font-black tracking-widest uppercase shadow-[0_0_30px_rgba(255,0,255,0.3)] hover:shadow-[0_0_50px_rgba(255,0,255,0.5)] transition-all hover:scale-105"
            >
              BROWSE THE STORE
            </button>
          </motion.div>
        ) : (
          /* Wishlist Grid */
          <motion.div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6"
            initial="hidden"
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.06 } }
            }}
          >
            {wishlist.map((movie) => (
              <motion.div
                key={movie.id}
                variants={{
                  hidden: { opacity: 0, y: 30, scale: 0.9 },
                  visible: { opacity: 1, y: 0, scale: 1 }
                }}
                className="relative group"
              >
                {/* Card */}
                <div
                  onClick={() => setSelectedMovie(movie)}
                  className="relative bg-[#F4F1EA] rounded-sm shadow-[0_8px_30px_rgba(0,0,0,0.6)] overflow-hidden cursor-pointer transition-transform duration-300 group-hover:scale-105 group-hover:shadow-[0_12px_40px_rgba(255,0,255,0.2)] edge-wear aspect-[2/3]"
                >
                  {movie.poster_path ? (
                    <img
                      src={movie.poster_path}
                      alt={movie.title}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-[#1a0f0a] flex items-center justify-center p-4">
                      <span className="text-white/60 font-black text-center text-lg uppercase tracking-wider">{movie.title}</span>
                    </div>
                  )}

                  {/* Cardboard + Satin overlays */}
                  <div className="absolute inset-0 texture-cardboard pointer-events-none"></div>
                  <div className="absolute inset-0 texture-satin pointer-events-none"></div>

                  {/* Title overlay at bottom */}
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-10">
                    <h3 className="text-white font-black text-sm uppercase tracking-wider leading-tight drop-shadow-md">
                      {movie.title}
                    </h3>
                    <div className="flex items-center gap-2 mt-1 text-[0.7rem] text-white/60 tracking-wider">
                      {movie.release_year && <span>{movie.release_year}</span>}
                      {movie.vote_average > 0 && <span className="text-[var(--color-neon-yellow)]">★ {movie.vote_average.toFixed(1)}</span>}
                      {movie.rating && <span className="border border-white/30 px-1">{movie.rating}</span>}
                    </div>
                  </div>

                  {/* Wishlist badge */}
                  <div className="absolute top-2 left-2 bg-[var(--color-neon-pink)] text-white text-[0.5rem] font-black px-2 py-1 shadow-lg uppercase tracking-wider">
                    SAVED
                  </div>
                </div>

                {/* Remove button */}
                <button
                  id={`remove-wishlist-${movie.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromWishlist(movie.id);
                  }}
                  className="absolute -top-2 -right-2 bg-red-600 text-white p-1.5 rounded-full shadow-lg opacity-60 group-hover:opacity-100 transition-all duration-200 hover:bg-red-500 hover:scale-110 z-10"
                  title="Remove from wishlist"
                  aria-label={`Remove ${movie.title} from wishlist`}
                >
                  <Trash2 size={14} />
                </button>
              </motion.div>
            ))}
          </motion.div>
        )}
      </div>

      {/* Tape Details Modal */}
      <TapeDetailsModal movie={selectedMovie} onClose={() => setSelectedMovie(null)} onSelect={setSelectedMovie} />
    </div>
  );
}
