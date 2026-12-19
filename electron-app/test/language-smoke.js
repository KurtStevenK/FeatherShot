// Real-Electron smoke test for the editor's language picker: the editor starts in the saved language,
// the picker lists all 44 languages, tool keys do nothing while it is open, and picking a language
// translates the buttons and tooltips.
//   npx electron test/language-smoke.js
//   xvfb-run -a npx electron --no-sandbox test/language-smoke.js   (Linux CI)
// With FEATHERSHOT_SHOTS=<folder> it also saves screenshots of the editor and the open picker there.
const { app, BrowserWindow, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

function finish(code, message) {
  console.log(`Language smoke test ${code === 0 ? 'passed' : 'failed'}: ${message}`);
  app.exit(code);
}
setTimeout(() => finish(1, 'timed out'), 60000);

app.whenReady().then(async () => {
  const editor = new BrowserWindow({
    width: 877,
    height: 640,
    useContentSize: true,
    webPreferences: { nodeIntegration: true, contextIsolation: false },
  });
  const page = (js) => editor.webContents.executeJavaScript(js);
  const shots = process.env.FEATHERSHOT_SHOTS;
  const shot = async (name) => {
    if (!shots) return;
    // The first frames can come before the GPU process is ready to read back; try a few times.
    for (let i = 0; ; i++) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      try {
        fs.writeFileSync(path.join(shots, name), (await editor.webContents.capturePage()).toPNG());
        return;
      } catch (e) {
        if (i === 5) throw e;
      }
    }
  };
  const key = (keyCode) => {
    editor.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    editor.webContents.sendInputEvent({ type: 'keyUp', keyCode });
  };
  const fail = (what, got) => {
    throw new Error(`${what}: ${JSON.stringify(got)}`);
  };

  // Start in German, as if it had been picked before.
  await editor.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  await page(`localStorage.setItem('feathershot.lang', 'de')`);
  await editor.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  editor.focus();

  const screenshot = nativeImage.createFromBitmap(Buffer.alloc(600 * 400 * 4, 0x22), { width: 600, height: 400 });
  editor.webContents.send('load-screenshot', screenshot.toDataURL());

  const de = await page(`({
    lang: FeatherShotI18n.lang,
    undo: document.querySelector('#btn-undo span').textContent,
    stepTitle: document.getElementById('tool-step-arrow').title,
    stepLabel: document.getElementById('tool-step-arrow').getAttribute('aria-label'),
    button: document.querySelector('.lang-btn .lang-code').textContent,
  })`);
  if (de.lang !== 'de' || de.undo !== 'Rückgängig' || de.button !== 'DE') fail('German at start', de);
  if (!/ \(1\)$/.test(de.stepTitle) || !de.stepLabel.includes('Tastenkürzel: 1')) fail('German tooltip', de);
  await shot('editor-de.png');

  await page(`document.querySelector('.lang-btn').click()`);
  const open = await page(`({
    tiles: document.querySelectorAll('.lang-tile').length,
    current: document.querySelector('.lang-tile[aria-current="true"]').dataset.code,
    title: document.getElementById('lang-title').textContent,
  })`);
  if (open.tiles !== 44 || open.current !== 'de' || open.title !== 'Sprache') fail('picker', open);
  await shot('picker-de.png');

  // A tool key while the picker is open must not reach the editor.
  key('3');
  await new Promise((resolve) => setTimeout(resolve, 100));
  if ((await page('tool')) !== 'step-arrow') fail('tool key passed through the picker', await page('tool'));
  key('Escape');
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (await page('FeatherShotI18n.isOpen')) fail('Escape did not close the picker', true);

  await page(`document.querySelector('.lang-btn').click()`);
  await page(`document.querySelector('.lang-tile[data-code="fr"]').click()`);
  const fr = await page(`({
    lang: FeatherShotI18n.lang,
    open: FeatherShotI18n.isOpen,
    saved: localStorage.getItem('feathershot.lang'),
    clear: document.querySelector('#btn-clear span').textContent,
    fit: document.getElementById('zoom-fit').textContent,
    slider: document.getElementById('line-width').title,
    htmlLang: document.documentElement.lang,
  })`);
  if (fr.lang !== 'fr' || fr.open || fr.saved !== 'fr' || fr.clear !== 'Effacer' || fr.fit !== 'Ajuster' || fr.htmlLang !== 'fr-FR') fail('French', fr);
  await shot('editor-fr.png');

  // Tool keys work again once the picker is closed.
  key('3');
  await new Promise((resolve) => setTimeout(resolve, 100));
  if ((await page('tool')) !== 'arrow') fail('tool key after closing', await page('tool'));

  await page(`localStorage.removeItem('feathershot.lang')`);
  finish(0, 'German start, 44 languages, keys blocked while open, French applied');
}).catch((e) => finish(1, e.stack || String(e)));
