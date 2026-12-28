/*
 * One page for every post in the feed:
 *   /feed/youtube/<videoId>                 every Short and video, with the player
 *   /feed/youtube/community/<postId>        community posts: text, pictures, polls, quizzes
 *   /feed/pinterest/<pinId>, /feed/instagram/<code>, /feed/facebook/<id>, /feed/tiktok/<id>
 *   /feed/github/<tag>                      every release, with its notes (v1.3.52 as v1-3-52)
 * Used by build-site.mjs. The pages take their nav and footer from feed/index.html. The post's own
 * text stays in the language it was written in, so each post has one URL; i18n.js translates the
 * menus and labels in the browser. Each page carries structured data (VideoObject or
 * SocialMediaPosting) and is listed in sitemap.xml, videos with a <video:video> entry.
 */
import fs from 'node:fs';
import path from 'node:path';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// The networks' names, colours and icons come from feed.js, so there is one list.
function readPlatforms(src) {
  const js = fs.readFileSync(path.join(src, 'feed.js'), 'utf8');
  const block = js.match(/const PLATFORMS = (\{[\s\S]*?\n {2}\});/);
  if (!block) throw new Error('PLATFORMS not found in feed.js');
  return Function(`"use strict"; return (${block[1]});`)();
}

const KIND = {
  short: ['feed.kind.short', 'Short'],
  video: ['feed.kind.video', 'Video'],
  pin: ['feed.kind.pin', 'Pin'],
  reel: ['feed.kind.reel', 'Reel'],
  poll: ['feed.kind.poll', 'Poll'],
  quiz: ['feed.kind.quiz', 'Quiz'],
  carousel: ['feed.kind.carousel', 'Carousel'],
  image: ['feed.kind.image', 'Image'],
  post: ['feed.kind.post', 'Post'],
  release: ['feed.kind.release', 'Release'],
};

function linkify(text) {
  return esc(text)
    .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>')
    .replace(/(^|[\s(])((?:www\.)?feathershot\.xyz)(?=[\s.,)!?]|$)/gm, '$1<a href="https://feathershot.xyz/">$2</a>')
    .replace(/\n/g, '<br>');
}

const englishDate = (iso) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

function postTitle(post, platform) {
  // A release named only by its version ("v1.3.52") reads "FeatherShot v1.3.52".
  if (post.kind === 'release' && /^v?\d[\w.-]*$/.test(post.title || '')) return `FeatherShot ${post.title}`;
  return post.title || post.videoTitle || `${platform.name} ${KIND[post.kind]?.[1] || 'post'}`;
}

function description(post) {
  const text = String(post.text || post.title || '').replace(/\s+/g, ' ').trim();
  return text.length > 200 ? text.slice(0, 197).replace(/\s+\S*$/, '') + '…' : text;
}

function structuredData(post, platform, origin, pageUrl) {
  const image = post.image ? origin + post.image : `${origin}/icon_1024.png`;
  const author = { '@type': 'Organization', name: 'FeatherShot', url: `${origin}/` };
  if (post.videoId && !post.community) {
    return {
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: postTitle(post, platform),
      description: description(post) || postTitle(post, platform),
      thumbnailUrl: [image, `https://i.ytimg.com/vi/${post.videoId}/hqdefault.jpg`],
      uploadDate: post.date,
      embedUrl: `https://www.youtube-nocookie.com/embed/${post.videoId}`,
      contentUrl: post.url,
      url: pageUrl,
      publisher: author,
    };
  }
  if (post.kind === 'release') {
    return {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: postTitle(post, platform),
      articleBody: post.text || '',
      datePublished: post.date,
      image,
      url: pageUrl,
      about: { '@type': 'SoftwareApplication', name: 'FeatherShot', softwareVersion: String(post.tag || post.title).replace(/^v/, ''), applicationCategory: 'MultimediaApplication', url: `${origin}/` },
      sharedContent: { '@type': 'WebPage', url: post.url },
      author,
    };
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    headline: postTitle(post, platform),
    articleBody: post.text || '',
    datePublished: post.date,
    image,
    url: pageUrl,
    sharedContent: { '@type': 'WebPage', url: post.url },
    author,
  };
}

function mediaHtml(post, title) {
  if (post.kind === 'release') {
    return `<a class="feed-media is-release" href="${esc(post.url)}" target="_blank" rel="noopener" aria-label="${esc(title)} on GitHub">
          <span class="feed-release-tag">${esc(post.tag || post.title)}</span>
        </a>`;
  }
  if (post.videoId && post.image) {
    const tall = post.kind === 'short' || post.community;
    const watch = tall ? `https://www.youtube.com/shorts/${post.videoId}` : `https://www.youtube.com/watch?v=${post.videoId}`;
    return `<a class="feed-media${tall ? ' is-tall' : ''}" href="${esc(watch)}" target="_blank" rel="noopener" data-video-id="${esc(post.videoId)}" aria-label="Play video: ${esc(post.videoTitle || title)}" style="--bg:url('${esc(post.image)}')">
          <img src="${esc(post.image)}" alt="${esc(post.videoTitle || title)}" width="480" height="360">
          <span class="feed-play"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></span>
        </a>`;
  }
  const images = post.images || (post.image ? [post.image] : []);
  if (!images.length) return '';
  const tall = post.kind === 'reel' || post.platform === 'tiktok';
  return images
    .map((src, i) => `<a class="feed-media${tall ? ' is-tall' : ''}${post.platform === 'pinterest' ? ' is-pin' : ''}" href="${esc(post.url)}" target="_blank" rel="noopener" style="--bg:url('${esc(src)}')">
          <img src="${esc(src)}" alt="${esc(images.length > 1 ? `${title} (${i + 1}/${images.length})` : title)}"${i ? ' loading="lazy"' : ''}>
        </a>`)
    .join('\n        ');
}

function pollHtml(post) {
  if (!post.poll?.length) return '';
  const note = post.kind === 'quiz' ? ['feed.quizNote', 'Answer the quiz on YouTube.'] : ['feed.pollNote', 'Vote on YouTube.'];
  return `<ul class="feed-poll">${post.poll.map((c) => `<li><a href="${esc(post.url)}" target="_blank" rel="noopener">${esc(c)}</a></li>`).join('')}</ul>
          <p class="feed-poll-note" data-i18n="${note[0]}">${note[1]}</p>`;
}

function article(post, platform) {
  const title = postTitle(post, platform);
  const [kindKey, kindText] = KIND[post.kind] || KIND.post;
  const kind = `${post.community ? '<span data-i18n="feed.kind.community">Community</span> · ' : ''}<span data-i18n="${kindKey}">${kindText}</span>`;
  const body = post.title && !/…$/.test(post.title) && post.text?.startsWith(post.title) ? post.text.slice(post.title.length).replace(/^[.:!?]?\s*/, '') : post.text || '';
  return `<article class="feed-card post-card feed-${post.platform}" style="--brand:${platform.color}">
        <header class="feed-card-head">
          <span class="feed-chip" title="${esc(platform.name)}"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${platform.icon}</svg></span>
          <span class="feed-meta">
            <strong>${esc(platform.name)}</strong>
            <span class="feed-kind">${kind}</span>
          </span>
          <time datetime="${esc(post.date)}" data-local-date>${esc(englishDate(post.date))}</time>
        </header>
        ${mediaHtml(post, title)}
        <div class="feed-body">
          <h1>${esc(title)}</h1>
          ${body ? `<p class="feed-text post-text">${linkify(body)}</p>` : ''}
          ${pollHtml(post)}
          <div class="feed-links">
            <a class="btn btn-primary post-open" href="${esc(post.url)}" target="_blank" rel="noopener"><span data-i18n="feed.open" data-vars="${esc(JSON.stringify({ platform: platform.name }))}">Open on ${esc(platform.name)}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>
            </a>
            <a class="feed-details" href="/feed#${esc(post.platform)}" data-i18n="feed.allFrom" data-vars="${esc(JSON.stringify({ platform: platform.name }))}">All posts from ${esc(platform.name)}</a>
          </div>
        </div>
      </article>`;
}

/*
 * Writes the pages into `out` and returns their sitemap entries.
 * shell: the source of feed/index.html (English).
 */
export function buildPostPages({ src, out, origin }) {
  const platforms = readPlatforms(src);
  const shell = fs.readFileSync(path.join(src, 'feed', 'index.html'), 'utf8');
  const posts = JSON.parse(fs.readFileSync(path.join(src, 'feed', 'posts.json'), 'utf8')).posts || [];
  const entries = [];
  const seen = new Set();

  for (const post of posts) {
    if (!post.page || !/^\/feed\/[a-z]+(?:\/community)?\/[\w-]+$/.test(post.page) || seen.has(post.page)) continue;
    const platform = platforms[post.platform];
    if (!platform) continue;
    seen.add(post.page);
    const pageUrl = origin + post.page;
    const title = postTitle(post, platform);
    const desc = description(post) || title;
    const image = post.image ? origin + post.image : `${origin}/icon_1024.png`;
    const isVideo = Boolean(post.videoId && !post.community);

    let html = shell;
    // Head: this post's title, description, canonical URL, picture and structured data.
    html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/, `<title>${esc(title)} — FeatherShot on ${esc(platform.name)}</title>`);
    html = html.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}">`);
    html = html.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(pageUrl)}">`);
    html = html.replace(/<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${isVideo ? 'video.other' : 'article'}">`);
    html = html.replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(pageUrl)}">`);
    html = html.replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`);
    html = html.replace(/<meta property="og:description"\s+content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`);
    html = html.replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(image)}">`);
    html = html.replace(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(title)}">`);
    html = html.replace(/<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(desc)}">`);
    html = html.replace(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(image)}">`);
    const ld = JSON.stringify(structuredData(post, platform, origin, pageUrl)).replace(/</g, '\\u003c');
    html = html.replace(/(\s*)<\/head>/, `\n  <script type="application/ld+json">${ld}</script>$1</head>`);
    html = html.replace('<body class="feed-page">', '<body class="feed-page post-page">');
    html = html.replace(/ aria-current="page"/, '');

    // Body: the post instead of the feed, then three more posts.
    const main = `<main class="post-main">
    <div class="container feed-container">
      <a class="post-back" href="/feed"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg><span data-i18n="feed.back">All posts</span></a>

      ${article(post, platform)}

      <section class="post-more">
        <h2 data-i18n="feed.moreTitle">More from our channels</h2>
        <ol class="feed-list" data-feed="teaser" data-count="2" data-exclude="${esc(post.id)}"></ol>
      </section>
    </div>
  </main>`;
    html = html.replace(/<header class="feed-hero">[\s\S]*?<\/main>/, main);

    const file = path.join(out, ...post.page.split('/').filter(Boolean), 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);

    entries.push({
      loc: pageUrl,
      lastmod: post.date.slice(0, 10),
      video: isVideo
        ? {
            thumbnail: image,
            title,
            description: desc || title,
            player: `https://www.youtube-nocookie.com/embed/${post.videoId}`,
            date: post.date,
          }
        : null,
    });
  }
  return entries;
}
