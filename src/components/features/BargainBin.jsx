import React, { useEffect, useRef, useState } from 'react';
import { fetchObscureMovies } from '../../lib/tmdb';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';

export default function BargainBin({ isOpen, decade = 'all', onClose, onSelectMovie }) {
  const [movieStyles, setMovieStyles] = useState([]);
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);

  // The bin respects the tracking knob too — dial in the 80s and you dig through 80s tapes.
  const loadedDecade = useRef(null);
  // Tossing a tape across the pile shouldn't count as picking it up.
  const lastTossRef = useRef(0);

  useEffect(() => {
    if (isOpen && loadedDecade.current !== decade) {
      loadedDecade.current = decade;
      setLoading(true);
      fetchObscureMovies({ decade }).then(data => {
        setMovies(data);
        
        // Generate random positions for the "pile" effect
        const width = Math.min(800, window.innerWidth * 0.9);
        const height = Math.min(600, window.innerHeight * 0.8);
        const tapeWidth = 100;
        const tapeHeight = 180;
        
        // Center roughly in the bottom half of the bin
        const centerX = width / 2;
        const centerY = (height / 2) + 100;

        const styles = data.map(() => {
          // Clustered random distribution
          const offsetX = (Math.random() - 0.5) * (width - tapeWidth - 100);
          const offsetY = (Math.random() - 0.5) * (height / 2);
          const rotate = (Math.random() - 0.5) * 120; // Main rotation
          const rotateX = (Math.random() - 0.5) * 40; // Forward/back tilt
          const rotateY = (Math.random() - 0.5) * 40; // Side tilt
          
          return {
            left: `${centerX + offsetX - tapeWidth/2}px`,
            top: `${centerY + offsetY - tapeHeight/2}px`,
            rotate,
            rotateX,
            rotateY,
            zIndex: Math.floor(Math.random() * 50) + 10,
            shadowX: (Math.random() - 0.5) * 20,
            shadowY: Math.random() * 20 + 5,
          };
        });
        
        setMovieStyles(styles);
        setLoading(false);
      });
    }
  }, [isOpen, decade]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-8">
      <div className="relative w-full max-w-4xl max-h-[90vh] flex flex-col items-center">
        
        {/* Header Ribbon */}
        <div className="absolute -top-6 z-10 bg-[#ff3366] text-white border-4 border-white px-8 py-2 transform -rotate-2 shadow-2xl">
          <h2 className="text-3xl font-black tracking-widest uppercase drop-shadow-md" style={{ fontFamily: "Comic Sans MS, cursive" }}>
            BARGAIN BIN!
          </h2>
          <div className="text-sm font-bold tracking-widest text-center opacity-90">RUMMAGE FOR HIDDEN GEMS</div>
        </div>

        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute -top-4 -right-4 z-20 bg-black border-2 border-white text-white p-2 rounded-full hover:bg-white hover:text-black transition-colors shadow-xl"
        >
          <X size={24} />
        </button>

        {/* Wireframe Bin Texture Container */}
        <div className="relative w-full overflow-hidden border-4 border-[#444] shadow-[inset_0_0_100px_rgba(0,0,0,0.9),0_0_50px_rgba(0,0,0,0.8)] rounded-b-xl" style={{ 
          background: 'radial-gradient(circle at center, #222, #111)',
          minHeight: '600px',
          maxWidth: '800px',
          perspective: '1200px',
          transformStyle: 'preserve-3d'
        }}>
          {/* Bin Side Walls (Simulated Depth) */}
          <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/60 to-transparent pointer-events-none z-10"></div>
          <div className="absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-black/60 to-transparent pointer-events-none z-10"></div>
          <div className="absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-black/60 to-transparent pointer-events-none z-10"></div>

          {/* Wire pattern overlay */}
          <div className="absolute inset-0 pointer-events-none opacity-10" style={{
             backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 19px, #fff 19px, #fff 20px), repeating-linear-gradient(90deg, transparent, transparent 19px, #fff 19px, #fff 20px)',
             backgroundSize: '20px 20px'
          }}></div>

          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-[var(--color-neon-pink)] animate-pulse VT323 text-4xl drop-shadow-[0_0_15px_var(--color-neon-pink)]">
                DUMPING TAPES...
              </div>
            </div>
          ) : (
            /* CSS Pile Container */
            <div className="w-full h-full relative" id="bin-container" style={{ transformStyle: 'preserve-3d' }}>
              {movies.map((movie, index) => {
                const style = movieStyles[index] || {};
                const depthZ = (style.zIndex - 10) * 2; // Map zIndex to physical Z depth
                
                return (
                  <motion.button
                    key={movie.id}
                    // Tossing a tape ends in a click event; ignore that one, but keep a
                    // plain click (which can still jitter a pixel or two) working.
                    onClick={() => {
                      if (Date.now() - lastTossRef.current < 300) return;
                      onSelectMovie(movie);
                    }}
                    onDragEnd={(event, info) => {
                      const distance = Math.hypot(info.offset.x, info.offset.y);
                      if (distance > 6) lastTossRef.current = Date.now();
                    }}
                    drag
                    dragConstraints={{ left: -350, right: 350, top: -250, bottom: 250 }}
                    dragElastic={0.2}
                    dragTransition={{ bounceStiffness: 200, bounceDamping: 15 }}
                    whileHover={{ 
                      scale: 1.1, 
                      z: 100,
                      rotateX: 0,
                      rotateY: 0,
                      transition: { duration: 0.2 }
                    }}
                    whileTap={{ scale: 1.05, z: 120 }}
                    className="absolute bg-[#111] p-1 border-2 border-[#333] shadow-2xl focus:outline-none focus:ring-4 focus:ring-[#ff3366] group cursor-grab active:cursor-grabbing"
                    style={{
                      width: '100px',
                      height: '180px',
                      left: style.left,
                      top: style.top,
                      rotate: style.rotate,
                      rotateX: style.rotateX || 0,
                      rotateY: style.rotateY || 0,
                      z: depthZ,
                      zIndex: style.zIndex,
                      boxShadow: `${style.shadowX}px ${style.shadowY}px ${5 + depthZ/2}px rgba(0,0,0,0.6)`
                    }}
                  >
                    <div className="w-full h-full relative overflow-hidden pointer-events-none">
                      {movie.poster_path ? (
                        <img 
                          src={movie.poster_path} 
                          alt={movie.title}
                          className="w-full h-full object-cover group-hover:brightness-110 transition-all pointer-events-none"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#222] text-[#ff3366] text-xs font-bold VT323 text-center p-2 pointer-events-none">
                          {movie.title}
                        </div>
                      )}
                      
                      {/* Distressed VHS overlay effect */}
                      <div className="absolute inset-0 pointer-events-none opacity-20 mix-blend-overlay bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjQiPgo8cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI0IiBmaWxsPSIjZmZmIiAvPgo8cmVjdCB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMDAwIiAvPgo8L3N2Zz4=')]"></div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-white mt-4 font-sans text-center opacity-70">
          Drag and toss tapes to dig through the pile. Click a tape to view details.
        </p>
      </div>
    </div>
  );
}
