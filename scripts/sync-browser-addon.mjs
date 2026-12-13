#!/usr/bin/env node
// Keeps a store folder (firefox-addon/, edge-addon/) the same as
// chrome-extension/: every file except manifest.json is copied, and the
// manifest version follows Chrome's. Run with --check to fail instead of copying.
//   node scripts/sync-browser-addon.mjs firefox [--check]
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAddon } from './browser-addons.mjs';

const addon = getAddon(process.argv.slice(2));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeDir = join(root, 'chrome-extension');
const targetDir = join(root, addon.dir);
const check = process.argv.includes('--check');
const problems = [];

const chromeFiles = listFiles(chromeDir).filter((f) => f !== 'manifest.json');
const targetFiles = listFiles(targetDir).filter((f) => f !== 'manifest.json');

for (const rel of chromeFiles) {
  const src = join(chromeDir, rel);
  const dst = join(targetDir, rel);
  if (existsSync(dst) && readFileSync(src).equals(readFileSync(dst))) continue;
  if (check) { problems.push(`out of date: ${addon.dir}/${rel}`); continue; }
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  console.log(`synced ${addon.dir}/${rel}`);
}

for (const rel of targetFiles) {
  if (chromeFiles.includes(rel)) continue;
  if (check) { problems.push(`not in chrome-extension: ${addon.dir}/${rel}`); continue; }
  rmSync(join(targetDir, rel));
  console.log(`removed ${addon.dir}/${rel}`);
}

// Every store ships the same release, so the versions must match.
const chromeManifest = JSON.parse(readFileSync(join(chromeDir, 'manifest.json'), 'utf8'));
const manifestPath = join(targetDir, 'manifest.json');
if (!existsSync(manifestPath)) {
  problems.push(`${addon.dir}/manifest.json is missing`);
} else {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.version !== chromeManifest.version) {
    if (check) {
      problems.push(`${addon.dir} version ${manifest.version} != chrome-extension ${chromeManifest.version}`);
    } else {
      manifest.version = chromeManifest.version;
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      console.log(`${addon.dir} version set to ${chromeManifest.version}`);
    }
  }
  problems.push(...addon.checkManifest(manifest).map((p) => `${addon.dir}/${p}`));
}

if (problems.length) {
  console.error(`${addon.dir} check failed (run npm run sync:${addon.name}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`${addon.dir} OK (v${chromeManifest.version})`);

function listFiles(dir, prefix = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory()
      ? listFiles(join(dir, e.name), `${prefix}${e.name}/`)
      : [`${prefix}${e.name}`]));
}
