import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, RotateCcw } from 'lucide-react';
import { chatWithClerk, hasApiKey } from '../../lib/gemini';
import { useSession } from '../../context/SessionContext';
import { searchMovieByTitle } from '../../lib/tmdb';

// public/ assets need the deploy base prefixed; a bare "/gary-avatar.png" resolves to the
// domain root and 404s wherever the app isn't served from "/".
const GARY_AVATAR = `${import.meta.env.BASE_URL}gary-avatar.png`;

const GREETING = "...Yeah? Oh, a customer. *adjusts name tag* Welcome to The Retro Cine-Vault or whatever. I'm Gary. Tell me a genre, a decade, or a movie you actually liked, and I'll find you something. Make it quick — my break's in twenty minutes.";

const SUGGESTIONS = [
  'Something scary from the 80s',
  'I loved Blade Runner',
  'Best 90s comedy',
  'Surprise me with a hidden gem',
];

// Movie titles come back wrapped in **bold** markers, which become clickable lookups.
const MOVIE_TITLE_REGEX = /\*\*(.+?)\*\*/g;

function parseClerkMessage(text, onMovieClick) {
  const parts = [];
  let lastIndex = 0;
  let match;
  const regex = new RegExp(MOVIE_TITLE_REGEX.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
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

  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts.length > 0 ? parts : text;
}

export default function SullenClerkChat({ onSelectMovie }) {
  const { setRecommendedMovie } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [status, setStatus] = useState(null);
  const [hasGreeted, setHasGreeted] = useState(false);
  const [searchingMovie, setSearchingMovie] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, status]);

  useEffect(() => {
    if (isOpen && inputRef.current) inputRef.current.focus();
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

  const send = useCallback(async (text) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    const history = messages;
    setMessages(prev => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await chatWithClerk(trimmed, history, { onStatus: setStatus });
      setMessages(prev => [...prev, { role: 'clerk', content: response }]);
    } catch (error) {
      console.error('Clerk error:', error);
      setMessages(prev => [...prev, { role: 'clerk', content: "*static noise* ...The store terminal just ate it. Ask me again." }]);
    } finally {
      setIsTyping(false);
      setStatus(null);
    }
  }, [isTyping, messages]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
    e.stopPropagation(); // don't let the store's shortcuts fire while typing
  };

  const resetConversation = () => {
    setMessages([{ role: 'clerk', content: GREETING }]);
    setInput('');
  };

  const showSuggestions = messages.length <= 1 && !isTyping;

  return (
    <>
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

      {/* FAB — sits to the right of the tracking knob so the two don't overlap */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            id="clerk-chat-fab"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', damping: 15, stiffness: 200 }}
            onClick={handleOpen}
            className="fixed bottom-6 left-6 z-50 bg-[#222] border-4 border-[var(--color-neon-blue)] shadow-[0_0_25px_rgba(0,0,0,0.5)] hover:bg-[#111] transition-all flex items-center justify-center group clerk-fab-pulse overflow-hidden w-[74px] h-[74px] rounded-sm"
            aria-label="Ask Gary the clerk"
          >
            <img src={GARY_AVATAR} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="absolute -top-11 left-0 opacity-0 group-hover:opacity-100 bg-black text-white px-3 py-1.5 text-base whitespace-nowrap transition-opacity pointer-events-none z-10">
              Ask The Clerk
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="clerk-chat-panel"
            initial={{ y: 100, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 100, opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', damping: 22, stiffness: 220 }}
            className="fixed bottom-6 left-6 z-50 w-[400px] max-w-[calc(100vw-60px)] h-[min(560px,calc(100vh-140px))] flex flex-col bg-[#0a0a0a] border-4 border-[#333] shadow-[0_0_60px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            <div className="absolute inset-0 clerk-scanlines pointer-events-none z-40" />
            <div className="absolute inset-0 shadow-[inset_0_0_60px_rgba(0,0,0,0.6)] pointer-events-none z-30" />

            {/* Header */}
            <div className="relative z-50 flex items-center justify-between px-4 py-2 bg-[#111] border-b-2 border-[#333] flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[var(--color-neon-blue)] flex-shrink-0">
                  <img src={GARY_AVATAR} alt="Gary" className="w-full h-full object-cover" />
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-[var(--color-neon-blue)] rounded-full border border-[#111] clerk-status-blink" />
                </div>
                <div>
                  <h3 className="text-[var(--color-neon-yellow)] text-xl font-black tracking-widest uppercase leading-none">GARY</h3>
                  <span className="text-[0.55rem] text-[#555] uppercase tracking-wider font-bold leading-none">
                    {hasApiKey ? 'on shift · knows the catalog' : 'sim mode · still reads the shelves'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={resetConversation} className="text-[#555] hover:text-[var(--color-neon-blue)] transition-colors" title="Start over" aria-label="Start over">
                  <RotateCcw size={18} />
                </button>
                <button onClick={() => setIsOpen(false)} className="text-[#666] hover:text-[var(--color-neon-pink)] transition-colors" aria-label="Close chat">
                  <X size={22} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="relative z-20 flex-1 overflow-y-auto p-4 space-y-4 clerk-messages-scroll">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start gap-2'}`}>
                  {msg.role === 'clerk' && (
                    <div className="w-7 h-7 rounded-full overflow-hidden border border-[var(--color-neon-blue)]/30 flex-shrink-0 mt-1">
                      <img src={GARY_AVATAR} alt="" className="w-full h-full object-cover opacity-70" />
                    </div>
                  )}
                  <div className={`max-w-[82%] px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'clerk'
                      ? 'bg-[#1a1a2e] text-[#c8c8d8] border-l-3 border-[var(--color-neon-blue)] rounded-r-lg rounded-tl-lg'
                      : 'bg-[#2a1a2e] text-[#e0d0e0] rounded-l-lg rounded-tr-lg border-r-3 border-[var(--color-neon-pink)]'
                  }`}>
                    {msg.role === 'clerk' && (
                      <span className="block text-[0.6rem] font-black text-[var(--color-neon-yellow)] uppercase tracking-widest mb-1.5 opacity-70">Gary</span>
                    )}
                    {msg.role === 'clerk' ? parseClerkMessage(msg.content, handleMovieClick) : msg.content}
                  </div>
                </div>
              ))}

              {showSuggestions && (
                <div className="flex flex-wrap gap-2 pt-1 pl-9">
                  {SUGGESTIONS.map(suggestion => (
                    <button
                      key={suggestion}
                      onClick={() => send(suggestion)}
                      className="text-xs px-3 py-1.5 border border-[#3a3550] text-[#9d94b4] hover:border-[var(--color-neon-blue)] hover:text-[var(--color-neon-blue)] transition-colors rounded-sm"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}

              {isTyping && (
                <div className="flex justify-start gap-2">
                  <div className="w-7 h-7 rounded-full overflow-hidden border border-[var(--color-neon-blue)]/30 flex-shrink-0 mt-1">
                    <img src={GARY_AVATAR} alt="" className="w-full h-full object-cover opacity-70" />
                  </div>
                  <div className="bg-[#1a1a2e] border-l-3 border-[var(--color-neon-blue)] rounded-r-lg rounded-tl-lg px-4 py-3">
                    <span className="block text-[0.6rem] font-black text-[var(--color-neon-yellow)] uppercase tracking-widest mb-1.5 opacity-70">Gary</span>
                    {status ? (
                      <span className="text-xs text-[#8f88a8] italic">*{status}*</span>
                    ) : (
                      <div className="clerk-typing-dots flex gap-1.5 items-center h-5">
                        <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full" />
                        <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full" />
                        <span className="w-2 h-2 bg-[var(--color-neon-blue)] rounded-full" />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="relative z-50 flex items-center gap-2 p-3 bg-[#111] border-t-2 border-[#333] flex-shrink-0">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask Gary for something..."
                disabled={isTyping}
                className="flex-1 bg-[#1a1a1a] text-[#c0c0c0] border-2 border-[#333] px-4 py-3 text-base placeholder:text-[#444] focus:outline-none focus:border-[var(--color-neon-blue)] transition-all disabled:opacity-50"
              />
              <button
                onClick={() => send(input)}
                disabled={isTyping || !input.trim()}
                className="bg-[var(--color-neon-blue)] text-black p-3 font-black hover:bg-[#33ffff] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Send"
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
