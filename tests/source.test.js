const test = require('node:test');
const assert = require('node:assert/strict');
const { listMovies, listSeries, collectEpisodes } = require('../src/source');

const url = (path) => `http://source.test/${path}`;
const folder = (path, label) => ({ url: url(path), label, isDirectory: true, isVideo: false, isImage: false });
const video = (path, label) => ({ url: url(path), label, isDirectory: false, isVideo: true, isImage: false });
const image = (path, label) => ({ url: url(path), label, isDirectory: false, isVideo: false, isImage: true });

function listingMap(entries) {
  return async (requestedUrl) => {
    if (!(requestedUrl in entries)) throw new Error(`Unexpected test URL ${requestedUrl}`);
    return entries[requestedUrl];
  };
}

test('movie crawler finds all titles through year/category and quality subfolders', async () => {
  const root = url('English Movies/');
  const entries = {
    [root]: [folder('English Movies/2024/', '2024'), folder('English Movies/Collections/', 'Collections')],
    [url('English Movies/2024/')]: [folder('English Movies/2024/Alpha Movie (2024) 1080p/', 'Alpha Movie (2024) 1080p'), folder('English Movies/2024/Beta Movie (2024)/', 'Beta Movie (2024)')],
    [url('English Movies/2024/Alpha Movie (2024) 1080p/')]: [video('English Movies/2024/Alpha Movie (2024) 1080p/Alpha.mkv', 'Alpha.mkv'), image('English Movies/2024/Alpha Movie (2024) 1080p/poster.jpg', 'poster.jpg')],
    [url('English Movies/2024/Beta Movie (2024)/')]: [folder('English Movies/2024/Beta Movie (2024)/720p/', '720p')],
    [url('English Movies/2024/Beta Movie (2024)/720p/')]: [video('English Movies/2024/Beta Movie (2024)/720p/Beta.mkv', 'Beta.mkv')],
    [url('English Movies/Collections/')]: [folder('English Movies/Collections/A-B/', 'A-B')],
    [url('English Movies/Collections/A-B/')]: [folder('English Movies/Collections/A-B/Old Film (1998)/', 'Old Film (1998)')],
    [url('English Movies/Collections/A-B/Old Film (1998)/')]: [video('English Movies/Collections/A-B/Old Film (1998)/OldFilm.mkv', 'OldFilm.mkv')]
  };
  const result = await listMovies(root, { listFn: listingMap(entries), concurrency: 2 });
  assert.deepEqual(result.map(item => item.label), ['Alpha Movie (2024) 1080p', 'Beta Movie (2024)', 'Old Film (1998)']);
  assert.equal(result.find(item => item.label.startsWith('Beta')).year, 2024);
});

test('series crawler finds shows in nested season and resolution folders', async () => {
  const root = url('TV-WEB-Series/');
  const entries = {
    [root]: [folder('TV-WEB-Series/TV Series ★ 0 — 9/', 'TV Series ★ 0 — 9'), folder('TV-WEB-Series/TV Series A-B/', 'TV Series A-B')],
    [url('TV-WEB-Series/TV Series ★ 0 — 9/')]: [folder('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/', '10 Things I Hate About You (TV Series 2009–2010) 720p')],
    [url('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/')]: [folder('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/Season 1/', 'Season 1')],
    [url('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/Season 1/')]: [folder('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/Season 1/1080p/', '1080p')],
    [url('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/Season 1/1080p/')]: [video('TV-WEB-Series/TV Series ★ 0 — 9/10 Things I Hate About You (TV Series 2009–2010) 720p/Season 1/1080p/S01E01.mkv', 'S01E01.mkv')],
    [url('TV-WEB-Series/TV Series A-B/')]: [folder('TV-WEB-Series/TV Series A-B/Direct Show (2023)/', 'Direct Show (2023)')],
    [url('TV-WEB-Series/TV Series A-B/Direct Show (2023)/')]: [video('TV-WEB-Series/TV Series A-B/Direct Show (2023)/Episode 1.mkv', 'Episode 1.mkv')]
  };
  const result = await listSeries(root, { listFn: listingMap(entries), concurrency: 2 });
  assert.deepEqual(result.map(item => item.label), ['10 Things I Hate About You (TV Series 2009–2010) 720p', 'Direct Show (2023)']);
  assert.equal(result[0].year, 2009);
});

test('episode collector finds files nested beneath season/resolution folders', async () => {
  const root = url('Show (2020)/');
  const entries = {
    [root]: [folder('Show (2020)/Season 1/', 'Season 1')],
    [url('Show (2020)/Season 1/')]: [folder('Show (2020)/Season 1/720p/', '720p')],
    [url('Show (2020)/Season 1/720p/')]: [video('Show (2020)/Season 1/720p/Show.S01E01.mkv', 'Show.S01E01.mkv'), video('Show (2020)/Season 1/720p/Show.S01E02.mkv', 'Show.S01E02.mkv')]
  };
  const result = await collectEpisodes(root, { listFn: listingMap(entries), concurrency: 2 });
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(item => [item.season, item.episode]), [[1, 1], [1, 2]]);
});

test('targeted series lookup checks matching alphabetical group only when successful', async () => {
  const { findTargetedTitle } = require('../src/source');
  const root = url('TV-WEB-Series/');
  const entries = {
    [root]: [
      folder('TV-WEB-Series/TV Series ★ 0 — 9/', 'TV Series ★ 0 — 9'),
      folder('TV-WEB-Series/TV Series ★ A — L/', 'TV Series ★ A — L'),
      folder('TV-WEB-Series/TV Series ★ M — Z/', 'TV Series ★ M — Z')
    ],
    [url('TV-WEB-Series/TV Series ★ A — L/')]: [
      folder('TV-WEB-Series/TV Series ★ A — L/Lanterns (TV Series 2026– ) 720p/', 'Lanterns (TV Series 2026– ) 720p')
    ]
  };
  const result = await findTargetedTitle('series', 'Lanterns', undefined, root, { listFn: listingMap(entries) });
  assert.equal(result.label, 'Lanterns (TV Series 2026– ) 720p');
  assert.equal(result.url, url('TV-WEB-Series/TV Series ★ A — L/Lanterns (TV Series 2026– ) 720p/'));
});

test('targeted movie lookup prefers the matching year bucket and falls back for misfiled titles', async () => {
  const { findTargetedTitle } = require('../src/source');
  const root = url('English Movies/');
  const entries = {
    [root]: [
      folder('English Movies/(1995-2026)/', '(1995-2026)'),
      folder('English Movies/(1960-1994)/', '(1960-1994)')
    ],
    [url('English Movies/(1995-2026)/')]: [
      folder('English Movies/(1995-2026)/Example Film (2024)/', 'Example Film (2024)')
    ],
    [url('English Movies/(1960-1994)/')]: [
      folder('English Movies/(1960-1994)/12 Angry Men (1957)/', '12 Angry Men (1957)')
    ]
  };
  const current = await findTargetedTitle('movie', 'Example Film', 2024, root, { listFn: listingMap(entries) });
  assert.equal(current.label, 'Example Film (2024)');
  const misfiled = await findTargetedTitle('movie', '12 Angry Men', 1957, root, { listFn: listingMap(entries) });
  assert.equal(misfiled.label, '12 Angry Men (1957)');
});

test('shallow catalog enumerator lists title folders without opening each title folder', async () => {
  const { listStructuredTitles } = require('../src/source');
  const root = url('English Movies/');
  const entries = {
    [root]: [folder('English Movies/(2020-2026)/', '(2020-2026)')],
    [url('English Movies/(2020-2026)/')]: [
      folder('English Movies/(2020-2026)/Movie A (2024)/', 'Movie A (2024)'),
      folder('English Movies/(2020-2026)/Movie B (2025)/', 'Movie B (2025)')
    ]
  };
  const requested = [];
  const listFn = async requestedUrl => { requested.push(requestedUrl); return listingMap(entries)(requestedUrl); };
  const result = await listStructuredTitles(root, 'movie', { listFn });
  assert.deepEqual(result.map(item => item.label), ['Movie A (2024)', 'Movie B (2025)']);
  assert.deepEqual(requested.sort(), [root, url('English Movies/(2020-2026)/')].sort());
});
