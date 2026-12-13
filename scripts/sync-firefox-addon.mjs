#!/usr/bin/env node
// firefox-addon/ is the Firefox build of the Chrome extension. Its own
// manifest.json (Gecko ID, background scripts, data-collection setting) is
// edited by hand; every other file is a copy of chrome-extension/, kept the
// same by this script. Run with --check to fail instead of copying.
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeDir = join(root, 'chrome-extension');
const firefoxDir = join(root, 'firefox-addon');
const check = process.argv.includes('--check');
const problems = [];

const chromeFiles = listFiles(chromeDir).filter((f) => f !== 'manifest.json');
const firefoxFiles = listFiles(firefoxDir).filter((f) => f !== 'manifest.json');

for (const rel of chromeFiles) {
  const src = join(chromeDir, rel);
  const dst = join(firefoxDir, rel);
  if (existsSync(dst) && readFileSync(src).equals(readFileSync(dst))) continue;
  if (check) { problems.push(`out of date: firefox-addon/${rel}`); continue; }
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  console.log(`synced firefox-addon/${rel}`);
}

for (const rel of firefoxFiles) {
  if (chromeFiles.includes(rel)) continue;
  if (check) { problems.push(`not in chrome-extension: firefox-addon/${rel}`); continue; }
  rmSync(join(firefoxDir, rel));
  console.log(`removed firefox-addon/${rel}`);
}

// Both stores ship the same release, so the versions must match.
const chromeManifest = JSON.parse(readFileSync(join(chromeDir, 'manifest.json'), 'utf8'));
const ffPath = join(firefoxDir, 'manifest.json');
const ffManifest = JSON.parse(readFileSync(ffPath, 'utf8'));
if (ffManifest.version !== chromeManifest.version) {
  if (check) {
    problems.push(`firefox-addon version ${ffManifest.version} != chrome-extension ${chromeManifest.version}`);
  } else {
    ffManifest.version = chromeManifest.version;
    writeFileSync(ffPath, JSON.stringify(ffManifest, null, 2) + '\n');
    console.log(`firefox-addon version set to ${chromeManifest.version}`);
  }
}

if (!ffManifest.browser_specific_settings?.gecko?.id) problems.push('firefox-addon/manifest.json has no gecko id');
if (!ffManifest.background?.scripts?.length) problems.push('firefox-addon/manifest.json needs background.scripts');

if (problems.length) {
  console.error('Firefox add-on check failed (run npm run sync:firefox):');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Firefox add-on OK (v${chromeManifest.version})`);

function listFiles(dir, prefix = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.'))
    .flatMap((e) => (e.isDirectory()
      ? listFiles(join(dir, e.name), `${prefix}${e.name}/`)
      : [`${prefix}${e.name}`]));
}
