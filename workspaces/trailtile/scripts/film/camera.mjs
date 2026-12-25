// Starts Chrome without a window and films the app, one picture after the other. Used by film.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync, constants } from 'node:zlib';

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
export const nap = ms => new Promise(ok => setTimeout(ok, ms));

/** A private Chrome with an empty profile, and a line to it. */
export async function browser(folder, { width, height, dpr, touch, lang = 'en-GB' }) {
  STAGE.dpr = dpr; height = Math.ceil(height + 4 / dpr); width = Math.max(width, 540);      // Chrome has no windows as narrow as a phone; the film stands at the left and is cut out
  const exe = CHROME.find(p => p && existsSync(p)); if (!exe) throw new Error('Chrome was not found. Write its path into the environment variable CHROME.');
  await mkdir(folder, { recursive: true }); await rm(join(folder, 'DevToolsActivePort'), { force: true });
  const p = spawn(exe, ['--headless=new', `--user-data-dir=${folder}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-component-update', '--disable-default-apps', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=Translate,MediaRouter,OptimizationHints', `--lang=${lang}`, `--force-device-scale-factor=${dpr}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  process.once('exit', () => p.kill()); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(1));
  let port; for (let i = 0; i < 100 && !port; i++) { await nap(100); port = await readFile(join(folder, 'DevToolsActivePort'), 'utf8').then(t => t.split('\n')[0], () => ''); if (p.exitCode !== null) throw new Error('Chrome stopped right away'); }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0; const wait = new Map(), on = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.bad(new Error(`${w.what}: ${m.error.message} ${m.error.data || ''}`)) : w.ok(m.result); } else on.get(m.method)?.(m.params); };
  const send = (what, params = {}) => new Promise((ok, bad) => { wait.set(++id, { ok, bad, what }); ws.send(JSON.stringify({ id, method: what, params })); });
  const run = async (code, { soon = false } = {}) => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: !soon, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  for (const d of ['Page', 'Runtime', 'DOM', 'Network']) await send(d + '.enable');
  // the window itself gets the right size: with an emulated size the pictures would come out small
  const { windowId } = await send('Browser.getWindowForTarget'), inner = () => run('[innerWidth, innerHeight, outerWidth, outerHeight, devicePixelRatio]'); for (let i = 0, w = width, h = height; ; i++) { const s = await inner(); if (s[0] >= width && s[1] >= height && s[0] < width + 4 && s[1] < height + 4) break; if (i > 12) throw new Error(`The window has ${s} instead of ${width} x ${height}`); w += width + 1 - s[0]; h += height + 1 - s[1]; await send('Browser.setWindowBounds', { windowId, bounds: { width: w, height: h } }); await nap(150); }
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(new URL('clock.js', import.meta.url), 'utf8') });
  await send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  let last = null, asked = null; on.set('Page.screencastFrame', f => { send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); last = Buffer.from(f.data, 'base64'); asked?.(); });
  /** The picture with this number, as soon as Chrome shows it. */
  const shot = async n => { const t0 = Date.now(); for (;;) { if (last && numberOf(last) === n) return last; if (await Promise.race([new Promise(ok => { asked = ok; }), nap(200).then(() => 'late')]) === 'late') await run('stage.poke()'); if (Date.now() - t0 > 15000) throw new Error(`Picture ${n} did not come (last: ${last && numberOf(last)})`); } };
  return { send, run, shot, roll: () => send('Page.startScreencast', { format: 'png', maxWidth: 6000, maxHeight: 6000, everyNthFrame: 1 }), on: (m, f) => on.set(m, f), pid: p.pid, close: async () => { await send('Browser.close').catch(() => {}); for (let i = 0; i < 50 && p.exitCode === null; i++) await nap(100); if (p.exitCode === null) p.kill(); } };
}

/** Reads the number from the black and white strip at the top of a picture. */
export function numberOf(png) {
  const w = png.readUInt32BE(16), k = png[25] === 6 ? 4 : 3, parts = []; let size = 0; for (let i = 8; i < png.length && size < 60000;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') { parts.push(png.subarray(i + 8, i + 8 + n)); size += n; } i += n + 12; }
  const raw = inflateSync(Buffer.concat(parts).subarray(0, 60000), { finishFlush: constants.Z_SYNC_FLUSH }), row = w * k; let up = new Uint8Array(row), n = 0;
  for (let y = 0; y < 2; y++) { const f = raw[y * (row + 1)], now = new Uint8Array(row); for (let x = 0; x < Math.min(row, 340 * k); x++) { const v = raw[y * (row + 1) + 1 + x], a = x < k ? 0 : now[x - k], b = up[x], c = x < k ? 0 : up[x - k], p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); now[x] = v + [0, a, b, a + b >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]; } up = now; }
  const s = STAGE.dpr; for (let i = 0; i < 16; i++) if (up[Math.round((i * 10 + 5) * s) * k] > 127) n |= 1 << i; return n;
}
const STAGE = { dpr: 2 };

/** Joins pictures to a film without losing anything. The strip with the number, 4 pixels high, and everything beside the film are cut off. */
export function reel(ffmpeg, file, fps, [w, h]) {
  const p = spawn(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-', '-vf', `crop=${w}:${h}:0:4`, '-c:v', 'libx264rgb', '-preset', 'ultrafast', '-qp', '0', file], { stdio: ['pipe', 'ignore', 'inherit'] }), end = new Promise(ok => p.on('close', ok));
  return { add: b => new Promise((ok, bad) => p.stdin.write(b, e => e ? bad(e) : ok())), end: async () => { p.stdin.end(); if (await end) throw new Error('ffmpeg failed'); } };
}

const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, soft = t => 1 - (1 - t) ** 3;

/** The one behind the camera: moves the pointer like a hand, waits for the map without filming the wait, and keeps the time. */
export class Camera {
  constructor(b, o) { Object.assign(this, { b, ...o }); this.at = [o.w / 2, o.h * 0.62]; this.show = 0; this.down = 0; this.zoomed = [1, o.w / 2, o.h / 2]; this.tweens = new Set(); this.n = 0; this.film = null; this.shots = 0; this.extra = {}; this.marks = []; this.lines = []; }
  get time() { return this.n / this.fps; }
  /** Runs code in the app; `$$` finds elements there. */
  app(code) { return this.b.run(`(() => { const w = stage.win(), d = w.document, app = w.trailtile, $$ = q => typeof q === 'string' ? find(d, q) : q; ${FIND} return (${code}); })()`); }
  async frame() {
    for (const t of [...this.tweens]) { const f = Math.min(1, ++t.i / t.n); t.f(t.ease(f)); if (f >= 1) this.tweens.delete(t); }
    const o = { steps: 2, ms: 500 / this.fps, at: this.at, two: this.two, show: this.show, press: this.down, hit: this.hit, look: this.zoomed, n: this.film ? this.shots = this.shots % 65000 + 1 : 0, ...this.extra }; this.hit = false; this.extra = {}; if (this.jump) await this.app(`(app.map.map.jumpTo({ center: [${this.jump[0]}, ${this.jump[1]}], zoom: ${this.jump[2]} }), 1)`);
    const r = await this.b.run(`stage.next(${JSON.stringify(o)})`); for (const e of r.errors) console.log('  ! ' + e.split('\n')[0]);
    if (this.film) {
      if (await this.app('!!app?.map?.box.open')) { let i = 0; while (i++ < 200 && !await this.app('app.map.map.areTilesLoaded()')) { await this.b.run('__clock.step(0)'); await nap(15); } if (i > 1) { this.shots = o.n = o.n % 65000 + 1; await this.b.run(`__clock.step(0), stage.mark(${o.n})`); } }
      await this.film.add(await this.b.shot(o.n));
    } this.n++;
  }
  /** One picture as a file, for a look at the draft. */
  async photo() { this.shots = this.shots % 65000 + 1; await this.b.run(`stage.mark(${this.shots})`); return this.b.shot(this.shots); }
  /** Films for so many seconds. */
  async stay(s, each) { for (let i = Math.max(1, Math.round(s * this.fps)); i > 0; i--) { each?.(); await this.frame(); } }
  /** Stays until the words could be read. */
  async read() { const l = this.lines.at(-1), left = 0.9 + l.text.length * 0.047 - (this.time - l.at); if (left > 0) await this.stay(left); }
  /** Something that changes while other things go on. */
  tween(s, f, e = ease) { const t = { i: 0, n: Math.max(1, Math.round(s * this.fps)), f, ease: e }; this.tweens.add(t); return t; }
  async over(s, f, e = ease) { const t = this.tween(s, f, e); while (this.tweens.has(t)) await this.frame(); }
  /** To another page, with a short fade. */
  async cut(code) { await this.over(0.2, f => this.set({ fade: f })); await this.app(code); this.set({ fade: 1 }); await this.stay(0.1); await this.over(0.3, f => this.set({ fade: 1 - f })); }
  /** Goes closer: k times, around an element or a point. Goes on while the next things happen. */
  async zoom(k = 1, where = null, s = 0.9) { const p = where ? await this.spot(where) : [this.w / 2, this.h / 2], a = [...this.zoomed]; this.tween(s, f => { this.zoomed = [a[0] + (k - a[0]) * f, a[1] + (p[0] - a[1]) * f, a[2] + (p[1] - a[2]) * f]; }); }

  /** The middle of an element (or a part of it) in pixels of the app. */
  async spot(q, fx = 0.5, fy = 0.5) {
    if (Array.isArray(q)) return q; const r = await this.app(`(() => { const e = $$(${JSON.stringify(q)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`); if (!r) throw new Error(`Not on the page: ${q}`); return [r[0] + r[2] * fx, r[1] + r[3] * fy];
  }
  async out([x, y]) { return this.b.run(`stage.out(${x}, ${y})`); }
  async mouse(type, o = {}) {
    if (!this.film && type === 'mouseMoved' && !o.last && (this.moves = (this.moves || 0) + 1) % 5) return; delete o.last;      // a draft needs fewer steps
    const [x, y] = await this.out(this.at);
    if (this.tall) { if (type === 'mouseMoved' && !this.touching) return; const t = { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' }[type]; await this.b.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); this.touching = t !== 'touchEnd'; return; }
    await this.b.send('Input.dispatchMouseEvent', { type, x, y, button: this.held || type !== 'mouseMoved' ? 'left' : 'none', buttons: this.held || type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1, ...o });
  }
  /** Moves the pointer to an element or a point, a little curved, like a hand does. */
  async move(q, { s, fx, fy, bend = 0.06 } = {}) {
    const a = [...this.at], b = await this.spot(q, fx, fy), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) return; s ??= Math.min(0.95, 0.3 + L / 1800); const n = Math.max(2, Math.round(s * this.fps)), cx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend, cy = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend; if (!this.show) this.tween(0.25, f => { this.show = f; });
    for (let i = 1; i <= n; i++) { const t = ease(i / n), u = 1 - t; this.at = [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]; await this.mouse('mouseMoved', { last: i === n }); await this.frame(); }
  }
  /** Takes the pointer away, so that nothing under it stays lit. */
  async hide() { this.show = 0; if (this.tall) return; this.at = [this.w * 0.2, 80]; await this.mouse('mouseMoved', { last: true }); }
  async push(q, o) {
    if (q) await this.move(q, o); if (this.tall) { this.show = 1; } for (const v of [0.5, 1]) { this.down = v; await this.frame(); } this.hit = true;
  }
  /** Rolls the settings when the element is hidden there (the film for phones; the other one tells the camera where to stop). */
  async reach(q) { if (this.tall && typeof q === 'string' && await this.app(`(() => { const b = $$('.pages'), e = $$(${JSON.stringify(q)}); if (!e || !b?.contains(e)) return false; const B = b.getBoundingClientRect(), R = e.getBoundingClientRect(), y = R.top + R.height / 2; return y < B.top + 26 || y > B.bottom - 26; })()`)) await this.scroll(q, 0.5, 0.45); }
  /** Says so when something else lies over the element that is meant. */
  async sure(q) { const [x, y] = this.at, over = typeof q !== 'string' ? '' : await this.app(`(() => { const e = $$(${JSON.stringify(q)}), p = d.elementFromPoint(${x}, ${y}), l = e.closest('label') || e; return p && (l.contains(p) || p.contains(l) && p.matches('label')) ? '' : (p ? p.tagName + ' ' + (p.id || p.className) : 'nothing') + ' ' + [${x}, ${y}].map(Math.round); })()`); if (over) console.log(`  ! ${q}: the pointer is on ${over}`); }
  /** Clicks (or taps) an element. */
  async click(q, o = {}) { await this.reach(q); await this.push(q, o); await this.sure(q); await this.mouse('mousePressed'); if (!this.tall) await this.frame(); await this.mouse('mouseReleased'); for (const v of [0.45, 0]) { this.down = v; await this.frame(); } if (o.after !== 0) await this.stay(o.after ?? 0.2); }
  /** Clicks something that changes the map, and goes on filming when the map is ready. */
  async press(q) { await this.click(q, { after: 0 }); await this.ready(); }
  /** Pulls something along a way of points. */
  async drag(way, { s = 1.2, e = ease, hold = 0.1 } = {}) {
    const P = []; for (const q of way) P.push(await this.spot(q)); await this.move(P[0]); this.down = 1; await this.mouse('mousePressed'); this.held = true; await this.stay(hold); const n = Math.round(s * this.fps);
    for (let i = 1; i <= n; i++) { const t = e(i / n) * (P.length - 1), j = Math.min(P.length - 2, Math.floor(t)), f = t - j; this.at = [P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f]; await this.mouse('mouseMoved', { last: i === n }); await this.frame(); }
    await this.stay(hold); this.held = false; await this.mouse('mouseReleased'); this.down = 0; await this.frame();
  }
  /** Pulls a slider to a value. */
  async slide(q, v, o = {}) {
    await this.reach(q);
    const r = await this.app(`(() => { const i = $$(${JSON.stringify(q)}), b = i.getBoundingClientRect(), k = v => b.left + 12 + (b.width - 24) * (v - i.min) / (i.max - i.min); return [k(+i.value), k(${v}), b.top + b.height / 2]; })()`); await this.drag([[r[0], r[2]], [r[1], r[2]]], o);
  }
  async wheel(q, dy, s = 1) { if (q) await this.move(q); const n = Math.round(s * this.fps); let was = 0; for (let i = 1; i <= n; i++) { const t = ease(i / n) * dy, [x, y] = await this.out(this.at); await this.b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: t - was }); was = t; await this.frame(); } }
  async type(text, cps = 15) { for (const c of text) { await this.b.send('Input.insertText', { text: c }); await this.stay(1 / cps); } }
  async key(key, code = key, vk = 0) { for (const type of ['keyDown', 'keyUp']) await this.b.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); }
  /** Rolls the settings until the element stands at the wanted height (0 = top, 1 = bottom of the list). */
  async scroll(q, to = 0.2, s = 0.7, box = '.pages') {
    const r = await this.app(`(() => { const b = $$(${JSON.stringify(box)}), e = $$(${JSON.stringify(q)}); if (!e) return null; const B = b.getBoundingClientRect(), R = e.getBoundingClientRect(); return [b.scrollTop, Math.max(0, Math.min(b.scrollHeight - b.clientHeight, b.scrollTop + R.top - B.top - (B.height - R.height) * ${to}))]; })()`); if (!r) throw new Error(`Not on the page: ${q}`); if (Math.abs(r[0] - r[1]) < 3) return;
    const n = Math.max(2, Math.round(s * this.fps)); for (let i = 1; i <= n; i++) { await this.app(`$$(${JSON.stringify(box)}).scrollTo({ top: ${r[0] + (r[1] - r[0]) * ease(i / n)}, behavior: 'instant' })`); await this.frame(); }
  }
  /** Waits until the map is built. The film stands still meanwhile, so nobody has to watch a progress bar. */
  async ready({ most = 120 } = {}) {
    const film = this.film; this.film = null; const n = this.n; let calm = 0; const t0 = Date.now();
    while (calm < 3) { const busy = await this.app(`!app.ready || app.state.busy || app.state.looking || !!app.making`); if (busy) { calm = 0; await nap(40); if (Date.now() - t0 > 2500 && !(Date.now() % 5)) await this.b.run('__clock.step(8)'); } else { calm++; if (calm < 3) { await this.b.run('__clock.step(45)'); await nap(25); } } if (Date.now() - t0 > most * 1000) throw new Error('The map was not ready in time'); }
    this.n = n; this.film = film;
  }
  /** Waits for anything else, also without filming. */
  async until(code, { most = 40, step = 16 } = {}) { const t0 = Date.now(); while (!await this.app(`!!(${code})`)) { await this.b.run(`__clock.step(${step})`); await nap(30); if (Date.now() - t0 > most * 1000) throw new Error(`Waited too long for: ${code}`); } }
  /** The pieces of the page that have no element of their own. */
  async part(role, near) { const p = await this.b.run(`stage.part(${JSON.stringify(role)}, ${JSON.stringify(near)})`); if (!p) throw new Error(`No ${role} near ${near}`); return p; }
  async clear(near) { return this.b.run(`stage.clear(${JSON.stringify(near)})`); }
  async name(t = '') { const p = await this.b.run(`stage.name(${JSON.stringify(t)})`); if (!p) throw new Error(`No name like ${t}`); return p; }
  async ground(p) { const [x, y] = await this.b.run(`stage.place(${JSON.stringify(p)})`), over = await this.app(`d.elementFromPoint(${x}, ${y})?.closest('.map-side, form, button')?.className`); if (over !== undefined && over !== null) console.log(`  ! the point ${p} is under ${over}`); return [x, y]; }
  /** The n-th name in the list that is not ticked yet. */
  async free(n) { return this.app(`(() => { const i = [...d.querySelectorAll('.name input[type=checkbox]')].filter(i => !i.checked)[${n - 1}], r = i.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`); }
  /** Waits for the pictures of the map screen. */
  async map() { await this.until('app.map?.map?.loaded() && app.map.map.areTilesLoaded()', { most: 30 }); }
  /** Moves the map screen to a place, like a hand that zooms and drags. */
  async closer(at, zoom, s = 1) { const a = await this.app('[...app.map.map.getCenter().toArray(), app.map.map.getZoom()]'); await this.over(s, f => { this.jump = [a[0] + (at[0] - a[0]) * f, a[1] + (at[1] - a[1]) * f, a[2] + (zoom - a[2]) * f]; }); this.jump = null; await this.map(); }
  /** Two fingers that move apart. */
  async pinch(at, k, s = 1) { const n = Math.round(s * this.fps), P = d => [[at[0] - d, at[1] - d * 0.5], [at[0] + d, at[1] + d * 0.5]], send = async (type, d) => { const t = []; if (d) { for (const [i, p] of P(d).entries()) { const [x, y] = await this.out(p); t.push({ x, y, id: i + 1 }); } [this.two, this.at] = P(d); } await this.b.send('Input.dispatchTouchEvent', { type, touchPoints: t }); };
    if (this.show) await this.over(0.12, f => { this.show = 1 - f; }); [this.two, this.at] = P(26); await this.over(0.2, f => { this.show = f; }); await send('touchStart', 26); this.down = 1; for (let i = 1; i <= n; i++) { await send('touchMove', 26 * (1 + (k - 1) * ease(i / n))); await this.frame(); } await send('touchEnd'); this.down = 0; await this.over(0.25, f => { this.show = 1 - f; }); this.two = null; }
  /** The words above the app. A new part of the film begins with a new `part`. */
  async say(part, text, small = '') { if (part !== null) this.section = part; await this.b.run(`stage.say(${JSON.stringify(this.section)}, ${JSON.stringify(text)}, ${JSON.stringify(small)})`); this.lines.push({ at: this.time, part: this.section, text }); }
  /** The same line in the language of the film. `words` turns the English of story.mjs into it. */
  tell(part, text, small = '') { const w = this.words || (t => t); return this.say(part && w(part), w(text), small && w(small)); }
  set(o) { Object.assign(this.extra, o); }
}
/** Finds by CSS, or by the words on it: 'button:has-text("Get it")'. A thing that is called exactly so comes before one that only mentions the words ("Hory" is also in the description of Origami). */
const FIND = String.raw`function find(d, q) { const m = /^(.*?):has-text\("(.*?)"\)(.*)$/.exec(q); if (!m) return [...d.querySelectorAll(q)].find(e => e.getClientRects().length) || d.querySelector(q); const called = e => [e, ...e.querySelectorAll('*')].some(x => x.textContent.trim() === m[2]), e = [...d.querySelectorAll(m[1] || '*')].filter(e => e.textContent.includes(m[2]) && e.getClientRects().length).sort((a, b) => called(b) - called(a) || a.textContent.length - b.textContent.length)[0]; return m[3].trim() && e ? e.querySelector(m[3].trim()) : e; }`;
