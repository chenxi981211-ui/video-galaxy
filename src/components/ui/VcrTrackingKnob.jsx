import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';

const YEAR_VALUES = [
  1970, 1980, 1990, 
  ...Array.from({ length: 26 }, (_, i) => 2000 + i)
];

const MODES = [
  { 
    key: 'year', 
    label: 'YEAR', 
    values: YEAR_VALUES,
    format: (v) => {
      if (v === 1970) return "70s";
      if (v === 1980) return "80s";
      if (v === 1990) return "90s";
      return `${v}+`;
    }
  },
  { 
    key: 'rating', 
    label: 'RATING', 
    min: 0, 
    max: 10, 
    step: 0.5, 
    format: (v) => `${v.toFixed(1)}★` 
  },
];

export default function VcrTrackingKnob({ onFilterChange, onStatic }) {
  const [modeIndex, setModeIndex] = useState(0);
  const mode = MODES[modeIndex];
  
  const [value, setValue] = useState(mode.key === 'year' ? mode.values[0] : mode.min);
  const [isDragging, setIsDragging] = useState(false);
  const [rotation, setRotation] = useState(-135);
  
  const knobRef = useRef(null);
  const lastAngle = useRef(0);
  const staticTimer = useRef(null);

  // Keep value ref to avoid stale closure in listener
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const toggleMode = () => {
    const next = (modeIndex + 1) % MODES.length;
    setModeIndex(next);
    const m = MODES[next];
    const initialValue = m.key === 'year' ? m.values[0] : m.min;
    setValue(initialValue);
    setRotation(-135);
    onFilterChange?.(m.key, initialValue);
  };

  const getAngle = useCallback((clientX, clientY) => {
    if (!knobRef.current) return 0;
    const rect = knobRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  }, []);

  const triggerStatic = useCallback(() => {
    onStatic?.(true);
    clearTimeout(staticTimer.current);
    staticTimer.current = setTimeout(() => onStatic?.(false), 300);
  }, [onStatic]);

  const handlePointerDown = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
    lastAngle.current = getAngle(e.clientX, e.clientY);
    knobRef.current?.setPointerCapture(e.pointerId);
  }, [getAngle]);

  const handlePointerMove = useCallback((e) => {
    if (!isDragging) return;
    
    const angle = getAngle(e.clientX, e.clientY);
    let delta = angle - lastAngle.current;
    
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    
    lastAngle.current = angle;
    
    setRotation(prev => {
      const next = Math.max(-135, Math.min(135, prev + delta));
      const normalized = (next + 135) / 270;
      let newValue;

      if (mode.key === 'year') {
        const index = Math.round(normalized * (mode.values.length - 1));
        newValue = mode.values[index];
      } else {
        const range = mode.max - mode.min;
        const stepped = Math.round((normalized * range) / mode.step) * mode.step;
        newValue = Math.max(mode.min, Math.min(mode.max, mode.min + stepped));
      }

      if (newValue !== valueRef.current) {
        setValue(newValue);
        onFilterChange?.(mode.key, newValue);
        triggerStatic();
      }

      return next;
    });
  }, [isDragging, getAngle, mode, onFilterChange, triggerStatic]);

  const handlePointerUp = useCallback((e) => {
    setIsDragging(false);
    knobRef.current?.releasePointerCapture(e.pointerId);
  }, []);

  useEffect(() => {
    return () => clearTimeout(staticTimer.current);
  }, []);

  const ticks = useMemo(() => {
    const arr = [];
    const count = mode.key === 'year' ? 12 : 10;
    for (let i = 0; i <= count; i++) {
      const angle = -135 + (i / count) * 270;
      arr.push({ angle, isMajor: i % 2 === 0 });
    }
    return arr;
  }, [mode.key]);

  const fillPercent = ((rotation + 135) / 270) * 100;

  return (
    <div className="vcr-knob-container select-none">
      <button onClick={toggleMode} className="vcr-mode-button">
        {mode.label}
      </button>

      <div className="vcr-knob-body">
        <div className="vcr-tick-ring">
          {ticks.map((tick, i) => (
            <div
              key={i}
              className={`vcr-tick ${tick.isMajor ? 'vcr-tick-major' : ''}`}
              style={{ transform: `rotate(${tick.angle}deg)` }}
            />
          ))}
        </div>

        <svg className="vcr-arc-indicator" viewBox="0 0 100 100">
          <circle
            cx="50" cy="50" r="42"
            fill="none"
            stroke="rgba(0, 255, 255, 0.1)"
            strokeWidth="3"
            strokeDasharray={`${0.75 * Math.PI * 84} ${0.25 * Math.PI * 84}`}
            strokeDashoffset={0.75 * Math.PI * 84 * 0.375}
            transform="rotate(135, 50, 50)"
          />
          <circle
            cx="50" cy="50" r="42"
            fill="none"
            stroke="#00ffff"
            strokeWidth="3"
            strokeDasharray={`${(fillPercent / 100) * 0.75 * Math.PI * 84} ${Math.PI * 84}`}
            strokeDashoffset={0.75 * Math.PI * 84 * 0.375}
            transform="rotate(135, 50, 50)"
            style={{ filter: 'drop-shadow(0 0 4px rgba(0, 255, 255, 0.6))' }}
          />
        </svg>

        <div
          ref={knobRef}
          className={`vcr-knob ${isDragging ? 'vcr-knob-active' : ''}`}
          style={{ transform: `rotate(${rotation}deg)` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          style={{ cursor: 'grab', transform: `rotate(${rotation}deg)` }}
        >
          <div className="vcr-knob-grip">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="vcr-grip-ridge" style={{ transform: `rotate(${i * 45}deg)` }} />
            ))}
          </div>
          <div className="vcr-knob-indicator" />
        </div>
      </div>

      <div className="vcr-value-display">
        <span className="vcr-value-text">{mode.format(value)}</span>
      </div>

      <div className="vcr-range-labels">
        <span>{mode.key === 'year' ? '70s' : '0'}</span>
        <span>{mode.key === 'year' ? '2025' : '10'}</span>
      </div>

      <div className="vcr-tracking-label">▲ TRACKING ▼</div>
    </div>
  );
}
