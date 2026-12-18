// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// The colour rule from the product owner: the extension uses only the colours defined in the
// website's stylesheet. These tests fail if a colour is added by hand anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { readTokens, render, NAMES } from '../../scripts/sync-tokens.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tokens = readTokens();
const allowed = new Set([tokens.accent, ...Object.values(tokens.dark), ...Object.values(tokens.light)].map((v) => v.toLowerCase()));

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', 'test', '.tmp', 'dist', 'fonts', 'icons', '.git', '.github'].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(js|mjs|css|html|json|svg)$/.test(name)) out.push(path);
  }
  return out;
}
// Hex colours, rgb()/hsl() functions and CSS colour keywords used as a value.
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/gi;
const NAMED = /(?:color|background|background-color|border(?:-[a-z]+)?|outline|fill|stroke|box-shadow|text-decoration(?:-color)?)\s*:\s*[^;{}]*?\b(white|black|red|green|blue|orange|yellow|purple|teal|gray|grey|silver|pink|cyan|magenta|navy|gold)\b/gi;

test('the generated colour files match the website stylesheet exactly', () => {
  for (const [rel, text] of Object.entries(render(tokens))) {
    assert.equal(readFileSync(join(root, rel), 'utf8'), text, rel + ' is out of date: run node scripts/sync-tokens.mjs');
  }
  assert.equal(NAMES.length, 16);
  assert.equal(tokens.accent, '#ff5a1f');
  assert.equal(tokens.dark.bg, '#09090a');
});

test('no blue: sealed stand-ins use the ink and line values, not the website\'s blue', () => {
  for (const set of [tokens.dark, tokens.light]) {
    assert.equal(set.seal, set.ink);
    assert.equal(set['seal-bg'], set.line);
    assert.equal(set['seal-line'], set['line-2']);
  }
  for (const text of Object.values(render(tokens))) assert.doesNotMatch(text, /#8ab8ff|#1d5fe0|110,165,255|138,184,255|29,95,224/i);
});

test('every colour literal in the extension is a token value from the website', () => {
  const found = [];
  for (const path of files(root)) {
    const text = readFileSync(path, 'utf8');
    const rel = relative(root, path);
    for (const m of text.matchAll(LITERAL)) {
      // Not colours: "#prompt-textarea"-style selectors and ids are longer than 8 hex digits or not hex at all.
      if (!allowed.has(m[0].toLowerCase())) found.push(rel + ': ' + m[0]);
    }
    if (/\.(css|html)$/.test(path) || rel === 'content/ui.js') {
      for (const m of text.matchAll(NAMED)) found.push(rel + ': ' + m[0]);
    }
  }
  assert.deepEqual(found, []);
});

test('the toolbar icons use only the background and accent colours', async () => {
  const { inflateSync } = await import('node:zlib');
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const bg = hex(tokens.dark.bg), fg = hex(tokens.accent);
  for (const size of [16, 32, 48, 128]) {
    const png = readFileSync(join(root, 'icons', `icon-${size}.png`));
    let at = 8, data = [];
    while (at < png.length) {
      const len = png.readUInt32BE(at), type = png.toString('ascii', at + 4, at + 8);
      if (type === 'IDAT') data.push(png.subarray(at + 8, at + 8 + len));
      at += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(data));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      if (raw[i + 3] === 0) continue;                                    // transparent corner
      // Each pixel lies on the straight line between the two colours (edges are blended).
      const t = (raw[i] - bg[0]) / (fg[0] - bg[0]);
      assert.ok(t >= -0.01 && t <= 1.01, `icon-${size} pixel ${x},${y}`);
      for (let c = 1; c < 3; c++) assert.ok(Math.abs(raw[i + c] - (bg[c] + (fg[c] - bg[c]) * t)) <= 2, `icon-${size} pixel ${x},${y}`);
    }
  }
});
