/*
 * The social feed: every post from our channels in one list (feathershot.xyz/feed),
 * and the three newest posts on the home page.
 *
 * Data: /feed/posts.json, written by scripts/sync-feed.mjs (YouTube, Pinterest and GitHub
 * automatically; Instagram, TikTok, Facebook, LinkedIn from hosting/public/feed/manual.json).
 *
 *   <ol data-feed="full" data-page-size="4">   the feed page: filter chips with counts,
 *                                              four posts, then "Load more" adds four more
 *   <ol data-feed="teaser" data-count="3">     the newest posts, no filters
 *
 * The chosen channel is kept in the URL (#youtube), so a filtered feed can be shared.
 * Texts follow the page language (fs:i18n); dates use the language's own format.
 */
(function () {
  'use strict';

  const t = (key, fallback, vars) => {
    if (window.FeatherShotI18n) return window.FeatherShotI18n.t(key, fallback, vars);
    return vars ? fallback.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : fallback;
  };

  // ---- YouTube player ----
  // Nothing loads from YouTube until a visitor presses play. Then the video plays in place, from
  // youtube-nocookie.com (YouTube's privacy-enhanced mode). Works for the feed and the post pages.
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-video-id]');
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = link.getAttribute('data-video-id');
    if (!/^[\w-]{11}$/.test(id)) return;
    e.preventDefault();
    const frame = document.createElement('iframe');
    frame.className = 'feed-player';
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    frame.title = link.getAttribute('aria-label') || 'YouTube video';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const box = document.createElement('div');
    box.className = link.className + ' is-playing';
    box.style.cssText = link.style.cssText;
    box.append(frame);
    link.replaceWith(box);
    frame.focus();
  });

  const lists = document.querySelectorAll('[data-feed]');
  if (!lists.length) return;

  // Brand names stay in English; colours are each network's brand colour.
  const PLATFORMS = {
    youtube: { name: 'YouTube', color: '#FF0033', url: 'https://www.youtube.com/@FeatherShotApp',
      icon: '<path fill="currentColor" d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z"/>' },
    instagram: { name: 'Instagram', color: '#FF0069', url: 'https://www.instagram.com/feathershot.app/',
      icon: '<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="5.4" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="17.6" cy="6.4" r="1.35" fill="currentColor"/>' },
    tiktok: { name: 'TikTok', color: '#25F4EE', url: 'https://www.tiktok.com/@feathershot.app',
      icon: '<path fill="currentColor" d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>' },
    facebook: { name: 'Facebook', color: '#0866FF', url: 'https://www.facebook.com/profile.php?id=61597010128777',
      icon: '<path fill="currentColor" d="M9.1 23.69v-7.98H6.63v-3.67H9.1v-1.58c0-4.09 1.85-5.98 5.86-5.98.4 0 .96.04 1.47.1.39.05.77.11 1.14.2v3.32l-.65-.03-.73-.01c-.71 0-1.26.1-1.68.31-.29.14-.52.36-.68.62-.26.42-.37 1-.37 1.75v1.3h3.92l-.39 2.1-.29 1.57h-3.25v8.24C19.4 23.24 24 18.18 24 12.04 24 5.42 18.63.04 12 .04S0 5.42 0 12.04c0 5.63 3.87 10.35 9.1 11.65z"/>' },
    pinterest: { name: 'Pinterest', color: '#E60023', url: 'https://www.pinterest.com/FeatherShotApp/',
      icon: '<path fill="currentColor" d="M12.02 0C5.4 0 .03 5.37.03 11.99c0 5.08 3.16 9.42 7.62 11.16-.1-.95-.2-2.4.04-3.44.22-.94 1.41-5.96 1.41-5.96s-.36-.72-.36-1.78c0-1.66.97-2.91 2.17-2.91 1.02 0 1.52.77 1.52 1.69 0 1.03-.65 2.57-.99 3.99-.29 1.19.6 2.17 1.77 2.17 2.13 0 3.77-2.25 3.77-5.49 0-2.86-2.06-4.87-5.01-4.87-3.41 0-5.41 2.56-5.41 5.2 0 1.03.39 2.14.89 2.74.1.12.11.23.08.35l-.33 1.36c-.05.22-.17.27-.4.16-1.5-.69-2.43-2.88-2.43-4.65 0-3.78 2.75-7.25 7.92-7.25 4.16 0 7.39 2.97 7.39 6.92 0 4.14-2.61 7.46-6.23 7.46-1.21 0-2.35-.63-2.76-1.38l-.75 2.85c-.27 1.04-1 2.35-1.5 3.15 1.12.34 2.31.53 3.55.53 6.61 0 11.99-5.36 11.99-11.99C24 5.37 18.62 0 12.02 0z"/>' },
    linkedin: { name: 'LinkedIn', color: '#0A66C2', url: '',
      icon: '<path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.23 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>' },
    x: { name: 'X', color: '#FFFFFF', url: '',
      icon: '<path fill="currentColor" d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.41l-5.8-7.59-6.64 7.59H.47l8.6-9.83L0 1.15h7.59l5.25 6.93 6.06-6.93zm-1.29 19.5h2.04L6.49 3.24H4.3l13.31 17.41z"/>' },
    reddit: { name: 'Reddit', color: '#FF4500', url: '',
      icon: '<circle cx="12" cy="13.5" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.2" cy="13" r="1.2" fill="currentColor"/><circle cx="14.8" cy="13" r="1.2" fill="currentColor"/><path d="M9.3 16.3c1.6 1 3.8 1 5.4 0M12 6l1.2-4 4 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="18.6" cy="3.3" r="1.5" fill="currentColor"/>' },
    producthunt: { name: 'Product Hunt', color: '#FF6154', url: '',
      icon: '<circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 17V7h3.6a3 3 0 0 1 0 6H9.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>' },
    github: { name: 'GitHub', color: '#F0F6FC', url: 'https://github.com/KurtStevenK/FeatherShot',
      icon: '<path fill="currentColor" d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.79-.26.79-.58v-2.23c-3.34.73-4.03-1.42-4.03-1.42-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49 1 .11-.78.42-1.31.76-1.6-2.67-.31-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.87.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.19.69.8.58C20.57 21.8 24 17.3 24 12c0-6.63-5.37-12-12-12z"/>' },
  };
  const ORDER = Object.keys(PLATFORMS);

  const svg = (platform, size) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PLATFORMS[platform].icon}</svg>`;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Links and hashtags in post texts become links; everything else stays plain text.
  function richText(text) {
    return esc(text)
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>')
      .replace(/\n/g, '<br>');
  }

  function locale() {
    const i18n = window.FeatherShotI18n;
    const lang = i18n && i18n.languages && i18n.languages.find((l) => l.code === i18n.lang);
    return (lang && lang.locale) || document.documentElement.lang || 'en';
  }

  function relativeDate(iso) {
    const date = new Date(iso);
    const seconds = (date.getTime() - Date.now()) / 1000;
    const abs = Math.abs(seconds);
    const steps = [[60, 'second', 1], [3600, 'minute', 60], [86400, 'hour', 3600], [86400 * 7, 'day', 86400], [86400 * 30, 'week', 86400 * 7]];
    try {
      const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
      for (const [limit, unit, size] of steps) if (abs < limit) return rtf.format(Math.round(seconds / size), unit);
    } catch (e) { /* old browser: fall through to the date */ }
    return absoluteDate(iso);
  }

  function absoluteDate(iso) {
    try {
      return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
    } catch (e) {
      return iso.slice(0, 10);
    }
  }

  function kindLabel(post) {
    const community = post.community ? t('feed.kind.community', 'Community') + ' · ' : '';
    switch (post.kind) {
      case 'short': return t('feed.kind.short', 'Short');
      case 'video': return t('feed.kind.video', 'Video');
      case 'pin': return t('feed.kind.pin', 'Pin');
      case 'release': return t('feed.kind.release', 'Release');
      case 'reel': return t('feed.kind.reel', 'Reel');
      case 'poll': return community + t('feed.kind.poll', 'Poll');
      case 'quiz': return community + t('feed.kind.quiz', 'Quiz');
      case 'carousel': return community + t('feed.kind.carousel', 'Carousel');
      case 'image': return community + t('feed.kind.image', 'Image');
      default: return community + t('feed.kind.post', 'Post');
    }
  }

  const PLAY_ICON = '<span class="feed-play"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg></span>';

  // The picture (or video) of a post. A YouTube video plays right here when clicked (playVideo).
  function mediaHtml(post) {
    const tall = post.kind === 'short' || post.kind === 'reel' || post.platform === 'tiktok';
    const cls = `feed-media${tall ? ' is-tall' : ''}${post.platform === 'pinterest' ? ' is-pin' : ''}`;
    if (post.videoId && post.image) {
      const label = t('feed.play', 'Play video: {title}', { title: post.videoTitle || post.title || '' });
      const watch = post.kind === 'short' ? `https://www.youtube.com/shorts/${post.videoId}` : `https://www.youtube.com/watch?v=${post.videoId}`;
      return `<a class="${cls}${post.kind === 'short' || post.community ? ' is-tall' : ''}" href="${esc(watch)}" target="_blank" rel="noopener" data-video-id="${esc(post.videoId)}" aria-label="${esc(label)}" style="--bg:url('${esc(post.image)}')">
          <img src="${esc(post.image)}" alt="" loading="lazy" decoding="async">${PLAY_ICON}
        </a>`;
    }
    if (post.image) {
      const more = post.images && post.images.length > 1 ? `<span class="feed-more-count">+${post.images.length - 1}</span>` : '';
      const play = post.kind === 'reel' || post.platform === 'tiktok' ? PLAY_ICON : '';
      return `<a class="${cls}" href="${esc(post.page || post.url)}"${post.page ? '' : ' target="_blank" rel="noopener"'} tabindex="-1" aria-hidden="true" style="--bg:url('${esc(post.image)}')">
          <img src="${esc(post.image)}" alt="" loading="lazy" decoding="async">${play}${more}
        </a>`;
    }
    if (post.kind === 'release') {
      return `<a class="feed-media is-release" href="${esc(post.url)}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">
          <span class="feed-release-tag">${esc(post.tag || post.title)}</span>
        </a>`;
    }
    return '';
  }

  function pollHtml(post) {
    if (!post.poll || !post.poll.length) return '';
    return `<ul class="feed-poll">${post.poll.map((c) => `<li><a href="${esc(post.url)}" target="_blank" rel="noopener">${esc(c)}</a></li>`).join('')}</ul>
      <p class="feed-poll-note">${esc(post.kind === 'quiz' ? t('feed.quizNote', 'Answer the quiz on YouTube.') : t('feed.pollNote', 'Vote on YouTube.'))}</p>`;
  }

  function card(post, index) {
    const p = PLATFORMS[post.platform] || PLATFORMS.github;
    const li = document.createElement('li');
    li.className = `feed-card feed-${post.platform}`;
    li.style.setProperty('--brand', p.color);
    li.style.setProperty('--i', index % 4);

    const title = post.title || (post.kind === 'release' ? t('feed.releaseTitle', 'FeatherShot {tag} is out', { tag: post.tag || '' }) : '');
    const text = post.text || (post.kind === 'release' ? t('feed.releaseText', 'A new version for every platform. The release notes list every change and the checked download files.') : '');
    // The title leads to the post's own page on our site, if it has one.
    const titleLink = post.page ? `href="${esc(post.page)}"` : `href="${esc(post.url)}" target="_blank" rel="noopener"`;
    // Community posts often start with their title; do not say it twice.
    const body = title && !/…$/.test(title) && text.startsWith(title) ? text.slice(title.length).replace(/^[.:!?]?\s*/, '') : text;

    li.innerHTML = `
      <article>
        <header class="feed-card-head">
          <span class="feed-chip" title="${esc(p.name)}">${svg(post.platform, 18)}</span>
          <span class="feed-meta">
            <strong>${esc(p.name)}</strong>
            <span class="feed-kind">${esc(kindLabel(post))}</span>
          </span>
          <time datetime="${esc(post.date)}" title="${esc(absoluteDate(post.date))}">${esc(relativeDate(post.date))}</time>
        </header>
        ${mediaHtml(post)}
        <div class="feed-body">
          ${title ? `<h3><a ${titleLink}>${esc(title)}</a></h3>` : ''}
          ${body ? `<p class="feed-text">${richText(body)}</p>` : ''}
          ${pollHtml(post)}
          <div class="feed-links">
            ${post.page ? `<a class="feed-details" href="${esc(post.page)}">${esc(t('feed.details', 'Details'))}</a>` : ''}
            <a class="feed-open" href="${esc(post.url)}" target="_blank" rel="noopener">${esc(t('feed.open', 'Open on {platform}', { platform: p.name }))}
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>
            </a>
          </div>
        </div>
      </article>`;
    return li;
  }

  // ---- Data ----

  let data = null;
  const loaded = fetch('/feed/posts.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
    .then((json) => {
      data = (json.posts || []).filter((p) => PLATFORMS[p.platform] && p.url && p.date);
      return data;
    });

  // ---- The feed page ----

  function setupFull(list) {
    const pageSize = Math.max(1, parseInt(list.dataset.pageSize, 10) || 4);
    const filters = document.querySelector('[data-feed-filters]');
    const status = document.querySelector('[data-feed-status]');
    const more = document.querySelector('[data-feed-more]');
    const end = document.querySelector('[data-feed-end]');

    const fromHash = () => {
      const h = decodeURIComponent(location.hash.slice(1)).toLowerCase();
      return PLATFORMS[h] ? h : 'all';
    };
    let filter = fromHash();
    let shown = 0;

    const visible = () => (filter === 'all' ? data : data.filter((p) => p.platform === filter));

    function renderFilters() {
      if (!filters) return;
      const counts = {};
      for (const p of data) counts[p.platform] = (counts[p.platform] || 0) + 1;
      const chips = [['all', t('feed.all', 'All'), data.length]].concat(
        ORDER.filter((k) => counts[k]).sort((a, b) => counts[b] - counts[a]).map((k) => [k, PLATFORMS[k].name, counts[k]])
      );
      filters.innerHTML = chips
        .map(([key, name, count]) => {
          const icon = key === 'all'
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>'
            : svg(key, 16);
          const brand = key === 'all' ? '' : ` style="--brand:${PLATFORMS[key].color}"`;
          return `<button type="button" class="feed-filter${key === filter ? ' is-active' : ''}" data-filter="${key}" aria-pressed="${key === filter}"${brand}>
              ${icon}<span>${esc(name)}</span><span class="feed-count">(${count})</span>
            </button>`;
        })
        .join('');
    }

    function renderStatus() {
      if (!status) return;
      const total = visible().length;
      status.textContent = total
        ? t('feed.showing', 'Showing {shown} of {total} posts', { shown: Math.min(shown, total), total })
        : '';
    }

    function renderMore() {
      const total = visible().length;
      if (more) more.hidden = shown >= total;
      if (end) end.hidden = !(total > 0 && shown >= total);
    }

    function append(count) {
      const posts = visible();
      const next = posts.slice(shown, shown + count);
      const fragment = document.createDocumentFragment();
      next.forEach((post, i) => fragment.append(card(post, shown + i)));
      list.append(fragment);
      shown += next.length;
      renderStatus();
      renderMore();
      return next.length;
    }

    function reset() {
      list.replaceChildren();
      shown = 0;
      if (!visible().length) {
        const li = document.createElement('li');
        li.className = 'feed-empty';
        li.textContent = t('feed.empty', 'Nothing here yet. Follow us and be the first to see the next post.');
        list.append(li);
      }
      append(pageSize);
    }

    if (filters) {
      filters.addEventListener('click', (e) => {
        const button = e.target.closest('[data-filter]');
        if (!button) return;
        filter = button.dataset.filter;
        history.replaceState(null, '', filter === 'all' ? location.pathname + location.search : `#${filter}`);
        renderFilters();
        reset();
      });
    }
    window.addEventListener('hashchange', () => {
      filter = fromHash();
      renderFilters();
      reset();
    });

    if (more) {
      more.addEventListener('click', () => {
        const first = shown;
        if (append(pageSize)) {
          // Move keyboard focus to the first new post, so "Load more" works without a mouse.
          const firstNew = list.children[first]?.querySelector('h3 a, .feed-open');
          if (firstNew) firstNew.focus({ preventScroll: true });
        }
      });
    }

    // Language change: dates, labels and counts are text, so draw the same posts again.
    document.addEventListener('fs:i18n', () => {
      const keep = shown;
      renderFilters();
      list.replaceChildren();
      shown = 0;
      append(Math.max(keep, pageSize));
    });

    renderFilters();
    reset();
  }

  // ---- The home page teaser ----

  function setupTeaser(list) {
    const count = Math.max(1, parseInt(list.dataset.count, 10) || 3);
    const exclude = list.dataset.exclude;
    const render = () => {
      const posts = data.filter((p) => p.id !== exclude && p.platform !== 'github').slice(0, count);
      list.replaceChildren(...posts.map((post, i) => card(post, i)));
    };
    document.addEventListener('fs:i18n', render);
    render();
  }

  // Post pages: the date in the visitor's language.
  function localDates() {
    document.querySelectorAll('time[data-local-date]').forEach((el) => {
      el.textContent = absoluteDate(el.getAttribute('datetime'));
    });
  }
  document.addEventListener('fs:i18n', localDates);
  localDates();

  loaded
    .then(() => {
      lists.forEach((list) => (list.dataset.feed === 'teaser' ? setupTeaser(list) : setupFull(list)));
    })
    .catch(() => {
      lists.forEach((list) => {
        const li = document.createElement('li');
        li.className = 'feed-empty';
        li.textContent = t('feed.error', 'The feed could not be loaded. Please try again later.');
        list.replaceChildren(li);
      });
    });
})();
