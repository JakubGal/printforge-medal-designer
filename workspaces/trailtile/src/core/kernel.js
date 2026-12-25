// The solid-geometry library (Manifold, WebAssembly) with automatic clean-up:
// everything made inside run() is freed when it returns, except what is passed to keep().
import Module from '../../vendor/manifold/manifold.js';

let K = null;
export async function kernel(readAsset) {
  if (K) return K;
  const wasmBinary = await readAsset('vendor/manifold/manifold.wasm');
  const w = await Module({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) });
  w.setup();
  const { Manifold, CrossSection, Mesh } = w;
  let arena = null;
  const own = r => {
    if (arena && r && typeof r === 'object') { if (r instanceof Manifold || r instanceof CrossSection) arena.add(r); else if (Array.isArray(r) && typeof r[0] === 'object') r.forEach(own); }
    return r;
  };
  // Results are made by an inner class, so its prototype (not the public one) is the one to watch.
  const probeM = Manifold.cube([1, 1, 1]), probeC = CrossSection.square([1, 1]), protoM = Object.getPrototypeOf(probeM), protoC = Object.getPrototypeOf(probeC); probeM.delete(); probeC.delete();
  const wrap = (o, k) => { const f = o[k]; o[k] = function (...a) { return own(f.apply(this, a)); }; };
  for (const [o, names] of [[protoM, 'transform translate rotate scale mirror warp warpBatch refineToLength add subtract intersect splitByPlane trimByPlane decompose simplify slice project hull'],
    [protoC, 'extrude transform translate rotate scale mirror warp offset simplify add subtract intersect hull decompose']])
    for (const k of names.split(' ')) if (typeof o[k] === 'function') wrap(o, k);
  for (const [C, names] of [[Manifold, 'cube cylinder extrude union difference intersection hull'], [CrossSection, 'square circle union difference intersection nonZero evenOdd hull']])
    for (const k of names.split(' ')) if (typeof C[k] === 'function') wrap(C, k);
  K = {
    protoM, protoC, get owned() { return arena?.size || 0; },
    Manifold, CrossSection, Mesh,
    section: polys => own(polys.length ? new CrossSection(polys) : CrossSection.nonZero([])),
    solid: (verts, tris) => own(new Manifold(new Mesh({ numProp: 3, vertProperties: verts, triVerts: tris }))),
    async run(fn) {
      const outer = arena, mine = arena = new Set();
      try { return await fn(); } finally { for (const o of mine) try { o.delete(); } catch { /* already gone */ } arena = outer; }
    },
    /** The same without waiting: nothing else can run in between. */
    sync(fn) {
      const outer = arena, mine = arena = new Set();
      try { return fn(); } finally { for (const o of mine) try { o.delete(); } catch { /* already gone */ } arena = outer; }
    },
    keep(o) { arena?.delete(o); return o; },
    mesh(m) { const g = m.getMesh(); return { pos: g.numProp === 3 ? g.vertProperties.slice() : strip(g), tri: g.triVerts.slice() }; },
  };
  return K;
}
const strip = g => { const n = g.vertProperties.length / g.numProp, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = g.vertProperties[i * g.numProp + k]; return p; };
