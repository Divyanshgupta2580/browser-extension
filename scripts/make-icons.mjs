// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Draws the toolbar icons: the brand mark (two brackets and a square, from the site's nav) in the
// accent colour on the dark background colour. Both colours are read from the website stylesheet.
// Pure Node, no image library: 4x supersampled rectangles, written as PNG.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readTokens } from './sync-tokens.mjs';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const t = readTokens();
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const BG = hex(t.dark.bg), FG = hex(t.accent);

// Geometry on the 32-unit grid of website/public/assets/mark.svg (stroke 3, square 6).
const RECTS = [
  [4.5, 6, 3, 20], [4.5, 6, 7.5, 3], [4.5, 23, 7.5, 3],      // left bracket
  [24.5, 6, 3, 20], [20, 6, 7.5, 3], [20, 23, 7.5, 3],       // right bracket
  [13, 13, 6, 6],                                            // the value in the middle
];
const RADIUS = 6;

function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function draw(size) {
  const S = 4, n = size * S, k = n / 32;
  const px = Buffer.alloc(size * size * 4);
  const inside = (x, y) => {                       // rounded square
    const r = RADIUS * k, cx = Math.min(Math.max(x, r), n - r), cy = Math.min(Math.max(y, r), n - r);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
  const rects = RECTS.map(([x, y, w, h]) => [Math.round(x * k), Math.round(y * k), Math.round((x + w) * k), Math.round((y + h) * k)]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let a = 0, f = 0;
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const X = x * S + sx + 0.5, Y = y * S + sy + 0.5;
      if (!inside(X, Y)) continue;
      a++;
      if (rects.some(([x0, y0, x1, y1]) => X >= x0 && X < x1 && Y >= y0 && Y < y1)) f++;
    }
    const i = (y * size + x) * 4, mix = a ? f / a : 0;
    for (let c = 0; c < 3; c++) px[i + c] = Math.round(BG[c] + (FG[c] - BG[c]) * mix);
    px[i + 3] = Math.round((a / (S * S)) * 255);
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
for (const size of [16, 32, 48, 128]) {
  writeFileSync(join(out, `icon-${size}.png`), draw(size));
  console.log('wrote icons/icon-' + size + '.png');
}
