// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Copies only the files the browser needs into dist/, once per browser.
//   node scripts/build.mjs        dist/chromium (Chrome, Edge, Brave, Arc, Dia) and dist/firefox
// Nothing is bundled or changed: dist/chromium is the same code as this folder without the tests.
// The Firefox copy differs only in its manifest, and has not been run in Firefox yet (see README).
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = ['background.js', 'managed_schema.json', 'lib', 'content', 'page', 'ui', 'popup', 'icons', 'fonts'];

const check = spawnSync(process.execPath, [join(root, 'scripts', 'sync-tokens.mjs'), '--check'], { stdio: 'inherit' });
if (check.status !== 0) {
  console.error('Colours are out of step with the website stylesheet. Run: npm run tokens');
  process.exit(1);
}
// The two manifests must list the same page scripts.
const chromium = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
const firefox = JSON.parse(await readFile(join(root, 'manifest.firefox.json'), 'utf8'));
if (JSON.stringify(chromium.content_scripts) !== JSON.stringify(firefox.content_scripts) || chromium.version !== firefox.version) {
  console.error('manifest.json and manifest.firefox.json disagree on version or content scripts.');
  process.exit(1);
}
for (const [name, manifest] of [['chromium', chromium], ['firefox', firefox]]) {
  const out = join(root, 'dist', name);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  for (const part of PARTS) {
    if (name === 'firefox' && part === 'managed_schema.json') continue;       // Chrome's policy schema; Firefox does not use it
    await cp(join(root, part), join(out, part), { recursive: true });
  }
  await writeFile(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('built dist/' + name);
}
