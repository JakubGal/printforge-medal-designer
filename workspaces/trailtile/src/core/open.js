// Opens the files that somebody chooses on the page. A zip file is looked into piece by piece: first its list of contents, then only the runs.
// The one from Apple Health can be several gigabytes, nearly all of it one text that nobody needs here, and a phone could never load that.
import { inflateSync } from '../../vendor/fflate.js';
import { runsIn, statsOf, clockAt, isRun, lineLength } from './route.js';
import { onward } from './geo.js';
import { sameRoute, nice } from './begin.js';
import { distM } from './geo.js';

const MB = 2 ** 20, FULL = 0xffffffff, damaged = () => new Error('This zip file is damaged.');

/** What is inside a zip file: [{name, size, bytes: () => its content}]. file: a File or Blob; only the needed parts of it are read. */
export async function inZip(file) {
  const part = async (a, n) => { const b = await file.slice(a, a + n).arrayBuffer(); if (b.byteLength < n) throw damaged(); return new DataView(b); }, long = (v, p) => v.getUint32(p, true) + v.getUint32(p + 4, true) * 2 ** 32;
  const n = Math.min(file.size, 65557), from = file.size - n, end = await part(from, n); let e = n - 22; while (e >= 0 && end.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw damaged();
  let count = end.getUint16(e + 10, true), size = end.getUint32(e + 12, true), at = end.getUint32(e + 16, true);
  if ((at === FULL || size === FULL || count === 0xffff) && e >= 20 && end.getUint32(e - 20, true) === 0x07064b50) { const big = await part(long(end, e - 12), 56); if (big.getUint32(0, true) !== 0x06064b50) throw damaged(); count = long(big, 32); size = long(big, 40); at = long(big, 48); }      // the kind for more than 4 GB
  const v = await part(at, size), text = new TextDecoder(), out = [];
  for (let p = 0; count > 0 && p + 46 <= size; count--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw damaged(); const how = v.getUint16(p + 10, true), a = v.getUint16(p + 28, true), b = v.getUint16(p + 30, true), name = text.decode(new Uint8Array(v.buffer, p + 46, a)), q = [v.getUint32(p + 24, true), v.getUint32(p + 20, true), v.getUint32(p + 42, true)];      // full size, packed size, place
    if (q.includes(FULL)) for (let x = p + 46 + a, to = x + b; x + 4 <= to; x += 4 + v.getUint16(x + 2, true)) if (v.getUint16(x, true) === 1) { let y = x + 4; for (let i = 0; i < 3; i++) if (q[i] === FULL) { q[i] = long(v, y); y += 8; } break; }
    const [full, packed, place] = q; out.push({ name, size: full, bytes: async () => { const h = await part(place, 30); if (h.getUint32(0, true) !== 0x04034b50 || (how && how !== 8)) throw damaged(); const d = new Uint8Array((await part(place + 30 + h.getUint16(26, true) + h.getUint16(28, true), packed)).buffer); try { return how ? inflateSync(d, { out: new Uint8Array(full) }) : d; } catch { throw damaged(); } } });
    p += 46 + a + b + v.getUint16(p + 32, true);
  }
  return out;
}

/** When a run was, if its file name says so: {date: '2026-05-17', time: '09:41'}. route_2026-05-17_9.41am.gpx, 20260517_094112.fit, 2026-05-17-0941.gpx */
export function dayIn(name) {
  const m = /(?<!\d)((?:19|20)\d\d)([-_.]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?:[T_\s-]+([01]?\d|2[0-3])[-_.:h]?([0-5]\d)(?:[-_.:]?[0-5]\d)?\s*([ap]m)?)?(?!\d)/i.exec(name.replace(/^.*[\\/]/, '')); if (!m) return { date: '', time: '' };
  const h = m[5] === undefined ? '' : m[7] ? +m[5] % 12 + (/p/i.test(m[7]) ? 12 : 0) : +m[5]; return { date: `${m[1]}-${m[3]}-${m[4]}`, time: h === '' ? '' : `${String(h).padStart(2, '0')}:${m[6]}` };
}

/** The shape of a run as a small path in a square of 40. */
export function sketch(lines) {
  lines = onward(lines); const all = lines.flat(), k = Math.cos((all[all.length >> 1]?.[1] || 0) * Math.PI / 180), xs = all.map(p => p[0] * k), ys = all.map(p => p[1]), lo = a => a.reduce((m, v) => Math.min(m, v), Infinity), hi = a => a.reduce((m, v) => Math.max(m, v), -Infinity), [x0, x1, y0, y1] = [lo(xs), hi(xs), lo(ys), hi(ys)], s = 40 / Math.max(x1 - x0, y1 - y0, 1e-6), step = Math.max(1, Math.ceil(all.length / 90));
  return lines.map(l => l.filter((_, i) => i % step === 0 || i === l.length - 1).map((p, i) => `${i ? 'L' : 'M'}${(20 + (p[0] * k - (x0 + x1) / 2) * s).toFixed(1)} ${(20 - (p[1] - (y0 + y1) / 2) * s).toFixed(1)}`).join('')).join('');
}

/** runsIn, but a file that breaks off in the middle is explained too. */
const runsOf = (name, data) => { try { return runsIn(name, data); } catch (e) { throw e.constructor === Error && /\.$/.test(e.message) ? e : new Error('This file is damaged. Export the run once more.'); } };      // our own sentences end with a full stop
const KINDS = ['gpx', 'tcx', 'fit', 'kml', 'geojson', 'json'], kindOf = n => KINDS.indexOf(/\.(\w+)(?:\.gz)?$/.exec(n.toLowerCase())?.[1]), startOf = r => r.lines[0].find(p => p[3])?.[3] || null;
/** The same run is often there as GPX and as TCX or FIT: one of them is enough. And beside real run files, a .json is something else (adidas Running puts one beside every GPX file). */
function each(files) {
  const best = new Map(), real = files.some(q => kindOf(q.name) < 5); for (const q of files) { const k = q.name.replace(/\.\w+(\.gz)?$/, ''), old = best.get(k); if ((!real || kindOf(q.name) < 5) && (!old || kindOf(q.name) < kindOf(old.name))) best.set(k, q); } return [...best.values()];
}

/** Stops at a file that cannot be a run, with words that say what it is and what to do. head: its first bytes. */
function refuse(name, head) {
  const end = /\.(\w+)$/.exec(name.toLowerCase())?.[1] || '', is = (...b) => b.every((v, i) => head[i] === v);
  if (/^(crdownload|opdownload|part|partial|download|tmp)$/.test(end)) throw new Error('This file is not finished yet. Wait until your browser has saved it, then choose it again.');
  if (/^(jpe?g|png|heic|webp|gif)$/.test(end) || is(0xff, 0xd8, 0xff) || is(0x89, 0x50, 0x4e, 0x47)) throw new Error('This is a picture. The map needs the file of your run, which ends in GPX, FIT or TCX.');
  if (/^(3mf|stl|stp|step|obj|gcode)$/.test(end)) throw new Error('This is a file for the 3D printer. The map needs the file of your run, which ends in GPX, FIT or TCX.');
  if (/^(csv|xlsx?|ods|numbers)$/.test(end)) throw new Error('This is a table without the route. Open the run itself and export it as GPX.');
  if (/^(docx|pptx|od[tp]|pages|key|epub|apk)$/.test(end)) throw new Error('This file type is not supported. Use the GPX, FIT, TCX or KML file from your watch or app.');      // they are zip files inside
  if (/^[\s\ufeff]*(<!doctype html|<html)/i.test(new TextDecoder().decode(head))) throw new Error('This is a web page and not a run. Log in on that website first, then export the run once more.');
}

/**
 * Every run in a file that was chosen on the page, like runsIn. When a zip holds several different runs, pick(list) shows them, the newest first,
 * and gives back the wanted ones, or null when it was closed. An entry is {name, date, time, run: () => the run, look: () => a few numbers and its shape}.
 */
export async function runsFrom(file, pick) {
  if (file.size === 0) throw new Error('This file is empty. Export the run once more.'); let head; try { head = new Uint8Array(await file.slice(0, 600).arrayBuffer()); } catch { throw new Error('This file could not be read. If it is a folder, open it and choose the file inside.'); }
  const [a, b] = head; refuse(file.name, head); if (a !== 0x50 || b !== 0x4b) { if (/<!DOCTYPE HealthData|<HealthData/.test(await file.slice(0, 3000).text())) throw new Error('This is all of your health data, but the routes are not in it. Choose the whole ZIP file, or a GPX file from its folder workout-routes.'); if (file.size > 200 * MB) throw new Error('This file is too big for one run.'); return runsOf(file.name, await file.arrayBuffer()); }
  const all = (await inZip(file)).filter(q => isRun(q.name)), small = all.filter(q => q.size < 200 * MB); if (!small.length) throw new Error(all.length ? 'The file inside this zip is too big.' : 'There is no GPX, FIT, TCX or KML file inside this zip.');
  const list = each(small).map(q => {
    const e = { name: q.name.replace(/^.*[\\/]/, ''), ...dayIn(q.name), run: async () => { const d = await q.bytes(); return runsOf(q.name, d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength))[0]; } };
    e.look = async () => { const r = await e.run(); const at = r.lines[0].find(p => p[3]); return { ...statsOf(r.lines), start: at ? clockAt(at[3], at[0]) : '', title: nice(r.name), shape: sketch(r.lines) }; }; return e;
  });
  if (list.length <= 20 && small.reduce((n, q) => n + q.size, 0) < 60 * MB) {
    const runs = [], bad = []; for (const e of list) try { const r = await e.run(); e.run = async () => r; if (!runs.some(o => startOf(r) && startOf(o) === startOf(r))) runs.push(r); } catch (x) { bad.push(x); }
    if (!runs.length) throw bad[0]; if (runs.slice(0, -1).every(r => sameRoute(r.lines, runs.at(-1).lines))) return runs;      // one run, or the same race in several years: nothing to ask
  }
  const key = e => `${e.date || '0'} ${e.time}`; list.sort((p, q) => key(q).localeCompare(key(p)) || q.name.localeCompare(p.name, 'en', { numeric: true }));
  const some = await pick(list); return some ? Promise.all(some.map(e => e.run())) : [];
}

const endOf = r => r.lines.at(-1).findLast(p => p[3])?.[3] || null, long = r => r.lines.reduce((s, l) => s + lineLength(l), 0);
/** The same run once more: a file that was chosen twice, or one run as GPX and as FIT, which may begin a moment apart. Without times the way itself has to tell. */
function twin(a, b) {
  const [s, t] = [a, b].map(startOf), [x, y] = [a, b].map(long), near = m => distM(a.lines[0][0], b.lines[0][0]) < m && distM(a.lines.at(-1).at(-1), b.lines.at(-1).at(-1)) < m; if (Math.abs(x - y) > Math.max(x, y) * 0.03) return false;
  return s && t ? Math.abs(s - t) < 5000 && Math.abs(endOf(a) - endOf(b)) < 60000 && near(500) : near(50);
}

/** The runs of several files, each run once: {runs, wrong: [[name, why]], twice: [names]}. */
export async function allRuns(files, pick) {
  const runs = [], wrong = [], twice = [];
  for (const f of files) try { for (const r of await runsFrom(f, pick)) if (runs.some(q => twin(q, r))) twice.push(f.name); else runs.push(r); } catch (e) { wrong.push([f.name, e.message]); }
  return { runs, wrong, twice: [...new Set(twice)] };
}

/** Whether a file that nobody has chosen, but that has just arrived, is a run. Of a zip file only the list of contents is read. */
export async function looksLikeRun(file) {
  try { const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer()); if (a !== 0x50 || b !== 0x4b) return kindOf(file.name) >= 0 && kindOf(file.name) < 5; return (await inZip(file)).some(q => isRun(q.name) && kindOf(q.name) < 5); } catch { return false; }
}
