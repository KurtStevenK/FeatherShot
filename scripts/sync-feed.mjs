#!/usr/bin/env node
/*
 * Builds the website's social feed (feathershot.xyz/feed) from our channels.
 *
 *   YouTube    every Short and video (channel RSS for the newest, the channel's Shorts tab for
 *              the rest, with the date from each video's page) and every community post
 *              (text, pictures, polls and quizzes) from the channel's Posts tab
 *   Pinterest  public RSS of the profile
 *   GitHub     public releases of the repository
 *   Facebook   the page's posts, and
 *   Instagram  the account's posts, through Meta's official Graph API. Only when these are set:
 *                META_ACCESS_TOKEN   a long-lived Page access token (never written to any file)
 *                FB_PAGE_ID          the Facebook page id (61597010128777)
 *                IG_USER_ID          the Instagram business account id linked to that page
 *              See docs/website.md, "Feed", for how to get them.
 *   TikTok, LinkedIn, X ... and any post you want to add by hand: hosting/public/feed/manual.json.
 *
 * Writes hosting/public/feed/posts.json and saves every picture to hosting/public/feed/media/,
 * so visitors load nothing from the social networks. Every post gets a "page" path
 * (/feed/<platform>/<id>, GitHub releases /feed/github/v1-3-52); hosting/build-site.mjs writes a
 * page there for each post.
 * The sources only show the newest posts, so posts already in posts.json are kept: the feed
 * grows with every run. A source that cannot be reached keeps its old posts.
 *
 * Run: node scripts/sync-feed.mjs     (no dependencies; Node 18+)
 *      node scripts/sync-feed.mjs --offline   (only re-applies manual.json, no network)
 * It never fails the deploy: network errors are printed as warnings.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FEED_DIR = path.join(ROOT, 'hosting/public/feed');
const MEDIA_DIR = path.join(FEED_DIR, 'media');
const POSTS_FILE = path.join(FEED_DIR, 'posts.json');
const MANUAL_FILE = path.join(FEED_DIR, 'manual.json');
const OFFLINE = process.argv.includes('--offline');

const SOURCES = {
  youtubeChannelId: 'UCDmmEKVaExrW5rD0vLxTXLg', // youtube.com/@FeatherShotApp
  youtubeHandle: 'FeatherShotApp',
  pinterestUser: 'FeatherShotApp',
  githubRepo: 'KurtStevenK/FeatherShot',
  graphApi: 'https://graph.facebook.com/v21.0',
};

// The platforms the page knows (feed.js has the names, colours and icons).
const PLATFORMS = new Set(['youtube', 'instagram', 'tiktok', 'facebook', 'linkedin', 'pinterest', 'x', 'reddit', 'producthunt', 'github']);

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
// YouTube shows a consent page instead of the channel without these (the choice "reject all").
const YT_HEADERS = { 'Accept-Language': 'en', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const warn = (msg) => console.warn(`  ! ${msg}`);

async function get(url, as = 'text', headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : '*/*', ...headers },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url.replace(/access_token=[^&]+/, 'access_token=…')}`);
  if (as === 'json') return res.json();
  if (as === 'buffer') return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || '' };
  return res.text();
}

// ---- Text helpers ----

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) =>
  String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? m);
const stripHtml = (s) => decode(String(s ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (xml, name) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1];
const attr = (xml, name, a) => xml.match(new RegExp(`<${name}\\s[^>]*${a}="([^"]*)"`))?.[1];
const runs = (t) => (t?.runs || []).map((r) => r.text).join('') || t?.simpleText || '';

function clip(text, max = 2000) {
  const t = String(text ?? '').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40)).trimEnd() + '…';
}

// A title for posts that have none: the first line of the text.
const firstLine = (text, max = 90) => clip(String(text ?? '').split('\n').find((l) => l.trim()) || '', max).replace(/[.:]\s*$/, '');

// Removes HTML comments. Repeated until no "<!--" is left, so that removing one
// comment cannot put a new one together; an opener without an end loses only its marker.
function stripComments(text) {
  let s = String(text ?? '');
  for (let a = s.indexOf('<!--'); a !== -1; a = s.indexOf('<!--')) {
    const b = s.indexOf('-->', a + 4);
    s = s.slice(0, a) + s.slice(b === -1 ? a + 4 : b + 3);
  }
  return s;
}

// Markdown release notes to a short plain text.
function markdownToText(md) {
  return stripComments(md)
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .filter((l) => !/^\s*(\||#{1,6}\s*(what's changed|downloads?|assets|checksums|virustotal|sha-?256)|\**full changelog|release files were submitted to virustotal|results may change on virustotal|sha256|https?:\/\/\S+$)/i.test(l))
    .join('\n')
    .replace(/\s+by @[\w-]+ in https?:\/\/\S+/g, '')
    .replace(/\s+in https?:\/\/github\.com\/\S+\/pull\/\d+/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/(^|[^\w])_{1,2}([^_\n]+?)_{1,2}(?=[^\w]|$)/g, '$1$2')
    .replace(/[*`>]/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

// "17 hours ago" -> the time that many hours before now.
function fromRelative(text, now = Date.now()) {
  const m = String(text).match(/(\d+)\s*(second|minute|hour|day|week|month|year)/i);
  if (!m) return new Date(now).toISOString();
  const unit = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000 }[m[2].toLowerCase()];
  return new Date(now - Number(m[1]) * unit * 1000).toISOString();
}

// ---- YouTube ----

function ytInitialData(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('ytInitialData not found (consent page?)');
  return JSON.parse(m[1]);
}

function findAll(node, key, out = []) {
  if (node && typeof node === 'object') {
    if (node[key]) out.push(node[key]);
    for (const v of Object.values(node)) findAll(v, key, out);
  }
  return out;
}

const largest = (thumbs) => (thumbs || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url;
const absUrl = (u) => (u && u.startsWith('//') ? `https:${u}` : u);

function youtubeVideo(id, fields) {
  return {
    id: `youtube:${id}`,
    platform: 'youtube',
    videoId: id,
    page: `/feed/youtube/${id}`,
    imageSource: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    ...fields,
  };
}

async function youtube(known) {
  const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${SOURCES.youtubeChannelId}`, 'text', YT_HEADERS);
  const posts = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const id = tag(e, 'yt:videoId');
    const url = attr(e, 'link', 'href') || `https://www.youtube.com/watch?v=${id}`;
    return youtubeVideo(id, {
      kind: url.includes('/shorts/') ? 'short' : 'video',
      date: tag(e, 'published'),
      title: decode(tag(e, 'title')).replace(/\s*#shorts\b/i, '').trim(),
      text: clip(decode(tag(e, 'media:description'))),
      url,
    });
  });

  // The RSS lists only the 15 newest. The Shorts and Videos tabs list the rest; their dates come
  // from each video's own page, once (later runs find them in posts.json).
  const seen = new Set(posts.map((p) => p.videoId));
  for (const [tab, kind] of [['shorts', 'short'], ['videos', 'video']]) {
    let ids = [];
    try {
      const data = ytInitialData(await get(`https://www.youtube.com/@${SOURCES.youtubeHandle}/${tab}`, 'text', YT_HEADERS));
      ids = [
        ...findAll(data, 'reelWatchEndpoint').map((r) => r.videoId),
        ...findAll(data, 'videoRenderer').map((v) => v.videoId),
      ].filter(Boolean);
    } catch (e) {
      warn(`YouTube ${tab} tab: ${e.message}`);
    }
    for (const id of new Set(ids)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const old = known.get(`youtube:${id}`);
      if (old) {
        posts.push(old);
        continue;
      }
      try {
        const html = await get(`https://www.youtube.com/${kind === 'short' ? 'shorts/' : 'watch?v='}${id}`, 'text', YT_HEADERS);
        const date = html.match(/itemprop="datePublished" content="([^"]+)"/)?.[1] || html.match(/"publishDate":"([^"]+)"/)?.[1];
        const title = decode(html.match(/<meta name="title" content="([^"]*)"/)?.[1] || html.match(/<title>([^<]*)<\/title>/)?.[1] || '').replace(/\s*-\s*YouTube$/, '');
        let text = '';
        const desc = html.match(/"shortDescription":("(?:[^"\\]|\\.)*")/)?.[1];
        if (desc) text = JSON.parse(desc);
        const isShort = kind === 'short' || /"isShortsEligible":true|\/shorts\//.test(html.slice(0, 4000));
        posts.push(youtubeVideo(id, {
          kind: isShort ? 'short' : 'video',
          date: date ? new Date(date).toISOString() : undefined,
          title: title.replace(/\s*#shorts\b/i, '').trim(),
          text: clip(text),
          url: isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        }));
      } catch (e) {
        warn(`YouTube video ${id}: ${e.message}`);
      }
    }
  }
  return posts;
}

// Community posts: text, pictures, polls, quizzes and shared videos. YouTube shows only how long
// ago a post was made, so the date is worked out once and then kept in posts.json.
async function youtubeCommunity(known) {
  const data = ytInitialData(await get(`https://www.youtube.com/@${SOURCES.youtubeHandle}/posts`, 'text', YT_HEADERS));
  return findAll(data, 'backstagePostRenderer').map((p) => {
    const id = `youtube-community:${p.postId}`;
    const att = p.backstageAttachment || {};
    const text = runs(p.contentText);
    const post = {
      id,
      platform: 'youtube',
      kind: 'post',
      community: true,
      date: known.get(id)?.date || fromRelative(runs(p.publishedTimeText)),
      title: firstLine(text),
      text: clip(text),
      url: `https://www.youtube.com/post/${p.postId}`,
      page: `/feed/youtube/community/${p.postId}`,
    };
    if (att.pollRenderer || att.quizRenderer) {
      const r = att.pollRenderer || att.quizRenderer;
      post.kind = att.quizRenderer ? 'quiz' : 'poll';
      post.poll = (r.choices || []).map((c) => runs(c.text)).filter(Boolean);
      const total = runs(r.totalVotes);
      if (total) post.votes = total;
    }
    const images = att.postMultiImageRenderer
      ? att.postMultiImageRenderer.images.map((i) => largest(i.backstageImageRenderer?.image?.thumbnails))
      : att.backstageImageRenderer
        ? [largest(att.backstageImageRenderer.image?.thumbnails)]
        : [];
    if (images.filter(Boolean).length) {
      post.kind = images.length > 1 ? 'carousel' : 'image';
      post.imageSources = images.filter(Boolean).map(absUrl);
    }
    if (att.videoRenderer?.videoId) {
      post.videoId = att.videoRenderer.videoId;
      post.videoTitle = runs(att.videoRenderer.title).replace(/\s*#shorts\b/i, '').trim();
      post.imageSource = `https://i.ytimg.com/vi/${post.videoId}/hqdefault.jpg`;
    }
    return post;
  });
}

// ---- Pinterest and GitHub ----

async function pinterest() {
  const xml = await get(`https://www.pinterest.com/${SOURCES.pinterestUser}/feed.rss`);
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const url = decode(tag(item, 'link')).trim();
    const pin = url.match(/\/pin\/(\d+)/)?.[1] || url;
    const rawDesc = decode(tag(item, 'description'));
    const img = rawDesc.match(/<img[^>]+src="([^"]+)"/)?.[1];
    const text = clip(stripHtml(rawDesc) || decode(tag(item, 'title')));
    return {
      id: `pinterest:${pin}`,
      platform: 'pinterest',
      kind: 'pin',
      date: new Date(decode(tag(item, 'pubDate'))).toISOString(),
      title: firstLine(text),
      text,
      url,
      page: /^\d+$/.test(pin) ? `/feed/pinterest/${pin}` : undefined,
      // 236x is the RSS thumbnail; 564x is the same picture at a size that looks sharp in a card.
      imageSource: img ? img.replace('/236x/', '/564x/') : undefined,
    };
  });
}

// CHANGELOG.md has a written entry for every version ("## [1.3.52] - 2026-12-13"); many GitHub
// releases have no notes of their own, so the feed and each release's page use this entry first.
function changelogEntries() {
  const file = path.join(ROOT, 'CHANGELOG.md');
  if (!fs.existsSync(file)) return new Map();
  const entries = new Map();
  for (const part of fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split(/^## /m).slice(1)) {
    const m = part.match(/^\[([^\]]+)\]/);
    if (m) entries.set(m[1], part.slice(part.indexOf('\n') + 1));
  }
  return entries;
}

async function github() {
  const changelog = changelogEntries();
  const releases = await get(`https://api.github.com/repos/${SOURCES.githubRepo}/releases?per_page=100`, 'json');
  return releases
    .filter((r) => !r.draft && !r.prerelease && r.published_at)
    .map((r) => ({
      id: `github:${r.tag_name}`,
      platform: 'github',
      kind: 'release',
      date: r.published_at,
      title: r.name || r.tag_name,
      // The feed card shows the first lines; the release's own page (/feed/github/v1-3-52) all of it.
      text: clip(markdownToText(changelog.get(r.tag_name.replace(/^v/, ''))) || markdownToText(r.body), 1500),
      url: r.html_url,
      tag: r.tag_name,
      page: `/feed/github/${safeName(r.tag_name)}`,
    }));
}

// ---- Facebook and Instagram (Meta Graph API, our own page and account) ----

async function facebook() {
  const { META_ACCESS_TOKEN: token, FB_PAGE_ID: page } = process.env;
  if (!token || !page) return null;
  const json = await get(`${SOURCES.graphApi}/${page}/posts?fields=id,message,created_time,permalink_url,full_picture&limit=100&access_token=${encodeURIComponent(token)}`, 'json');
  return (json.data || []).map((p) => {
    const id = p.id.split('_').pop();
    return {
      id: `facebook:${id}`,
      platform: 'facebook',
      kind: 'post',
      date: new Date(p.created_time).toISOString(),
      title: firstLine(p.message),
      text: clip(p.message),
      url: p.permalink_url,
      page: `/feed/facebook/${id}`,
      imageSource: p.full_picture,
    };
  });
}

async function instagram() {
  const { META_ACCESS_TOKEN: token, IG_USER_ID: user } = process.env;
  if (!token || !user) return null;
  const json = await get(`${SOURCES.graphApi}/${user}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=100&access_token=${encodeURIComponent(token)}`, 'json');
  return (json.data || []).map((m) => {
    const code = m.permalink?.match(/\/(?:p|reel|tv)\/([^/]+)/)?.[1] || m.id;
    return {
      id: `instagram:${code}`,
      platform: 'instagram',
      kind: m.media_type === 'VIDEO' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : 'post',
      date: new Date(m.timestamp).toISOString(),
      title: firstLine(m.caption),
      text: clip(m.caption),
      url: m.permalink,
      page: `/feed/instagram/${code}`,
      imageSource: m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url,
    };
  });
}

// ---- Posts added by hand ----

// TikTok: the video id holds its upload time (the top 32 bits are Unix seconds).
const tiktokDate = (id) => {
  try {
    return new Date(Number(BigInt(id) >> 32n) * 1000).toISOString();
  } catch {
    return undefined;
  }
};

async function enrichManual(entry) {
  const out = { ...entry };
  if (out.platform === 'tiktok' && out.url) {
    const vid = out.url.match(/\/video\/(\d+)/)?.[1];
    if (vid) {
      out.id ||= `tiktok:${vid}`;
      out.date ||= tiktokDate(vid);
      out.page ||= `/feed/tiktok/${vid}`;
      out.kind ||= 'video';
    }
    if (!OFFLINE && (!out.text || !out.image)) {
      try {
        const o = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(out.url)}`, 'json');
        out.text ||= clip(o.title);
        if (!out.image && o.thumbnail_url) out.imageSource = o.thumbnail_url;
      } catch (e) {
        warn(`TikTok oEmbed: ${e.message}`);
      }
    }
  }
  return out;
}

// ---- Pictures: saved next to the page, so the feed loads nothing from the networks ----

function extFor(type, url) {
  if (/png/.test(type)) return 'png';
  if (/webp/.test(type)) return 'webp';
  if (/gif/.test(type)) return 'gif';
  if (/jpe?g/.test(type)) return 'jpg';
  return (url.match(/\.(jpe?g|png|webp|gif)(?:[?#]|$)/i)?.[1] || 'jpg').toLowerCase().replace('jpeg', 'jpg');
}

const safeName = (id) => id.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();

async function savePicture(base, source) {
  const existing = fs.existsSync(MEDIA_DIR) && fs.readdirSync(MEDIA_DIR).find((f) => f.replace(/\.\w+$/, '') === base);
  if (existing) return `/feed/media/${existing}`;
  if (OFFLINE || !source) return undefined;
  try {
    const { buf, type } = await get(source, 'buffer');
    if (!/^image\//.test(type) || buf.length < 200) throw new Error(`not an image (${type})`);
    const file = `${base}.${extFor(type, source)}`;
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.writeFileSync(path.join(MEDIA_DIR, file), buf);
    return `/feed/media/${file}`;
  } catch (e) {
    warn(`picture ${base}: ${e.message}`);
    return undefined;
  }
}

async function savePictures(post) {
  const base = safeName(post.id);
  if (post.imageSource) post.image = (await savePicture(base, post.imageSource)) || post.image;
  if (post.imageSources?.length) {
    const images = [];
    for (const [i, src] of post.imageSources.entries()) {
      const saved = await savePicture(i ? `${base}-${i + 1}` : base, src);
      if (saved) images.push(saved);
    }
    if (images.length) {
      post.image = images[0];
      if (images.length > 1) post.images = images;
    }
  }
  delete post.imageSource;
  delete post.imageSources;
}

// ---- Main ----

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const previous = readJson(POSTS_FILE, { posts: [] }).posts || [];
  const known = new Map(previous.map((p) => [p.id, p]));
  const byId = new Map(previous.filter((p) => p.source !== 'manual').map((p) => [p.id, p]));

  const sources = {
    youtube: () => youtube(known),
    'youtube community': () => youtubeCommunity(known),
    pinterest,
    github,
    facebook,
    instagram,
  };
  for (const [name, fn] of Object.entries(sources)) {
    if (OFFLINE) break;
    try {
      const posts = await fn();
      if (posts === null) {
        console.log(`  ${name}: skipped (no access token set)`);
        continue;
      }
      for (const p of posts) {
        if (!p.date || Number.isNaN(Date.parse(p.date))) continue;
        const old = byId.get(p.id);
        if (old?.image && !p.image) p.image = old.image;
        if (old?.images && !p.images) p.images = old.images;
        byId.set(p.id, p);
      }
      console.log(`  ${name}: ${posts.length} posts`);
    } catch (e) {
      warn(`${name}: ${e.message} (keeping the posts we already have)`);
    }
  }

  const manual = readJson(MANUAL_FILE, { posts: [] }).posts || [];
  for (const raw of manual) {
    if (!raw || !raw.url || !PLATFORMS.has(raw.platform)) {
      warn(`manual.json: skipped an entry without url or with an unknown platform (${raw?.platform})`);
      continue;
    }
    const p = await enrichManual(raw);
    const key = p.url.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    p.id ||= `${p.platform}:${key}`;
    p.page ||= `/feed/${p.platform}/${safeName(key.split('/').pop() || key)}`;
    if (!p.date || Number.isNaN(Date.parse(p.date))) {
      warn(`manual.json: ${p.id} has no valid "date" (YYYY-MM-DD), skipped`);
      continue;
    }
    p.date = new Date(p.date).toISOString();
    p.title ||= firstLine(p.text);
    if (p.image && /^https?:/.test(p.image)) {
      p.imageSource = p.image;
      delete p.image;
    }
    p.source = 'manual';
    byId.set(p.id, p);
  }

  const posts = [...byId.values()];
  for (const p of posts) await savePictures(p);
  for (const p of posts) {
    for (const k of Object.keys(p)) if (p[k] === undefined || p[k] === '') delete p[k];
  }
  posts.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const counts = {};
  for (const p of posts) counts[p.platform] = (counts[p.platform] || 0) + 1;

  fs.mkdirSync(FEED_DIR, { recursive: true });
  fs.writeFileSync(POSTS_FILE, JSON.stringify({ updated: new Date().toISOString(), counts, posts }, null, 2) + '\n');
  console.log(`Feed: ${posts.length} posts (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}) -> ${path.relative(ROOT, POSTS_FILE)}`);
}

main().catch((e) => {
  // Never stop a deploy because of the feed.
  warn(`feed sync failed: ${e.stack || e.message}`);
});
