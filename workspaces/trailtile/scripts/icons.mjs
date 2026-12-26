// Draws the icons of the installed app, the same sign as assets/icon.svg: a hexagon with a red trail mark.  node scripts/icons.mjs
import { writeFile } from 'node:fs/promises';
import { encodePng } from '../src/core/platform-node.js';

const HEX = [[96, 50], [73, 90], [27, 90], [4, 50], [27, 10], [73, 10]], INK = [22, 24, 26], RED = [216, 35, 42], WHITE = [255, 255, 255];
const inside = (x, y) => HEX.every(([a, b], i) => { const [c, d] = HEX[(i + 1) % 6]; return (c - a) * (y - b) - (d - b) * (x - a) >= 0; });
const edge = (x, y) => Math.min(...HEX.map(([a, b], i) => { const [c, d] = HEX[(i + 1) % 6], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v))); return Math.hypot(x - a - u * t, y - b - v * t); }));
/** n pixels wide; part: how much of the width the sign takes; ground: the colour behind it, none for a clear one. */
function icon(n, part = 1, ground = null) {
  const px = new Uint8Array(n * n * 4), s = 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let c = [0, 0, 0], hit = 0; for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) { const [x, y] = [i + (a + 0.5) / s, j + (b + 0.5) / s].map(v => 50 + (v / n - 0.5) * 100 / part), q = edge(x, y) <= 3.5 ? INK : inside(x, y) ? y >= 36 && y <= 64 ? RED : WHITE : ground; if (q) { hit++; c = c.map((v, k) => v + q[k]); } }
    if (hit) px.set([...c.map(v => Math.round(v / hit)), Math.round(hit / s / s * 255)], (j * n + i) * 4);
  } return encodePng(n, n, px);
}
for (const [name, ...how] of [['icon-192', 192], ['icon-512', 512], ['icon-round-512', 512, 0.62, [255, 203, 5]]]) { const b = icon(...how); await writeFile(new URL(`../assets/${name}.png`, import.meta.url), b); console.log(`${name}.png ${b.length} bytes`); }      // Android cuts the last one into its own shape
