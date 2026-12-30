// Which parts of a map may share a filament, and a map made only of the filaments that somebody has at home.
import { looks, lab } from './palettes.js';
import { FLAG_ROLES } from './flags.js';

// What belongs together when filaments run short: land with land, forest with land, water only with water.
export const FAMILY = { mark: 'route', resin: 'land', low: 'land', mid: 'land', high: 'land', peak: 'land', bare: 'land', ground: 'land', road: 'built', wall: 'built', roof: 'built', flat: 'built', forest: 'green', forest2: 'green', green: 'green', water: 'water', stream: 'water', route: 'route', accent: 'accent', names: 'text', label: 'text', frame: 'frame' };
const APART = { 'land green': 0.1, 'built land': 0.05, 'built green': 0.4, 'frame land': 0, 'built frame': 0.05, 'frame green': 0.12, 'land text': 0.22, 'built text': 0.22, 'accent route': 0, 'accent text': 0.02, 'route text': 0.3, 'accent land': 0.15 };
for (const r in FLAG_ROLES) FAMILY[r] = 'flag';
export const apart = (a, b) => { let m = 0; for (const p of a) for (const q of b) { const f = FAMILY[p], g = FAMILY[q]; if (f !== g && f !== 'flag' && g !== 'flag') m = Math.max(m, APART[[f, g].sort().join(' ')] ?? (f === 'water' || g === 'water' ? 0.8 : 0.3)); } return m; };
const WEIGHT = { route: 3.2, mark: 2.6, names: 2.6, label: 2.4, water: 1.6, frame: 1.4, green: 1.15, forest: 1.15, accent: 1, low: 1.2, peak: 1.2, ground: 1.3, wall: 1.2 };
export const need = roles => Math.max(...roles.map(r => WEIGHT[r] || (r in FLAG_ROLES ? 2.2 : 1)));
const flag = roles => roles.some(r => r in FLAG_ROLES);
/** Two groups of parts that must never get the same filament: the line and what it runs over, names and their ground, letters and frame, two colours of a flag. */
export const never = (a, b) => { const on = a.concat(b); return (on.includes('route') && on.some(r => ['low', 'mid', 'high', 'peak', 'bare', 'forest', 'ground', 'green', 'wall', 'roof', 'flat', 'road'].includes(r))) || (on.includes('names') && on.some(r => ['low', 'mid', 'forest', 'ground', 'green'].includes(r))) || (on.includes('label') && on.includes('frame')) || (flag(a) && flag(b)); };

/** A park in the colour of the roofs looks like one huge house, in the colour of the streets it only disappears. */
const park = (a, b) => { if (!a.includes('green')) return b.includes('green') ? park(b, a) : 0; return b.some(q => q === 'roof' || q === 'flat') ? 0.6 : b.some(q => q === 'road' || q === 'wall') ? -0.3 : 0; };

/** How much of the picture the parts of a town and of a landscape take, about. */
const TOWN = { ground: 0.36, road: 0.06, wall: 0.1, roof: 0.2, flat: 0.06, green: 0.12, water: 0.1 }, LAND = { low: 0.3, mid: 0.24, high: 0.14, peak: 0.08, forest: 0.18, forest2: 0.05, water: 0.05, stream: 0.01 }, INK = { route: 0.03, names: 0.02, frame: 0.2, label: 0.03, accent: 0.01 };
const OF = { city: { ...TOWN, ...INK }, line: { ground: 0.6, ...INK } }, done = new Map();
/**
 * The colours of a design in the filaments somebody has: {role: one of have}. Every part gets the one nearest to its colour, unless that would hide something: then the parts that belong together give way. Parts that had one colour stay alike where they can.
 * What a style mostly has decides; the rest, such as a brook in a town, or a road and a castle in the mountains, then takes what suits it best beside that.
 * colors: what the design would have; style: city, line or a landscape; fixed: roles that were chosen by hand and keep their colour if it is one of have; skip: roles that are not printed with filament.
 */
export function inOwn(colors, have, style, fixed = [], skip = []) {
  const share = OF[style] || { ...LAND, ...INK }, roles = [...new Set([...Object.keys(share), ...Object.keys(FAMILY).filter(r => !(r in FLAG_ROLES) && r !== 'mark' && r !== 'resin')])].filter(r => !skip.includes(r) && colors[r]), key = JSON.stringify([have, style, roles.map(r => colors[r]), fixed]); if (done.has(key)) return done.get(key);
  const hold = r => fixed.includes(r) && have.includes(colors[r]), groups = [], kind = r => r === 'label' ? r : FAMILY[r]; let n = 0; for (const r of roles) { const part = share[r] || 0, g = !hold(r) && groups.find(q => !q.hold && q.kind === kind(r) && looks(q.color, colors[r]) < 0.012); if (g) { if (part) g.roles.push(r); else g.more.push(r); g.share += part; } else groups.push({ color: colors[r], roles: [r], more: [], share: part, hold: hold(r), kind: kind(r) }); if (part) n = groups.length; }
  const m = have.length, H = have.map(lab), C = groups.map(g => lab(g.color)), light = have.map(tone), between = have.map(a => have.map(b => looks(a, b))), chroma = q => Math.hypot(q[1], q[2]);
  // a colour may become lighter or darker more gladly than it changes its hue (warm land never turns blue), a colourful part rather stays colourful and a quiet one quiet
  const cost = groups.map((g, i) => have.map((h, k) => { const dl = Math.abs(C[i][0] - H[k][0]), da = Math.hypot(C[i][1] - H[k][1], C[i][2] - H[k][2]), dull = chroma(C[i]) > 0.06 && chroma(H[k]) < 0.03 ? 0.05 : 0, loud = Math.min(0.45, Math.max(0, chroma(H[k]) - Math.max(chroma(C[i]), 0.03) - 0.05) * 4), other = Math.min(chroma(C[i]), chroma(H[k])) > 0.03 ? (1 - Math.cos(Math.atan2(C[i][2], C[i][1]) - Math.atan2(H[k][2], H[k][1]))) * 0.14 : 0; return (Math.hypot(dl * 0.8, da * 1.5) + dull + loud + other) * need(g.roles) * (0.6 + Math.min(1, g.share * 3)); }));
  const pair = groups.map(g => groups.map(q => looks(g.color, q.color) < 0.012)), same = groups.map((g, i) => groups.map((q, j) => pair[i][j] ? 0 : apart(g.roles, q.roles) + (never(g.roles, q.roles) ? 5 : 0) + park(g.roles, q.roles) + looks(g.color, q.color) * 0.7)), read = (a, b) => (Math.max(light[a], light[b]) + 0.05) / (Math.min(light[a], light[b]) + 0.05);
  const text = groups.map(g => g.roles.includes('label')), rim = groups.map(g => g.roles.includes('frame')), line = groups.map(g => g.roles.includes('route')), under = groups.map(g => g.roles.some(r => ['ground', 'road', 'wall', 'roof', 'flat', 'green', 'low', 'mid', 'high', 'peak', 'forest', 'water'].includes(r)));
  const sum = (at, n) => { let s = 0; for (let i = 0; i < n; i++) { s += cost[i][at[i]]; for (let j = i + 1; j < n; j++) { const a = at[i], b = at[j]; if (a === b) s += same[i][j]; else { if (pair[i][j]) s += 0.12; const d = C[i][0] - C[j][0], e = H[a][0] - H[b][0]; if (Math.abs(d) > 0.12 && d * e < 0) s += 0.3 * Math.min(1, 4 * Math.min(groups[i].share, groups[j].share)); if ((line[i] && under[j]) || (line[j] && under[i])) s += Math.max(0, 0.17 - between[a][b]) * 14 + (between[a][b] < 0.1 ? 1 : 0); } if (!pair[i][j] && ((text[i] && rim[j]) || (text[j] && rim[i])) && read(a, b) < 2.8) s += 3; } } return s; };
  const start = groups.slice(0, n).map((g, i) => g.hold ? have.indexOf(g.color) : cost[i].indexOf(Math.min(...cost[i]))), route = line.indexOf(true), starts = [start]; if (route >= 0 && !groups[route].hold) for (let k = 0; k < m; k++) starts.push(start.map((v, i) => i === route ? k : v)); let best = null, least = Infinity, seed = 7;
  for (let t = 0; t < 14; t++) starts.push(start.map((v, i) => { seed = (seed * 48271) % 2147483647; return groups[i].hold || seed % 3 === 0 ? v : (seed >> 4) % m; }));      // a few other beginnings, always the same ones: the way from the nearest colours alone can end in a bad corner
  for (const s of starts) {
    const at = [...s]; let now = sum(at, n); for (let turn = 0, on = true; on && turn < 12; turn++) {
      on = false; for (let i = 0; i < n; i++) if (!groups[i].hold) { const was = at[i]; let top = was; for (let k = 0; k < m; k++) { at[i] = k; const v = sum(at, n); if (v < now - 1e-9) { now = v; top = k; on = true; } } at[i] = top; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (at[i] !== at[j] && !groups[i].hold && !groups[j].hold) { [at[i], at[j]] = [at[j], at[i]]; const v = sum(at, n); if (v < now - 1e-9) { now = v; on = true; } else [at[i], at[j]] = [at[j], at[i]]; }
    }
    if (now < least) { least = now; best = at; }
  }
  for (let i = n; i < groups.length; i++) { const all = groups[i].hold ? [have.indexOf(groups[i].color)] : have.map((_, k) => k), v = all.map(k => sum([...best, k], i + 1)); best = [...best, all[v.indexOf(Math.min(...v))]]; }
  const out = {}; groups.forEach((g, i) => { for (const r of [...g.roles, ...g.more]) out[r] = have[best[i]]; }); done.set(key, out); if (done.size > 60) done.delete(done.keys().next().value); return out;
}
const tone = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
