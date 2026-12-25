// A small reader for Mapbox Vector Tiles. Only the layers asked for are decoded.
// Geometry comes back in tile units (0..extent, y down).

class Reader {
  constructor(b, p = 0, end = b.length) { this.b = b; this.p = p; this.end = end; }
  varint() { let r = 0, m = 1, b; do { b = this.b[this.p++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; }
  sub() { const n = this.varint(), r = new Reader(this.b, this.p, this.p + n); this.p += n; return r; }
  bytes() { const n = this.varint(), r = this.b.subarray(this.p, this.p + n); this.p += n; return r; }
  skip(w) { if (w === 0) this.varint(); else if (w === 1) this.p += 8; else if (w === 2) this.p += this.varint(); else if (w === 5) this.p += 4; else throw new Error('bad tile'); }
}
const td = new TextDecoder();

function value(r) {
  let v = null;
  while (r.p < r.end) {
    const t = r.varint(), f = t >> 3;
    if (f === 1) v = td.decode(r.bytes());
    else if (f === 2) { v = new DataView(r.b.buffer, r.b.byteOffset + r.p, 4).getFloat32(0, true); r.p += 4; }
    else if (f === 3) { v = new DataView(r.b.buffer, r.b.byteOffset + r.p, 8).getFloat64(0, true); r.p += 8; }
    else if (f === 4 || f === 5) v = r.varint();
    else if (f === 6) { const n = r.varint(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
    else if (f === 7) v = !!r.varint();
    else r.skip(t & 7);
  }
  return v;
}

function geometry(r) {
  const parts = []; let cur = null, x = 0, y = 0;
  while (r.p < r.end) {
    const c = r.varint(), op = c & 7, n = c >> 3;
    if (op === 7) { if (cur) cur.closed = true; continue; }
    for (let i = 0; i < n; i++) {
      const a = r.varint(), b = r.varint();
      x += a & 1 ? -((a + 1) / 2) : a / 2; y += b & 1 ? -((b + 1) / 2) : b / 2;
      if (op === 1) { cur = [[x, y]]; parts.push(cur); } else cur.push([x, y]);
    }
  }
  return parts;
}

/** {layerName: {extent, features: [{type: 1 point | 2 line | 3 area, props, parts}]}} */
export function readTile(bytes, want) {
  const r = new Reader(bytes), out = {};
  while (r.p < r.end) {
    const t = r.varint();
    if (t >> 3 !== 3) { r.skip(t & 7); continue; }
    const l = r.sub(), feats = [], keys = [], vals = []; let name = '', extent = 4096;
    while (l.p < l.end) {
      const k = l.varint(), f = k >> 3;
      if (f === 1) name = td.decode(l.bytes());
      else if (f === 2) feats.push(l.sub());
      else if (f === 3) keys.push(td.decode(l.bytes()));
      else if (f === 4) vals.push(l.sub());
      else if (f === 5) extent = l.varint();
      else l.skip(k & 7);
    }
    if (want && !want.includes(name)) continue;
    const seen = [], val = i => i in seen ? seen[i] : (seen[i] = value(vals[i]));
    out[name] = { extent, features: feats.map(fr => {
      let type = 0, tags = null, geom = null;
      while (fr.p < fr.end) {
        const k = fr.varint(), f = k >> 3;
        if (f === 2) tags = fr.sub(); else if (f === 3) type = fr.varint(); else if (f === 4) geom = fr.sub(); else fr.skip(k & 7);
      }
      const props = {};
      if (tags) while (tags.p < tags.end) { const a = tags.varint(), b = tags.varint(); props[keys[a]] = val(b); }
      return { type, props, parts: geom ? geometry(geom) : [] };
    }) };
  }
  return out;
}
