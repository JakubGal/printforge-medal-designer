// What is worth a name on the map: peaks, places, water, sights, squares and the names somebody added, the best first. Where they stand is worked out in signs.js.
import { within } from './scene.js';
import { collect } from './features.js';
import { nameOf, plain } from './find.js';
import { hull, ringArea } from './geo.js';
import { inRings, ringsOn } from './border.js';
export { placeNames, dig, outlines, rim, suggested } from './signs.js';

/** A thing with a name in many languages is one that people travel to: 0 = known around the corner, 1 = in the whole world. Some sights carry the same word in forty languages, which says little. */
const fame = (p, sight = false) => { let n = 0; const all = new Set(); for (const k in p) if (k.startsWith('name:') && k !== 'name:latin' && k !== 'name:nonlatin') { n++; all.add(p[k]); } return Math.min(1, (sight ? Math.min(n, all.size * 4) : n) / 34); };
const SQUARE = /(^|\s)(n[aá]mest[ií]e|n[aá]m[ěe]st[ií]|square|piazza|plaza|praça|plein|trg|t[eé]r|torg|torget|rynek|largo|piața|piata|пл\.|площадь|площа|майдан|пляц)(\s|$)|^(plac|place|markt|am markt)(\s|$)|(platz|plein|torget|torvet|markt)$/iu, PARK = /park|sad[uy]?(\s|$)|z[aá]hrad|gard|gart|jardin|giardin|wiese|l[uú]k|louk|green|common|h[aá]j|les(\s|$)|ostrov|insel/i, HALLS = /posledních dn|latter.day|jehov|svedk|kingdom hall|sál kráľovstva/i, TOWNHALL = /radnic|rathaus|town hall|city hall|guildhall|h[oô]tel de ville|ratusz|városháza|vijećnica/i;
const PLACE = { city: 3, town: 2.4, village: 1.6, hamlet: 0.5, isolated_dwelling: 0.1, suburb: 0.9, quarter: 0.5, neighbourhood: 0.3, island: 1.2 }, DISTRICT = { suburb: 0.35, quarter: 0.3, neighbourhood: 0.05, island: 0.5, city: 0.5, town: 0.45, village: 0.5 };
const SIGHT = { castle: 0.75, stadium: 0.35, attraction: 0.55, museum: 0.3, place_of_worship: 0.45, town_hall: 0.3, theatre: 0.3, station: 0.35, monument: 0.4, zoo: 0.7, viewpoint: 0.3, theme_park: 0.4 };
const sightOf = p => p.subclass in SIGHT ? p.subclass : p.class in SIGHT && !(p.class === 'attraction' && p.subclass !== 'attraction') && !(p.class === 'town_hall' && p.subclass !== 'townhall') && !(p.class === 'castle' && p.subclass !== 'castle') ? p.class : '';

/** Everything on the map that could carry a name, best first. tags: the names of buildings that stand out, see labels() in stand.js. */
export function candidates(design, lay, area, gr, tags = []) {
  const city = design.style === 'city', { lang, maker, own, text } = design.names, S = lay.innerW, pad = S * 0.01, town = city && lay.width < 4500;      // town: so close that single buildings count
  const F = collect(area.tiles, lay.placement, lay.box, {
    mountain_peak: p => p.name && ['peak', 'volcano', 'saddle'].includes(p.class), place: p => p.name && p.class in PLACE,
    water_name: p => p.name && p.class !== 'ocean' && p.class !== 'sea' && !(city && p.class !== 'lake'), poi: p => p.name && p.name.length < 48 && (p.subclass === 'alpine_hut' || (p.class === 'park' && p.subclass === 'park') || sightOf(p)), waterway: p => p.name && p.class === 'river',
    water: () => true, landcover: p => p.class === 'grass' || p.class === 'wood', park: () => false, transportation_name: p => city && !!p.name && SQUARE.test(p.name), building: () => town,
  }, 0.2, { water: 0.3, landcover: 0.4, building: 0.1 });
  const route = lay.route.flat(), near = p => { let d = 1e9; for (const q of route) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (e < d) d = e; } return Math.sqrt(d); }, mid = lay.mid || [0, 0], like = new Set((design.names.like || []).map(plain));   // like: the places somebody made the route of
  const close = Math.min(S * 0.022, Math.max(0.8, 250 * S / lay.width));                              // this close to the line (mm) the route touches a thing: 250 m in real life
  const home = design.border && !city ? ringsOn(design.border, lay.placement) : null, abroad = p => !!home && !inRings(home, p[0], p[1]);      // the map of a country names its own places
  const wide = city ? 0 : Math.max(0, Math.min(1, (lay.width / 1000 - 25) / 30));                       // across a whole region towns say more than small tops beside the trail
  // the park or lake a label belongs to: its half width, half height and area in mm
  const shapes = { water: [], landcover: [], building: [] }; for (const f of F.areas) if (f.layer in shapes) for (const r of f.rings) if (r.outer) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of r) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } shapes[f.layer].push({ r, x0, y0, x1, y1 }); }
  const under = (layer, [x, y]) => { let best = null; for (const s of shapes[layer]) { if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue; let ins = false; for (let i = 0, j = s.r.length - 1; i < s.r.length; j = i++) { const p = s.r[i], q = s.r[j]; if (p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) ins = !ins; } if (ins) { const a = Math.abs(ringArea(s.r)); if (!best || a > best.area) best = { area: a, rx: Math.max(x - s.x0, s.x1 - x), ry: Math.max(y - s.y0, s.y1 - y), ring: s.r }; } } return best; };
  const chief = home ? Math.min(...F.points.filter(f => f.layer === 'place' && f.p.capital === 2 && !abroad(f.at)).map(f => f.p.rank)) : 0;      // San Marino is a capital, too
  const peaks = F.points.filter(f => f.layer === 'mountain_peak' && f.p.ele && !abroad(f.at)), top = Math.max(1, ...peaks.map(f => +f.p.ele)), low = Math.min(top - 1, ...peaks.map(f => +f.p.ele)), out = [], seen = new Map();
  const add = (kind, p, at, score, extra = {}) => {
    const name = nameOf(p, lang, maker); if (!name || !within(lay.inner, at[0], at[1], pad)) return;
    const ll = lay.placement.toLonLat(...at), id = `${kind}:${(p.name || name).slice(0, 48)}`, d = Math.max(0, near(at) - (extra.r ? Math.min(extra.r.rx, extra.r.ry) * 0.8 : 0)), on = d < (kind === 'place' ? Math.min(S * 0.022, close * 3.2) : close), s = score + (on ? (city ? 0.7 : kind === 'place' ? 1.2 + 0.5 * wide : kind === 'peak' ? (1.2 + 1.4 * Math.max(0, 1 - (p.rank || 20) / 24)) * (1 - 0.5 * wide) : 1.2) : Math.max(0, 0.6 - d / S * 3)) + (like.has(plain(name)) || like.has(plain(p.name)) ? 0.8 : 0);
    const e = { id, kind, name, at, ring: extra.r?.ring, lon: ll[0], lat: ll[1], score: s, fame: fame(p, kind === 'sight' || kind === 'park'), onRoute: on, ...extra }, k = name.toLowerCase(), old = seen.get(k); if (old) { if (old.score >= s) return; out.splice(out.indexOf(old), 1); }
    seen.set(k, e); out.push(e);
  };
  for (const f of F.points) {
    const p = f.p, k = fame(p, f.layer === 'poi'), c = p.class;
    if (f.layer === 'mountain_peak') { const ele = +p.ele || null, r = ele ? (ele - low) / (top - low) : 0; add(c === 'saddle' ? 'saddle' : 'peak', p, f.at, city ? 0.45 + k : (c === 'saddle' ? 0.3 : 0.5) + (c === 'saddle' ? 0 : r * r * 2 + (p.rank === 1 ? 0.3 : 0)) + k * 1.5, { ele, best: !!home && ele === top }); }
    else if (f.layer === 'place') add('place', p, f.at, city ? (DISTRICT[c] || 0.05) + k * (c === 'city' || c === 'town' ? 0.4 : 0.9) : (PLACE[c] || 0.1) - (p.rank || 8) * 0.06 + k * 0.5 + (PLACE[c] > 1.5 ? wide * (0.3 + k * 1.3) : 0) + (!home ? 0 : p.capital === 2 && p.rank === chief ? 1.5 : (4 - Math.min(12, p.rank || 12)) * 0.12), { sub: c });
    else if (f.layer === 'water_name') { const s = under('water', f.at); add('lake', p, f.at, (city ? 0.15 : 0.6) + k * 1.4 + Math.min(1, Math.sqrt(s?.area || 0) / (S * 0.12)) * 0.6, { sub: 'lake', r: s }); }
    else if (c === 'park') { const s = under('landcover', f.at); if (city) add('park', p, f.at, (PARK.test(p.name) ? 0.2 : -0.4) + k * 0.9 + Math.min(1, Math.sqrt(s?.area || 0) / (S * 0.12)) * 1.1, { sub: 'park', r: s }); }
    else if (p.subclass === 'alpine_hut') add('sight', p, f.at, 0.8 + k * 0.8, { sub: 'hut' });
    else { if (HALLS.test(p.name)) continue; const c2 = sightOf(p), old = city && TOWNHALL.test(p.name) && c2 !== 'attraction', big = town ? Math.min(1, (under('building', f.at)?.area || 0) / lay.scale ** 2 / 1800) : 0, s = (old ? 0.75 : c2 === 'town_hall' ? 0 : SIGHT[c2]) + k * (['theatre', 'museum', 'station', 'stadium'].includes(c2) && !old ? 1.1 : 1.8) + (['place_of_worship', 'castle'].includes(c2) || old ? big * 0.6 : 0) - Math.max(0, nameOf(p, lang, maker).length - 18) * 0.02 - Math.min(20, p.rank || 20) * 0.01; if (city || (['viewpoint', 'castle', 'attraction', 'monument'].includes(c2) && (k > 0.2 || near(f.at) < close))) add('sight', p, f.at, s, { sub: c2 }); }
  }
  // rivers: one name for all pieces, with several places along the water to choose from
  const rivers = new Map(); for (const f of F.lines) if (f.layer === 'waterway' || f.layer === 'water_name') { const k = nameOf(f.p, lang, maker); (rivers.get(k) || rivers.set(k, { p: f.p, lines: [], river: f.layer === 'waterway' }).get(k)).lines.push(f.line); }
  for (const { p, lines, river } of rivers.values()) {
    let length = 0, next = 0; const spots = [], every = S / 14; for (const l of lines) for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], [bx, by] = l[i], d = Math.hypot(bx - ax, by - ay); if (!within(lay.inner, (ax + bx) / 2, (ay + by) / 2)) continue; length += d; while (next <= length) { const f = d ? 1 - (length - next) / d : 0, q = [ax + (bx - ax) * f, ay + (by - ay) * f]; if (within(lay.inner, q[0], q[1], S * 0.05)) spots.push(q); next += every; } }
    if (home && spots.some(q => !abroad(q))) spots.splice(0, spots.length, ...spots.filter(q => !abroad(q))); if (!spots.length) continue; spots.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1])); const wide = under('water', spots[0]);
    add('lake', p, spots[0], river ? (city ? 0.9 : 0.2) + 1.6 * Math.min(1, length / S) + fame(p) * 0.6 : 0.8 + fame(p), { sub: river ? 'river' : 'lake', lines, spots: spots.slice(0, 18), r: river ? wide && { ...wide, ring: undefined } : wide });
  }
  // squares: the streets of the same name around one place
  const squares = new Map(); for (const f of F.lines) if (f.layer === 'transportation_name') { const k = nameOf(f.p, lang, maker); (squares.get(k) || squares.set(k, { p: f.p, pts: [], long: 0 }).get(k)).pts.push(...f.line); squares.get(k).long += f.line.reduce((s, q, i) => i ? s + Math.hypot(q[0] - f.line[i - 1][0], q[1] - f.line[i - 1][1]) : 0, 0); }
  const heart = F.points.find(f => f.layer === 'place' && ['city', 'town', 'village'].includes(f.p.class))?.at; for (const { p, pts, long } of squares.values()) { const ring = hull(pts); if (ring.length < 3) continue; const xs = ring.map(q => q[0]), ys = ring.map(q => q[1]), at = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], rx = Math.max(...xs) - at[0], ry = Math.max(...ys) - at[1]; add('sight', p, at, 0.35 + 1.3 * Math.min(1, long / S / 0.9) + (heart ? 0.45 * Math.max(0, 1 - Math.hypot(heart[0] - at[0], heart[1] - at[1]) / (400 * lay.scale)) : 0), { sub: 'square', r: { rx, ry, area: rx * ry * 4, ring } }); }
  for (const o of own) out.push({ id: 'own:' + o.id, kind: o.kind === 'peak' ? 'peak' : 'own', dot: o.kind !== 'none', name: o.text, at: lay.placement.toMm(o.lon, o.lat), lon: o.lon, lat: o.lat, score: 99, own: true });
  // a building that stands out says its name once
  const said = new Set(tags.map(t => plain(t.name))), on = p => tags.some(t => Math.abs(p[0] - t.at[0]) < t.r.rx && Math.abs(p[1] - t.at[1]) < t.r.ry), rest = tags.length ? out.filter(e => e.own || !said.has(plain(e.name)) && !(e.kind === 'sight' && on(e.at))) : out; rest.push(...tags.map(t => ({ ...t })));
  for (const e of rest) if (text[e.id]) e.name = text[e.id];
  rest.sort((a, b) => b.score - a.score); if (!home) return rest.slice(0, 80);
  // the neighbours stand at the end of the list, and get a name only when somebody ticks them
  for (const e of rest) e.out = !e.own && !e.stand && abroad(e.at); return [...rest.filter(e => !e.out).slice(0, 66), ...rest.filter(e => e.out).slice(0, 14)];
}
