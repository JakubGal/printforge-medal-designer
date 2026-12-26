#!/usr/bin/env node
// Makes the short films about this site: the real app, used by a script (shots.mjs), one picture after the other, with the words, voice and order of story.mjs.
//   node scripts/film/film.mjs all reel30-en          the whole way: films the shots that are missing, then cuts them together with words, voice and music
//   node scripts/film/film.mjs draft reel30-en        a quick look: goes through the shots without filming and makes a sheet of small pictures, two for every second
//   node scripts/film/film.mjs shots tall-en a,b      films these shots (again); several can run at the same time
//   node scripts/film/film.mjs cut reel30-en          only cuts again: after new words, with another hook or without the voice
//   node scripts/film/film.mjs stills tall-en a,b     stand-ins for a small film: these shots as still pictures, from the last draft
//   node scripts/film/film.mjs page                   writes src/ui/guide-data.js for the player on the site
// Films: reel30 and reel10 (upright, for Instagram; reel30 is the guide for phones too), wide30 (the guide for computers) and teaser, each with -en or -sk, the reels with -cs too.
// Shots: tall-en, tall-sk (for the Czech films as well), wide-en, wide-sk. Every shot is filmed once and used by all films of its form.
// Options: --no-voice, --voice supertonic|windows, --hook 1|2|3, --again (films all shots anew), --small (half the size, for drafts), --out FOLDER (the reels, ../reels),
//          --no-site (leaves assets/guide/ alone), --ids a,b (only these shots), --safe (the sheet shows what Instagram covers), --kept (never asks the servers with the building data)
// Needs Chrome, ffmpeg and Python with numpy and scipy; CHROME, FFMPEG and PYTHON can hold their paths, FILM the folder for the shots (../film), ANSWERS the one for what the internet said (FILM/answers).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
import { browser, Camera, reel } from './camera.mjs';
import { SHOTS, RYSY } from './shots.mjs';
import { BEAT, END, FILMS, FPS, HOOKS, PARTS, SITE, SITE_WORDS, VOICE, WORDS } from './story.mjs';
import { speaker } from '../../src/lang/words.js';
import { unpackRoute, lineLength } from '../../src/core/route.js';
import { OVERPASS } from '../../src/core/osm.js';

const root = fileURLToPath(new URL('../..', import.meta.url)), here = f => join(root, 'scripts', 'film', f), argv = process.argv.slice(2), VALUED = ['--voice', '--hook', '--out', '--ids'];
const flag = n => argv.includes('--' + n), opt = (n, or) => { const i = argv.indexOf('--' + n); return i < 0 ? or : argv[i + 1]; }, [what = '', name = '', more = ''] = argv.filter((a, i) => !a.startsWith('--') && !VALUED.includes(argv[i - 1]));
const small = flag('small') || what === 'draft' || what === 'stills', BOX = resolve(process.env.FILM || join(root, '..', 'film')), REELS = resolve(opt('out', join(root, '..', 'reels'))), ASSETS = join(root, 'assets', 'guide'), HOOK = +opt('hook', 1) || 1, ffmpeg = process.env.FFMPEG || 'ffmpeg', python = process.env.PYTHON || 'python';
const KINDS = { tall: { width: 360, height: 640, dpr: small ? 1.5 : 3, w: 360, h: 640, tall: true }, wide: { width: 960, height: 540, dpr: small ? 1 : 2, w: 1280, h: 720 } }, size = k => [Math.round(k.width * k.dpr), Math.round(k.height * k.dpr)];
const pool = (form, page) => join(BOX, `${form}-${page}${small ? '-small' : ''}`), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + ' s', json = async f => JSON.parse(await readFile(f, 'utf8')), sha = t => createHash('sha1').update(t).digest('hex').slice(0, 20);
/** A film by its name, like reel30-en. The site has no Czech, so the Czech films show its Slovak page. */
function filmOf(n) { const [id, lang = 'en'] = n.split('-'), F = FILMS[id]; if (!F?.langs.includes(lang)) throw new Error(`There is no film ${n}. There are: ${Object.entries(FILMS).flatMap(([k, f]) => f.langs.map(l => `${k}-${l}`)).join(', ')}`); return { id, lang, ...F, page: lang === 'cs' ? 'sk' : lang, K: KINDS[F.form] }; }

// ------------------------------------------------------------------ the app on the stage
/** The file that is uploaded in the film: the public route to Rysy, with made up times. */
function gpx() {
  const { route } = RYSY, P = unpackRoute(route)[0], L = lineLength(P), E = route.ele, t = Date.UTC(2026, 6, 12, 4, 30); let at = 0;
  const pts = P.map((p, i) => { if (i) at += lineLength([P[i - 1], p]); const f = at / L, k = f * (E.length - 1), j = Math.min(E.length - 2, Math.floor(k)); return `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"><ele>${(E[j] + (E[j + 1] - E[j]) * (k - j)).toFixed(1)}</ele><time>${new Date(t + Math.round(f * route.seconds) * 1000).toISOString()}</time></trkpt>`; });
  return `<?xml version="1.0"?><gpx version="1.1" creator="film" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Morning Run</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}
/** Asks a service of the internet. Overpass wants to know what is asking. */
async function ask(url, method, body, H, range) {
  const r = await fetch(url, { method, headers: { 'User-Agent': 'map-maker/1.0', Accept: H.Accept || H.accept || '*/*', ...range && { Range: range }, ...body && { 'Content-Type': H['Content-Type'] || H['content-type'] || 'application/x-www-form-urlencoded' } }, ...body && { body }, signal: AbortSignal.timeout(90000) });
  if (r.status !== 200 && r.status !== 206) throw Object.assign(new Error('status ' + r.status), { status: r.status }); return { head: { url: r.url, status: r.status, headers: Object.fromEntries([...r.headers].filter(([k]) => /content-type|content-range|last-modified|etag/.test(k))) }, data: Buffer.from(await r.arrayBuffer()) };
}
/**
 * Every answer from the internet is kept on disk, so each take gets the same ones and nobody is asked twice: <key>.json (status, headers) and <key>.bin in the folder ANSWERS. It can hold several
 * folders, separated like in PATH: new answers go into the first, the others are only read. For the building data one answer counts for all servers; the app itself tries one server after the other,
 * and b.lost holds the questions that nobody has answered. With --kept these servers are never asked.
 */
async function answers(b) {
  const boxes = (process.env.ANSWERS || join(BOX, 'answers')).split(delimiter).map(f => resolve(f)), same = new Map(), CORS = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Expose-Headers', value: '*' }], hosts = OVERPASS.map(u => new URL(u).host); b.lost = new Set(); await mkdir(boxes[0], { recursive: true });
  const keyOf = (...q) => createHash('sha1').update(q.join('|')).digest('hex'), load = async f => { const [h, data] = await Promise.all([readFile(f + '.json', 'utf8'), readFile(f + '.bin')]); return { head: JSON.parse(h), data }; };
  b.on('Fetch.requestPaused', async (p, s) => {
    const { url, method, postData, headers: H } = p.request, send = (m, o) => b.send(m, { requestId: p.requestId, ...o }, s).catch(() => {}), body = method === 'POST' ? postData ?? (await b.send('Network.getRequestPostData', { requestId: p.networkId }, s).catch(() => null))?.postData ?? '' : '', range = H.Range || H.range || '';
    if (method !== 'GET' && !body) { await send('Fetch.continueRequest'); return; }
    const over = hosts.includes(new URL(url).host), keys = (over ? ['overpass', url, ...OVERPASS] : [url]).map(u => keyOf(u, method, body, range)), kept = async () => { for (const k of keys) for (const f of boxes) { try { return await load(join(f, k)); } catch { /* not there */ } } throw new Error('not kept'); };
    const fresh = async () => {
      if (over && flag('kept')) throw new Error('not kept, and with --kept it is not asked'); const a = await ask(url, method, body, H, range), end = over ? a.data.subarray(-400).toString('utf8') : ''; if (/"remark"[^}]*error/i.test(end)) return a;
      const f = join(boxes[0], keys[over && /"elements":\s*\[\s*\]/.test(end) ? 1 : 0]), t = `${f}.${process.pid}`; await writeFile(t, a.data); await rename(t, f + '.bin'); await writeFile(t, JSON.stringify(a.head)); await rename(t, f + '.json'); if (over) console.log(`       ${new URL(url).host} has told about the buildings, ${(a.data.length / 1e6).toFixed(1)} MB`); return a;      // "nothing there" counts only for the server that says so
    };
    if (!same.has(keys[0])) same.set(keys[0], kept().catch(fresh).finally(() => setTimeout(() => same.delete(keys[0]), 50)));
    try { const { head, data } = await same.get(keys[0]); if (over) b.lost.delete(body); await send('Fetch.fulfillRequest', { responseCode: head.status, responseHeaders: [...CORS, ...Object.entries(head.headers).map(([name, value]) => ({ name, value }))], body: data.toString('base64') }); }
    catch (e) { if (e.status !== 404 && e.status !== 204) console.log(`       ${new URL(url).host}: ${e.cause?.code || e.message}`); if (over) b.lost.add(body); await send('Fetch.fulfillRequest', { responseCode: e.status || 504, responseHeaders: CORS, body: '' }); }
  });
}
async function open(form, page, tag) {
  const K = KINDS[form], box = pool(form, page); await mkdir(box, { recursive: true }); await writeFile(join(box, 'Rysy.gpx'), gpx());
  const s = await serve(0), b = await browser(join(box, `chrome-${tag}`), { ...K, touch: K.tall, lang: page === 'en' ? 'en-GB' : page, ask: ['*'] }); await answers(b);
  b.on('Runtime.exceptionThrown', p => console.log('  ! ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).split('\n')[0]));
  await b.send('Storage.clearDataForOrigin', { origin: s.url.slice(0, -1), storageTypes: 'local_storage' }); await b.go(s.url + 'scripts/film/stage.html', 'stage'); await b.run(`stage.setup(${JSON.stringify(K)})`);
  const book = page === 'en' ? null : await import(`../../src/lang/${page}.js`), speak = speaker(book), c = new Camera(b, { ...K, touch: K.tall, fps: FPS, beat: BEAT, form, page, comma: !!book?.COMMA, samples: small ? 12 : 32, tx: speak.tx, siteWords: SITE_WORDS[page], gpx: join(box, 'Rysy.gpx') });
  /** Loads the page anew, as a visitor sees it. */
  c.fresh = async () => { await b.run(`localStorage.clear(), new Promise(ok => { const f = document.getElementById('app'); f.onload = () => ok(1); f.src = '/?lang=${page}&n=${Date.now()}'; })`); await c.until('app && app.ready', { most: 90 }); await c.app(`(() => { const e = app.engine, own = e.build; e.build = (d, paint) => own.call(e, d, 2200, false); return 1; })()`); await c.ready(); };      // a film can wait for the best picture, also on the phone
  await c.fresh(); await b.roll(); return { b, c, close: async () => { await b.close(); s.server.close(); } };
}

// ------------------------------------------------------------------ the shots
/** Which pictures of its shots a film shows at these moments: [{f: picture of the film, id, n: picture of the shot}] */
function plan(F, every = 1, from = 0) { const out = []; let p = 0; for (const [id, a, b, v = 1] of F.cuts) { for (let i = 0; i < b * BEAT; i++) if ((p + i - from) % every === 0) out.push({ f: p + i, id, n: a * BEAT + i * v }); p += b * BEAT; } return out; }
const HALF = Math.round(BEAT / 2);
/** Films shots, or in a draft only takes the pictures that the sheets need. When Chrome dies on the way, a new one films that shot again. */
async function shoot(form, page, ids, draft) {
  const box = pool(form, page), tag = sha(ids.join()).slice(0, 6), bad = []; if (draft) await mkdir(join(box, 'draft'), { recursive: true }); let on = null;
  try {
    for (const id of ids) for (let again = false; ; again = true) {
      on ||= await open(form, page, tag); const { b, c } = on, s = SHOTS[id], t = Date.now(), done = join(box, id + '.mkv'), part = join(box, id + '.part.mkv'); c.id = id; c.missing = []; c.patient = !draft && !flag('kept');
      try {
        await c.clean(); c.begin(); await s.set?.(c); const set = Date.now(), want = new Set(Object.values(FILMS).filter(f => f.form === form).flatMap(f => plan(f, BEAT, HALF)).filter(q => q.id === id).map(q => q.n));
        if (draft) { c.look = n => want.has(n); c.seen = (n, png) => writeFile(join(box, 'draft', `${id}-${n}.png`), png); } else { c.look = null; c.film = reel(ffmpeg, part, FPS, size(KINDS[form])); }
        await s.go(c); await c.to(s.beats); if (c.film) { const f = c.film; c.film = null; await f.end(); await rename(part, done); }
        await writeFile(join(box, `${id}${draft ? '.draft' : ''}.json`), JSON.stringify({ id, pictures: c.n, sounds: c.sounds, missing: c.missing, ...c.words && { words: c.words } })); console.log(`${sec()}  ${`${form}-${page} ${id}`.padEnd(16)} ${(c.n / FPS).toFixed(1)} s of film: ${((set - t) / 1000).toFixed(0)} s to get ready, ${((Date.now() - set) / 1000).toFixed(0)} s to film${c.missing.length ? `   STAND-IN: ${c.missing.join('; ')}` : ''}`); break;
      } catch (e) {
        const f = c.film; c.film = null; await f?.end().catch(() => {}); if (b.gone) { await on.close(); on = null; if (!again) { console.log(`${sec()}  ${id}: ${b.gone}. Once more.`); continue; } }
        bad.push(id); console.log(`${sec()}  STOPPED in ${id}: ${e.stack.split('\n').slice(0, 5).join('\n')}`); if (on) { await writeFile(join(box, `stopped-${id}.png`), await c.photo().catch(() => Buffer.alloc(0))); await c.fresh().catch(() => {}); } break;
      }
    }
  } finally { await on?.close(); }
  if (bad.length) throw new Error(`These shots did not work: ${bad.join(', ')}. The last picture of each is in ${box}`);
}
/** Makes shots out of the pictures of a draft (or of the English one), each one for a whole beat: for a draft with sound when the real shots cannot be filmed yet. Only for --small. */
async function stills(form, page, ids) {
  const box = pool(form, page), [W, H] = size(KINDS[form]); for (const id of ids) {
    const from = existsSync(join(box, id + '.draft.json')) ? box : pool(form, 'en'), told = await json(join(from, id + '.draft.json')), list = join(box, id + '.txt'), at = b => join(from, 'draft', `${id}-${b * BEAT + HALF}.png`); await mkdir(box, { recursive: true }); await writeFile(list, reelOf(Array.from({ length: SHOTS[id].beats }, (_, b) => at(b)).filter(existsSync), FPS / BEAT));
    ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${FPS},crop=${W}:${H}:0:4`, '-frames:v', String(SHOTS[id].beats * BEAT), '-c:v', 'libx264rgb', '-preset', 'superfast', '-crf', '8', '-g', '30', join(box, id + '.mkv')]); await writeFile(join(box, id + '.json'), JSON.stringify({ ...told, missing: [...told.missing, 'one still picture for every beat, from the draft'] })); console.log(`${sec()}  ${form}-${page} ${id}: made of still pictures`);
  }
}
const missing = (F, again) => [...new Set(F.cuts.map(c => c[0]))].filter(id => again || !existsSync(join(pool(F.form, F.page), id + (what === 'draft' ? '.draft.json' : '.mkv'))));

// ------------------------------------------------------------------ the words
/** The hook of a film: its big words, and what the voice says instead of them. */
const hookOf = F => { const [t, said] = (HOOKS[F.words][F.lang][HOOK - 1] || HOOKS[F.words][F.lang][0]).split('|'); return { t, said: said || t.replace(/\//g, ' ').replace(/[^.?!]$/, '$&.') }; };
/** The big words of a film: [{from, to, o}] in pictures of the film; o is what words.html draws. */
function wordsOf(F, takes) {
  if (!F.words) return []; const out = [], hook = hookOf(F).t; let p = 0;
  for (const [id, a, b, v = 1] of F.cuts) {
    const look = { ...SHOTS[id].words, ...takes[id]?.words }, o = { ...look, ...look[F.form], tall: undefined, wide: undefined }; if (id === 'tile') out.push({ from: p, to: p + b * BEAT, o: a >= SHOTS.tile.beats / 2 ? { ...o, text: hook } : { ...o, ...o.end, text: END[F.words][F.lang], site: SITE } });
    else for (const [x, y, t, only = F.words] of WORDS[id] || []) { if (only !== F.words) continue; const from = Math.max(0, (x - a) / v), to = Math.min(b, (y - a) / v); if (to > from) out.push({ from: p + Math.round(from * BEAT), to: p + Math.round(to * BEAT), o: { ...o, text: t[F.lang] } }); }
    p += b * BEAT;
  } return out;
}
/** Draws the words, each with the pictures in which it comes in, and returns the file for every picture of the film. extra: more for single pictures */
async function drawWords(F, takes, frames, extra = () => ({})) {
  const [W, H] = size(F.K), list = wordsOf(F, takes), box = join(BOX, 'words'), code = sha(await readFile(here('words.html'), 'utf8')); await mkdir(box, { recursive: true }); const s = await serve(0); let b = null; const out = [];
  try {
    for (const f of frames) {
      const w = list.find(q => q.from <= f && q.to > f), o = { form: F.form, W, H, ...w && { ...w.o, n: Math.min(9, f - w.from) }, ...extra(f) }, file = join(box, sha(code + JSON.stringify(o)) + '.png'); out.push(file); if (existsSync(file)) continue;
      if (!b) { b = await browser(join(BOX, 'chrome-words-' + sha(F.id + F.lang).slice(0, 5)), { width: 540, height: 300, dpr: 1 }); await b.go(s.url + 'scripts/film/words.html', 'draw'); await b.run('ready'); }
      await writeFile(file, Buffer.from((await b.run(`draw(${JSON.stringify(o)})`)).split(',')[1], 'base64'));
    }
  } finally { await b?.close(); s.server.close(); } return out;
}
/** A list of pictures that ffmpeg can read like a film. Without the option it would put them on a grid of 25 pictures a second, and the words would go one picture too early. */
const reelOf = (files, fps) => { const runs = []; for (const f of files) if (runs.at(-1)?.f === f) runs.at(-1).n++; else runs.push({ f, n: 1 }); return 'ffconcat version 1.0\n' + [...runs, { ...runs.at(-1), n: 0 }].map(r => `file '${r.f.replace(/\\/g, '/')}'\noption framerate ${FPS}\n${r.n ? `duration ${(r.n / fps).toFixed(6)}\n` : ''}`).join(''); };

// ------------------------------------------------------------------ cutting
function run(exe, args) { const r = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 1e8 }); if (r.error || r.status) throw new Error(`${exe} failed: ${r.error?.message || r.stderr.split('\n').slice(-12).join('\n')}`); return r; }
const ff = args => run(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args]), mb = async f => `${((await stat(f)).size / 1048576).toFixed(1)} MB`;
const TAGS = ['-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'], H264 = ['-c:v', 'libx264', '-threads', '6', '-profile:v', 'high', '-movflags', '+faststart'], COLOUR = 'scale=out_color_matrix=bt709:out_range=tv:flags=lanczos,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv';

/** Everything the sound has to know: how long the film is, what happens when, and who says what. */
function tell(F, takes) {
  const at = {}, sounds = []; let p = 0;
  for (const [id, a, b, v = 1] of F.cuts) { at[id !== 'tile' ? id : a >= SHOTS.tile.beats / 2 ? 'hook' : 'end'] = p / FPS; for (const { n, long, ...s } of takes[id].sounds) { const f = (n - a * BEAT) / v; if (f >= 0 && f < b * BEAT) sounds.push({ at: +((p + f) / FPS).toFixed(3), ...s, ...long && { long: +(long * BEAT / v / FPS).toFixed(3) } }); } p += b * BEAT; }
  const rise = sounds.find(s => s.what === 'rise')?.at ?? at.rise, bar = 4 * BEAT / FPS, looks = at.looks === undefined ? undefined : rise + Math.ceil((at.looks - rise) / bar - 1e-6) * bar, voice = F.words ? VOICE[F.words].map(([id, shot, after, room]) => ({ id, at: +((id === 'hook' ? at.hook : at[shot]) + after).toFixed(3), room })) : [];
  return { kind: F.id, lang: F.lang, fps: FPS, pictures: p, seconds: p / FPS, beat: BEAT, loop: !!F.loop, at: { ...at, looks, drop: at.rise }, map: rise, layers: [at.layers, at.done ?? at.end], done: at.done ?? at.end, end: at.end, sounds: sounds.sort((a, b) => a.at - b.at), voice };
}
async function cut(F) {
  const full = `${F.id}-${F.lang}`, silent = F.id === 'teaser', mute = silent || flag('no-voice'), box = pool(F.form, F.page), work = join(BOX, 'cut', full + (small ? '-small' : '')), [W, H] = size(F.K); await mkdir(work, { recursive: true }); await mkdir(REELS, { recursive: true });
  const takes = {}; for (const [id] of F.cuts) takes[id] ||= await json(join(box, id + '.json')); const film = tell(F, takes), N = film.pictures, stands = Object.values(takes).filter(t => t.missing?.length); for (const t of stands) console.log(`       ${t.id} is a stand-in: ${t.missing.join('; ')}`);
  // the sound
  const wav = join(work, 'sound.wav'), lines = F.words ? Object.fromEntries(VOICE[F.words].map(([id, , , , t]) => [id, t ? t[F.lang] : hookOf(F).said])) : {}; await writeFile(join(work, 'film.json'), JSON.stringify(film, null, 1));
  if (!silent) {
    const engine = opt('voice', 'auto'), said = join(work, 'voice-' + engine), key = sha(JSON.stringify([lines, engine])); if (!mute && await readFile(join(said, 'key.txt'), 'utf8').catch(() => '') !== key) { await mkdir(said, { recursive: true }); await writeFile(join(work, 'lines.json'), JSON.stringify({ lang: F.lang, lines })); process.stdout.write(run(python, ['-I', '-X', 'utf8', here('voice.py'), join(work, 'lines.json'), said, '--engine', engine]).stdout); await writeFile(join(said, 'key.txt'), key); }
    process.stdout.write(run(python, ['-I', '-X', 'utf8', here('sound.py'), join(work, 'film.json'), wav, '--ffmpeg', ffmpeg, '--report', join(work, 'sound.json'), ...mute ? [] : ['--voice', said]]).stdout); console.log(`${sec()}  ${full}: the sound is ready`);
  }
  // the pictures. ffmpeg opens all shots at once; with a few threads for each it needs less than half of the memory
  const words = join(work, 'words.txt'), inputs = ['-filter_complex_threads', '4', ...F.cuts.flatMap(([id]) => ['-threads', '2', '-i', join(box, id + '.mkv')])], n = F.cuts.length; if (!silent) await writeFile(words, reelOf(await drawWords(F, takes, Array.from({ length: N }, (_, i) => i)), FPS)); if (!silent) console.log(`${sec()}  ${full}: the words are ready`);
  const graph = F.cuts.map(([, a, b, v = 1, side], i) => `[${i}:v]trim=start_frame=${a * BEAT}:end_frame=${(a + b * v) * BEAT},${side === undefined ? '' : `crop=ih*4/3:ih:(iw-ow)*${side}:0,`}${v > 1 ? `select='not(mod(n\\,${v}))',` : ''}setpts=N/${FPS}/TB,settb=1/${FPS * 512},fps=${FPS},format=gbrp[v${i}]`).join(';') + `;${F.cuts.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[all]`;
  const names = [], site = F.site && F.langs.length && F.lang !== 'cs' && !flag('no-site') && !small && join(ASSETS, F.site + (F.lang === 'en' ? '' : '-' + F.lang)), sound = silent ? [] : ['-i', wav], aac = k => ['-map', `${n + 1}:a`, '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', k, '-t', (N / FPS).toFixed(3)];
  if (silent) {
    const [w, h] = F.small, to = site || join(REELS, full); if (site) await mkdir(ASSETS, { recursive: true }); ff([...inputs, '-filter_complex', `${graph};[all]scale=${w}:${h}:flags=lanczos,${COLOUR}[v]`, '-map', '[v]', ...H264, '-preset', 'veryslow', '-crf', '27', '-tune', 'animation', ...TAGS, '-an', to + '.mp4']); ff(['-ss', '1.2', '-i', to + '.mp4', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '76', to + '.webp']); names.push(to + '.mp4');
  } else {
    // one run: the picture is put together once and written for every place that needs it
    const reelTo = join(REELS, full + (HOOK > 1 ? '-hook' + HOOK : '') + (mute ? '-no-voice' : '')), outs = [], split = []; if (F.form === 'tall' || !site) { split.push('a'); outs.push('-map', '[a]', ...aac('192k'), ...H264, '-preset', small ? 'veryfast' : 'slow', ...small ? ['-crf', '21'] : ['-b:v', '10M', '-maxrate', '14M', '-bufsize', '20M'], '-g', '60', ...TAGS, reelTo + '.mp4'); names.push(reelTo + '.mp4'); split.push('c'); outs.push('-map', '[cover]', '-frames:v', '1', '-q:v', '2', reelTo + '-cover.jpg'); }
    if (site) { await mkdir(ASSETS, { recursive: true }); const keys = [...new Set(PARTS.map(([, s]) => film.at[s === 'tile' ? 'hook' : s]))].map(t => t.toFixed(3)).join(','); split.push('b'); outs.push('-map', '[b]', ...aac('160k'), ...H264, '-preset', 'slower', '-crf', '26', '-maxrate', '2000k', '-bufsize', '4000k', '-g', '240', '-force_key_frames', keys, ...TAGS, site + '.mp4', '-map', '[still]', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '74', site + '.webp'); split.push('d'); names.push(site + '.mp4'); }
    ff([...inputs, '-threads', '1', '-f', 'concat', '-safe', '0', '-i', words, ...sound, '-filter_complex', `${graph};[${n}:v]fps=${FPS},format=gbrap[w];[all][w]overlay=format=gbrp:eof_action=repeat,${COLOUR},split=${split.length}${split.map(k => `[${k}${/[cd]/.test(k) ? '0' : ''}]`).join('')}${split.includes('c') ? ';[c0]select=eq(n\\,30),scale=in_range=tv:out_range=pc[cover]' : ''}${split.includes('d') ? ';[d0]select=eq(n\\,30)[still]' : ''}`, ...outs]);
  }
  await writeFile(join(BOX, `${full}${small ? '-small' : ''}.json`), JSON.stringify({ ...film, lines, width: W, height: H })); for (const f of names) console.log(`${sec()}  ${f}  ${(N / FPS).toFixed(1)} s, ${await mb(f)}`);
}

/** A sheet of small pictures of a film: the middle of every beat, with its words and its time. */
async function sheet(F) {
  const box = join(pool(F.form, F.page), 'draft'), Q = plan(F, BEAT, HALF), work = join(BOX, 'cut', `${F.id}-${F.lang}-draft`), [W, H] = size(F.K); await mkdir(work, { recursive: true });
  const takes = {}; for (const [id] of F.cuts) takes[id] ||= await json(join(pool(F.form, F.page), id + '.draft.json')).catch(() => ({}));      // with --ids some may not be there yet: they stay grey
  const words = await drawWords(F, takes, Q.map(q => q.f), f => ({ label: `${(f / FPS).toFixed(1)}`, safe: flag('safe') })), pics = join(work, 'pictures.txt'), over = join(work, 'words.txt'), cols = F.form === 'tall' ? 10 : 6, w = F.form === 'tall' ? 216 : 400, out = join(REELS, `${F.id}-${F.lang}-sheet.png`); await mkdir(REELS, { recursive: true });
  const blank = join(work, 'blank.png'), there = []; let like = [W, H + 4]; for (const q of Q) { const f = join(box, `${q.id}-${q.n}.png`), p = await readFile(f).catch(() => null); if (p?.length) like = [p.readUInt32BE(16), p.readUInt32BE(20)]; there.push(p?.length ? f : blank); } ff(['-f', 'lavfi', '-i', `color=0x808080:s=${like.join('x')}`, '-frames:v', '1', '-pix_fmt', 'rgb24', '-update', '1', blank]);      // as large as the others, or ffmpeg would begin a new sheet
  await writeFile(pics, reelOf(there, 1)); await writeFile(over, reelOf(words, 1));
  ff(['-f', 'concat', '-safe', '0', '-i', pics, '-f', 'concat', '-safe', '0', '-i', over, '-filter_complex', `[0:v]fps=1,crop=${W}:${H}:0:4,format=gbrp[p];[1:v]fps=1,format=gbrap[w];[p][w]overlay=format=gbrp,scale=${w}:-2:flags=lanczos,trim=end_frame=${Q.length},tile=${cols}x${Math.ceil(Q.length / cols)}:padding=6:color=white`, '-frames:v', '1', '-update', '1', out]); console.log(`${sec()}  ${out}`);
}

// ------------------------------------------------------------------ what to do
const needs = exe => { if (spawnSync(exe, [exe === ffmpeg ? '-version' : '--version']).error) { console.log(`${exe} was not found. Install it, or write its path into the environment variable ${exe === ffmpeg ? 'FFMPEG' : 'PYTHON'}.`); process.exit(1); } };
try {
  if (what === 'shots') { needs(ffmpeg); const [form, page = 'en'] = name.split('-'), ids = (more || opt('ids') || Object.keys(SHOTS).join()).split(','); if (!KINDS[form]) throw new Error('Which shots? tall-en, tall-sk, wide-en or wide-sk'); await shoot(form, page, ids, false); }
  else if (what === 'stills') { needs(ffmpeg); const [form, page = 'en'] = name.split('-'); await stills(form, page, (more || opt('ids')).split(',')); }
  else if (['all', 'cut', 'draft'].includes(what)) {
    const F = filmOf(name); needs(ffmpeg); if (what === 'all' || what === 'draft') { const ids = opt('ids') ? opt('ids').split(',') : missing(F, flag('again')); if (ids.length) await shoot(F.form, F.page, ids, what === 'draft'); }
    if (what === 'draft') await sheet(F); else { if (F.id !== 'teaser') needs(python); await cut(F); }
  } else if (what === 'page') {
    const film = async (k, l) => { const f = await json(join(BOX, `${k === 'wide' ? 'wide30' : 'reel30'}-${l}.json`)), to = `assets/guide/guide-${k}${l === 'en' ? '' : '-' + l}`, at = PARTS.map(([id, s, b]) => [id, Math.round((f.at[s === 'tile' ? 'hook' : s] + b * BEAT / FPS) * 100) / 100]), upto = i => at[i + 1]?.[1] ?? f.seconds; return { width: f.width, height: f.height, seconds: f.seconds, poster: to + '.webp', files: [[to + '.mp4', 'video/mp4']], at: Object.fromEntries(at), lines: Object.fromEntries(at.map(([id, t], i) => [id, f.voice.filter(v => v.at >= t && v.at < upto(i)).map(v => f.lines[v.id])])) }; };
    const G = {}; for (const l of ['en', 'sk']) { const s = l === 'en' ? '' : '-' + l; G[l] = { wide: await film('wide', l), tall: await film('tall', l), teaser: { width: 480, height: 360, poster: `assets/guide/teaser${s}.webp`, files: [[`assets/guide/teaser${s}.mp4`, 'video/mp4']] }, parts: PARTS.map(([id, , , t]) => ({ id, title: t[l] })) }; }
    await writeFile(join(root, 'src', 'ui', 'guide-data.js'), `// Written by scripts/film/film.mjs: the files of the video guide in every language, its parts with their times, and its words.\nexport const GUIDE = ${JSON.stringify(G, null, 1)};\n`); console.log('src/ui/guide-data.js is written.');
  } else { console.log(/^(\/\/.*\n)+/m.exec(await readFile(here('film.mjs'), 'utf8'))[0].replace(/^\/\/ ?/gm, '')); process.exitCode = what ? 1 : 0; }
} catch (e) { console.log(`${e.stack && !/^(There is|These shots|Which)/.test(e.message) ? e.stack.split('\n').slice(0, 7).join('\n') : e.message}`); process.exitCode = 1; }
process.exit();
