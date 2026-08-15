import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send } from 'lucide-react';
import { chatWithClerk, resetChat, hasApiKey } from '../../lib/gemini';
import { useSession } from '../../context/SessionContext';
import { searchMovieByTitle } from '../../lib/tmdb';

const GREETING = "...Yeah? Oh, a customer. *adjusts name tag* Welcome to The Retro Cine-Vault or whatever. I'm Gary. If you need a recommendation, fine, but make it quick — my break's in twenty minutes and I've got a Criterion Collection laserdisc with my name on it.";

// Regex to detect movie titles wrapped in **bold** markers in clerk responses
const MOVIE_TITLE_REGEX = /\*\*(.+?)\*\*/g;

function parseClerkMessage(text, onMovieClick) {
  const parts = [];
  let lastIndex = 0;
  let match;
  const regex = new RegExp(MOVIE_TITLE_REGEX.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    // Add text before the match
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    // Add the clickable movie title
    const title = match[1];
    parts.push(
      <button
        key={`movie-${match.index}`}
        onClick={() => onMovieClick(title)}
        className="inline font-black text-[var(--color-neon-yellow)] underline decoration-dotted underline-offset-2 hover:text-[var(--color-neon-pink)] hover:decoration-solid transition-colors cursor-pointer"
        title={`Click to look up "${title}"`}
      >
        {title}
      </button>
    );
    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

export default function SullenClerkChat({ onSelectMovie }) {
  const { setRecommendedMovie } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [hasGreeted, setHasGreeted] = useState(false);
  const [searchingMovie, setSearchingMovie] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping, scrollToBottom]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  const handleMovieClick = async (title) => {
    if (!onSelectMovie) return;
    setSearchingMovie(title);
    try {
      const movie = await searchMovieByTitle(title);
      if (movie) {
        onSelectMovie(movie);
        setRecommendedMovie(movie);
      }
    } catch (e) {
      console.error('Failed to search movie:', e);
    } finally {
      setSearchingMovie(null);
    }
  };

  const handleOpen = () => {
    setIsOpen(true);
    if (!hasGreeted) {
      setHasGreeted(true);
      setMessages([{ role: 'clerk', content: GREETING }]);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isTyping) return;

    const userMsg = { role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await chatWithClerk(text, messages);
      setMessages(prev => [...prev, { role: 'clerk', content: response }]);
    } catch {
      setMessages(prev => [...prev, { role: 'clerk', content: "*static noise* ...Sorry, the intercom's busted again. What'd you say?" }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      {/* Movie search toast */}
      <AnimatePresence>
        {searchingMovie && (
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[300] bg-[#111] border-2 border-[var(--color-neon-yellow)] text-[var(--color-neon-yellow)] px-6 py-3 text-lg font-black tracking-wider shadow-[0_0_20px_rgba(255,255,0,0.2)]"
          >
            LOOKING UP "{searchingMovie.toUpperCase()}"...
          </motion.div>
        )}
      </AnimatePresence>

      {/* FAB Button - Bottom Left */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            id="clerk-chat-fab"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", damping: 15, stiffness: 200 }}
            onClick={handleOpen}
            className="fixed bottom-12 left-12 z-50 bg-[#222] border-4 border-[var(--color-neon-blue)] shadow-[0_0_25px_rgba(0,0,0,0.5)] hover:bg-[#111] hover:shadow-[0_0_30px_rgba(0,255,255,0.3)] transition-all flex items-center justify-center font-bold relative group clerk-fab-pulse overflow-hidden w-[80px] h-[80px]"
          >
            <img 
              src="/gary-avatar.png" 
              alt="Gary the Clerk" 
              className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
            />
            {/* Tooltip */}
            <span className="absolute -top-12 opacity-0 group-hover:opacity-100 bg-black text-white px-4 py-2 text-lg whitespace-nowrap transition-opacity pointer-events-none z-10">
              Ask The Clerk
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="clerk-chat-panel"
            initial={{ y: 100, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 100, opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", damping: 20, stiffness: 200 }}
            className="fixed bottom-12 left-12 z-50 w-[400px] h-[540px] flex flex-col bg-[#0a0a0a] border-4 border-[#333] shadow-[0_0_60px_rgba(0,0,0,0.9),0_0_20px_rgba(0,255,255,0.1)] overflow-hidden"
          >
            {/* CRT Scanlines Overlay */}
            <div className="absolute inset-0 clerk-scanlines pointer-events-none z-40"></div>
            
            {/* Slight CRT curvature vignette */}
            <div className="absolute inset-0 shadow-[inset_0_0_60px_rgba(0,0,0,0.6)] pointer-events-none z-30 rounded-sm"></div>

            {/* Header */}
            <div className="relative z-50 flex items-center justify-between px-4 py-2 bg-[#111] border-b-2 border-[#333] flex-shrink-0">
              <div className="flex items-center gap-3">
                {/* Gary Avatar in header */}
                <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[var(--color-neon-blue)] shadow-[0_0_8px_rgba(0,255,255,0.3)] flex-shrink-0">
                  <img src="/gary-avatar.png" alt="Gary" className="w-full h-full object-cover" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-[var(--color-neon-blue)] rounded-full shadow-[0_0_6px_var(--color-neon-blue)] border border-[#111] clerk-status-blink"></div>
                </div>
                <div>
                  <h3 className="text-[var(--color-neon-yellow)] text-xl font-black tracking-widest uppercase drop-shadow-[0_0_6px_rgba(255,255,0,0.3)] leading-none">
                    GARY
                  </h3>
                  <span className="text-[0.55rem] text-[#555] uppercase tracking-wider font-bold leading-none">
                    {hasApiKey ? 'on shift' : 'sim mode'}
                  </span>
                </div>
              </div>
              <button 
                onClick={handleClose}
                className="text-[#666] hover:text-[var(--color-neon-pink)] transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Messages Area */}
            <div className="relative z-20 flex-1 overflow-y-auto p-4 space-y-4 clerk-messages-scroll">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start gap-2'}`}>
                  {/* Mini avatar for clerk messages */}
                  {msg.role === 'clerk' && (
                    <div className="w-7 h-7 rounded-full overflow-hidden border border-[var(--color-neon-blue)]/30 flex-shrink-0 mt-1">
                      <img src="/gary-avatar.png" alt="" className="w-full h-full object-cover opacity-70" />
                    </div>
                  )}
                  <div className={`max-w-[80%] px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'clerk'
                      ? 'bg-[#1a1a2e] text-[#c0c0c0] border-l-3 border-[var(--color-neon-blue)] rounded-r-lg rounded-tl-lg shadow-md'
                      : 'bg-[#2a1a2e] text-[#e0d0e0] rounded-l-lg rounded-tr-lg shadow-md border-r-3 border-[var(--color-neon-pink)]'
                  }`}>
                    {msg.role === 'clerk' && (
                      <span className="block text-[0.6rem] font-black text-[var(--color-neon-yellow)] uppercase tracking-widest mb-1.5 opacity-70">Gary</span>
                    )}
                    {msg.role === 'clerk' ? parseClerkMessage(msg.content, handleMovieClick) : msg.content}
                  </div>
                </div>
              ))}
              
              {/* Typing Indicator */}
              {isTyping && (
                <div className="flex justify-start gap-2">
                  <div className="w-7 h-7 rounded-full overflow-hidden border border-[var(--color-neon-blue)]/30 flex-shrink-0 mt-1">
                    <img src="/gary-avatar.png" alt="" className="w-full h-full object-cover opacity-70" />
                  </div>
                  <div className="bg-[#1a1a2e] border-l-3 border-[var(--color-neon-blue)] rounded-r-lg rounded-tl-lg px-4 py-3 shadow-md">
                    <span className="block text-[0.6rem] font-black text-[var(--color-neon-yellow)] uppercase tracking-widest mb-1.5 opacity-70">Gary</span>
                    <div className="clerk-typing-dots flex gap-1.5 items-center h-5">
                      <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full"></span>
                      <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full"></span>
                      <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full"></span>
                    </div>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="relative z-50 flex items-center gap-2 p-3 bg-[#111] border-t-2 border-[#333] flex-shrink-0">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask Gary something..."
                disabled={isTyping}
                className="flex-1 bg-[#1a1a1a] text-[#c0c0c0] border-2 border-[#333] px-4 py-3 text-base font-[VT323] placeholder:text-[#444] focus:outline-none focus:border-[var(--color-neon-blue)] focus:shadow-[0_0_10px_rgba(0,255,255,0.15)] transition-all disabled:opacity-50"
              />
              <button
                onClick={handleSend}
                disabled={isTyping || !input.trim()}
                className="bg-[var(--color-neon-blue)] text-black p-3 font-black hover:bg-[#33ffff] transition-colors disabled:opacity-30 disabled:cursor-not-allowed shadow-[0_0_10px_rgba(0,255,255,0.3)] hover:shadow-[0_0_15px_rgba(0,255,255,0.5)]"
              >
                <Send size={20} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
