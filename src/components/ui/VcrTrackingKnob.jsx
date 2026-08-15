import React, { useCallback, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DECADES } from '../../lib/tmdb';

const RATINGS = [
  { value: 0, label: 'ANY' },
  { value: 6, label: '6+' },
  { value: 7, label: '7+' },
  { value: 7.5, label: '7.5+' },
  { value: 8, label: '8+' },
];

const SWEEP = 270;

/**
 * The store's filter, built as a VCR faceplate: every option is a labelled button you can
 * see and press. The knob is still here and still draggable, but it's no longer the only
 * way to set anything — the old version hid its values behind a drag and pushed its
 * buttons outside the panel.
 */
export default function VcrTrackingKnob({
  decade = 'all',
  minRating = 0,
  tapeCount = 0,
  searchTerm = '',
  onSearchClick,
  onFilterChange,
  onStatic,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const knobRef = useRef(null);
  const staticTimer = useRef(null);

  const decadeIndex = Math.max(0, DECADES.findIndex(d => d.id === decade));
  const rotation = -135 + (decadeIndex / (DECADES.length - 1)) * SWEEP;
  const isDefault = decade === 'all' && minRating === 0;

  const triggerStatic = useCallback(() => {
    onStatic?.(true);
    clearTimeout(staticTimer.current);
    staticTimer.current = setTimeout(() => onStatic?.(false), 260);
  }, [onStatic]);

  const setDecade = useCallback((id) => {
    onFilterChange?.(prev => {
      if (prev.decade === id) return prev;
      return { ...prev, decade: id };
    });
    if (decade !== id) triggerStatic();
  }, [onFilterChange, triggerStatic, decade]);

  const setRating = useCallback((value) => {
    onFilterChange?.(prev => (prev.minRating === value ? prev : { ...prev, minRating: value }));
    if (minRating !== value) triggerStatic();
  }, [onFilterChange, triggerStatic, minRating]);

  /** Drag the dial to sweep decades — point it where you want, no accumulated deltas. */
  const decadeFromPointer = useCallback((clientX, clientY) => {
    const rect = knobRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let angle = Math.atan2(dx, -dy) * (180 / Math.PI);
    angle = Math.max(-135, Math.min(135, angle));
    const index = Math.round(((angle + 135) / SWEEP) * (DECADES.length - 1));
    return DECADES[index].id;
  }, []);

  const handlePointerDown = (e) => {
    e.preventDefault();
    setIsDragging(true);
    knobRef.current?.setPointerCapture(e.pointerId);
    const next = decadeFromPointer(e.clientX, e.clientY);
    if (next) setDecade(next);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const next = decadeFromPointer(e.clientX, e.clientY);
    if (next) setDecade(next);
  };

  const handlePointerUp = (e) => {
    setIsDragging(false);
    knobRef.current?.releasePointerCapture?.(e.pointerId);
  };

  const stepDecade = (direction) => {
    const next = Math.max(0, Math.min(DECADES.length - 1, decadeIndex + direction));
    setDecade(DECADES[next].id);
  };

  return (
    <div className="tracking-panel">
      <div className="tracking-panel-title">TRACKING CONTROL</div>

      {/* Dial */}
      <div className="tracking-dial-group">
        <div
          ref={knobRef}
          role="slider"
          tabIndex={0}
          aria-label="Decade dial"
          aria-valuetext={DECADES[decadeIndex].long}
          aria-valuemin={0}
          aria-valuemax={DECADES.length - 1}
          aria-valuenow={decadeIndex}
          className={`tracking-knob ${isDragging ? 'is-dragging' : ''}`}
          style={{ transform: `rotate(${rotation}deg)`, transition: isDragging ? 'none' : 'transform 0.2s ease-out' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); stepDecade(1); }
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); stepDecade(-1); }
          }}
        >
          <span className="tracking-knob-mark" />
        </div>
        <span className="tracking-label">{DECADES[decadeIndex].long}</span>
      </div>

      {/* Decade */}
      <div className="tracking-group">
        <span className="tracking-group-label">YEAR</span>
        <div className="tracking-chips">
          {DECADES.map(d => (
            <button
              key={d.id}
              className={`tracking-chip ${decade === d.id ? 'is-on' : ''}`}
              onClick={() => setDecade(d.id)}
              title={d.long}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rating */}
      <div className="tracking-group">
        <span className="tracking-group-label">RATING</span>
        <div className="tracking-chips">
          {RATINGS.map(r => (
            <button
              key={r.value}
              className={`tracking-chip ${minRating === r.value ? 'is-on' : ''}`}
              onClick={() => setRating(r.value)}
              title={r.value ? `At least ${r.value} out of 10` : 'Any rating'}
            >
              {r.value ? `★${r.label}` : r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search — the only place the catalog search lives, besides the / key */}
      <button
        className={`tracking-search ${searchTerm ? 'is-on' : ''}`}
        onClick={onSearchClick}
        title="Search the catalog (/)"
      >
        <Search size={13} />
        <span className="tracking-search-text">{searchTerm ? `"${searchTerm}"` : 'SEARCH'}</span>
      </button>

      {/* Readout */}
      <div className="tracking-readout">
        <span className="tracking-readout-value">{tapeCount}</span>
        <span className="tracking-readout-unit">TAPES</span>
      </div>

      <button
        className="tracking-reset"
        onClick={() => { onFilterChange?.({ decade: 'all', minRating: 0 }); triggerStatic(); }}
        disabled={isDefault}
      >
        RESET
      </button>
    </div>
  );
}
