// Runs the steps in order and remembers each result, so changing a colour or a name does not rebuild the mountains.
// Used by the worker of the page and by the MCP server.
import { layout, outline } from './layout.js';
import { loadFont } from './text.js';
import { loadArea, ground, regions, settle, paint, drape, skirt, banks, landRoles, shares, levels, ID } from './scene.js';
import { terraced, cut, within } from './terrain.js';
import { cityPlan, cityBin, joinBins, joinMeshes, prismMeshes } from './city.js';
import { candidates, outlines, placeNames, suggested } from './names.js';
import { buildFrame } from './frame.js';
import { backText, backMeshes } from './back.js';
import { colorsOf, hasScale, readable, SIZES } from './design.js';
import { flagPrisms } from './flags.js';

/** What would leave nothing out: other letters, {font}, else the next bigger size, {size}, or null. The Rounded letters may be the smallest and still print, so they come first. */
async function roomier(d, readAsset) {
  const fits = async e => { const lay = layout(e); return !buildFrame(e, lay, await loadFont(e.frame.font, readAsset), levels(lay)).warnings.length; };
  for (const font of ['round', 'bib', 'sign', 'clear', 'slab']) if (font !== d.frame.font && await fits({ ...d, frame: { ...d.frame, font } })) return { font };
  for (const { mm } of SIZES) if (mm > d.size && await fits({ ...d, size: mm })) return { size: mm }; return null;
}

export class Builder {
  /** env: {K, decodeImage, readAsset, fine, paintSize} */
  constructor(env) { this.env = env; this.memo = new Map(); }
  async step(name, key, make) {
    const k = JSON.stringify(key), m = this.memo.get(name); if (m?.k === k) return m.v;
    const v = await make(); this.memo.set(name, { k, v }); return v;
  }
  /**
   * Builds the view of a design. `emit(name, value)` is called as soon as a part is ready:
   * 'layout', 'land', 'route', 'buildings', 'names', 'frame', 'info'.
   */
  async build(design, { emit = () => {}, progress = () => {}, signal } = {}) {
    const { env } = this, { K } = env, d = design, stop = () => { if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' }); };
    const shape = [d.shape, d.size, d.frame.style, d.detail, d.frame.style === 'none' ? d.back : 0, outline(d).border, outline(d).caption], where = [d.route?.lines, d.trim, d.area, d.zoom, d.turn];
    const lay = await this.step('layout', [shape, where], () => layout(d)), lv = levels(lay), font = await loadFont(d.frame.font, env.readAsset), nameFont = await loadFont('clear', env.readAsset);
    emit('layout', { outer: lay.outer, inner: lay.inner, box: lay.box, full: lay.full, center: lay.center, scale: lay.scale, width: lay.width, levels: lv, layer: lay.D.layer, shape: lay.shape });
    const frame = await this.step('frame', [shape, d.frame, d.title, d.subtitle, d.units, d.route && [d.route.km, d.route.climb, d.route.seconds, d.route.date, d.route.ele], hasScale(d) && lay.scale], async () => { const f = buildFrame(d, lay, font, lv); if (f.flag) f.prisms.push(...flagPrisms(K, f.flag, lay.D.patch, lv.rim - 0.2, lv.rim + lv.text)); f.meshes = prismMeshes(K, f.prisms.filter(p => !p.plate)); f.better = f.warnings.length ? await roomier(d, env.readAsset) : null; return f; });
    emit('frame', frame);
    const bare = d.frame.style === 'none', plain = ['city', 'line'].includes(d.style) ? 'ground' : 'low', back = await this.step('back', [shape, d.back, d.message, d.frame.font, plain], async () => { const l = { ...lay, back: d.back }, t = backText(d, l, lv, font, await loadFont('bib', env.readAsset)); return { ...t, meshes: backMeshes(K, l, lv, t, bare ? plain : 'frame') }; });
    emit('back', back); stop();
    const base = [shape, where, d.style, d.route ? 1 : 0];
    const area = await this.step('area', [base], () => { progress('Loading the map', 0); return loadArea(d, env, lay, v => progress('Loading the map', v), signal); }); stop();
    progress('Shaping the ground', 0.1);
    const reg = await this.step('regions', [base, d.show, d.routeWidth], () => regions(d, lay, area, K)); stop();
    const land = await this.step('land', [base, d.height, d.show, d.routeWidth, env.paintSize], async () => {
      const gr = ground(d, lay, area); stop(); settle(d, lay, gr, reg);
      const tin = gr.H ? terraced(cut(gr.G, gr.H, lay.inner), lv.low, gr.step) : cut(gr.G, gr.Z, lay.inner), pt = paint(d, lay, gr, reg, env.paintSize), roles = landRoles(d, gr.bands), from = lay.style === 'none' ? 0 : lv.rim - 0.4;
      return { gr, reg, tin, paint: pt, roles, walls: skirt(tin, from, gr.bands, roles), banks: reg.water?.length ? banks(gr, reg.water, lv.water) : null, share: shares(pt), waterDrop: lv.water };
    });
    emit('land', land); stop();
    const route = await this.step('route', [base, d.height, d.show, d.routeWidth], () => land.reg.route.length ? drape(K, land.gr, land.reg.route, lv.route, 0.5) : null);
    emit('route', route); stop();
    const list = await this.step('candidates', [base, d.names.lang, d.names.maker, d.names.own, d.names.text], () => candidates(d, lay, area, land.gr));
    const inks = readable(colorsOf(d)), names = await this.step('names', [base, d.height, d.show, d.routeWidth, d.names, inks.join(''), list.some(c => c.kind !== 'peak' && c.name.toLowerCase() === d.title.trim().toLowerCase())], () => { const items = placeNames(d, lay, land.gr, list, nameFont, d.style === 'city' ? reg.buildings : [], land.paint, inks); outlines(K, items, lay, colorsOf(d)); return { items, meshes: items.map(i => prismMeshes(K, i.parts)), list: list.map(c => ({ id: c.id, kind: c.kind, name: c.name, ele: c.ele, sub: c.sub, own: c.own, near: c.onRoute, fame: c.fame || 0, on: items.some(i => i.id === c.id), no: (c.own || d.names.on[c.id]) && !items.some(i => i.id === c.id) ? within(lay.inner, ...c.at) ? 'no room at this size' : 'outside this map' : '' })), suggested: suggested(d, lay) }; });
    emit('names', names); stop();
    let city = null;
    if (d.style === 'city') {
      progress('Raising the buildings', 0.05);
      const plates = names.items.filter(i => i.plate).map(i => ({ ring: i.plate, box: [Math.min(...i.plate.map(p => p[0])), Math.min(...i.plate.map(p => p[1])), Math.max(...i.plate.map(p => p[0])), Math.max(...i.plate.map(p => p[1]))] }));
      const plan = await this.step('cityPlan', [base, d.height, d.show, d.routeWidth], () => { this.bins = new Map(); return cityPlan(d, lay, land.gr, land.reg, K); }), bins = this.bins; stop();
      // only the blocks that a name plate stands on are built again when it moves
      const jobs = plan.bins.map((bin, i) => { const free = plates.filter(p => p.box[0] < bin.box[2] + 1 && p.box[2] > bin.box[0] - 1 && p.box[1] < bin.box[3] + 1 && p.box[3] > bin.box[1] - 1).map(p => [p.ring]), key = i + JSON.stringify(free); return { i, bin, free, key }; });
      city = await this.step('city', [base, d.height, d.show, d.routeWidth, plates.map(p => p.ring)], async () => {
        let n = jobs.filter(j => bins.has(j.key)).length; const left = jobs.filter(j => !bins.has(j.key)), first = !n, one = (j, v) => { bins.set(j.key, v); if (first && jobs.length > 8) emit('blocks', v.meshes); progress('Raising the buildings', ++n / jobs.length); };
        if (env.crew && left.length > 3) await env.crew(plan.ctx, left, one, signal); else for (const j of left) { const prisms = cityBin(K, plan.ctx, j.bin, j.free); one(j, { prisms, meshes: prismMeshes(K, prisms) }); if (n % 6 === 0) { await new Promise(r => setTimeout(r)); stop(); } }
        stop(); const all = jobs.map(j => bins.get(j.key)); return { ...joinBins(all.map(v => v.prisms)), meshes: joinMeshes(all.map(v => v.meshes)), scale: plan.ctx.e, count: plan.count, bins: jobs.length };
      });
    } else this.memo.delete('city');
    emit('buildings', city); progress('', 1);
    return { design: d, lay, lv, frame, back, area, land, route, names, city, ID };
  }
}
