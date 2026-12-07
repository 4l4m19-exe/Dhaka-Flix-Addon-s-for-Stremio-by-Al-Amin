const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDirectory, titleFromFolder, yearFromName, parseEpisode, stableId, decodeStableId, episodeId, decodeEpisodeId } = require('../src/directory');

test('parses relative directory and video links', () => {
  const html = '<a href="../">Parent Directory</a><a href="2024/">(2024)</a><a href="movie.mkv">movie.mkv</a><a href="poster.jpg">poster.jpg</a>';
  const rows = parseDirectory(html, 'http://172.16.50.7/movies/');
  assert.equal(rows.length, 3);
  assert.equal(rows[0].isDirectory, true);
  assert.equal(rows[1].isVideo, true);
  assert.equal(rows[2].isImage, true);
});

test('normalizes title and year', () => {
  assert.equal(titleFromFolder('A Game in the Woods (2024) 720p'), 'A Game in the Woods (2024)');
  assert.equal(yearFromName('A Movie (2024) 1080p'), 2024);
  assert.equal(yearFromName('1923 (TV Series 2022–2025) 1080p'), 2022);
});

test('recognizes common episode numbering', () => {
  assert.deepEqual(parseEpisode('Show.S01E04.1080p.mkv'), { season: 1, episode: 4 });
  assert.deepEqual(parseEpisode('Show.2x07.mkv'), { season: 2, episode: 7 });
});

test('round-trips internal IDs', () => {
  const url = 'http://172.16.50.7/path/movie.mkv';
  assert.deepEqual(decodeStableId(stableId('movie', url)), { type: 'movie', url });
  assert.equal(decodeEpisodeId(episodeId(url)), url);
});


test('ignores external links in source directory listings', () => {
  const html = '<a href="/DHAKA-FLIX-7/English%20Movies/2024/">2024</a><a href="https://www.google.com/chrome">Google Chrome</a><a href="https://larsjung.de/h5ai/">powered by SamOnline</a>';
  const rows = parseDirectory(html, 'http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, '2024');
});

test('ignores same-directory query sort links', () => {
  const html = '<a href="?C=N;O=D">Name</a><a href="2024/">2024</a>';
  const rows = parseDirectory(html, 'http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, '2024');
});
