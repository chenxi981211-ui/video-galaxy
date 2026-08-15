import React, { useState, useMemo } from 'react';
import { useSession } from '../../context/SessionContext';
import { Users, Copy, X, Trash2, Cpu, Check, Activity, Film } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function GroupRentalBasket({ onSelectMovie }) {
  const { sessionId, groupBasket, recommendedMovie, userProfile, friends, createSession, leaveSession, removeFromGroupBasket, clearGroupBasket } = useSession();
  const [copied, setCopied] = useState(false);
  const [decision, setDecision] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const [compatibilityScore, setCompatibilityScore] = useState(0);

  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const heatmapData = useMemo(() => {
    if (!sessionId) return [];
    const allMemberGenres = [userProfile.genres, ...friends.map(f => f.genres)].flat();
    const counts = allMemberGenres.reduce((acc, g) => {
      acc[g] = (acc[g] || 0) + 1;
      return acc;
    }, {});
    
    return Object.entries(counts)
      .map(([genre, count]) => ({ 
        genre, 
        percentage: Math.min(100, (count / (friends.length + 1)) * 100) 
      }))
      .sort((a, b) => b.percentage - a.percentage);
  }, [sessionId, userProfile, friends]);

  const runClerksChoice = () => {
    if (groupBasket.length === 0) return;
    
    setIsDeciding(true);
    setDecision(null);

    setTimeout(() => {
      // Step 1: Calculate compatibility
      const avgComp = Math.floor(Math.random() * 40) + 50; // Random mock score between 50-90
      setCompatibilityScore(avgComp);

      let chosenMovie;
      let remark;

      if (avgComp > 80) {
        // High compatibility: Pick top match based on popularity/rating
        chosenMovie = [...groupBasket].sort((a, b) => b.vote_average - a.vote_average)[0];
        remark = "Wow, you actually agree on something? Fine. Here's your 'perfect' match. Enjoy your boring consensus.";
      } else {
        // Low compatibility: Sullen Clerk Wildcard!
        // We'll pick a movie that bridges genres or just a random 'challenging' one
        chosenMovie = groupBasket[Math.floor(Math.random() * groupBasket.length)];
        remark = "You guys are a disaster. Since you can't agree, I'm forcing this Wildcard on you. It's got something for everyone, or nobody. I don't care.";
      }

      setDecision({ movie: chosenMovie, remark });
      setIsDeciding(false);
    }, 3000);
  };

  if (!sessionId) {
    return (
      <div className="fixed top-6 right-6 z-50">
        <button 
          onClick={createSession}
          className="flex items-center gap-2 bg-[#ffdc00] text-black px-4 py-2 font-black rounded-sm shadow-[0_4px_15px_rgba(255,220,0,0.5)] hover:scale-105 transition-transform"
          style={{ fontFamily: "'VT323', monospace", fontSize: '1.25rem' }}
        >
          <Users size={20} />
          START GROUP RENTAL
        </button>
      </div>
    );
  }

  return (
    <div className="fixed top-6 right-6 z-50 flex flex-col items-end pointer-events-none">
      
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-3 bg-[#ff0055] text-white px-5 py-3 font-black rounded-sm shadow-[0_4px_20px_rgba(255,0,85,0.6)] pointer-events-auto hover:bg-[#cc0044] transition-colors border-2 border-white"
        style={{ fontFamily: "'VT323', monospace", fontSize: '1.5rem' }}
      >
        <Users size={24} />
        GROUP BASKET ({groupBasket.length})
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="mt-4 w-96 bg-[#1a1228] border-2 border-[#ff0055] shadow-[0_10px_40px_rgba(0,0,0,0.8)] pointer-events-auto flex flex-col max-h-[85vh] rounded-sm overflow-hidden"
          >
            <div className="bg-[#ff0055] p-3 text-white flex flex-shrink-0 justify-between items-center border-b-2 border-white">
              <h3 className="font-black tracking-widest text-xl flex items-center gap-2" style={{ fontFamily: "Comic Sans MS, cursive" }}>
                <Users size={18} /> SESSION: {sessionId}
              </h3>
              <button onClick={() => setIsOpen(false)} className="hover:text-black transition-colors"><X size={20} /></button>
            </div>

            <div className="p-3 bg-black/40 flex-shrink-0 border-b border-[#333] flex items-center justify-between">
              <div className="flex gap-2">
                {[userProfile, ...friends].map(u => (
                  <div key={u.name} className="w-8 h-8 rounded-full bg-[#333] border border-[#ff0055] flex items-center justify-center text-xs font-bold text-white shadow-inner" title={u.name}>
                    {u.avatar}
                  </div>
                ))}
              </div>
              <button 
                onClick={handleCopyLink}
                className={`flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded ${copied ? 'bg-green-500 text-white' : 'bg-gray-800 text-white hover:bg-gray-700'}`}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'COPIED!' : 'INVITE'}
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scroll bg-[#0d0914] flex flex-col">
              <div className="p-4 bg-black/20 border-b border-[#333] flex-shrink-0">
              <h4 className="text-[0.65rem] font-black text-[#ffdc00] uppercase tracking-widest mb-3 flex items-center gap-2">
                <Activity size={12} /> COMPATIBILITY HEATMAP
              </h4>
              <div className="space-y-2">
                {heatmapData.map(item => (
                  <div key={item.genre} className="flex items-center gap-3">
                    <span className="text-[0.6rem] font-bold text-gray-400 w-16 truncate">{item.genre}</span>
                    <div className="flex-1 h-2 bg-black rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${item.percentage}%` }}
                        className="h-full bg-gradient-to-r from-[#ff0055] to-[#ffdc00]"
                      />
                    </div>
                    <span className="text-[0.6rem] font-bold text-gray-500 w-6">{Math.round(item.percentage)}%</span>
                  </div>
                ))}
              </div>
            </div>

            
            {recommendedMovie && (
              <div className="mx-4 mt-2 mb-2 p-3 bg-gradient-to-br from-[#1a1a2e] to-[#0d0914] border-2 border-[var(--color-neon-yellow)] rounded-sm relative overflow-hidden group/rec shadow-[0_0_20px_rgba(255,255,0,0.15)] flex-shrink-0">
                <div className="absolute top-0 right-0 bg-[var(--color-neon-yellow)] text-black text-[0.5rem] font-black px-1.5 py-0.5 uppercase tracking-tighter flex items-center gap-1">
                  <img src="/gary-avatar.png" alt="" className="w-2 h-2 rounded-full" /> GARY'S RECOMMENDATION
                </div>
                <div className="flex gap-3">
                  {recommendedMovie.poster_path ? (
                    <img src={recommendedMovie.poster_path} alt={recommendedMovie.title} className="w-12 h-18 object-cover border border-[var(--color-neon-yellow)]/30 shadow-md" />
                  ) : (
                    <div className="w-12 h-18 bg-[#222] flex items-center justify-center text-[0.5rem] text-center p-1 border border-[#333]">NO ART</div>
                  )}
                  <div className="flex-1 flex flex-col justify-center">
                    <p className="text-sm font-black text-[var(--color-neon-yellow)] leading-tight uppercase tracking-wide group-hover/rec:text-white transition-colors">{recommendedMovie.title}</p>
                    <p className="text-[0.6rem] text-gray-400 mt-0.5">{recommendedMovie.release_year || '199X'} • Gary's Choice</p>
                    <button 
                      onClick={() => onSelectMovie(recommendedMovie)}
                      className="mt-2 text-[0.6rem] font-bold text-[#00ffff] hover:text-white flex items-center gap-1 uppercase tracking-widest transition-colors w-fit border-b border-[#00ffff]/30 hover:border-white"
                    >
                      <Film size={10} /> View Details
                    </button>
                  </div>
                </div>
              </div>
            )}


            <div className="p-4 flex-1">

              {groupBasket.length === 0 ? (
                <p className="text-center text-gray-500 font-serif italic py-8">
                  Basket is empty. Browse the aisles and toss some tapes in!
                </p>
              ) : (
                <ul className="space-y-3">
                  {groupBasket.map((movie) => (
                    <li key={movie.id} className="flex gap-3 bg-[#111] p-2 border border-[#333] rounded hover:border-[#555] group relative transition-colors">
                      {movie.poster_path ? (
                        <img src={movie.poster_path} alt={movie.title} className="w-10 h-14 object-cover border border-[#222]" />
                      ) : (
                        <div className="w-10 h-14 bg-[#222] flex items-center justify-center text-[0.5rem] text-center p-1 border border-[#333]">NO ART</div>
                      )}
                      <div className="flex-1 flex flex-col justify-center overflow-hidden">
                        <p className="text-sm font-bold text-white truncate">{movie.title}</p>
                        <p className="text-[0.6rem] text-gray-400">{movie.release_year || 'Unknown'}</p>
                      </div>
                      <button 
                        onClick={() => removeFromGroupBasket(movie.id)}
                        className="absolute top-1/2 -translate-y-1/2 right-2 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity hover:text-red-400 p-1"
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            </div>

            <div className="p-4 bg-[#1a1228] border-t-2 border-[#ff0055] flex-shrink-0 flex flex-col gap-3 relative">
              <AnimatePresence>
                {decision && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="absolute inset-0 z-50 bg-[#1a1228] p-4 flex flex-col"
                  >
                    <div className="flex-1 flex flex-col items-center justify-center">
                      <div className="relative w-full h-32 bg-[#4a3525] rounded-sm mb-4 shadow-inner border shadow-black/50 flex items-center overflow-hidden">
                        <div className="absolute inset-0 wood-texture opacity-30" />
                        <motion.div 
                          initial={{ x: -300 }}
                          animate={{ x: 100 }}
                          transition={{ type: "spring", damping: 12, stiffness: 100, delay: 0.2 }}
                          className="w-20 h-28 bg-black flex-shrink-0 cursor-pointer shadow-2xl relative preserve-3d group"
                          onClick={() => onSelectMovie(decision.movie)}
                        >
                           {decision.movie.poster_path ? (
                             <img src={decision.movie.poster_path} alt={decision.movie.title} className="w-full h-full object-cover border border-white/20" />
                           ) : (
                             <div className="w-full h-full flex items-center justify-center text-[0.5rem] text-center p-1 font-bold text-white">GENERIC TAPE</div>
                           )}
                           <div className="absolute -top-1 -right-1 bg-[#ffdc00] text-black text-[0.5rem] font-bold px-1 rounded shadow-sm">PICKS</div>
                           <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                             <Film size={20} className="text-white drop-shadow-lg" />
                           </div>
                        </motion.div>
                        <div className="absolute left-4 flex flex-col">
                           <span className="text-[var(--color-neon-pink)] font-black text-xs tracking-tighter">CLERK'S PICK</span>
                           <span className="text-white font-bold text-sm leading-tight max-w-[80px]">{decision.movie.title}</span>
                           <span className="text-white/40 text-[0.5rem] mt-1 font-mono">COMPATIBILITY: {compatibilityScore}%</span>
                        </div>
                      </div>
                      
                      <div className="bg-black/50 p-3 border-l-4 border-[#ff0055] font-serif italic text-sm text-gray-300 leading-relaxed relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-8 h-8 opacity-10"><Users /></div>
                        "{decision.remark}"
                      </div>
                    </div>
                    
                    <button 
                      onClick={() => setDecision(null)}
                      className="mt-4 w-full py-2 bg-transparent border border-gray-600 text-gray-500 text-[0.65rem] font-black uppercase tracking-widest hover:text-white hover:border-white transition-colors"
                    >
                      RETURN TO BASKET
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {!decision && (
                <button 
                  onClick={runClerksChoice}
                  disabled={groupBasket.length === 0 || isDeciding}
                  className={`w-full py-4 flex flex-col items-center justify-center border-2 transition-all ${groupBasket.length === 0 ? 'bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed' : isDeciding ? 'bg-[#ffdc00] text-black border-white' : 'bg-[#00ffcc] text-black border-white hover:bg-white hover:text-[#00ffcc] shadow-[0_0_15px_rgba(0,255,204,0.3)]'}`}
                  style={{ fontFamily: "'VT323', monospace" }}
                >
                  {isDeciding ? (
                     <>
                       <div className="flex items-center gap-2 mb-1">
                         <Cpu size={24} className="animate-spin" />
                         <span className="text-2xl font-black">ANALYZING TASTE...</span>
                       </div>
                       <span className="text-xs uppercase tracking-[0.2em] animate-pulse">Scanning watchlists & genres</span>
                     </>
                  ) : (
                    <>
                      <span className="text-2xl font-black tracking-widest">DECIDE FOR US!</span>
                      <span className="text-[0.6rem] uppercase tracking-[0.2em] mt-0.5 opacity-70">Sullen Clerk Algorithm v1.0</span>
                    </>
                  )}
                </button>
              )}

              <div className="flex justify-between items-center mt-2 px-1">
                 <button 
                    onClick={clearGroupBasket}
                    disabled={groupBasket.length === 0}
                    className="text-[0.65rem] font-black uppercase text-gray-500 hover:text-red-400 disabled:opacity-20 transition-colors"
                 >
                   EMPTY BASKET
                 </button>
                 <button 
                    onClick={leaveSession}
                    className="text-[0.65rem] font-black uppercase text-gray-500 hover:text-white transition-colors"
                 >
                   LEAVE SESSION
                 </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
