// "My own wall" in the room view: the visitor's photo of a wall becomes a room for Hang. The photo stays in this browser; nothing here sends it anywhere.
//   const o = new OwnWall(room);  await o.load()     the photo of the last time, or false
//   await o.take(file);  o.cast()                    a new photo; what S.enter() needs
//   o.measure(true)                                  the line, or the four corners, that give the photo its true size
// How the size comes about: a line over something of known length gives mm for every spot of the photo, as long as it was taken straight from the front. For a photo from the side four corners of something
// rectangular on the wall give the whole position of the camera, because a phone has always about the same angle of view.
import { el, icon, svg, toast } from './dom.js';
import { num, tx } from './lang.js';

const KEEP = 'trailtile-wall', HIGH = 1500, VIEW = 0.722, PW = 0.8;      // VIEW: distance of the picture in parts of its long side, for an angle of 69 degrees, as the main camera of most phones has it
/** The small database of this view: the photo of the visitor, and the last map that hung here. */
export const db = async (mode, go) => { const d = await new Promise((ok, bad) => { const r = indexedDB.open(KEEP, 1); r.onupgradeneeded = () => r.result.createObjectStore('wall'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); try { return await new Promise((ok, bad) => { const t = d.transaction('wall', mode), q = go(t.objectStore('wall')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => bad(t.error); }); } finally { d.close(); } };
const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, srgb = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, keep = (v, a, b) => Math.max(a, Math.min(b, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], long = a => Math.hypot(...a), mul = (a, k) => a.map(v => v * k), sum = (...L) => L[0].map((_, i) => L.reduce((t, a) => t + a[i], 0));
const KNOWN = [['door', () => tx('Door#object'), 800], ['sofa', () => tx('Sofa'), 2000], ['paper', () => tx('A4 sheet'), 297], ['switch', () => tx('Light switch'), 80]];

/** Where the camera stood: { m, at } as Hang wants it. set: { how: 'line', a, b, mm } or { how: 'frame', c: four corners from the upper left on clockwise, mm: its width }. All spots in parts of the photo. */
export function pose(set, w, h) {
  const f = VIEW * Math.max(w, h), px = ([u, v]) => [(u - 0.5) * w, (v - 0.5) * h]; let right = [1, 0, 0], down = [0, 1, 0], o;
  if (set.how === 'frame') {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = set.c.map(px), a = x1 - x2, b = x3 - x2, c = y1 - y2, d = y3 - y2, s = x0 - x1 + x2 - x3, t = y0 - y1 + y2 - y3, k = a * d - b * c; if (Math.abs(k) < 1) return null; const g = (s * d - b * t) / k, e = (a * t - s * c) / k;
    const h1 = [(x1 - x0 + g * x1) / f, (y1 - y0 + g * y1) / f, g], h2 = [(x3 - x0 + e * x3) / f, (y3 - y0 + e * y3) / f, e], l1 = long(h1), l2 = long(h2), z = set.mm / l1; right = mul(h1, 1 / l1); down = mul(h2, 1 / l2); o = sum(mul([x0 / f, y0 / f, 1], z), mul(right, set.mm / 2), mul(down, HIGH + set.mm * l2 / l1 / 2));
  } else { const [a, b] = [px(set.a), px(set.b)], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l < 2) return null; o = [0, HIGH, f * set.mm / l]; }
  const out = [down[1] * right[2] - down[2] * right[1], down[2] * right[0] - down[0] * right[2], down[0] * right[1] - down[1] * right[0]], n = mul(out, 1 / long(out)), C = [0, 1, 2].map(i => [right[i], -down[i], n[i], o[i]]), far = C[2][1] * HIGH + C[2][3]; if (!(far > 0)) return null;
  const m = [0, 1, 2, 3].map(j => [(f / w * C[0][j] + 0.5 * C[2][j]) / far, (f / h * C[1][j] + 0.5 * C[2][j]) / far, C[2][j] / far]), up = mul(down, -1); return { m: [0, 1, 2].map(i => m.map(r => r[i])), at: [-dot(right, o), -dot(up, o) / dot(up, up), -dot(n, o)] };
}

/** What the photo says about its light: how bright white paint would be at every place of the wall, its colour, and from which side the light comes. */
function lightOf(bitmap) {
  const W = 96, H = Math.max(24, Math.round(W * bitmap.height / bitmap.width)), c = el('canvas', { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bitmap, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, n = W * H, P = new Float32Array(n * 3), Y = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = lin(d[i * 4 + k] / 255); Y[i] = P[i * 3] * 0.25 + P[i * 3 + 1] * 0.6 + P[i * 3 + 2] * 0.15; }
  const calm = new Float32Array(n), bins = new Float32Array(40), bin = y => Math.min(39, Math.floor(srgb(y) * 40)); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i, g = Math.hypot(srgb(Y[q + 1]) - srgb(Y[q - 1]), srgb(Y[q + W]) - srgb(Y[q - W])); if (g < 0.03) { calm[q] = 1 - Math.hypot(i / W - 0.5, j / H - 0.42) * 0.8; bins[bin(Y[q])] += calm[q]; } }
  let top = 0, best = 0; for (let i = 0; i < 40; i++) { const s = (bins[i - 1] || 0) + bins[i] + (bins[i + 1] || 0); if (s > best) { best = s; top = i; } } const wall = [0, 0, 0]; let all = 0; for (let i = 0; i < n; i++) { const w = Math.abs(bin(Y[i]) - top) <= 4 ? calm[i] : 0; calm[i] = w; all += w; for (let k = 0; k < 3; k++) wall[k] += w * P[i * 3 + k]; }      // the wall: the largest calm part
  if (all < 5) { calm.fill(1); all = n; for (let k = 0; k < 3; k++) { wall[k] = 0; for (let i = 0; i < n; i++) wall[k] += P[i * 3 + k]; } } const w3 = wall.map(v => v / all), yw = Math.max(0.004, w3[0] * 0.25 + w3[1] * 0.6 + w3[2] * 0.15), sorted = Float32Array.from(Y).sort(), bright = sorted[Math.floor(n * 0.93)], white = keep(Math.max(yw / 0.86, bright * 0.8, 0.26), 0.26, 1);
  const lamp = [0, 0, 0]; for (let i = 0; i < n; i++) if (Y[i] >= bright) for (let k = 0; k < 3; k++) lamp[k] += P[i * 3 + k]; const lm = (lamp[0] * 0.25 + lamp[1] * 0.6 + lamp[2] * 0.15) || 1, tint = lamp.map(v => 1 + (keep(v / lm, 0.6, 1.5) - 1) * 0.55);
  // brighter and darker parts of the wall; where something else stands the values of the wall around it go on
  let v = new Float32Array(n), m = new Float32Array(n); for (let i = 0; i < n; i++) { v[i] = calm[i] > 0 ? Y[i] / yw : 0; m[i] = calm[i] > 0 ? 1 : 0; } const soft = (a, r) => { for (const [s, t, len, cnt] of [[1, W, W, H], [W, 1, H, W]]) { const b = new Float32Array(n); for (let q = 0; q < cnt; q++) for (let i = 0; i < len; i++) { let z = 0, k = 0; for (let e = -r; e <= r; e++) { const j = i + e; if (j < 0 || j >= len) continue; z += a[q * t + j * s]; k++; } b[q * t + i * s] = z / k; } a = b; } return a; };
  for (let k = 0; k < 2; k++) { v = soft(v, 7); m = soft(m, 7); } const ratio = v.map((a, i) => { const k = keep(m[i] * 4, 0, 1); return keep((m[i] > 0.01 ? a / m[i] : 1) * k + 1 - k, 0.72, 1.35); });
  let sx = 0, sy = 0; for (let i = 0; i < n; i++) if (calm[i] > 0) { sx += (ratio[i] - 1) * ((i % W) / W - 0.5) * calm[i]; sy += (ratio[i] - 1) * (0.5 - Math.floor(i / W) / H) * calm[i]; } sx = sx / all * 12; sy = sy / all * 12;
  const pic = el('canvas', { width: W * 2, height: H }), y = pic.getContext('2d'), D = y.createImageData(W * 2, H); for (let j = 0; j < H; j++) for (let i = 0; i < W * 2; i++) { const o = (j * W * 2 + i) * 4; D.data[o + 3] = 255; if (i >= W) continue; const e = tint.map(t => t * white * PW * ratio[j * W + i]), p = Math.max(...e), q = p > 0.72 ? (1 - 0.0784 / (p - 0.44)) / p : 1; for (let k = 0; k < 3; k++) D.data[o + k] = 255 * srgb(e[k] * q); } y.putImageData(D, 0, 0);
  // the free part of the wall, for the first place of a piece: far from everything that is not wall, and rather in the middle
  const hue = w3.map(a => a / yw), D2 = new Float32Array(n); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * W + i, y = Y[q] || 1e-4, edge = !i || !j || i === W - 1 || j === H - 1, g = edge ? 1 : Math.hypot(srgb(Y[q + 1]) - srgb(Y[q - 1]), srgb(Y[q + W]) - srgb(Y[q - W])); D2[q] = g < 0.045 && Math.abs(srgb(y) - srgb(yw)) < 0.24 && Math.max(...hue.map((h, k) => Math.abs(P[q * 3 + k] / y - h) * [0.5, 1, 0.3][k])) < 0.09 ? 999 : 0; }
  const step = (q, i, j, a) => { let d = D2[q]; for (const [x, y, l] of [[-a, 0, 1], [0, -a, 1], [-a, -a, 1.414], [a, -a, 1.414]]) if (i + x >= 0 && i + x < W && j + y >= 0 && j + y < H) d = Math.min(d, D2[q + x + y * W] + l); D2[q] = d; }; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) step(j * W + i, i, j, 1); for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) step(j * W + i, i, j, -1);
  let spot = [0.5, 0.42], most = -9; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = (i + 0.5) / W, b = (j + 0.5) / H, z = Math.min(D2[j * W + i] / H, 0.2) * 4 - Math.hypot((a - 0.5) * 0.8, b - 0.4); if (D2[j * W + i] > 3 && z > most) { most = z; spot = [a, b]; } }
  return { pic, spot, paint: w3.map((a, k) => keep(a / (white * tint[k]), 0.02, 0.9)), dim: keep((0.3 - white) / 0.3 + (0.12 - yw) * 2, 0, 0.5), side: Math.abs(sx) > 0.05 ? Math.sign(sx) : -1, up: keep(0.5 + sy * 2, 0.15, 1) };
}
/** Lamps for it: a soft window at one side and the light of the whole room. In mm around x, y on the wall. */
function lamps(x, y, side, up) {
  const L = [], put = (a, b, c, e, s) => { const d2 = (a * a + b * b + c * c) / 1e6; L.push([x + a, y + b, c, e * d2, e * d2, e * d2, s]); }; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const s = (i - 2) * 300, a = side * (1900 + s * 0.65), b = 500 + 1100 * up + (j - 2) * 280, c = 1750 + s * 0.75 * 1; put(a, b, c, 0.98 / 25, 190); }
  for (let i = 0; i < 71; i++) { const z = (i + 0.5) / 71, r = Math.sqrt(1 - z * z), a = i * 2.39996; put(3000 * r * Math.cos(a), 3000 * r * Math.sin(a), Math.max(60, 3000 * z), 0.95 / 71 * (0.7 + 0.5 * Math.max(0, r * Math.sin(a))), 330); } return L;
}

/** A file as a photo of a sensible size, the right way up, without the place where it was taken. */
async function read(file, max) {
  let b; try { b = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { const i = new Image(), u = URL.createObjectURL(file); i.src = u; try { await i.decode(); b = i; } finally { URL.revokeObjectURL(u); } }
  const W = b.naturalWidth || b.width, H = b.naturalHeight || b.height, k = Math.min(1, max / Math.max(W, H)), c = el('canvas', { width: Math.round(W * k), height: Math.round(H * k) }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close?.(); const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9)); if (!blob) throw new Error('photo'); return { blob, w: c.width, h: c.height };
}

export class OwnWall {
  /** r: the open room view. */
  constructor(r) { this.r = r; this.on = false; }
  get some() { return !!this.rec; }
  async load() { if (!this.rec) try { const v = await db('readonly', s => s.get('last')); if (v?.blob) { await this.open(v); } } catch { /* a browser that keeps nothing: then the photo is chosen again */ } return this.some; }
  async open(rec) { this.pic = await createImageBitmap(rec.blob, { colorSpaceConversion: 'none' }).catch(() => createImageBitmap(rec.blob)); this.rec = rec; this.sun = lightOf(this.pic); this.view = this.cast(); }
  store() { clearTimeout(this.later); const { rec } = this; this.later = setTimeout(() => db('readwrite', s => rec === this.rec ? s.put(rec, 'last') : s.get('last')).catch(() => {}), 300); }
  /** A new photo. Its size is guessed first: a wall from about 2.5 m away. */
  async take(file) {
    let p; try { p = await read(file, this.r.S?.few ? 2048 : 3200); } catch { toast(tx('This picture could not be read. Save it as JPG or PNG and try again.'), { bad: true }); return false; }
    const wide = (p.w > p.h ? 3400 : 2400), mm = Math.round(wide * 0.32 / 50) * 50, half = mm / wide / 2; await this.open({ ...p, set: { how: 'line', a: [0.5 - half, 0.62], b: [0.5 + half, 0.62], mm } }); this.store(); return true;
  }
  async forget() { clearTimeout(this.later); this.rec = this.pic = this.sun = null; this.measure(false); await db('readwrite', s => s.delete('last')).catch(() => {}); }

  /** The room that Hang understands, and the numbers that the view needs: where the free wall is, and what can be seen. */
  cast() {
    const { w, h, set } = this.rec, eye = pose(set, w, h) || this.eye; this.eye = eye; const m = eye.m, wall = (u, v) => { const a = [0, 1].map(i => m[0][i] - u * m[2][i]), b = [0, 1].map(i => m[1][i] - v * m[2][i]), c = u * m[2][3] - m[0][3], d = v * m[2][3] - m[1][3], k = a[0] * b[1] - a[1] * b[0]; return [(c * b[1] - a[1] * d) / k, (a[0] * d - c * b[0]) / k]; };
    const home = wall(...this.sun.spot), q = [[0.06, 0.08], [0.94, 0.08], [0.94, 0.86], [0.06, 0.86]].map(p => wall(...p)), free = [Math.max(q[0][0], q[3][0]), Math.max(q[2][1], q[3][1]), Math.min(q[1][0], q[2][0]), Math.min(q[0][1], q[1][1])], mid = wall(0.5, 0.42), near = wall(0.51, 0.42), side = this.rec.side || this.sun.side; this.mm = Math.hypot(near[0] - mid[0], near[1] - mid[1]) / (0.01 * w);
    return { name: 'own', mood: 'day', plain: true, flatLight: true, photo: this.pic, mask: null, light: this.sun.pic, look: [0, 0, w, h], frame: free, whole: free, wide: w, aspect: w / h, eye, lamps: lamps(...home, side, this.sun.up), back: 0, tint: this.sun.paint, dim: this.sun.dim, home, free, unit: this.mm };
  }
  /** The numbers that ROOMS has for the other rooms. */
  get numbers() { const v = this.view, { h, w } = this.rec; return { home: v.home, low: v.free[1], free: v.free, at: [w / 2, h / 2], sill: Infinity, moods: ['day', 'evening'] }; }
  /** Another scale, tilt or side of the light: the pieces stay where they are and change their size. */
  again(done) { this.view = this.cast(); const { eye, lamps, home, free, frame, whole, unit } = this.view; this.r.S.regauge({ eye, lamps, home, free, frame, whole, unit }, done); if (done) this.store(); this.r.mark(); }

  // ---------------------------------------------------------------- choosing a photo
  /** The sheet that asks for a photo. */
  ask() {
    if (this.sheet) return; const { r } = this, pick = (t, i, more, main) => { const f = el('input', { type: 'file', accept: 'image/*', hidden: true, ...more, onchange: () => { const a = f.files[0]; f.value = ''; if (a) this.got(a); } }); return [f, el(main ? 'button.sign' : 'button.btn', { type: 'button', onclick: () => f.click() }, main ? el('span', icon(i), t) : [icon(i), t])]; }, phone = matchMedia('(pointer: coarse)').matches;
    const close = () => { this.sheet?.remove(); this.sheet = null; r.stage.focus({ preventScroll: true }); };
    this.sheet = el('div.room-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('My own wall') }, el('div', el('button.icon', { type: 'button', title: tx('Close'), 'aria-label': tx('Close'), onclick: close }, icon('close')), el('h3', tx('My own wall')), el('p', tx('Take a photo of your wall, and your map hangs there in its true size.')), el('p.soft', tx('Stand straight in front of the wall. It helps when something is in the picture whose size you know: a door, a sofa or a picture frame.')),
      el('div.room-pick', phone ? pick(tx('Take a photo'), 'camera', { capture: 'environment' }, true) : '', pick(tx('Choose a photo'), 'upload', {}, !phone)), phone ? '' : el('p.soft.room-drop', tx('You can also drop it here.')), el('p.room-safe', tx('The photo stays on this device. It is not sent anywhere.'))));
    this.sheet.onclick = e => { if (e.target === this.sheet) close(); }; this.sheet.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }; r.box.append(this.sheet); this.shut = close; this.sheet.querySelector('.sign').focus();
  }
  async got(file) { const { r } = this; r.busy.textContent = tx('Opening the photo'); r.busy.hidden = false; try { if (!(await this.take(file)) || r.closed) return; this.shut?.(); this.measure(false); r.thumb(); await r.go({ room: 'own', anew: true }); this.measure(true); } finally { r.busy.hidden = true; } }

  /** A photo pulled into the window, or pasted. Other files go on to the page. */
  dropped(e) {
    const { r } = this, L = [...((e.dataTransfer || e.clipboardData)?.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')); if (e.type === 'dragleave') { if (!r.box.contains(e.relatedTarget)) r.box.classList.remove('over'); return; } if (!L.length || !r.S?.room) return; e.preventDefault(); e.stopPropagation();
    if (e.type !== 'drop' && e.type !== 'paste') { r.box.classList.add('over'); return; } r.box.classList.remove('over'); const f = L[0].getAsFile(); if (f) this.got(f);
  }

  // ---------------------------------------------------------------- the size
  /** The tools for this wall: size, side of the light, another photo, away with it. */
  tools() {
    const b = (i, t, f) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: f }, i), side = (this.rec?.side || this.sun?.side || -1), pick = k => { this.rec.side = k; this.again(true); this.r.S.pieces.forEach(p => this.r.S.relight(p)); this.r.dressOwn(); };
    return [el('button.btn', { type: 'button', title: tx('Set the scale'), 'aria-label': tx('Set the scale'), onclick: () => this.measure(true) }, span(), el('span', tx('Set the scale'))), el('div.room-moods', { role: 'group', 'aria-label': tx('Light') }, [[-1, tx('Light from the left'), tx('From the left')], [1, tx('Light from the right'), tx('From the right')]].map(([k, t, word]) => el('button', { type: 'button', title: t, 'aria-label': t, 'aria-pressed': String(side === k), onclick: () => pick(k) }, sun(k), el('span', word)))), el('div.room-more', b(icon('camera'), tx('Another photo'), () => this.ask()), b(icon('trash'), tx('Remove the photo'), async () => { await this.forget(); this.r.thumb(); await this.r.go({ room: 'living' }); toast(tx('The photo is removed from this device.')); }))];
  }
  measure(on) {
    const { r } = this; if (on === this.on) return; this.on = on; r.box.classList.toggle('measuring', on); this.grips?.forEach(g => g.remove()); this.grips = null; if (!on) { this.panel?.remove(); this.panel = null; r.fit(); if (this.some && !r.closed && r.name === 'own') { r.stage.focus({ preventScroll: true }); r.approach(); } return; } clearTimeout(r.glide); r.choose(null); r.tip.hidden = true; r.offer.hidden = true; this.build(); r.tools.append(this.panel); r.fit(); r.whole(300);
  }
  build() {
    const { set } = this.rec, r = this.r, frame = set.how === 'frame', cm = this.cm = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', size: 5, 'aria-label': frame ? tx('Width in cm') : tx('Length in cm'), value: num(set.mm / 10, set.mm % 10 ? 1 : 0), oninput: () => { const v = parseFloat(cm.value.replace(',', '.')) * 10; if (v >= 20 && v <= 20000) { set.mm = v; this.again(); this.chips(); } }, onchange: () => { cm.value = num(set.mm / 10, set.mm % 10 ? 1 : 0); this.again(true); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); this.measure(false); } } });
    this.known = KNOWN.filter(k => !frame || k[0] === 'door' || k[0] === 'paper').map(([id, t, mm]) => { const v = frame && id === 'paper' ? 210 : mm; return el('button', { type: 'button', 'data-mm': v, onclick: () => { set.mm = v; cm.value = num(v / 10, v % 10 ? 1 : 0); this.again(true); this.chips(); } }, t(), el('small', `${num(v / 10, v % 10 ? 1 : 0)} cm`)); });
    const panel = el('div.room-gauge', el('div.room-moods', { role: 'group', 'aria-label': tx('How the photo was taken') }, [['line', tx('Taken from the front')], ['frame', tx('Taken from the side')]].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(set.how === k), onclick: () => this.turn(k) }, t))),
      el('p', frame ? tx('Put the four corners on the corners of a door, a window or a picture. How wide is it?') : tx('Lay the line over something whose length you know.')), el('div.room-known', { role: 'group', 'aria-label': tx('Things of known size') }, this.known, el('label', cm, 'cm')), el('button.sign', { type: 'button', onclick: () => this.measure(false) }, el('span', tx('Done'))));
    if (this.panel) this.panel.replaceWith(panel); this.panel = panel; this.chips(); this.grips?.forEach(g => g.remove()); const names = frame ? [tx('Upper left corner'), tx('Upper right corner'), tx('Lower right corner'), tx('Lower left corner')] : [tx('One end of the line'), tx('Other end of the line')]; this.grips = names.map((t, i) => this.grip(t, i)); r.stage.append(...this.grips); r.fit();
  }
  chips() { for (const b of this.known) b.setAttribute('aria-pressed', String(+b.dataset.mm === this.rec.set.mm)); }
  spots() { const { set } = this.rec; return set.how === 'frame' ? set.c : [set.a, set.b]; }
  /** From the line to the frame and back, with the same scale. */
  turn(how) {
    const { rec } = this, { set } = rec; if (set.how === how) return; const R = this.r.S.room, at = (x, y) => { const q = R.eye.m.map(r => r[0] * x + r[1] * y + r[3]); return [keep(q[0] / q[2], 0.03, 0.97), keep(q[1] / q[2], 0.03, 0.97)]; }, [x, y] = R.home, u = R.unit * rec.w;
    if (how === 'frame') { const w = Math.round(u * 0.3 / 50) * 50, h = Math.min(w * 1.3, u * rec.h / rec.w * 0.55); rec.set = { how, mm: w, c: [at(x - w / 2, y + h / 2), at(x + w / 2, y + h / 2), at(x + w / 2, y - h / 2), at(x - w / 2, y - h / 2)] }; }
    else { const w = Math.round(u * 0.32 / 50) * 50, half = w / u / 2; rec.set = { how, mm: w, a: [0.5 - half, 0.62], b: [0.5 + half, 0.62] }; } this.again(true); this.build();
  }
  grip(name, i) {
    const { r } = this, g = el('button.room-grip', { type: 'button', 'aria-label': tx('{what}. Arrow keys move it.', { what: name }) }); let from = null;
    const move = (u, v) => { const s = this.spots(), was = [...s[i]]; s[i][0] = keep(u, 0, 1); s[i][1] = keep(v, 0, 1); if (!this.fine()) { s[i][0] = was[0]; s[i][1] = was[1]; return; } this.again(); };
    g.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); const [u, v] = r.spot(e), s = this.spots()[i]; from = [s[0] - u, s[1] - v]; r.box.classList.add('gripping'); this.glass(e, i); });
    g.addEventListener('pointermove', e => { if (!from) return; const [u, v] = r.spot(e); move(u + from[0], v + from[1]); this.glass(e, i); });
    for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, () => { if (!from) return; from = null; r.box.classList.remove('gripping'); this.lens?.remove(); this.lens = null; this.again(true); });
    g.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); const s = this.spots()[i], q = e.shiftKey ? 20 : 2; move(s[0] + k[0] * q / this.rec.w, s[1] + k[1] * q / this.rec.h); this.again(true); }); return g;
  }
  /** Four corners must stay a frame that a camera can see, a line needs two different ends. */
  fine() { const s = this.spots(), { w, h } = this.rec; if (s.length === 2) return Math.hypot((s[0][0] - s[1][0]) * w, (s[0][1] - s[1][1]) * h) > 12; const turn = s.map((p, i) => { const a = s[(i + 1) % 4], b = s[(i + 2) % 4]; return (a[0] - p[0]) * w * (b[1] - a[1]) * h - (a[1] - p[1]) * h * (b[0] - a[0]) * w; }); return turn.every(t => t > 200) && !!pose(this.rec.set, w, h); }
  /** A magnifying glass beside the finger, which covers the spot. */
  glass(e, i) {
    if (!this.lens) { this.lens = el('canvas.room-lens', { width: 240, height: 240, 'aria-hidden': 'true' }); this.r.stage.append(this.lens); } const x = this.lens.getContext('2d'), [u, v] = this.spots()[i], { w, h } = this.rec, k = Math.max(60, 240 * this.r.S.view.wide / this.r.W / 5); x.fillStyle = '#d9d5ce'; x.fillRect(0, 0, 240, 240); x.drawImage(this.pic, u * w - k / 2, v * h - k / 2, k, k, 0, 0, 240, 240); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 5; x.beginPath(); x.moveTo(120, 84); x.lineTo(120, 156); x.moveTo(84, 120); x.lineTo(156, 120); x.stroke(); x.strokeStyle = '#16181a'; x.lineWidth = 2; x.stroke();
    const r = this.r.stage.getBoundingClientRect(), X = e.clientX - r.left, Y = e.clientY - r.top, up = Y > 170 ? Y - 104 : Y + 104; this.lens.style.transform = `translate(${(keep(X, 66, r.width - 66) - 60).toFixed(0)}px, ${(up - 60).toFixed(0)}px)`;
  }
  /** Line or frame over the photo. P: from parts of the photo to the screen. */
  mark(kids, P) {
    if (!this.on || !this.grips) return; const { set } = this.rec, s = this.spots().map(P), frame = set.how === 'frame', d = 'M' + s.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + (frame ? 'Z' : ''), text = `${num(set.mm / 10, set.mm % 10 ? 1 : 0)} cm`;
    if (frame) { const R = this.r.S.room, m = R.eye.m, c = set.c, eye = pose(set, this.rec.w, this.rec.h), hi = eye && this.tall(eye), at = (x, y) => { const q = m.map(r => r[0] * x + r[1] * y + r[3]); return P([q[0] / q[2], q[1] / q[2]]); }; if (hi && c) for (let i = 1; i < 4; i++) for (const [a, b] of [[at((i / 4 - 0.5) * set.mm, HIGH + hi / 2), at((i / 4 - 0.5) * set.mm, HIGH - hi / 2)], [at(-set.mm / 2, HIGH + (i / 4 - 0.5) * hi), at(set.mm / 2, HIGH + (i / 4 - 0.5) * hi)]]) kids.push(svg('path', { d: `M${a.map(v => v.toFixed(1)).join(' ')}L${b.map(v => v.toFixed(1)).join(' ')}`, class: 'net' })); }
    kids.push(svg('path', { d, class: 'under' }), svg('path', { d, class: 'ring' }), svg('text', { x: (s[0][0] + s[1][0]) / 2, y: (s[0][1] + s[1][1]) / 2 - 14 }, document.createTextNode(text))); this.grips.forEach((g, i) => { g.style.transform = `translate(${s[i][0].toFixed(1)}px, ${s[i][1].toFixed(1)}px)`; });
  }
  /** How high the frame is, in mm. */
  tall(eye) { const { c, mm } = this.rec.set, m = eye.m, back = ([u, v]) => { const a = [0, 1].map(i => m[0][i] - u * m[2][i]), b = [0, 1].map(i => m[1][i] - v * m[2][i]), p = u * m[2][3] - m[0][3], q = v * m[2][3] - m[1][3], k = a[0] * b[1] - a[1] * b[0]; return [(p * b[1] - a[1] * q) / k, (a[0] * q - p * b[0]) / k]; }; const a = back(c[0]), b = back(c[3]); return Math.min(mm * 20, Math.hypot(a[0] - b[0], a[1] - b[1])); }
}
const draw = (d, more = {}) => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', ...more }, svg('path', { d })), span = () => draw('M7.500 12h9M7.500 12a2.500 2.500 0 1 0-5 0 2.500 2.500 0 0 0 5 0ZM21.500 12a2.500 2.500 0 1 0-5 0 2.500 2.500 0 0 0 5 0Z');
const sun = k => draw('M3 7.500a4.500 4.500 0 0 1 0 9M10.500 12H21M9 6.500l6-3.500M9 17.500l6 3.500', k > 0 ? { style: 'transform: scaleX(-1)' } : {});
