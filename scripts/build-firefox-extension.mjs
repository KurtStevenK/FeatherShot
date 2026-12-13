#!/usr/bin/env node
// Builds FeatherShot-Firefox-Extension.zip for addons.mozilla.org from
// firefox-addon/ (run npm run sync:firefox first, or let npm run build:firefox do it).
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'firefox-addon');
const zipPath = join(root, 'FeatherShot-Firefox-Extension.zip');
const manifest = JSON.parse(readFileSync(join(srcDir, 'manifest.json'), 'utf8'));

// Zip with forward-slash paths and the manifest at the archive root, which AMO requires.
rmSync(zipPath, { force: true });
const files = listFiles(srcDir);
if (hasZip()) {
  execFileSync('zip', ['-q', '-X', zipPath, ...files], { cwd: srcDir, stdio: 'inherit' });
} else if (process.platform === 'win32') {
  // Windows' own bsdtar writes zip archives with forward slashes.
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  execFileSync(tar, ['-a', '-c', '-f', zipPath, ...files], { cwd: srcDir, stdio: 'inherit' });
} else {
  throw new Error('no zip tool found (install zip)');
}

console.log(`Firefox extension built: ${zipPath} (v${manifest.version}, id ${manifest.browser_specific_settings.gecko.id})`);

function listFiles(dir, prefix = '') {
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory()
      ? listFiles(join(dir, e.name), `${prefix}${e.name}/`)
      : [`${prefix}${e.name}`]));
}

function hasZip() {
  try { execFileSync('zip', ['-v'], { stdio: 'ignore' }); return true; } catch { return false; }
}
