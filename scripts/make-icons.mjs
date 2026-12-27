// Draws the app icon (the one-dot logo: a ring that holds every mood) as PNGs,
// with no image libraries. Run again only if the logo or mood colors change:
//
//   node scripts/make-icons.mjs
//
// The ring stays inside the middle 80%, so Android can crop it to any shape
// (a "maskable" icon) and iOS can round the corners.

import { deflateSync, crc32 } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BG = [0x0e, 0x0f, 0x1a];
// --m1 … --m5 (dark theme), round the ring from 200° like the CSS conic-gradient
const MOODS = ['#5a63d8', '#4f9ee8', '#45c4b0', '#86d46a', '#ffe07a'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const STOPS = [...MOODS, MOODS[0]];
const START = 200;
const OUTER = 0.3; // of the size: well inside the maskable safe zone (0.4)
const INNER = OUTER / 3; // same hole as the header logo (3px of 9)

function ringColor(turn) {
  const pos = turn * (STOPS.length - 1);
  const i = Math.min(Math.floor(pos), STOPS.length - 2);
  const t = pos - i;
  return STOPS[i].map((c, k) => c + (STOPS[i + 1][k] - c) * t);
}

export function drawIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const c = size / 2;
  const S = 4; // 4x4 samples a pixel, for smooth edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const dx = x + (sx + 0.5) / S - c;
          const dy = y + (sy + 0.5) / S - c;
          const d = Math.hypot(dx, dy) / size;
          let col = BG;
          if (d <= OUTER && d >= INNER) {
            const deg = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 at the top, clockwise
            col = ringColor((((deg - START) % 360) + 360) % 360 / 360);
          }
          r += col[0]; g += col[1]; b += col[2];
        }
      }
      const o = (y * size + x) * 4;
      px[o] = Math.round(r / (S * S)); px[o + 1] = Math.round(g / (S * S)); px[o + 2] = Math.round(b / (S * S)); px[o + 3] = 255;
    }
  }
  return png(size, size, px);
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
  await mkdir(dir, { recursive: true });
  for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
    await writeFile(join(dir, name), drawIcon(size));
    console.log(`icons/${name}`);
  }
}
