const MOVIES_ROOT = process.env.MOVIES_ROOT || 'http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/';
const SERIES_ROOT = process.env.SERIES_ROOT || 'http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/';
const EXTRA_ROOT = process.env.EXTRA_ROOT || 'http://172.16.50.14/DHAKA-FLIX-14/';

const catalogExtra = [
  { name: 'search', isRequired: false },
  { name: 'skip', isRequired: false }
];

const catalogs = [
  { type: 'movie', id: 'dhakaflix_movies_catalog', name: 'DhakaFlix Movies', extra: catalogExtra },
  { type: 'series', id: 'dhakaflix_series_catalog', name: 'DhakaFlix TV Shows', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_animation_movies', name: 'Animation Movies', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_animation_movies_1080p', name: 'Animation Movies (1080p)', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_english_movies_1080p', name: 'English Movies (1080p)', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_hindi_movies', name: 'Hindi Movies', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_imdb_top_250', name: 'IMDb Top-250 Movies', extra: catalogExtra },
  { type: 'series', id: 'dhakaflix_korean_tv_web', name: 'Korean TV & WEB Series', extra: catalogExtra },
  { type: 'movie', id: 'dhakaflix_south_indian_movies', name: 'South Indian Movies', extra: catalogExtra }
];

const categories = {
  dhakaflix_movies_catalog: { type: 'movie', root: MOVIES_ROOT, layout: 'year-or-title' },
  dhakaflix_series_catalog: { type: 'series', root: SERIES_ROOT, layout: 'groups' },
  dhakaflix_animation_movies: { type: 'movie', root: new URL('Animation%20Movies/', EXTRA_ROOT).toString(), layout: 'year-or-title' },
  dhakaflix_animation_movies_1080p: { type: 'movie', root: new URL('Animation%20Movies%20%281080p%29/', EXTRA_ROOT).toString(), layout: 'year-or-title' },
  dhakaflix_english_movies_1080p: { type: 'movie', root: new URL('English%20Movies%20%281080p%29/', EXTRA_ROOT).toString(), layout: 'year-or-title' },
  dhakaflix_hindi_movies: { type: 'movie', root: new URL('Hindi%20Movies/', EXTRA_ROOT).toString(), layout: 'year-or-title' },
  dhakaflix_imdb_top_250: { type: 'movie', root: new URL('IMDb%20Top-250%20Movies/', EXTRA_ROOT).toString(), layout: 'year-or-title' },
  dhakaflix_korean_tv_web: { type: 'series', root: new URL('KOREAN%20TV%20%26%20WEB%20Series/', EXTRA_ROOT).toString(), layout: 'groups' },
  dhakaflix_south_indian_movies: { type: 'movie', root: new URL('SOUTH%20INDIAN%20MOVIES/', EXTRA_ROOT).toString(), layout: 'year-or-title' }
};

module.exports = { catalogs, categories, MOVIES_ROOT, SERIES_ROOT, EXTRA_ROOT };
