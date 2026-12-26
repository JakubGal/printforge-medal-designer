// What somebody can choose for one building, as changes of the design. Nothing here needs a page, so test/picks.mjs can try it.
import { distM } from '../core/geo.js';
import { LEAST_WIDTH, MOST_WIDTH } from '../core/design.js';

/** How many marks a design keeps (clean() in design.js), and how well known a landmark has to be for the tourist map (choose() in stand.js). */
export const MOST = 40, KNOWN = 0.12;
const PLAIN = { label: false, color: false, roof: false, big: 1, model: '', hide: false }, KEYS = Object.keys(PLAIN), same = (a, b) => KEYS.every(k => (a[k] ?? PLAIN[k]) === (b[k] ?? PLAIN[k]));

// p is always a place of the engine: {id, at, name, kind, fame, on: '' | 'mark' | 'tour'}
/** The entry of a building in the design, also when the building has another number by now. */
export const markOf = (d, p) => d.marks.find(m => m.id === p.id) || d.marks.find(m => distM(m.at, p.at) < 1.5) || null;
/** Whether the tourist map raises landmarks like this one by itself. */
const landmark = (d, p) => d.tour.on && p.fame > KNOWN && p.kind !== 'bridge';
/** How a building stands on this map when nobody marks it. */
const usual = (d, p) => landmark(d, p) && !d.tour.off.includes(p.id) && p.on ? { ...PLAIN, label: d.tour.names && !!p.name, color: d.tour.color, big: d.tour.big } : PLAIN;
/** How a building looks on this map: {label, color, big, model, hide, name, on: 'mark' | 'tour' | ''}. An entry with tour: true says nothing about colour and name, so on the tourist map a landmark gets them like the others there. */
export function looks(d, p) {
  const m = markOf(d, p), u = usual(d, p), t = m?.tour && landmark(d, p) && !d.tour.off.includes(p.id) && { label: d.tour.names && !!(m.name || p.name), color: d.tour.color, big: m.big > 1 ? m.big : d.tour.big };
  return { ...PLAIN, ...m || u, ...t, name: m?.name || p.name || '', on: m ? 'mark' : u === PLAIN ? '' : 'tour' };
}

const put = (d, was, m) => { if (!was && d.marks.length >= MOST) return false; d.marks = was ? d.marks.map(q => q === was ? m : q) : [...d.marks, m]; return true; };
/**
 * Changes something about one building. An entry that says nothing special any more goes away, and a landmark that is made
 * ordinary by hand stays ordinary on the tourist map too. False when the design is full.
 */
export function setMark(d, p, what) {
  const was = markOf(d, p), { on, ...old } = looks(d, p), now = { ...old, name: was ? was.name : old.name, ...what }, base = usual(d, p), own = now.name && now.name !== (p.name || ''); if (!now.color) now.roof = false; if (now.big > 1) now.big = Math.round(now.big * 100) / 100;
  if (same(now, PLAIN) || same(now, base) && !own) { d.marks = d.marks.filter(m => m !== was); if (base !== PLAIN && !same(now, base)) d.tour.off = [...d.tour.off, p.id].slice(-60); hush(d, p); return true; }
  const quiet = (!was || was.tour) && !['label', 'color', 'roof', 'name'].some(k => k in what) && !(d.tour.on && what.big <= 1);      // only its size or its model was chosen
  return put(d, was, { id: p.id, at: p.at, name: now.name, ...Object.fromEntries(KEYS.map(k => [k, now[k]])), ...quiet && { label: false, color: false, roof: false, big: 'big' in what ? now.big : was?.big || 1, tour: true } });
}
/** The big button: marks a building in colour and writes its name beside it, or takes both back. roof: its roof alone is enough. */
export function mark(d, p, on = !looks(d, p).color, roof = false) { const l = looks(d, p), u = usual(d, p); return setMark(d, p, on ? { color: true, roof, label: l.label || !!l.name, hide: false } : u.color ? { color: false } : { color: false, label: u.label }); }
/** The tick in the list: does this building stand out? On a tourist map a new one looks like the others there. */
export function tick(d, p, on, roof = false) {
  if (!on) return setMark(d, p, { ...PLAIN }); if (d.tour.on && d.tour.off.includes(p.id)) { d.tour.off = d.tour.off.filter(i => i !== p.id); return true; }
  const m = markOf(d, p); if (m) return setMark(d, p, { hide: false, ...same({ ...m, hide: false }, PLAIN) && { color: true, roof, label: !!(m.name || p.name) } });
  return d.tour.on ? put(d, null, { ...PLAIN, id: p.id, at: p.at, name: p.name || '', label: d.tour.names && !!p.name, color: d.tour.color, big: d.tour.big }) : mark(d, p, true, roof);
}

/** A name that is the title of the piece as well stands on the frame, so the map leaves it out, unless somebody wants it there too. */
const twice = (d, p) => { const n = looks(d, p).name.trim().toLowerCase(); return !!n && n === d.title.trim().toLowerCase(); }, key = p => 'mark:' + p.id;
const hush = (d, p) => { delete d.names.on[key(p)]; delete d.names.move[key(p)]; };
/** Whether the name of a building stands on the map, and the switch for it. */
export const named = (d, p) => { const l = looks(d, p); return l.label && !l.hide && d.names.on[key(p)] !== false && (!twice(d, p) || !!d.names.on[key(p)]); };
export function showName(d, p, on) { hush(d, p); const ok = setMark(d, p, { label: on }); if (ok && on && twice(d, p)) d.names.on[key(p)] = true; return ok; }

/** The list of the panel: what somebody marked, then what the tourist map raises, then the other landmarks, each group with the best known first. */
export function rows(d, list) {
  const seen = new Set(), out = [], add = p => { const l = looks(d, p); out.push({ p, ...l, up: !l.hide && l.on !== '' }); };
  for (const p of list) { const m = markOf(d, p); if (m) seen.add(m); if (m || p.name || p.on) add(p); }      // nobody can tell houses without a name apart in a list; they are picked in the 3D view
  for (const m of d.marks) if (!seen.has(m)) add({ id: m.id, at: m.at, name: m.name, kind: '', on: 'mark', big: 1, fame: 0 });      // just marked, the engine has not answered yet
  const rank = r => r.on === 'mark' ? 0 : r.up ? 1 : 2; return out.map((r, i) => [r, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(r => r[0]);
}

/** Whether the middle of a building lies beside the map, where the engine leaves its mark alone (choose() in stand.js). at: the middle in mm, box: of the map. */
export const beside = ([x, y], box) => x < box[0] || x > box[2] || y < box[1] || y > box[3];

// ------------------------------------------------------------------ how much land
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Widths in steps that people would choose: 12 m, 85 m, 340 m, 1.2 km, 34 km, 1150 km. */
export const step = m => { const s = m < 100 ? 1 : m < 200 ? 5 : m < 1000 ? 10 : m < 10000 ? 100 : m < 2e5 ? 1000 : m < 1e6 ? 5000 : 10000; return Math.max(LEAST_WIDTH, Math.round(m / s) * s); };
/** The next of these widths for the arrow keys, wider (way 1) or closer (way -1). A slider alone would stay where it is, because its own steps are smaller than one metre there. */
export const next = (width, way) => { let w = width; for (let k = width; w === width && k > LEAST_WIDTH / 2 && k < MOST_WIDTH; k *= 1 + way * 0.01) w = step(k); return Math.min(w, MOST_WIDTH); };
/** What the quick choices show around a building, in metres. size: how long it is, h: how high; a tower needs more room than its foot. */
export const around = ({ size, h = 0 }) => { const s = Math.max(size, h * 0.9); return { only: step(clamp(s * 1.7, 30, 1200)), street: step(clamp(s * 4, 240, 2000)), quarter: step(clamp(s * 10, 1000, 4000)) }; };


