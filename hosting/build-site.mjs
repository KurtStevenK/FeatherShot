#!/usr/bin/env node
/*
 * Builds the website that Firebase Hosting serves, from hosting/public into hosting/dist.
 *
 * hosting/public holds the English pages and every asset. This script copies all of it to
 * hosting/dist, then writes each page once per language at its own URL:
 *   English  /            /support      /privacy      /marketing      /linktree
 *   German   /de          /de/support   /de/privacy   /de/marketing   /de/linktree
 *   ...one folder per language in i18n.js.
 * The translations from /i18n/<code>.json are put into the HTML the same way i18n.js would
 * put them there in the browser, so search engines read every language without running scripts.
 * Every page gets its canonical URL and hreflang links to all its languages, and
 * sitemap.xml lists every page in every language.
 *
 * Run: node hosting/build-site.mjs   (Firebase runs it before each deploy, see firebase.json)
 * No dependencies.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPostPages } from './feed-pages.mjs';

const ORIGIN = 'https://feathershot.xyz';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'public');
const OUT = path.join(HERE, 'dist');

// Pages that exist in every language: source file -> English URL path.
const PAGES = [
  { file: 'index.html', path: '/' },
  { file: 'support/index.html', path: '/support' },
  { file: 'privacy/index.html', path: '/privacy' },
  { file: 'marketing/index.html', path: '/marketing' },
  { file: 'linktree/index.html', path: '/linktree' },
  { file: 'feed/index.html', path: '/feed' },
];
const PAGE_PATHS = new Set(PAGES.map((p) => p.path));

// The language list lives in i18n.js; read it from there so the two can never disagree.
function readLanguages() {
  const source = fs.readFileSync(path.join(SRC, 'i18n.js'), 'utf8');
  const block = source.match(/const LANGUAGES = \[([\s\S]*?)\];/);
  if (!block) throw new Error('LANGUAGES not found in i18n.js');
  const list = [...block[1].matchAll(/\{([^}]*)\}/g)].map(([, body]) => ({
    code: body.match(/code:\s*'([^']+)'/)[1],
    locale: body.match(/locale:\s*'([^']+)'/)[1],
    rtl: /rtl:\s*true/.test(body),
  }));
  if (list.length < 2 || list[0].code !== 'en') throw new Error('Unexpected LANGUAGES in i18n.js');
  return list;
}

// hreflang names the language only (the pages are the same for every country),
// except Serbian, which is written in Latin script here.
const hreflang = (lang) => (lang.code === 'sr' ? 'sr-Latn' : lang.code);

const urlPath = (lang, pagePath) =>
  lang.code === 'en' ? pagePath : `/${lang.code}${pagePath === '/' ? '' : pagePath}`;
const absUrl = (lang, pagePath) => ORIGIN + urlPath(lang, pagePath);

// ---- Minimal HTML handling: enough for our own, well-formed pages ----

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Unquoted values cannot contain quotes, = or < > (as in HTML), so each attribute matches one way only.
const TAG_RE = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s"'=\/<>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
const ATTR_RE = /([^\s"'=\/<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unescapeAttr = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const escapeXml = escapeAttr;

// Attributes keep their source text (already escaped); `null` means a boolean attribute.
function parseAttrs(text) {
  const attrs = [];
  for (const m of (text || '').matchAll(ATTR_RE)) {
    const value = m[2] ?? m[3] ?? m[4];
    attrs.push({ name: m[1].toLowerCase(), value: value === undefined ? null : value });
  }
  return attrs;
}

const getAttr = (attrs, name) => attrs.find((a) => a.name === name)?.value;

function setAttr(attrs, name, rawValue) {
  const found = attrs.find((a) => a.name === name);
  if (found) found.value = rawValue;
  else attrs.push({ name, value: rawValue });
}

const buildTag = (name, attrs, selfClose) =>
  `<${name}${attrs.map((a) => (a.value === null ? ` ${a.name}` : ` ${a.name}="${a.value}"`)).join('')}${selfClose ? ' /' : ''}>`;

// Rewrites every start tag through fn(name, attrs) -> attrs | string | undefined (unchanged).
function mapStartTags(html, fn) {
  return html.replace(TAG_RE, (whole, slash, name, attrText, selfClose) => {
    if (slash) return whole;
    const attrs = parseAttrs(attrText);
    const result = fn(name.toLowerCase(), attrs);
    if (result === undefined) return whole;
    if (typeof result === 'string') return result;
    return buildTag(name, result, selfClose);
  });
}

// Where the element whose start tag ends at `from` is closed: [start of end tag, end of end tag].
function findClose(html, name, from) {
  const re = new RegExp(TAG_RE.source, 'g');
  re.lastIndex = from;
  let depth = 1;
  for (let m; (m = re.exec(html)); ) {
    if (m[2].toLowerCase() !== name) continue;
    if (m[1]) depth--;
    else if (!m[4]) depth++;
    if (depth === 0) return [m.index, re.lastIndex];
  }
  throw new Error(`No closing </${name}>`);
}

// Like i18n.js render(): child elements in a translation get the attributes of the
// English child element with the same tag at the same position (href, class, id...).
function mergeChildAttrs(translation, englishInner) {
  const english = {};
  for (const m of englishInner.matchAll(TAG_RE)) {
    if (m[1]) continue;
    const name = m[2].toLowerCase();
    (english[name] ||= []).push(parseAttrs(m[3]));
  }
  const seen = {};
  return mapStartTags(translation, (name, attrs) => {
    seen[name] = (seen[name] ?? -1) + 1;
    const source = english[name]?.[seen[name]];
    if (!source) return undefined;
    for (const a of source) setAttr(attrs, a.name, a.value);
    return attrs;
  });
}

// Puts the texts of one language into a page: [data-i18n] contents and [data-i18n-*] attributes.
function translate(html, dict) {
  // Element contents. An element inside a translated element is replaced together with it,
  // as in the browser, where the outer one is rendered first.
  let out = '';
  let pos = 0;
  const re = new RegExp(TAG_RE.source, 'g');
  for (let m; (m = re.exec(html)); ) {
    if (m[1]) continue;
    const name = m[2].toLowerCase();
    const key = getAttr(parseAttrs(m[3]), 'data-i18n');
    if (key == null || VOID.has(name) || m[4]) continue;
    const innerStart = re.lastIndex;
    const [innerEnd, after] = findClose(html, name, innerStart);
    const text = dict[unescapeAttr(key)];
    if (typeof text === 'string') {
      out += html.slice(pos, innerStart) + mergeChildAttrs(text, html.slice(innerStart, innerEnd));
      pos = innerEnd;
    }
    re.lastIndex = after;
  }
  out += html.slice(pos);

  // Attributes.
  return mapStartTags(out, (name, attrs) => {
    let changed = false;
    for (const a of [...attrs]) {
      if (!a.name.startsWith('data-i18n-') || a.value === null) continue;
      const suffix = a.name.slice('data-i18n-'.length);
      const target = suffix === 'label' ? 'aria-label' : suffix;
      const text = dict[unescapeAttr(a.value)];
      if (typeof text !== 'string') continue;
      setAttr(attrs, target, escapeAttr(text));
      changed = true;
    }
    return changed ? attrs : undefined;
  });
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\/)/i;

// Fixes the URLs of a page for its language: relative asset URLs become absolute (the page now
// lives one folder deeper), and links to our pages go to the same language.
function rewriteUrls(html, lang, sourceDir) {
  return mapStartTags(html, (name, attrs) => {
    let changed = false;
    for (const a of attrs) {
      if (a.value === null || !['href', 'src'].includes(a.name)) continue;
      let value = unescapeAttr(a.value).trim();
      if (value && !EXTERNAL.test(value)) {
        value = path.posix.join(sourceDir, value);
        changed = true;
      }
      if (name === 'a' && a.name === 'href') {
        const m = value.match(/^(\/[^?#]*?)\/?([?#].*)?$/);
        const pagePath = m && m[1];
        if (pagePath && PAGE_PATHS.has(pagePath)) {
          value = urlPath(lang, pagePath) + (m[2] || '');
          changed = true;
        }
      }
      a.value = escapeAttr(value);
    }
    return changed ? attrs : undefined;
  });
}

function setHead(html, lang, page, langs) {
  const meta = (attr, key) => new RegExp(`<meta\\s[^>]*${attr}="${key}"[^>]*>\\s*`, 'gi');
  html = html.replace(/<link\s[^>]*rel="(?:canonical|alternate)"[^>]*>\s*/gi, '');
  html = html.replace(meta('property', 'og:url'), '').replace(meta('property', 'og:locale'), '');

  // Shared titles and descriptions follow the page's language.
  if (lang.code !== 'en') {
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1].trim();
    const desc = html.match(/<meta\s[^>]*name="description"[^>]*>/i);
    const description = desc && getAttr(parseAttrs(desc[0].slice(5, -1)), 'content');
    html = mapStartTags(html, (name, attrs) => {
      if (name !== 'meta') return undefined;
      const key = getAttr(attrs, 'property') || getAttr(attrs, 'name');
      if (title && (key === 'og:title' || key === 'twitter:title')) setAttr(attrs, 'content', title.replace(/"/g, '&quot;'));
      else if (description && (key === 'og:description' || key === 'twitter:description')) setAttr(attrs, 'content', description);
      else return undefined;
      return attrs;
    });
  }

  const tags = [
    `<link rel="canonical" href="${absUrl(lang, page.path)}">`,
    ...langs.map((l) => `<link rel="alternate" hreflang="${hreflang(l)}" href="${absUrl(l, page.path)}">`),
    `<link rel="alternate" hreflang="x-default" href="${absUrl(langs[0], page.path)}">`,
    `<meta property="og:url" content="${absUrl(lang, page.path)}">`,
    `<meta property="og:locale" content="${lang.locale.replace(/-/g, '_')}">`,
  ];
  html = html.replace(/(\s*)<\/head>/i, (m, space) => `\n  ${tags.join('\n  ')}${space}</head>`);

  // The page's language for the browser and for i18n.js (data-fs-lang).
  return html.replace(/<html\b[^>]*>/i, (tag) => {
    const attrs = parseAttrs(tag.slice(5, -1)).filter((a) => !['lang', 'dir', 'data-fs-lang'].includes(a.name));
    attrs.push({ name: 'lang', value: lang.locale }, { name: 'dir', value: lang.rtl ? 'rtl' : 'ltr' }, { name: 'data-fs-lang', value: lang.code });
    return buildTag('html', attrs);
  });
}

// When a file last changed in git (ISO date), for <lastmod>. Undefined outside a git checkout.
const gitDates = new Map();
function gitDate(file) {
  if (!gitDates.has(file)) {
    let date;
    try {
      date = execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: HERE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
    } catch {
      date = undefined;
    }
    gitDates.set(file, date);
  }
  return gitDates.get(file);
}

function sitemap(langs, postPages = []) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">'];
  const alternates = (page) =>
    [...langs.map((l) => [hreflang(l), absUrl(l, page.path)]), ['x-default', absUrl(langs[0], page.path)]]
      .map(([code, href]) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${escapeXml(href)}"/>`);
  for (const page of PAGES) {
    for (const lang of langs) {
      const dates = [gitDate(path.join(SRC, page.file)), gitDate(path.join(SRC, 'i18n', `${lang.code}.json`))].filter(Boolean).sort();
      lines.push('  <url>', `    <loc>${escapeXml(absUrl(lang, page.path))}</loc>`);
      if (dates.length) lines.push(`    <lastmod>${dates[dates.length - 1]}</lastmod>`);
      lines.push(...alternates(page), '  </url>');
    }
  }
  // One page per feed post (feed-pages.mjs), in the language it was written in; videos with
  // Google's video sitemap entry.
  for (const entry of postPages) {
    lines.push('  <url>', `    <loc>${escapeXml(entry.loc)}</loc>`, `    <lastmod>${entry.lastmod}</lastmod>`);
    if (entry.video) {
      const v = entry.video;
      lines.push(
        '    <video:video>',
        `      <video:thumbnail_loc>${escapeXml(v.thumbnail)}</video:thumbnail_loc>`,
        `      <video:title>${escapeXml(v.title.slice(0, 100))}</video:title>`,
        `      <video:description>${escapeXml(v.description.slice(0, 2048))}</video:description>`,
        `      <video:player_loc>${escapeXml(v.player)}</video:player_loc>`,
        `      <video:publication_date>${escapeXml(v.date)}</video:publication_date>`,
        '      <video:family_friendly>yes</video:family_friendly>',
        '    </video:video>',
      );
    }
    lines.push('  </url>');
  }
  lines.push('</urlset>', '');
  return lines.join('\n');
}

function main() {
  const langs = readLanguages();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.cpSync(SRC, OUT, { recursive: true });

  for (const lang of langs) {
    if (lang.code !== 'en' && fs.existsSync(path.join(SRC, lang.code))) {
      throw new Error(`hosting/public/${lang.code} exists and would clash with the ${lang.code} pages`);
    }
  }

  let count = 0;
  for (const lang of langs) {
    // As in the browser, a text missing from the language file keeps the English of the HTML.
    const dict = JSON.parse(fs.readFileSync(path.join(SRC, 'i18n', `${lang.code}.json`), 'utf8'));
    for (const page of PAGES) {
      const source = fs.readFileSync(path.join(SRC, page.file), 'utf8');
      const sourceDir = '/' + path.posix.dirname(page.file).replace(/^\.$/, '');
      let html = translate(source, dict);
      html = rewriteUrls(html, lang, sourceDir);
      html = setHead(html, lang, page, langs);
      const target = lang.code === 'en' ? path.join(OUT, page.file) : path.join(OUT, lang.code, page.file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, html);
      count++;
    }
  }

  const postPages = buildPostPages({ src: SRC, out: OUT, origin: ORIGIN });
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap(langs, postPages));
  console.log(`Built ${count} pages in ${langs.length} languages, ${postPages.length} feed post pages (${postPages.filter((p) => p.video).length} videos) and sitemap.xml with ${PAGES.length * langs.length + postPages.length} URLs into ${path.relative(process.cwd(), OUT) || OUT}`);
}

main();
