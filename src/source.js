const {
  parseDirectory, VIDEO_EXT, titleFromFolder, yearFromName,
  parseEpisode, episodeTitle, stableId, episodeId, decodeName
} = require('./directory');

const timeoutMs = Number(process.env.REQUEST_TIMEOUT_MS || 12000);
const ttlMs = Number(process.env.CACHE_TTL_SECONDS || 300) * 1000;
const maxItems = Math.max(1, Number(process.env.MAX_CATALOG_ITEMS || 10000));
const maxDepth = Math.max(3, Number(process.env.MAX_CRAWL_DEPTH || 12));
const maxNodes = Math.max(100, Number(process.env.MAX_CRAWL_NODES || 25000));
const concurrency = Math.max(1, Math.min(16, Number(process.env.CRAWL_CONCURRENCY || 8)));
const cache = new Map();
const catalogCache = new Map();

async function getText(url) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.time < ttlMs) return cached.value;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'DhakaFlixBridge/2.1 (+local Stremio add-on)' }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  const text = await response.text();
  cache.set(url, { time: Date.now(), value: text });
  return text;
}

async function list(url) {
  const html = await getText(url);
  const items = parseDirectory(html, url);
  if (!items.length) {
    throw new Error(`No HTML directory links found at ${url}. The source may use JavaScript/API listings or deny requests from this computer.`);
  }
  return items;
}

function urlLabel(url) {
  try {
    const part = new URL(url).pathname.split('/').filter(Boolean).pop() || 'DhakaFlix';
    return decodeName(part);
  } catch { return 'DhakaFlix'; }
}

function exactYearFolder(label) {
  return /^\s*\(?\s*(?:19|20)\d{2}\s*\)?\s*$/.test(label || '');
}
function isYearRange(label) {
  return /^\s*\(?\s*(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)\d{2}\s*\)?\s*$/.test(label || '');
}
function isSeasonFolder(label) {
  return /^(?:season|series|s)\s*[_ .-]*\d{1,2}\b/i.test(label || '') || /^\s*\d{1,2}\s*season\s*$/i.test(label || '');
}
function isTechnicalFolder(label) {
  const value = String(label || '').trim();
  return /^(?:480p|576p|720p|1080p|1440p|2160p|4k|8k|uhd|fhd|hd|sd|bluray|blu-ray|web-dl|webdl|webrip|hdtv|brrip|dvdrip|x26[45]|h[ ._-]?26[45]|hevc|xvid|episodes?|video files?|downloads?|complete|extras?)(?:\s*\[[^\]]+\])?$/i.test(value);
}
function isCollectionFolder(label) {
  const value = String(label || '').trim();
  return exactYearFolder(value) || isYearRange(value)
    || /^(?:movies?|english movies?|tv(?:[- ]web)? series|tv shows?|web series|animation movies?|hindi movies?|south indian movies?|korean tv.*|imdb top.?250.*|collections?|all movies?|all series|0\s*[-–—]\s*9|[a-z]\s*[-–—&]\s*[a-z](?:\s*[-–—&]\s*[a-z])?)$/i.test(value)
    || /^[a-z0-9]$/i.test(value)
    || /^(?:tv series|series|movies)\s*[★*].*$/i.test(value);
}
function naturalSort(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

// Parse only folder names that are themselves year buckets, e.g. (1960-1994).
// This deliberately does not match a title such as "Film (1925-1934)".
function parseYearBucket(label) {
  const value = String(label || '').trim();
  let match = value.match(/^\(?\s*((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2})\s*\)?$/);
  if (match) return { start: Number(match[1]), end: Number(match[2]), kind: 'year-range' };
  if (exactYearFolder(value)) {
    const year = Number(value.replace(/[()\s]/g, ''));
    return { start: year, end: year, kind: 'year' };
  }
  return null;
}

// Recognize alphabetic / numeric catalog groups such as "TV Series ★ A — L",
// "TV Series M-Z", "A-L" and "0-9".
function parseCharacterBucket(label) {
  const value = String(label || '').trim();
  if (!/(?:tv|web|series|movies?|collection|^[A-Z0-9]\s*[-–—&])/i.test(value)) return null;
  const match = value.match(/(?:^|[\s★*])([A-Z0-9])\s*[-–—&]\s*([A-Z0-9])\s*$/i);
  if (!match) return null;
  const start = match[1].toUpperCase();
  const end = match[2].toUpperCase();
  if (start > end) return null;
  return { start, end, kind: /\d/.test(start + end) ? 'digit-range' : 'letter-range' };
}

function isIndexGroup(label) {
  return Boolean(parseYearBucket(label) || parseCharacterBucket(label) || isCollectionFolder(label));
}

function isTitleCandidate(item) {
  return item?.isDirectory && !isTechnicalFolder(item.label) && !isSeasonFolder(item.label) && !isIndexGroup(item.label);
}

function targetFirstCharacter(title) {
  const normalized = normalizeMatchTitle(title);
  return normalized ? normalized[0].toUpperCase() : '';
}

function groupPriority(type, title, year, label) {
  const yearBucket = parseYearBucket(label);
  const charBucket = parseCharacterBucket(label);
  if (type === 'movie' && year && yearBucket) {
    if (year >= yearBucket.start && year <= yearBucket.end) return 100;
    return 5;
  }
  if (type === 'series' && charBucket) {
    const first = targetFirstCharacter(title);
    if (first && first >= charBucket.start && first <= charBucket.end) return 100;
    return 5;
  }
  if (yearBucket || charBucket) return 20;
  return 10;
}

function chooseGroups(type, title, year, groups) {
  return [...groups].sort((a, b) =>
    groupPriority(type, title, year, b.label) - groupPriority(type, title, year, a.label)
    || naturalSort(a.label, b.label));
}

function pickMatchingCandidate(items, title, year, path) {
  const wanted = normalizeMatchTitle(title);
  const matches = items.filter(isTitleCandidate)
    .filter(item => normalizeMatchTitle(item.label) === wanted);
  if (!matches.length) return null;
  const chosen = matches.find(item => year && (yearFromName(item.label) || candidateYear(path, item.label)) === year) || matches[0];
  return candidateFolder(chosen, [...path, chosen]);
}

/**
 * Enumerate a catalog by reading only the root and its grouping folders.
 * Movie year buckets and TV alphabetical buckets contain title directories, so
 * there is no need to open every title folder just to build the catalog index.
 */
async function listStructuredTitles(rootUrl, type, options = {}) {
  const listFn = options.listFn || list;
  const maxItemsForResult = options.maxItems || maxItems;
  const maxGroupDepth = options.maxGroupDepth ?? 4;
  const workers = options.concurrency ?? concurrency;
  const found = new Map();
  const root = { url: rootUrl, label: urlLabel(rootUrl), depth: 0 };
  const rootItems = await listFn(rootUrl);
  const queue = [];

  for (const item of rootItems.filter(entry => entry.isDirectory).sort((a, b) => naturalSort(a.label, b.label))) {
    if (isIndexGroup(item.label)) queue.push({ node: { ...item, depth: 1 }, ancestors: [root], depth: 1 });
    else upsert(found, candidateFolder({ ...item, depth: 1 }, [root, { ...item, depth: 1 }]), options.onItem);
  }

  while (queue.length && found.size < maxItemsForResult) {
    const batch = queue.splice(0, workers);
    await Promise.all(batch.map(async entry => {
      let items;
      try { items = await listFn(entry.node.url); }
      catch (error) {
        console.warn(`[catalog-index] ${error.message}`);
        return;
      }
      const parentPath = [...entry.ancestors, entry.node];
      for (const item of items.filter(entry => entry.isDirectory).sort((a, b) => naturalSort(a.label, b.label))) {
        const child = { ...item, depth: entry.depth + 1 };
        if (isIndexGroup(child.label) && entry.depth < maxGroupDepth) {
          queue.push({ node: child, ancestors: parentPath, depth: entry.depth + 1 });
        } else {
          upsert(found, candidateFolder(child, [...parentPath, child]), options.onItem);
          if (found.size >= maxItemsForResult) break;
        }
      }
    }));
  }
  return [...found.values()].sort((a, b) => naturalSort(a.label, b.label));
}

async function findTargetedTitle(type, title, year, rootUrl, options = {}) {
  const listFn = options.listFn || list;
  const wanted = normalizeMatchTitle(title);
  if (!wanted) return null;
  const root = { url: rootUrl, label: urlLabel(rootUrl), depth: 0 };
  const rootItems = await listFn(rootUrl);
  const rootDirs = rootItems.filter(item => item.isDirectory).sort((a, b) => naturalSort(a.label, b.label));

  const direct = pickMatchingCandidate(rootDirs, title, year, [root]);
  if (direct) return direct;

  const rootGroups = rootDirs.filter(item => isIndexGroup(item.label));
  const orderedRootGroups = chooseGroups(type, title, year, rootGroups);

  async function searchGroup(groupItem, ancestors, depth) {
    let children;
    try { children = await listFn(groupItem.url); }
    catch (error) {
      console.warn(`[targeted-search] ${error.message}`);
      return null;
    }
    const dirs = children.filter(item => item.isDirectory).sort((a, b) => naturalSort(a.label, b.label));
    const path = [...ancestors, groupItem];
    const match = pickMatchingCandidate(dirs, title, year, path);
    if (match) return match;
    if (depth >= 3) return null;
    const nestedGroups = dirs.filter(item => isIndexGroup(item.label));
    for (const nested of chooseGroups(type, title, year, nestedGroups)) {
      const nestedMatch = await searchGroup(nested, path, depth + 1);
      if (nestedMatch) return nestedMatch;
    }
    return null;
  }

  // The expected year/alphabet bucket is checked first. If it misses, a small
  // fallback across the remaining top-level buckets handles misfiled movies.
  for (const group of orderedRootGroups) {
    const match = await searchGroup(group, [root], 1);
    if (match) return match;
  }
  return null;
}

/**
 * Walk a directory tree in bounded concurrent batches. A path is fetched once per
 * crawl, while raw HTML is cached across catalog/page requests.
 */
async function walkTree(rootUrl, visitor, options = {}) {
  const listFn = options.listFn || list;
  const depthLimit = options.maxDepth ?? maxDepth;
  const nodeLimit = options.maxNodes ?? maxNodes;
  const workers = options.concurrency ?? concurrency;
  const root = { url: rootUrl, label: urlLabel(rootUrl), depth: 0, ancestors: [] };
  const queue = [root];
  const visited = new Set();
  let visitedCount = 0;

  while (queue.length && visitedCount < nodeLimit) {
    const batch = [];
    while (queue.length && batch.length < workers && visitedCount + batch.length < nodeLimit) {
      const node = queue.shift();
      if (!node || visited.has(node.url)) continue;
      visited.add(node.url);
      batch.push(node);
    }
    const resultBatch = await Promise.all(batch.map(async node => {
      try { return { node, items: await listFn(node.url), error: null }; }
      catch (error) { return { node, items: [], error }; }
    }));

    for (const result of resultBatch) {
      visitedCount++;
      const { node, items, error } = result;
      if (error && node.depth === 0) throw error;
      if (error && node.depth < 2) console.warn(`[crawl] ${error.message}`);
      const path = [...node.ancestors, node];
      let skipChildren = false;
      try { skipChildren = (await visitor({ node, items, path, error })) === true; }
      catch (visitorError) { console.warn(`[crawl] ${visitorError.message}`); }
      if (skipChildren || node.depth >= depthLimit) continue;
      const folders = items.filter(item => item.isDirectory).sort((a, b) => naturalSort(a.label, b.label));
      for (const folder of folders) {
        if (visited.has(folder.url)) continue;
        queue.push({
          url: folder.url,
          label: folder.label,
          depth: node.depth + 1,
          ancestors: path
        });
      }
    }
  }
  if (queue.length) console.warn(`[crawl] Reached the directory safety limit (${nodeLimit} folders) for ${rootUrl}`);
}

function candidateYear(path, label) {
  const own = yearFromName(label);
  if (own) return own;
  for (let i = path.length - 1; i >= 0; i--) {
    if (exactYearFolder(path[i].label)) return yearFromName(path[i].label);
  }
  return undefined;
}
function candidateFolder(node, path) {
  return {
    label: node.label,
    url: node.url,
    year: candidateYear(path, node.label),
    isFile: false
  };
}
function upsert(map, value, onItem) {
  if (!value?.url || map.has(value.url) || map.size >= maxItems) return;
  map.set(value.url, value);
  if (typeof onItem === 'function') {
    try { onItem(value); } catch (error) { console.warn(`[catalog] item callback failed: ${error.message}`); }
  }
}

async function listMovies(root, options = {}) {
  const found = new Map();
  await walkTree(root, ({ node, items, path }) => {
    if (found.size >= maxItems) return true;
    const videos = items.filter(item => item.isVideo).sort((a, b) => naturalSort(a.label, b.label));
    if (!videos.length) return false;

    if (node.depth > 0 && !isTechnicalFolder(node.label) && !isCollectionFolder(node.label)) {
      // A folder containing video files is treated as one movie, even when it
      // also contains image/quality subfolders. Streams are discovered recursively.
      upsert(found, candidateFolder(node, path), options.onItem);
      return true;
    }

    if (isTechnicalFolder(node.label)) {
      const parent = [...path].reverse().find((part, index) => index > 0 && part.depth > 0 && !isTechnicalFolder(part.label) && !isCollectionFolder(part.label));
      if (parent) upsert(found, candidateFolder(parent, path.slice(0, path.findIndex(p => p.url === parent.url) + 1)), options.onItem);
      else if (node.depth > 0) {
        for (const video of videos) {
          upsert(found, {
            label: video.label,
            url: video.url,
            year: candidateYear(path, video.label),
            isFile: true,
            parentUrl: node.url
          }, options.onItem);
        }
      }
      return true;
    }

    // Some collections list files directly (for example, a flat year folder).
    // Expose each file as its own Stremio movie instead of one giant folder item.
    for (const video of videos) {
      upsert(found, {
        label: video.label,
        url: video.url,
        year: candidateYear(path, video.label),
        isFile: true,
        parentUrl: node.url
      }, options.onItem);
      if (found.size >= maxItems) break;
    }
    return found.size >= maxItems;
  }, options);
  return [...found.values()].sort((a, b) => naturalSort(a.label, b.label));
}

async function listSeries(root, options = {}) {
  const found = new Map();
  await walkTree(root, ({ node, items, path }) => {
    if (found.size >= maxItems) return true;
    const videos = items.filter(item => item.isVideo);
    if (!videos.length) return false;

    let seriesNode;
    const seasonIndex = path.findIndex(part => isSeasonFolder(part.label));
    if (seasonIndex > 0) {
      // A video beneath Season 1/Season 2 belongs to the folder immediately
      // above that season, not to the season or resolution subfolder.
      seriesNode = path[seasonIndex - 1];
    } else if (isTechnicalFolder(node.label) || /^(?:episodes?|video files?|downloads?)$/i.test(node.label.trim())) {
      seriesNode = [...path].reverse().find((part, index) => index > 0 && part.depth > 0 && !isTechnicalFolder(part.label) && !isSeasonFolder(part.label) && !isCollectionFolder(part.label));
    } else if (node.depth > 0 && !isCollectionFolder(node.label)) {
      seriesNode = node;
    }

    if (seriesNode && seriesNode.depth > 0 && !isCollectionFolder(seriesNode.label) && !isSeasonFolder(seriesNode.label)) {
      const seriesPath = path.slice(0, path.findIndex(part => part.url === seriesNode.url) + 1);
      upsert(found, candidateFolder(seriesNode, seriesPath), options.onItem);
    }
    return false; // Series can have files at show level AND in season subfolders.
  }, options);
  return [...found.values()].sort((a, b) => naturalSort(a.label, b.label));
}

async function posterInFolder(folderUrl) {
  try {
    const items = await list(folderUrl);
    const image = items.find(item => item.isImage);
    return image ? image.url : undefined;
  } catch { return undefined; }
}

function toMeta(type, folder, categoryName) {
  const name = titleFromFolder(folder.label);
  const year = folder.year || yearFromName(folder.label);
  return {
    id: stableId(type, folder.url),
    type,
    name,
    ...(year ? { year, releaseInfo: String(year) } : {}),
    ...(categoryName ? { genres: [categoryName] } : {}),
    description: folder.isFile ? `DhakaFlix video file: ${folder.url}` : `DhakaFlix source folder: ${folder.url}`
  };
}

const catalogFirstPageWaitMs = Math.max(1000, Number(process.env.CATALOG_FIRST_PAGE_WAIT_MS || 12000));

async function buildCatalog(category, minimumItems = 100) {
  const key = `${category.type}:${category.root}`;
  let state = catalogCache.get(key);
  if (!state || (state.done && Date.now() - state.time >= ttlMs)) {
    state = {
      time: Date.now(),
      items: new Map(),
      done: false,
      error: null,
      promise: null
    };
    catalogCache.set(key, state);
    // Keep crawling in the background. Large movie libraries can contain tens of
    // thousands of folders, so waiting for the entire tree would make Stremio time out.
    const onItem = item => {
      if (item?.url && !state.items.has(item.url)) state.items.set(item.url, item);
    };
    state.promise = listStructuredTitles(category.root, category.type, { onItem })
      .then(items => {
        for (const item of items) onItem(item);
        state.time = Date.now();
        state.done = true;
      })
      .catch(error => {
        state.error = error;
        state.time = Date.now();
        state.done = true;
        console.error(`[catalog:${category.type}:${category.root}] ${error.message}`);
      });
  }

  const target = Math.max(0, Number(minimumItems) || 0);
  const deadline = Date.now() + catalogFirstPageWaitMs;
  while (!state.done && state.items.size < target && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (state.error && state.items.size === 0) throw state.error;
  return [...state.items.values()].sort((a, b) => naturalSort(a.label, b.label));
}

async function findVideosRecursively(rootUrl, options = {}) {
  const found = new Map();
  await walkTree(rootUrl, ({ items }) => {
    for (const item of items) if (item.isVideo && !found.has(item.url)) found.set(item.url, item);
    return false;
  }, options);
  return [...found.values()].sort((a, b) => naturalSort(a.label, b.label));
}

async function movieStreams(folderUrl) {
  let videos;
  if (VIDEO_EXT.test(folderUrl)) {
    videos = [{ url: folderUrl, label: decodeName(new URL(folderUrl).pathname.split('/').pop() || 'Video') }];
  } else {
    videos = await findVideosRecursively(folderUrl, { maxDepth: 10, maxNodes: 5000 });
  }
  return videos.map(file => ({
    name: 'DhakaFlix Bridge',
    title: file.label,
    url: file.url,
    behaviorHints: { notWebReady: true }
  }));
}

function seasonNumberFromPath(path, parsed) {
  if (parsed?.season != null) return parsed.season;
  for (let i = path.length - 1; i >= 0; i--) {
    const match = String(path[i].label || '').match(/^(?:season|series|s)\s*[_ .-]*(\d{1,2})\b/i);
    if (match) return Number(match[1]);
  }
  return 1;
}

async function collectEpisodes(showUrl, options = {}) {
  const found = new Map();
  await walkTree(showUrl, ({ items, path }) => {
      for (const file of items.filter(item => item.isVideo)) {
      const parsed = parseEpisode(file.label);
      if (!found.has(file.url)) found.set(file.url, {
        file,
        season: seasonNumberFromPath(path, parsed),
        parsed
      });
    }
    return false;
  }, { maxDepth: 12, maxNodes: 5000, concurrency: Math.min(concurrency, 6), ...options });

  const ordered = [...found.values()].sort((a, b) =>
    a.season - b.season || naturalSort(a.file.label, b.file.label));
  const counts = new Map();
  return ordered.map(({ file, season, parsed }) => {
    const next = (counts.get(season) || 0) + 1;
    const episode = parsed?.episode ?? next;
    counts.set(season, Math.max(next, episode));
    return {
      id: episodeId(file.url),
      title: episodeTitle(file.label, `Episode ${episode}`),
      season,
      episode,
      released: undefined,
      overview: file.label,
      _url: file.url
    };
  }).sort((a, b) => a.season - b.season || a.episode - b.episode || naturalSort(a.title, b.title));
}

async function getSeriesMeta(folder, categoryName) {
  const episodes = await collectEpisodes(folder.url);
  const poster = await posterInFolder(folder.url);
  const year = folder.year || yearFromName(folder.label);
  return {
    ...toMeta('series', folder, categoryName),
    ...(poster ? { poster, background: poster, posterShape: 'poster' } : {}),
    ...(year ? { year, releaseInfo: String(year) } : {}),
    videos: episodes.map(({ _url, ...video }) => video)
  };
}


function normalizeMatchTitle(value) {
  return String(titleFromFolder(value) || value || '')
    .replace(/\s*\((?:19|20)\d{2}\)\s*$/, '')
    .normalize('NFKD')
    .replace(/[’'`]/g, '')
    .toLocaleLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function catalogKeyForType(type) {
  const config = require('./config');
  const catalogId = type === 'movie' ? 'dhakaflix_movies_catalog' : 'dhakaflix_series_catalog';
  const category = config.categories[catalogId];
  return category ? { category, key: `${category.type}:${category.root}` } : null;
}

// Begin indexing early, at server startup, instead of waiting until the first
// global Stremio playback request. The crawl itself continues asynchronously.
function startCatalogScan(category) {
  void buildCatalog(category, 0);
  const key = `${category.type}:${category.root}`;
  const state = catalogCache.get(key);
  if (!state?.promise) return Promise.resolve(0);
  return state.promise.then(() => state.items.size);
}

function getCatalogScanStatus(type) {
  const info = catalogKeyForType(type);
  if (!info) return { discovered: 0, done: true, error: 'Catalog is not configured' };
  const state = catalogCache.get(info.key);
  return {
    discovered: state?.items.size || 0,
    done: state ? Boolean(state.done) : false,
    error: state?.error?.message || null
  };
}

async function findCatalogMatch(type, title, year) {
  // Resolve the title by reading only the relevant year/alphabet bucket and its
  // title listing, not by waiting for a recursive index of the complete library.
  const info = catalogKeyForType(type);
  if (!info || info.category.type !== type) return null;
  try {
    const targeted = await findTargetedTitle(type, title, year, info.category.root);
    if (targeted) return targeted;
  } catch (error) {
    console.warn(`[targeted-search:${type}] ${error.message}`);
  }

  // A cached shallow catalog can catch a title stored directly at the root or in
  // a nonstandard group, but never wait for its scan to finish.
  const state = catalogCache.get(info.key);
  const wanted = normalizeMatchTitle(title);
  const cached = state ? [...state.items.values()].filter(item => normalizeMatchTitle(item.label) === wanted) : [];
  if (cached.length) return (year ? cached.find(item => (item.year || yearFromName(item.label)) === year) : null) || cached[0];
  return null;
}

module.exports = {
  getText, list, listMovies, listSeries, posterInFolder, toMeta,
  buildCatalog, startCatalogScan, getCatalogScanStatus,
  movieStreams, collectEpisodes, getSeriesMeta,
  walkTree, findVideosRecursively, findCatalogMatch,
  listStructuredTitles, findTargetedTitle, parseYearBucket, parseCharacterBucket
};
