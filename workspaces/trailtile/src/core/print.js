// The print file: one closed solid per colour, cut so that they fit together without gaps or overlaps.
import { between, heightAt } from './terrain.js';
import { plates as cutPlates, onPlates } from './scene.js';

import { colourPlan } from './picture.js';
import { cutBack } from './back.js';
import { partOf } from './border.js';
import { zipSync, strToU8 } from '../../vendor/fflate.js';

const TOP = 400;

/** Solids of a built design: [{role, slot, color, name, pos, tri, volume}] in mm, lying on z = 0. */
export function solids(design, b, K, progress = () => {}) {
  const { lay, lv, land, names, frame, city } = b, { gr, reg, tin } = land, D = lay.D, { G, Z } = gr, plan = colourPlan(design, b), out = new Map();
  return K.sync(() => {
    const S = rs => K.section(rs || []), none = S([]), put = (role, m) => { if (!m || m.isEmpty()) return; if (!out.has(role)) out.set(role, []); out.get(role).push(m); };
    // Upright pieces of one colour that only touch are kept as separate closed shells: slicers join them, and it saves minutes.
    const shells = new Map(), shell = (role, m) => { if (!m || m.isEmpty()) return; if (!shells.has(role)) shells.set(role, []); shells.get(role).push(K.mesh(m)); };
    const prism = (rs, a, c) => S(rs).extrude(c - a).translate([0, 0, a]), step = design.style === 'city' ? 2.2 : Math.max(0.5, D.grid), from = lay.style === 'none' ? 0 : lv.rim;
    /** A region from a surface below the ground up to `up` above the ground, or (up = null) far above everything. */
    const stack = gr.H ? cutPlates(K, gr, S([lay.inner])) : null, sheet = (cs, down, up) => { if (cs.isEmpty()) return null; if (stack) return onPlates(K, stack, cs, z => foot(z - down, up === null), up, TOP); let m = cs.extrude(1); if (!gr.flat) m = m.refineToLength(step); return m.warpBatch((v, n) => { for (let i = 0; i < n; i++) { const o = i * 3; v[o + 2] = v[o + 2] > 0.5 ? (up === null ? TOP : heightAt(G, Z, v[o], v[o + 1]) + up) : foot(heightAt(G, Z, v[o], v[o + 1]) - down, up === null); } }); };
    // where the ground is thin, a colour goes right down to the plate below
    const foot = (z, cutter) => z < from + 0.25 ? (cutter ? from - 1 : from) : z;

    // 1. what lies on the ground, from the most important down; every spot belongs to one of them only
    progress('Cutting the colours apart', 0.05);
    const parts = names.items.flatMap(i => i.parts), letters = S(parts.filter(p => p.ink).flatMap(p => p.rings)), plates = S(names.items.filter(i => i.plate).map(i => i.plate)), window = S([lay.inner]);
    let used = plates.isEmpty() ? letters : letters.add(plates); const claim = rs => { let c = S(rs); if (c.isEmpty()) return none; c = c.intersect(window); if (!used.isEmpty()) c = c.subtract(used); c = c.simplify(0.015); used = used.isEmpty() ? c : used.add(c); return c; };
    const route = claim(reg.route), prisms = city?.prisms || [];
    const solidOnes = city?.solids || [], town = design.style === 'city', under = [...prisms.filter(p => p.role === 'wall').flatMap(p => p.rings), ...(city?.under || [])], blocks = under.length ? claim(under) : none;
    const skin = [['route', route, lv.route]], add = (role, rs, up = 0) => { const c = claim(rs); if (!c.isEmpty()) skin.push([role, c, up]); };
    if (reg.deck?.length) { if (reg.bridge?.length) add('road', reg.bridge); if (reg.track?.length) add('flat', reg.track); add(gr.roles[0], reg.deck); }      // a bridge is ground that lies over the water
    add('water', reg.water, -lv.water); add('stream', reg.stream); add('road', reg.road); add('flat', reg.rail); add('green', reg.green);
    const split = gr.forestSplit ?? Infinity; add('forest', reg.forest); add('peak', reg.ice);

    // 2. the ground itself, with room for all of that
    progress('Building the ground', 0.15);
    const { roles } = gr, upright = p => { const m = S(p.rings).extrude(1), to = p.to; return m.warpBatch((v, n) => { for (let i = 0; i < n; i++) { const o = i * 3; v[o + 2] = v[o + 2] > 0.5 ? to : foot(heightAt(G, Z, v[o], v[o + 1]) - deep - 0.05); } }); }, deep = lv.skin + lv.water;
    if (town) {
      // A city stands on smooth ground, so everything on it (the bare ground too) is a layer of its own on one common base.
      const g = between(tin, from, i => Math.max(from + 0.05, tin.z[i] - deep)); shells.set(roles[0], [{ pos: g.verts, tri: g.tris }]);
      let bare = window.subtract(used); if (!blocks.isEmpty()) bare = bare.subtract(blocks); shell(roles[0], sheet(bare.simplify(0.01), deep + 0.05, 0)); progress('Laying the colours', 0.4);
      for (const [role, c, up] of skin) shell(role, sheet(c, deep + 0.05, up));
      progress('Raising the buildings', 0.6);
      for (const p of prisms) shell(p.role, p.role === 'wall' ? upright(p) : prism(p.rings, p.from, p.to));
      // houses that were raised one by one reach down to the common base; where a tower stands in a roof, the spot belongs to the tower
      const down = m => { if (m.base == null) return m; const v = m.pos.slice(); for (let i = 2; i < v.length; i += 3) if (v[i] < m.base + 1e-3) v[i] = foot(heightAt(G, Z, v[i - 2], v[i - 1]) - deep - 0.05); return { pos: v, tri: m.tri }; }, whole = l => K.Manifold.union(l.map(m => { const q = down(m); return K.solid(q.pos, q.tri); }));
      let taken = null; for (const role of ['mark', 'wall', 'roof', 'flat']) { const l = solidOnes.filter(m => m.role === role); if (!l.length) continue; let m = whole(l); if (taken) m = m.subtract(taken); taken = taken ? taken.add(m) : m; shell(role, m); } for (const role of ['green', 'ground']) { const l = solidOnes.filter(m => m.role === role); if (l.length) shell(role, whole(l)); }
      for (const p of parts) shell(p.role, p.onSign ? prism(p.rings, p.onSign, p.to) : upright(p));
    } else {
      let base; if (stack) base = K.Manifold.union(stack.map((p, k) => { const z = k ? stack[k - 1].z - 0.1 : from; return p.all.extrude(p.z - z).translate([0, 0, z]); })); else { const g = between(tin, from, i => tin.z[i]); base = K.solid(g.verts, g.tris); } const cutters = [];
      const flush = skin.filter(s => s[2] === 0 || s[0] === 'route').map(s => s[1]); if (flush.length) cutters.push(sheet(K.CrossSection.union(flush), lv.skin, null));
      const wet = skin.find(s => s[0] === 'water'); if (wet) cutters.push(sheet(wet[1], lv.skin + lv.water, null));
      for (const p of parts) if (!p.onSign) cutters.push(prism(p.rings, Math.max(from + 0.4, p.from), TOP)); for (const q of b.stands || []) cutters.push(prism(q.foot, q.floor, TOP));
      const list = cutters.filter(Boolean); progress('Building the ground', 0.3); if (list.length) base = base.subtract(K.Manifold.union(list));
      // 3. the thin coloured layers on top of it
      progress('Laying the colours', 0.5);
      for (const [role, c, up] of skin) { const body = sheet(c, lv.skin - Math.min(0, up), up); if (role === 'forest' && split < Infinity) { const [hi, lo] = body.splitByPlane([0, 0, 1], split); put('forest2', hi); put('forest', lo); } else put(role, body); }
      // 4. land colours change at whole layers
      progress('Laying the colours', 0.65);
      let rest = base; for (let k = roles.length - 1; k > 0; k--) { const [hi, lo] = rest.splitByPlane([0, 0, 1], gr.bands[k - 1]); put(roles[k], hi); rest = lo; } put(roles[0], rest);
      for (const p of parts) shell(p.role, prism(p.rings, p.onSign || Math.max(from + 0.4, p.from), p.to)); for (const m of solidOnes) shell(m.role, K.solid(m.pos, m.tri));
    }
    // 5. the frame
    progress('Adding the frame', 0.75); const holed = m => cutBack(K, { ...lay, back: design.back }, lv, m, b.back);
    for (const p of frame.prisms) if (p.plate) put(p.role, holed(prism(p.rings, 0, p.to))); else shell(p.role, prism(p.rings, lv.rim, p.to));
    if (lay.style === 'none') { const r = roles[0], l = out.get(r); if (l) l[0] = holed(l[0]); else { const s = shells.get(r), m = s.shift(); put(r, holed(K.solid(m.pos, m.tri))); } }

    progress('Checking the solids', 0.85);
    const res = []; for (const role of new Set([...out.keys(), ...shells.keys()])) {
      const l = out.get(role) || [], ms = (shells.get(role) || []).slice(), f = plan.at[role]; if (l.length) { const m = l.length > 1 ? K.Manifold.union(l) : l[0], q = m.simplify(0.008); ms.push(K.mesh(q.isEmpty() ? m : q)); }
      const e = join(ms); for (let i = 2; i < e.pos.length; i += 3) if (Math.abs(e.pos[i]) < 0.02) e.pos[i] = 0; if (e.tri.length) res.push({ role, name: partOf(design, role), slot: f?.slot || 1, color: f?.color || '#888888', filament: f?.name || '', ...e, volume: volume(e) });
    }
    res.sort((a, c) => a.slot - c.slot); return { parts: res, plan };
  });
}

export function join(ms) { let a = 0, b = 0; for (const m of ms) { a += m.pos.length; b += m.tri.length; } const pos = new Float32Array(a), tri = new Uint32Array(b); let i = 0, j = 0; for (const m of ms) { pos.set(m.pos, i); const o = i / 3; for (let q = 0; q < m.tri.length; q++) tri[j + q] = m.tri[q] + o; i += m.pos.length; j += m.tri.length; } return { pos, tri }; }
/** The same for meshes with marked corners ({pos, tri, deep}). */
export function joinMarked(ms) { const e = join(ms); if (ms.some(m => m.deep)) { e.deep = new Uint8Array(e.pos.length / 3); let o = 0; for (const m of ms) { if (m.deep) e.deep.set(m.deep, o); o += m.pos.length / 3; } } return e; }
export function volume({ pos: p, tri }) { let v = 0; for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); } return v / 6; }

// ------------------------------------------------------------------ files
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/**
 * A 3MF project: one object made of named, coloured parts. Bambu Studio and OrcaSlicer read each part's filament from
 * model_settings.config; other slicers use the standard colours. at, turn: where its middle lies on the print plate and how it is turned, see lying() in printers.js.
 */
export function to3mf(parts, plan, { title = 'Map', layer = 0.2, at = [128, 128], turn = 0, credits = [] } = {}) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) { if (p.pos[i] < x0) x0 = p.pos[i]; if (p.pos[i] > x1) x1 = p.pos[i]; if (p.pos[i + 1] < y0) y0 = p.pos[i + 1]; if (p.pos[i + 1] > y1) y1 = p.pos[i + 1]; }
  const chunks = []; let buf = []; let n = 0; const w = s => { buf.push(s); n += s.length; if (n > 1 << 20) { chunks.push(strToU8(buf.join(''))); buf = []; n = 0; } };
  const f = v => { const s = (Math.round(v * 1e4) / 1e4).toString(); return s; };
  w('<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n');
  w(`<metadata name="Title">${esc(title)}</metadata>\n<metadata name="Application">Trailtile</metadata>\n<metadata name="Copyright">${esc(['Map \u00a9 OpenMapTiles \u00a9 OpenStreetMap contributors, Overture Maps Foundation', ...credits || []].join('; '))}</metadata>\n<resources>\n<basematerials id="900">`);
  for (const g of plan.groups) w(`<base name="${esc(g.name)}" displaycolor="${g.color.toUpperCase()}FF"/>`); w('</basematerials>\n');
  parts.forEach((p, i) => {
    w(`<object id="${i + 1}" name="${esc(p.name)}" type="model" pid="900" pindex="${p.slot - 1}"><mesh><vertices>\n`);
    for (let k = 0; k < p.pos.length; k += 3) w(`<vertex x="${f(p.pos[k])}" y="${f(p.pos[k + 1])}" z="${f(p.pos[k + 2])}"/>\n`); w('</vertices><triangles>\n');
    for (let k = 0; k < p.tri.length; k += 3) w(`<triangle v1="${p.tri[k]}" v2="${p.tri[k + 1]}" v3="${p.tri[k + 2]}"/>\n`); w('</triangles></mesh></object>\n');
  });
  const id = parts.length + 1; w(`<object id="${id}" name="${esc(title)}" type="model"><components>\n`); parts.forEach((_, i) => w(`<component objectid="${i + 1}"/>\n`));
  const c = Math.round(Math.cos(turn * Math.PI / 180) * 1e7) / 1e7, s = Math.round(Math.sin(turn * Math.PI / 180) * 1e7) / 1e7, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  w(`</components></object>\n</resources>\n<build><item objectid="${id}" transform="${c} ${s} 0 ${s ? -s : 0} ${c} 0 0 0 1 ${f(at[0] - mx * c + my * s)} ${f(at[1] - mx * s - my * c)} 0"/></build>\n</model>\n`);
  chunks.push(strToU8(buf.join(''))); let size = 0; for (const c of chunks) size += c.length; const model = new Uint8Array(size); let o = 0; for (const c of chunks) { model.set(c, o); o += c.length; }
  const cfg = ['<?xml version="1.0" encoding="UTF-8"?>', '<config>', `  <object id="${id}">`, `    <metadata key="name" value="${esc(title)}"/>`, '    <metadata key="extruder" value="1"/>', `    <metadata key="layer_height" value="${layer}"/>`];
  parts.forEach((p, i) => cfg.push(`    <part id="${i + 1}" subtype="normal_part">`, `      <metadata key="name" value="${esc(p.name)} (${esc(p.filament)})"/>`, `      <metadata key="extruder" value="${p.slot}"/>`, '    </part>')); cfg.push('  </object>', '</config>', '');
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
    '3D/3dmodel.model': [model, { level: 6 }], 'Metadata/model_settings.config': strToU8(cfg.join('\n')),
  });
}

/** Binary STL of several parts together. */
export function toStl(list) {
  let n = 0; for (const p of list) n += p.tri.length / 3; const buf = new ArrayBuffer(84 + n * 50), v = new DataView(buf); v.setUint32(80, n, true); let o = 84;
  for (const { pos, tri } of list) for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    for (const q of [nx / l, ny / l, nz / l, pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2]]) { v.setFloat32(o, q, true); o += 4; } o += 2;
  }
  return new Uint8Array(buf);
}
/** One STL per filament, zipped, for slicers that do not read colours from 3MF. */
export function toStlZip(parts, plan, readme, name = 'READ ME') {
  const files = { [`${name}.txt`]: strToU8(readme) }, safe = s => s.normalize('NFKD').replace(/[^\w -]/g, ''); for (const g of plan.groups) { const l = parts.filter(p => p.slot === g.slot); if (l.length) files[`${g.slot} ${safe(g.name)}.stl`] = [toStl(l), { level: 4 }]; }
  return zipSync(files);
}

/** How thick a piece is where its feet hold it. Without a frame that is the land at its lower edge, with all that stands there. */
function atFeet(K, design, b) {
  const { lay, lv } = b; if (lay.style !== 'none') return lv.rim + lv.text; const parts = b.resin ? [...b.resin.body, ...b.resin.parts] : solids(design, b, K).parts, O = lay.outer, [x0, y0, x1] = lay.full, mid = (x0 + x1) / 2, far = (x1 - x0) * 0.35, lip = 3.2;
  const edge = x => { let y = Infinity; O.forEach((a, i) => { const c = O[(i + 1) % O.length]; if (a[0] <= x !== c[0] <= x) y = Math.min(y, a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0])); }); return y; }, most = Math.max(y0, edge(mid - far), edge(mid + far)) + lip; let lo = Infinity, hi = -Infinity;
  for (const { pos: p, tri } of parts) for (let i = 0; i < tri.length; i += 3) {
    const v = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3]; for (const a of v) lo = Math.min(lo, p[a + 2]); if (Math.min(...v.map(a => p[a + 1])) > most || Math.max(...v.map(a => p[a + 2])) <= hi) continue;
    v.forEach((a, k) => { const c = v[(k + 1) % 3], n = Math.min(400, Math.ceil(Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1]) / 0.5)) || 1; for (let s = 0; s <= n; s++) { const x = p[a] + (p[c] - p[a]) * s / n, y = p[a + 1] + (p[c + 1] - p[a + 1]) * s / n; if (y < most && Math.abs(x - mid) < far && y < edge(x) + lip) hi = Math.max(hi, p[a + 2] + (p[c + 2] - p[a + 2]) * s / n); } });
  } return hi - lo;
}
/** Two small feet that hold a finished piece upright on a desk. Printed lying on their side. b: what the builder made of the design. */
export function stand(K, design, b) {
  const { lay } = b, t = atFeet(K, design, b) + 0.5, high = lay.full[3] - lay.full[1]; return K.sync(() => {
    // L: across the piece and along it, which leans back a little. It stands on `floor`, behind a lip of 2.6 mm, and its middle stays well above the sole.
    const lean = 12 * Math.PI / 180, c = Math.cos(lean), s = Math.sin(lean), L = (u, v) => [u * c + v * s, v * c - u * s], wall = 3.2, h = Math.min(46, Math.max(22, high * 0.24)), floor = Math.max(wall + 2.4, (2.4 + t * s) / c), rib = L(t + wall, 0)[0] + 10, base = Math.max(34, h * 0.9, rib, L(t / 2, floor + high / 2)[0] + 8);
    const foot = K.section([[[-wall - 1, 0], [base, 0], [base, wall], [rib, wall], ...[[t + wall, Math.min(floor + 14, h - 2)], [t + wall, h], [t, h], [t, floor], [0, floor], [0, floor + 2.6], [-wall, floor + 2.6]].map(p => L(...p))]]).extrude(14), two = foot.add(foot.translate([base + 14, 0, 0])); return { role: 'frame', name: 'Stand', slot: 1, ...K.mesh(two) };
  });
}
