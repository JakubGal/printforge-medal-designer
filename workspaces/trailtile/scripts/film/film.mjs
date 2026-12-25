#!/usr/bin/env node
// Films the video guide of the start page: the real app, used by a script (story.mjs), one picture after the other.
//   node scripts/film/film.mjs draft wide          goes through the story without filming; one picture for every line of words
//   node scripts/film/film.mjs parts wide a,b      films these parts (after a draft); several can run at the same time
//   node scripts/film/film.mjs join wide           puts the parts together and writes the files in assets/guide/
//   node scripts/film/film.mjs page                writes src/ui/guide-data.js: files, parts, times and words of both films
// "wide" is the film for computers, "tall" the one for phones; "wide-sk" and "tall-sk" are the same in Slovak. Needs Chrome and ffmpeg.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../serve.mjs';
import { browser, Camera, nap, reel } from './camera.mjs';
import { PARTS, TEASER, language } from './story.mjs';
import { speaker } from '../../src/lang/words.js';
import { EXAMPLES } from '../../src/ui/examples.js';
import { unpack } from '../../src/core/design.js';
import { unpackRoute, lineLength } from '../../src/core/route.js';

const root = fileURLToPath(new URL('../..', import.meta.url)), [, , what = 'draft', kind = 'wide', only = ''] = process.argv, OUT = join(process.env.FILM || join(root, '..', 'film'), kind), FPS = 30;
const KINDS = { wide: { width: 960, height: 600, dpr: 1.8, w: 1280, h: 720, band: 60 }, tall: { width: 360, height: 700, dpr: 2.5, w: 390, h: 663, band: 88, tall: true } }, [form, lang = 'en'] = kind.split('-'), KIND = KINDS[form], size = k => [Math.round(k.width * k.dpr), Math.round(k.height * k.dpr)];
const ffmpeg = process.env.FFMPEG || 'ffmpeg', ASSETS = join(root, 'assets', 'guide');

/** The words of the film in a language; a missing line stops the film. */
async function wordsIn(l) {
  if (l === 'en') return t => t; const { default: lines } = await import(`./story-${l}.mjs`), { tidy } = await import(`../../src/lang/${l}.js`);
  return t => { if (!Object.hasOwn(lines, t)) throw new Error(`story-${l}.mjs has no words for: ${t}`); return tidy(lines[t]); };
}
const words = await wordsIn(lang), page = speaker(lang === 'en' ? null : await import(`../../src/lang/${lang}.js`)); language(words, (t, v) => /^\d+$/.test(t) ? t : page.tx(t, v), page.filament);

/** The file that is uploaded in the film: the public route to Rysy, with made up times. */
function gpx() {
  const { route } = unpack(EXAMPLES[0].design), P = unpackRoute(route)[0], L = lineLength(P), E = route.ele, t0 = Date.UTC(2026, 6, 12, 4, 30); let at = 0;
  const pts = P.map((p, i) => { if (i) at += lineLength([P[i - 1], p]); const f = at / L, k = f * (E.length - 1), j = Math.min(E.length - 2, Math.floor(k)); return `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}"><ele>${(E[j] + (E[j + 1] - E[j]) * (k - j)).toFixed(1)}</ele><time>${new Date(t0 + Math.round(f * route.seconds) * 1000).toISOString()}</time></trkpt>`; });
  return `<?xml version="1.0"?><gpx version="1.1" creator="film" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Morning Run</name><trkseg>${pts.join('')}</trkseg></trk></gpx>`;
}

const ask = async (url, ms = 6000) => { const r = await fetch(url, { headers: { 'User-Agent': 'Trailtile/1.0 (map maker)' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('status ' + r.status); return Buffer.from(await r.arrayBuffer()); };
/** When the quick search (Photon) is down, the same places come from OpenStreetMap's own search, written the way Photon writes them. */
async function standIn(url) {
  const u = new URL(url); if (u.host !== 'photon.komoot.io') return null; const r = JSON.parse(await ask(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&namedetails=1&accept-language=${lang}&limit=${u.searchParams.get('limit') || 6}&q=${encodeURIComponent(u.searchParams.get('q'))}`, 9000));
  return Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: r.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [+p.lon, +p.lat] }, properties: { name: lang === 'en' ? p.name : p.namedetails?.name || p.name, city: p.address?.city, state: p.address?.state, country: p.address?.country, countrycode: p.address?.country_code?.toUpperCase(), osm_value: p.type, extent: p.boundingbox ? [+p.boundingbox[2], +p.boundingbox[1], +p.boundingbox[3], +p.boundingbox[0]] : undefined } })) }));
}
/** The answers of the search and route services are kept: every take gets the same ones, and nobody is asked twice. */
async function answers(b) {
  const box = join(OUT, '..', 'answers'); await mkdir(box, { recursive: true });
  b.on('Fetch.requestPaused', async p => {
    const { url, method } = p.request, requestId = p.requestId; if (method !== 'GET') { await b.send('Fetch.continueRequest', { requestId }).catch(() => {}); return; }
    const file = join(box, createHash('sha1').update(url).digest('hex').slice(0, 24)); let body = await readFile(file).catch(() => null);
    for (let i = 0; !body && i < 5; i++) { try { body = await ask(url); } catch (e) { console.log(`  ${new URL(url).host}: ${e.message}`); body = await standIn(url).catch(() => null); } if (body) await writeFile(file, body); else await nap(700 * (i + 1)); }
    await b.send(body ? 'Fetch.fulfillRequest' : 'Fetch.failRequest', body ? { requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: body[0] === 0x3c ? 'image/svg+xml' : body[0] === 0x89 ? 'image/png' : 'application/json' }], body: body.toString('base64') } : { requestId, errorReason: 'Failed' }).catch(() => {});
  });
  await b.send('Fetch.enable', { patterns: ['photon.komoot.io', 'nominatim.openstreetmap.org', '*valhalla*', 'brouter.de', 'routing.openstreetmap.de', 'hiking.waymarkedtrails.org'].map(h => ({ urlPattern: `https://${h}/*` })) });
}

async function open(name) {
  const s = await serve(0), b = await browser(join(OUT, 'chrome-' + name), { width: KIND.width, height: KIND.height, dpr: KIND.dpr, touch: KIND.tall, lang: lang === 'en' ? 'en-GB' : lang }); await writeFile(join(OUT, 'Rysy.gpx'), gpx());
  b.on('Runtime.exceptionThrown', p => console.log('  ! ' + (p.exceptionDetails.exception?.description || p.exceptionDetails.text).split('\n')[0]));
  await b.send('Page.setInterceptFileChooserDialog', { enabled: true }); let box = null; b.on('Page.fileChooserOpened', p => { box = p.backendNodeId; });
  await answers(b); await b.send('Storage.clearDataForOrigin', { origin: s.url.slice(0, -1), storageTypes: 'local_storage' }); await b.send('Page.navigate', { url: s.url + 'scripts/film/stage.html' }); await nap(700); await b.run(`stage.setup(${JSON.stringify(KIND)})`);
  await b.run(`new Promise(ok => { const f = document.getElementById('app'); f.onload = () => ok(1); f.src = '/?lang=${lang}'; })`);
  const c = new Camera(b, { ...KIND, fps: FPS, words }); c.giveFile = async () => { for (let i = 0; i < 40 && !box; i++) await nap(50); await b.send('DOM.setFileInputFiles', { files: [join(OUT, 'Rysy.gpx')], backendNodeId: box }); box = null; for (let i = 0; i < 60 && await c.app(`d.body.dataset.screen !== 'edit'`); i++) await nap(30); };
  await c.until('app && app.ready', { most: 60 }); await c.ready(); await b.roll(); return { b, c, close: async () => { await b.close(); s.server.close(); } };
}
const stateFile = id => join(OUT, `at-${id}.json`);
async function keep(c, id) { await writeFile(stateFile(id), JSON.stringify({ ...await c.b.run('stage.save()'), at: c.at, show: c.show, said: c.lines.at(-1) })); }
async function begin(c, id) {
  const s = JSON.parse(await readFile(stateFile(id), 'utf8')); if (s.screen === 'edit') { await c.b.run(`stage.load(${JSON.stringify(s)})`); await c.ready(); for (let i = 0; i < 70; i++) await c.b.run('__clock.step(33)'); await c.b.run(`stage.back(${JSON.stringify(s)})`); const far = Math.hypot(...(await c.b.run('stage.save()')).cam.map((v, i) => v - s.cam[i])); if (far > 3) console.log(`  ! ${id}: the camera stands ${far.toFixed(0)} mm from where the part before left it`); } if (s.said) await c.say(s.said.part, s.said.text); c.at = s.at; c.show = s.show; await c.stay(0.4); await c.mouse('mouseMoved'); await c.stay(0.1);
}

if (what !== 'draft' && what !== 'page' && spawnSync(ffmpeg, ['-version']).error) { console.log('ffmpeg was not found. Install it, or set FFMPEG to the path of the program.'); process.exit(1); }
await mkdir(OUT, { recursive: true }); const wanted = only ? only.split(',') : PARTS.map(p => p.id), list = PARTS.filter(p => wanted.includes(p.id)), t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
if (what === 'draft') {
  const { b, c, close } = await open('draft-' + (only || 'all').replace(/\W/g, '-')); let i = 0;
  try {
    if (list[0] !== PARTS[0]) await begin(c, list[0].id); const say = c.say.bind(c); let line = 0, id; const photo = async () => { if (line) await writeFile(join(OUT, `draft-${id}-${line}.png`), await c.photo()); };
    c.say = async (...a) => { await photo(); line++; await say(...a); };
    for (const p of list) { id = p.id; line = 0; await keep(c, p.id); const from = c.time; await p.go(c); await photo(); line = 0; console.log(`${sec().padStart(6)}  ${p.id.padEnd(9)} ${(c.time - from).toFixed(1)} s of film`); i++; }
    const next = PARTS[PARTS.indexOf(list.at(-1)) + 1]; if (next) await keep(c, next.id); console.log(`all together ${c.time.toFixed(1)} s`);
  } catch (e) { console.log(`STOPPED in ${list[i]?.id}: ${e.stack.split('\n').slice(0, 6).join('\n')}`); await writeFile(join(OUT, 'stopped.png'), await c.photo().catch(() => Buffer.alloc(0))); process.exitCode = 1; } finally { await close(); }
}
if (what === 'parts') {
  const { c, close } = await open('film-' + only.replace(/\W/g, '-'));
  try {
    for (const p of list) {
      await begin(c, p.id); c.n = 0; c.lines = []; const file = join(OUT, `part-${p.id}.mkv`); c.film = reel(ffmpeg, file, FPS, size(KIND)); await p.go(c); const f = c.film; c.film = null; await f.end(); await writeFile(join(OUT, `part-${p.id}.json`), JSON.stringify({ id: p.id, pictures: c.n, lines: c.lines })); console.log(`${sec().padStart(6)}  ${p.id.padEnd(9)} ${c.time.toFixed(1)} s, ${c.n} pictures`);
    }
  } catch (e) { console.log(`STOPPED: ${e.stack.split('\n').slice(0, 6).join('\n')}`); process.exitCode = 1; } finally { await close(); }
}

/** Runs ffmpeg and tells what went wrong. */
function ff(args) { const r = spawnSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr || 'ffmpeg failed'); }
const kb = async f => `${((await stat(f)).size / 1024).toFixed(0)} KB`, COLOUR = 'scale=out_color_matrix=bt709:out_range=tv:flags=lanczos', TAGS = ['-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-an'];
const H264 = crf => ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), '-profile:v', 'high', '-tune', 'animation', '-movflags', '+faststart'];

if (what === 'join') {
  await mkdir(ASSETS, { recursive: true }); const takes = []; let from = 0; for (const p of PARTS) { const t = JSON.parse(await readFile(join(OUT, `part-${p.id}.json`), 'utf8')); takes.push({ ...t, from: from / FPS }); from += t.pictures; }
  const seconds = from / FPS, reels = join(OUT, 'reels.txt'), film = join(ASSETS, `guide-${kind}.mp4`), poster = join(ASSETS, `guide-${kind}.webp`); await writeFile(reels, takes.map(t => `file 'part-${t.id}.mkv'`).join('\n'));
  // every part begins with a full picture, so jumping to it is quick
  ff(['-f', 'concat', '-safe', '0', '-i', reels, '-vf', COLOUR, ...H264(30), '-g', '240', '-force_key_frames', takes.map(t => t.from.toFixed(3)).join(','), ...TAGS, film]);
  ff(['-i', join(OUT, 'part-start.mkv'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '72', poster]);
  await writeFile(join(OUT, 'film.json'), JSON.stringify({ seconds, at: Object.fromEntries(takes.map(t => [t.id, Math.round(t.from * 100) / 100])), lines: Object.fromEntries(takes.map(t => [t.id, t.lines.map(l => l.text)])) })); console.log(`${sec()}  ${kind}: ${seconds.toFixed(1)} s, ${await kb(film)}, first picture ${await kb(poster)}`);
  if (form === 'wide') {
    // the small moving picture on the start page: only the 3D view without its buttons, a few short looks one after the other
    const [W] = size(KIND), k = W / KIND.w, x = n => Math.round(n * k / 2) * 2, y = n => x(n + KIND.band * KIND.dpr / k), small = join(ASSETS, `${kind.replace('wide', 'teaser')}.mp4`), still = small.replace(/mp4$/, 'webp'), looks = TEASER.map(([id, a, b]) => { const long = a < 0 ? takes.find(t => t.id === id).pictures / FPS : 0; return [id, long + a, long + b]; });
    const ins = looks.flatMap(([id, a, b]) => ['-ss', a.toFixed(3), '-t', (b - a).toFixed(3), '-i', join(OUT, `part-${id}.mkv`)]), cut = `delogo=x=${x(12)}:y=${y(648)}:w=${x(246)}:h=${x(60)},crop=${x(800)}:${x(600)}:${x(30)}:${y(62)},scale=480:360:flags=lanczos`;
    ff([...ins, '-filter_complex', `${looks.map((_, i) => `[${i}:v]${cut},setpts=PTS-STARTPTS[v${i}]`).join(';')};${looks.map((_, i) => `[v${i}]`).join('')}concat=n=${looks.length}:v=1,${COLOUR}`, ...H264(27), ...TAGS, small]);
    ff(['-i', small, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '76', still]); console.log(`${sec()}  teaser: ${looks.reduce((s, [, a, b]) => s + b - a, 0).toFixed(1)} s, ${await kb(small)}, still ${await kb(still)}`);
  }
}
if (what === 'page') {
  const film = async (k, l) => { const n = l === 'en' ? k : `${k}-${l}`, f = JSON.parse(await readFile(join(OUT, '..', n, 'film.json'), 'utf8')), [width, height] = size(KINDS[k]); return { width, height, seconds: Math.round(f.seconds * 10) / 10, poster: `assets/guide/guide-${n}.webp`, files: [[`assets/guide/guide-${n}.mp4`, 'video/mp4']], at: f.at, lines: Object.fromEntries(PARTS.map(p => [p.id, p.part ? f.lines[p.id] : []])) }; };
  const G = {}, small = l => l === 'en' ? 'teaser' : `teaser-${l}`; for (const l of ['en', 'sk']) { const w = await wordsIn(l); try { G[l] = { wide: await film('wide', l), tall: await film('tall', l), teaser: { width: 480, height: 360, poster: `assets/guide/${small(l)}.webp`, files: [[`assets/guide/${small(l)}.mp4`, 'video/mp4']] }, parts: PARTS.map(p => ({ id: p.id, title: w(p.title) })) }; } catch (e) { if (l === 'en' || e.code !== 'ENOENT') throw e; console.log(`${l}: no film yet`); } }
  await writeFile(join(root, 'src', 'ui', 'guide-data.js'), `// Written by scripts/film/film.mjs: the files of the video guide in every language, its parts with their times, and its words.\nexport const GUIDE = ${JSON.stringify(G, null, 1)};\n`); console.log(`guide-data.js: ${Object.entries(G).map(([l, g]) => `${l} ${g.wide.seconds} s and ${g.tall.seconds} s`).join(', ')}`);
}
process.exit();
