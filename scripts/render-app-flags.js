// Draws the language picker's flags (electron-app/renderer/i18n.js, copied from the website) as PNGs
// for the macOS editor, which cannot rely on AppKit to draw SVG. Writes shared/app-flags.json:
// { "<flag key>": "<base64 PNG, 72×48 px>" }. Run it after changing a flag, then npm run sync:app-i18n:
//   cd electron-app && npx electron ../scripts/render-app-flags.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
    await win.loadFile(path.join(root, 'electron-app', 'renderer', 'index.html'));
    const flags = await win.webContents.executeJavaScript(`(async () => {
      const out = {};
      const keys = [...new Set([...Object.values(FeatherShotI18n.flagFor), 'eu', 'globe'])].sort();
      for (const key of keys) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="72" height="48" preserveAspectRatio="none">' + FeatherShotI18n.flags[key] + '</svg>';
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 72;
        canvas.height = 48;
        canvas.getContext('2d').drawImage(img, 0, 0, 72, 48);
        out[key] = canvas.toDataURL('image/png').split(',')[1];
      }
      return out;
    })()`);
    const target = path.join(root, 'shared', 'app-flags.json');
    fs.writeFileSync(target, JSON.stringify(flags, null, 1) + '\n');
    console.log(`wrote ${Object.keys(flags).length} flags to ${target}`);
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
});
