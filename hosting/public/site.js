(function () {
  const FALLBACK = 'https://github.com/KurtStevenK/FeatherShot/releases/latest';

  // Translated text from i18n.js; the English in brackets is used until the language file has loaded.
  const t = (key, fallback, vars) => (window.FeatherShotI18n ? window.FeatherShotI18n.t(key, fallback, vars) : fallback);

  const cardMap = {
    macos_dmg: 0,
    windows_exe: 1,
    linux_deb: 2,
    android_apk: 5,
    // The Firefox card (4) links to Firefox Add-ons.
    // The Chrome card links to the Chrome Web Store listing, not the ZIP.
  };

  let manifest = null;

  // The hero badge: "✨ v1.3.52 — …" followed by what is new in that release, one line after the other.
  // index.html names the release these lines describe (data-news-version). When the release list
  // reports a newer version they would be out of date, so the badge says where to download it instead.
  const NEWS = [
    ['hero.news1', 'now for Firefox and Edge'],
    ['hero.news2', 'website in 44 languages'],
    ['hero.news3', 'safer image sharing on Android'],
  ];
  const NEWS_SHOWN_MS = 7000; // each line stays about 5.5 s fully visible: time to read it three times
  let newsIndex = 0;
  let newsTimer = null;

  function renderBadge(version) {
    const badge = document.querySelector('.badge');
    if (!badge) return;
    const newsVersion = badge.dataset.newsVersion;
    version = version || newsVersion;
    if (!version) return;
    if (version !== newsVersion) {
      stopNews();
      badge.textContent = t('hero.badgeMirror', '✨ v{version} — download from Firebase mirror', { version });
      return;
    }
    const lines = NEWS.map(([key, english]) => t(key, english));
    const prefix = document.createElement('span');
    prefix.className = 'badge-prefix';
    prefix.textContent = '✨ v' + version + ' — ';
    // Every line sits in the same grid cell, so the badge keeps the width of the longest one.
    const rotator = document.createElement('span');
    rotator.className = 'badge-rotator';
    rotator.setAttribute('aria-hidden', 'true');
    lines.forEach((line, i) => {
      const item = document.createElement('span');
      item.className = 'badge-line' + (i === newsIndex ? ' is-shown' : '');
      item.textContent = line;
      rotator.append(item);
    });
    // Screen readers get all lines at once instead of a changing text.
    const spoken = document.createElement('span');
    spoken.className = 'visually-hidden';
    spoken.textContent = lines.join('; ');
    badge.replaceChildren(prefix, rotator, spoken);
    if (!newsTimer && lines.length > 1) newsTimer = setInterval(nextNews, NEWS_SHOWN_MS);
  }

  function nextNews() {
    const items = document.querySelectorAll('.badge .badge-line');
    if (!items.length) return;
    newsIndex = (newsIndex + 1) % items.length;
    items.forEach((item, i) => item.classList.toggle('is-shown', i === newsIndex));
  }

  function stopNews() {
    clearInterval(newsTimer);
    newsTimer = null;
  }

  function applyManifest(data) {
    renderBadge(data.version);

    const cards = document.querySelectorAll('.download-grid .download-card');
    const assets = data.assets || {};

    Object.entries(cardMap).forEach(([key, index]) => {
      const card = cards[index];
      const asset = assets[key];
      if (!card || !asset?.url) return;
      card.href = asset.url;
      card.setAttribute('download', asset.filename || '');
      const format = card.querySelector('.download-format');
      if (format && asset.filename) {
        format.textContent = asset.filename;
      }
    });

    const msiLink = document.getElementById('msi-link');
    if (msiLink && assets.windows_msi?.url) {
      msiLink.href = assets.windows_msi.url;
      msiLink.setAttribute('download', assets.windows_msi.filename || '');
    }

    applyVirusTotal(assets);
    setupVerify(assets);

    if (assets.linux_deb?.url || assets.linux_appimage?.url || assets.linux_pacman?.url) {
      const linuxCard = cards[2];
      if (linuxCard) {
        linuxCard.href =
          assets.linux_deb?.url ||
          assets.linux_appimage?.url ||
          assets.linux_pacman?.url ||
          FALLBACK;
      }
    }
  }

  const VT_FILE = (sha256) => `https://www.virustotal.com/gui/file/${sha256}`;

  // The "Checked by VirusTotal" line sits inside a card link, so it opens its own link by script.
  function applyVirusTotal(assets) {
    document.querySelectorAll('.vt-check[data-asset]').forEach((el) => {
      const asset = assets[el.dataset.asset];
      if (asset?.sha256) {
        el.dataset.href = VT_FILE(asset.sha256);
        el.title = t('download.vtReport', 'VirusTotal report for {file}', {
          file: asset.filename || t('download.thisFile', 'this file'),
        });
      }
    });
  }

  function openVirusTotal(e) {
    const el = e.target.closest('.vt-check');
    if (!el) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    window.open(el.dataset.href, '_blank', 'noopener');
  }
  document.addEventListener('click', openVirusTotal, true);
  document.addEventListener('keydown', openVirusTotal, true);

  // ─── "How to check that your download really comes from us" ───
  const VERIFY_LABELS = {
    windows_exe: ['verify.label.windows_exe', 'Windows installer (.exe)'],
    windows_msi: ['verify.label.windows_msi', 'Windows package (.msi)'],
    macos_dmg: ['verify.label.macos_dmg', 'macOS (.dmg)'],
    linux_deb: ['verify.label.linux_deb', 'Linux, Debian/Ubuntu (.deb)'],
    linux_appimage: ['verify.label.linux_appimage', 'Linux (.AppImage)'],
    linux_pacman: ['verify.label.linux_pacman', 'Arch Linux (.pacman)'],
    linux_snap: ['verify.label.linux_snap', 'Linux snap (.snap)'],
    android_apk: ['verify.label.android_apk', 'Android (.apk)'],
    chrome_zip: ['verify.label.chrome_zip', 'Chrome extension (.zip)'],
  };

  const labelOf = (k) => t(VERIFY_LABELS[k][0], VERIFY_LABELS[k][1]);

  function userOs() {
    const ua = navigator.userAgent;
    if (/Windows/i.test(ua)) return 'windows';
    if (/Android/i.test(ua)) return 'android';
    if (/Mac/i.test(ua)) return 'macos';
    return 'linux';
  }

  function fillCommands(file, hash) {
    document.querySelectorAll('#verify code[data-tpl]').forEach((code) => {
      const text = code.dataset.tpl.replaceAll('{file}', file).replaceAll('{hash}', hash);
      code.textContent = text;
      const btn = code.parentElement.querySelector('.copy-btn');
      if (btn) btn.dataset.copy = text;
    });
    document.querySelectorAll('#verify .v-file').forEach((el) => {
      el.textContent = file;
    });
  }

  // Shows the fingerprint and commands for the file picked in the list (or the placeholders).
  function renderVerify() {
    const select = document.getElementById('verify-file');
    const assets = manifest?.assets || {};
    const asset = select && select.value ? assets[select.value] : null;
    const hashText = document.getElementById('verify-hash');
    const hashCopy = document.getElementById('verify-hash-copy');
    if (!hashText) return;
    if (asset?.sha256) {
      hashText.textContent = asset.sha256;
      hashCopy.dataset.copy = asset.sha256;
      document.getElementById('verify-vt').href = VT_FILE(asset.sha256);
      fillCommands(asset.filename, asset.sha256);
    } else {
      // Without the release list the commands still read sensibly.
      hashText.textContent = t('verify.hashNoList', 'See the release page on GitHub (sha256: next to each file).');
      hashCopy.dataset.copy = '';
      fillCommands('FILE-NAME', 'FINGERPRINT-FROM-STEP-1');
    }
  }

  function setupVerify(assets) {
    const select = document.getElementById('verify-file');
    if (!select) return;
    const keys = Object.keys(VERIFY_LABELS).filter((k) => assets[k]?.sha256 && assets[k]?.filename);
    if (!keys.length) return;
    const previous = select.value;
    select.innerHTML = '';
    keys.forEach((k) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = `${labelOf(k)}: ${assets[k].filename}`;
      select.appendChild(opt);
    });
    // Files the current release does not have yet (new formats come with the next release):
    // listed, but greyed out, so visitors can see they are on the way.
    Object.keys(VERIFY_LABELS).filter((k) => !keys.includes(k)).forEach((k) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.disabled = true;
      opt.textContent = `${labelOf(k)}: ${t('verify.nextRelease', 'from the next release')}`;
      select.appendChild(opt);
    });
    const preferred = { windows: 'windows_exe', macos: 'macos_dmg', linux: 'linux_deb', android: 'android_apk' }[userOs()];
    if (keys.includes(previous)) select.value = previous;
    else if (keys.includes(preferred)) select.value = preferred;
    select.onchange = renderVerify;
    renderVerify();
  }

  function setupVerifyTabs() {
    const tabs = document.querySelectorAll('.verify-tabs [data-os]');
    if (!tabs.length) return;
    const show = (os) => {
      tabs.forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.os === os)));
      document.querySelectorAll('.verify-os').forEach((panel) => {
        panel.hidden = panel.dataset.os !== os;
      });
    };
    tabs.forEach((tab) => tab.addEventListener('click', () => show(tab.dataset.os)));
    const os = userOs();
    show(os === 'android' ? 'windows' : os);
  }
  setupVerifyTabs();
  if (location.hash === '#verify') document.getElementById('verify')?.setAttribute('open', '');

  // Copy buttons in the guide are written without icons; add the same two icons as the others.
  const COPY_ICONS =
    '<svg class="copy-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>' +
    '<svg class="copy-icon-done" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 6L9 17l-5-5" stroke-linecap="round" stroke-linejoin="round" /></svg>';
  document.querySelectorAll('.copy-btn:empty').forEach((btn) => {
    btn.innerHTML = COPY_ICONS;
  });

  // Runs at start, when the release list arrives, and after every language change.
  function renderAll() {
    if (manifest) applyManifest(manifest);
    else renderBadge(null);
    renderVerify();
  }
  document.addEventListener('fs:i18n', renderAll);
  renderAll();

  fetch('/releases/latest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data?.version) {
        manifest = data;
        applyManifest(data);
      }
    })
    .catch(() => {});

  // Feature icons draw once, when their card first scrolls into view. Reduced motion: no animation.
  const featureGrid = document.querySelector('.features-grid');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (featureGrid && 'IntersectionObserver' in window && !reduceMotion) {
    featureGrid.classList.add('anim');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.3 },
    );
    featureGrid.querySelectorAll('.feature-card').forEach((card) => observer.observe(card));
  }

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      const label = btn.getAttribute('aria-label') || 'Copy';
      btn.classList.add('copied');
      btn.setAttribute('aria-label', t('common.copied', 'Copied'));
      window.setTimeout(() => {
        btn.classList.remove('copied');
        btn.setAttribute('aria-label', label);
      }, 2000);
    });
  });
})();
