// How one design becomes another: what somebody would change, in the order they would do it. The walks "How it was made" are put together from this.
// Nothing here needs a page, so test/tour.mjs can try it with every example.
import { clean, blank } from '../core/design.js';
import { unpackRoute } from '../core/route.js';
import { distM } from '../core/geo.js';
import { layout } from '../core/layout.js';
import { timesWider } from '../core/tiles.js';
import { onOne } from '../core/handmade.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** One value of a design: 'title', 'frame.font'. */
export const read = (d, path) => path.split('.').reduce((o, k) => o?.[k], d);
const write = (d, path, v) => { const ks = path.split('.'), k = ks.pop(); ks.reduce((o, q) => o[q], d)[k] = structuredClone(v); };

/**
 * Everything that makes a design, sorted into steps: id, which is also its part of the settings, lead: what a step is about, the most important first, and
 * with: what only comes along with it. weight: which steps are joined to the one before when there are too many, the lightest first.
 */
export const GROUPS = [
  { id: 'area', lead: ['area', 'zoom', 'turn'], with: ['border'], weight: 5 },
  { id: 'style', lead: ['style', 'height'], with: ['show', 'routeWidth'], weight: 8 },
  { id: 'colours', lead: ['palette', 'colors'], with: ['maxColors', 'only'], weight: 9 },
  { id: 'shape', lead: ['shape', 'size', 'frame.style'], with: ['frame.line', 'frame.scale', 'frame.profile'], weight: 7 },
  { id: 'tiles', lead: ['tiles'], with: ['join', 'keys'], weight: 7 },
  { id: 'text', lead: ['title', 'subtitle', 'frame.flag', 'frame.font', 'frame.runs', 'frame.text', 'frame.facts'], with: ['frame.caps', 'frame.size', 'units', 'comma'], weight: 10 },
  { id: 'names', lead: ['names.own', 'names.hide', 'names.count', 'names.size'], with: ['names.on', 'names.move', 'names.text', 'names.heights', 'names.plates', 'names.sign', 'names.caps', 'names.like', 'names.lang', 'names.maker'], weight: 6 },
  { id: 'places', lead: ['tour', 'marks'], with: [], weight: 6 },
  { id: 'route', lead: ['trim'], with: ['route'], weight: 3 },
  { id: 'detail', lead: ['detail'], with: ['resin'], weight: 4 },
  { id: 'paint', lead: ['paint.kind', 'paint.own'], with: ['paint.level', 'paint.base', 'paint.print', 'paint.swap', 'paint.from'], weight: 9 },
  { id: 'back', lead: ['message', 'back'], with: [], weight: 2 },
];
const PATHS = GROUPS.flatMap(g => [...g.lead, ...g.with]), written = d => !['none', 'slim'].includes(d.frame.style), facts = d => d.frame.facts.filter(k => (k === 'coords') === !d.route), many = (a, b) => Math.abs(Math.log2(a / b)), land = d => d.area || d.route && layout(d);
/** What needs no hand, although it is different: what nobody can see on this map, such as words that the frame has no room for or a palette below paint that covers everything, and an empty name, because the page finds one by itself. */
const MUTE = {
  'names.maker': () => true, 'names.like': () => true, route: () => true, comma: () => true, zoom: (a, b) => !!b.area, 'frame.facts': (a, b) => !written(b) || same(facts(a), facts(b)), resin: (a, b) => b.detail !== 'resin', 'frame.scale': (a, b) => b.shape !== 'hexagon' || !written(b), 'frame.profile': (a, b) => b.shape !== 'poster' || !b.route || !written(b),
  palette: (a, b) => onOne(b), colors: (a, b) => onOne(b), maxColors: (a, b) => onOne(b), only: (a, b) => onOne(b), 'paint.from': () => true, ...Object.fromEntries(['level', 'base', 'print', 'swap'].map(k => ['paint.' + k, (a, b) => !b.paint.kind])),
  routeWidth: (a, b) => !b.route, trim: (a, b) => !b.route, units: (a, b) => !b.route, height: (a, b) => b.style === 'line', tour: (a, b) => !a.tour.on && !b.tour.on, join: (a, b) => b.tiles.length < 2, keys: (a, b) => b.tiles.length < 2, ...Object.fromEntries(['title', 'subtitle', 'frame.flag', 'frame.font', 'frame.caps', 'frame.size', 'frame.runs', 'frame.text'].map(p => [p, (a, b) => !written(b) || p === 'title' && !a.title])),
};
/** What is too little for a step of its own. */
const LITTLE = { area: (a, b) => { const p = land(a), q = land(b); return !!p && !!q && many(p.width, q.width) < 0.2 && distM(p.center, q.center) < q.width * 0.1; }, zoom: (a, b) => many(a.zoom, b.zoom) < 0.2, turn: (a, b) => Math.abs(a.turn - b.turn) < 3, height: (a, b) => Math.abs(a.height - b.height) < 0.12, 'names.count': (a, b) => b.names.count === null, marks: (a, b) => b.tour.on };      // on a tourist map the landmarks stand out already, a mark only makes one of them different

/** The steps that lead from one design to another: [{id, lead: [paths], small: [paths]}], at most `most` of them. */
export function changes(from, end, most = 6) {
  const a = clean(from), b = clean(end), out = [], extra = [];
  for (const g of GROUPS) {
    const other = p => !same(read(a, p), read(b, p)) && !MUTE[p]?.(a, b), lead = g.lead.filter(p => other(p) && !LITTLE[p]?.(a, b)), small = [...g.lead, ...g.with].filter(p => other(p) && !lead.includes(p));
    if (lead.length) out.push({ id: g.id, lead, small, weight: g.weight }); else if (small.length) (out.at(-1)?.small || extra).push(...small);      // little things go along with the step before them, or with the first one
  }
  if (!out.length) return extra.length ? [{ id: GROUPS.find(g => [...g.lead, ...g.with].includes(extra[0])).id, lead: extra.slice(0, 1), small: extra.slice(1) }] : []; out[0].small.push(...extra);
  while (out.length > most) { const i = out.reduce((m, s, i) => s.weight < out[m].weight ? i : m, 0), [s] = out.splice(i, 1), to = out[Math.max(0, i - 1)]; to.small.push(...s.lead, ...s.small); }
  return out.map(({ weight, ...s }) => s);
}
/** Puts the values of these paths into a design. */
export const take = (d, end, paths) => { for (const p of paths) write(d, p, read(end, p)); };
/** All that is different, in any part; quiet: only what needs no hand. */
export const rest = (d, end, quiet = false) => PATHS.filter(p => !same(read(d, p), read(end, p)) && (!quiet || !!MUTE[p]?.(d, end)));
/** The paths of a step that lead to the same thing as the ones that are named: all of its part. */
export const allOf = id => { const g = GROUPS.find(g => g.id === id); return [...g.lead, ...g.with]; };
/** Whether two maps show the same route or, without one, the same place. */
export function sameLand(a, b) {
  if (!a.route !== !b.route) return false; if (a.route) { const p = unpackRoute(a.route), q = unpackRoute(b.route), n = p[0], m = q[0]; return !!n && !!m && Math.abs((a.route.km || 0) - (b.route.km || 0)) < 0.5 + (b.route.km || 0) * 0.05 && distM(n[0], m[0]) < 200 && distM(n.at(-1), m.at(-1)) < 5000; }
  return !!a.area && !!b.area && distM(a.area.center, b.area.center) < b.area.width;
}

/** Whether two routes are the same recording, however exactly each of them is kept: the same day and the same time to the second. */
export const sameRun = (a, b) => a.date === b.date && Math.abs(a.seconds - b.seconds) < 3;

// ------------------------------------------------------------------ where an example began
/** Two real recordings to try the app with; assets/runs/README.md says whose they are. date and seconds: as the app reads them. */
export const RUNS = { town: { file: 'washington-town.gpx', date: '2012-10-24', seconds: 793 }, mountains: { file: 'lysefjord-mountains.gpx', date: '2015-08-29', seconds: 9065 } };
/** What somebody would have looked for to begin this map, as the search finds it: a building with its size, or a place. Null for a map with a route. */
export function placeOf(d) {
  if (d.route || !d.area) return null; const [lon, lat] = d.area.center, wide = d.area.width * timesWider(d), close = d.style === 'city' && wide < 700;
  return { name: d.title, lon, lat, sort: d.style === 'city' ? 'place' : 'natural', kind: d.style === 'city' ? 'town' : 'peak', ...close && { size: Math.round(wide / 1.7) } };
}
/** The map before anybody has chosen anything. The page finds out more by itself, such as whether it is a city. */
export function raw(end) { const p = placeOf(end); return clean({ ...blank(), comma: end.comma, names: { ...blank().names, maker: end.names.maker }, route: end.route, title: p ? p.name : '', area: p ? { center: end.area.center, width: end.area.width } : null, style: p && end.style === 'city' ? 'city' : 'relief' }); }

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** The route of a design as the file that a watch would have written: a point every few steps, because a longer jump would be read as a break, the heights along them, and the time spread evenly. */
export function gpxOf(d, name = 'Morning Run') {
  const r = d.route, close = l => l.flatMap((p, i) => { const q = l[i - 1], n = q ? Math.ceil(distM(q, p) / 60) : 1; return Array.from({ length: n }, (_, k) => q ? [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n] : p); }), lines = unpackRoute(r).map(close), at = []; let all = 0; for (const l of lines) at.push(l.map((p, i) => all += i ? distM(l[i - 1], p) : 0)); const t0 = r.date ? Date.parse(`${r.date}T08:00:00Z`) : 0, n = r.ele?.length || 0;
  const high = s => { const f = all ? s / all * (n - 1) : 0, i = Math.min(n - 2, Math.floor(f)); return (r.ele[i] + (r.ele[i + 1] - r.ele[i]) * (f - i)).toFixed(1); }, point = (p, s) => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${n > 1 ? `<ele>${high(s)}</ele>` : ''}${t0 && r.seconds ? `<time>${new Date(t0 + (all ? s / all : 0) * r.seconds * 1000).toISOString().replace(/\.\d+/, '')}</time>` : ''}</trkpt>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Zdoláno example" xmlns="http://www.topografix.com/GPX/1/1">\n<trk><name>${esc(name)}</name><type>running</type>\n${lines.map((l, i) => `<trkseg>\n${l.map((p, k) => point(p, at[i][k])).join('\n')}\n</trkseg>`).join('\n')}\n</trk>\n</gpx>\n`;
}
