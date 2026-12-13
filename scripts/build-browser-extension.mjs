#!/usr/bin/env node
// Zips a store folder for upload (npm run build:firefox / build:edge sync it first).
//   node scripts/build-browser-extension.mjs firefox
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { getAddon } from './browser-addons.mjs';

const addon = getAddon(process.argv.slice(2));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, addon.dir);
const zipPath = join(root, addon.zip);
const manifest = JSON.parse(readFileSync(join(srcDir, 'manifest.json'), 'utf8'));

// Forward-slash paths and the manifest at the archive root, which the stores require.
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

console.log(`${addon.store} package built: ${zipPath} (v${manifest.version})`);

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
