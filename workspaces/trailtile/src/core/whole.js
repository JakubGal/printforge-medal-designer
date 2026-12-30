// A picture of several tiles. Every tile has a builder of its own, so a change only builds again what it changes. What all of them share is worked out before: how the heights are drawn, how tall the houses are.
// Point (x, y) of a tile lies at (x + at[0], y + at[1]) in the picture, whose middle is the middle of the first tile. A design with one tile goes straight to one builder.
import { Builder, breath, keyOf, roomier } from './builder.js';
import { layoutsOf, sameLand, together } from './tiles.js';
import { bounds } from './layout.js';
import { loadHeights, PAUSE } from './data.js';
import { loadArea, relief, heightsIn, slope, drawnAs, foldsOf, levels } from './scene.js';
import { folds, heightAt, mark, within } from './terrain.js';
import { isEdged, isLoose, ringsOn } from './border.js';
import { fill } from './raster.js';
import { allOf, loadPlan, overview } from './overview.js';
import { usedRoles } from './picture.js';
import { glued } from './design.js';

const move = (ring, [x, y]) => ring.map(p => [p[0] + x, p[1] + y]), nap = (ms, v) => new Promise(r => { setTimeout(r, ms, v).unref?.(); }), aborted = () => Object.assign(new Error('stopped'), { name: 'AbortError' });
/** The letters that cannot be printed, of all tiles together. */
const lost = l => [...new Set(l.flatMap(q => [...q.missing || '']))].join('');
/**
 * How many places for names each tile gets when somebody wants `count` of them in the whole picture: at first as many as it has by itself, then more, always one for the tile with the fewest. So one name more or less changes no other one.
 * A name that was left out, moved or ticked keeps its place but does not count. list: what the tiles said, see placeNames(). A tile that has no room for all its places is asked for one more, so that it says so again.
 */
export function shares(count, list) {
  const q = list.map(() => 0); let got = 0;
  for (const most of [s => s.self, s => s.short ? s.places.length : Infinity]) while (got < count) { let i = -1; list.forEach((s, k) => { if (q[k] < most(s) && (i < 0 || q[k] < q[i])) i = k; }); if (i < 0) break; if (!list[i].places[q[i]]) got++; q[i]++; }
  return q.map((v, i) => list[i].short && v >= list[i].places.length ? v + 1 : v);
}
/** A short number for what a value says, to see whether it is still the same. */
const sums = new WeakMap();
export function sum(v) {
  const big = v && typeof v === 'object'; if (big && sums.has(v)) return sums.get(v); let h = 2166136261; const put = n => { h = Math.imul(h ^ n, 16777619); };
  const go = q => { if (typeof q === 'number') put(Math.round(q * 1000)); else if (typeof q === 'string') for (let i = 0; i < q.length; i++) put(q.charCodeAt(i)); else if (q && typeof q === 'object') { put(7); if (Array.isArray(q) || ArrayBuffer.isView(q)) for (const w of q) go(w); else for (const k in q) { go(k); go(q[k]); } } else put(q ? 3 : 5); };
  go(v); h >>>= 0; if (big) sums.set(v, h); return h;
}

/**
 * How the heights of the whole picture are drawn, see drawnAs() in scene.js, worked out on one coarse map of all its land, G: {lo, hi, ex, bands, step, top, folds, lake, key, G}.
 * folds: the corners of paper mountains, which go on across the seams; lake(ring): how high a lake lies, in metres, ring in mm of the picture.
 */
async function survey(d, list, env, step, signal) {
  if (d.style === 'line') return null; const first = list[0].lay, P = first.placement, box = allOf(list), wide = box[2] - box[0], high = box[3] - box[1], g = Math.max(1.2, d.style === 'city' ? first.innerW / 260 : 0, Math.sqrt(wide * high / 1.5e6)), place = [d.style, d.detail, P.center, P.mmPerM, P.turn, P.ox, P.oy, box, list.map(t => [t.id, sum(t.lay.inner)]), isLoose(d) && d.border.lines];
  const { G, sets, steep, second } = await step('survey', place, async () => {
    const m = 4, dem = await loadHeights(P.worldBox(box[0] - m, box[1] - m, box[2] + m, box[3] + m), first.lat, g / first.scale * 0.9, env.decodeImage, { fine: env.fine, signal }), G = relief(d, first, dem, box, g, [0, 0]), on = isLoose(d) ? mark(G, ringsOn(d.border, P)) : null;
    return { G, second: dem.second || 0, sets: list.map(t => heightsIn(G, t.lay.inner, ...t.at, on)), steep: list.map(t => slope(G, t.lay.inner, first.scale, ...t.at, on)) };
  });
  return step('drawn', [place, d.height, levels(first), second ? 1 : 0], () => {
    const v = drawnAs(d, first, sets, steep), n = list.length; let paper = null;
    if (d.style === 'facets') { const rim = list.flatMap(t => t.lay.inner.length > 6 ? [] : t.lay.inner.map((a, i, l) => [a, l[(i + 1) % l.length]]).filter((_, i) => t.lay.tile.free[i]).map(e => move(e, t.at))); paper = folds(G, G.h, rim, foldsOf(first), 160 * n, Math.ceil(Math.sqrt(G.nx * G.ny / 2e5))); }
    const lake = ring => {
      const at = ring.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5]), [a, b, c, e] = bounds(at).map(Math.floor), x0 = Math.max(0, a), y0 = Math.max(0, b), W = Math.min(G.nx - 1, c) - x0 + 1, H = Math.min(G.ny - 1, e) - y0 + 1; if (W < 1 || H < 1) return null;
      const on = new Uint8Array(W * H), hs = []; fill(on, W, H, [at.map(p => [p[0] - x0, p[1] - y0])]); for (let i = 0; i < on.length; i++) if (on[i]) hs.push(G.h[(y0 + (i / W | 0)) * G.nx + x0 + i % W]); if (hs.length) return hs.sort((p, q) => p - q)[Math.floor(hs.length * 0.3)];
      return heightAt(G, G.h, ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length);
    };
    return { ...v, G, folds: paper && { pts: paper.pts, tris: paper.tris }, lake, key: JSON.stringify([v.lo, v.hi, v.ex, v.bands, v.roles, v.step, v.top, v.rise, paper ? sum(paper.pts) : 0]) };
  });
}

export class Whole {
  /** env: as for a Builder; heap: how many MB the steps of all tiles may hold together before those that are easy to do again go. */
  constructor(env) { this.env = env; this.real = new Map(); this.memo = new Map(); this.seats = new Map(); this.list = null; this.one = null; }
  fresh() { const b = new Builder(this.env); b.real = this.real; return b; }
  async step(name, key, make) { const k = JSON.stringify(key), m = this.memo.get(name); if (m?.k === k) return m.v; await this.rest?.(); const v = await make(); this.memo.set(name, { k, v }); return v; }
  /** What was made of these things, until one of them is another one. */
  same(name, of, make) { const m = this.memo.get(name); if (m?.of && m.of.length === of.length && m.of.every((v, i) => v === of[i])) return m.v; const v = make(); this.memo.set(name, { of, v }); return v; }

  /**
   * As build() of a Builder. With several tiles emit(name, value, tile) says for 'land', 'route', 'blocks', 'buildings' and 'resin' which tile they belong to, see seat() for `tile`; 'layout', 'frame', 'back', 'names' and 'places' are of the whole picture.
   * The result is then that of the first tile with the frame, the names and so on of all, and tiles: [{id, name, at, step, design, b: the result of that tile}]. first() is called when the first tile is there.
   * Whoever wants to see that much also gets a first look at all tiles: 'land' without a tile and {all: [{id, at, land}]}, see overview.js. What could be seen of a tile before stays as long as it still lies where it belongs.
   */
  async build(design, o = {}) {
    const list = layoutsOf(design); if (list.length < 2) { this.list = this.lay = null; this.seats.clear(); this.memo.clear(); return (this.one ||= this.fresh()).build(design, o); }
    const { env } = this, { emit = () => {}, progress = () => {}, signal } = o, d = design, n = list.length, stop = () => { if (signal?.aborted) throw aborted(); }, stopped = signal && new Promise((_, no) => signal.addEventListener('abort', () => no(aborted()), { once: true })), or = p => stopped ? Promise.race([p, stopped]) : p; stopped?.catch(() => {});
    this.one = null; this.list = list; this.design = d; this.rest = () => breath(signal); const L = { ...together(list), levels: levels(list[0].lay), resin: list[0].lay.D.parts ? { glue: glued(d) } : null }, still = sameLand(this.lay, L); this.lay = L; const seats = new Map(), had = this.seats; for (const t of list) seats.set(t.id, had.get(t.id) || { b: this.fresh(), r: null }); this.seats = seats;
    const all = list.map((t, i) => {
      const P = t.lay.placement, T = t.lay.tile, s = seats.get(t.id), edge = sum([t.lay.outer, t.lay.inner, t.lay.hole || 0, T.keys]), form = sum([edge, T.slots, T.name, T.free, T.round]), where = [d.route?.lines, d.trim, P.center, P.mmPerM, P.turn, P.ox, P.oy, t.at, t.lay.lat], kind = sum([d.size, d.style, d.detail === 'resin', d.route?.lines || '', d.trim, d.border || '', isEdged(d)]), place = JSON.stringify([kind, where]), key = JSON.stringify([d.detail, d.frame.style, form, place]);
      // still: hardly anything moves, say when the line of the frame gets a little thinner
      if (s.place !== place && !(still && s.kind === kind)) s.land = s.names = s.places = null; if (s.edge !== edge && !still) s.land = null; if (s.key !== key) s.r = null; s.b.flying = new Map(); s.b.rest = this.rest; return Object.assign(s, { ...t, i, form, where, edge, kind, place, key, late: null });
    });
    if (o.again) for (const s of all) await s.b.wake(); const { count } = d.names, wish = JSON.stringify([d.names, d.show, d.height, d.routeWidth, d.title, d.marks, d.tour, all.map(s => s.key)]); if (this.wish !== wish) { this.wish = wish; this.shared = count === null; }
    emit('layout', L);
    const far = this.memo.get('survey')?.v.second; if (far && (o.again || Date.now() - far > PAUSE)) this.memo.delete('survey'); const whole = survey(d, list, env, (...q) => this.step(...q), signal), plan = !o.first || all.every(s => s.land) ? null : d.style === 'line' ? [] : loadPlan(all, signal).catch(() => []); whole.catch(() => {});
    // the frame with its texts and the back need no map
    const frames = []; for (const s of all) frames.push((await s.b.rim(s.design, this.side(s, all))).frame); const bad = frames.some(f => f.warnings.length) && [d.shape, d.size, d.tiles, d.join, d.detail, d.frame, d.title, d.subtitle, d.units, d.comma, d.route, d.area?.center], known = this.memo.get('better'), told = !bad || known?.k === JSON.stringify(bad); emit('frame', this.edge = this.frame(all, frames, bad && told ? known.v : null));
    if (plan) { progress('Loading the map', 0); await or(Promise.race([this.look(d, all, whole, plan, emit, signal).catch(e => { if (!signal?.aborted) console.warn(e); }), nap(2500)])); stop(); }
    const shells = []; for (const s of all) { shells.push(await s.b.shell(s.design, this.side(s, all))); await breath(signal); }
    emit('back', this.under = this.same('back', shells.map(q => q.back), () => ({ meshes: gathered(all, shells.map(q => q.back.meshes)), tooLong: shells.some(q => q.back.tooLong), credit: shells.find(q => q.back.credit)?.back.credit || null, missing: lost(shells.map(q => q.back)) })));

    const osm = d.tour.on || d.marks.length ? await import('./osm.js') : null, land = list[0].lay.placement.world(bounds(list.flatMap(t => move(t.lay.inner, t.at)))), M = osm && await import('./stand.js');
    let ask = null; const sights = osm && (!d.tour.on || osm.sightsFit(land)) ? () => ask ||= this.step('sights', [all.map(s => s.key), d.marks.map(m => [m.id, m.at]), d.tour.on && d.tour.off], () => M.askWide(d, list[0].lay, { signal, tiles: list })).then(v => { if (!v || v.silent) this.memo.delete('sights'); return v; }) : null;
    const say = i => (text, v) => progress(text, (i + v) / n, { tile: i + 1, of: n }), before = s => all.slice(0, s.i).flatMap(q => q.r ? [...q.r.names.items.map(i => i.id), ...q.r.names.empty] : []), one = async (s, patience) => {
      const said = before(s), side = { ...this.side(s, all), whole, sights, said: new Set(said), title: d.title.trim().toLowerCase() }, design = count === null ? s.design : { ...s.design, names: { ...s.design.names, count: s.want ??= Math.ceil(count / n) } }, once = p => s.b.once(design, { emit: (name, v) => this.hand(s, all, name, v, emit), progress: say(s.i), signal, tile: side }, p);
      let r = await once(patience).catch(e => { if (e.name !== 'Overtaken') throw e; return null; }); if (!r) { if (s.b.late) { say(s.i)('Looking up the buildings', 0.5); await or(s.b.late); } r = await once(0); } s.late = s.b.late; s.r = r; s.said = said.join(); await o.each?.(s, all); stop();
    };
    // Tile by tile, so that only one of them needs the memory at a time. Where the single houses let themselves be waited for, the map is there first without them.
    for (const s of all) { await one(s, !o.first ? 0 : s.i ? 300 : 2500); if (!s.i) o.first?.(this.result(all)); this.thin(all, s); }
    for (let i = 0, on = false; i < n; i++) { const s = all[i]; if (s.late) { say(i)('Looking up the buildings', 0.5); await or(s.late); on = true; } if (on) { await one(s, 0); this.thin(all, s); } }
    // the names that somebody wants are shared out among the tiles, as soon as each of them has said how many it can take
    for (let k = 0, more = count !== null; more && k <= n; k++) { const q = shares(count, all.map(s => s.r.names)); more = false; for (const s of all) if (s.want !== q[s.i] || s.said !== before(s).join()) { s.want = q[s.i]; more = true; await one(s, 0); this.thin(all, s); } }
    if (!this.shared) { this.shared = true; emit('names', this.names(all)); }
    // real 3D models of landmarks take their time: they come into it afterwards, each one once, also when it stands on a seam
    const wanted = all.flatMap(s => s.b.wanted).filter((q, i, l) => l.findIndex(p => keyOf(p) === keyOf(q)) === i); if (wanted.length && o.models !== false) { o.first?.(this.result(all)); if (await all[0].b.look(wanted, o, or)) for (const s of all) { await one(s, 0); this.thin(all, s); } progress('', 1); }
    // where a text was too long, what would leave room for it is looked for at last: see build() of a Builder
    if (o.first && !told) { o.first(this.result(all)); progress('', 1); emit('frame', this.edge = this.frame(all, frames, await this.step('better', bad, () => roomier(d, env.readAsset, lost(frames), () => breath(signal))))); }
    return this.result(all);
  }
  /** The first look at the tiles that have no ground yet. The map with the shapes may take a moment longer than the heights, but not much. */
  async look(d, all, whole, plan, emit, signal) {
    const drawn = await whole, tiles = await Promise.race([plan, nap(4000, [])]); if (signal?.aborted) return;
    const bare = all.filter(s => !s.land), lands = overview(d, all, drawn, tiles, bare); bare.forEach((s, i) => { s.land = lands[i]; s.names = null; }); emit('land', { all: bare.map(s => ({ id: s.id, at: s.at, land: s.land })) }, { ...this.seat(all[0], all), id: undefined, at: [0, 0] }); await breath();
  }
  /** What a tile has to know of the picture and of the neighbours that were built before it. */
  side(s, all) {
    const T = s.lay.tile, near = all.slice(0, s.i).filter(q => q.r && T.beside.includes(q.id)), first = all[0];
    return { form: s.form, where: s.where, lay: s.lay, after: near.map(q => ({ id: q.id, at: q.at, inner: q.lay.inner, brooks: q.r.land.reg.brooks || [], near: q.r.near })), brooks: near.map(q => sum(q.r.land.reg.brooks || [])), houses: near.map(q => sum(q.r.near || 0)), tall: s.i ? first.r?.tall : null, forest: all.slice(0, s.i).map(q => q.r?.land.gr.forestSplit).find(v => v !== undefined) };
  }

  /** Passes a part of a tile on. What belongs to the whole picture is put together from all tiles that are there. */
  hand(s, all, name, v, emit) {
    if (['layout', 'frame', 'back'].includes(name)) return; const tile = this.seat(s, all);
    if (name === 'land') { s.land = v; emit(name, v, tile); if (this.memo.has('names')) emit('names', this.names(all)); return; } if (name === 'names') { s.names = v; emit('names', this.names(all)); return; } else if (name === 'places') { s.places = v; emit('places', this.places(all)); return; }
    emit(name, v, tile);
  }
  /** What the page gets with a part: {id, name, at: where the tile lies, with: the tiles whose land is there, sheet(): one picture of the colours and heights of all of them}. */
  seat(s, all) { return { id: s.id, name: s.name, at: s.at, get with() { return all.filter(q => q.land).map(q => q.id); }, sheet: most => sheet(all.filter(q => q.land), most) }; }
  frame(all, list, better = null) { return this.same(better ? 'frame+' : 'frame', [...list, ...(better ? [better] : [])], () => ({ meshes: gathered(all, list.map(f => f.meshes)), texts: list.flatMap((f, i) => f.texts.map(t => ({ ...t, x: t.x + all[i].at[0], y: t.y + all[i].at[1] }))), warnings: list.flatMap(f => f.warnings), missing: lost(list), other: list.find(f => f.other)?.other || '', better })); }
  names(all) {
    const on = all.filter(s => s.names), { count } = this.design.names, done = this.shared && on.length === all.length; return this.same('names', [...on.map(s => s.names), count, done], () => {
      const items = on.flatMap(({ names, at, id }) => names.items.map(i => ({ ...i, tile: id, x: i.x + at[0], y: i.y + at[1], at: [i.at[0] + at[0], i.at[1] + at[1]], ...(i.plate ? { plate: move(i.plate, at) } : {}) }))), meshes = on.flatMap(({ names, at }) => names.meshes.map(l => l.map(m => moved(m, at)))), by = new Map();
      for (const [k, s] of on.entries()) for (const [i, q] of s.names.list.entries()) { const was = by.get(q.id); if (!was) by.set(q.id, { ...q, rank: i + k / 100 }); else Object.assign(was, { on: was.on || q.on, near: was.near || q.near, no: was.on || q.on ? '' : was.no === 'outside this map' ? q.no : was.no, rank: Math.min(was.rank, i + k / 100) }); }
      return { items, meshes, list: [...by.values()].sort((a, b) => a.rank - b.rank).map(({ rank, ...q }) => q), suggested: Math.max(0, ...on.map(s => s.names.suggested)), count: done || count === null ? count : undefined, short: done && count !== null && on.reduce((v, s) => v + s.names.auto, 0) < count ? on.some(s => s.names.short === 'room') ? 'room' : 'list' : '' };      // count: only when every tile has its names
    });
  }
  places(all) {
    const on = all.filter(s => s.places); return this.same('places', on.map(s => s.places), () => {
      const by = new Map(), said = p => (p.on ? 2 : 0) + (p.no ? 0 : 1); for (const s of on) for (const p of s.places.list) { const mine = within(s.lay.inner, p.x, p.y), was = by.get(p.id), v = said(p) + (mine ? 0.5 : 0); if (!was || v > was.v) by.set(p.id, { v, p: { ...p, x: p.x + s.at[0], y: p.y + s.at[1] } }); }
      const l = [...by.values()].map(q => q.p); return { near: on.some(s => s.places.near), silent: on.some(s => s.places.silent), list: [...l.filter(p => p.on), ...l.filter(p => !p.on).sort((a, b) => b.fame - a.fame)].slice(0, Math.max(60, l.filter(p => p.on).length)) };
    });
  }
  result(all) {
    const on = all.filter(s => s.r), first = on[0].r, used = {}; for (const s of on) { const u = usedRoles(s.r); for (const k in u) used[k] = (used[k] || 0) + u[k] / on.length; }
    const real = on.map(s => s.r.real), seen = on.find(s => s.r.measured)?.r.measured || null;
    return { ...first, design: this.design, near: undefined, frame: this.edge, back: this.under, names: this.names(all), used, missing: all.length - on.length, tiles: on.map(s => ({ id: s.id, name: s.name, at: s.at, step: s.step, design: s.design, b: s.r })), credits: [...new Set(on.flatMap(s => s.r.credits))], measured: seen && { ...seen, n: on.reduce((v, s) => v + (s.r.measured?.n || 0), 0) }, silent: on.some(s => s.r.silent), coarse: on.some(s => s.r.coarse), late: on.some(s => s.r.late), real: real.includes(null) ? null : real.includes(false) ? false : real.includes('partly') ? 'partly' : true };
  }
  /** Lets go of what only the next change of the same tile would need, and which is quick to load again. */
  thin(all, s) { s.b.memo.delete('area'); }

  /** The building at a point of the picture, in mm: {place}. */
  async pick({ x, y }) {
    if (!this.list) return this.one ? this.one.pick({ x, y }) : { place: null }; const s = [...this.seats.values()].find(q => within(q.lay.inner, x - q.at[0], y - q.at[1])); if (!s) return { place: null };
    const { place: p } = await s.b.pick({ x: x - s.at[0], y: y - s.at[1] }); return { place: p && { ...p, x: p.x + s.at[0], y: p.y + s.at[1], ring: p.ring && move(p.ring, s.at) } };
  }
  models(q) { return (this.one || this.fresh()).models(q); }
  /** Looks for something in the map data of every tile. look(layout, map tiles): the hits, the best first. */
  async find(look) {
    if (!this.list) { const at = n => this.one?.memo.get(n)?.v; return at('area') ? look(at('layout'), at('area').tiles) : []; }
    const all = []; for (const s of this.seats.values()) all.push(...look(s.lay, (await loadArea(s.design, this.env, s.lay)).tiles).map((p, i) => ({ p, i }))); return all.sort((a, b) => a.i - b.i).map(q => q.p);
  }
}

/** A mesh at another place. */
export const moved = (m, [x, y]) => { const pos = new Float32Array(m.pos); for (let i = 0; i < pos.length; i += 3) { pos[i] += x; pos[i + 1] += y; } return { ...m, pos }; };
/** The meshes of all tiles as one per colour, the plates first. */
export function gathered(all, sets) {
  const by = new Map(); sets.forEach((l, i) => { for (const m of l) { const k = [m.role, m.shade ?? '', m.hole ? 1 : 0].join('|'); if (!by.has(k)) by.set(k, []); by.get(k).push([m, all[i].at]); } });
  return [...by.values()].map(ms => {
    let a = 0, b = 0; for (const [m] of ms) { a += m.pos.length; b += m.tri.length; } const pos = new Float32Array(a), tri = new Uint32Array(b); let i = 0, j = 0;
    for (const [m, at] of ms) { const o = i / 3; for (let q = 0; q < m.pos.length; q += 3) { pos[i + q] = m.pos[q] + at[0]; pos[i + q + 1] = m.pos[q + 1] + at[1]; pos[i + q + 2] = m.pos[q + 2]; } for (let q = 0; q < m.tri.length; q++) tri[j + q] = m.tri[q] + o; i += m.pos.length; j += m.tri.length; } return { ...ms[0][0], pos, tri };
  });
}
/** The part of a row that lies in a convex outline: [from, to], or null. */
function row(P, y) { let a = Infinity, b = -Infinity; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > y) === (q[1] > y)) continue; const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); if (x < a) a = x; if (x > b) b = x; } return a < b ? [a, b] : null; }
/**
 * One picture of the colours and one of the heights for all tiles that are there: {paint: {W, H, px, x0, y0, data}, grid: {x0, y0, nx, ny, g, Z, H: the heights before they became layers, or null}, share, top, ex, bands, lo, hi}, in mm of the picture.
 * most: how many dots wide and high at most. list: [{at, lay, land}]
 */
export function sheet(list, most = 4094) {
  const box = bounds(list.flatMap(s => move(s.lay.outer, s.at))), first = list[0].land, gr = first.gr, wide = box[2] - box[0], high = box[3] - box[1];
  // first the whole rectangle of every tile, so that nothing is empty just outside its edge, then what is its own
  const lay = (x0, y0, step, W, H, put) => { for (const own of [false, true]) for (const s of list) {
    const P = own ? move(s.lay.tile.cell, s.at) : null, q = put(s), [a, b, c, d] = q.box, j0 = Math.max(0, Math.ceil((b - y0) / step - 0.5)), j1 = Math.min(H - 1, Math.floor((d - y0) / step - 0.5));
    for (let j = j0; j <= j1; j++) { const y = y0 + (j + 0.5) * step, r = P ? row(P, y) : [a, c]; if (!r) continue; const i0 = Math.max(0, Math.ceil((Math.max(a, r[0]) - x0) / step - 0.5)), i1 = Math.min(W - 1, Math.floor((Math.min(c, r[1]) - x0) / step - 0.5)); if (i1 >= i0) q.row(j, y, i0, i1); }
  } };
  const own = Math.min(...list.map(s => s.land.paint.px)), px = Math.max(own, wide / most, high / most), x0 = box[0] - px, y0 = box[1] - px, W = Math.min(most + 2, Math.ceil(wide / px) + 2), H = Math.min(most + 2, Math.ceil(high / px) + 2), data = new Uint8Array(W * H), sure = new Uint8Array(W * H);
  lay(x0, y0, px, W, H, s => { const p = s.land.paint, ox = p.x0 + s.at[0], oy = p.y0 + s.at[1], k = px / p.px, e = p.px * 1e-3; return { box: [ox + e, oy + e, ox + p.W * p.px - e, oy + p.H * p.px - e], row: (j, y, a, b) => { const from = Math.min(p.H - 1, Math.floor((y - oy) / p.px)) * p.W, u = (x0 + 0.5 * px - ox) / p.px; for (let i = a, o = j * W; i <= b; i++) { const q = from + Math.min(p.W - 1, u + i * k | 0); data[o + i] = p.data[q]; if (p.own && Math.abs(k - 1) < 1e-6) sure[o + i] = p.own[q]; } } }; });
  // the heights: finished tiles have their points on one common grid, of a very large picture every second or third one is enough
  const g = Math.min(...list.map(s => s.land.gr.G.g)), thin = gr.flat ? 1 : Math.max(1, Math.ceil(Math.max(Math.sqrt(wide * high / g / g / 3e6), wide / g / most, high / g / most))), step = g * thin, flat = gr.flat, hx = flat ? box[0] - g : (Math.floor((box[0] - 0.0137) / step) - 1) * step + 0.0137, hy = flat ? box[1] - g : (Math.floor((box[1] - 0.0091) / step) - 1) * step + 0.0091, nx = Math.ceil((box[2] - hx) / step) + 2, ny = Math.ceil((box[3] - hy) / step) + 2, all = part => { const Z = new Float32Array(nx * ny).fill(gr.lv.low);
  if (!flat) lay(hx - step / 2, hy - step / 2, step, nx, ny, s => { const { G, [part]: z } = s.land.gr, ox = G.x0 + s.at[0], oy = G.y0 + s.at[1], e = G.g * 0.01; return { box: [ox - e, oy - e, ox + (G.nx - 1) * G.g + e, oy + (G.ny - 1) * G.g + e], row: (j, y, a, b) => { const o = j * nx; if (G.g !== g) { for (let i = a; i <= b; i++) Z[o + i] = heightAt(G, z, hx + i * step - s.at[0], y - s.at[1]); return; } const from = Math.round((y - oy) / G.g) * G.nx, u = Math.round((hx - ox) / G.g); for (let i = a; i <= b; i++) Z[o + i] = z[from + u + i * thin]; } }; }); return Z; }, Z = all('Z'), H2 = gr.H ? all('H') : null;
  const share = {}; for (const s of list) for (const k in s.land.share) share[k] = (share[k] || 0) + s.land.share[k] / list.length;
  return { paint: { W, H, px, x0, y0, data, own: sure }, grid: { x0: hx, y0: hy, nx, ny, g: step, Z, H: H2 }, share, top: Math.max(...list.map(s => s.land.gr.top)), ex: gr.ex, bands: gr.bands, lo: gr.lo, hi: gr.hi };
}

/** A result with several tiles as if it were one piece, for a picture of it. */
export function joined(b) {
  if (!b.tiles) return b; const all = b.tiles.map(t => ({ ...t, lay: t.b.lay, land: t.b.land })), s = sheet(all), first = b.tiles[0].b, L = first.lay, sum3 = f => gathered(all, all.map(t => f(t.b) || [])), corners = all.flatMap(t => move(t.lay.outer, t.at));
  let n = 0, k = 0; for (const t of all) { n += t.land.tin.n; k += t.land.tin.tri.length; } const tin = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), tri: new Uint32Array(k) }; let i = 0, j = 0; for (const { land: { tin: t }, at } of all) { for (let q = 0; q < t.n; q++) { tin.x[i + q] = t.x[q] + at[0]; tin.y[i + q] = t.y[q] + at[1]; tin.z[i + q] = t.z[q]; } for (let q = 0; q < t.tri.length; q++) tin.tri[j + q] = t.tri[q] + i; i += t.n; j += t.tri.length; }
  const banks = sum3(q => q.land.banks && [{ role: 'low', ...q.land.banks }])[0] || null, resin = b.tiles.some(t => t.b.resin) ? { body: sum3(q => q.resin?.body), parts: sum3(q => q.resin?.parts) } : null;
  return { ...b, tiles: undefined, used: b.used, lay: { ...L, full: bounds(corners), outer: corners }, land: { ...first.land, tin, paint: s.paint, gr: { ...first.land.gr, G: s.grid, Z: s.grid.Z, H: s.grid.H, top: s.top }, share: s.share, walls: sum3(q => q.land.walls), banks }, route: sum3(q => q.route && [{ role: 'route', ...q.route }])[0] || null, city: b.tiles.some(t => t.b.city) ? { meshes: sum3(q => q.city?.meshes) } : null, resin };
}
