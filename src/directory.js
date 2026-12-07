const { URL } = require('node:url');

const VIDEO_EXT = /\.(mkv|mp4|m4v|avi|mov|webm|mpg|mpeg|ts|m2ts)(?:$|[?#])/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|gif)(?:$|[?#])/i;

function decodeHtml(s) {
  return String(s || '')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function decodeName(s) {
  let value = decodeHtml(String(s || '').replace(/<[^>]+>/g, '').trim());
  try { value = decodeURIComponent(value.replace(/\+/g, ' ')); } catch {}
  return value.replace(/\/+$/, '').trim();
}

function parseDirectory(html, pageUrl) {
  const rows = [];
  const re = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  let base;
  try { base = new URL(pageUrl); } catch { return rows; }
  const basePath = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;

  while ((match = re.exec(html))) {
    const href = (match[1] || match[2] || match[3] || '').trim();
    const label = decodeName(match[4]);
    if (!href || href.startsWith('#') || /^(javascript:|mailto:|data:)/i.test(href)) continue;
    if (/^(?:parent directory|up one level|back|\.\.)$/i.test(label)) continue;
    if (/^(?:google chrome|mozilla firefox|firefox|safari browser|microsoft edge|powered by(?:\s|$)|index of(?:\s|$)|apache(?:\s|$)|nginx(?:\s|$))/i.test(label)) continue;

    let resolved;
    try { resolved = new URL(href, base); } catch { continue; }
    if (!/^https?:$/i.test(resolved.protocol)) continue;
    // Only links inside the configured source tree are media navigation.
    if (resolved.origin !== base.origin) continue;
    if (!resolved.pathname.startsWith(basePath)) continue;
    // Apache-style sort/filter links point back to the same directory with a query.
    // They are not media entries and can otherwise pollute the catalog.
    if (resolved.search || resolved.hash || resolved.pathname === base.pathname.replace(/\/$/, '')) continue;
    if (/\/\.\.?\/?$/.test(href)) continue;

    const rawPath = resolved.pathname;
    const isVideo = VIDEO_EXT.test(rawPath);
    const isImage = IMAGE_EXT.test(rawPath);
    const directory = !isVideo && !isImage && (href.endsWith('/') || !/\.[a-z0-9]{2,5}$/i.test(rawPath));
    const fallback = decodeName(rawPath.split('/').filter(Boolean).pop() || '');
    rows.push({
      label: label || fallback,
      url: resolved.toString(),
      isDirectory: directory,
      isVideo,
      isImage
    });
  }
  const seen = new Set();
  return rows.filter(row => row.url && !seen.has(row.url) && seen.add(row.url));
}

function titleFromFolder(name) {
  return decodeName(name)
    .replace(/\.(mkv|mp4|m4v|avi|mov|webm|mpg|mpeg|ts|m2ts)$/i, '')
    .replace(/\s*\[(?:Dual Audio|Multi Audio|Hindi Dubbed).*$/i, '')
    .replace(/\s*\((?:TV Series|TV Mini Series|TV Show).*$/i, '')
    .replace(/\s+(?:480p|720p|1080p|2160p|4K|BluRay|WEB-DL|WEBRip)\b.*$/i, '')
    .trim() || decodeName(name);
}

function yearFromName(name) {
  const value = String(name || '');
  // Prefer release-year metadata inside parentheses. This avoids treating a show
  // titled "1923 (TV Series 2022–2025)" as a 1923 release.
  const parenGroups = [...value.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
  for (const group of parenGroups) {
    const metadataYear = group.match(/\b((?:19|20)\d{2})\b/);
    if (metadataYear) return Number(metadataYear[1]);
  }
  const match = value.match(/\b((?:19|20)\d{2})\b/);
  return match ? Number(match[1]) : undefined;
}

function parseEpisode(name) {
  let match = name.match(/\bS(\d{1,2})\s*E(\d{1,3})\b/i);
  if (match) return { season: Number(match[1]), episode: Number(match[2]) };
  match = name.match(/\bSeason\s*(\d{1,2}).*?\bEpisode\s*(\d{1,3})\b/i);
  if (match) return { season: Number(match[1]), episode: Number(match[2]) };
  match = name.match(/\b(\d{1,2})x(\d{1,3})\b/i);
  if (match) return { season: Number(match[1]), episode: Number(match[2]) };
  return null;
}

function episodeTitle(name, fallback) {
  return decodeName(name)
    .replace(/\.(mkv|mp4|m4v|avi|mov|webm|mpg|mpeg|ts|m2ts)$/i, '')
    .replace(/\bS\d{1,2}\s*E\d{1,3}\b/i, '')
    .replace(/\b\d{1,2}x\d{1,3}\b/i, '')
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || fallback;
}

function stableId(type, url) {
  return `dhakaflix:${type}:${Buffer.from(url, 'utf8').toString('base64url')}`;
}
function decodeStableId(id) {
  const m = /^dhakaflix:(movie|series):([A-Za-z0-9_-]+)$/.exec(id || '');
  if (!m) return null;
  try { return { type: m[1], url: Buffer.from(m[2], 'base64url').toString('utf8') }; } catch { return null; }
}
function episodeId(url) {
  return `dhakaflix:episode:${Buffer.from(url, 'utf8').toString('base64url')}`;
}
function decodeEpisodeId(id) {
  const m = /^dhakaflix:episode:([A-Za-z0-9_-]+)$/.exec(id || '');
  if (!m) return null;
  try { return Buffer.from(m[1], 'base64url').toString('utf8'); } catch { return null; }
}

module.exports = {
  VIDEO_EXT, IMAGE_EXT, parseDirectory, titleFromFolder, yearFromName,
  parseEpisode, episodeTitle, stableId, decodeStableId, episodeId, decodeEpisodeId, decodeName
};
