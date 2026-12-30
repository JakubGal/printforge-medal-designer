// Runs the steps in order and remembers each result, so changing a colour or a name does not rebuild the mountains.
// Used by the worker of the page and by the MCP server.
import { layout, outline, isClose } from './layout.js';
import { PAUSE, wake as ask } from './data.js';
import { loadFont, printable, missing } from './text.js';
import { isEdged } from './border.js';
import { loadArea, ground, regions, bed, settle, paint, drape, skirt, banks, shares, levels, ID } from './scene.js';
import { terraced, cut, within } from './terrain.js';
import { cityPlan, cityBin, boxes, joinBins, joinMeshes, prismMeshes, buildingScale } from './city.js';
import { candidates, dig, outlines, placeNames, rim, suggested } from './names.js';
import { layoutsOf, toSeam, wider } from './tiles.js';
import { buildFrame, unseen } from './frame.js';
import { backText, backMeshes } from './back.js';
import { anyChosen, choiceKey, colorsOf, glued, hasScale, inResin, onOne, readable, sizesOf } from './design.js';
import { flagPrisms } from './flags.js';

/** Which 3D model a building wants: the building and what was chosen for it. */
export const keyOf = (q, fine = q.fine) => `${q.id}|${q.model || ''}|${fine?.toFixed(2) || ''}`;

/**
 * What would leave nothing out: other letters, {font}, else the next bigger size, {size}, or null. The Rounded letters may be the smallest and still print, so they come first. What fits on one size fits on
 * the bigger ones too, so not every size is tried. Every try is a whole frame, which takes its time when a name is long: pause() is waited for before each of them.
 */
export async function roomier(d, readAsset, lost = '', pause = () => {}) {
  const fits = async e => { await pause(); const font = await loadFont(e.frame.font, readAsset); let n = 0; for (const { design, lay } of layoutsOf(e)) { const f = buildFrame(design, lay, font, levels(lay)); n += f.missing.length; if (n > lost.length || f.warnings.some(w => w.text)) return false; } return true; };
  for (const font of ['round', 'bib', 'sign', 'clear', 'slab']) if (font !== d.frame.font && await fits({ ...d, frame: { ...d.frame, font } })) return { font };
  const more = sizesOf(d.shape).map(s => s.mm).filter(mm => mm > d.size); let a = 0, b = more.length; while (a < b) { const m = a + b >> 1; if (await fits({ ...d, size: more[m] })) b = m; else a = m + 1; } return more[b] ? { size: more[b] } : null;
}

let heard = 0;
/** Lets a newer design get a word in, which then stops this one. Not more often than anybody would notice, because every time takes a moment. */
export const breath = async signal => { if (performance.now() - heard > 16) { await new Promise(r => setTimeout(r)); heard = performance.now(); } if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' }); };

export class Builder {
  /** env: {K, decodeImage, readAsset, fine, paintSize, rough: for a very small picture, how many mm its shapes may be off; then no server is asked that takes its time} */
  constructor(env) { this.env = env; this.memo = new Map(); this.real = new Map(); this.wanted = []; this.flying = new Map(); this.late = null; }
  /** The building at a point of the finished map, in mm: {place}, see pickAt() in near.js. */
  async pick({ x, y }) { const { known } = this, lay = this.memo.get('layout')?.v; return { place: known && lay ? await (await import('./near.js')).pickAt(known, lay, x, y) : null }; }
  /** Real 3D models of a place: {found, more}. */
  async models({ place }) { try { return await (await import('./models.js')).lookAround(place); } catch { return { found: [], more: [] }; } }
  /** rest: before anything is made again a newer design gets a word in, so that nobody waits for a map that nobody wants any more. */
  async step(name, key, make) {
    const k = JSON.stringify(key), m = this.memo.get(name); if (m?.k === k) return m.v;
    await this.rest?.(); const v = await make(); this.memo.set(name, { k, v }); return v;
  }
  /**
   * Builds the view of a design. `emit(name, value)` is called as soon as a part is ready:
   * 'layout', 'land', 'route', 'buildings', 'names', 'frame', 'places'.
   * `first(result)`: called with a map that is good to look at while something is still on its way. again: somebody asks for it a second time, so nobody is left in peace because he did not answer before.
   */
  async build(design, o = {}) {
    const stopped = o.signal && new Promise((_, no) => o.signal.addEventListener('abort', () => no(Object.assign(new Error('stopped'), { name: 'AbortError' })), { once: true })), or = p => stopped ? Promise.race([p, stopped]) : p; stopped?.catch(() => {}); this.flying = new Map(); this.rest = () => breath(o.signal);
    if (o.again) await this.wake();
    // when the single houses let themselves be waited for, the map is there first without them
    let b = await this.once(design, o, o.first ? 2500 : 0).catch(e => { if (e.name !== 'Overtaken') throw e; return null; });
    if (this.late) { if (b) o.first(b); o.progress?.('Looking up the buildings', 0.5); await or(this.late); b = await this.once(design, o); }
    // real 3D models of landmarks take their time: they too come into it afterwards
    if (this.wanted.length && o.models !== false) { o.first?.(b); if (await this.look(this.wanted, o, or)) b = await this.once(design, o); o.progress?.('', 1); }
    // a text that was too long for its place: what would leave room for it is looked for at last, because the map is good without an answer
    const { frame } = b, m = this.memo.get('frame'); if (o.first && frame.warnings.length && frame.better === undefined) { o.first(b); o.progress?.('', 1); const better = await roomier(design, this.env.readAsset, frame.missing, () => breath(o.signal)); m.v = b.frame = { ...frame, better }; o.emit?.('frame', m.v); }
    return b;
  }
  /** Servers that did not answer are asked once more. */
  async wake() { ask(); if (this.second) this.second = 1; (await import('./osm.js')).wake?.(); for (const [k, e] of this.real) if (e.bad) this.real.delete(k); if (!this.memo.get('surface')?.v) this.memo.delete('surface'); }
  /** Asks for the real 3D models of these buildings: true when any of them came. or: waits for something unless the build is stopped. */
  async look(list, { progress, signal } = {}, or = p => p) {
    progress?.('Looking for real 3D models', 0.1); let n = 0, some = false; const { askModel } = await import('./stand.js');
    await or(Promise.all(list.map(async q => { const v = await this.model(q, askModel); if (v) some = true; if (!signal?.aborted) progress?.('Looking for real 3D models', ++n / list.length); }))); return some;
  }
  /** Whether its real 3D model has not been looked for yet, or in vain because the network was down. */
  due(q) { const e = this.real.get(keyOf(q)); return !e || e.v === undefined || !!e.bad && Date.now() - e.bad > 90000; }
  /** The real 3D model of a building, asked for once: the next build waits for the same answer. One that takes too long comes into the map with the next change. */
  model(q, ask) {
    const k = keyOf(q); let e = this.real.get(k); if (e && (e.v === undefined || !this.due(q))) return e.p; e = {}; const job = ask(q).then(v => e.v = v || null, () => { e.bad = Date.now(); return e.v = null; });
    let t; e.p = Promise.race([job, new Promise(r => { t = setTimeout(r, 25000, null); })]).then(v => { clearTimeout(t); return e.v = v || e.v || null; }); this.real.set(k, e); if (this.real.size > 40) this.real.delete(this.real.keys().next().value); return e.p;
  }
  /** What needs no map and is there at once: the layout and the frame with its texts. T: for one of several tiles, see side() in whole.js. */
  async rim(d, T = null, emit = () => {}) {
    const { env } = this, { K } = env, shape = [d.shape, d.size, d.frame.style, d.detail, d.detail === 'resin' ? d.resin.nozzle : 0, d.frame.style === 'none' ? d.back : 0, outline(d).border, outline(d).caption, outline(d).head, ...(T ? [T.form] : [])], where = T ? [T.where] : [d.route?.lines, d.trim, d.area, d.zoom, d.turn];
    const lay = await this.step('layout', [shape, where], () => { const l = T ? T.lay : layout(d); return env.rough ? { ...l, D: { ...l.D, rough: env.rough } } : l; }), font = await loadFont(d.frame.font, env.readAsset); lay.back = d.back; const lv = levels(lay); if (T) Object.assign(lay.tile, { after: T.after, tall: T.tall });
    emit('layout', { outer: lay.outer, inner: lay.inner, box: lay.box, full: lay.full, center: lay.center, scale: lay.scale, turn: d.turn, width: lay.width, levels: lv, layer: lay.F.layer, shape: lay.shape, resin: lay.D.parts ? { glue: glued(d) } : null });
    const frame = await this.step('frame', [shape, d.frame, d.title, d.subtitle, d.units, d.comma, d.route ? [d.route.km, d.route.climb, d.route.seconds, d.route.date, d.route.until, d.route.ele] : d.area?.center, hasScale(d) && lay.scale, unseen(d), onOne(d)], async () => { const f = buildFrame(d, lay, font, lv); if (f.flag) f.prisms.push(...flagPrisms(K, f.flag, lay.F.patch, lv.rim - 0.2, lv.rim + lv.text)); f.meshes = prismMeshes(K, f.prisms.filter(p => !p.plate)); f.other = f.missing && missing(await loadFont('clear', env.readAsset), f.missing).length < f.missing.length ? 'clear' : ''; return f; });
    emit('frame', frame); return { shape, where, lay, lv, font, frame };
  }
  /** The same with the back. */
  async shell(d, T = null, emit = () => {}) {
    const { shape, where, lay, lv, font, frame } = await this.rim(d, T, emit), { K, readAsset } = this.env;
    const bare = d.frame.style === 'none', plain = ['city', 'line'].includes(d.style) ? 'ground' : 'low', back = this.env.rough ? { meshes: bare ? [] : prismMeshes(K, frame.prisms.filter(p => p.plate).map(p => ({ ...p, from: 0 }))) } : await this.step('back', [shape, d.back, d.message, d.frame.font, plain], async () => { const l = { ...lay, back: d.back }, t = backText(d, l, lv, font, await loadFont('bib', readAsset)); return { ...t, meshes: backMeshes(K, l, lv, t, bare ? plain : 'frame') }; });
    emit('back', back); return { shape, where, lay, lv, frame, back, bare };
  }
  /** One pass over all steps. sketch: whether a new map is shown at once the way the map data gives it, see sketch.js. patience: after so many ms it goes on without the single houses; this.late is then the answer that everybody waits for, and the pass ends as soon as that is there. */
  async once(design, { emit = () => {}, progress = () => {}, signal, tile: T = null, sketch = false } = {}, patience = 0) {
    let came = false; this.late = null; const { env } = this, { K } = env, few = env.few || !!env.rough, d = design, stop = () => { if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' }); if (came) throw Object.assign(new Error('overtaken'), { name: 'Overtaken' }); };
    let last = performance.now(); const pause = async () => { if (performance.now() - last > 20) { await new Promise(r => setTimeout(r)); last = performance.now(); } stop(); };      // only between two tasks does a worker hear that nobody wants this map any more
    const share = (name, key, make) => { const k = name + JSON.stringify(key), p = this.flying.get(k) || this.step(name, key, make); this.flying.set(k, p); return p; };
    const { shape, where, lay, lv, frame, back, bare } = await this.shell(d, T, emit), resin = lay.D.parts ? await import('./resin.js') : null, nameFont = await loadFont('clear', env.readAsset); stop();
    // of several tiles each one also follows what all of them have in common (T.whole, T.tall, T.forest) and what the neighbours before it show already (T.brooks, T.houses, T.said)
    const from = [shape, where, d.style, d.route ? 1 : 0, d.border, isEdged(d)], base = T ? [...from, T.brooks] : from, room = T ? wider(lay) : lay, own = resin ? [inResin(d), d.resin.gap, glued(d)] : 0, city = d.style === 'city', chosen = anyChosen(d), close = isClose(d, lay);
    // Close up, every house is built on its own, and so are buildings that stand out: those need more than the map tiles know. It is asked for at once, while the map itself is on its way.
    const R = resin || close || chosen ? resin || await import('./resin.js') : null, M = R && await import('./stand.js'), N = R && await import('./near.js'), all = !!R?.wantsHouses(d, T ? { ...lay, box: lay.tile.like } : lay) && (!!resin || close), silent = p => p.catch(e => { if (signal?.aborted) throw e; return null; });
    const asked = all ? share('raw', [shape, where], () => silent(R.askHouses(room, { signal, known: !!env.rough, on: v => progress('Looking up the buildings', v) }))) : chosen ? share('raw', [shape, where, d.marks.map(m => [m.id, m.at]), d.tour.on && d.tour.off], () => silent(T?.sights ? T.sights().then(v => M.forTile(v, lay)) : M.askWide(d, lay, { signal, known: !!env.rough }))) : null; asked?.catch(() => {});
    // how high the houses really are, where a country publishes it; without an answer in time the floors on the map have to do
    const scan = all && lay.width <= 2500 ? share('surface', [shape, where], () => silent(N.askHeights(room, { signal, known: !!env.rough }))) : null; scan?.catch(() => {});
    // of a tile that was built before, the map data is only loaded again (it is quick) when a step needs it
    const load = () => this.step('area', [from], async () => { progress('Loading the map', 0); const a = await loadArea(d, env, lay, v => progress('Loading the map', v), signal); this.second = a.dem?.second || 0; return a; }), sure = JSON.stringify(from); if (this.second && Date.now() - this.second > PAUSE) { this.memo.delete('area'); this.sure = null; } if (!T || this.sure !== sure) { await load(); this.sure = sure; } const whole = T ? await T.whole : null, high = [d.height, ...(T ? [whole?.key, T.tall?.e] : []), ...(this.second ? ['second'] : [])]; stop();
    let early = null; if (sketch && !T && this.sketched !== sure && this.landed !== sure && !(resin && this.sketched)) { progress('Shaping the ground', 0.05); early = (await import('./sketch.js')).sketch(d, lay, await load(), K, env.paintSize); emit('land', early.land); emit('route', early.route); emit('buildings', early.city); await new Promise(r => setTimeout(r)); stop(); } this.sketched = sure;
    const answer = async most => { const v = await (most ? Promise.race([asked, new Promise(r => { setTimeout(r, most, this).unref?.(); })]) : asked); if (v === this) { const on = () => { came = true; }; this.late = asked; asked.then(on, on); return null; } if (!v || v.stopgap || v.silent) this.memo.delete('raw'); told = v ? v.from || (v.silent ? 0.5 : 1) : 0; stop(); return v; }; let raw = null, told = 0, detail = null; if (close && all || chosen) { progress('Looking up the buildings', 0.4); raw = await answer(patience); }
    progress('Shaping the ground', 0.1);
    const yard = close && raw && N ? N.groundOf(raw, room) : null, reg = await this.step('regions', [base, d.show, d.routeWidth, yard ? told : 0], async () => regions(d, lay, await load(), K, yard)); await pause();
    let seen = null; const inform = async () => { seen = raw && scan ? await scan : null; stop(); return this.step('detail', [base, d.show.buildings, told, seen ? 1 : 0], async () => { const v = N.measured(R.cityDetail(d, room, reg, raw), seen, lay); if (v.real) await M.castles(room, v.places, v.buildings); return v; }); }, agree = () => { if (T && city && !lay.tile.tall) lay.tile.tall = buildingScale(all ? detail.buildings : reg.buildings || [], lay, d); }; if (all && (close || chosen)) detail = await inform(); if (detail || !all) agree();
    // the buildings that stand out: where they are and how big, then the ground gets level under those that grew
    const places = (all ? detail?.places : raw?.places) || [], gone = chosen ? M.hidden(d, lay, places, detail) : [], real = q => d.show.models && (env.rough ? [...this.real].find(([k, e]) => e.v && k.startsWith(keyOf(q, null)))?.[1] : this.real.get(keyOf(q, M.grain(q, lay))))?.v || null, first = chosen ? M.choose(d, lay, places, detail) : [];
    const big = all && detail?.real && d.show.models ? M.biggest(lay, places, new Set([...first, ...gone].flatMap(q => [...q.kin]))) : [], extra = big.filter(real), out = first.length || extra.length ? await this.step('stands', [base, d.show, d.routeWidth, choiceKey(d), told, extra.map(q => q.id)], () => { const list = [...first, ...extra]; return { all: list, list: M.arrange(K, lay, list, reg) }; }) : null;
    const stands = (out?.list || []).map(q => ({ ...q, real: d.show.models && M.showsModel(q, lay) ? real(q) : null })), level = stands.filter(q => q.f > 1.02 || q.dx || q.dy || q.real && !(q.real.soil?.length > 4)).map(q => q.full || q.foot); this.wanted = !d.show.models || env.rough ? [] : [...stands.filter(q => M.showsModel(q, lay)), ...big].map(q => ({ ...q, fine: M.grain(q, lay) })).filter((q, i, l) => this.due(q) && l.findIndex(o => o.id === q.id) === i).map(q => { const own = all && detail?.real ? detail.buildings.filter(b => q.kin.has(b.of ?? b.id)) : []; return { ...q, parts: own.length, outlines: own.map(b => b.rings.map(r => r.map(p => lay.placement.toLonLat(p[0], p[1])))), drawn: own.map(({ h, min, roof }) => ({ h, min, roof })) }; });
    const laid = [level, close && seen ? 1 : 0, yard ? told : 0], soil = [base, high, d.show, d.routeWidth, env.paintSize, own && own[0], laid, ...(T ? [String(T.forest)] : [])], skin = gr => {
      const tin = gr.H ? terraced(cut(gr.G, gr.H, lay.inner), lv.low, gr.step) : cut(gr.G, gr.Z, lay.inner), pt = paint(d, lay, gr, reg, env.paintSize, T?.forest), { roles } = gr, foot = lay.style === 'none' ? 0 : lv.rim - 0.4;
      return { gr, reg, tin, paint: pt, roles, walls: skirt(tin, foot, gr.bands, roles), banks: reg.water?.length ? banks(gr, reg.water, lv.water) : null, share: shares(pt), waterDrop: lv.water };
    };
    let land = await this.step('land', soil, async () => { const gr = early && !(close && seen) ? early.gr : ground(d, lay, await load(), close ? seen : null, whole); stop(); settle(d, lay, gr, reg, level, whole); resin?.roughen(d, lay, gr, reg); return skin(gr); }), route = null; this.landed = sure; await pause();
    const show = async (shelves = 0) => { emit('land', land); stop(); route = await this.step('route', [base, high, d.show, d.routeWidth, laid, shelves], () => land.reg.route.length ? drape(K, land.gr, land.reg.route, lv.route, 0.5) : null); emit('route', route); stop(); }; if (city) await show();
    const tags = M ? M.labels(stands, lay) : []; let list = await this.step('candidates', [base, d.names.lang, d.names.maker, d.names.own, d.names.text, d.names.like, tags], async () => candidates(d, lay, await load(), land.gr, tags));
    const twice = T ? list.filter(c => !c.own && (T.said.has(c.id) || c.kind !== 'peak' && c.name.toLowerCase() === T.title)).map(c => c.id) : []; if (twice.length) list = list.filter(c => !twice.includes(c.id));      // a river over several tiles says its name once
    const houses = close && detail?.real, inks = readable(colorsOf(d)), names = await this.step('names', [base, high, d.show, d.routeWidth, d.names, d.units, own, laid, inks.join(''), ['names', 'frame'].map(r => rim(colorsOf(d), r)), list.some(c => c.kind !== 'peak' && c.name.toLowerCase() === d.title.trim().toLowerCase()), tags, stands.map(q => q.box), houses && told, ...(T ? [twice, String(T.forest)] : [])], () => { const items = placeNames(d, lay, land.gr, list, nameFont, !city ? [] : houses ? detail.buildings : reg.buildings || [], land.paint, inks, { feet: stands.map(q => q.box), high: stands.map(q => (q.h || 0) * lay.scale * q.f), places: houses ? detail.places : undefined, deck: reg.deck }); outlines(K, items, lay, colorsOf(d)); const signs = resin && glued(d).includes('names'), cast = i => resin ? i.parts.map(p => i.plate && signs && !p.ink ? p : { ...p, role: 'resin' }) : i.parts; return { items, meshes: items.map(i => { const c = cast(i), s = c.filter(p => p.stay); return [...prismMeshes(K, c.filter(p => !p.stay)), ...(s.length ? prismMeshes(K, s).map(m => ({ ...m, stay: true })) : [])]; }), list: list.map(c => ({ id: c.id, kind: c.kind, name: c.name, ele: c.ele, sub: c.sub, own: c.own, stand: c.stand, near: c.onRoute, fame: c.fame || 0, on: items.some(i => i.id === c.id && i.cap), no: (c.own || c.stand || d.names.on[c.id]) && !items.some(i => i.id === c.id) ? !within(lay.inner, ...c.at) ? 'outside this map' : printable(nameFont, c.name).trim() ? 'no room at this size' : 'these letters cannot be printed' : '' })), suggested: suggested(d, lay, tags.length), count: d.names.count, short: items.short || '', auto: items.auto, self: items.self, places: items.places, empty: items.empty }; });
    // on a slope the ground makes room for a name: a small level shelf
    const l = city ? [] : names.items.flatMap(i => i.shelf || []); if (!city) { if (l.length) land = await this.step('shelves', [soil, l], () => skin(bed(d, dig(land.gr, l, T && toSeam(lay)), reg, land.gr.Z))); else this.memo.delete('shelves'); await show(l); }
    emit('names', names); await pause(); if (this.late && resin) return null;      // its body takes longer than any answer
    let built = null, solid = null, homes = null; const tell = v => progress('Raising the buildings', v), plates = names.items.filter(i => i.plate).map(i => [i.plate]);
    if (resin && city) { if (all && !raw) { progress('Looking up the buildings', 0.5); raw = await answer(); } detail ||= await inform(); agree(); }
    // those that stand out are raised first, because all others keep clear of them
    const apart = stands.filter(q => !all || q.f > 1.02 || q.dx || q.dy || q.color || q.real), who = q => [q.id, q.on, q.f, q.dx, q.dy, q.color, q.roof, [...q.kin].join()], free = resin ? d.resin.gap * 2 + 0.4 : lay.D.id === 'fine' ? 0.2 : 0.3, raised = !apart.length ? [] : await this.step('raised', [base, high, d.show, d.routeWidth, own, laid, apart.map(q => [...who(q), q.real?.found.key]), told, l], async () => {
      const cut = reg.route?.length ? K.sync(() => K.section(reg.route).offset(free, 'Round', 2, 12).toPolygons()) : [], e = city ? buildingScale(all ? detail.buildings : reg.buildings || [], lay, d).e : 1, foot = lay.style === 'none' ? 0 : lv.rim, done = [];
      for (const q of apart) {
        const how = resin ? q.color ? { least: N.LEAST[lay.F.id], floor: lo => Math.max(lv.dig, lo - 1), roles: ['mark'] } : { floor: lo => lo - 0.3, roles: ['resin'] } : city ? { ...N.forNozzle(K, lay.D, lv, !q.color ? ['wall', 'roof'] : q.roof ? ['wall', 'mark'] : ['mark']) } : { least: N.LEAST[lay.D.id], floor: lo => Math.max(foot + 0.4, lo - 0.6), roles: [q.color ? 'mark' : 'names'] };
        const one = await M.raiseOne(K, d, lay, land.gr, q, { ...how, ...how.cut && { roles: how.cut.roles(), skin: how.cut.skin, layer: how.cut.layer }, raise: R.raise, e, few, raw: all ? null : raw?.raw, all: detail?.buildings, cut }); if (one && q.roof && !one.meshes.some(m => m.role === 'mark')) one.meshes = one.meshes.map(m => ({ ...m, role: 'mark' }));      // a ruin or a tower without a roof is marked as a whole
        if (one) done.push(one); await pause();
      } return done;
    });
    const mine = [...raised, ...gone], without = mine.flatMap(q => [...q.kin]), key = [base, high, d.show, told, laid], look = [raised.map(q => [...who(q), q.found?.key]), gone.map(q => q.id), l];
    if (all || resin && city) {      // every house on its own: with its windows in resin, or as fine as a nozzle can print it
      tell(0.05); homes = detail.real || resin ? await this.step('homes', [key, resin ? 0 : lay.D.id], () => R.raise(d, lay, land.gr, detail, { few, on: v => tell(0.05 + v * 0.95), pause, blocks: m => emit('blocks', m), ...(resin ? {} : N.forNozzle(K, lay.D, lv)) })) : null; stop();
    }
    if (resin) {      // then the pockets for the coloured parts
      await pause(); solid = await this.step('resin', [key, d.routeWidth, own, look, names.items.map(i => [i.id, i.text, i.x, i.y, i.w, i.plate, i.parts.map(p => [p.role, p.from, p.to])]), bare && [d.back, d.message, d.frame.font]], () => R.resinBody(K, d, { lay, lv, land, names, back, stands: raised, without, yard }, homes, detail, progress));
      this.memo.delete('city');
    } else if (homes) built = await this.step('city', [key, d.routeWidth, look, plates], () => N.nearCity(K, { lay, lv, land, names, stands: raised, without, ground: yard, trees: d.show.forest === false ? [] : detail.trees }, homes));
    else if (city && env.rough) built = await this.step('city', [key, d.routeWidth, look, plates], () => {
      const all = land.reg.buildings || [], list = mine.length ? M.without(all, mine) : all, more = N ? N.standSolids(raised) : [], v = boxes(K, d, lay, land.gr, list, [...(reg.route || []), ...plates.flat(), ...raised.flatMap(q => q.full || q.foot)], reg.mainRoad || []);
      return { prisms: [], solids: more, under: raised.flatMap(q => q.foot), top: Math.max(v.top, ...more.map(m => m.to)), meshes: joinMeshes([v.meshes, more]), scale: 1, count: list.length, bins: 0 };
    }); else if (city) {
      progress('Raising the buildings', 0.05);
      const clear = [...plates, ...(raised.length ? K.sync(() => raised.map(q => K.section(q.full || q.foot).offset(lay.D.gap, 'Round', 2, 12).toPolygons())) : [])].map(rs => { const l = rs.flat(); return { rs, box: [Math.min(...l.map(p => p[0])), Math.min(...l.map(p => p[1])), Math.max(...l.map(p => p[0])), Math.max(...l.map(p => p[1]))] }; });
      const plan = await this.step('cityPlan', [base, high, d.show, d.routeWidth, level, without, ...(T ? [T.houses] : [])], () => { this.bins = new Map(); return cityPlan(d, lay, land.gr, mine.length ? { ...land.reg, buildings: M.without(land.reg.buildings || [], mine) } : land.reg, K); }), bins = this.bins; await pause();
      // only the blocks that a name plate stands on are built again when it moves
      const jobs = plan.bins.map((bin, i) => { const free = clear.filter(p => p.box[0] < bin.box[2] + 1 && p.box[2] > bin.box[0] - 1 && p.box[1] < bin.box[3] + 1 && p.box[3] > bin.box[1] - 1).map(p => p.rs), key = i + JSON.stringify(free); return { i, bin, free, key }; });
      built = await this.step('city', [base, high, d.show, d.routeWidth, level, look, clear.map(p => p.rs), ...(T ? [T.houses] : [])], async () => {
        let n = jobs.filter(j => bins.has(j.key)).length; const left = jobs.filter(j => !bins.has(j.key)), first = !n, one = (j, v) => { bins.set(j.key, v); if (first && jobs.length > 8) emit('blocks', v.meshes); progress('Raising the buildings', ++n / jobs.length); };
        if (env.crew && left.length > 3) await env.crew(plan.ctx, left, one, signal); else for (const j of left) { const prisms = cityBin(K, plan.ctx, j.bin, j.free); one(j, { prisms, meshes: prismMeshes(K, prisms) }); if (n % 6 === 0) { await new Promise(r => setTimeout(r)); stop(); } }
        stop(); const all = jobs.map(j => bins.get(j.key)), more = N ? N.standSolids(raised) : [], r = joinBins(all.map(v => v.prisms)); return { ...r, solids: [...r.solids, ...more], under: raised.flatMap(q => q.foot), top: Math.max(r.top, ...more.map(m => m.to)), meshes: joinMeshes([...all.map(v => v.meshes), more]), scale: plan.ctx.e, count: plan.count, bins: jobs.length };
      });
    } else if (raised.length) built = await this.step('city', [key, d.routeWidth, look], () => { const more = N.standSolids(raised); return { prisms: [], solids: more, under: raised.flatMap(q => q.foot), top: Math.max(...more.map(m => m.to)), meshes: joinMeshes([more]), scale: 1, count: raised.length, bins: 0 }; });
    else this.memo.delete('city');
    if (!all && !resin) for (const k of ['detail', 'homes']) this.memo.delete(k); if (!scan) this.memo.delete('surface'); if (!resin) this.memo.delete('resin'); if (!asked) this.memo.delete('raw'); if (!stands.length) for (const k of ['stands', 'raised']) this.memo.delete(k);
    emit('resin', solid); emit('buildings', built); progress('', 1); const known = { near: all && !!detail?.real, silent: !all && !!raw?.silent, places: all && detail?.places || places, all: out?.all || [], stands: stands.map(q => raised.find(r => r.id === q.id) || q), raised, gone, detail };
    if (N && !this.late) emit('places', N.tellPlaces(known)); else if (!N) emit('places', { near: false, list: [] });
    this.known = known; return { tall: T && city ? lay.tile.tall : null, near: T && city && !all ? this.memo.get('cityPlan')?.v.near : null, design: d, lay, lv, frame, back, land, route, names, city: built, resin: solid, homes: resin && homes, stands: raised, credits: [...new Set(raised.map(q => q.found?.credit).filter(Boolean))], measured: all && detail?.measured || (land.gr.surveyed && seen ? { n: 0, source: seen.source, credit: seen.credit } : null), silent: known.silent, real: !all || this.late ? null : detail?.real ? !raw?.stopgap || !close || 'partly' : false, late: !!this.late, coarse: !!this.second, font: nameFont, ID };
  }
}
