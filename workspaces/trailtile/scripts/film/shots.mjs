// Every shot of the films. A shot has `beats` (how long it is), `set` (what happens before the camera runs: opening a map and waiting for it) and `go` (what is filmed).
// c is the Camera of camera.mjs. Inside a shot times are beats from its beginning; c.way moves the 3D camera, c.each changes other things from picture to picture.
// `words` says how the big words lie over the shot: dark boards on a yellow picture, another height (at), and other things for one form of the film (tall, wide).
//
// STAND-INS. A shot that shows something which the app could not do yet when it was written tries the real thing first and falls back to something that looks like it.
// It says so with c.stand('...'), and film.mjs repeats that whenever a film is cut. Look for "STAND-IN" below: those places are the ones to look after.
import { blank, unpack } from '../../src/core/design.js';
import { EXAMPLES } from '../../src/ui/examples.js';
import { between, clamp, soft, spring, way } from './camera.mjs';

const example = id => unpack(EXAMPLES.find(e => e.id === id).design);
/** The finished piece that begins and ends every film: the public example route to Rysy. */
export const RYSY = example('tatry');
const OLD_TOWN = example('oldtown');
/** Maps without a route, of places that everybody can look up. center: [lon, lat], width: metres across the map */
const place = (title, center, width, more) => ({ ...blank(), title, style: 'city', detail: 'fine', size: 160, area: { center, width }, ...more });
const CATHEDRAL = place('Dóm svätej Alžbety', [21.2583, 48.7202], 120, { subtitle: 'Košice', shape: 'circle' }), DOM = [21.25815, 48.72028], CASTLE = [17.1001, 48.1421];
const BRATISLAVA = place('Bratislavský hrad', CASTLE, 260, { shape: 'square', palette: 'meadow' });
const PRAGUE = place('Praha', [14.412, 50.087], 2600, { size: 180, palette: 'riso', tour: { on: true, big: 1, names: false, color: true, off: [] } });

const YELLOW = '#ffcb05', SKY = 'linear-gradient(#b9d6e6, #eef3f3 62%, #dfe4e2)', WARM = 'linear-gradient(#f3d9b0, #f6efe2 60%, #e9e2d6)', MINT = 'linear-gradient(#bfe0d6, #eef4ef 60%, #dde6e0)', NIGHT = 'radial-gradient(circle at 50% 42%, #4a535b, #1c2024 78%)', PAPER = 'radial-gradient(circle at 50% 45%, #ffffff, #d9dfe2 85%)';
/** Where a place stands on the piece, in mm, and how high the ground is there. */
const mm = (c, [lon, lat], up = 0) => c.app(`(() => { const p = app.toMm(${lon}, ${lat}); return [...p, app.groundAt(p) + ${up}]; })()`);
const tall = c => c.form === 'tall';
/** The colour of the page. In shots of the page the big words stand on a cover of this colour, see S.cover in stage.html. */
const PAGE = 'linear-gradient(90deg, #e3e7e9, #edf0f1)', cover = (c, colour) => c.b.run(`stage.cover('${colour}')`);
/** Rolls the page or a window until this element begins so many pixels below the top. */
const under = (c, code, y) => c.app(`(() => { const e = ${code}; e.style.scrollMarginTop = '${y}px'; e.scrollIntoView({ block: 'start', behavior: 'instant' }); return 1; })()`);
/** Different numbers for the upright and the wide film. */
const by = (c, a, b) => tall(c) ? a : b;

export const SHOTS = {
  /**
   * The finished tile, one take: 0-4 the end of the film with the address, 4-8 its beginning. The end runs into the beginning, so the film can go round and round.
   * These are photos of the sliced print, as if it hung on a wall. STAND-IN as long as the app has no src/ui/printed.js: the usual 3D view on yellow, with dark boards.
   */
  tile: {
    beats: 8, words: { dark: true, end: { dark: true }, tall: { end: { dark: true, at: 0.145 } } },
    async set(c) { await c.open(RYSY); await c.bare(YELLOW); this.real = await c.slice(); if (this.real) c.words = { dark: false, end: {}, tall: { end: { at: 0.145 } } }; const top = await mm(c, [20.0881, 49.1796]); this.way = way([
      [0, { az: 34, el: 66, see: by(c, 330, 300), at: [0, 0, 8], shift: by(c, [0, 0.15], [0.2, 0.04]) }],
      [4, { az: -12, el: 57, see: by(c, 270, 262), at: [0, 0, 8], shift: by(c, [0, 0.065], [0.2, 0.02]) }],
      [8, { az: -46, el: 34, see: by(c, 120, 110), at: top, shift: by(c, [0, 0.07], [0.16, 0.05]) }]]); },
    async go(c) { c.way = this.way; if (this.real) c.each = () => ({ part: 1 }); else c.stand('the usual 3D view instead of a photo of the sliced print'); await c.to(8); },
  },

  /** No file yet: one tap on Strava, and where to tap there. The other website is our own drawing. */
  file: {
    beats: 4, words: { tall: { at: 0.15 }, wide: { x: 0.64, at: 0.125 } },
    async set(c) { await c.fresh(); if (tall(c)) { await under(c, "$$('.post-sign')", 243); await c.zoom(1.12, [150, 300]); } else await c.zoom(1.6, [454, (await c.spot('.plate'))[1] + 11]); await cover(c, by(c, PAGE, '#ecf0f1')); },
    async go(c) {
      const t = c.siteWords, from = by(c, [250, 560], [760, 640]);
      if (tall(c)) {
        await c.hit('.plate a:has-text("Strava")', 1, { from, s: 0.7, then: () => c.zoom(1) }); await c.b.run(`stage.site('list', ${JSON.stringify(t)})`); c.tween(0.3, f => c.set({ site: f }), soft);
        await c.hit('@.mine', 2, { s: 0.6, then: () => c.b.run(`stage.light('.mine')`) }); await c.b.run(`document.querySelector('#site .gpx').textContent = ${JSON.stringify(t.copy)}`); await c.b.run('stage.menu(1)'); c.tween(0.25, f => c.b.run(`stage.menu(${f})`), spring);
        await c.hit('@.gpx', 2.75, { s: 0.35, then: () => c.b.run(`stage.light('.gpx')`) }); await c.to(3); await c.b.run(`stage.site('')`); await cover(c, '#fff'); await c.app(`($$('.finder-in').style.paddingBottom = '260px', 1)`); await under(c, "$$('.paste').closest('li')", 233);
        await c.hit(`button:has-text("${c.tx('Paste')}")`, 3.25, { s: 0.2 }); await c.to(4);
      } else {
        await c.hit('.plate a:has-text("Strava")', 1, { from, s: 0.7, then: () => { cover(c, ''); return c.zoom(1); } }); await c.b.run(`stage.site('list', ${JSON.stringify(t)})`); c.tween(0.3, f => c.set({ site: f }), soft);
        await c.hit('@.mine', 2, { s: 0.6, then: () => c.b.run(`stage.light('.mine')`) }); await c.to(2.25); await c.b.run(`stage.site('run', ${JSON.stringify(t)})`); await c.b.run(`stage.light('.dots')`);
        await c.hit('@.dots', 2.6, { s: 0.35 }); await c.b.run('stage.menu(1)'); c.tween(0.25, f => c.b.run(`stage.menu(${f})`), spring); await c.hit('@.gpx', 3.25, { s: 0.45, then: () => c.b.run(`stage.light('.gpx')`) }); await c.to(4);
      }
    },
  },

  /** The route drawn on the map: three taps, and the line follows the paths in between. */
  draw: {
    beats: 3, words: { tall: { at: 0.15 } },
    async set(c) {
      await c.app(`(app.openMap('draw', { fresh: true }), 1)`); await c.until('app.map?.ready'); this.P = [[20.0652, 49.1201], [20.0806, 49.1536], [20.0881, 49.1796]];
      // the whole route stands where the words and the search field leave room for it: this high, with its middle at this point of the page. On a phone the page is pushed down, so that the map begins below the words
      const [a, , b] = this.P, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [high, x, y] = by(c, [184, 172, 240], [440, 800, 380]), jump = z => c.app(`(app.map.map.jumpTo({ center: ${JSON.stringify(mid)}, zoom: ${z} }), 1)`);
      await jump(11); await jump(11 + Math.log2(high / ((await c.ground(a))[1] - (await c.ground(b))[1]))); const p = await c.ground(mid); await c.app(`(app.map.map.panBy([${p[0] - x}, ${p[1] - y}], { animate: false }), 1)`); await c.map(); c.maps = true; if (tall(c)) { await c.b.run('stage.low = 128'); await c.zoom(1, [180, 192]); await cover(c, PAGE); await c.app(`([...d.querySelectorAll('.maplibregl-control-container > *')].forEach(e => { e.style.translate = '0 44px'; }), 1)`); }      // the small buttons of the map go down with it
    },
    async go(c) {
      for (const [i, p] of this.P.entries()) await c.hit(await c.ground(p), i, { from: i ? undefined : await c.ground(p), s: 0.6, step: i, wait: false, then: () => c.until('app.map.legs.every(l => !l.wait)') });
      await c.to(3);
    },
  },

  /** The file falls onto the flat map, and the mountains rise. sound.py and film.mjs know this moment by the sound "rise". */
  rise: {
    beats: 5,
    async set(c) {
      await c.open(RYSY); await c.bare(SKY); const top = await mm(c, [20.0881, 49.1796]);
      // around the piece and closer, but never low: below about 35 degrees the names would stand in the picture like fence posts
      this.way = way([[0, { az: -36, el: 60, see: by(c, 285, 270), at: [0, 0, 6], shift: by(c, [0, 0.1], [0.12, 0.04]) }], [1, { az: -30, el: 54, see: by(c, 266, 252), at: [0, 0, 6] }], [2.4, { az: -12, el: 43, see: by(c, 212, 206), at: [top[0] * 0.3, top[1] * 0.3, 12], shift: by(c, [0, 0.07], [0.12, 0.05]) }], [5, { az: 30, el: 38, see: by(c, 158, 160), at: [top[0] * 0.6, top[1] * 0.55, 18], shift: by(c, [0, 0.05], [0.1, 0.05]) }]]);
    },
    async go(c) {
      c.way = this.way; c.sound('whoosh', { at: 0.85 }); c.sound('drop', { at: 0.95 }); c.sound('rise', { at: 1 });
      // on a phone the words are above the piece, so the file falls from the front there
      c.each = b => { const f = clamp(b / 0.95), y = by(c, 0.5, -0.1) + by(c, 0.1, 0.5) * f * f, k = tall(c) ? 2.1 - 1.4 * f * f : 1.95 - 1.12 * f * f; return { rise: b < 1 ? 0.02 : 0.02 + 0.98 * spring(clamp((b - 1) / 1.6)), file: b < 0.95 ? { x: by(c, 0.5, 0.6), y, k, r: -16 + 22 * f } : null, flash: b > 0.93 && b < 1.5 ? 0.5 * (1.5 - b) / 0.57 : 0 }; };
      await c.to(5);
    },
  },

  /** Four looks on four beats, each with one tap on the real colours of the settings. */
  looks: {
    beats: 4,
    async set(c) { await c.open(RYSY); await c.bare(PAPER, 'tiles', by(c, [0.05, 0.54, 0.8, 0.2], [0.58, 0.34, 0.37, 0.4, 1.35])); this.way = way([[0, { az: -24, el: 52, see: by(c, 262, 250), at: [0, 0, 8], shift: by(c, [0, 0.01], [-0.17, 0.07]) }], [4, { az: 22, el: 40, see: by(c, 214, 210), at: [0, 0, 8] }]]); },
    async go(c) {
      c.way = this.way; const ids = ['glacier', 'night', 'dusk', 'desert'];
      for (const [i, id] of ids.entries()) await c.hit(`.tiles input[value="${id}"] ~ .art`, i, { from: i ? undefined : await c.spot('.tiles input[value="glacier"] ~ .art'), s: 0.5, sound: 'look', step: i });
      await c.to(4);
    },
  },

  /** A flight around St Elisabeth's Cathedral in Košice, then one tap opens its card, and one more marks it: in colour and with its name beside it. */
  city: {
    beats: 5,
    async set(c) {
      await c.open({ ...CATHEDRAL, title: 'Košice', subtitle: '', palette: 'hiking' }); await c.bare(MINT, 'card', by(c, [0.05, 0.56, 0.8, 0.2], [0, 0, 1, 1, 1.6])); const at = this.at = await mm(c, DOM), low = [at[0] + 2, at[1] - 10, 8], end = [at[0] - 5, at[1] - 8, 8];      // the name lies in front of it
      this.way = way([[0, { az: -128, el: 24, see: by(c, 122, 130), at: [0, 0, 14], shift: by(c, [0, -0.02], [-0.08, 0.05]) }], [1, { az: -102, el: 34, see: by(c, 106, 118), at: [at[0], at[1], 12] }], [2.7, { az: -74, el: 42, see: by(c, 102, 108), at: low }], [5, { az: -60, el: 44, see: by(c, 97, 96), at: by(c, end, low) }]]);
    },
    async go(c) {
      c.way = this.way; const p = await c.b.run(`stage.pose(${JSON.stringify(this.way(1))}), stage.seen(${JSON.stringify([this.at[0], this.at[1], this.at[2] + 8])})`);
      await c.hit(p, 1, { from: by(c, [300, 600], [900, 640]), s: 0.8, then: () => c.until('app.card.place', { most: 60, step: 0 }) }); await c.hit('#card .marker', 2, { s: 0.7, sound: 'pop' }); await c.to(2.4); await c.hide(); await c.to(2.7); await c.app('(app.card.close(), 1)'); await c.to(5);      // the name stands where the card was
    },
  },

  /** The tourist map: the landmarks grow on three beats. */
  tour: {
    beats: 4,
    async set(c) {
      await c.open(PRAGUE); await c.bare(WARM);
      const a = await mm(c, [14.4115, 50.0868], 4), b = await mm(c, [14.4165, 50.0866], 8);      // over the river, then towards the Old Town
      this.way = way([[0, { az: -38, el: 33, see: by(c, 112, 140), at: a, shift: by(c, [0, 0.05], [0.1, 0.05]) }], [4, { az: 8, el: 25, see: by(c, 78, 104), at: b }]]);
    },
    async go(c) {
      c.way = this.way; let was = 1; for (const [i, big] of [1.7, 2.4, 3].entries()) { await c.to(i + 0.25); c.sound('grow', { step: i }); for (const f of [0.6, 1.14]) { await c.change(`d.tour.big = ${(was + (big - was) * f).toFixed(2)}`); await c.frame(); await c.frame(); } await c.change(`d.tour.big = ${big}`); was = big; }
      await c.to(4);
    },
  },

  /** Only one building fills the piece: Bratislava Castle. */
  one: {
    beats: 4,
    async set(c) {
      await c.open(BRATISLAVA); await c.bare(NIGHT); const at = await mm(c, CASTLE, 8);
      this.way = way([[0, { az: 118, el: 42, see: by(c, 206, 210), at: [0, 0, 8], shift: by(c, [0, 0.07], [0.14, 0.05]) }], [1.2, { az: 104, el: 32, see: by(c, 142, 152), at }], [4, { az: 66, el: 16, see: by(c, 74, 90), at }]]);
    },
    async go(c) { c.way = this.way; c.sound('pop', { at: 0 }); await c.to(4); },
  },

  /** The same cathedral in resin, so close that every window can be seen. */
  resin: {
    beats: 4,
    async set(c) {
      await c.open({ ...CATHEDRAL, detail: 'resin', size: 110 }); await c.bare(PAPER); const at = await mm(c, DOM, by(c, 14, 19));
      this.way = way([[0, { az: -66, el: 27, see: by(c, 84, 86), at, shift: by(c, [0, 0.05], [0.08, 0.04]) }], [1.6, { az: -38, el: 19, see: by(c, 46, 50), at }], [4, { az: -12, el: 13, see: by(c, 32, 36), at }]]);
    },
    async go(c) { c.way = this.way; c.each = b => ({ far: b > 0.6 ? [0.46, by(c, 3, 4) * between(b, 0.6, 1.8)] : null }); await c.to(4); },      // the farther away, the softer; not while the picture still jumps to the beat
  },

  /** The coloured parts fall into their pockets, one on every beat. */
  glue: {
    beats: 4,
    async set(c) { await c.open(OLD_TOWN); await c.bare(SKY); this.way = way([[0, { az: -34, el: 40, see: by(c, 168, 176), at: [0, 0, 12], shift: by(c, [0, 0.06], [0.1, 0.04]) }], [3, { az: -14, el: 36, see: by(c, 124, 134), at: [0, 0, 6] }], [4, { az: -8, el: 34, see: by(c, 112, 124), at: [0, 0, 5] }]]); },
    async go(c) {
      c.way = this.way; const land = [['water', 1], ['green', 2], ['route', 3]]; for (const [i, [, b]] of land.entries()) c.sound('snap', { at: b, step: i });
      c.each = b => ({ lift: { map: 0, other: 0, names: 26 * (1 - between(b, 2.4, 3, t => t * t)), ...Object.fromEntries(land.map(([k, at], i) => { const f = clamp((b - at + 0.75) / 0.75); return [k, b < at ? (30 + i * 9) * (1 - f * f) : 0]; })) } }); await c.to(4);
    },
  },

  /** "As printed": photos of the sliced piece while it grows layer by layer. STAND-IN as long as the app has no src/ui/printed.js: then the usual 3D view is cut flat. */
  layers: {
    beats: 8,
    async set(c) { await c.open(RYSY); await c.bare(NIGHT); this.top = await c.app('app.state.land.top'); this.real = await c.slice(); const shift = by(c, [0, 0.07], [0.12, 0.04]); this.way = way(this.real ? [[0, { az: -26, el: 40, see: by(c, 118, 124), at: [-14, -66, 3], shift }], [3, { az: -14, el: 33, see: by(c, 138, 146), at: [0, -34, 9] }], [8, { az: 30, el: 30, see: by(c, 204, 206), at: [0, 0, 14] }]] : [[0, { az: -44, el: 36, see: by(c, 190, 200), at: [-10, -30, 4], shift }], [4, { az: -4, el: 30, see: by(c, 172, 186), at: [0, 4, 12] }], [8, { az: 34, el: 30, see: by(c, 196, 200), at: [0, 0, 14] }]]); },
    async go(c) {
      c.way = this.way; c.sound('layers', { at: 0, long: 7.6 });
      if (this.real) c.each = b => ({ part: 0.03 + 0.97 * between(b, 0, 7.6, t => t) }); else { c.stand('the piece is cut flat, not sliced: the view "As printed" is not there yet'); c.each = b => ({ cut: b < 7.7 ? 0.2 + (this.top + 1) * between(b, 0, 7.6, t => t) ** 1.15 : null }); }
      await c.to(8);
    },
  },

  /** The finished print, for a moment alone. STAND-IN like the one before: without the view "As printed" it is the usual 3D view. */
  done: {
    beats: 4,
    async set(c) { await c.open(RYSY); await c.bare(NIGHT); this.real = await c.slice(); const top = await mm(c, [20.0881, 49.1796], -3), end = [4, { az: -8, el: 50, see: by(c, 250, 240), at: [0, 0, 8] }], shift = by(c, [0, 0.07], [0.12, 0.04]);
      this.way = way(this.real ? [[0, { az: 40, el: 27, see: by(c, 34, 40), at: top, shift }], [1.6, { az: 26, el: 31, see: by(c, 54, 62), at: top }], end] : [[0, { az: 34, el: 30, see: by(c, 196, 200), at: [0, 0, 14], shift }], [0.6, { az: 30, el: 38, see: by(c, 226, 226), at: [0, 0, 10] }], end]); },
    async go(c) { c.way = this.way; c.sound('hit', { at: 0 }); if (!this.real) c.stand('the usual 3D view instead of the sliced piece, so there are no lines to see although the words say so'); c.each = b => ({ flash: b < 0.6 ? 0.55 * (1 - b / 0.6) : 0, ...this.real && { part: 1 } }); await c.to(4); },
  },

  /**
   * The download, then the file. The line beside the button names the price of a print on the site; that price is only an example of the owner, so the film shows what is in the file there instead,
   * in the words of the site, and how long it prints.
   */
  get: {
    beats: 4,
    async set(c) {
      await c.open(RYSY, 'print'); await c.app(`(() => {
        const e = $$('.foot .price'), what = ${JSON.stringify(c.tx('3MF with all colours'))}, put = () => { if (e.firstChild.textContent === what) return; const long = e.lastChild.textContent.split(', ').pop(); e.firstChild.textContent = what; e.lastChild.textContent = long; };
        put(); new w.MutationObserver(put).observe(e, { childList: true }); return 1; })()`);
      await c.bare(YELLOW, 'foot', by(c, [0.05, 0.56, 0.82, 0.16], [0.53, 0.56, 0.42, 0.2, 1.7])); this.way = way([[0, { az: -30, el: 50, see: by(c, 300, 280), at: [0, 0, 8], shift: by(c, [0, -0.03], [-0.17, 0.05]) }], [4, { az: 8, el: 56, see: by(c, 280, 266), at: [0, 0, 8] }]]);
    },
    words: { dark: true },
    async go(c) {
      c.way = this.way; await c.hit('.foot .sign', 1.5, { from: by(c, [230, 600], [1100, 600]), s: 0.8 }); c.sound('done', { at: 2 }); c.each = b => { const f = spring(clamp((b - 1.9) / 0.6)); return { file: b > 1.9 ? { x: by(c, 0.5, 0.74), y: by(c, 0.475, 0.34) - 0.03 * f, k: by(c, 1.28, 1.9) * f, r: -8, name: '3MF' } : null }; }; await c.to(4);
    },
  },
};
