// Starts Chrome without a window and films the app, one picture after the other. Used by film.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { inflateSync, constants } from 'node:zlib';

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
export const nap = ms => new Promise(ok => setTimeout(ok, ms));

/** A private Chrome with an empty profile, and a line to it. `ask`: addresses whose answers somebody else gives, see answers() in film.mjs. */
export async function browser(folder, { width, height, dpr, touch, lang = 'en-GB', strip = 4, ask = [] }) {
  STAGE.dpr = dpr; height = Math.ceil(height + strip / dpr); width = Math.max(width, 540);      // Chrome has no windows as narrow as a phone; the film stands at the left and is cut out
  const exe = CHROME.find(p => p && existsSync(p)); if (!exe) throw new Error('Chrome was not found. Write its path into the environment variable CHROME.');
  await mkdir(folder, { recursive: true }); await rm(join(folder, 'DevToolsActivePort'), { force: true });
  const p = spawn(exe, ['--headless=new', `--user-data-dir=${folder}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-component-update', '--disable-default-apps', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', '--font-render-hinting=none', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-features=Translate,MediaRouter,OptimizationHints', `--lang=${lang}`, `--force-device-scale-factor=${dpr}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  process.once('exit', () => p.kill()); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(1));
  let port; for (let i = 0; i < 200 && !port; i++) { await nap(100); port = await readFile(join(folder, 'DevToolsActivePort'), 'utf8').then(t => t.split('\n')[0], () => ''); if (p.exitCode !== null) throw new Error('Chrome stopped right away'); }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0; const wait = new Map(), on = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); if (!w) return; wait.delete(m.id); m.error ? w.bad(new Error(`${w.what}: ${m.error.message} ${m.error.data || ''}`)) : w.ok(m.result); } else on.get(m.method)?.(m.params, m.sessionId); };
  let gone = ''; const lost = why => { gone ||= why; for (const w of wait.values()) w.bad(new Error(`${w.what}: ${gone}`)); wait.clear(); }; ws.onclose = () => lost('Chrome does not answer any more, maybe the memory was full'); p.once('exit', () => lost('Chrome has stopped'));
  const send = (what, params = {}, sessionId) => new Promise((ok, bad) => { if (gone) { bad(new Error(`${what}: ${gone}`)); return; } wait.set(++id, { ok, bad, what }); ws.send(JSON.stringify({ id, method: what, params, ...sessionId && { sessionId } })); });
  const run = async (code, { soon = false } = {}) => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: !soon, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  for (const d of ['Page', 'Runtime', 'DOM', 'Network']) await send(d + '.enable');
  // the map engine asks from its worker, so every worker gets a line of its own
  const patterns = ask.map(h => ({ urlPattern: `https://${h}/*` })), link = s => send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, s);
  if (ask.length) { on.set('Target.attachedToTarget', async ({ sessionId: s }) => { await send('Fetch.enable', { patterns }, s).catch(() => {}); await link(s).catch(() => {}); await send('Runtime.runIfWaitingForDebugger', {}, s).catch(() => {}); }); await link(); await send('Fetch.enable', { patterns }); }
  // the window itself gets the right size: with an emulated size the pictures would come out small
  const { windowId } = await send('Browser.getWindowForTarget'), inner = () => run('[innerWidth, innerHeight, outerWidth, outerHeight, devicePixelRatio]'); for (let i = 0, w = width, h = height; ; i++) { const s = await inner(); if (s[0] >= width && s[1] >= height && s[0] < width + 4 && s[1] < height + 4) break; if (i > 12) throw new Error(`The window has ${s} instead of ${width} x ${height}`); w += width + 1 - s[0]; h += height + 1 - s[1]; await send('Browser.setWindowBounds', { windowId, bounds: { width: w, height: h } }); await nap(150); }
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(new URL('clock.js', import.meta.url), 'utf8') });
  await send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
  let last = null, asked = null; on.set('Page.screencastFrame', f => { send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); last = Buffer.from(f.data, 'base64'); asked?.(); });
  /** The picture with this number, as soon as Chrome shows it. */
  const shot = async n => { const t0 = Date.now(); for (;;) { if (last && numberOf(last) === n) return last; if (await Promise.race([new Promise(ok => { asked = ok; }), nap(200).then(() => 'late')]) === 'late') await run('stage.poke()'); if (Date.now() - t0 > 20000) throw new Error(`Picture ${n} did not come (last: ${last && numberOf(last)})`); } };
  on.set('Inspector.targetCrashed', () => lost('the page ran out of memory')); await send('Inspector.enable').catch(() => {});
  /** Opens a page and waits until this exists on it. */
  const go = async (url, what) => { await send('Page.navigate', { url }); for (let i = 0; i < 400; i++) { await nap(50); if (await run(`document.readyState === 'complete' && typeof ${what} !== 'undefined'`).catch(() => false)) return; } throw new Error(`${url} did not open`); };
  return { send, run, shot, go, get gone() { return gone; }, roll: () => send('Page.startScreencast', { format: 'png', maxWidth: 6000, maxHeight: 6000, everyNthFrame: 1 }), on: (m, f) => on.set(m, f), pid: p.pid, close: async () => { await send('Browser.close').catch(() => {}); for (let i = 0; i < 50 && p.exitCode === null; i++) await nap(100); if (p.exitCode === null) p.kill(); await nap(200); await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); } };
}

/** Reads the number from the black and white strip at the top of a picture. */
export function numberOf(png) {
  const w = png.readUInt32BE(16), k = png[25] === 6 ? 4 : 3, parts = []; let size = 0; for (let i = 8; i < png.length && size < 60000;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') { parts.push(png.subarray(i + 8, i + 8 + n)); size += n; } i += n + 12; }
  const raw = inflateSync(Buffer.concat(parts).subarray(0, 60000), { finishFlush: constants.Z_SYNC_FLUSH }), row = w * k; let up = new Uint8Array(row), n = 0;
  for (let y = 0; y < 2; y++) { const f = raw[y * (row + 1)], now = new Uint8Array(row); for (let x = 0; x < Math.min(row, 520 * k); x++) { const v = raw[y * (row + 1) + 1 + x], a = x < k ? 0 : now[x - k], b = up[x], c = x < k ? 0 : up[x - k], p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); now[x] = v + [0, a, b, a + b >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]; } up = now; }
  const s = STAGE.dpr; for (let i = 0; i < 16; i++) if (up[Math.round((i * 10 + 5) * s) * k] > 127) n |= 1 << i; return n;
}
const STAGE = { dpr: 2 };

/** Joins pictures to a film that looks the same as they do. The strip with the number, 4 pixels high, and everything beside the film are cut off. */
export function reel(ffmpeg, file, fps, [w, h]) {
  const p = spawn(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-', '-vf', `crop=${w}:${h}:0:4`, '-c:v', 'libx264rgb', '-preset', 'superfast', '-crf', '8', '-g', '30', '-threads', '4', file], { stdio: ['pipe', 'ignore', 'inherit'] }), end = new Promise(ok => p.on('close', ok));
  return { add: b => new Promise((ok, bad) => p.stdin.write(b, e => e ? bad(e) : ok())), end: async () => { p.stdin.end(); if (await end) throw new Error('ffmpeg failed'); } };
}

export const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, soft = t => 1 - (1 - t) ** 3, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Goes a little too far and comes back, like something with weight. */
export const spring = t => t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
/** From 0 to 1 between two beats. */
export const between = (b, from, to, e = ease) => e(clamp((b - from) / (to - from)));
/** A way through poses: [[beat, {az, el, see, at, ...}], ...]. It passes all of them without stopping. */
export function way(keys) {
  const T = keys.map(k => k[0]), names = [...new Set(keys.flatMap(k => Object.keys(k[1])))], full = keys.map(() => ({}));
  for (const n of names) for (let i = 0; i < keys.length; i++) full[i][n] = keys[i][1][n] ?? full[i - 1]?.[n] ?? keys.find(k => k[1][n] !== undefined)[1][n];
  const flat = v => Array.isArray(v) ? v : [v], P = full.map(q => names.map(n => flat(q[n]))), one = (i, a, b) => {      // the speed at a point: the mean of both sides, and none where the way turns back
    const s = j => (P[j + 1][a][b] - P[j][a][b]) / (T[j + 1] - T[j]), l = i ? s(i - 1) : s(0), r = i < T.length - 1 ? s(i) : s(T.length - 2); return i && i < T.length - 1 ? l * r <= 0 ? 0 : 3 * (T[i + 1] - T[i - 1]) / ((2 * T[i + 1] - T[i] - T[i - 1]) / l + (T[i + 1] + T[i] - 2 * T[i - 1]) / r) : (l + r) / 2;
  }, M = P.length > 1 ? P.map((q, i) => q.map((v, a) => v.map((_, b) => one(i, a, b)))) : null;
  return t => {
    if (!M || t <= T[0]) { if (!M || t === T[0]) return full[0]; } let i = Math.max(0, T.findLastIndex(v => v <= t)); i = Math.min(i, T.length - 2); const h = T[i + 1] - T[i], u = (t - T[i]) / h, out = {};
    names.forEach((n, a) => { const v = P[i][a].map((p, b) => { const q = P[i + 1][a][b], m = M[i][a][b] * h, k = M[i + 1][a][b] * h; return u < 0 ? p + m * u : u > 1 ? q + k * (u - 1) : (2 * u ** 3 - 3 * u * u + 1) * p + (u ** 3 - 2 * u * u + u) * m + (3 * u * u - 2 * u ** 3) * q + (u ** 3 - u * u) * k; }); out[n] = Array.isArray(full[i][n]) ? v : v[0]; }); return out;
  };
}

/** The one behind the camera: moves the pointer like a hand, waits for the map without filming the wait, and counts in beats. */
export class Camera {
  constructor(b, o) { Object.assign(this, { b, ...o }); this.shots = 0; this.begin(); }
  /** A new shot. It can change how the big words lie over it: words, see the top of shots.mjs. */
  begin() { Object.assign(this, { n: 0, at: [this.w / 2, this.h * 0.62], show: 0, down: 0, two: null, zoomed: [1, this.w / 2, this.h / 2], tweens: new Set(), extra: {}, sounds: [], words: null, way: null, each: null, maps: false, held: false, hidden: 0 }); }
  /** Runs code in the app; `$$` finds elements there. */
  app(code) { return this.b.run(`(() => { const w = stage.win(), d = w.document, app = w.trailtile, $$ = q => typeof q === 'string' ? find(d, q) : q; ${FIND} return (${code}); })()`); }
  /** One picture. */
  async frame() {
    for (const t of [...this.tweens]) { const f = Math.min(1, ++t.i / t.n); t.f(t.ease(f)); if (f >= 1) this.tweens.delete(t); }
    const beat = this.n / this.beat, o = { steps: this.way ? 1 : 2, ms: (this.way ? 1000 : 500) / this.fps, at: this.at, two: this.two, show: this.show, press: this.down, hit: this.hitNow, look: this.zoomed, n: this.film ? this.shots = this.shots % 65000 + 1 : 0, ...this.extra, ...this.each?.(beat) }; if (this.way) o.pose = this.way(beat); if (this.id !== 'tile' && this.n < 7) o.punch = 1 + 0.06 * (1 - this.n / 7) ** 2; this.hitNow = false; this.extra = {};      // every cut lands with a small push, but not where the film goes round
    if (o.part !== undefined) { if (this.film || this.look?.(this.n)) o.photo = [o.part, this.samples]; else o.blind = true; }      // photos take their time, so there are none that nobody sees
    if (this.jump) await this.app(`(app.map.map.jumpTo({ center: [${this.jump[0]}, ${this.jump[1]}], zoom: ${this.jump[2]} }), 1)`);
    const r = await this.b.run(`stage.next(${JSON.stringify(o)})`); for (const e of r.errors) { const t = e.split('\n')[0]; if (this.told !== t) console.log(`  ! ${this.id}: ${t}`); this.told = t; }
    if (this.film) {
      if (this.maps && await this.app('!!app?.map?.box.open')) { let i = 0; while (i++ < 200 && !await this.app('app.map.map.areTilesLoaded()')) { await this.b.run('__clock.step(0)'); await nap(15); } if (i > 1) { this.shots = o.n = o.n % 65000 + 1; await this.b.run(`__clock.step(0), stage.mark(${o.n})`); } }
      await this.film.add(await this.b.shot(o.n));
    } else if (this.look?.(this.n)) await this.seen(this.n, await this.photo());
    this.n++;
  }
  /** One picture as a file. */
  async photo() { this.shots = this.shots % 65000 + 1; await this.b.run(`__clock.step(0), stage.mark(${this.shots})`); return this.b.shot(this.shots); }
  /** Films up to this beat of the shot. */
  async to(beat) { const n = Math.round(beat * this.beat); if (this.n > n) console.log(`  ! ${this.id}: ${((this.n - n) / this.beat).toFixed(2)} beats late for beat ${beat}`); while (this.n < n) await this.frame(); }
  /** Something that changes while other things go on, over so many beats. */
  tween(beats, f, e = ease) { const t = { i: 0, n: Math.max(1, Math.round(beats * this.beat)), f, ease: e }; this.tweens.add(t); return t; }
  async over(beats, f, e = ease) { const t = this.tween(beats, f, e); while (this.tweens.has(t)) await this.frame(); }
  /** Something that can be heard at this moment. sound.py knows the kinds. `at`: another beat of the shot, `long`: how many beats it lasts. */
  sound(what, { at, ...more } = {}) { this.sounds.push({ n: at === undefined ? this.n : Math.round(at * this.beat), what, ...more }); }
  set(o) { Object.assign(this.extra, o); }
  /** Notes that the shot shows a stand-in, because the app cannot do the real thing yet. */
  stand(why) { if (!this.missing.includes(why)) this.missing.push(why); }

  // ------------------------------------------------------------------ the app
  /**
   * Opens a design as somebody with this language would make it (dates, numbers, names on a border) and waits for the map. The app helps itself with plainer houses when the map data does not come;
   * a film waits a little and asks again.
   */
  async open(d, tab = 'look') { d = { ...d, comma: !!this.comma, names: { ...d.names, maker: this.page === 'en' ? '' : this.page } }; for (let i = 0; ; i++) { this.b.lost.clear(); await this.app(`(app.state.hinted = true, app.open(${JSON.stringify(d)}, ${JSON.stringify(tab)}), 1)`); await this.ready(); if (!this.b.lost.size) return; if (i > 2 || !this.patient) { this.stand('the map data did not come, so the houses are plainer than they should be'); return; } console.log(`       ${this.id}: the map data did not come, once more`); await nap(15000); await this.fresh(); } }
  /** Changes the design that is open, like a click in the settings would. */
  async change(code) { await this.app(`(app.store.change(d => { ${code} }), 1)`); await this.ready(); }
  /** Only the 3D view, without the page around it, on a background of its own; bare('') brings the page back. part, box: see S.bare in stage.html */
  async bare(css, part = '', box) { await this.b.run(`stage.bare(${JSON.stringify(css)}, ${JSON.stringify(part)}, ${JSON.stringify(box || [0, 0, 1, 1])})`); await nap(60); await this.b.run('__clock.step(16), stage.fit3d()'); }
  /**
   * Cuts the map that is open into lines and gives the number of its layers, or 0 when the app has no view "As printed" yet. From then on a shot can say in c.each which `part` of the print is done (0 to 1):
   * the pictures are photos of the print then, made of `samples` pictures each. c.way moves their camera too; there a pose may also have `open` (how wide the lens is, in mm) and `focus` (1 = the point in the middle).
   */
  async slice() { await this.b.run('void stage.slice(), stage.layers'); const t0 = Date.now(); let n; while (!(n = await this.b.run('stage.layers'))) { await this.b.run('__clock.step(16)'); await nap(40); if (Date.now() - t0 > 150000) throw new Error('The print was not sliced in time'); } if (n < 0) console.log(`       ${this.id}: no view "As printed" (${await this.b.run('stage.why')})`); return Math.max(0, n); }
  /** The stage as it was before the last shot. */
  async clean() {
    this.off = false; this.jump = null; await this.app(`(() => { app.map?.close(); for (const x of d.querySelectorAll('dialog[open]')) x.close(); app.card?.close(); d.getElementById('toasts')?.replaceChildren(); d.getElementById('picker')?.remove(); return 1; })()`); await this.b.run('stage.clear()'); await this.ready(); await this.b.run('__clock.step(400)');
  }
  /** Waits until the map is built. The film stands still meanwhile, so nobody has to watch a progress bar. */
  async ready({ most = 170 } = {}) {
    let calm = 0; const t0 = Date.now();
    while (calm < 3) { const busy = await this.app(`!app.ready || app.state.busy || app.state.looking || !!app.making`); if (busy) { calm = 0; await nap(40); if (Date.now() - t0 > 2500 && !(Date.now() % 5)) await this.b.run('__clock.step(8)'); } else { calm++; if (calm < 3) { await this.b.run('__clock.step(45)'); await nap(25); } } if (Date.now() - t0 > most * 1000) throw new Error('The map was not ready in time'); }
    this.waited = (this.waited || 0) + Date.now() - t0;
  }
  /** Waits for anything else, also without filming. */
  async until(code, { most = 40, step = 16 } = {}) { const t0 = Date.now(); while (!await this.app(`!!(${code})`)) { await this.b.run(`__clock.step(${step})`); await nap(30); if (Date.now() - t0 > most * 1000) throw new Error(`Waited too long for: ${code}`); } }

  // ------------------------------------------------------------------ the pointer
  /** The middle of an element (or a part of it) in pixels of the app. '@.name' is something on the drawn website. */
  async spot(q, fx = 0.5, fy = 0.5) {
    if (Array.isArray(q)) return q; const r = q[0] === '@' ? await this.b.run(`stage.onSite(${JSON.stringify(q.slice(1))})`) : await this.app(`(() => { const e = $$(${JSON.stringify(q)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`); if (!r) throw new Error(`Not on the page: ${q}`); return [r[0] + r[2] * fx, r[1] + r[3] * fy];
  }
  async out([x, y]) { return this.b.run(`stage.out(${x}, ${y})`); }
  async mouse(type, o = {}) {
    if (this.off) return; const [x, y] = await this.out(this.at);
    if (this.touch) { if (type === 'mouseMoved' && !this.touching) return; const t = { mousePressed: 'touchStart', mouseMoved: 'touchMove', mouseReleased: 'touchEnd' }[type]; await this.b.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : [{ x, y, id: 1 }] }); this.touching = t !== 'touchEnd'; return; }
    await this.b.send('Input.dispatchMouseEvent', { type, x, y, button: this.held || type !== 'mouseMoved' ? 'left' : 'none', buttons: this.held || type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1, ...o });
  }
  /** Moves the pointer to an element or a point within n pictures, a little curved, like a hand does. */
  async move(q, n, { fx, fy, bend = 0.06 } = {}) {
    const a = [...this.at], b = await this.spot(q, fx, fy), cx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend, cy = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend; if (!this.show) this.tween(0.3, f => { this.show = f; });
    for (let i = 1; i <= n; i++) { const t = ease(i / n), u = 1 - t; this.at = [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]; if (i === n) await this.mouse('mouseMoved'); await this.frame(); }
  }
  /** Takes the pointer away, so that nothing under it stays lit. */
  async hide() { this.show = 0; if (this.touch || this.off) return; this.at = [this.w * 0.2, 20]; await this.mouse('mouseMoved'); }
  /**
   * Clicks (or taps) exactly on a beat of the shot. The pointer sets off in time; what the click does is seen from this beat on.
   * from: where the pointer comes from, s: beats for the way, then: what happens before the picture of the beat, sound: another one or none
   */
  async hit(q, beat, { from, s = 0.8, then, sound = this.touch || this.tall ? 'tap' : 'click', step, wait = true, fx, fy } = {}) {
    const at = Math.round(beat * this.beat), site = typeof q === 'string' && q[0] === '@', p = await this.spot(q, fx, fy); if (from) this.at = from; let go = Math.min(Math.round(s * this.beat), at - this.n);
    if (go < at - this.n) await this.to((at - go) / this.beat); const was = this.off; this.off = was || site; if (go > 0) await this.move(p, go); else { this.at = p; this.show = 1; await this.mouse('mouseMoved'); }
    if (!site && typeof q === 'string') await this.sure(q); this.down = 1; this.hitNow = true; if (sound) this.sound(sound, { pan: +(clamp((p[0] / this.w - 0.5) * 1.2, -0.6, 0.6)).toFixed(2), ...step !== undefined && { step } });
    await this.mouse('mousePressed'); await this.mouse('mouseReleased'); this.off = was; if (then) await then(); if (wait && !site) await this.ready(); await this.frame(); this.tween(0.25, f => { this.down = 1 - f; });
  }
  /** Says so when something else lies over the element that is meant. */
  async sure(q) { const [x, y] = this.at, over = await this.app(`(() => { const e = $$(${JSON.stringify(q)}), p = d.elementFromPoint(${x}, ${y}), l = e.closest('label') || e; return p && (l.contains(p) || p.contains(l) && p.matches('label')) ? '' : (p ? p.tagName + ' ' + (p.id || p.className) : 'nothing') + ' ' + [${x}, ${y}].map(Math.round); })()`); if (over) console.log(`  ! ${q}: the pointer is on ${over}`); }
  async type(text) { for (const c of text) { await this.b.send('Input.insertText', { text: c }); await this.frame(); } }
  /** Goes closer: k times, around an element or a point of the app. */
  async zoom(k = 1, where = null, beats = 0) { const p = where ? await this.spot(where) : [this.w / 2, this.h / 2], a = [...this.zoomed]; if (!beats) { this.zoomed = [k, ...p]; return; } this.tween(beats, f => { this.zoomed = [a[0] + (k - a[0]) * f, a[1] + (p[0] - a[1]) * f, a[2] + (p[1] - a[2]) * f]; }); }
  /** Rolls a list until the element stands at the wanted height (0 = top, 1 = bottom), without filming. */
  async roll(q, to = 0.2, box = '.pages') { await this.app(`(() => { const b = $$(${JSON.stringify(box)}), e = $$(${JSON.stringify(q)}), B = b.getBoundingClientRect(), R = e.getBoundingClientRect(); b.scrollTo({ top: b.scrollTop + R.top - B.top - (B.height - R.height) * ${to}, behavior: 'instant' }); return 1; })()`); }

  // ------------------------------------------------------------------ places in the 3D view and on the map
  /** Where a point of the piece (in mm) stands in the picture. */
  async place3d(p) { return this.b.run(`stage.seen(${JSON.stringify(p)})`); }
  async ground(p) { return this.b.run(`stage.place(${JSON.stringify(p)})`); }
  /** Waits for the pictures of the map screen. */
  async map() { await this.until('app.map?.map?.loaded() && app.map.map.areTilesLoaded()', { most: 40 }); }
}
/** Finds by CSS, or by the words on it: 'button:has-text("Get it")'. A thing that is called exactly so comes before one that only mentions the words. */
const FIND = String.raw`function find(d, q) { const m = /^(.*?):has-text\("(.*?)"\)(.*)$/.exec(q); if (!m) return [...d.querySelectorAll(q)].find(e => e.getClientRects().length) || d.querySelector(q); const called = e => [e, ...e.querySelectorAll('*')].some(x => x.textContent.trim() === m[2]), e = [...d.querySelectorAll(m[1] || '*')].filter(e => e.textContent.includes(m[2]) && e.getClientRects().length).sort((a, b) => called(b) - called(a) || a.textContent.length - b.textContent.length)[0]; return m[3].trim() && e ? e.querySelector(m[3].trim()) : e; }`;
