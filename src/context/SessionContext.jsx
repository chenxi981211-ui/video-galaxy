import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const SessionContext = createContext();

// Mock users for compatibility testing
const MOCK_FRIENDS = [
  { name: 'Dave', genres: ['HORROR', 'SCI-FI'], avatar: 'D' },
  { name: 'Sarah', genres: ['COMEDY', 'DRAMA'], avatar: 'S' },
  { name: 'The Clerk', genres: ['CRIME', 'THRILLER'], avatar: 'C' }
];

export function SessionProvider({ children }) {
  const [sessionId, setSessionId] = useState(null);
  const [groupBasket, setGroupBasket] = useState([]);
  const [recommendedMovie, setRecommendedMovie] = useState(null);
  const [userProfile, setUserProfile] = useState({ 
    name: 'You', 
    genres: ['ACTION', 'SCI-FI'],
    avatar: 'Y'
  });
  const [friends] = useState(MOCK_FRIENDS);

  // On mount, check URL for session ID
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('session');
    
    if (sid) {
      setSessionId(sid);
      const storedBasket = localStorage.getItem(`rentalBasket_${sid}`);
      if (storedBasket) {
        try {
          setGroupBasket(JSON.parse(storedBasket));
        } catch (e) {
          console.error("Failed to parse group basket", e);
        }
      }
      
      const storedRec = localStorage.getItem(`recommendedMovie_${sid}`);
      if (storedRec) {
        try {
          setRecommendedMovie(JSON.parse(storedRec));
        } catch (e) {
          console.error("Failed to parse recommended movie", e);
        }
      }
    }
  }, []);

  // Listen for storage changes from other tabs
  useEffect(() => {
    if (!sessionId) return;

    const handleStorageChange = (e) => {
      if (e.key === `rentalBasket_${sessionId}`) {
        if (e.newValue) {
          try {
            setGroupBasket(JSON.parse(e.newValue));
          } catch (err) {
            console.error(err);
          }
        } else {
          setGroupBasket([]);
        }
      } else if (e.key === `recommendedMovie_${sessionId}`) {
        if (e.newValue) {
          try {
            setRecommendedMovie(JSON.parse(e.newValue));
          } catch (err) {
            console.error(err);
          }
        } else {
          setRecommendedMovie(null);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [sessionId]);

  const createSession = useCallback(() => {
    const newSid = Math.random().toString(36).substring(2, 8).toUpperCase();
    const newUrl = new URL(window.location.href);
    newUrl.searchParams.set('session', newSid);
    window.history.pushState({}, '', newUrl);
    setSessionId(newSid);
    setGroupBasket([]);
    setRecommendedMovie(null);
  }, []);

  const leaveSession = useCallback(() => {
    const newUrl = new URL(window.location.href);
    newUrl.searchParams.delete('session');
    window.history.pushState({}, '', newUrl);
    setSessionId(null);
    setGroupBasket([]);
  }, []);

  const addToGroupBasket = useCallback((movie) => {
    if (!sessionId) return;
    
    setGroupBasket((prev) => {
      // Don't add duplicates
      if (prev.some(m => m.id === movie.id)) return prev;
      
      const newBasket = [...prev, movie];
      localStorage.setItem(`rentalBasket_${sessionId}`, JSON.stringify(newBasket));
      
      // Trigger a custom event for the current window since storage event only fires for OTHER windows
      window.dispatchEvent(new StorageEvent('storage', {
        key: `rentalBasket_${sessionId}`,
        newValue: JSON.stringify(newBasket)
      }));
      
      return newBasket;
    });
  }, [sessionId]);

  const updateRecommendedMovie = useCallback((movie) => {
    if (!sessionId) return;
    
    setRecommendedMovie(movie);
    if (movie) {
      localStorage.setItem(`recommendedMovie_${sessionId}`, JSON.stringify(movie));
    } else {
      localStorage.removeItem(`recommendedMovie_${sessionId}`);
    }
    
    window.dispatchEvent(new StorageEvent('storage', {
      key: `recommendedMovie_${sessionId}`,
      newValue: movie ? JSON.stringify(movie) : null
    }));
  }, [sessionId]);

  const removeFromGroupBasket = useCallback((movieId) => {
    if (!sessionId) return;
    
    setGroupBasket((prev) => {
      const newBasket = prev.filter(m => m.id !== movieId);
      localStorage.setItem(`rentalBasket_${sessionId}`, JSON.stringify(newBasket));
      
      window.dispatchEvent(new StorageEvent('storage', {
        key: `rentalBasket_${sessionId}`,
        newValue: JSON.stringify(newBasket)
      }));
      
      return newBasket;
    });
  }, [sessionId]);
  
  const clearGroupBasket = useCallback(() => {
    if (!sessionId) return;
    localStorage.removeItem(`rentalBasket_${sessionId}`);
    setGroupBasket([]);
    window.dispatchEvent(new StorageEvent('storage', {
      key: `rentalBasket_${sessionId}`,
      newValue: null
    }));
  }, [sessionId]);

  return (
    <SessionContext.Provider value={{ 
      sessionId, 
      groupBasket, 
      userProfile,
      friends,
      createSession, 
      leaveSession,
      addToGroupBasket, 
      removeFromGroupBasket,
      clearGroupBasket,
      setRecommendedMovie: updateRecommendedMovie,
      recommendedMovie
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error('useSession must be used within a SessionProvider');
  }
  return context;
}
