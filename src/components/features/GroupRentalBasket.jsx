import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Copy, X, Trash2, Check, Film, LogOut, Info } from 'lucide-react';
import { useSession } from '../../context/SessionContext';

/**
 * Group rentals panel.
 *
 * The Session context handles real-time sync across tabs; this component
 * is a view + a few actions on top of it. The flow is:
 *
 *   [not in a session]  START GROUP RENTAL  ->  new session id in the URL
 *   [need a name]       naming card         ->  join the room as yourself
 *   [in a session]      share link, live members, basket, vote, decide
 */
/** Gary writes titles in **bold** markers, same as in the chat — render them, don't print them. */
function renderRemark(text = '') {
  return text.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) => (
    chunk.startsWith('**') && chunk.endsWith('**')
      ? <strong key={i} className="not-italic font-black text-[var(--color-neon-yellow)]">{chunk.slice(2, -2)}</strong>
      : chunk
  ));
}

export default function GroupRentalBasket({ onSelectMovie }) {
  const {
    sessionId,
    me,
    myName,
    myAvatar,
    setMyName,
    setMyAvatar,
    avatarPool,
    needsName,
    dismissNamePrompt,
    members,
    groupBasket,
    votes,
    myVote,
    decision,
    recommendedMovie,
    createSession,
    leaveSession,
    removeFromGroupBasket,
    clearGroupBasket,
    castVote,
    finalizeDecision,
    clearDecision,
  } = useSession();

  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nameDraft, setNameDraft] = useState(myName || '');

  useEffect(() => { setNameDraft(myName || ''); }, [myName]);

  // Pop the panel open the first time we land in a fresh session
  useEffect(() => { if (sessionId) setIsOpen(true); }, [sessionId]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard was denied */ }
  };

  const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share;
  const nativeShare = async () => {
    try {
      await navigator.share({
        title: 'Group rental at The Retro Cine-Vault',
        text: `Join session ${sessionId} and help pick tonight's tape.`,
        url: window.location.href,
      });
    } catch { /* the user dismissed the sheet */ }
  };

  const tally = Object.values(votes).reduce((acc, mid) => {
    acc[mid] = (acc[mid] || 0) + 1;
    return acc;
  }, {});

  const submitName = () => {
    const clean = nameDraft.trim().slice(0, 20);
    if (!clean) return;
    setMyName(clean);
    dismissNamePrompt();
  };

  /* -------- Not in a session: single call-to-action -------- */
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
    <>
      {/* Full-screen naming card the first time you join a session */}
      <AnimatePresence>
        {needsName && (
          <motion.div
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ y: 20, scale: 0.95 }} animate={{ y: 0, scale: 1 }}
              className="bg-[#1a1228] border-2 border-[var(--color-neon-pink)] shadow-[0_20px_60px_rgba(0,0,0,0.9)] w-full max-w-md p-6"
            >
              <div className="flex items-center gap-3 mb-1">
                <Users size={22} className="text-[var(--color-neon-pink)]" />
                <h2 className="text-2xl font-black text-white tracking-widest" style={{ fontFamily: "'VT323', monospace" }}>
                  JOIN THE GROUP RENTAL
                </h2>
              </div>
              <p className="text-sm text-white/60 mb-5 leading-relaxed" style={{ fontFamily: "'VT323', monospace" }}>
                Session <span className="text-[var(--color-neon-yellow)] font-black">{sessionId}</span>.
                Pick a name and an avatar — everyone else in the room will see it.
              </p>

              <label className="block text-[0.65rem] font-black uppercase tracking-widest text-white/50 mb-1">YOUR NAME</label>
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submitName(); }}
                maxLength={20}
                placeholder="e.g. Riley"
                className="w-full bg-[#0d0914] text-white text-lg px-3 py-2 border-2 border-[#333] focus:outline-none focus:border-[var(--color-neon-blue)] mb-4"
                style={{ fontFamily: "'VT323', monospace" }}
              />

              <label className="block text-[0.65rem] font-black uppercase tracking-widest text-white/50 mb-2">PICK AN AVATAR</label>
              <div className="flex flex-wrap gap-2 mb-6">
                {avatarPool.map(a => (
                  <button
                    key={a}
                    onClick={() => setMyAvatar(a)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-lg border-2 transition-all ${a === myAvatar ? 'border-[var(--color-neon-pink)] bg-[#2a0f22] scale-110' : 'border-[#333] hover:border-[#666]'}`}
                  >
                    {a}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={submitName}
                  disabled={!nameDraft.trim()}
                  className="flex-1 py-3 bg-[var(--color-neon-pink)] text-white font-black tracking-widest hover:bg-white hover:text-[var(--color-neon-pink)] transition-colors disabled:opacity-40"
                  style={{ fontFamily: "'VT323', monospace", fontSize: '1.1rem' }}
                >
                  JOIN
                </button>
                <button
                  onClick={leaveSession}
                  className="px-4 py-3 text-white/60 hover:text-white text-sm font-black tracking-widest"
                >
                  CANCEL
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="fixed top-6 right-6 z-50 flex flex-col items-end pointer-events-none">
        <button
          onClick={() => setIsOpen(v => !v)}
          className="flex items-center gap-3 bg-[#ff0055] text-white px-5 py-3 font-black rounded-sm shadow-[0_4px_20px_rgba(255,0,85,0.6)] pointer-events-auto hover:bg-[#cc0044] transition-colors border-2 border-white"
          style={{ fontFamily: "'VT323', monospace", fontSize: '1.35rem' }}
        >
          <Users size={22} />
          GROUP · {members.length} · {groupBasket.length}
        </button>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.95 }}
              className="relative mt-4 w-[380px] max-w-[92vw] bg-[#1a1228] border-2 border-[#ff0055] shadow-[0_10px_40px_rgba(0,0,0,0.85)] pointer-events-auto flex flex-col max-h-[85vh] rounded-sm overflow-hidden"
            >
              {/* Header */}
              <div className="bg-[#ff0055] p-3 text-white flex flex-shrink-0 justify-between items-center border-b-2 border-white">
                <h3 className="font-black tracking-widest text-lg flex items-center gap-2" style={{ fontFamily: "'VT323', monospace" }}>
                  <Users size={16} /> SESSION {sessionId}
                </h3>
                <button onClick={() => setIsOpen(false)} className="hover:text-black transition-colors" aria-label="Close"><X size={18} /></button>
              </div>

              {/* Share bar */}
              <div className="p-3 bg-black/50 flex-shrink-0 border-b border-[#333] flex items-center gap-2">
                <div className="flex-1 min-w-0 text-[0.7rem] text-white/70 font-mono truncate" title={window.location.href}>
                  {window.location.href.replace(/^https?:\/\//, '')}
                </div>
                <button
                  onClick={copyLink}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-black rounded whitespace-nowrap ${copied ? 'bg-green-500 text-white' : 'bg-[#ffdc00] text-black hover:bg-white'}`}
                  style={{ fontFamily: "'VT323', monospace" }}
                >
                  {copied ? <><Check size={12} /> COPIED</> : <><Copy size={12} /> INVITE</>}
                </button>
              </div>

              {/* Sync scope note — the honest limitation */}
              <div className="px-3 py-2 bg-[#221031] border-b border-[#3a2540] flex items-start gap-2 text-[0.65rem] text-white/60 leading-snug" style={{ fontFamily: "'VT323', monospace" }}>
                <Info size={12} className="flex-shrink-0 mt-0.5 text-[var(--color-neon-blue)]" />
                <span>Sharing is live between tabs in this browser. No server, so cross-device sharing needs one of you to send the URL.</span>
              </div>

              {/* Live member roster */}
              <div className="p-3 bg-black/30 flex-shrink-0 border-b border-[#333]">
                <h4 className="text-[0.6rem] font-black text-white/50 uppercase tracking-widest mb-2">
                  IN THE ROOM ({members.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {members.length === 0 ? (
                    <div className="text-xs text-white/40 italic">Nobody's here yet.</div>
                  ) : members.map(m => {
                    const isMe = m.id === me.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs border ${isMe ? 'bg-[var(--color-neon-pink)]/20 border-[var(--color-neon-pink)] text-white' : 'bg-black/40 border-[#3a3550] text-white/80'}`}
                        title={isMe ? `${m.name} (you)` : m.name}
                      >
                        <span className="text-base leading-none">{m.avatar}</span>
                        <span className="font-bold" style={{ fontFamily: "'VT323', monospace" }}>{m.name}{isMe && ' (you)'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto custom-scroll bg-[#0d0914] relative">
                {/* Gary's rec if there is one */}
                {recommendedMovie && (
                  <div className="mx-3 mt-3 mb-2 p-2.5 bg-gradient-to-br from-[#1a1a2e] to-[#0d0914] border border-[var(--color-neon-yellow)] rounded-sm flex gap-3">
                    {recommendedMovie.poster_path ? (
                      <img src={recommendedMovie.poster_path} alt="" className="w-10 h-14 object-cover" />
                    ) : (
                      <div className="w-10 h-14 bg-[#222]" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-[0.6rem] font-black uppercase tracking-widest text-[var(--color-neon-yellow)]">GARY SUGGESTS</div>
                      <div className="text-sm font-black text-white truncate">{recommendedMovie.title}</div>
                      <button
                        onClick={() => onSelectMovie(recommendedMovie)}
                        className="text-[0.65rem] text-[var(--color-neon-blue)] hover:text-white uppercase tracking-widest font-bold flex items-center gap-1 mt-1"
                      >
                        <Film size={10} /> View
                      </button>
                    </div>
                  </div>
                )}

                {/* Basket with voting */}
                <div className="p-3">
                  <h4 className="text-[0.6rem] font-black text-white/50 uppercase tracking-widest mb-2">
                    THE BASKET ({groupBasket.length})
                  </h4>
                  {groupBasket.length === 0 ? (
                    /* Empty state: say what this is and how to run it, right where they're looking */
                    <div className="py-2">
                      <div className="text-center mb-4">
                        <div className="text-3xl mb-1">🍿</div>
                        <div className="text-white font-black tracking-widest text-sm" style={{ fontFamily: "'VT323', monospace" }}>
                          NOBODY'S PICKED ANYTHING YET
                        </div>
                      </div>

                      <ol className="space-y-2.5 mb-4">
                        {[
                          ['1', 'Share the link', 'Send the invite link so everyone lands in this same room.'],
                          ['2', 'Toss tapes in', 'Open any tape and hit TOSS IN BASKET. Everyone can add.'],
                          ['3', 'Vote', 'Each person votes for one tape. Change your mind any time.'],
                          ['4', 'Let Gary decide', 'DECIDE FOR US counts the votes and breaks ties by rating.'],
                        ].map(([n, title, body]) => (
                          <li key={n} className="flex gap-2.5">
                            <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[var(--color-neon-pink)] text-white text-[0.65rem] font-black flex items-center justify-center mt-0.5">
                              {n}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white uppercase tracking-wide">{title}</div>
                              <div className="text-[0.68rem] text-white/50 leading-snug">{body}</div>
                            </div>
                          </li>
                        ))}
                      </ol>

                      <button
                        onClick={copyLink}
                        className={`w-full py-2.5 font-black tracking-widest border-2 transition-colors flex items-center justify-center gap-2 ${copied ? 'bg-green-500 text-white border-green-400' : 'bg-[var(--color-neon-yellow)] text-black border-white hover:bg-white'}`}
                        style={{ fontFamily: "'VT323', monospace", fontSize: '1.05rem' }}
                      >
                        {copied ? <><Check size={14} /> LINK COPIED</> : <><Copy size={14} /> COPY INVITE LINK</>}
                      </button>
                      {canNativeShare && (
                        <button
                          onClick={nativeShare}
                          className="w-full mt-2 py-2 text-[0.7rem] font-black tracking-widest text-white/60 border border-[#3a3550] hover:text-white hover:border-white transition-colors"
                        >
                          SHARE…
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {groupBasket.map(movie => {
                        const votesForThis = tally[movie.id] || 0;
                        const iVoted = myVote === movie.id;
                        return (
                          <li
                            key={movie.id}
                            className={`flex gap-2 p-2 border rounded transition-colors ${iVoted ? 'border-[var(--color-neon-pink)] bg-[#2a0f22]' : 'border-[#333] bg-[#111] hover:border-[#555]'}`}
                          >
                            <button
                              onClick={() => onSelectMovie(movie)}
                              className="flex-shrink-0"
                              aria-label={`View ${movie.title}`}
                            >
                              {movie.poster_path ? (
                                <img src={movie.poster_path} alt="" className="w-10 h-14 object-cover border border-[#222]" />
                              ) : (
                                <div className="w-10 h-14 bg-[#222] flex items-center justify-center text-[0.5rem] text-center p-1 border border-[#333]">NO ART</div>
                              )}
                            </button>
                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                              <div className="text-sm font-bold text-white truncate">{movie.title}</div>
                              <div className="text-[0.65rem] text-white/50 flex items-center gap-2">
                                <span>{movie.release_year || '—'}</span>
                                {votesForThis > 0 && (
                                  <span className="text-[var(--color-neon-yellow)] font-black">
                                    {votesForThis} vote{votesForThis === 1 ? '' : 's'}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-end justify-center gap-1">
                              <button
                                onClick={() => castVote(movie.id)}
                                className={`text-[0.65rem] font-black px-2 py-1 border transition-colors ${iVoted ? 'bg-[var(--color-neon-pink)] text-white border-[var(--color-neon-pink)]' : 'text-white/60 border-[#3a3550] hover:text-white hover:border-white'}`}
                                style={{ fontFamily: "'VT323', monospace" }}
                              >
                                {iVoted ? '✓ VOTED' : 'VOTE'}
                              </button>
                              <button
                                onClick={() => removeFromGroupBasket(movie.id)}
                                className="text-red-500/70 hover:text-red-400 p-0.5"
                                aria-label={`Remove ${movie.title}`}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              {/* Footer actions */}
              <div className="p-3 bg-[#1a1228] border-t-2 border-[#ff0055] flex-shrink-0 flex flex-col gap-2">
                <button
                  onClick={finalizeDecision}
                  disabled={groupBasket.length === 0}
                  className={`w-full py-3 border-2 transition-all font-black tracking-widest ${groupBasket.length === 0 ? 'bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed' : 'bg-[#00ffcc] text-black border-white hover:bg-white hover:text-[#00ffcc] shadow-[0_0_15px_rgba(0,255,204,0.3)]'}`}
                  style={{ fontFamily: "'VT323', monospace", fontSize: '1.2rem' }}
                >
                  DECIDE FOR US
                </button>

                <div className="flex justify-between items-center px-1">
                  <button
                    onClick={clearGroupBasket}
                    disabled={groupBasket.length === 0}
                    className="text-[0.65rem] font-black uppercase text-gray-500 hover:text-red-400 disabled:opacity-20 transition-colors"
                  >
                    EMPTY BASKET
                  </button>
                  <button
                    onClick={leaveSession}
                    className="text-[0.65rem] font-black uppercase text-gray-500 hover:text-white transition-colors flex items-center gap-1"
                  >
                    <LogOut size={10} /> LEAVE
                  </button>
                </div>
              </div>

              {/* The verdict covers the whole panel and scrolls — it used to be pinned inside
                  the short footer strip, which cropped the poster and the remark. */}
              <AnimatePresence>
                {decision && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-50 bg-[#1a1228] flex flex-col"
                  >
                    <div className="bg-[var(--color-neon-yellow)] text-black px-3 py-2 flex items-center justify-between flex-shrink-0">
                      <span className="font-black tracking-widest text-sm" style={{ fontFamily: "'VT323', monospace" }}>
                        CLERK'S FINAL SAY
                      </span>
                      <button onClick={clearDecision} aria-label="Back to voting" className="hover:text-white transition-colors">
                        <X size={16} />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4">
                      <div className="flex gap-3 mb-4">
                        <button onClick={() => onSelectMovie(decision.movie)} className="flex-shrink-0 group">
                          {decision.movie.poster_path ? (
                            <img
                              src={decision.movie.poster_path}
                              alt=""
                              className="w-24 h-36 object-cover border-2 border-[var(--color-neon-yellow)] shadow-[0_6px_20px_rgba(0,0,0,0.7)] group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-24 h-36 bg-[#222] border-2 border-[#333]" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0 flex flex-col justify-center">
                          <div className="text-xl font-black text-white leading-tight break-words">{decision.movie.title}</div>
                          <div className="text-sm text-white/60 mt-1">{decision.movie.release_year || '—'}</div>
                          <div className="text-[0.7rem] text-[var(--color-neon-yellow)] font-black mt-2 uppercase tracking-widest">
                            {decision.voteCount} of {decision.memberCount} voted
                          </div>
                          {decision.backers?.length > 0 && (
                            <div className="text-[0.65rem] text-white/50 mt-0.5">
                              Backed by {decision.backers.join(', ')}
                            </div>
                          )}
                          <button
                            onClick={() => onSelectMovie(decision.movie)}
                            className="mt-2 text-[0.7rem] font-black uppercase tracking-widest text-[var(--color-neon-blue)] hover:text-white flex items-center gap-1 w-fit"
                          >
                            <Film size={11} /> View details
                          </button>
                        </div>
                      </div>

                      {/* Per-tape breakdown, so nobody has to take the verdict on faith */}
                      {Object.keys(decision.tally || {}).length > 0 && (
                        <div className="mb-4">
                          <div className="text-[0.6rem] font-black text-white/40 uppercase tracking-widest mb-2">THE COUNT</div>
                          <div className="space-y-1.5">
                            {groupBasket
                              .map(m => ({ movie: m, count: decision.tally[m.id] || 0 }))
                              .sort((a, b) => b.count - a.count)
                              .map(({ movie, count }) => (
                                <div key={movie.id} className="flex items-center gap-2">
                                  <span className={`flex-1 min-w-0 truncate text-xs ${movie.id === decision.movie.id ? 'text-white font-bold' : 'text-white/50'}`}>
                                    {movie.title}
                                  </span>
                                  <div className="w-20 h-1.5 bg-black rounded-full overflow-hidden flex-shrink-0">
                                    <div
                                      className="h-full bg-gradient-to-r from-[#ff0055] to-[var(--color-neon-yellow)]"
                                      style={{ width: `${decision.memberCount ? (count / decision.memberCount) * 100 : 0}%` }}
                                    />
                                  </div>
                                  <span className="text-[0.65rem] text-white/60 w-4 text-right flex-shrink-0">{count}</span>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}

                      <div className="bg-black/50 p-3 border-l-4 border-[#ff0055] font-serif italic text-sm text-gray-300 leading-relaxed">
                        "{renderRemark(decision.remark)}"
                      </div>
                    </div>

                    <div className="p-3 border-t border-[#3a2540] flex-shrink-0">
                      <button
                        onClick={clearDecision}
                        className="w-full py-2 bg-transparent border border-gray-600 text-gray-400 text-[0.7rem] font-black uppercase tracking-widest hover:text-white hover:border-white transition-colors"
                      >
                        BACK TO VOTING
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
