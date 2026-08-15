import fetch from 'node-fetch';
async function test() {
  const TMDB_API_KEY = '0c563f1d0a76068d46ee5ff142719949';
  const url = 'https://api.themoviedb.org/3/discover/movie?api_key=' + TMDB_API_KEY + '&vote_average.gte=4&vote_average.lte=6&vote_count.gte=10&vote_count.lte=100&primary_release_date.gte=1970-01-01&primary_release_date.lte=1999-12-31&sort_by=popularity.asc&page=1';
  const res = await fetch(url);
  const data = await res.json();
  console.log(data.results.map(m => m.title).slice(0, 10));
}
test();
