// Names on the map: finds what is worth naming, suggests the best few, and puts each one where it does not cover the route.
import { setLine, stack, minCap, printable, ringsOf } from './text.js';
import { heightAt, plateOf, within } from './scene.js';
import { collect } from './features.js';
import { nameOf, plain } from './find.js';
import { ringArea } from './geo.js';
import { contrast } from './design.js';
import { buildingScale, roofsAround } from './city.js';

/** A thing with a name in many languages is one that people travel to: 0 = known around the corner, 1 = in the whole world. Some sights carry the same word in forty languages, which says little. */
const fame = (p, sight = false) => { let n = 0; const all = new Set(); for (const k in p) if (k.startsWith('name:') && k !== 'name:latin' && k !== 'name:nonlatin') { n++; all.add(p[k]); } return Math.min(1, (sight ? Math.min(n, all.size * 4) : n) / 34); };
const PLACE = { city: 3, town: 2.4, village: 1.6, hamlet: 0.5, isolated_dwelling: 0.1, suburb: 0.9, quarter: 0.5, neighbourhood: 0.3, island: 1.2 }, DISTRICT = { suburb: 0.6, quarter: 0.55, neighbourhood: 0.1, island: 0.5, city: 0.75, town: 0.7, village: 0.6 };
const SIGHT = { castle: 0.75, stadium: 0.35, attraction: 0.55, museum: 0.3, place_of_worship: 0.45, town_hall: 0.3, theatre: 0.3, station: 0.35, monument: 0.4, zoo: 0.7, viewpoint: 0.3, theme_park: 0.4 };
const sightOf = p => p.subclass in SIGHT ? p.subclass : p.class in SIGHT && !(p.class === 'attraction' && p.subclass !== 'attraction') && !(p.class === 'town_hall' && p.subclass !== 'townhall') && !(p.class === 'castle' && p.subclass !== 'castle') ? p.class : '';

/** Everything on the map that could carry a name, best first. */
export function candidates(design, lay, area, gr) {
  const city = design.style === 'city', { lang, maker, own, text } = design.names, S = lay.innerW, pad = S * 0.01;
  const F = collect(area.tiles, lay.placement, lay.box, {
    mountain_peak: p => p.name && ['peak', 'volcano', 'saddle'].includes(p.class), place: p => p.name && p.class in PLACE,
    water_name: p => p.name && p.class !== 'ocean' && p.class !== 'sea' && !(city && p.class !== 'lake'), poi: p => p.name && p.name.length < 48 && (p.subclass === 'alpine_hut' || (p.class === 'park' && p.subclass === 'park') || sightOf(p)), waterway: p => p.name && p.class === 'river',
    water: () => true, landcover: p => p.class === 'grass' || p.class === 'wood', park: () => false,
  }, 0.2, { water: 0.3, landcover: 0.4 });
  const route = lay.route.flat(), near = p => { let d = 1e9; for (const q of route) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; if (e < d) d = e; } return Math.sqrt(d); }, mid = lay.mid || [0, 0], like = new Set((design.names.like || []).map(plain));   // like: the places somebody made the route of
  const close = Math.min(S * 0.022, Math.max(0.8, 250 * S / lay.width));                              // this close to the line (mm) the route touches a thing: 250 m in real life
  const wide = city ? 0 : Math.max(0, Math.min(1, (lay.width / 1000 - 25) / 30));                       // across a whole region towns say more than small tops beside the trail
  // the park or lake a label belongs to: its half width, half height and area in mm
  const shapes = { water: [], landcover: [] }; for (const f of F.areas) if (f.layer in shapes) for (const r of f.rings) if (r.outer) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of r) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } shapes[f.layer].push({ r, x0, y0, x1, y1 }); }
  const under = (layer, [x, y]) => { let best = null; for (const s of shapes[layer]) { if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) continue; let ins = false; for (let i = 0, j = s.r.length - 1; i < s.r.length; j = i++) { const p = s.r[i], q = s.r[j]; if (p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) ins = !ins; } if (ins) { const a = Math.abs(ringArea(s.r)); if (!best || a > best.area) best = { area: a, rx: Math.max(x - s.x0, s.x1 - x), ry: Math.max(y - s.y0, s.y1 - y) }; } } return best; };
  const peaks = F.points.filter(f => f.layer === 'mountain_peak' && f.p.ele), top = Math.max(1, ...peaks.map(f => +f.p.ele)), low = Math.min(top - 1, ...peaks.map(f => +f.p.ele)), out = [], seen = new Map();
  const add = (kind, p, at, score, extra = {}) => {
    const name = nameOf(p, lang, maker); if (!name || !within(lay.inner, at[0], at[1], pad)) return;
    const ll = lay.placement.toLonLat(...at), id = `${kind}:${(p.name || name).slice(0, 48)}`, d = Math.max(0, near(at) - (extra.r ? Math.min(extra.r.rx, extra.r.ry) * 0.8 : 0)), on = d < (kind === 'place' ? Math.min(S * 0.022, close * 3.2) : close), s = score + (on ? (city ? 0.7 : kind === 'place' ? 1.2 + 0.5 * wide : kind === 'peak' ? (1.2 + 1.4 * Math.max(0, 1 - (p.rank || 20) / 24)) * (1 - 0.5 * wide) : 1.2) : Math.max(0, 0.6 - d / S * 3)) + (like.has(plain(name)) || like.has(plain(p.name)) ? 0.8 : 0);
    const e = { id, kind, name, at, lon: ll[0], lat: ll[1], score: s, fame: fame(p, kind === 'sight' || kind === 'park'), onRoute: on, ...extra }, k = name.toLowerCase(), old = seen.get(k); if (old) { if (old.score >= s) return; out.splice(out.indexOf(old), 1); }
    seen.set(k, e); out.push(e);
  };
  for (const f of F.points) {
    const p = f.p, k = fame(p, f.layer === 'poi'), c = p.class;
    if (f.layer === 'mountain_peak') { const ele = +p.ele || null, r = ele ? (ele - low) / (top - low) : 0; add(c === 'saddle' ? 'saddle' : 'peak', p, f.at, city ? 0.45 + k : (c === 'saddle' ? 0.3 : 0.5) + (c === 'saddle' ? 0 : r * r * 2 + (p.rank === 1 ? 0.3 : 0)) + k * 1.5, { ele }); }
    else if (f.layer === 'place') add('place', p, f.at, city ? (DISTRICT[c] || 0.05) + k * 1.1 : (PLACE[c] || 0.1) - (p.rank || 8) * 0.06 + k * 0.5 + (PLACE[c] > 1.5 ? wide * (0.3 + k * 1.3) : 0), { sub: c });
    else if (f.layer === 'water_name') { const s = under('water', f.at); add('lake', p, f.at, (city ? 0.15 : 0.6) + k * 1.4 + Math.min(1, Math.sqrt(s?.area || 0) / (S * 0.12)) * 0.6, { sub: 'lake', r: s }); }
    else if (c === 'park') { const s = under('landcover', f.at); if (city) add('park', p, f.at, 0.2 + k * 0.9 + Math.min(1, Math.sqrt(s?.area || 0) / (S * 0.1)) * 1.6, { sub: 'park', r: s }); }
    else if (p.subclass === 'alpine_hut') add('sight', p, f.at, 0.8 + k * 0.8, { sub: 'hut' });
    else { const c2 = sightOf(p), s = SIGHT[c2] + k * (['theatre', 'museum', 'station', 'stadium'].includes(c2) ? 1.1 : 1.8) - Math.max(0, nameOf(p, lang, maker).length - 16) * 0.05 - Math.min(20, p.rank || 20) * 0.01; if (city || (['viewpoint', 'castle', 'attraction', 'monument'].includes(c2) && (k > 0.2 || near(f.at) < close))) add('sight', p, f.at, s, { sub: c2 }); }
  }
  // rivers: one name for all pieces, with several places along the water to choose from
  const rivers = new Map(); for (const f of F.lines) if (f.layer === 'waterway' || f.layer === 'water_name') { const k = nameOf(f.p, lang, maker); (rivers.get(k) || rivers.set(k, { p: f.p, lines: [], river: f.layer === 'waterway' }).get(k)).lines.push(f.line); }
  for (const { p, lines, river } of rivers.values()) {
    let length = 0, next = 0; const spots = [], every = S / 14; for (const l of lines) for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], [bx, by] = l[i], d = Math.hypot(bx - ax, by - ay); if (!within(lay.inner, (ax + bx) / 2, (ay + by) / 2)) continue; length += d; while (next <= length) { const f = d ? 1 - (length - next) / d : 0, q = [ax + (bx - ax) * f, ay + (by - ay) * f]; if (within(lay.inner, q[0], q[1], S * 0.05)) spots.push(q); next += every; } }
    if (!spots.length) continue; spots.sort((a, b) => Math.hypot(a[0] - mid[0], a[1] - mid[1]) - Math.hypot(b[0] - mid[0], b[1] - mid[1])); const wide = under('water', spots[0]);
    add('lake', p, spots[0], river ? (city ? 0.9 : 0.2) + 1.6 * Math.min(1, length / S) + fame(p) * 0.6 : 0.8 + fame(p), { sub: river ? 'river' : 'lake', spots: spots.slice(0, 18), r: river && !wide ? null : wide });
  }
  for (const o of own) out.push({ id: 'own:' + o.id, kind: o.kind === 'peak' ? 'peak' : 'own', dot: o.kind !== 'none', name: o.text, at: lay.placement.toMm(o.lon, o.lat), lon: o.lon, lat: o.lat, score: 99, own: true });
  for (const e of out) if (text[e.id]) e.name = text[e.id];
  return out.sort((a, b) => b.score - a.score).slice(0, 80);
}

export const suggested = (design, lay) => { const S = lay.innerW, f = lay.D.id === 'fine'; return Math.round(Math.max(0, Math.min(f ? 14 : 7, (S - 45) / (f ? 17 : 34))) * (design.style === 'city' ? 0.45 : design.style === 'line' ? 0.5 : 1)); };

/** The spot nearest to (x, y) where a box of w x h lies wholly on the map: every edge of the map pushes it inwards. Null when the map is too small for it. */
export function keepIn(ring, x, y, w, h, pad = 1.3) {
  for (let k = 0; k < 40; k++) {
    let far = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i], l = Math.hypot(bx - ax, by - ay); if (l < 1e-6) continue;
      const nx = (ay - by) / l, ny = (bx - ax) / l, d = (x - ax) * nx + (y - ay) * ny + Math.min(0, nx * w) + Math.min(0, ny * h) - pad;      // d < 0: the corner next to this edge hangs over it
      if (d < 0) { x -= nx * d; y -= ny * d; far = Math.max(far, -d); }
    }
    if (far < 0.02) return [x, y];
  }
  return null;
}

/** Chooses and places the names. Returns [{id, text, x, y, w, h, rings, marker, plate, from, to}] in mm. */
export function placeNames(design, lay, gr, list, font, houses = [], paint = null, inks = []) {
  const N = design.names, D = lay.D, S = lay.innerW, city = design.style === 'city', title = design.title.trim().toLowerCase(), count = N.count ?? suggested(design, lay), plates = N.plates || city, out = [], u = v => v.toLocaleUpperCase();
  const cell = Math.max(0.5, S / 360), [bx, by] = lay.box, W = Math.ceil((lay.box[2] - bx) / cell) + 1, H = Math.ceil((lay.box[3] - by) / cell) + 1, busy = new Float32Array(W * H), soft = lay.D.line * design.routeWidth / 2 + 0.6;
  for (const l of lay.route) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell) || 1; for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n, r = soft; for (let v = Math.max(0, Math.floor((y - r - by) / cell)); v <= Math.min(H - 1, (y + r - by) / cell); v++) for (let c = Math.max(0, Math.floor((x - r - bx) / cell)); c <= Math.min(W - 1, (x + r - bx) / cell); c++) busy[v * W + c] = 1; } }
  const over = (x0, y0, x1, y1) => { let s = 0; for (let v = Math.max(0, Math.floor((y0 - by) / cell)); v <= Math.min(H - 1, (y1 - by) / cell); v++) for (let c = Math.max(0, Math.floor((x0 - bx) / cell)); c <= Math.min(W - 1, (x1 - bx) / cell); c++) s += busy[v * W + c]; return s * cell * cell / (soft * 2 * Math.max(2, y1 - y0)); };       // 1 = the route crosses the text once
  const on = gr.H ? (x, y) => plateOf(heightAt(gr.G, gr.H, x, y), gr.lv.low, gr.step) : (x, y) => heightAt(gr.G, gr.Z, x, y), zs = (x0, y0, x1, y1) => { let lo = 1e9, hi = -1e9; const st = Math.max(0.7, cell); for (let y = y0; y <= y1 + st / 2; y += st) for (let x = x0; x <= x1 + st / 2; x += st) { const z = on(Math.min(x, x1), Math.min(y, y1)); if (z < lo) lo = z; if (z > hi) hi = z; } return [lo, hi]; };
  // a text is only as readable as its worst part: the mean of all its columns, and more for the worst n side by side
  const judge = (v, n, w) => { let m = 0; for (let i = n - 1; i < v.length; i++) { let s = 0; for (let k = 0; k < n; k++) s += v[i - k]; m = Math.max(m, s); } return v.reduce((s, q) => s + q, 0) / v.length + m / n * w; };
  // how much of a text would hide behind a mountain when the piece is seen from its lower edge
  const behind = (x0, y0, x1, y1) => { if (gr.flat || city) return 0; const n = []; const y = y0 + (y1 - y0) * 0.35; for (let i = 0; i < 9; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / 9, z = heightAt(gr.G, gr.Z, x, y) + 0.8; n[i] = 0; for (let s = 1.2; s < S * 0.2; s += 1.2) if (y - s < by || heightAt(gr.G, gr.Z, x, y - s) > z + s * 0.85) { if (y - s >= by) n[i] = 1; break; } } return judge(n, 2, 0.5); };
  // how much the letters would lean away from someone who looks from the lower edge, a little from the left or the right: 0 = not at all
  const lean = (x0, y0, x1, y1) => { if (gr.flat || city) return 0; const at = (x, y) => heightAt(gr.G, gr.H || gr.Z, x, y), n = 11, e = 1.6, s = new Array(n).fill(0); for (let i = 0; i < n; i++) for (const v of [0.25, 0.75]) { const x = x0 + (x1 - x0) * (i + 0.5) / n, y = y0 + (y1 - y0) * v, gx = (at(x + e, y) - at(x - e, y)) / (2 * e), gy = (at(x, y + e) - at(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1); s[i] += Math.max(0, 0.7 - (0.6 * gy - 0.28 * Math.abs(gx) + 0.75) / l) / 2; } return judge(s, 2, 0.45) * (gr.H ? 0.35 : 1); };                          // on stacked plates every letter stands level, only the steps between them disturb
  // which part of the text could not be read on the colours below it: in its own colour, and in the colour of the frame
  const inkAt = (x, y) => paint ? inks[paint.data[Math.max(0, Math.min(paint.H - 1, (y - paint.y0) / paint.px | 0)) * paint.W + Math.max(0, Math.min(paint.W - 1, (x - paint.x0) / paint.px | 0))] - 1] ?? 7 : 7;
  const faint = (x0, y0, x1, y1) => { let n = 0, a = 0, b = 0, c = 0; const sx = Math.max(0.8, (x1 - x0) / 40), sy = (y1 - y0) / 4; for (let y = y0 + sy / 2; y < y1; y += sy) for (let x = x0 + sx / 2; x < x1; x += sx) { const k = inkAt(x, y); n++; if (!(k & 1)) a++; if (!(k & 2)) b++; if (!(k & 4)) c++; } return n ? [a / n, b / n, c / n] : [0, 0, 0]; };
  const boxes = [], hit = b => boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]), mk = D.id === 'fine' ? 1.5 : 2.4, gap = D.id === 'fine' ? 0.8 : 1.2;
  let auto = 0, tall = null, rivers = 0; const gone = new Set((N.hide || []).map(h => h.toLowerCase())), left = list.slice(), crowd = c => boxes.reduce((s, q) => { const d = Math.hypot((q[0] + q[2]) / 2 - c.at[0], ((q[1] + q[3]) / 2 - c.at[1]) * 1.6) / S; return s + (d < 0.2 ? (0.2 - d) * 4 : 0); }, 0);
  const stay = list.filter(c => !c.spots && c.score > 1.7).slice(0, count + 2), shy = (c, b) => !c.spots || c.spots.length < 2 ? 0 : stay.reduce((s, q) => { const d = Math.hypot(Math.max(b[0] - q.at[0], q.at[0] - b[2], 0), Math.max(b[1] - q.at[1], q.at[1] - b[3], 0) * 1.6) / S; return s + Math.max(0, 0.14 - d) * 2; }, 0);     // a river can carry its name anywhere, a castle cannot
  while (left.length) {
    let bi = 0, bs = -1e9; for (let i = 0; i < left.length; i++) { const v = left[i].own || N.on[left[i].id] ? 1e6 - i : left[i].score - crowd(left[i]) - (city && left[i].sub === 'river' ? rivers * 0.45 : 0); if (v > bs) { bs = v; bi = i; } }
    const c = left.splice(bi, 1)[0];
    const want = c.own || N.on[c.id]; if (c.own && !within(lay.inner, c.at[0], c.at[1])) continue; if (N.on[c.id] === false || gone.has(c.name.toLowerCase())) continue; if (!want && auto >= count) continue;
    if (!want && ((c.kind === 'saddle' && !c.onRoute) || (c.kind !== 'peak' && c.name.toLowerCase() === title))) continue;
    const label = u(c.name) + (N.heights && c.ele && c.kind === 'peak' ? ' ' + Math.round(c.ele) : ''), s = printable(font, label); if (!s.trim()) continue;
    const cap = Math.max(minCap(font, s, D.text), S * 0.0165 * N.size, N.size > 1 ? minCap(font, s, D.text) * N.size : 0), move = N.move[c.id], pad = plates ? cap * 0.42 : 0;
    // one line, or two where they find a better place: the height below the name as on paper maps, or a long name in two halves
    const words = s.split(' '), tail = c.kind === 'peak' && c.ele && N.heights && words.length > 1 ? words.length - 1 : 0, long = n => Math.max(words.slice(0, n).join(' ').length, words.slice(n).join(' ').length);
    const half = words.length > 1 && s.length > (tail ? 19 : 10) ? words.slice(1).map((_, i) => i + 1).reduce((a, b) => long(b) < long(a) ? b : a) : 0, cuts = [...new Set([...(move ? [Math.min(move[2] || 0, words.length - 1)] : []), 0, tail, half])];
    const forms = cuts.map(n => ({ cut: n, base: !n ? 0 : n === tail ? 0.22 : tail ? 0.6 : 0.35, l: stack((n ? [words.slice(0, n), words.slice(n)] : [words]).map(q => setLine(font, q.join(' '), cap, D.text)), D.text) }));
    const mark = c.kind === 'peak' ? tri(mk) : c.kind === 'saddle' || c.kind === 'sight' || (c.kind === 'own' && c.dot) || (c.kind === 'place' && !city) ? dot(mk * 0.42) : null, [ax, ay] = c.at;
    // where a name somebody wants can go: as near as possible to its place, whole on the map, with some air to the other names, or at least not over one
    const settle = (x, y, w, h) => { const bw = w + 2 * pad, bh = h + 2 * pad; for (const [i0, j0] of [[1.2, Math.max(1.2, cap * 0.5)], [0.3, 0.3]]) for (let r = 0; r < S * 0.3; r += cap * 0.4) for (let i = 0, n = r ? 16 : 1; i < n; i++) { const q = keepIn(lay.inner, x - pad + r * Math.cos(i / n * 2 * Math.PI), y - pad + r * Math.sin(i / n * 2 * Math.PI), bw, bh); if (!q) return null; if (!hit([q[0] - i0, q[1] - j0, q[0] + bw + i0, q[1] + bh + j0])) return [q[0] + pad, q[1] + pad]; } return null; };
    let best = null;
    for (const form of forms) {
    if (move && best) break;
    const w = form.l.width, h = form.l.height, big = c.r && c.r.rx * 2 > w * 0.8 && c.r.ry * 2 > h * 1.6;
    // beside its mark, beside a small lake, or right on top of a wide river, a park or a district
    const centred = !mark && (big || !['lake', 'park'].includes(c.kind)), off = (mark ? mk * 0.62 : centred ? -h / 2 : Math.min(c.r?.ry ?? D.stream, S * 0.06)) + gap + pad, offX = (mark ? mk * 0.62 : centred ? -h / 2 : Math.min(c.r?.rx ?? D.stream, S * 0.06)) + gap + pad;
    const test = (x, y, base) => {
      const b = [x - pad, y - pad, x + w + pad, y + h + pad], ok = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].every(p => within(lay.inner, p[0], p[1], 1.2)); if (!ok) return;
      const air = Math.max(1.2, cap * 0.55); if (!move && hit([b[0] - 1.2, b[1] - air, b[2] + 1.2, b[3] + air])) return;
      const [lo, hi] = zs(x, y, x + w, y + h), f = plates ? [0, 0, 0] : faint(x, y, x + w, y + h), swap = f[0] > 0.3 && f[1] < f[0] * 0.5, weak = f[swap ? 1 : 0], ring = weak > 0.1, far = cap * 1.3, tight = boxes.some(q => b[0] < q[2] + 1 && b[2] > q[0] - 1 && b[1] < q[3] + far && b[3] > q[1] - far) ? 0.55 : 0, blur = behind(x, y, x + w, y + h) * 1.5 + lean(x, y, x + w, y + h) * 3, room = plates ? Math.max(0, (b[2] - b[0]) / S - 0.32) * 2.4 : 0, cost = base + form.base + tight + room + (move ? 0 : shy(c, b)) + blur + over(...b) * 1.6 + (hi - lo) * 0.04 + (ring ? 0.5 + weak * 0.3 : swap ? 0.35 + f[1] * 1.8 : f[0] * 1.8 + f[2] * 0.5); if (!best || cost < best.cost) best = { cost, blur, x, y, lo, hi, b, swap: swap && !ring, ring, tight, form };
    };
    if (move) { const q = settle(ax + move[0] / 100 * S - w / 2, ay + move[1] / 100 * S - h / 2, w, h); if (q) test(...q, 0); }
    else (c.spots || [c.at]).forEach(([sx, sy], n) => { for (const [px, py, k] of [...(centred ? [[-w / 2, -h / 2, -0.05]] : []), [-w / 2, -off - h, 0], [-w / 2, off, 0.12], [offX, -h / 2, 0.2], [-offX - w, -h / 2, 0.25], [-w * 0.15, -off - h, 0.3], [-w * 0.85, -off - h, 0.3], [-w * 0.15, off, 0.35], [-w * 0.85, off, 0.35], ...(gr.flat || city ? [] : [[-w * 0.33, -off - h, 0.08], [-w * 0.67, -off - h, 0.08], [-w * 0.3, -off - h - cap, 0.4], [-w * 0.7, -off - h - cap, 0.4], [-w / 2, -off - h - cap * 2.2, 0.65]]), [-w / 2, -off - h - cap * 1.3, 0.5], [-w / 2, off + cap * 1.3, 0.55], [offX + cap * 1.6, -h / 2, 0.6], [-offX - cap * 1.6 - w, -h / 2, 0.6], [offX * 0.8, off * 0.9, 0.5], [offX * 0.8, -off * 0.9 - h, 0.5], [-offX * 0.8 - w, off * 0.9, 0.55], [-offX * 0.8 - w, -off * 0.9 - h, 0.55]]) test(sx + px, sy + py, k + n * 0.012); });
    }
    if (!best && want) for (const form of forms) { const w = form.l.width, h = form.l.height, q = settle(ax - w / 2, ay - (mark ? mk * 0.62 + h : h / 2) - gap - pad, w, h); if (!q) continue; const [x, y] = q, [lo, hi] = zs(x, y, x + w, y + h); best = { x, y, lo, hi, b: [x - pad, y - pad, x + w + pad, y + h + pad], squeezed: true, form, cost: 9 }; break; }
    if (!best) continue;
    const { l } = best.form, w = l.width, h = l.height;
    if (!want && (best.blur > 1.5 || best.cost > 1.65 + Math.max(0, c.score - 1.5) * 0.7 - (best.tight || 0))) continue;      // nobody misses a name that cannot be read
    boxes.push(best.b); if (mark) boxes.push([ax - mk * 0.6, ay - mk * 0.6, ax + mk * 0.6, ay + mk * 0.6]); if (!want) auto++; if (c.sub === 'river') rivers++;
    const up = gr.lv.names, steep = !plates && best.hi - best.lo > 0.7, z = v => Math.round(v / D.layer) * D.layer, item = { id: c.id, kind: c.kind, text: s, name: c.name, x: best.x, y: best.y, w, h, cap, at: c.at, on: true, parts: [], moved: !!move, squeezed: !!best.squeezed, cost: best.cost, score: c.score, cut: best.form.cut }, ink = best.swap ? 'frame' : 'names';
    const put = q => q.map(p => [p[0] + best.x, p[1] + best.y]);
    // a word that runs from dark to light ground gets a thin outline, a little lower than the letters
    const low = Math.round(Math.min(up / 2, 0.4) / D.layer) * D.layer, halo = best.ring ? { ink: true, halo: true } : null;
    if (plates) {
      const near = houses.length ? Math.min(S * 0.055, roofsAround(houses, { s: lay.scale, ...(tall ||= buildingScale(houses, lay, design)) }, [best.b[0] - 1.5, best.b[1] - 5, best.b[2] + 1.5, best.b[3] + 1])) : 0, top = z(best.hi + 0.6 + near), r = rounded(best.b, Math.min(1.6, (best.b[3] - best.b[1]) / 4)); item.plate = r;
      item.parts.push({ role: 'frame', rings: [r], from: best.lo - 0.5, to: top }, { role: 'label', rings: ringsOf(l).map(put), from: top - 0.4, to: top + z(0.6), onSign: top });
    } else if (steep && design.style === 'steps') for (const q of l.letters) { const rs = q.rings.map(put), xs = rs.flat().map(p => p[0]), ys = rs.flat().map(p => p[1]), g = zs(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)), to = z(g[1] + up); item.parts.push({ role: ink, ink: true, rings: rs, from: g[0] - 0.6, to }); if (halo) item.parts.push({ ...halo, rings: rs, from: g[0] - 0.6, to: to - low }); }
    else if (steep) { const top = drape(gr, best.x, best.y, w, h, up, halo ? low + 0.2 : 0), rings = ringsOf(l).map(put); item.parts.push({ role: ink, ink: true, rings: rings.map(dense), from: best.lo - 0.6, to: top.max, top }); if (halo) item.parts.push({ ...halo, rings, from: best.lo - 0.6, to: top.max - low, top: { ...top, z: top.z.map(v => v - low) } }); }
    else { const rings = ringsOf(l).map(put), to = z(best.hi + up); item.parts.push({ role: ink, ink: true, rings, from: best.lo - 0.6, to }); if (halo) item.parts.push({ ...halo, rings, from: best.lo - 0.6, to: to - low }); }
    if (mark && design.show.markers !== false) { const g = zs(ax - mk / 2, ay - mk / 2, ax + mk / 2, ay + mk / 2); const k = inkAt(ax, ay), bit = ink === 'names' ? 1 : 2, own = k & bit || !k ? ink : ink === 'names' ? 'frame' : 'names'; item.parts.push({ role: plates ? 'names' : own, ink: true, rings: [mark.map(p => [p[0] + ax, p[1] + ay])], from: g[0] - 0.6, to: z(g[1] + up) }); }
    out.push(item);
  }
  return out;
}
/** Turns the outline parts of names into rings around all letters, in the colour that stands out most from the letters. */
export function outlines(K, items, lay, colors) {
  const wide = lay.D.id === 'fine' ? 0.45 : 0.8; for (const i of items) {
    if (!i.parts.some(p => p.halo)) continue; K.sync(() => {
      const ink = i.parts.filter(p => !p.halo), all = K.section(ink.flatMap(p => p.rings)), inside = K.section([lay.inner]);
      const other = ['frame', 'label'].sort((a, b) => contrast(colors[b], colors[ink[0].role]) - contrast(colors[a], colors[ink[0].role]))[0];
      for (const p of i.parts) if (p.halo) { const c = K.section(p.rings).offset(wide, 'Round', 2, 20).subtract(all).intersect(inside).simplify(0.003); p.rings = c.toPolygons().map(r => p.top ? dense(r) : r); p.role = other; }
    }); i.parts = i.parts.filter(p => p.rings.length);
  }
}
/** On a slope the letters lie on the ground like paint, only its bumps are levelled out below them. They stay at least `least` above every bump. */
function drape(gr, x0, y0, w, h, up, least = 0) {
  const step = 0.5, m = 5, nx = Math.ceil((w + 2 * m) / step) + 1, ny = Math.ceil((h + 2 * m) / step) + 1, x = x0 - m, y = y0 - m, G = new Float32Array(nx * ny), z = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G[j * nx + i] = heightAt(gr.G, gr.Z, x + i * step, y + j * step);
  const pass = (a, n, k, jump, hop, r) => { const o = new Float32Array(a.length); for (let l = 0; l < k; l++) for (let i = 0; i < n; i++) { let s = 0; for (let d = -r; d <= r; d++) s += a[l * hop + Math.max(0, Math.min(n - 1, i + d)) * jump]; o[l * hop + i * jump] = s / (2 * r + 1); } return o; };
  let S = G; for (let k = 0; k < 2; k++) S = pass(pass(S, nx, ny, 1, nx, 8), ny, nx, nx, 1, 5);
  let max = -1e9; for (let i = 0; i < z.length; i++) { z[i] = Math.max(S[i] + up, G[i] + Math.max(up * 0.6, least)); if (z[i] > max) max = z[i]; } return { x, y, step, nx, ny, z, max };
}
/** Extra points along an outline, so its upper edge can follow the ground. */
export const dense = ring => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.6)); return Array.from({ length: n }, (_, k) => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); });
const tri = s => [[-s * 0.62, -s * 0.42], [s * 0.62, -s * 0.42], [0, s * 0.66]];
const dot = r => Array.from({ length: 20 }, (_, i) => [r * Math.cos(i / 20 * 2 * Math.PI), r * Math.sin(i / 20 * 2 * Math.PI)]);
export function rounded([x0, y0, x1, y1], r) { const out = []; for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) for (let i = 0; i <= 6; i++) { const t = (a + 15 * i) * Math.PI / 180; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return out; }
