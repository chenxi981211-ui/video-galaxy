import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';

const SessionContext = createContext();

/* ------------------------------------------------------------------ *
 * Group rentals: real presence + voting, no backend.
 *
 * All state for a session `<sid>` lives under one localStorage key,
 * `cinevault-session-<sid>`, so any tab that has that key gets the whole
 * picture in one read. A BroadcastChannel per session pushes changes to
 * every other tab in this browser instantly; localStorage's `storage` event
 * covers older browsers as a fallback.
 *
 * "Shareable" here means: paste the URL in another tab (or another window)
 * of the same browser and it joins. Truly cross-machine sharing needs a
 * server; that's called out in the UI when a session is created.
 * ------------------------------------------------------------------ */

const AVATAR_POOL = ['🎬', '📼', '🍿', '🎥', '📽️', '🎞️', '🕶️', '👽', '🤖', '💀', '🦖', '🎃'];
const NAME_KEY = 'cinevault-user-name';
const AVATAR_KEY = 'cinevault-user-avatar';

const uid = () => Math.random().toString(36).substring(2, 10);
const shortId = () => Math.random().toString(36).substring(2, 8).toUpperCase();

const storageKey = (sid) => `cinevault-session-${sid}`;
const channelName = (sid) => `cinevault-session-${sid}`;

const emptyState = () => ({
  members: {},      // { memberId: { id, name, avatar, joinedAt, lastSeenAt } }
  basket: [],       // [{ id, title, poster_path, ..., addedBy }]
  votes: {},        // { memberId: movieId }
  recommendedMovie: null,
  decision: null,   // { movie, tally, remark, decidedAt }
});

function readState(sid) {
  if (!sid) return emptyState();
  try {
    const raw = localStorage.getItem(storageKey(sid));
    return raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
  } catch {
    return emptyState();
  }
}

function writeState(sid, state) {
  if (!sid) return;
  localStorage.setItem(storageKey(sid), JSON.stringify(state));
}

function getSessionFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('session');
}

function setSessionInUrl(sid) {
  const url = new URL(window.location.href);
  if (sid) url.searchParams.set('session', sid);
  else url.searchParams.delete('session');
  window.history.replaceState({}, '', url);
}

export function SessionProvider({ children }) {
  const [sessionId, setSessionId] = useState(null);
  const [state, setState] = useState(emptyState);

  // Stable identity for this tab; persisted so a reload doesn't create a new person
  const [me] = useState(() => {
    let id = sessionStorage.getItem('cinevault-me-id');
    if (!id) { id = uid(); sessionStorage.setItem('cinevault-me-id', id); }
    return { id };
  });
  const [myName, setMyNameState] = useState(() => localStorage.getItem(NAME_KEY) || '');
  const [myAvatar, setMyAvatarState] = useState(
    () => localStorage.getItem(AVATAR_KEY) || AVATAR_POOL[Math.floor(Math.random() * AVATAR_POOL.length)]
  );

  const setMyName = useCallback((name) => {
    setMyNameState(name);
    localStorage.setItem(NAME_KEY, name);
  }, []);
  const setMyAvatar = useCallback((avatar) => {
    setMyAvatarState(avatar);
    localStorage.setItem(AVATAR_KEY, avatar);
  }, []);

  const channelRef = useRef(null);

  /**
   * Every mutation reads-modifies-writes the same key, then broadcasts. Reading
   * fresh every time avoids the "two tabs both saw an old copy" race, which is
   * the whole reason the previous localStorage-per-key layout couldn't hold a
   * real member list.
   */
  const mutate = useCallback((fn) => {
    if (!sessionId) return;
    const current = readState(sessionId);
    const next = fn(current);
    if (!next || next === current) return;
    writeState(sessionId, next);
    setState(next);
    channelRef.current?.postMessage({ type: 'state', state: next });
  }, [sessionId]);

  // Attach to a session: wire the channel, register as a member, listen for updates.
  useEffect(() => {
    if (!sessionId) return undefined;

    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(channelName(sessionId)) : null;
    channelRef.current = channel;

    const onMessage = (event) => {
      if (event.data?.type === 'state' && event.data.state) {
        setState(event.data.state);
      } else if (event.data?.type === 'request-state') {
        // A newly-joined tab just asked; reply with what we have.
        const current = readState(sessionId);
        channel?.postMessage({ type: 'state', state: current });
      }
    };
    channel?.addEventListener('message', onMessage);

    // Cross-browser fallback: some older browsers don't have BroadcastChannel
    const onStorage = (e) => {
      if (e.key === storageKey(sessionId) && e.newValue) {
        try { setState(JSON.parse(e.newValue)); } catch { /* ignore */ }
      }
    };
    window.addEventListener('storage', onStorage);

    // Seed our local copy from whatever's on disk, then ask peers for their fresh state
    setState(readState(sessionId));
    channel?.postMessage({ type: 'request-state' });

    return () => {
      channel?.removeEventListener('message', onMessage);
      channel?.close();
      window.removeEventListener('storage', onStorage);
      channelRef.current = null;
    };
  }, [sessionId]);

  // Join / heartbeat: keep this member in the roster as long as the tab is open.
  useEffect(() => {
    if (!sessionId || !myName) return undefined;

    const register = () => mutate((s) => ({
      ...s,
      members: {
        ...s.members,
        [me.id]: {
          id: me.id,
          name: myName,
          avatar: myAvatar,
          joinedAt: s.members[me.id]?.joinedAt || Date.now(),
          lastSeenAt: Date.now(),
        },
      },
    }));
    register();
    const beat = setInterval(register, 15_000);

    const onUnload = () => {
      // Drop out of the roster so others see us go, but keep the vote: a page refresh
      // shouldn't cost you your pick, and the same tab id comes back on reload.
      // Stale votes from people who never return are ignored at tally time.
      const current = readState(sessionId);
      const { [me.id]: _dropped, ...rest } = current.members || {};
      writeState(sessionId, { ...current, members: rest });
    };
    window.addEventListener('beforeunload', onUnload);

    return () => {
      clearInterval(beat);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [sessionId, myName, myAvatar, me.id, mutate]);

  // Auto-join the session in the URL, but pause until we know who we are.
  const [needsName, setNeedsName] = useState(false);
  useEffect(() => {
    const sid = getSessionFromUrl();
    if (!sid) return;
    setSessionId(sid);
    if (!localStorage.getItem(NAME_KEY)) setNeedsName(true);
  }, []);

  const createSession = useCallback(() => {
    const sid = shortId();
    setSessionInUrl(sid);
    setSessionId(sid);
    if (!localStorage.getItem(NAME_KEY)) setNeedsName(true);
  }, []);

  const leaveSession = useCallback(() => {
    if (sessionId) {
      // Take ourselves off the roster before we disconnect
      const current = readState(sessionId);
      const { [me.id]: _m, ...rest } = current.members || {};
      const { [me.id]: _v, ...restVotes } = current.votes || {};
      writeState(sessionId, { ...current, members: rest, votes: restVotes });
      channelRef.current?.postMessage({ type: 'state', state: { ...current, members: rest, votes: restVotes } });
    }
    setSessionInUrl(null);
    setSessionId(null);
    setState(emptyState());
    setNeedsName(false);
  }, [sessionId, me.id]);

  const addToGroupBasket = useCallback((movie) => {
    mutate((s) => {
      if (s.basket.some(m => m.id === movie.id)) return s;
      return {
        ...s,
        basket: [...s.basket, {
          id: movie.id,
          title: movie.title,
          poster_path: movie.poster_path,
          release_year: movie.release_year,
          vote_average: movie.vote_average,
          overview: movie.overview,
          rating: movie.rating,
          addedBy: me.id,
        }],
      };
    });
  }, [mutate, me.id]);

  const removeFromGroupBasket = useCallback((movieId) => {
    mutate((s) => {
      const votes = { ...s.votes };
      // A vote for a tape that just left the basket doesn't count for anything
      Object.keys(votes).forEach(k => { if (votes[k] === movieId) delete votes[k]; });
      return { ...s, basket: s.basket.filter(m => m.id !== movieId), votes };
    });
  }, [mutate]);

  const clearGroupBasket = useCallback(() => {
    mutate((s) => ({ ...s, basket: [], votes: {}, decision: null }));
  }, [mutate]);

  const castVote = useCallback((movieId) => {
    mutate((s) => {
      if (!s.basket.some(m => m.id === movieId)) return s;
      // Voting for the same tape again unvotes it, so a member isn't stuck with a mispick
      const current = s.votes[me.id];
      const votes = { ...s.votes };
      if (current === movieId) delete votes[me.id];
      else votes[me.id] = movieId;
      return { ...s, votes, decision: null };
    });
  }, [mutate, me.id]);

  const finalizeDecision = useCallback(() => {
    mutate((s) => {
      if (!s.basket.length) return s;

      // Only count votes from people currently in the room — a vote left behind by
      // someone who closed their tab shouldn't decide the night.
      const present = new Set(Object.keys(s.members));
      const liveVotes = Object.entries(s.votes).filter(([memberId]) => present.has(memberId));

      const tally = {};
      liveVotes.forEach(([, movieId]) => { tally[movieId] = (tally[movieId] || 0) + 1; });

      const memberCount = Math.max(1, present.size);
      const voteCount = liveVotes.length;

      let winnerId;
      let remark;

      if (voteCount === 0) {
        // Nobody voted — the clerk picks the most-liked tape by rating and sighs about it
        const sorted = [...s.basket].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
        winnerId = sorted[0].id;
        remark = "Nobody voted. *sigh* Fine, I'll pick. Take the one with the best rating and go home.";
      } else {
        const top = Object.entries(tally).sort((a, b) => b[1] - a[1]);
        const [topId, topVotes] = top[0];
        const tied = top.filter(([, v]) => v === topVotes);

        if (tied.length > 1) {
          // Break the tie with rating, not another random roll — the group can see why
          winnerId = tied
            .map(([mid]) => s.basket.find(m => m.id === Number(mid)))
            .filter(Boolean)
            .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))[0].id;
          remark = `Split ${tied.length} ways. *rolls eyes* I broke the tie with the ratings. You're welcome.`;
        } else {
          winnerId = Number(topId);
          const consensus = topVotes / memberCount;
          if (consensus >= 0.9) remark = "Wow, an actual consensus. Try not to strain something agreeing.";
          else if (consensus >= 0.6) remark = "Solid majority. Take it before someone changes their mind.";
          else remark = "A plurality, not a mandate. Somebody's gonna be bitter. Not my problem.";
        }
      }

      const winner = s.basket.find(m => m.id === Number(winnerId));
      if (!winner) return s;

      return {
        ...s,
        decision: {
          movie: winner,
          tally,
          voteCount,
          memberCount,
          remark,
          decidedAt: Date.now(),
        },
      };
    });
  }, [mutate]);

  const clearDecision = useCallback(() => mutate((s) => ({ ...s, decision: null })), [mutate]);

  const setRecommendedMovie = useCallback((movie) => {
    mutate((s) => ({ ...s, recommendedMovie: movie || null }));
  }, [mutate]);

  const members = useMemo(() => Object.values(state.members || {}), [state.members]);
  const myVote = state.votes?.[me.id] || null;

  return (
    <SessionContext.Provider value={{
      sessionId,
      me,
      myName,
      myAvatar,
      setMyName,
      setMyAvatar,
      avatarPool: AVATAR_POOL,
      needsName,
      dismissNamePrompt: () => setNeedsName(false),

      members,
      groupBasket: state.basket || [],
      votes: state.votes || {},
      myVote,
      decision: state.decision,
      recommendedMovie: state.recommendedMovie,

      createSession,
      leaveSession,
      addToGroupBasket,
      removeFromGroupBasket,
      clearGroupBasket,
      castVote,
      finalizeDecision,
      clearDecision,
      setRecommendedMovie,
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within a SessionProvider');
  return context;
}
