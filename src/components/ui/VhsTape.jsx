import React, { useMemo } from 'react';
import { Heart } from 'lucide-react';

/**
 * Genre-coded label stock. Real rental stores colour-coded spines so a clerk could
 * spot a misfiled tape from across the room — same idea here.
 */
const GENRE_COLORS = {
  ACTION: { ink: '#ff6a00', label: '#f4ead6' },
  HORROR: { ink: '#c1121f', label: '#e8e0d4' },
  'SCI-FI': { ink: '#00a6ed', label: '#e4ecf2' },
  COMEDY: { ink: '#ffb703', label: '#f6f0dc' },
  DRAMA: { ink: '#8f5cf0', label: '#ece6f4' },
  THRILLER: { ink: '#00b894', label: '#e2efea' },
  FANTASY: { ink: '#e84f9c', label: '#f4e6ee' },
  CRIME: { ink: '#8d99ae', label: '#e6e8ec' },
  ADVENTURE: { ink: '#f0803c', label: '#f4ebe0' },
  ANIMATION: { ink: '#4cc9f0', label: '#e6f1f6' },
  ROMANCE: { ink: '#ff5d8f', label: '#f6e8ec' },
  MYSTERY: { ink: '#6c757d', label: '#e8e8ea' },
  WESTERN: { ink: '#bc6c25', label: '#f0e6d6' },
  WAR: { ink: '#606c38', label: '#e8ead9' },
  FAMILY: { ink: '#52b788', label: '#e6f0e9' },
  HISTORY: { ink: '#a68a64', label: '#f0e9dc' },
  DEFAULT: { ink: '#9aa0a6', label: '#eceae4' },
};

const styleFor = (movie) => {
  const genre = movie.genre_names?.find(name => GENRE_COLORS[name]);
  return GENRE_COLORS[genre] || GENRE_COLORS.DEFAULT;
};

const THIS_YEAR = new Date().getFullYear();

/**
 * The little shop stickers a clerk slaps on a box. Derived from the TMDB numbers, most
 * specific claim first — a tape only ever gets one, otherwise the shelf turns into noise.
 */
function badgeFor(movie) {
  const score = movie.vote_average || 0;
  const votes = movie.vote_count || 0;
  const year = movie.release_year || 0;

  if (year >= THIS_YEAR - 1) return { key: 'new', short: 'NEW', long: 'NEW RELEASE' };
  if (votes >= 15000) return { key: 'fan', short: 'FAN FAV', long: 'FAN FAVOURITE' };
  if (score >= 8.2 && votes >= 4000) return { key: 'award', short: 'AWARD', long: 'AWARD WINNER' };
  if (score >= 7.4 && votes >= 120 && votes < 900) return { key: 'cult', short: 'CULT', long: 'CULT CLASSIC' };
  if ((movie.popularity || 0) >= 150 && votes >= 400) return { key: 'hot', short: 'HOT', long: 'MOST RENTED' };
  if (score >= 7.6 && votes >= 1500) return { key: 'staff', short: 'PICK', long: 'STAFF PICK' };
  return null;
}

/** Stable per-tape wear so a tape doesn't jitter on every re-render. */
function useWear(id) {
  return useMemo(() => {
    const seed = (id || 0) % 100;
    return {
      tilt: ((seed % 7) - 3) * 0.4,          // degrees of lean on the shelf
      scuff: 0.05 + (seed % 5) * 0.03,        // how beaten-up the case looks
      catalog: 10000 + ((id * 37) % 89999),
      sticker: seed % 5 === 0,                // one in five has a REWIND sticker
    };
  }, [id]);
}

/**
 * The spine — what you actually see on a shelf. Previously this was the front cover
 * rotated 85° in 3D, which just read as a squashed poster; now it's a printed spine
 * label: studio band, vertical title, catalogue number and barcode.
 */
export default function VhsTape({ movie, onSelect, onHover, onHoverEnd }) {
  const colors = styleFor(movie);
  const wear = useWear(movie.id);
  const year = movie.release_year || '19XX';
  const badge = badgeFor(movie);

  // The pulled-out preview is rendered once, in a fixed layer above the store, so it
  // never gets clipped by the shelf's horizontal scroll.
  const handleEnter = (e) => onHover?.(movie, e.currentTarget.getBoundingClientRect());

  return (
    <div className="tape-slot" style={{ '--tape-tilt': `${wear.tilt}deg` }}>
      <button
        type="button"
        className="tape-spine"
        style={{ '--tape-ink': colors.ink, '--tape-label': colors.label, '--tape-scuff': wear.scuff }}
        onClick={() => onSelect?.(movie)}
        onMouseEnter={handleEnter}
        onFocus={handleEnter}
        onMouseLeave={() => onHoverEnd?.(movie)}
        onBlur={() => onHoverEnd?.(movie)}
        aria-label={`${movie.title} (${year}) — open details`}
      >
        {/* Black plastic case with its moulded sheen */}
        <span className="tape-shell" aria-hidden="true" />
        <span className="tape-sheen" aria-hidden="true" />

        {/* Printed paper label */}
        <span className="tape-label">
          <span className="tape-studio">C.V.H.V</span>

          <span className="tape-title-well">
            <span className="tape-title">{movie.title}</span>
          </span>

          <span className="tape-meta">
            <span className="tape-year">{year}</span>
            <span className="tape-rating">{movie.rating}</span>
          </span>

          <span className="tape-barcode" aria-hidden="true">
            {Array.from({ length: 9 }).map((_, i) => (
              <i key={i} style={{ width: `${((movie.id + i * 7) % 3) + 1}px` }} />
            ))}
          </span>
          <span className="tape-catalog">{wear.catalog}</span>
        </span>

        {badge ? (
          <span className={`tape-badge tape-badge-${badge.key}`}>{badge.short}</span>
        ) : (
          wear.sticker && <span className="tape-rewind-sticker" aria-hidden="true">BE KIND<br />REWIND</span>
        )}
        <span className="tape-edge-wear" aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * Endcap display copy: the box facing out, the way a store fronts its staff picks.
 * Same hover/click behaviour as a spine so both shelf styles feel identical to use.
 */
export function VhsFace({ movie, onSelect, onHover, onHoverEnd }) {
  const colors = styleFor(movie);
  const wear = useWear(movie.id);
  const badge = badgeFor(movie);
  const year = movie.release_year || '19XX';

  const handleEnter = (e) => onHover?.(movie, e.currentTarget.getBoundingClientRect());

  return (
    <div className="face-slot" style={{ '--tape-tilt': `${wear.tilt * 0.5}deg`, '--tape-ink': colors.ink }}>
      <button
        type="button"
        className="face-tape"
        onClick={() => onSelect?.(movie)}
        onMouseEnter={handleEnter}
        onFocus={handleEnter}
        onMouseLeave={() => onHoverEnd?.(movie)}
        onBlur={() => onHoverEnd?.(movie)}
        aria-label={`${movie.title} (${year}) — open details`}
      >
        {/* Cardboard slipcase — top and bottom flaps, glued spine down the right side */}
        <span className="face-flap face-flap-top" aria-hidden="true" />
        <span className="face-flap face-flap-bottom" aria-hidden="true" />
        <span className="face-spine-strip" aria-hidden="true">
          <i>{movie.title}</i>
        </span>

        {/* Cover art window — the printed poster the box is wrapped in */}
        <span className="face-art">
          {movie.poster_path ? (
            <img src={movie.poster_path} alt="" loading="lazy" />
          ) : (
            <span className="face-noart">{movie.title}</span>
          )}
          <span className="face-grain" aria-hidden="true" />
          <span className="face-satin" aria-hidden="true" />
        </span>

        {/* Printed title band across the bottom of the box */}
        <span className="face-band">
          <span className="face-band-title">{movie.title}</span>
          <span className="face-band-meta">
            <span>{year}</span>
            <span className="face-band-cert">{movie.rating}</span>
            <span className="face-band-cvhv">C.V.H.V</span>
          </span>
        </span>

        <span className="face-price" aria-hidden="true">$1.99<br /><i>2-DAY</i></span>
        {badge && <span className={`face-badge tape-badge-${badge.key}`}>{badge.long}</span>}
      </button>
      <span className="face-stand" aria-hidden="true" />
    </div>
  );
}

/**
 * The front of the cardboard slipcase. `variant="row"` is the compact landscape version
 * used for the hover preview, so it always fits on screen next to the shelf.
 */
export function VhsCase({ movie, onSelect, onToggleWishlist, isSaved = false, variant = 'cover' }) {
  const colors = styleFor(movie);
  const year = movie.release_year || '19XX';
  const badge = badgeFor(movie);

  return (
    <div className={`tape-case tape-case-${variant}`} style={{ '--tape-ink': colors.ink }}>
      <div className="tape-case-art" onClick={() => onSelect?.(movie)} role="button" tabIndex={-1}>
        {movie.poster_path ? (
          <img src={movie.poster_path} alt={movie.title} loading="lazy" />
        ) : (
          <div className="tape-case-noart">{movie.title}</div>
        )}
        <div className="tape-case-grain" />
        <div className="tape-case-satin" />
        <div className="tape-case-price">$1.99<br /><span>2-DAY</span></div>
        {badge && <div className={`face-badge tape-badge-${badge.key}`}>{badge.long}</div>}
      </div>

      <div className="tape-case-info">
        <div className="tape-case-title" title={movie.title}>{movie.title}</div>
        <div className="tape-case-line">
          <span>{year}</span>
          <span className="tape-case-star">★ {movie.vote_average?.toFixed(1) || '—'}</span>
          <span className="tape-case-cert">{movie.rating}</span>
        </div>
        <div className="tape-case-genres">{movie.genre_names?.slice(0, 2).join(' · ') || 'UNFILED'}</div>

        {variant === 'row' && movie.overview && (
          <p className="tape-case-blurb">{movie.overview}</p>
        )}

        <div className="tape-case-actions">
          <button type="button" className="tape-case-btn" onClick={() => onSelect?.(movie)}>
            DETAILS
          </button>
          {onToggleWishlist && (
            <button
              type="button"
              className={`tape-case-heart ${isSaved ? 'is-saved' : ''}`}
              onClick={(e) => { e.stopPropagation(); onToggleWishlist(movie); }}
              aria-label={isSaved ? `Remove ${movie.title} from wishlist` : `Save ${movie.title} to wishlist`}
              title={isSaved ? 'On your wishlist' : 'Save to wishlist'}
            >
              <Heart size={16} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
