// Reading runs: GPX, TCX, KML, GeoJSON and Garmin/Coros/Suunto FIT files, plus the numbers printed on the frame.
// No DOM is used, so the same code runs in the page, in a worker and in Node.
import { unzipSync, gunzipSync } from '../../vendor/fflate.js';
import { distM, simplify, encodeLine, decodeLine, metresPerWorld, lonToX, latToY, onward } from './geo.js';

const num = s => { const v = parseFloat(s); return Number.isFinite(v) ? v : null; };
const time = s => { const t = Date.parse(s); return Number.isFinite(t) ? t : null; };
const unxml = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&').trim();

function parseGpx(t) {
  const lines = [];
  const pointsIn = (xml, tag) => {
    const out = [], re = new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g');
    for (let m; (m = re.exec(xml));) {
      const lat = num(/\blat\s*=\s*["']([^"']+)/.exec(m[1])?.[1]), lon = num(/\blon\s*=\s*["']([^"']+)/.exec(m[1])?.[1]);
      if (lat === null || lon === null) continue;
      const b = m[2] || '';
      out.push([lon, lat, num(/<ele>([^<]+)/.exec(b)?.[1]), time(/<time>([^<]+)/.exec(b)?.[1])]);
    }
    return out;
  };
  for (const m of t.matchAll(/<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/g)) lines.push(pointsIn(m[1], 'trkpt'));
  if (!lines.some(l => l.length > 1)) lines.push(pointsIn(t, 'trkpt'));
  if (!lines.some(l => l.length > 1)) lines.push(pointsIn(t, 'rtept'));
  const trk = /<(?:trk|rte)\b[^>]*>([\s\S]*?)(?:<trkseg|<rtept|<\/trk|<\/rte)/.exec(t)?.[1] || t;
  return { name: unxml(/<name>([\s\S]*?)<\/name>/.exec(trk)?.[1] || /<metadata>[\s\S]*?<name>([\s\S]*?)<\/name>/.exec(t)?.[1] || ''), lines };
}

function parseTcx(t) {
  const lines = [];
  for (const tr of t.matchAll(/<Track\b[^>]*>([\s\S]*?)<\/Track>/g)) {
    const l = [];
    for (const p of tr[1].matchAll(/<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/g)) {
      const lat = num(/<LatitudeDegrees>([^<]+)/.exec(p[1])?.[1]), lon = num(/<LongitudeDegrees>([^<]+)/.exec(p[1])?.[1]);
      if (lat === null || lon === null) continue;
      l.push([lon, lat, num(/<AltitudeMeters>([^<]+)/.exec(p[1])?.[1]), time(/<Time>([^<]+)/.exec(p[1])?.[1])]);
    }
    lines.push(l);
  }
  return { name: unxml(/<Notes>([\s\S]*?)<\//.exec(t)?.[1] || /<Course\b[^>]*>\s*<Name>([\s\S]*?)<\//.exec(t)?.[1] || ''), lines };      // any other <Name> is the one of a watch or of a program
}

function parseKml(t) {
  const lines = [];
  for (const m of t.matchAll(/<gx:Track\b[^>]*>([\s\S]*?)<\/gx:Track>/g)) {
    const when = [...m[1].matchAll(/<when>([^<]+)/g)].map(w => time(w[1]));
    lines.push([...m[1].matchAll(/<gx:coord>([^<]+)/g)].map((c, i) => { const v = c[1].trim().split(/\s+/).map(Number); return [v[0], v[1], v[2] ?? null, when[i] ?? null]; }));
  }
  for (const m of t.matchAll(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/g))
    lines.push(m[1].trim().split(/\s+/).map(c => c.split(',').map(Number)).filter(v => Number.isFinite(v[0]) && Number.isFinite(v[1])).map(v => [v[0], v[1], Number.isFinite(v[2]) ? v[2] : null, null]));
  return { name: unxml(/<Placemark\b[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>/.exec(t)?.[1] || /<name>([\s\S]*?)<\/name>/.exec(t)?.[1] || ''), lines };
}

function parseGeoJson(t) {
  const lines = []; let name = '';
  const walk = o => {
    if (!o || typeof o !== 'object') return;
    if (o.type === 'FeatureCollection') return o.features?.forEach(walk);
    if (o.type === 'Feature') { name ||= String(o.properties?.name || o.properties?.title || ''); return walk(o.geometry); }
    if (o.type === 'GeometryCollection') return o.geometries?.forEach(walk);
    const add = c => lines.push(c.map(p => [+p[0], +p[1], Number.isFinite(p[2]) ? p[2] : null, null]));
    if (o.type === 'LineString') add(o.coordinates);
    if (o.type === 'MultiLineString') o.coordinates.forEach(add);
  };
  walk(JSON.parse(t));
  return { name, lines };
}

/** The part of the FIT format a map needs: "record" messages with position, altitude and time. */
function parseFit(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), pts = [], breaks = new Set();
  let p = 0;
  while (p + 12 < u8.length) {                                 // a file may hold several FIT parts
    const head = u8[p], size = v.getUint32(p + 4, true), defs = {};
    if (String.fromCharCode(...u8.slice(p + 8, p + 12)) !== '.FIT') throw new Error('This is not a FIT file.');
    let q = p + head, last = 0; const end = Math.min(u8.length, p + head + size);
    while (q < end) {
      const h = u8[q++], comp = h & 0x80, id = comp ? (h >> 5) & 3 : h & 15;
      if (!comp && h & 0x40) {
        const le = u8[q + 1] === 0, global = v.getUint16(q + 2, le), n = u8[q + 4]; q += 5;
        const f = []; for (let i = 0; i < n; i++, q += 3) f.push([u8[q], u8[q + 1], u8[q + 2]]);
        let dev = 0; if (h & 0x20) { const m = u8[q++]; for (let i = 0; i < m; i++, q += 3) dev += u8[q + 1]; }
        defs[id] = { le, global, f, dev }; continue;
      }
      const d = defs[id]; if (!d) throw new Error('This FIT file is damaged.');
      const r = {};
      for (const [num_, sz, bt] of d.f) {
        const ty = bt & 31; let x = null;
        if (sz === 4 && ty === 5) { x = v.getInt32(q, d.le); if (x === 0x7fffffff) x = null; }
        else if (sz === 4 && (ty === 6 || ty === 12)) { x = v.getUint32(q, d.le); if (x === 0xffffffff) x = null; }
        else if (sz === 2 && (ty === 4 || ty === 11)) { x = v.getUint16(q, d.le); if (x === 0xffff) x = null; }
        else if (sz === 1) { x = u8[q]; if (x === 0xff) x = null; }
        r[num_] = x; q += sz;
      }
      q += d.dev;
      if (r[253] != null) last = r[253];
      else if (comp) { const o = h & 31; last += (o - (last & 31) + 32) & 31; }
      if (d.global === 20 && r[0] != null && r[1] != null) {
        const alt = r[78] ?? r[2];
        pts.push([r[1] * 180 / 2 ** 31, r[0] * 180 / 2 ** 31, alt != null ? alt / 5 - 500 : null, last ? (last + 631065600) * 1000 : null]);
      } else if (d.global === 21 && r[0] === 0 && (r[1] === 1 || r[1] === 4)) breaks.add(pts.length);   // timer stopped
    }
    p = end + 2;
  }
  return { name: '', lines: [pts] };
}

const RUN = /\.(gpx|fit|tcx|kml|geojson|json)(\.gz)?$/i, plain = n => n.replace(/^.*[\\/]/, '').replace(/\.gz$/i, '');
/** Whether a file inside a zip can be a run. */
export const isRun = name => RUN.test(name) && !/(^|\/)(__MACOSX|\.)/.test(name);
/** Every run in a file: one for a GPX, FIT, TCX, KML or GeoJSON file, several for a zip. [{name, lines, file}] */
export function runsIn(fileName, buf) {
  const u8 = new Uint8Array(buf), one = (n, b) => ({ ...parseRun(plain(n), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), file: plain(n) }), open = b => b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b;
  if (u8[0] !== 0x50 || u8[1] !== 0x4b) return [one(fileName, open(u8))];
  let n = 0, big = false; const inside = f => { if (!isRun(f.name)) return false; if (f.originalSize > 2e8) { big = true; return false; } return ++n <= 20; };
  let files; try { files = unzipSync(u8, { filter: inside }); } catch { throw new Error('This zip file is damaged.'); }
  if (n > 20) throw new Error(`There are ${n} runs in this zip file. Unpack it and choose the ones you want on the map.`);
  if (!n) throw new Error(big ? 'The file inside this zip is too big.' : 'There is no GPX, FIT, TCX or KML file inside this zip.');
  return Object.entries(files).map(([f, b]) => one(f, open(b)));
}

/** Reads a run file. Returns {name, lines: [[lon, lat, ele, time]...]} or throws an Error a person can act on. */
export function parseRun(fileName, buf) {
  const u8 = new Uint8Array(buf), ext = (/\.([a-z0-9]+)$/i.exec(fileName) || [])[1]?.toLowerCase();
  let run;
  if (ext === 'fit' || (u8.length > 12 && String.fromCharCode(...u8.slice(8, 12)) === '.FIT')) run = parseFit(buf);
  else {
    const t = new TextDecoder().decode(buf), head = t.slice(0, 3000), end = /<(gpx|TrainingCenterDatabase|kml)\b/i.exec(head)?.[1]; if (end && !new RegExp(`</${end}\\s*>`, 'i').test(t)) throw new Error('This file is damaged. Export the run once more.');      // it breaks off in the middle, so the end of the run is missing
    if (/<gpx/i.test(head)) run = parseGpx(t);
    else if (/<TrainingCenterDatabase/i.test(head)) run = parseTcx(t);
    else if (/<kml/i.test(head)) run = parseKml(t);
    else if (/^\s*[{[]/.test(head)) run = parseGeoJson(t);
    else throw new Error('This file type is not supported. Use the GPX, FIT, TCX or KML file from your watch or app.');
  }
  run.lines = cleanLines(run.lines);
  if (!run.lines.length) throw new Error('There is no GPS track in this file. Indoor runs have no map to print.');
  if (!run.name) run.name = '';
  return run;
}

/** Drops broken points and splits the track where the watch jumped (paused, then moved by car or train). */
export function cleanLines(lines) {
  const out = [];
  for (const l of lines) {
    let cur = [];
    for (const p of l) {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.abs(p[1]) > 85 || (p[0] === 0 && p[1] === 0)) continue;
      if (cur.length) {
        const d = distM(cur.at(-1), p), dt = p[3] && cur.at(-1)[3] ? (p[3] - cur.at(-1)[3]) / 1000 : null;
        if (d < 0.5) continue;
        if (d > 1500 && dt !== null && (dt > 120 || d / Math.max(dt, 1) > 40)) { if (cur.length > 1) out.push(cur); cur = []; }
      }
      cur.push(p);
    }
    if (cur.length > 1) out.push(cur);
  }
  return out;
}

export const lineLength = l => { let d = 0; for (let i = 1; i < l.length; i++) d += distM(l[i - 1], l[i]); return d; };

/** Elevations at n even steps along the lines, or null when the file has none. */
export function profile(lines, n = 160) {
  const all = lines.flat(); if (all.filter(p => p[2] != null).length < all.length * 0.5) return null;
  const d = [], e = []; let s = 0, lastE = all.find(p => p[2] != null)[2];
  for (const l of lines) l.forEach((p, i) => { if (i) s += distM(l[i - 1], p); d.push(s); lastE = p[2] ?? lastE; e.push(lastE); });
  const out = []; let j = 0;
  for (let i = 0; i < n; i++) {
    const t = s * i / (n - 1); while (j < d.length - 2 && d[j + 1] < t) j++;
    const w = d[j + 1] > d[j] ? (t - d[j]) / (d[j + 1] - d[j]) : 0;
    out.push(Math.round(e[j] + (e[j + 1] - e[j]) * Math.max(0, Math.min(1, w))));
  }
  return out;
}

/** Metres climbed; small ups and downs under 4 m are GPS noise and don't count. */
export function climbOf(eles) {
  let up = 0, ref = eles[0], hi = eles[0];
  for (const e of eles) {
    if (e > hi) hi = e;
    if (hi - e > 4 || e < ref) { if (hi - ref > 4) up += hi - ref; ref = e; hi = e; }
  }
  if (hi - ref > 4) up += hi - ref;
  return Math.round(up);
}

/** The time between two parts of one file in which nothing was recorded for hours, such as the nights of a hike. */
const nights = lines => { const l = lines.map(q => q.map(p => p[3]).filter(Boolean)).filter(q => q.length); return l.slice(1).reduce((s, q, i) => { const gap = q[0] - l[i].at(-1); return s + (gap > 4 * 36e5 ? gap : 0); }, 0); };
/**
 * The day on which a recording ended, if it took several of them: longer than 24 hours, or with a night's rest on the way. A race over midnight keeps one date, and so does
 * an evening run whose watch went on for a few steps the next morning. p: all points that know their time.
 */
function lastDay(p) {
  let end = p.length - 1, slept = false, way = 0; for (let i = end; i > 0 && !slept; i--) { if (p[i][3] - p[i - 1][3] < 4 * 36e5) way += distM(p[i - 1], p[i]); else if (way < 500) { end = i - 1; way = 0; } else slept = true; }
  return slept || p[end][3] - p[0][3] > 864e5 ? dayAt(p[end]) : '';
}
const dayAt = p => clockAt(p[3], p[0]).slice(0, 10);
/** The first and the last day of a run as a design keeps them: `until` is only there when it is later than `date`. */
export const dates = (date, until) => ({ date: date || null, ...date && until > date && { until } });
export function statsOf(lines) {
  const dist = lines.reduce((s, l) => s + lineLength(l), 0), all = lines.flat();
  const el = [];
  for (const l of lines) { const w = 7; for (let i = 0; i < l.length; i++) { let s = 0, n = 0; for (let k = Math.max(0, i - w >> 0); k <= Math.min(l.length - 1, i + w); k++) if (l[k][2] != null) { s += l[k][2]; n++; } if (n) el.push(s / n); } }
  const on = all.filter(p => p[3]), t = on.map(p => p[3]);
  return { km: Math.round(dist / 10) / 100, climb: el.length > all.length / 2 ? climbOf(el) : null,
    seconds: t.length > 1 ? Math.max(0, Math.round((t.at(-1) - t[0] - nights(lines)) / 1000)) : null, ...t.length ? dates(dayAt(on[0]), lastDay(on)) : dates() };
}
/**
 * What a clock at the place showed, like 2026-07-04T19:30. Run files only know world time, so it is the time of this computer, except for a run on another side
 * of the world: there it is the time that belongs to the longitude, which may be an hour off.
 */
export function clockAt(ms, lon) { const own = -new Date(ms).getTimezoneOffset() / 60, sun = Math.round(lon / 15), off = Math.abs(((own - sun) % 24 + 36) % 24 - 12); return new Date(ms + (off > 3.5 ? sun : own) * 36e5).toISOString().slice(0, 16); }

/** What somebody wrote as a time, in seconds: 4:05:30, 4h 05, 25:30. Two numbers are minutes and seconds, unless nobody could be that fast: 4:05 for 42 km is four hours and five minutes. null: nothing was written; undefined: this is no time. */
export const parseTime = (s, km = 0) => { const t = String(s).trim().toLowerCase(); if (!t) return null; let m = /^(\d+)\s*h\s*(\d{1,2})?\s*(?:m|min)?\s*(?:(\d{1,2})\s*s?)?$/.exec(t); if (m) return +m[1] * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); m = /^(?:(\d+)[:.])?(\d{1,2})[:.](\d{2})$/.exec(t); if (!m) return undefined; const v = +m[2] * 60 + +m[3]; return m[1] ? +m[1] * 3600 + v : v < km * 40 ? v * 60 : v; };
export const fmtTime = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; const p = v => String(v).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(r)}` : `${m}:${p(r)}`; };
export const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
/**
 * 5 APR 2026, or with `comma` the way most of Europe writes it: 5. 4. 2026. until: the last day of what took several, then nothing is said twice:
 * 3–8 AUG 2026, 28 JUL – 3 AUG 2026, 28 DEC 2026 – 3 JAN 2027, or 3. – 8. 8. 2026, 28. 7. – 3. 8. 2026, 28. 12. 2026 – 3. 1. 2027
 */
export const fmtDate = (iso, comma = false, until = '') => {
  const [a, b] = [iso, until > iso ? until : ''].map(s => /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '')); if (!a) return ''; const say = (m, n) => (comma ? [`${+m[3]}.`, `${+m[2]}.`, m[1]] : [+m[3], MONTHS[m[2] - 1], m[1]]).slice(0, n).join(' ');
  if (!b) return say(a, 3); const n = a[1] !== b[1] ? 3 : a[2] !== b[2] ? 2 : 1; return say(a, n) + (comma || n > 1 ? ' \u2013 ' : '\u2013') + say(b, 3);
};
/** The day n days later, and how many days a run took, the first and the last one counted. */
export const dayAfter = (iso, n = 1) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10), daysOf = ({ date, until }) => date && until ? Math.round((Date.parse(until) - Date.parse(date)) / 864e5) + 1 : date ? 1 : 0;
/**
 * Both days of a run once somebody has written the first or the last of them anew: {date, until}. v: what was written, '' = nothing. It stays as it is; the other day only gives way when it has to. Then the run
 * keeps its length, or, when there was just one day so far, the two change places. was: both days before the field was touched, because a date that is being typed runs through other ones.
 */
export function moveDay(was, last, v) {
  const { date, until } = was, other = last ? date : until, set = o => last ? { date: o, until: v } : { date: v, until: o }; if (!v || !other) return set(other);
  return (last ? v >= other : v <= other) ? set(other) : date && until ? set(dayAfter(v, (daysOf(was) - 1) * (last ? -1 : 1))) : { date: last ? v : other, until: last ? other : v };
}

/** The compact route kept in a design: a few hundred to a few thousand points, small enough for a link. */
export function packRoute(lines, extra = {}) {
  const all = lines.flat(); if (!all.length) return null;
  const lat = all.reduce((s, p) => s + p[1], 0) / all.length, m = metresPerWorld(lat);
  const flat = onward(lines).map(l => l.map(p => [lonToX(p[0]) * m, latToY(p[1]) * m, p]));
  const xs = flat.flat(), span = Math.max(range(xs, 0), range(xs, 1), 200);
  let tol = span / 6000, out;
  for (let i = 0; i < 12; i++, tol *= 1.35) { out = flat.map(l => simplify(l, tol).map(q => q[2])); if (out.reduce((s, l) => s + l.length, 0) <= 1800) break; }
  return { lines: out.map(encodeLine), ...extra };
}
const range = (a, k) => { let lo = Infinity, hi = -Infinity; for (const p of a) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } return hi - lo; };
/** The lines as lists of [lon, lat], see onward(). */
export const unpackRoute = r => onward((r?.lines || []).map(s => decodeLine(s)).filter(l => l.length > 1));

/**
 * Leaves out everything within m metres of the first start and of the last finish, however often the run comes past there, so a shared map does not show a front door.
 * The hidden circles lie a little beside the doors: else every end of the line would be exactly m metres away from one, and three of them tell where it is.
 */
export function trimEnds(lines, m) {
  if (!m || !lines.length) return lines;
  const first = lines[0][0], turn = ((Math.round(first[0] * 1e5) * 73856093 ^ Math.round(first[1] * 1e5) * 19349663) >>> 0) / 2 ** 32 * 2 * Math.PI, r2 = (m * 1.26) ** 2, cx = m / 4 * Math.cos(turn), cy = m / 4 * Math.sin(turn);
  const hide = (lines, door) => {
    const ky = 111195, kx = ky * Math.cos(door[1] * Math.PI / 180), out = [];
    for (const l of lines) {
      let piece = [], a = null, u = 0, v = 0; const end = () => { if (piece.length > 1) out.push(piece); piece = []; };
      for (const p of l) {
        const x = (p[0] - door[0]) * kx - cx, y = (p[1] - door[1]) * ky - cy, dx = x - u, dy = y - v, A = dx * dx + dy * dy, B = u * dx + v * dy, D = B * B - A * (u * u + v * v - r2);
        if (a && A > 0 && D > 0) { const s = Math.sqrt(D), into = (-B - s) / A, from = (-B + s) / A, on = t => [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t]; if (into > 0 && into < 1) { piece.push(on(into)); end(); } if (from > 0 && from < 1) { end(); piece = [on(from)]; } }
        if (x * x + y * y > r2) piece.push(p); else end(); a = p; u = x; v = y;
      }
      end();
    }
    return out;
  };
  return hide(hide(lines, first), lines.at(-1).at(-1));
}

const point = (t, comma) => comma ? t.replace('.', ',') : t;
const nice = (v, d = 0, comma = false) => point(v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }).replace(/,/g, ' '), comma);
/** A distance for the frame has one decimal, but what was typed more exactly stays as it is, such as the 42.195 of a marathon. */
export const kmText = (km, comma = false) => /\.\d{3,4}$/.test(String(km)) ? point(String(km), comma) : nice(km, km < 100 ? 1 : 0, comma);
/** The numbers of a run as they are written on the frame. */
export function factText(design) {
  const r = design.route || {}, { comma } = design, mi = design.units === 'mi', out = {}, dist = r.km == null ? null : mi ? r.km / 1.609344 : r.km;
  if (dist != null) out.km = mi ? `${nice(dist, dist < 100 ? 1 : 0, comma)} MI` : `${kmText(r.km, comma)} KM`;
  if (r.climb != null) out.climb = `↑ ${nice(mi ? r.climb * 3.28084 : r.climb)} ${mi ? 'FT' : 'M'}`;
  if (r.seconds) out.time = fmtTime(r.seconds);
  if (r.seconds && dist) out.pace = `${fmtTime(Math.round(r.seconds / dist))} /${mi ? 'MI' : 'KM'}`;
  if (r.date) out.date = fmtDate(r.date, comma, r.until);
  if (!design.route && design.area) { const [lon, lat] = design.area.center, deg = (v, s) => `${point(Math.abs(v).toFixed(4), comma)}\u00b0 ${s}`; out.coords = `${deg(lat, lat < 0 ? 'S' : 'N')}   ${deg(lon, lon < 0 ? 'W' : 'E')}`; }      // a map without a run has no other numbers
  return out;
}
