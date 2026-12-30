// The view "As printed": the print file of the map is really cut into layers and lines, and photographed as if it lay on a table.
//   const p = await openPrinted(app); await p.ready;        for films and tests (window.trailtile.printed is the open one)
//   p.layers, p.at(60)                                      shows the print up to layer 60, at once; a painted map goes on after its last layer: p.at(p.layers + 2) is the second step of the painting, p.at(p.all) the finished piece
//   p.look({ az, tilt, at, dist, fov, aperture })           puts the camera somewhere, see Studio.camera(); await p.rest(32) waits until 32 pictures are added up
//   await p.picture(1080, 1920, { view, samples, layer })   a finished picture as a canvas, up to 3840 x 2160 and 2160 x 3840
import * as T from '../../vendor/three.js';
import { el, icon, narrow, save, svg, toast } from './dom.js';
import { num, tx } from './lang.js';
import { slug } from '../core/files.js';
import { Studio, Still, settled } from './studio.js';
import { pickTile } from './tiles.js';
import { tilesOf } from '../core/tiles.js';
import { ownStrokes, painted } from '../core/handmade.js';
import { stepName } from './painter.js';

const few = () => (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)), calm = matchMedia('(prefers-reduced-motion: reduce)'), rad = Math.PI / 180;
const FOV = 24, ease = f => f * f * (3 - 2 * f), keep = (v, a, b) => Math.max(a, Math.min(b, v)), nap = ms => new Promise(ok => setTimeout(ok, ms));
const frame = () => new Promise(ok => { let t = 0; const go = () => { clearTimeout(t); ok(); }; requestAnimationFrame(go); t = setTimeout(go, 100); });      // a hidden page draws no frames
const pause = () => svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M9 6.5v11M15 6.5v11' }));
const stopped = () => Object.assign(new Error('stopped'), { name: 'AbortError' });

/** Cuts a print into lines, several helpers side by side. p: what arrange() in src/core/pieces.js gives, on(done): how far it is, from 0 to 1. Gives what Studio.lines() wants. */
export async function cut(p, on = () => {}, signal) {
  const n = keep((navigator.hardwareConcurrency || 4) - 1, 1, few() ? 2 : 4), jobs = [], out = [], size = p.nozzle < 0.3 ? 6 : 8, team = []; let done = 0, all = 0;
  p.sets.forEach((s, set) => { for (let from = 0; from < s.z.length; from += size) { const to = Math.min(s.z.length, from + size); jobs.push({ set, from, to }); all += to - from; } });
  const ask = (w, m, move = []) => new Promise((ok, bad) => { w.onmessage = ({ data }) => data.error ? bad(new Error(data.error)) : ok(data); w.onerror = e => { e.preventDefault?.(); bad(new Error(e.message || 'slicer')); }; w.postMessage(m, move); });
  const gone = new Promise((_, bad) => { if (signal?.aborted) bad(stopped()); signal?.addEventListener('abort', () => bad(stopped())); }); gone.catch(() => {});
  const work = async () => {
    await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { const w = new Worker(new URL('../slicer.js', import.meta.url), { type: 'module' }); team.push(w); await ask(w, { sets: p.sets }); for (let j; (j = jobs.shift());) { const { lines } = await ask(w, j), s = p.sets[j.set]; out.push({ lines, z: s.z, h: s.z.map((v, i) => v - (i ? s.z[i - 1] : s.o.floor)) }); on((done += j.to - j.from) / all); } }));
    for (const w of team.splice(1)) w.terminate(); return (await ask(team[0], { pack: out, levels: p.levels }, out.flatMap(q => Object.values(q.lines).map(a => a.buffer)))).packed;
  };
  try { return await Promise.race([work(), gone]); } finally { jobs.length = 0; for (const w of team) w.terminate(); }
}

let last = null;      // the print that was shown last: opening it again costs nothing
const copy = l => ({ ...l, data: l.data.slice() });
/** Opens the view for the design of the page. */
export async function openPrinted(app) { const p = new Printed(app); (window.trailtile ||= {}).printed = p; p.open(); return p; }

class Printed {
  constructor(app) { Object.assign(this, { app, d: structuredClone(app.store.d), few: few(), end: new AbortController(), view: {}, still: null, per: 1, scale: 1, lag: 0, brisk: 0, since: 0, steps: [], coat: 0, has: 0, hand: painted(app.store.d) }); this.goal = this.few ? 64 : 160; this.ready = new Promise((ok, bad) => { this.fine = ok; this.bad = bad; }); this.ready.catch(() => {}); }

  // ---------------------------------------------------------------- the panel
  open() {
    const b = (i, t, f) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: f }, icon(i)); this.canvas = el('canvas', { tabIndex: 0, role: 'img', 'aria-label': tx('Your map as a photo of the finished print. Drag to turn it, scroll or pinch to come closer, double-click to look at a spot.') });
    this.bar = el('i'); this.what = el('span'); this.busy = el('div.shot-busy', { role: 'status' }, this.what, el('div', this.bar)); this.info = el('p');
    this.range = el('input', { type: 'range', id: 'shot-layer', min: 1, max: 1, value: 1, oninput: () => { this.playing = false; this.at(+this.range.value); } }); this.out = el('output', { for: 'shot-layer' }); this.play = b('play', this.hand ? tx('Watch it being printed and painted') : tx('Watch it being printed'), () => this.grow()); this.name = el('label', { for: 'shot-layer' }, tx('Layer')); this.shoot = el('button.sign', { type: 'button', onclick: () => this.keep() }, el('span', tx('Save picture')));
    this.tools = el('div.shot-tools', { hidden: true }, el('div.views', { role: 'group', 'aria-label': tx('View') }, b('whole', tx('Whole piece'), () => this.fly('whole')), b('above', tx('From above'), () => this.fly('above')), b('close_up', tx('Close-up'), () => this.fly('close'))), el('div.shot-layer', this.play, el('div', el('div', this.name, this.out), this.range)), this.shoot);
    this.box = el('dialog.shot', { 'aria-label': tx('As printed'), oncancel: e => { e.preventDefault(); this.close(); } }, this.canvas, el('div.shot-top', el('div', el('h2', this.hand ? tx('Printed and painted') : tx('As printed')), this.info), this.app.ways?.('printed'), el('button.icon.solid', { type: 'button', title: tx('Close'), 'aria-label': tx('Close'), onclick: () => this.close() }, icon('close'))), this.busy, this.tools);
    this.app.viewer?.picture(Math.min(1600, innerWidth * 1.5 | 0), Math.min(1600, innerWidth * 1.5 | 0) * innerHeight / innerWidth | 0, 'start', 'image/jpeg').then(b => { if (this.closed || !b) return; this.was = URL.createObjectURL(b); this.box.style.setProperty('--was', `url(${this.was})`); }).catch(() => {});      // the map as it was, out of focus, until there is something to photograph
    document.body.append(this.box); this.box.showModal(); this.canvas.focus({ preventScroll: true }); history.pushState({ ...history.state, shot: true }, ''); this.left = () => { if (!history.state?.shot) this.close(); }; addEventListener('popstate', this.left);      // "back" on a phone leaves this view, not the page
    this.start().then(() => this.fine(this), e => { this.bad(e); if (this.closed) return; if (e.name !== 'AbortError') { console.error(e); toast(e.text || tx('This view could not be opened. Reload the page and try again.'), { bad: true }); } this.close(); });
  }
  say(text, f = 0) { this.busy.hidden = text === null; if (text !== null) { if (text) this.what.textContent = text; this.bar.style.transform = `scaleX(${keep(f, 0.03, 1)})`; } }
  close() {
    if (this.closed) return; this.closed = true; this.playing = false; this.end.abort(); this.turn?.abort(); cancelAnimationFrame(this.loop); this.watch?.disconnect(); this.ctl?.dispose(); this.still?.free(); this.studio?.free(); this.box.close(); this.box.remove(); URL.revokeObjectURL(this.was); removeEventListener('popstate', this.left); if (history.state?.shot) history.back(); if (window.trailtile?.printed === this) delete window.trailtile.printed;
  }
  lost() { if (this.closed) return; const text = tx('The 3D view was stopped by the browser. Reload the page.'); if (this.busy.hidden) { toast(text, { bad: true }); this.close(); } else this.gone = Object.assign(new Error('lost'), { text }); }

  async start() {
    this.say(tx('Preparing the print file')); await frame(); this.end.signal.throwIfAborted(); const all = tilesOf(this.d);
    if (all.length > 1) { this.tile = all[0].id; this.pick = pickTile(this.d, 'radio', t => tx('Tile {name}', { name: t.name }), t => { if (t.id === this.tile) return; this.tile = t.id; this.pick.show(t.id); this.playing = false; this.load().catch(e => { if (e.name === 'AbortError' || this.closed) return; console.error(e); toast(e.text || e.message, { bad: true }); this.close(); }); }, this.tile); this.box.insertBefore(el('div.shot-pick', this.pick.box), this.busy); }
    try { this.studio = new Studio(this.canvas, { few: this.few }); } catch (e) { console.error(e); throw Object.assign(e, { text: tx('Your browser cannot show 3D here. Turn on hardware acceleration or try another browser.') }); } this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost(); });
    const table = this.app.viewer?.U.uTable.value; if (table) this.studio.U.uTable.value.set(table.r, table.g, table.b).multiplyScalar(0.92);      // the table of the 3D view: light under a dark piece, deeper and warmer under a white one
    await this.load();
  }
  /** Gets the solids of the print file, shows them while they are cut into lines, and then the lines themselves. Of a picture of several tiles one tile. */
  async load() {
    this.turn?.abort(); const { signal } = this.turn = new AbortController(), check = () => { signal.throwIfAborted(); if (this.gone) throw this.gone; }, S = this.studio, { tile } = this, key = JSON.stringify([this.d, tile]); check(); this.say(tx('Preparing the print file'), 0.02);
    const again = last?.key === key ? last : null, p = again?.p || (await this.app.engine.ask('pieces', { design: this.d, tile }, (t, f) => { if (!signal.aborted) this.say(t, f * 0.4); }).catch(e => { throw Object.assign(e, { text: e.message }); })).print; check();
    this.p = p; S.load(p); this.has = -1; this.own = p.paint ? ownStrokes(this.d, this.app.placement()) : []; this.steps = p.paint ? [...p.paint.plan.hand.layers.map(l => [stepName(l.name), l.at + 1]), ...(this.own.length ? [[tx('Your own strokes')]] : [])] : []; const n = p.levels.length, h = num(p.layer, 2); this.info.textContent = p.resin ? tx('{n} layers of {h} mm in resin, coloured parts in lines', { n, h }) : tx('{n} layers of {h} mm, {w} mm nozzle', { n, h, w: num(p.nozzle, 1) }); this.range.max = this.all; if (this.cam) { this.free = false; this.view = {}; this.fit(); } else { this.move(); this.fit(); this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(this.canvas); this.tick = this.tick.bind(this); this.loop = requestAnimationFrame(this.tick); }
    if (again) S.lines(copy(again.lines)); else {
      this.at(this.all); const on = f => { if (!signal.aborted) this.say(tx('Slicing it into layers and lines'), 0.4 + f * 0.57); }; on(0);      // the finished piece stands there from the beginning
      const lines = await cut(p, on, signal); check(); last = this.few ? null : { key, p, lines: copy(lines) }; S.lines(lines);
    }
    this.at(this.all); this.say(null); this.tools.hidden = false; this.fit();
  }

  // ---------------------------------------------------------------- the camera
  /** The usual ways to turn and zoom. This camera only says where to look from; the pictures come from the studio. */
  move() {
    const cam = this.cam = new T.PerspectiveCamera(FOV, 1, 1, 9000), C = this.canvas; cam.up.set(0, 0, 1); const c = this.ctl = new T.OrbitControls(cam, C); c.enableDamping = true; c.dampingFactor = 0.12; c.maxPolarAngle = 1.52; c.minDistance = 14; c.zoomToCursor = true; c.addEventListener('change', () => { this.dirty = true; }); c.addEventListener('start', () => { this.path = null; this.free = true; this.lens = null; });
    C.addEventListener('dblclick', e => { const r = C.getBoundingClientRect(), q = this.studio.probe(this.camera(), (e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); if (q) this.fly({ at: q.toArray(), dist: keep(this.ctl.getDistance() * 0.4, 40, 170) }); });
    C.addEventListener('keydown', e => { const k = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key], zoom = { '+': 0.85, '=': 0.85, '-': 1.18 }[e.key]; if (!k && !zoom) return; e.preventDefault(); const v = this.spec(); this.fly({ ...v, az: v.az + (k?.[0] || 0), tilt: keep(v.tilt + (k?.[1] || 0), 5, 89), dist: v.dist * (zoom || 1) }, 260); });
  }
  /** What the page looks at now, as a camera of the studio. */
  camera() { const c = this.lens; return c ? this.studio.seenFrom(c.eye, c.goal, c.f, this.W / this.H, c.aperture, c.focus) : this.studio.seenFrom(this.cam.position.clone(), this.ctl.target.clone(), Math.tan(FOV * rad / 2), this.W / this.H, undefined, this.focus); }
  spec() { const d = this.cam.position.clone().sub(this.ctl.target), dist = d.length(); return { az: Math.atan2(d.x, -d.y) / rad, tilt: Math.asin(d.z / dist) / rad, dist, at: this.ctl.target.toArray() }; }
  /** Where the camera has to be so that the piece fits between the title and the buttons. */
  room(v) {
    const h = this.canvas.clientHeight || 1, w = this.canvas.clientWidth || 1, S = this.studio; if (h > w) v = { tilt: 58, ...v }; if (v.dist) return S.camera(v, w / h); const t = narrow.matches ? 64 : 74, b = narrow.matches ? 148 : 92, use = Math.max(h * 0.4, h - t - b), C = S.camera({ fill: 0.94, ...v }, w / use), far = C.dist * h / use, low = C.up.clone().multiplyScalar((t - b) / h * C.f * far);
    C.goal.add(low); C.eye.copy(C.goal).addScaledVector(C.dir, far); return C;
  }
  put(eye, goal) { this.ctl.target.copy(goal); this.cam.position.copy(eye); this.ctl.update(); this.dirty = true; }
  /** Puts the camera somewhere at once. view: see Studio.camera(). */
  look(view = {}) { this.path = null; this.free = false; this.view = view; const C = this.room(view); this.lens = view.fov || view.fill || view.focus || view.aperture !== undefined ? this.studio.camera(view, this.W / this.H) : null; this.put(C.eye, C.goal); return this; }
  /** Moves it there. where: 'whole', 'above', 'close', or a view. */
  fly(where, ms = 900) {
    const v = where === 'whole' ? {} : where === 'above' ? { az: 0, tilt: 89 } : where === 'close' ? { at: this.spot(), dist: 105, tilt: 36, az: -16 } : { ...this.spec(), ...where }; this.lens = null; this.free = !['whole', 'above'].includes(where); this.view = v; const C = this.room(v); if (calm.matches || !ms) return this.put(C.eye, C.goal);
    const a = this.ctl.target.clone(), ball = d => new T.Spherical().setFromCartesianCoords(d.x, d.z, -d.y), s0 = ball(this.cam.position.clone().sub(a)), s1 = ball(C.eye.clone().sub(C.goal)), turn = s1.theta - s0.theta - Math.PI * 2 * Math.round((s1.theta - s0.theta) / Math.PI / 2), t0 = performance.now();
    this.path = t => { const f = keep((t - t0) / ms, 0, 1), e = ease(f), goal = a.clone().lerp(C.goal, e), q = new T.Vector3().setFromSphericalCoords(s0.radius * (s1.radius / s0.radius) ** e, Math.max(0.01, s0.phi + (s1.phi - s0.phi) * e), s0.theta + turn * e); this.put(new T.Vector3(q.x, -q.z, q.y).add(goal), goal); if (f >= 1) this.path = null; };
  }
  /** Where there is most to see from close by: the busiest square that is not at the edge. */
  spot() { const [, , w, h] = this.studio.box; let best = [0, 0, this.p.top * 0.3], most = -1; for (const o of this.studio.beads) if (o.what === 'body') { const [a, b, , c, d, z] = o.c.box, x = (a + c) / 2, y = (b + d) / 2, n = o.upto[o.upto.length - 1] * (Math.hypot(x / w, y / h) < 0.31 ? 1 : 0.15); if (n > most) { most = n; best = [x, y, z * 0.7]; } } return best; }

  // ---------------------------------------------------------------- pictures on the screen
  fit() { const c = this.canvas, w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight), k = Math.min(devicePixelRatio || 1, 2, Math.sqrt((this.few ? 1.3e6 : 3.8e6) / (w * h))); this.W = Math.round(w * k); this.H = Math.round(h * k); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); const all = this.room({}); this.ctl.maxDistance = 2 * all.eye.distanceTo(all.goal); if (!this.free) this.look(this.view); this.dirty = true; }
  get layers() { return this.studio?.layers || 0; } get all() { return this.layers + this.steps.length; }
  /** Shows the print up to a layer, from 0 (an empty table) to p.layers. A painted map goes on from there with the steps of its painting. */
  at(layer) {
    const S = this.studio, N = S.layers, n = keep(Math.round(layer), 0, this.all), j = this.coat = Math.max(0, n - N), step = this.steps[j - 1]; S.layer = Math.min(n, N); const t = step ? tx('{n} of {all}, {what}', { n: j, all: this.steps.length, what: step[0] }) : tx('{n} of {all}, {h} mm', { n, all: N, h: num(S.high, 1) }); this.name.textContent = step ? tx('Painting') : tx('Layer'); this.range.value = n; this.range.style.setProperty('--at', `${(n - 1) / Math.max(1, this.all - 1) * 100}%`); this.out.textContent = this.out.title = t; this.range.setAttribute('aria-valuetext', t); this.dirty = true; return this;
  }
  /** Puts the paint on that belongs to where the slider stands. It is only done when a picture is taken, because the slider may be on its way. */
  paint() { const j = this.coat, q = this.p?.paint; if (j === this.has || !this.p) return; this.has = j; const step = this.steps[j - 1]; this.studio.dress(step ? q.plan : null, step && step[1] === undefined ? this.own : [], step?.[1]); }
  /** Lets the print grow, from where the slider stands or from the first layer. */
  async grow(seconds = 8) {
    if (this.playing) { this.playing = false; return; } this.playing = true; this.play.setAttribute('aria-pressed', 'true'); this.play.replaceChildren(pause()); const N = this.layers, { all } = this, a = N / seconds, b = 1.4, now = this.studio.layer + this.coat, from = now >= all ? 0 : now, t0 = performance.now() / 1000 - (from <= N ? from / a : seconds + (from - N) / b);      // so many layers, and so many steps of the painting, in a second
    while (this.playing && !this.closed) { const t = performance.now() / 1000 - t0, k = t <= seconds ? t * a : N + Math.floor((t - seconds) * b); this.at(Math.max(1, k)); if (k >= all) break; await frame(); } this.playing = false; this.play.removeAttribute('aria-pressed'); this.play.replaceChildren(icon('play'));
  }
  /** One step of the screen: a quick picture while something moves; as soon as all is still, a photo that gets better with every moment. */
  async tick(t) {
    try {
      this.path?.(t); this.ctl.update(); this.paint(); const S = this.studio, { W, H } = this, t0 = performance.now(); if (this.dirty) { this.dirty = false; this.still?.free(); this.still = null; this.focus = 0; this.since = t; S.quick(this.camera(), Math.round(W * this.scale), Math.round(H * this.scale), !this.slow); S.show(null, 1, W, H); await settled(S.gl); this.box.classList.add('on'); this.pace(performance.now() - t0); }
      else if (!this.held && t - this.since > 160 && (this.still?.n || 0) < this.goal) {
        if (!this.still) { if (!this.lens) this.focus = S.sharp(this.camera()); this.still = new Still(S, this.camera(), W, H); } const s = this.still; for (let i = 0; i < this.per && s.n < this.goal; i++) s.add(); S.show(s, 1 - ease(keep((s.n - 2) / 14, 0, 1)), W, H); await settled(S.gl); this.per = keep(Math.round(this.per * 22 / Math.max(performance.now() - t0, 1)), 1, 8);
      }
    } catch (e) { if (!this.closed) { console.error(e); this.lost(); } return; } if (!this.closed) this.loop = requestAnimationFrame(this.tick);
  }
  /** Slow graphics cards get smaller pictures while something moves, and in the end the solids instead of single lines. One slow picture says nothing: new shaders take their time once. */
  pace(ms) { this.took = ms; this.lag = ms > 50 ? this.lag + 1 : 0; this.brisk = ms < 18 ? this.brisk + 1 : 0; if (this.lag > 5) { if (this.scale > 0.55) this.scale = Math.max(0.5, this.scale * 0.75); else if (this.studio.beads.length) this.slow = true; this.lag = 0; } else if (this.brisk > 40 && this.scale < 1) { this.scale = Math.min(1, this.scale / 0.75); this.brisk = 0; } }
  /** Waits until n pictures are added up on the screen. */
  async rest(n = 32) { await nap(20); while (!this.closed && (this.dirty || this.path || (this.still?.n || 0) < Math.min(n, this.goal))) await nap(10); return this; }

  // ---------------------------------------------------------------- finished pictures
  /** A finished picture as a canvas: of what the screen shows, or of a view (see Studio.camera()), of the print as it stands or up to a layer. */
  async picture(w, h, { view, samples = 160, layer = this.studio.layer, on } = {}) {
    let C = view; if (!view) { C = this.camera(); const a = w / h; C = this.studio.seenFrom(C.eye, C.goal, C.f * Math.max(1, C.aspect / a), a, C.aperture, this.lens ? C.focus : this.studio.sharp(C)); }
    this.held = true; this.still?.free(); this.still = null; this.paint(); try { return await this.studio.picture(w, h, { view: C, samples, layer, on }); } finally { this.held = false; this.dirty = true; }
  }
  async keep() {
    if (this.shoot.disabled) return; this.shoot.disabled = true; this.playing = false; const k = this.few ? 0.5 : 1, [w, h] = (this.H > this.W ? [2160, 3840] : [3840, 2160]).map(v => v * k), say = (f = 0) => this.say(tx('Taking the picture'), f); say(); this.box.classList.add('taking');
    try { const c = await this.picture(w, h, { samples: this.few ? 64 : 192, on: say }), b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95)); if (!this.closed) save(b, `${slug(this.d.title)}-printed.jpg`); }
    catch (e) { if (!this.closed) { console.error(e); toast(tx('The picture could not be saved.'), { bad: true }); } } finally { this.say(null); this.shoot.disabled = false; this.box.classList.remove('taking'); }
  }
}
