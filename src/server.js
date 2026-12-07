const { addonBuilder, serveHTTP } = require('stremio-addon-sdk');
const { catalogs, categories } = require('./config');
const { decodeStableId, decodeEpisodeId, VIDEO_EXT, yearFromName } = require('./directory');
const { buildCatalog, posterInFolder, toMeta, movieStreams, getSeriesMeta, list, findCatalogMatch, collectEpisodes } = require('./source');

const PORT = Number(process.env.PORT || 7000);
const HOST = process.env.HOST || '0.0.0.0';
const PAGE_SIZE = Math.max(1, Math.min(200, Number(process.env.PAGE_SIZE || 100)));

const manifest = {
  id: 'com.mhthe1.dhakaflix.bridge',
  version: '2.1.4',
  name: 'DhakaFlix Bridge',
  description: 'Browse authorized DhakaFlix movie and TV directory sources on your local network.',
  logo: 'https://dhakastremio.mehedihtanvir.me/icon.svg',
  resources: ['catalog', 'meta', 'stream'],
  types: ['movie', 'series'],
  // Also accept standard IMDb IDs so DhakaFlix can resolve titles opened from
  // Stremio's normal catalogs, not only items opened from our own catalogs.
  idPrefixes: ['dhakaflix:', 'tt'],
  catalogs,
  behaviorHints: {
    configurable: false,
    configurationRequired: false,
    p2p: false
  }
};

const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(async ({ type, id, extra = {} }) => {
  const category = categories[id];
  if (!category || category.type !== type) return { metas: [] };
  try {
    const skip = Math.max(0, Number.parseInt(extra.skip || '0', 10) || 0);
    const all = await buildCatalog(category, skip + PAGE_SIZE);
    const query = String(extra.search || '').trim().toLocaleLowerCase();
    const filtered = query
      ? all.filter(item => item.label.toLocaleLowerCase().includes(query))
      : all;
    const page = filtered.slice(skip, skip + PAGE_SIZE);
    const metas = await Promise.all(page.map(async folder => {
      const meta = toMeta(type, folder, catalogs.find(c => c.id === id)?.name);
      const poster = folder.isFile ? undefined : await posterInFolder(folder.url);
      return poster ? { ...meta, poster, background: poster, posterShape: 'poster' } : meta;
    }));
    return { metas };
  } catch (error) {
    console.error(`[catalog:${id}] ${error.message}`);
    return { metas: [] };
  }
});

builder.defineMetaHandler(async ({ type, id }) => {
  const decoded = decodeStableId(id);
  if (!decoded) {
    // Since this add-on accepts standard IMDb IDs for stream resolution, proxy the
    // corresponding Cinemeta metadata too rather than returning an empty meta result.
    if (/^tt\d+$/i.test(String(id || '')) && (type === 'movie' || type === 'series')) {
      try {
        const response = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${id}.json`, {
          signal: AbortSignal.timeout(8000),
          headers: { 'User-Agent': 'DhakaFlixBridge/2.1 (+local Stremio add-on)' }
        });
        if (response.ok) {
          const payload = await response.json();
          if (payload?.meta) return { meta: payload.meta };
        }
      } catch (error) {
        console.warn(`[meta:external:${id}] ${error.message}`);
      }
    }
    return { meta: null };
  }
  if (decoded.type !== type) return { meta: null };
  try {
    const label = decodeURIComponent(new URL(decoded.url).pathname.split('/').filter(Boolean).pop() || 'DhakaFlix');
    const isSingleVideoFile = type === 'movie' && VIDEO_EXT.test(decoded.url);
    if (isSingleVideoFile) {
      const folder = { label, url: decoded.url, year: yearFromName(label), isFile: true };
      return { meta: toMeta(type, folder) };
    }
    const items = await list(decoded.url);
    const folder = { label, url: decoded.url, year: yearFromName(label), isFile: false };
    if (type === 'movie') {
      const video = items.find(item => item.isVideo);
      const poster = items.find(item => item.isImage);
      return { meta: {
        ...toMeta(type, folder),
        ...(poster ? { poster: poster.url, background: poster.url, posterShape: 'poster' } : {}),
        ...(video ? { description: `Available file: ${video.label}` } : {})
      }};
    }
    return { meta: await getSeriesMeta(folder) };
  } catch (error) {
    console.error(`[meta:${id}] ${error.message}`);
    return { meta: null };
  }
});

async function getExternalTitle(type, id) {
  // Series episode IDs commonly look like tt1234567:1:4. Cinemeta metadata
  // lookup uses the base IMDb ID, while the season/episode suffix is retained separately.
  const baseId = String(id || '').match(/^(tt\d+)/i)?.[1];
  if (!baseId) return null;
  const response = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${baseId}.json`, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'DhakaFlixBridge/2.1 (+local Stremio add-on)' }
  });
  if (!response.ok) throw new Error(`Cinemeta metadata lookup returned HTTP ${response.status}`);
  const payload = await response.json();
  const meta = payload?.meta;
  if (!meta?.name) return null;
  return { name: meta.name, year: Number(meta.year) || undefined, baseId };
}

builder.defineStreamHandler(async ({ type, id }) => {
  try {
    if (type === 'movie') {
      const decoded = decodeStableId(id);
      if (decoded?.type === 'movie') return { streams: await movieStreams(decoded.url) };

      // Resolve ordinary Stremio/IMDb movie IDs to a matching DhakaFlix directory.
      if (/^tt\d+$/i.test(String(id || ''))) {
        const external = await getExternalTitle('movie', id);
        if (!external) return { streams: [] };
        const match = await findCatalogMatch('movie', external.name, external.year);
        if (!match) {
          console.log(`[stream:movie] No DhakaFlix match for ${external.name} (${external.year || 'year unknown'}); checked the relevant year bucket and fallback group listings.`);
          return { streams: [] };
        }
        console.log(`[stream:movie] Matched ${external.name} -> ${match.url}`);
        return { streams: await movieStreams(match.url) };
      }
      return { streams: [] };
    }
    if (type === 'series') {
      const episodeUrl = decodeEpisodeId(id);
      if (episodeUrl) return { streams: [{
        name: 'DhakaFlix Bridge',
        title: 'Direct episode stream',
        url: episodeUrl,
        behaviorHints: { notWebReady: true }
      }]};

      // Support episodes opened from Stremio's regular catalogs (ttID:season:episode).
      const episodeMatch = String(id || '').match(/^(tt\d+):(\d+):(\d+)$/i);
      if (episodeMatch) {
        const external = await getExternalTitle('series', episodeMatch[1]);
        if (!external) return { streams: [] };
        const match = await findCatalogMatch('series', external.name, external.year);
        if (!match) {
          console.log(`[stream:series] No DhakaFlix match for ${external.name} (${external.year || 'year unknown'}); checked the relevant alphabetical group and fallback group listings.`);
          return { streams: [] };
        }
        const season = Number(episodeMatch[2]);
        const episode = Number(episodeMatch[3]);
        const episodes = await collectEpisodes(match.url);
        const found = episodes.find(item => item.season === season && item.episode === episode);
        if (!found?._url) {
          console.log(`[stream:series] No S${season}E${episode} file found for ${external.name}`);
          return { streams: [] };
        }
        return { streams: [{
          name: 'DhakaFlix Bridge', title: `S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')} — ${external.name}`,
          url: found._url, behaviorHints: { notWebReady: true }
        }]};
      }
      return { streams: [] };
    }
    return { streams: [] };
  } catch (error) {
    console.error(`[stream:${type}] ${error.message}`);
    return { streams: [] };
  }
});

const addonInterface = builder.getInterface();
serveHTTP(addonInterface, { port: PORT, host: HOST });
console.log(`DhakaFlix Bridge v2.1.4 listening on http://${HOST}:${PORT}`);
console.log('This process must run on a computer that can reach the DhakaFlix source hosts.');
console.log('Manifest: http://<THIS-COMPUTER-LAN-IP>:' + PORT + '/manifest.json');

// v2.1.4 does not crawl the complete library at startup. Catalogs use a shallow
// group-level index, while regular Stremio title requests use targeted lookup.
