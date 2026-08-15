const TMDB_API_KEY = '0c563f1d0a76068d46ee5ff142719949';
const BASE_URL = 'https://api.themoviedb.org/3';

export const GENRES = [
  { id: 28, name: 'ACTION' },
  { id: 27, name: 'HORROR' },
  { id: 878, name: 'SCI-FI' },
  { id: 35, name: 'COMEDY' },
  { id: 18, name: 'DRAMA' },
  { id: 53, name: 'THRILLER' },
  { id: 14, name: 'FANTASY' },
  { id: 80, name: 'CRIME' },
];

export async function fetchMoviesByGenre(genreId, page = 1) {
  const response = await fetch(
    `${BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${genreId}&page=${page}&sort_by=popularity.desc`
  );
  const data = await response.json();
  
  return data.results.map(movie => ({
    id: movie.id,
    title: movie.title,
    poster_path: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
    overview: movie.overview,
    rating: movie.adult ? 'R' : 'PG-13',
    runtime: '120 MIN',
    release_year: movie.release_date ? parseInt(movie.release_date.substring(0, 4)) : null,
    vote_average: movie.vote_average || 0,
  }));
}

export async function fetchAllAisles(shuffle = false) {
  let selectedGenres = GENRES;
  if (shuffle) {
    selectedGenres = [...GENRES].sort(() => Math.random() - 0.5).slice(0, 4);
  } else {
    selectedGenres = GENRES.slice(0, 4);
  }

  const promises = selectedGenres.map(async (genre) => {
    const page = shuffle ? Math.floor(Math.random() * 5) + 1 : 1;
    const [page1, page2] = await Promise.all([
      fetchMoviesByGenre(genre.id, page),
      fetchMoviesByGenre(genre.id, page + 1)
    ]);
    const movies = [...page1, ...page2];
    
    return {
      genre: genre.name,
      movies: movies.slice(0, 40)
    };
  });
  
  return Promise.all(promises);
}

export async function fetchMovieDetails(movieId) {
  const response = await fetch(
    `${BASE_URL}/movie/${movieId}?api_key=${TMDB_API_KEY}&append_to_response=credits,reviews,similar,external_ids`
  );
  const data = await response.json();

  const directorNode = data.credits?.crew?.find(c => c.job === 'Director');
  const director = {
    name: directorNode?.name || 'Unknown',
    image: directorNode?.profile_path ? `https://image.tmdb.org/t/p/w200${directorNode.profile_path}` : null
  };

  const actors = data.credits?.cast?.slice(0, 4).map(c => ({
    name: c.name,
    character: c.character,
    image: c.profile_path ? `https://image.tmdb.org/t/p/w200${c.profile_path}` : null
  })) || [];

  const similar = data.similar?.results?.slice(0, 3).map(m => ({
    id: m.id,
    title: m.title,
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w300${m.poster_path}` : null,
    match: Math.min(99, Math.max(50, Math.round((m.vote_average * 10) + (Math.random() * 15 - 5))))
  })) || [];

  const reviews = data.reviews?.results || [];
  const comment = reviews.length > 0 ? reviews[0].content.substring(0, 150) + '...' : 'Great rental! Two thumbs up from the clerk.';
  
  const year = data.release_date ? data.release_date.split('-')[0] : '199X';

  return {
    ...data,
    director,
    actors,
    similar,
    comment,
    year,
    imdb_id: data.external_ids?.imdb_id,
    imdb_rating: data.vote_average,
    runtime: data.runtime ? `${data.runtime} MIN` : '120 MIN',
    genres: data.genres?.map(g => g.name) || []
  };
}

export async function searchMovieByTitle(title) {
  const response = await fetch(
    `${BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}&page=1`
  );
  const data = await response.json();
  
  if (data.results && data.results.length > 0) {
    const movie = data.results[0];
    return {
      id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
      overview: movie.overview,
      rating: movie.adult ? 'R' : 'PG-13',
      runtime: '120 MIN',
    };
  }
  return null;
}

export async function fetchSimilarMovies(movieId) {
  const response = await fetch(
    `${BASE_URL}/movie/${movieId}/similar?api_key=${TMDB_API_KEY}&page=1`
  );
  const data = await response.json();
  
  if (data.results) {
    return data.results.slice(0, 10).map(movie => ({
      id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
      overview: movie.overview,
      rating: movie.adult ? 'R' : 'PG-13',
      runtime: '90 MIN',
      release_year: movie.release_date ? parseInt(movie.release_date.substring(0, 4)) : null,
      vote_average: movie.vote_average || 0,
    }));
  }
  return [];
}

export async function fetchObscureMovies() {
  const fetchPage = async (page) => {
    const response = await fetch(
      `${BASE_URL}/discover/movie?api_key=${TMDB_API_KEY}&vote_average.gte=8&vote_count.gte=100&primary_release_date.gte=1970-01-01&primary_release_date.lte=1999-12-31&sort_by=vote_average.desc&page=${page}`
    );
    const data = await response.json();
    return data.results || [];
  };

  const [page1, page2] = await Promise.all([fetchPage(1), fetchPage(2)]);
  const allResults = [...page1, ...page2];

  if (allResults.length > 0) {
    return allResults.slice(0, 40).map(movie => ({
      id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
      overview: movie.overview,
      rating: movie.adult ? 'R' : 'PG-13',
      runtime: '90 MIN',
      release_year: movie.release_date ? parseInt(movie.release_date.substring(0, 4)) : null,
      vote_average: movie.vote_average || 0,
    }));
  }
  return [];
}
