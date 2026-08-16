/**
 * Supplied by the environment, never committed: `.env` locally, a repository secret in
 * CI. Note this is still a browser-side app, so whatever key builds the site is readable
 * in the shipped bundle — that's inherent to calling TMDB without a backend.
 */
const TMDB_API_KEY = import.meta.env.VITE_TMDB_API_KEY;
export const hasTmdbKey = !!TMDB_API_KEY;

const BASE_URL = 'https://api.themoviedb.org/3';
const IMG = (size, path) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

export const GENRES = [
  { id: 28, name: 'ACTION' },
  { id: 27, name: 'HORROR' },
  { id: 878, name: 'SCI-FI' },
  { id: 35, name: 'COMEDY' },
  { id: 18, name: 'DRAMA' },
  { id: 53, name: 'THRILLER' },
  { id: 14, name: 'FANTASY' },
  { id: 80, name: 'CRIME' },
  { id: 12, name: 'ADVENTURE' },
  { id: 16, name: 'ANIMATION' },
  { id: 10749, name: 'ROMANCE' },
  { id: 9648, name: 'MYSTERY' },
  { id: 37, name: 'WESTERN' },
  { id: 10752, name: 'WAR' },
  { id: 10751, name: 'FAMILY' },
  { id: 36, name: 'HISTORY' },
];

// The eight aisles the store actually stocks (the rest are reachable via the clerk / search).
export const AISLE_GENRES = GENRES.slice(0, 8);

export const GENRE_BY_ID = Object.fromEntries(GENRES.map(g => [g.id, g.name]));
export const GENRE_BY_NAME = Object.fromEntries(GENRES.map(g => [g.name, g.id]));

// Decades the tracking knob can dial in. `start`/`end` are inclusive years.
export const DECADES = [
  { id: 'all', label: 'ALL', long: 'ALL YEARS', start: null, end: null },
  { id: '1970s', label: "70s", long: '1970 - 1979', start: 1970, end: 1979 },
  { id: '1980s', label: "80s", long: '1980 - 1989', start: 1980, end: 1989 },
  { id: '1990s', label: "90s", long: '1990 - 1999', start: 1990, end: 1999 },
  { id: '2000s', label: "00s", long: '2000 - 2009', start: 2000, end: 2009 },
  { id: '2010s', label: "10s", long: '2010 - 2019', start: 2010, end: 2019 },
  { id: '2020s', label: "20s", long: '2020 - TODAY', start: 2020, end: 2029 },
];

export const getDecade = (id) => DECADES.find(d => d.id === id) || DECADES[0];

/** Cheap, deterministic-looking MPAA badge — TMDB's real certifications need another request. */
function ratingFor(movie) {
  const ids = movie.genre_ids || [];
  if (movie.adult) return 'NC-17';
  if (ids.includes(27) || ids.includes(80) || ids.includes(53)) return 'R';
  if (ids.includes(16) || ids.includes(10751)) return 'PG';
  return 'PG-13';
}

function mapMovie(movie) {
  return {
    id: movie.id,
    title: movie.title,
    poster_path: IMG('w500', movie.poster_path),
    backdrop_path: IMG('w780', movie.backdrop_path),
    overview: movie.overview,
    rating: ratingFor(movie),
    runtime: '120 MIN',
    release_year: movie.release_date ? parseInt(movie.release_date.substring(0, 4)) : null,
    vote_average: movie.vote_average || 0,
    vote_count: movie.vote_count || 0,
    popularity: movie.popularity || 0,
    genre_ids: movie.genre_ids || [],
    genre_names: (movie.genre_ids || []).map(id => GENRE_BY_ID[id]).filter(Boolean),
  };
}

async function tmdb(path, params = {}) {
  if (!TMDB_API_KEY) {
    // Clearer than a wall of 401s for anyone who just cloned the repo.
    throw new Error('MISSING_TMDB_KEY');
  }
  const query = new URLSearchParams({ api_key: TMDB_API_KEY, ...params });
  const response = await fetch(`${BASE_URL}${path}?${query}`);
  if (!response.ok) throw new Error(`TMDB ${path} failed: ${response.status}`);
  return response.json();
}

/**
 * Server-side filtering. The knob used to only dim tapes that didn't match, which left
 * shelves looking empty — now the filter is pushed into the TMDB query so a shelf under
 * "70s" is genuinely stocked with 70s tapes.
 */
function discoverParams({ decade = 'all', minRating = 0, page = 1, sortBy = 'popularity.desc' } = {}) {
  const params = { page: String(page), sort_by: sortBy, include_adult: 'false' };
  const { start, end } = getDecade(decade);
  if (start) {
    params['primary_release_date.gte'] = `${start}-01-01`;
    params['primary_release_date.lte'] = `${end}-12-31`;
  }
  if (minRating > 0) {
    params['vote_average.gte'] = String(minRating);
    // Without a vote floor, "8+" fills up with obscure titles that three people rated.
    params['vote_count.gte'] = '150';
  } else {
    params['vote_count.gte'] = '40';
  }
  return params;
}

export async function fetchMoviesByGenre(genreId, options = {}) {
  const data = await tmdb('/discover/movie', {
    ...discoverParams(options),
    with_genres: String(genreId),
  });
  return (data.results || []).map(mapMovie);
}

/**
 * Generic catalog browse — also the clerk's main tool for grounded recommendations.
 * `genres` accepts names ('HORROR') or TMDB ids.
 */
export async function discoverMovies({ genres = [], decade = 'all', minRating = 0, sortBy = 'popularity.desc', page = 1, limit = 20 } = {}) {
  const ids = genres
    .map(g => (typeof g === 'number' ? g : GENRE_BY_NAME[String(g).toUpperCase().replace('SCIENCE FICTION', 'SCI-FI')]))
    .filter(Boolean);
  const params = discoverParams({ decade, minRating, page, sortBy });
  if (ids.length) params.with_genres = ids.join(',');
  const data = await tmdb('/discover/movie', params);
  return (data.results || []).map(mapMovie).slice(0, limit);
}

const AISLE_PAGES = 5; // ~100 tapes per aisle, enough to fill several shelves deep

/**
 * The cult aisle. TMDB has no "cult" genre, so it's defined the way a video store would:
 * well-reviewed films that comparatively few people have rated — the stuff a clerk
 * evangelises about. The vote-count ceiling is what keeps blockbusters out.
 */
export async function fetchCultMovies({ decade = 'all', minRating = 0, page = 1 } = {}) {
  const { start, end } = getDecade(decade);
  const params = {
    page: String(page),
    sort_by: 'vote_average.desc',
    include_adult: 'false',
    'vote_average.gte': String(Math.max(minRating, 7)),
    // Enough of an audience to be real, few enough to be a deep cut. Above ~4000 votes
    // you're back in blockbuster territory, below ~300 it's noise with an inflated average.
    'vote_count.gte': '300',
    'vote_count.lte': '4000',
  };

  if (start) {
    params['primary_release_date.gte'] = `${start}-01-01`;
    params['primary_release_date.lte'] = `${end}-12-31`;
  } else {
    // Cult status takes a decade to settle; last year's releases haven't earned it.
    params['primary_release_date.lte'] = `${new Date().getFullYear() - 10}-12-31`;
  }

  const data = await tmdb('/discover/movie', params);
  return (data.results || []).map(mapMovie).filter(m => m.poster_path);
}

export async function fetchAllAisles({ shuffle = false, decade = 'all', minRating = 0 } = {}) {
  const selectedGenres = shuffle
    ? [...AISLE_GENRES].sort(() => Math.random() - 0.5)
    : AISLE_GENRES;

  const dedupe = (movies) => {
    // TMDB pages can repeat a title across requests; a shelf with two of the same tape looks broken.
    const seen = new Set();
    return movies.filter(m => (seen.has(m.id) ? false : seen.add(m.id)));
  };

  const genreAisles = await Promise.all(
    selectedGenres.map(async (genre) => {
      const firstPage = shuffle ? Math.floor(Math.random() * 3) + 1 : 1;
      const pages = await Promise.all(
        Array.from({ length: AISLE_PAGES }, (_, i) =>
          fetchMoviesByGenre(genre.id, { decade, minRating, page: firstPage + i }).catch(() => [])
        )
      );
      return { genre: genre.name, genreId: genre.id, movies: dedupe(pages.flat()) };
    })
  );

  const cultPages = await Promise.all(
    Array.from({ length: AISLE_PAGES }, (_, i) =>
      fetchCultMovies({ decade, minRating, page: i + 1 }).catch(() => [])
    )
  );

  return [...genreAisles, { genre: 'CULT & INDIE', genreId: 'cult', movies: dedupe(cultPages.flat()) }];
}

export async function fetchMovieDetails(movieId) {
  const data = await tmdb(`/movie/${movieId}`, { append_to_response: 'credits,reviews,similar,external_ids,release_dates' });

  const directorNode = data.credits?.crew?.find(c => c.job === 'Director');
  const director = {
    name: directorNode?.name || 'Unknown',
    image: IMG('w200', directorNode?.profile_path),
  };

  const actors = data.credits?.cast?.slice(0, 4).map(c => ({
    name: c.name,
    character: c.character,
    image: IMG('w200', c.profile_path),
  })) || [];

  const similar = data.similar?.results?.slice(0, 6).map(m => ({
    id: m.id,
    title: m.title,
    poster: IMG('w300', m.poster_path),
    year: m.release_date ? m.release_date.split('-')[0] : '',
    match: Math.min(99, Math.max(50, Math.round(m.vote_average * 10))),
  })) || [];

  const reviews = data.reviews?.results || [];
  const comment = reviews.length > 0
    ? reviews[0].content.substring(0, 150) + '...'
    : 'Great rental! Two thumbs up from the clerk.';

  const usRelease = data.release_dates?.results?.find(r => r.iso_3166_1 === 'US');
  const certification = usRelease?.release_dates?.find(r => r.certification)?.certification;

  return {
    ...data,
    director,
    actors,
    similar,
    comment,
    year: data.release_date ? data.release_date.split('-')[0] : '199X',
    imdb_id: data.external_ids?.imdb_id,
    imdb_rating: data.vote_average,
    certification,
    runtime: data.runtime ? `${data.runtime} MIN` : '120 MIN',
    genres: data.genres?.map(g => g.name) || [],
  };
}

/** Full search — used by the store's search box and by the clerk. */
export async function searchMovies(query, { decade = 'all', minRating = 0, limit = 40 } = {}) {
  if (!query || !query.trim()) return [];
  const pages = await Promise.all([1, 2].map(page =>
    tmdb('/search/movie', { query: query.trim(), page: String(page), include_adult: 'false' })
      .then(d => d.results || [])
      .catch(() => [])
  ));

  const { start, end } = getDecade(decade);
  return pages
    .flat()
    .map(mapMovie)
    .filter(m => m.poster_path)
    .filter(m => (start ? m.release_year >= start && m.release_year <= end : true))
    .filter(m => (minRating > 0 ? m.vote_average >= minRating : true))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit);
}

export async function searchMovieByTitle(title) {
  const data = await tmdb('/search/movie', { query: title, page: '1', include_adult: 'false' });
  const movie = data.results?.[0];
  return movie ? mapMovie(movie) : null;
}

export async function fetchSimilarMovies(movieId) {
  const [similar, recommended] = await Promise.all([
    tmdb(`/movie/${movieId}/similar`, { page: '1' }).then(d => d.results || []).catch(() => []),
    tmdb(`/movie/${movieId}/recommendations`, { page: '1' }).then(d => d.results || []).catch(() => []),
  ]);
  // Recommendations are usually the better list; similar fills in the gaps.
  const seen = new Set();
  return [...recommended, ...similar]
    .filter(m => (seen.has(m.id) ? false : seen.add(m.id)))
    .map(mapMovie)
    .slice(0, 15);
}

export async function fetchObscureMovies({ decade = 'all' } = {}) {
  const { start, end } = getDecade(decade);
  const params = {
    'vote_average.gte': '6.5',
    'vote_count.gte': '30',
    'vote_count.lte': '400',
    sort_by: 'vote_average.desc',
    include_adult: 'false',
    'primary_release_date.gte': `${start || 1970}-01-01`,
    'primary_release_date.lte': `${end || 1999}-12-31`,
  };

  const pages = await Promise.all([1, 2].map(page =>
    tmdb('/discover/movie', { ...params, page: String(page) })
      .then(d => d.results || [])
      .catch(() => [])
  ));

  return pages.flat().map(mapMovie).filter(m => m.poster_path).slice(0, 40);
}
