// The kinds of painting: what a person with a few real paints and brushes makes of a printed map, layer after layer. land: mountains, ground: the streets of a town, houses: its houses.
// What they are called and what is printed below stands in handmade.js. trail: the paint of the route, hush: how much the painter leaves free around names.
import { step, straight, turned } from './strokes.js';

const { min, max, abs } = Math, mid = (v, a, b) => max(a, min(b, v));

export const KINDS = {
  /** A dark print, brushed lighter and lighter with a nearly dry brush. */
  snow: {
    trail: 'red', hush: 1,
    land(c) {
      const { L, n, quick } = c, { t, ridge, crest } = L, sun = c.sun(212, 40), up = (i, x, y) => t[i] + 0.13 * ridge[i] + 0.08 * crest[i] + 0.13 * (n(x, y, 9) - 0.5);
      if (!quick) c.brush('slopes', 'grey_blue', i => c.wet(i) ? 0 : (0.22 + 0.30 * step(-0.4, 1.0, ridge[i]) + 0.30 * t[i]) * (c.wood(i) ? 0.35 : 1), { other: 'blue_grey', tint: i => t[i] * 1.2 - 0.2, gap: 3.0, w: [1.3, 2.8], long: [12, 28], dry: 0.66, relief: 1.1, load: 0.8, sway: 0.04, hand: 'dry' });
      c.brush('ridges', quick ? 'sky_grey' : 'grey_blue', (i, x, y) => c.wet(i) ? 0 : step(0.22, 0.68, up(i, x, y)) * 0.95, { other: 'light_sky', tint: i => 0.25 + 0.5 * t[i], gap: 2.0, w: [1.6, 3.2], long: [7, 15], dry: 0.44, relief: 1.1, load: 0.8, sway: 0.06, hand: 'dry' });
      c.brush('snow', 'white', (i, x, y) => c.wet(i) ? 0 : step(0.42, 0.80, up(i, x, y)) * (0.30 + 0.70 * step(0.34, 0.62, sun(i))), { other: 'sky_grey', tint: i => 0.5 - sun(i), gap: quick ? 2.4 : 1.7, w: quick ? [2, 3.8] : [1.0, 2.4], long: [4, 11], dry: 0.40, relief: 1.0, load: 0.75, sway: 0.08, hand: quick ? 'dry' : 'stroke' });
      if (!quick && !c.stairs() && !L.line) c.pen('ridge lines', 'white', L.ridges({ from: 1.0, stop: 0.5, long: 6, where: i => step(0.35, 0.6, t[i]) }), { w: s => 0.35 + 0.22 * s, dry: 0.25 });
      c.lake('royal_blue', 'light_sky');
    },
    ground(c) {
      const { n, quick } = c; c.brush('snow on the fields', 'white', i => c.at(i, 'green') ? 1 : 0, { fill: 0.3, other: 'grey_blue', tint: (i, x, y) => 1.1 * n(x, y, 18) - 0.25, on: ['green'], gap: quick ? 3 : 2.2, w: quick ? [2.4, 4.6] : [1.6, 3.4], long: [8, 18], way: c.along, dry: 0.22, relief: 0.2, load: 0.85 });
      c.brush('snow in the streets', 'white', (i, x, y) => c.at(i, 'ground', 'flat') ? 0.45 + 0.45 * n(x, y, 12) : 0, { other: 'grey_blue', tint: (i, x, y) => 0.25 + 0.65 * n(x, y, 16), on: ['ground', 'flat'], gap: 2.2, w: [1.6, 3.4], long: [6, 14], way: c.along, dry: quick ? 0.42 : 0.30, relief: 0.2, load: 0.8, hand: 'dry' });
      c.lake('dark_blue', 'grey_blue');
    },
    houses(c) {
      const s = c.sun(212, 40).of; c.town({ foot: ['dark_blue', 0.45], roof: (q, h) => ['white', 'grey_blue', mid(0.95 - s(q) * 1.15 + 0.12 * (h.a - 0.5), 0, 0.72)], dry: 0.20, flat: () => ['white', 'grey_blue', 0.32], ridge: ['white', 0.30], valley: ['dark_blue', 0.28, 0.6], edge: ['dark_blue', 0.24, 0.55], wall: (w, h) => h.pick([['grey_blue', 'black', 0.35], ['umber', 'grey_blue', 0.4], ['purple', 'black', 0.45], ['brick', 'black', 0.35], ['blue_grey', 'black', 0.4]]), pane: 'black', lit: ['ice_yellow', 0.62], tree: ['deep_green', 'black', 'white'] });
    },
  },
  /** The last sun of the day: warm paint on the side that looks to the sun, cool paint in the shade. */
  glow: {
    trail: 'white', hush: 1,
    land(c) {
      const { L, n, quick } = c, { t, ridge } = L, k = c.sun(200, 24), dry = i => c.wet(i) ? 0 : 1;
      c.brush('shade', 'purple', i => dry(i) * step(0.40, 0.08, k(i)) * (0.35 + 0.65 * t[i]), { other: 'grey_blue', tint: (i, x, y) => 0.6 - t[i] + 0.4 * n(x, y, 14), gap: 2.4, w: [1.8, 3.8], long: [8, 18], dry: 0.44, relief: 0.6, load: 0.7, hand: 'dry' });
      if (!quick) c.brush('low light', 'magenta', i => dry(i) * step(0.36, 0.62, k(i)) * 0.9 * (c.wood(i) ? 0.5 : 1), { other: 'orange', tint: i => t[i] * 1.3, gap: 2.0, w: [2, 4], long: [7, 15], dry: 0.40, relief: 0.6, load: 0.7 });
      c.brush('warm light', 'light_orange', i => dry(i) * step(0.50, 0.78, k(i)) * step(quick ? 0 : 0.10, 0.45, t[i]), { other: 'yellow', tint: i => t[i] * 1.6 - 0.6, gap: quick ? 2.4 : 1.6, w: quick ? [2.2, 4.4] : [1.4, 3.2], long: [5, 12], dry: 0.36, relief: 0.7, load: 0.7 });
      c.brush('highest light', 'ice_yellow', i => dry(i) * step(0.60, 0.86, k(i)) * step(0.42, 0.72, t[i] + 0.06 * ridge[i]), { other: 'ivory', tint: i => t[i] * 2 - 1, gap: quick ? 2.0 : 1.3, w: quick ? [1.6, 3] : [0.8, 2.0], long: [3.5, 8], dry: 0.28, relief: 0.8, load: 0.6 });
      c.lake('turquoise', 'rose');
    },
    ground(c) {
      const { n } = c; c.brush('streets', 'purple', i => c.at(i, 'ground', 'road', 'flat') ? 0.9 : 0, { other: 'magenta', tint: (i, x, y) => (c.at(i, 'road') ? 0.55 : 0) + 0.7 * n(x, y, 20) - 0.15, on: ['ground', 'road', 'flat'], gap: 2.2, w: [1.6, 3.2], long: [7, 16], way: c.along, dry: 0.30, relief: 0.2, load: 0.8, hand: 'dry' });
      c.brush('parks', 'royal_blue', i => c.at(i, 'green') ? 1 : 0, { fill: 0.35, other: 'turquoise', tint: (i, x, y) => 1.1 * n(x, y, 12) - 0.25, on: ['green'], gap: 1.9, w: [1.4, 3], long: [4, 10], way: c.along, dry: 0.20, relief: 0.3, order: null }); c.lake('dark_blue', 'light_orange', { much: 0.7, run: 0.12 });
    },
    houses(c) {
      const s = c.sun(200, 22).of; c.town({ foot: ['dark_blue', 0.6, 200], roof: q => { const k = s(q); return k > 0.5 ? ['orange', 'yellow', mid((k - 0.5) * 2.2, 0, 0.9)] : ['magenta', 'dark_blue', mid(1.05 - k * 1.8, 0.05, 0.85)]; }, dry: 0.06, flat: h => ['magenta', 'light_orange', 0.2 + 0.4 * h.a], ridge: ['ice_yellow', 0.28], edge: ['purple', 0.25, 0.5], wall: w => { const k = s({ nx: w.nx, ny: w.ny, nz: 0 }); return k > 0.25 ? ['light_orange', 'ice_yellow', mid(k * 1.1 - 0.1, 0, 0.95)] : ['purple', 'dark_blue', 0.35 + 0.4 * (0.25 - k)]; }, pane: 'dark_blue', lit: ['ivory', w => s({ nx: w.nx, ny: w.ny, nz: 0 }) > 0.25 ? 0.75 : 0.14], tree: ['deep_green', 'royal_purple', 'yellow'] });
    },
  },
  /** Thin paint that runs, on a white print. */
  water: {
    trail: 'red', hush: 0,
    land(c) {
      const { L, n, quick } = c, { t } = L, sun = c.sun(212, 38);
      c.wash('meadows', 'lime', 'light_green', (i, x, y) => 0.98 - 1.7 * t[i] + 0.35 * n(x, y, 24), { cover: 0.62, rim: 0.26, pool: 0.8, rag: 0.55, soft: 0.35, bloom: 0.6, blend: 0.8, grain: 0.10 });
      if (!quick) c.wash('slopes', 'ochre', 'rose', (i, x, y) => 1.18 - abs(t[i] - 0.5) * 2.5 + 0.3 * (n(x, y, 18) - 0.5), { cover: 0.50, rim: 0.24, pool: 0.9, rag: 0.7, soft: 0.6, bloom: 0.4, blend: 0.9, grain: 0.12 });
      c.wash('shade', 'grey_blue', 'purple', (i, x, y) => step(0.25, 0.9, t[i]) * 0.42 + 0.55 * step(0.56, 0.16, sun(i)) + 0.14 * (n(x, y, 12) - 0.5), { cover: 0.64, rim: 0.24, pool: 0.9, rag: 0.35, soft: 0.45, bloom: 0.3, blend: 1.1, grain: 0.12 });
      if (!quick) c.wash('deep shade', 'dark_blue', 'purple', (i, x, y) => step(0.30, 0.06, sun(i)) * 0.85 + 0.2 * (n(x, y, 8) - 0.5), { cover: 0.34, rim: 0.12, pool: 0.6, rag: 0.4, soft: 0.5, blend: 0.8 });
      c.wash('woods', 'deep_green', 'olive', (i, x, y) => (c.wood(i) ? 0.95 : 0) + 0.1 * (n(x, y, 7) - 0.5), { cover: 0.58, rim: 0.30, pool: 0.6, rag: 0.45, soft: 0.25, bloom: 0.4, blend: 0.8, grain: 0.12 });
      c.lake('sky', 'royal_blue', { cover: 0.82, few: true });
    },
    ground(c) {
      const { n } = c; c.wash('squares', 'sand', 'rose', (i, x, y) => (c.at(i, 'ground', 'flat') ? 0.35 : 0) + 0.75 * n(x, y, 16), { on: ['ground', 'flat', 'road'], cover: 0.36, rim: 0.12, rag: 0.8, soft: 0.8, blend: 0.8 });
      c.wash('parks', 'lime', 'light_green', i => c.at(i, 'green') ? 1 : 0.1, { on: ['green'], cover: 0.62, rim: 0.22, rag: 0.25, soft: 0.3, bloom: 0.6, blend: 1, slip: 0.35 }); c.lake('sky', 'royal_blue', { cover: 0.8, few: true });
    },
    houses(c) {
      const s = c.sun(212, 40).of; c.town({ foot: ['grey_blue', 0.42, 212], roof: (q, h) => { const [a, b, m] = h.pick([['terracotta', 'orange', 0.4], ['orange', 'rose', 0.5], ['brick', 'rose', 0.3], ['terracotta', 'ochre', 0.5], ['rose', 'orange', 0.3], ['grey_blue', 'rose', 0.25]]); return [a, b, m, s(q) * 0.5 - 0.3]; }, cover: 0.68, dry: 0.05, flat: h => h.pick([['grey_blue', 'rose', 0.3], ['sand', 'rose', 0.3]]), edge: ['dark_brick', 0.22, 0.5], ridge: ['dark_brick', 0.2, 0.35], wall: (w, h) => { const k = s({ nx: w.nx, ny: w.ny, nz: 0 }); return k > 0.35 ? [...h.pick([['ice_yellow', 'white', 0.5], ['rose', 'white', 0.55], ['light_sky', 'white', 0.55], ['sand', 'white', 0.5], ['white', 'ivory', 0.5]]), 0, 0.45] : ['grey_blue', 'purple', 0.35, 0, 0.42]; }, pane: 'grey_blue', gloss: 0.1, tree: ['light_green', 'deep_green', 'lime'], leaves: 0.8 });
    },
  },
  /** Black ink and a little colour, as drawn on the way. */
  ink: {
    trail: 'red', hush: 0.8,
    land(c) {
      const { L, n, quick } = c, { t, lean } = L, sun = c.sun(212, 42);
      c.wash('sky in the shade', 'grey_blue', 'purple', (i, x, y) => 0.95 * step(0.52, 0.18, sun(i)) + 0.18 * (n(x, y, 14) - 0.5), { cover: 0.52, rim: 0.24, pool: 0.6, rag: 0.5, soft: 0.35, blend: 1.0, hush: 0 });
      c.wash('meadows', 'lime', 'ochre', (i, x, y) => 0.86 - 1.6 * t[i] + 0.55 * (n(x, y, 20) - 0.3), { cover: 0.46, rim: 0.20, pool: 0.5, rag: 0.8, soft: 0.4, bloom: 0.5, blend: 0.9, hush: 0 });
      c.brush('hatching', 'black', (i, x, y) => c.wet(i) ? 0 : step(0.50, 0.22, sun(i)) * step(0.10, 0.4, lean[i]), { kind: 'pen', way: turned('down', 14), gap: quick ? 2.8 : 1.7, w: [0.22, 0.30], long: [4, 9], stop: 0.35, dry: 0.12, relief: 0, order: null, sway: 0.03, hand: 'pen' });
      if (!quick) c.brush('darkest hatching', 'black', i => c.wet(i) ? 0 : step(0.20, 0.04, sun(i)) * step(0.3, 0.7, lean[i]) * 0.8, { kind: 'pen', way: turned('down', -38), gap: 1.7, w: [0.22, 0.30], long: [2.5, 5], stop: 0.4, relief: 0, order: null, sway: 0.03, hand: 'pen' });
      if (!c.rims('rims of the layers', 'black', { every: quick ? 3 : 1, w: s => 0.2 + 0.14 * s, dry: 0.1 }) && !c.rings('rings around the route', 'black', { n: quick ? 3 : 6, w: s => 0.2 + 0.2 * s, dry: 0.1 })) c.pen('ridges', 'black', L.ridges({ from: 0.8, stop: 0.30, long: quick ? 9 : 5 }), { w: s => 0.30 + 0.22 * s, dry: 0.1 });
      c.scribble('woods', 'black', i => c.wood(i) ? 1 : 0, { gap: quick ? 3.4 : 2.3 }); c.lake('sky', 'light_sky', { cover: 0.7, shore: ['black', 0.28], few: true, rings: quick ? 0 : 1 });
    },
    ground(c) {
      const { n } = c; c.wash('parks', 'olive', 'ochre', (i, x, y) => c.at(i, 'green') ? 0.65 + 0.4 * n(x, y, 10) : 0.1, { on: ['green'], cover: 0.36, rim: 0.2, rag: 0.8, soft: 0.4, bloom: 0.4, blend: 0.8, slip: 0.5 }); c.lake('sky', 'light_sky', { cover: 0.7, shore: ['black', 0.28], few: true, rings: 2 });
    },
    houses(c) {
      const s = c.sun(212, 40).of; c.town({ foot: ['black', 0.32, 212], roof: (q, h) => h.a < 0.42 ? ['terracotta', 'orange', 0.3, s(q) * 0.4 - 0.2, 0.62] : ['white', 'grey_blue', mid(0.8 - s(q), 0, 0.5), 0, 0.7], dry: 0.10, flat: () => ['white', 'grey_blue', 0.12], hatch: (q, h) => s(q) < 0.55 ? ['black', 0.22, 0.62] : null, ridge: ['black', 0.28], edge: ['black', 0.30], valley: ['black', 0.26], wall: w => { const k = s({ nx: w.nx, ny: w.ny, nz: 0 }); return k > 0.3 ? ['white', 'ivory', 0.3] : ['white', 'grey_blue', 0.45]; }, outline: ['black', 0.20], pane: 'black', tree: ['olive', 'ochre', 'olive'], leaves: 0.5, loops: true });
    },
  },
  /** A hand-drawn map from two hundred years ago. */
  atlas: {
    trail: 'red', hush: 0.9,
    land(c) {
      const { L, n, quick } = c, { t, lean, ridge } = L, sun = c.sun(140, 40);
      c.brush('paper light', 'ivory', (i, x, y) => c.wet(i) ? 0 : 0.30 + 0.75 * step(0.45, 0.8, sun(i)) * (0.5 + n(x, y, 18)), { other: 'white', tint: i => t[i], gap: 2.6, w: [2, 4], long: [7, 14], dry: 0.42, relief: 0.4, load: 0.8, hand: 'dry' });
      c.wash('age', 'tan', 'ochre', (i, x, y) => 0.2 + 0.7 * n(x, y, 34), { cover: 0.20, rim: 0.12, pool: 0.5, rag: 0.8, soft: 0.8, blend: 1, hush: 0.4 });
      c.brush('hachures', 'umber', (i, x, y) => c.wet(i) ? 0 : step(0.12, 0.55, lean[i]) * (0.22 + 0.78 * step(0.72, 0.30, sun(i))) * step(1.2, 0.2, ridge[i]), { kind: 'pen', way: 'down', gap: quick ? 2.4 : 1.2, w: quick ? [0.28, 0.38] : [0.22, 0.30], thick: i => 0.75 + 0.8 * step(0.62, 0.2, sun(i)), long: [3.6, 6.5], stop: 0.12, relief: 0, order: 'high', sway: 0.02, taper: 0.45, hand: 'pen' });
      c.trees('woods', 'atlas', { gap: quick ? 4.2 : 2.2 }); c.lake('blue_grey', 'light_sky', { cover: 0.85, shore: ['dark_blue', 0.30], rings: quick ? 1 : 3, few: true });
    },
    ground(c) {
      const { n } = c; c.brush('paper light', 'ivory', (i, x, y) => c.at(i, 'ground', 'flat', 'road') ? 0.35 + 0.5 * n(x, y, 18) + (c.at(i, 'road') ? 0.6 : 0) : 0, { on: ['ground', 'flat', 'road'], gap: 2.0, w: [1.4, 3], long: [6, 14], way: c.along, dry: 0.36, relief: 0.2, hand: 'dry' });
      c.wash('parks', 'olive', 'ochre', i => c.at(i, 'green') ? 1 : 0, { on: ['green'], cover: 0.42, rim: 0.25, rag: 0.3, soft: 0.3, blend: 0.8 }); if (!c.quick) c.trees('trees in the parks', 'atlas', { gap: 2.6, where: i => c.at(i, 'green') ? 0.8 : 0 }); c.lake('blue_grey', 'light_sky', { cover: 0.85, shore: ['dark_blue', 0.30], rings: 3, few: true });
    },
    houses(c) {
      const s = c.sun(140, 40).of; c.town({ foot: ['umber', 0.5, 140], roof: (q, h) => h.mark ? ['dark_brick', 'red', 0.35, s(q) * 0.4 - 0.2] : ['rose', 'red', 0.12 + 0.25 * h.a, s(q) * 0.4 - 0.25], dry: 0.10, flat: h => ['rose', 'sand', 0.3 + 0.3 * h.a], edge: ['umber', 0.28], ridge: ['umber', 0.22, 0.8], wall: () => ['ivory', 'sand', 0.25], outline: ['umber', 0.16], pane: 'umber', tree: ['olive', 'umber', 'lime'] });
    },
  },
  /** Every height has its own colour, from the night below to the last light on the peaks. */
  layers: {
    trail: 'white', lineTrail: 'dark_blue', hush: 1, ramp: [['dark_blue', 'purple', 0.35], ['purple', 'magenta', 0.35], ['magenta', 'red', 0.25], ['red', 'orange', 0.45], ['orange', 'light_orange', 0.45], ['light_orange', 'yellow', 0.65], ['yellow', 'ice_yellow', 0.6], ['ivory', 'white', 0.4]],
    land(c) {
      const { L, n, quick } = c, { t } = L, R = this.ramp, F = c.stairs(), N = Math.min(quick ? 5 : 8, F?.n ?? 8), lv = i => mid(t[i], 0, 0.9999) * N, seam = i => mid(L.lean[i] * N / (L.hi - L.lo) * 0.4, 0.02, 0.14); for (let k = 0; k < N; k++) { const [a, b, m] = R[Math.round(k / (N - 1) * 7)];
        c.brush(L.line ? `band ${k + 1}` : `height ${k + 1}`, a, i => c.wet(i) ? 0 : F ? Math.min(N - 1, F.of(i) * N / F.n | 0) === k ? 1 : 0 : (k ? step(k - 0.02, k + seam(i), lv(i)) : 1) * (k < N - 1 ? step(k + 1.02, k + 1 - seam(i), lv(i)) : 1), { other: b, tint: (i, x, y) => m + 0.5 * (n(x, y, 10) - 0.5), way: 'level', fill: m, gap: quick ? 2.6 : 1.5, w: quick ? [2.8, 5] : [1.3, 2.6], long: [7, 18], stop: 0.5, dry: 0.14, relief: 0.15, load: 0.85, sway: 0.03, order: null, vary: 0.12 }); } c.lake('turquoise', 'light_sky');
    },
    ground(c) {
      const { n } = c; c.brush('streets', 'dark_blue', i => c.at(i, 'ground', 'flat', 'road') ? 1 : 0, { fill: 0.2, other: 'purple', tint: (i, x, y) => (c.at(i, 'road') ? 0.75 : 0.1) + 0.5 * (n(x, y, 14) - 0.5), on: ['ground', 'flat', 'road'], way: c.along, gap: 1.8, w: [1.4, 3], long: [7, 16], dry: 0.18, relief: 0.1 });
      c.brush('parks', 'turquoise', i => c.at(i, 'green') ? 1 : 0, { fill: 0.5, other: 'deep_green', tint: (i, x, y) => 0.35 + 0.6 * n(x, y, 7), on: ['green'], gap: 1.5, w: [1.2, 2.4], long: [2.5, 6], dry: 0.12, relief: 0.1, order: null }); c.lake('turquoise', 'light_sky');
    },
    houses(c) {
      const R = this.ramp, s = c.sun(212, 40).of, H = c.high, col = h => { const k = mid(H(h) * 5.6 + 1.6 + (h.a - 0.5) * 0.7, 0, 6.999), a = R[k | 0]; return a; }; c.town({ foot: ['black', 0.45], roof: (q, h) => { const [a, b, m] = col(h); return [a, b, m, s(q) * 0.5 - 0.25]; }, dry: 0.04, ridge: ['ivory', 0.22, 0.7], wall: (w, h) => { const [a, b, m] = col(h), k = s({ nx: w.nx, ny: w.ny, nz: 0 }); return [a, b, m, k * 0.4 - 0.3]; }, pane: 'dark_blue', lit: ['ice_yellow', 0.35], tree: ['turquoise', 'deep_green', 'light_sky'] });
    },
  },
  /** Oil paint, thick enough to see every stroke. */
  thick: {
    trail: 'white', hush: 1,
    land(c) {
      const { L, n, roll, quick } = c, t = L.line ? L.t.map(v => v * 0.68) : L.t, sun = c.sun(205, 34), LOW = [['deep_green', 'light_green'], ['lime', 'deep_yellow'], ['turquoise', 'deep_green'], ['olive', 'lime'], ['ochre', 'yellow']], MID = [['turquoise', 'light_sky'], ['purple', 'sky'], ['rose', 'light_orange'], ['sky', 'white'], ['pink', 'rose']], TOP = [['white', 'ivory'], ['light_sky', 'white'], ['ivory', 'rose'], ['white', 'light_sky']], DARK = [['royal_blue', 'purple'], ['dark_blue', 'turquoise'], ['purple', 'magenta']];
      const choose = (i, x, y) => { const k = t[i] + 0.16 * (n(x, y, 14) - 0.5) + 0.08 * (roll() - 0.5), g = sun(i) < 0.40 ? DARK : k < 0.36 ? LOW : k < 0.66 ? MID : TOP, q = g[mid((n(x + 40, y, 15) * 1.5 - 0.25 + 0.16 * (roll() - 0.5)) * g.length | 0, 0, g.length - 1)]; return [...q, roll() * 0.7]; };
      c.brush('first strokes', 'royal_blue', i => c.wet(i) ? 0 : 1, { choose, gap: quick ? 3.0 : 2.1, w: quick ? [3, 5.2] : [1.8, 3.4], long: quick ? [10, 20] : [8, 17], dry: 0.06, relief: 0, load: 0.95, sway: 0.22, order: null, vary: 0.22, fat: 1 });
      if (!quick) c.brush('light on top', 'ivory', i => c.wet(i) ? 0 : 0.42 * step(0.6, 0.9, sun(i)) * (0.3 + t[i]), { other: 'yellow', tint: (i, x, y) => 1.2 - t[i] * 1.4, gap: 2.0, w: [1, 2.2], long: [3, 7], dry: 0.08, relief: 0, sway: 0.2, order: null, fat: 1 });
      c.lake('turquoise', 'light_sky', { much: 0.8, fat: 1 });
    },
    ground(c) {
      const { n, roll } = c, G = [['ochre', 'yellow'], ['rose', 'ivory'], ['purple', 'rose'], ['sand', 'ivory'], ['tan', 'light_orange']], choose = (i, x, y) => { const q = c.at(i, 'green') ? [['light_green', 'lime'], ['lime', 'deep_yellow'], ['deep_green', 'light_green'], ['olive', 'lime']][roll() * 4 | 0] : c.at(i, 'road') ? ['ivory', 'rose'] : G[mid((n(x, y, 14) * 1.3 - 0.15) * 5 + roll() - 0.5 | 0, 0, 4)]; return [...q, roll() * 0.8]; };
      c.brush('streets and parks', 'ochre', i => c.wet(i) ? 0 : 1, { choose, way: c.along, on: ['ground', 'road', 'flat', 'green'], slip: 0.3, gap: c.quick ? 2.5 : 1.7, w: c.quick ? [2.4, 4.4] : [1.5, 3], long: c.quick ? [6, 14] : [4, 10], dry: 0.05, relief: 0, sway: 0.2, order: null, vary: 0.2, fat: 1 }); c.lake('turquoise', 'light_sky', { much: 0.8, fat: 1 });
    },
    houses(c) {
      const { roll } = c, W = [['orange', 'light_orange'], ['red', 'orange'], ['light_orange', 'yellow'], ['magenta', 'red'], ['terracotta', 'orange'], ['pink', 'rose']]; c.town({ foot: ['dark_blue', 0.6, 205], roof: (q, h) => [...h.pick(W), 0.4], dry: 0.02, fat: (q, h) => [...(roll() < 0.6 ? h.pick(W) : W[roll() * W.length | 0]), roll()], flat: h => h.pick([['purple', 'rose', 0.4], ['turquoise', 'light_sky', 0.5], ['rose', 'ivory', 0.5]]), ridge: ['yellow', 0.4], wall: (w, h) => [...h.pick([['ivory', 'yellow'], ['ice_yellow', 'white'], ['light_sky', 'white'], ['rose', 'ivory'], ['white', 'ivory']]), 0.35], pane: 'dark_blue', tree: ['deep_green', 'light_green', 'deep_yellow'] });
    },
  },
  /** A black print with fine golden lines. */
  gold: {
    trail: 'ivory', hush: 1,
    land(c) {
      const { L, quick } = c, { t, ridge } = L, rims = c.rims('rims of the layers', 'gold', { every: quick ? 2 : 1, w: s => 0.22 + 0.3 * s, dry: 0.04 }) || c.rings('rings around the route', 'gold', { n: quick ? 5 : 9, w: s => 0.2 + 0.6 * s, dry: 0.04 }); if (!rims) c.brush('shimmer', 'gold', i => c.wet(i) ? 0 : step(0.5, 1.6, ridge[i]) * (0.35 + 0.65 * t[i]), { gap: 2.2, w: [1.0, 2.2], long: [5, 12], dry: 0.80, relief: 1.3, load: 0.7, hand: 'dry' });
      if (!quick && !rims) c.pen('fine lines down the slopes', 'gold', L.ridges({ scale: 1.2, from: 0.8, stop: 0.35, long: 4, apart: 1.5 }), { w: s => 0.22 + 0.08 * s, dry: 0.2 });
      if (!rims) c.pen('ridges', 'gold', L.ridges({ from: 0.7, stop: 0.22, long: quick ? 9 : 6 }), { w: s => 0.36 + 0.42 * s, dry: 0.02 }); c.lake('dark_blue', 'gold', { run: 0, shore: ['gold', 0.34], rings: quick ? 0 : 1, few: true });
    },
    ground(c) { c.brush('streets', 'gold', i => c.at(i, 'road') ? 0.8 : 0, { on: ['road'], way: c.along, gap: 1.6, w: [0.8, 1.6], long: [6, 14], dry: 0.76, relief: 0.2, hand: 'dry' }); c.lake('dark_blue', 'gold', { run: 0, shore: ['gold', 0.34], rings: 2, few: true }); },
    houses(c) { c.town({ ridge: ['gold', 0.30], edge: ['gold', 0.26], valley: ['gold', 0.2, 0.6], roof: (q, h) => h.mark ? ['gold', 'gold', 0, 0, 0.9] : null, dry: 0.12, pane: 'black', lit: ['gold', 0.42], bare: true, tree: ['gold', 'gold', 'gold'], stipple: true }); },
  },
  /** Flat, friendly colours, with a little tree for every wood. */
  story: {
    trail: 'red', hush: 0.9,
    land(c) {
      const { L, n, quick } = c, { t } = L, sun = c.sun(205, 40), lv = (i, x, y) => t[i] + 0.10 * (n(x, y, 12) - 0.5), o = { way: 'level', gap: quick ? 2.6 : 1.7, w: quick ? [2.6, 4.6] : [1.6, 3], long: [5, 12], stop: 0.5, dry: 0.04, relief: 0, order: null, vary: 0.05, fill: 0.5 }, band = (a, b) => (i, x, y) => c.wet(i) ? 0 : lv(i, x, y) >= a && lv(i, x, y) < b ? 1 : 0, shade = i => (sun(i) < 0.46 ? 0.42 : 0);
      c.brush('meadows', 'lime', band(-1, 0.30), { ...o, other: 'ice_yellow', tint: i => 0.55 - shade(i) }); c.brush('hills', 'light_green', band(0.28, 0.54), { ...o, other: 'ivory', tint: i => 0.55 - shade(i) }); c.brush('mountains', 'purple', band(0.52, 0.80), { ...o, other: 'white', tint: i => 0.62 - shade(i) });
      c.brush('snow', 'white', band(0.78, 2), { ...o, other: 'light_sky', tint: i => shade(i) * 0.9, long: [3, 8], way: 'down' }); c.lake('light_sky', 'white', { waves: true, shore: ['turquoise', 0.35] });
      if (!quick) c.dots('flowers', ['white', 'pink', 'deep_yellow'], (i, x, y) => c.wet(i) || c.wood(i) || t[i] > 0.26 ? 0 : step(0.55, 0.75, n(x, y, 9)), { gap: 1.9, w: [0.35, 0.5] }); c.trees('fir trees', 'story', { gap: quick ? 5.4 : 3.0 });
    },
    ground(c) {
      const { n } = c, o = { way: c.along, gap: 1.8, w: [1.4, 2.8], long: [5, 12], dry: 0.04, relief: 0, order: null, vary: 0.05, fill: 0.5 }; c.brush('squares', 'sand', i => c.at(i, 'ground', 'flat') ? 1 : 0, { ...o, other: 'white', tint: () => 0.6, on: ['ground', 'flat'] }); c.brush('streets', 'white', i => c.at(i, 'road') ? 1 : 0, { ...o, on: ['road'] }); c.brush('parks', 'lime', i => c.at(i, 'green') ? 1 : 0, { ...o, other: 'ice_yellow', tint: (i, x, y) => 0.7 * n(x, y, 9), on: ['green'] });
      if (!c.quick) c.dots('flowers', ['white', 'pink', 'deep_yellow'], (i, x, y) => c.at(i, 'green') ? step(0.5, 0.7, n(x, y, 7)) : 0, { gap: 1.7, w: [0.3, 0.45] }); c.lake('light_sky', 'white', { waves: true, shore: ['turquoise', 0.35] });
    },
    houses(c) {
      const s = c.sun(205, 40).of, lit = w => (s({ nx: w.nx, ny: w.ny, nz: 0 }) > 0.3 ? 0 : -0.16); c.town({ foot: ['purple', 0.30, 205], roof: (q, h) => [...h.pick([['red', 'rose', 0.25], ['light_orange', 'rose', 0.25], ['turquoise', 'white', 0.2], ['orange', 'red', 0.4], ['purple', 'rose', 0.35], ['terracotta', 'orange', 0.6]]), s(q) * 0.35 - 0.2], dry: 0, flat: h => h.pick([['light_sky', 'white', 0.5], ['rose', 'white', 0.5], ['sand', 'white', 0.4]]), ridge: ['white', 0.30], wall: (w, h) => [...h.pick([['rose', 'white', 0.55], ['ice_yellow', 'white', 0.35], ['light_sky', 'white', 0.55], ['light_green', 'white', 0.72], ['light_orange', 'white', 0.62], ['white', 'ivory', 0.3], ['purple', 'white', 0.72]]), lit(w)], pane: 'dark_blue', frame: 'white', tree: ['light_green', 'deep_green', 'lime'] });
    },
  },
  /** Moonlight on the slopes, and light behind the windows. */
  night: {
    trail: 'ice_yellow', halo: ['orange', 'yellow'], hush: 1,
    land(c) {
      const { L, n, quick } = c, { t, ridge } = L, m = c.sun(325, 30), dry = i => c.wet(i) ? 0 : 1; c.brush('night', 'dark_blue', (i, x, y) => dry(i) * (0.62 + 0.38 * n(x, y, 20)), { fill: 0.2, other: 'royal_blue', tint: (i, x, y) => t[i] * 0.9 + 0.4 * (n(x, y, 12) - 0.5), gap: 2.6, w: [2, 4], long: [8, 20], dry: 0.24, relief: 0.3, load: 0.85 });
      c.brush('moonlight', 'grey_blue', i => dry(i) * step(0.42, 0.70, m(i)) * (0.35 + 0.65 * step(0, 0.5, t[i])) * (c.wood(i) ? 0.5 : 1), { other: 'light_sky', tint: i => t[i] * 1.4 - 0.4, gap: quick ? 3.0 : 1.7, w: quick ? [2, 4] : [1.2, 2.8], long: [6, 13], dry: 0.42, relief: 0.8, load: 0.7 });
      c.brush('brightest edges', 'light_sky', i => dry(i) * step(0.58, 0.85, m(i)) * step(0.35, 0.7, t[i] + 0.08 * ridge[i]), { other: 'white', tint: i => t[i] * 1.6 - 0.7, gap: quick ? 2.2 : 1.5, w: quick ? [1.2, 2.6] : [0.7, 1.7], long: [3, 8], dry: 0.34, relief: 0.9, load: 0.6 }); if (!quick && !L.line && !c.rims('rims of the layers', 'light_sky', { from: 0.45, w: s => 0.1 + 0.22 * s, dry: 0.2 })) c.pen('ridge lines', 'white', L.ridges({ from: 1.1, stop: 0.6, long: 6, where: i => step(0.35, 0.6, t[i]) }), { w: s => 0.24 + 0.14 * s, dry: 0.3 }); c.lake('royal_blue', 'light_sky');
    },
    ground(c) {
      const { n } = c; c.brush('night', 'dark_blue', i => c.at(i, 'ground', 'flat', 'green') ? 0.9 : 0, { fill: 0.2, other: 'royal_purple', tint: (i, x, y) => 0.8 * n(x, y, 14), on: ['ground', 'flat', 'green'], way: c.along, gap: 1.9, w: [1.6, 3.2], long: [6, 14], dry: 0.24, relief: 0.2 });
      c.brush('lamps', 'orange', i => c.at(i, 'road') ? 0.95 : 0, { other: 'yellow', tint: (i, x, y) => 1.1 * n(x, y, 8) - 0.1, on: ['road'], slip: 0.4, way: c.along, gap: 1.2, w: [0.9, 2.0], long: [4, 10], dry: 0.42, relief: 0, hand: 'dry' }); c.lake('royal_blue', 'yellow', { much: 0.55, run: 0.06 });
    },
    houses(c) {
      const s = c.sun(325, 34).of; c.town({ foot: ['orange', 0.5, undefined, 2.2], roof: (q, h) => ['dark_blue', 'grey_blue', mid(s(q) * 1.15 - 0.30 + 0.2 * (h.a - 0.5), 0, 0.85)], dry: 0.10, flat: () => ['dark_blue', 'grey_blue', 0.25], ridge: ['light_sky', 0.26, 0.9], wall: (w, h) => h.pick([['royal_purple', 'dark_blue', 0.4], ['dark_blue', 'black', 0.3], ['purple', 'dark_blue', 0.5], ['umber', 'dark_blue', 0.4]]), pane: 'black', lit: ['ice_yellow', 0.72], tree: ['deep_green', 'dark_blue', 'grey_blue'] });
    },
  },
  /** On a coloured print: every part gets darker in its hollows and lighter on its edges, in paints that suit its own colour. */
  shade: {
    trail: null, hush: 1,
    land(c) {
      const { L, n, quick } = c, { t, ridge, crest } = L, sun = c.sun(212, 40), dry = i => c.wet(i) ? 0 : 1, light = (k = 0) => i => { const q = c.tone(i); return [q.light, 'white', mid(k + t[i] * 0.5, 0, 0.8)]; };
      c.wash('hollows', c.deep, c.deep, (i, x, y) => dry(i) * (0.46 + 0.40 * step(0.25, -0.9, ridge[i]) + 0.22 * step(0.5, 0.15, sun(i)) + 0.14 * (n(x, y, 10) - 0.5)), { cover: quick ? 0.34 : 0.42, rim: 0.04, pool: 1.1, rag: 0.25, soft: 0.6, blend: 0, grain: 0.08 });
      if (!quick) c.brush('shaded side', c.deep, i => dry(i) * step(0.40, 0.10, sun(i)) * step(0.12, 0.5, L.lean[i]) * 0.8, { gap: 2.1, w: [1.2, 2.8], long: [6, 14], dry: 0.60, relief: 0.4, load: 0.7, hand: 'dry' });
      c.brush('light on the slopes', 'ivory', (i, x, y) => dry(i) * step(0.44, 0.74, sun(i) + 0.05 * ridge[i]) * (0.45 + 0.4 * n(x, y, 12)), { choose: light(0), gap: quick ? 2.6 : 1.8, w: quick ? [2, 4] : [1.2, 2.8], long: [5, 13], dry: 0.56, relief: 1.1, load: 0.75, sway: 0.05, hand: 'dry' });
      c.brush('light on the edges', 'ivory', i => dry(i) * step(0.5, 1.5, ridge[i] + 0.35 * L.fine[i]) * (0.4 + 0.6 * step(0.3, 0.6, sun(i))), { choose: light(0.3), gap: 1.7, w: [0.9, 2.0], long: [4, 10], dry: 0.44, relief: 1.2, load: 0.7, hand: 'dry' });
      c.brush('peaks', 'white', (i, x, y) => dry(i) * step(0.62, 0.9, t[i] + 0.10 * ridge[i] + 0.06 * crest[i] + 0.08 * (n(x, y, 8) - 0.5)) * (0.4 + 0.6 * step(0.3, 0.6, sun(i))), { other: 'ivory', tint: () => 0.2, gap: quick ? 2.0 : 1.5, w: [1.0, 2.4], long: [3.5, 9], dry: 0.36, relief: 1.0, load: 0.75, hand: quick ? 'dry' : 'stroke' });
      if (!quick && !c.stairs() && !L.line) c.pen('ridge lines', 'white', L.ridges({ from: 1.0, stop: 0.5, long: 6, where: i => step(0.35, 0.65, t[i]) }), { w: s => 0.24 + 0.16 * s, dry: 0.3 });
    },
    ground(c) {
      const { n } = c; c.brush('light on the ground', 'ivory', (i, x, y) => c.wet(i) ? 0 : c.at(i, 'green') ? 0.5 * n(x, y, 7) + 0.15 : c.at(i, 'road') ? 0.55 : 0.18 + 0.3 * n(x, y, 14), { choose: i => { const q = c.tone(i); return [q.light, 'white', 0.2]; }, way: c.along, gap: 2.2, w: [1.2, 2.8], long: [5, 13], dry: 0.60, relief: 0.4, load: 0.75, hand: 'dry' });
    },
    houses(c) {
      const deep = c.deep; c.town({ bare: true, foot: [deep, 0.5], roof: () => null, tiles: [deep, 0.2, 0.32], valley: [deep, 0.26, 0.7], edge: [deep, 0.22, 0.55], ridge: ['ivory', 0.26, 0.9], pane: deep === 'dark_blue' ? 'dark_blue' : 'german_grey', gloss: 0.7, lit: ['yellow', 0.08], frame: 'ivory', tree: [c.tones.green?.dark || 'deep_green', 'lime', c.tones.green?.light || 'lime'], stipple: true });
    },
  },
  /** As it is outside: woods, meadows, rock, plastered walls and tiled roofs. */
  nature: {
    trail: 'red', hush: 0.9,
    land(c) {
      const { L, n, quick } = c, { t, ridge, lean } = L, sun = c.sun(212, 40), rock = i => step(0.35, 0.75, t[i] + 0.35 * (lean[i] - 0.5)), dry = i => c.wet(i) ? 0 : 1;
      if (!quick) c.wash('hollows', 'umber', 'dark_blue', (i, x, y) => 0.55 + 0.35 * step(0.3, -0.8, ridge[i]) + 0.15 * (n(x, y, 10) - 0.5), { cover: 0.42, rim: 0.05, pool: 1.0, rag: 0.4, soft: 0.8, blend: 0.8 });
      c.brush('grass', 'olive', (i, x, y) => dry(i) * (1 - rock(i)) * 0.95, { other: 'lime', tint: (i, x, y) => 1.2 * n(x, y, 13) - 0.2 + 0.4 * (sun(i) - 0.5), fill: 0.3, gap: quick ? 2.6 : 1.6, w: quick ? [2.6, 5] : [1.4, 3], long: [4, 10], dry: 0.20, relief: 0.4, load: 0.8 });
      c.brush('rock', 'sky_grey', (i, x, y) => dry(i) * rock(i) * (0.35 + 0.65 * step(0.35, 0.65, sun(i))) * 0.85, { other: 'sand', tint: (i, x, y) => 1.1 * n(x, y, 9) - 0.2, gap: 1.9, w: [1.2, 2.8], long: [5, 12], dry: 0.50, relief: 1.2, load: 0.75, hand: 'dry' });
      if (!quick) c.brush('light on the rock', 'ivory', i => dry(i) * rock(i) * step(0.55, 0.85, sun(i)) * 0.8, { other: 'white', tint: i => t[i], gap: 1.6, w: [0.7, 1.7], long: [3, 8], dry: 0.50, relief: 1.2, load: 0.7, hand: 'dry' });
      c.brush('snow', 'white', (i, x, y) => dry(i) * step(0.70, 0.92, t[i] + 0.15 * (n(x, y, 8) - 0.5) - 0.08 * ridge[i]), { gap: quick ? 2.2 : 1.5, w: quick ? [1.8, 3.6] : [1, 2.4], long: [3, 8], dry: 0.22, relief: 0.2 });
      c.dabs('woods', [['deep_green', 'olive'], ['olive', 'deep_green'], ['deep_green', 'black']], i => c.wood(i) ? 1 : 0, { gap: quick ? 2.6 : 1.15, w: quick ? [2.2, 3.8] : [1.0, 1.8] }); if (!quick) c.dabs('light on the trees', [['lime', 'olive'], ['olive', 'lime']], i => c.wood(i) ? 0.7 : 0, { gap: 1.4, w: [0.45, 0.9], shift: [-0.25, 0.25] }); c.lake('turquoise', 'light_sky', { shore: ['ivory', 0.3, 0.5] });
    },
    ground(c) {
      const { n } = c; c.coat('squares', 'sand', 'sky_grey', ['ground', 'flat']); c.coat('streets', 'sky_grey', 'sand', ['road'], { blend: 0.5 }); c.coat('lawns', 'olive', 'lime', ['green']);
      if (!c.quick) c.brush('light in the streets', 'ivory', (i, x, y) => c.at(i, 'ground', 'flat', 'road') ? 0.25 + 0.4 * n(x, y, 9) : 0, { other: 'tan', tint: (i, x, y) => 0.8 * n(x, y, 13), on: ['ground', 'flat', 'road'], way: c.along, gap: 1.8, w: [1.0, 2.2], long: [4, 10], dry: 0.50, relief: 0.2, hand: 'dry', cover: 0.7 });
      if (!c.quick) c.brush('grass', 'lime', (i, x, y) => c.at(i, 'green') ? 0.6 : 0, { other: 'olive', tint: (i, x, y) => 1.3 * n(x, y, 8) - 0.2, on: ['green'], gap: 1.2, w: [0.6, 1.4], long: [1.5, 4], dry: 0.24, relief: 0.2, order: null }); c.lake('turquoise', 'light_sky', { shore: ['ivory', 0.26, 0.5] });
    },
    houses(c) {
      const s = c.sun(212, 40).of; c.town({ foot: ['umber', 0.55], roof: (q, h) => h.mark && h.a > 0.6 ? ['blue_grey', 'light_green', 0.25, s(q) * 0.45 - 0.25] : [...h.pick([['terracotta', 'brick', 0.35], ['terracotta', 'orange', 0.16], ['brick', 'dark_brick', 0.45], ['terracotta', 'dark_brick', 0.5], ['brick', 'umber', 0.3], ['terracotta', 'sand', 0.22], ['brick', 'sand', 0.2]]), s(q) * 0.5 - 0.28], dry: 0.02, flat: h => h.pick([['sky_grey', 'sand', 0.3], ['sea_grey', 'sky_grey', 0.5], ['tan', 'sky_grey', 0.5]]), tiles: ['dark_brick', 0.22, 0.38], ridge: ['sand', 0.24, 0.6], edge: ['umber', 0.22, 0.55], valley: ['umber', 0.26, 0.7], wall: (w, h) => [...h.pick([['ivory', 'white', 0.3], ['ivory', 'ice_yellow', 0.55], ['ivory', 'light_orange', 0.26], ['ivory', 'rose', 0.45], ['ivory', 'olive', 0.18], ['ivory', 'light_sky', 0.35], ['white', 'ivory', 0.4], ['sand', 'ivory', 0.4], ['ivory', 'ochre', 0.40]]), s({ nx: w.nx, ny: w.ny, nz: 0 }) * 0.2 - 0.08], pane: 'german_grey', frame: 'white', tree: ['deep_green', 'olive', 'lime'] });
    },
  },
};
export const KIND_IDS = Object.keys(KINDS);
export { straight };
