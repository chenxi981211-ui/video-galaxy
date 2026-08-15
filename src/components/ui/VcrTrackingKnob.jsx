import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { DECADES } from '../../lib/tmdb';

const RATINGS = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

const MODES = [
  {
    key: 'decade',
    label: 'YEAR',
    values: DECADES.map(d => d.id),
    format: (id) => DECADES.find(d => d.id === id)?.label || 'ALL',
    ends: ['ALL', "20s"],
  },
  {
    key: 'rating',
    label: 'RATING',
    values: RATINGS,
    format: (v) => (v === 0 ? 'ANY' : `${v.toFixed(1)}★`),
    ends: ['ANY', '9.0'],
  },
];

const SWEEP = 270; // degrees of travel, -135 .. +135

/**
 * The store's filter. Point the knob where you want it — the value it lands on is
 * pushed straight into the TMDB query, so the shelves restock to match.
 */
export default function VcrTrackingKnob({ decade = 'all', minRating = 0, onFilterChange, onStatic }) {
  const [modeIndex, setModeIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const knobRef = useRef(null);
  const staticTimer = useRef(null);

  const mode = MODES[modeIndex];
  const currentValue = mode.key === 'decade' ? decade : minRating;
  const valueIndex = Math.max(0, mode.values.indexOf(currentValue));
  const rotation = -135 + (valueIndex / (mode.values.length - 1)) * SWEEP;

  const triggerStatic = useCallback(() => {
    onStatic?.(true);
    clearTimeout(staticTimer.current);
    staticTimer.current = setTimeout(() => onStatic?.(false), 260);
  }, [onStatic]);

  /**
   * Resolves the next index from the *latest* filter state, not from props — otherwise two
   * quick clicks in the same tick both read the same stale value and one of them is lost.
   */
  const commit = useCallback((resolveIndex) => {
    const field = mode.key === 'decade' ? 'decade' : 'minRating';
    let changed = false;

    onFilterChange?.(prev => {
      const fromIndex = Math.max(0, mode.values.indexOf(prev[field]));
      const nextIndex = Math.max(0, Math.min(mode.values.length - 1, resolveIndex(fromIndex)));
      const value = mode.values[nextIndex];
      if (value === prev[field]) return prev;
      changed = true;
      return { ...prev, [field]: value };
    });

    if (changed) triggerStatic();
  }, [mode, onFilterChange, triggerStatic]);

  /** Absolute pointing: wherever you aim the knob is the value you get. */
  const valueFromPointer = useCallback((clientX, clientY) => {
    const rect = knobRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let angle = Math.atan2(dx, -dy) * (180 / Math.PI); // 0 = straight up
    angle = Math.max(-135, Math.min(135, angle));
    return Math.round(((angle + 135) / SWEEP) * (mode.values.length - 1));
  }, [mode.values.length]);

  const handlePointerDown = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
    knobRef.current?.setPointerCapture(e.pointerId);
    const next = valueFromPointer(e.clientX, e.clientY);
    if (next !== null) commit(() => next);
  }, [commit, valueFromPointer]);

  const handlePointerMove = useCallback((e) => {
    if (!isDragging) return;
    const next = valueFromPointer(e.clientX, e.clientY);
    if (next !== null) commit(() => next);
  }, [isDragging, commit, valueFromPointer]);

  const handlePointerUp = useCallback((e) => {
    setIsDragging(false);
    knobRef.current?.releasePointerCapture?.(e.pointerId);
  }, []);

  const step = useCallback((direction) => commit(index => index + direction), [commit]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(1); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(-1); }
  }, [step]);

  useEffect(() => () => clearTimeout(staticTimer.current), []);

  const ticks = useMemo(
    () => mode.values.map((_, i) => ({
      angle: -135 + (i / (mode.values.length - 1)) * SWEEP,
      active: i <= valueIndex,
    })),
    [mode.values, valueIndex]
  );

  const fillPercent = ((rotation + 135) / SWEEP) * 100;
  const isDefault = decade === 'all' && minRating === 0;

  return (
    <div className="vcr-knob-container select-none">
      <div className="flex items-center gap-1 w-full">
        {MODES.map((m, i) => (
          <button
            key={m.key}
            onClick={() => setModeIndex(i)}
            className="vcr-mode-button flex-1"
            style={i === modeIndex ? { background: 'rgba(0,255,255,0.18)', borderColor: 'rgba(0,255,255,0.6)', color: '#aefcff' } : { opacity: 0.55 }}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="vcr-knob-body">
        <div className="vcr-tick-ring">
          {ticks.map((tick, i) => (
            <div
              key={i}
              className={`vcr-tick ${tick.active ? 'vcr-tick-major' : ''}`}
              style={{ transform: `rotate(${tick.angle}deg)`, background: tick.active ? '#00ffff' : '#444' }}
            />
          ))}
        </div>

        <svg className="vcr-arc-indicator" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(0,255,255,0.1)" strokeWidth="3"
            strokeDasharray={`${0.75 * Math.PI * 84} ${0.25 * Math.PI * 84}`}
            strokeDashoffset={0.75 * Math.PI * 84 * 0.375} transform="rotate(135, 50, 50)" />
          <circle cx="50" cy="50" r="42" fill="none" stroke="#00ffff" strokeWidth="3"
            strokeDasharray={`${(fillPercent / 100) * 0.75 * Math.PI * 84} ${Math.PI * 84}`}
            strokeDashoffset={0.75 * Math.PI * 84 * 0.375} transform="rotate(135, 50, 50)"
            style={{ filter: 'drop-shadow(0 0 4px rgba(0,255,255,0.6))', transition: 'stroke-dasharray 0.18s ease-out' }} />
        </svg>

        <div
          ref={knobRef}
          role="slider"
          tabIndex={0}
          aria-label={`${mode.label} filter`}
          aria-valuetext={mode.format(currentValue)}
          aria-valuemin={0}
          aria-valuemax={mode.values.length - 1}
          aria-valuenow={valueIndex}
          className={`vcr-knob ${isDragging ? 'vcr-knob-active' : ''}`}
          style={{ cursor: isDragging ? 'grabbing' : 'grab', transform: `rotate(${rotation}deg)`, transition: isDragging ? 'none' : 'transform 0.18s ease-out' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={handleKeyDown}
        >
          <div className="vcr-knob-grip">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="vcr-grip-ridge" style={{ transform: `rotate(${i * 45}deg)` }} />
            ))}
          </div>
          <div className="vcr-knob-indicator" />
        </div>
      </div>

      <div className="flex items-center gap-1 w-full">
        <button className="vcr-step" onClick={() => step(-1)} aria-label="Previous value">◀</button>
        <div className="vcr-value-display flex-1">
          <span className="vcr-value-text">{mode.format(currentValue)}</span>
        </div>
        <button className="vcr-step" onClick={() => step(1)} aria-label="Next value">▶</button>
      </div>

      <div className="vcr-range-labels">
        <span>{mode.ends[0]}</span>
        <span>{mode.ends[1]}</span>
      </div>

      <button
        className="vcr-reset"
        onClick={() => onFilterChange?.({ decade: 'all', minRating: 0 })}
        disabled={isDefault}
      >
        {isDefault ? '▲ TRACKING ▼' : 'RESET TRACKING'}
      </button>
    </div>
  );
}
