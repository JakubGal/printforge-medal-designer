// Real heights and roofs of buildings, measured from the air: laser scans, photo models and the building lists of the state survey offices. Their servers let a web page ask for one small box of the
// world without a key. OpenStreetMap knows the outlines, but in many towns hardly a height; here the two come together.
//   loadSurface   asks the best source for a box           measure   gives the records of osm.js their real heights and roof shapes
//   cityMesh      one building as it was photographed or scanned, for a landmark that nobody has drawn in 3D
// Every address, licence and year is in SOURCES. Nothing here throws: without an answer the map simply keeps what it knows.
import { decodeImage } from './images.js';
import { ringArea } from './geo.js';
import { helm, juts, square } from './crown.js';

const R = 6378137, RAD = Math.PI / 180, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), sum = l => l.reduce((a, b) => a + b, 0);
const mercX = lon => R * lon * RAD, mercY = lat => R * Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));

// ---------------------------------------------------------------- where the numbers come from

/** All sources: where they reach [west, south, east, north], and what has to be said about them. `finest` is what a sample can be worth at best, in metres. */
export const SOURCES = {
  zbgis: { name: '3D stavby ZBGIS', where: [16.8, 47.7, 22.6, 49.65], year: 2026, by: 'GKÚ Bratislava, ÚGKK SR', licence: 'CC BY 4.0', page: 'https://www.skgeodesy.sk/geoportal/inspire/udaje-stiahnutie/',
    globe: true, layer: 'https://tiles.arcgis.com/tiles/xLgsg0kCC5lIjsBX/arcgis/rest/services/stavby_v8/SceneServer/layers/0' },
  // some thirty points on a square metre: the middle of Bratislava and fourteen castles, those of the state's list of monuments; the older one reaches further along the Danube
  pamiatky: { name: 'Letecké laserové skenovanie, 3D Pamiatky', where: [16.97, 48.12, 19.37, 49.27], year: 2025, by: 'ÚGKK SR', licence: 'CC BY 4.0', page: 'https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/',
    globe: true, kinds: true, layer: 'https://tiles.arcgis.com/tiles/xLgsg0kCC5lIjsBX/arcgis/rest/services/Pamiatky/SceneServer/layers/0' },
  bratislava: { name: 'Letecké laserové skenovanie, Bratislava', where: [17.041, 48.1305, 17.259, 48.1645], year: 2018, by: 'ÚGKK SR', licence: 'CC BY 4.0', page: 'https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/',
    old: true, layer: 'https://tiles.arcgis.com/tiles/xLgsg0kCC5lIjsBX/arcgis/rest/services/Bratislava_lidar_Bpv/SceneServer/layers/0' },
  freemap: { name: 'DMP 1.0 and DMR 5.0', where: [16.8, 47.7, 22.6, 49.65], year: 2023, by: 'ÚGKK SR, tiles by Freemap Slovakia (freemap.sk)', licence: 'CC BY 4.0', page: 'https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/',
    // finer tiles than zoom 15 are for the members of Freemap, so they are never asked for
    zoom: 15, top: (z, x, y) => `https://terrain.tiles.freemap.sk/dsm/terrarium/${z}/${x}/${y}?format=webp`, ground: (z, x, y) => `https://terrain.tiles.freemap.sk/terrarium/${z}/${x}/${y}?format=webp` },
  cuzk: { name: 'DMP OK and DMR 5G', where: [12.05, 48.5, 18.9, 51.1], year: 2025, by: 'ČÚZK', licence: 'CC BY 4.0', page: 'https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-prostorovych-dat-CUZK.aspx',
    finest: 0.5, server: 'https://ags.cuzk.gov.cz/arcgis2/rest/services/' },
  praha: { name: 'Fotorealistický 3D model Prahy 2023, datový podklad', where: [14.22, 49.94, 14.71, 50.18], year: 2023, by: 'IPR Praha', licence: 'CC BY 4.0', page: 'https://geoportalpraha.cz/data-a-sluzby/otevrena-data',
    layer: 'https://tiles.arcgis.com/tiles/SBTXIEUGWbqzUecw/arcgis/rest/services/praha2023_merged_WM/SceneServer/layers/0' },
};
const credit = (...s) => s.map(q => `${q.name} © ${q.by}, ${q.year}, ${q.licence}, ${q.page}`).join(' · ');

// ---------------------------------------------------------------- asking

const NODE = !!globalThis.process?.versions?.node, rests = new Map(), LIMIT = 14000;
/** One question: bytes, JSON or null. A server that has had enough is left alone for as long as it wants; a broken line gets a second try, a refusal does not. */
async function ask(url, stop, as = 'bytes') {
  const host = new URL(url).host; for (let i = 0; i < 2; i++) {
    if (stop.aborted || (rests.get(host) || 0) > Date.now()) return null;
    try {
      const res = await fetch(url, { signal: stop, ...(NODE && { headers: { 'User-Agent': 'map-maker/1.0' } }) });
      if (!res.ok) { res.body?.cancel().catch(() => {}); if (res.status === 429 || res.status === 503) rests.set(host, Date.now() + 1000 * clamp(+res.headers.get('Retry-After') || 60, 5, 900)); return null; }
      return as === 'json' ? await res.json() : new Uint8Array(await res.arrayBuffer());
    } catch { /* once more */ }
  }
  return null;
}
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }

// ---------------------------------------------------------------- samples

/** A field of samples, metres: rows from south to north, x0 y0 is the middle of the first one, d the way to the next; NaN where nothing is known. */
export class Field {
  constructor(w, h, x0, y0, d, z = new Float32Array(w * h).fill(NaN)) { Object.assign(this, { w, h, x0, y0, d, z }); }
  /** Between the samples; next to a gap the nearest one counts. */
  at(x, y) {
    const { w, h, z } = this, u = (x - this.x0) / this.d, v = (y - this.y0) / this.d; if (!(u > -0.5 && v > -0.5 && u < w - 0.5 && v < h - 0.5)) return NaN;
    const i = clamp(Math.floor(u), 0, Math.max(0, w - 2)), j = clamp(Math.floor(v), 0, Math.max(0, h - 2)), a = clamp(u - i, 0, 1), b = clamp(v - j, 0, 1), o = j * w + i, r = w > 1 ? 1 : 0, t = h > 1 ? w : 0;
    const q = (z[o] * (1 - a) + z[o + r] * a) * (1 - b) + (z[o + t] * (1 - a) + z[o + t + r] * a) * b; return q === q ? q : z[(b < 0.5 ? o : o + t) + (a < 0.5 ? 0 : r)];
  }
}

/** Esri's LERC, version 1: blocks of samples as whole steps above the lowest one, each block with as many bits as it needs. */
export function readLerc(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); if (String.fromCharCode(...b.subarray(0, 9)) !== 'CntZImage') throw new Error('no LERC'); const h = v.getUint32(18, true), w = v.getUint32(22, true), step = 2 * v.getFloat64(26, true), z = new Float32Array(w * h).fill(NaN); let p = 34;
  // which samples there are at all: one bit each, runs of the same byte written once
  const part = () => { const r = [v.getUint32(p, true), v.getUint32(p + 4, true), v.getUint32(p + 8, true), v.getFloat32(p + 12, true)]; p += 16; return r; }, [, , size, full] = part(), mask = size ? new Uint8Array((w * h + 7) >> 3) : null;
  if (mask) { let q = p, o = 0; while (o < mask.length) { const n = v.getInt16(q, true); q += 2; if (n < 0) mask.fill(b[q++], o, o -= n); else { mask.set(b.subarray(q, q + n), o); q += n; o += n; } } p += size; } else if (!full) return { w, h, z };
  const has = i => !mask || mask[i >> 3] & 128 >> (i & 7), [down, across, , top] = part(), bh = Math.floor(h / down), bw = Math.floor(w / across);
  const num = k => { const t = k >> 6, q = t === 0 ? v.getFloat32(p, true) : t === 1 ? v.getInt16(p, true) : v.getInt8(p); p += t === 0 ? 4 : t === 1 ? 2 : 1; return q; };
  for (let y = 0; y < h; y += bh) for (let x = 0; x < w; x += bw) {
    const x1 = Math.min(w, x + bw), y1 = Math.min(h, y + bh), k = v.getUint8(p++), how = k & 63, all = fn => { for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) if (has(j * w + i)) z[j * w + i] = fn(); };
    if (how === 2) { all(() => 0); continue; } if (how === 0) { all(() => { const q = v.getFloat32(p, true); p += 4; return q; }); continue; } const low = num(k); if (how === 3) { all(() => low); continue; }
    const m = v.getUint8(p++), bits = m & 63, t = m >> 6, n = t === 0 ? v.getUint32(p, true) : t === 1 ? v.getUint16(p, true) : v.getUint8(p); p += t === 0 ? 4 : t === 1 ? 2 : 1; if (!bits) { all(() => low); continue; }
    // whole words of 32 bits, read from the top; the last word is written only as far as it is used, with its bytes at the low end
    const bytes = Math.ceil(n * bits / 8), words = Math.ceil(bytes / 4), lost = words * 4 - bytes; let at = 0, buf = 0, left = 0; const next = () => { let q = 0; const o = p + at * 4; if (at === words - 1 && lost) { for (let i = 0; i < 4 - lost; i++) q |= b[o + i] << 8 * i; q = q << 8 * lost >>> 0; } else q = v.getUint32(o, true); at++; return q; };
    all(() => { let q = 0, need = bits; while (need) { if (!left) { buf = next(); left = 32; } const g = Math.min(need, left); q = q * 2 ** g + (g === 32 ? buf : buf >>> left - g & 2 ** g - 1); left -= g; need -= g; } return Math.min(top, low + q * step); }); p += bytes;
  }
  return { w, h, z };
}

/** Rows from the top, as pictures come, into a field from the bottom. */
const upright = ({ w, h, z }, x0, y0, d) => { const f = new Field(w, h, x0, y0, d); for (let j = 0; j < h; j++) f.z.set(z.subarray((h - 1 - j) * w, (h - j) * w), j * w); for (let i = 0; i < f.z.length; i++) if (Math.abs(f.z[i]) > 9000) f.z[i] = NaN; return f; };

// ---------------------------------------------------------------- one loader for every kind of source

/** The plane in which everything is worked out: metres east and north of the middle of the box. All maps on the web share this projection, so the scan and the outlines get the same tiny error. */
function planeOf({ south, west, north, east }) { const lon = (west + east) / 2, lat = (south + north) / 2, k = Math.cos(lat * RAD), x = mercX(lon), y = mercY(lat); return { lon, lat, k, x, y, xy: (a, b) => [(mercX(a) - x) * k, (mercY(b) - y) * k], back: (a, b) => [(a / k + x) / R / RAD, (2 * Math.atan(Math.exp((b / k + y) / R)) - Math.PI / 2) / RAD], half: [(mercX(east) - mercX(west)) * k / 2, (mercY(north) - mercY(south)) * k / 2] }; }

/** One box of an ArcGIS image server as numbers. */
async function image(url, P, [hw, hh], d, tol, stop) {
  const w = Math.ceil(2 * hw / d), h = Math.ceil(2 * hh / d), X = w * d / 2, Y = h * d / 2, box = [P.x - X / P.k, P.y - Y / P.k, P.x + X / P.k, P.y + Y / P.k].map(v => v.toFixed(3)).join();
  const b = await ask(`${url}/ImageServer/exportImage?bbox=${box}&bboxSR=3857&imageSR=3857&size=${w},${h}&format=lerc&lercVersion=1&compressionTolerance=${tol}&pixelType=F32&interpolation=RSP_BilinearInterpolation&f=image`, stop); if (!b) return null;
  try { const r = readLerc(b); return r.w === w && r.h === h ? upright(r, d / 2 - X, d / 2 - Y, d) : null; } catch { return null; }
}

/** Height tiles as pictures (red green blue = metres, "terrarium"), put together to one field on the plane. */
async function tiles(url, zoom, P, [hw, hh], stop) {
  const n = 2 ** zoom, c = 2 * Math.PI * R, px = c / n / 256, tx = x => (P.x + x / P.k + c / 2) / c * n, ty = y => (c / 2 - P.y - y / P.k) / c * n, x0 = Math.floor(tx(-hw)), x1 = Math.floor(tx(hw)), y0 = Math.floor(ty(hh)), y1 = Math.floor(ty(-hh)), list = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) list.push([x, y]);
  const w = (x1 - x0 + 1) * 256, h = (y1 - y0 + 1) * 256, d = px * P.k, f = new Field(w, h, ((x0 * 256 + 0.5) * px - c / 2 - P.x) * P.k, (c / 2 - ((y1 + 1) * 256 - 0.5) * px - P.y) * P.k, d); let any = false;
  await pool(list, 4, async ([x, y]) => { const b = await ask(url(zoom, x, y), stop); if (!b) return; try { const m = await decodeImage(b); if (m.width !== 256) return; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * 4, z = m.data[o] * 256 + m.data[o + 1] + m.data[o + 2] / 256 - 32768; f.z[(h - 1 - (y - y0) * 256 - j) * w + (x - x0) * 256 + i] = z > -500 ? z : NaN; } any = true; } catch { /* one tile less */ } });
  return any ? f : null;
}

// ---------------------------------------------------------------- scene layers (I3S)

/** The way through Esri's scene layers: a tree of turned boxes, whose leaves hold the triangles. A page of the tree lists 64 of them. */
function layer({ layer: url, globe: geo, old }, P, box, stop) {
  const pages = new Map(), page = i => { if (!pages.has(i)) pages.set(i, ask(`${url}/nodepages/${old ? i * 64 : i}`, stop, 'json').then(j => j?.nodes || [])); return pages.get(i); }, node = async i => { const n = (await page(i >> 6))[i & 63]; if (n?.childCount) n.children ||= Array.from({ length: n.childCount }, (_, k) => n.firstChild + k); return n; };
  /** How far a node reaches east and north of its middle: in degrees where the layer is a globe (its boxes are then turned as seen from the middle of the Earth), else in the units of the web map. */
  const reach = ({ center: c, halfSize: h, quaternion: [x, y, z, w] }) => {
    const M = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]], along = a => sum(h.map((l, j) => l * Math.abs(M[0][j] * a[0] + M[1][j] * a[1] + M[2][j] * a[2])));
    if (!geo) return [along([1, 0, 0]), along([0, 1, 0])]; const lo = c[0] * RAD, la = c[1] * RAD; return [along([-Math.sin(lo), Math.cos(lo), 0]) / 6.37e6 / RAD / Math.cos(la), along([-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)]) / 6.37e6 / RAD];
  };
  /** The share of a node that lies in the box asked for. */
  const share = n => { const [a, b] = reach(n.obb), [x, y] = n.obb.center, w = Math.min(box[2], x + a) - Math.max(box[0], x - a), h = Math.min(box[3], y + b) - Math.max(box[1], y - b); return w > 0 && h > 0 ? Math.min(1, w * h / (4 * a * b)) : 0; };
  /** One buffer of a node, its positions first. */
  const load = n => ask(`${url}/nodes/${n.mesh.geometry.resource}/geometries/0`, stop), field = (n, k) => ask(`${url}/nodes/${n.mesh.attribute.resource}/attributes/${k}/0`, stop);
  return { node, share, load, field };
}

/** The first level of the Slovak tree (version 61C19076): number and box of 213 nodes, three signs each, thousandths of a degree from 16.8 47.7. Without it a map would have to turn 150 pages to find its place. */
const SK = '00105p0bb0a30e90340v302s1710aa05x07z09h0d90g009a0wj0fb12w0k10bt38t0pb3hf0u00ez3b80lh3i60sv0gu0o603g0x30j10ks36g0r73kk10w0nz1jo0k11x00t40q40vg0v714o1140tn1xr1532a41dm0w41g210m1my1770xd3bj0x33hr11l0zk0qi0hs0z20mw11p1ic0821tu0fe13a0p30kv0xs0rg15k17x0s51ik0zc16y0bq08v0iv0dn1aj13c0e61ag0kj1cg3hy0yv3ry18n1e509s0bt0hs0h11hq1za0iy2c50tz1jb07d0mg0no0wi1lq1bx11m1i61821nf0kc0f30vy0l61pm18b11w1hp1bg1re1tw18k24s1ga1th1ef17e1o71f91v71800191k809y1yq10w0m518d0s721p0bj0f30mp0mk24c1ty0io24h0rm25q11e07417d0bq27t0ok0r80xc0y92a40de06e0oc0et2co10y0z919s1ab2e13n90hp3w10tm2hu1fl1591l51a62jp15d05d1ko0h32me18p0h71n90qq2ow35912q3ko1eg2q61ja16m1yc1el2ru3rj0un48015e2to1jk1141o11842vq2m40ge2xw0tc2xw1ut0u31zd1362zp0j70l20tl0su32g0000g80b40r335e3yr0l64a90wr3781zj0zi2bi19g39c1d516n1in1e73aj1iu0dm1x50n53c808o05m0lq0dd3fs0xw07q13u0hw3in0uk0gf15f0qi3lr0ht0a00sk0ip3p430e0tn3c511r3s13ud0qj4010z23uu0i502j0p10953xj2h10xq2u116q4093bs1103kf19i4270va0q515a0y94551vr15022y1bc46g1wu0qa28a0xv48418t0e61gq0lf49p29r0ey2ib0uf4bo0mg00k0z10754ek11p0qm19711d4gl2ok1202vv1c34it1720od1eq0w94m51f00t51wu14e4ny2nv0y22wm14m4pd07x0qf0i40wm4s62th0or37l12y4va3nt0ui3vx1a24y82yw0xd3bk18b5093hx0r83ts10i53303a0c90a20jp57e3rv0ha44z0q959d0ic0q90ss0xa5bk1sg0bs2740mw5de1pb0ql1wn0yh5gq26x0rl2hq14a5ij3qf11h44v1b35jh1ly11b1wu18x5l213g0gh1c70pc5mz0cs0bh0mi0if5r72qr0zc37x1bl5t92ew0j92wu11f5vy3e10tz3ji10r5xr11n09n17w0fi5yz0x801512905x60x1761411d81bz6281880xw1cx13r63513a0wm1a114n6550ef0kt0ns0r666t1dj0cp1qp0nm68g25i0gi2eu0rj69n0lc05w0uw0eg6cy2ay0cb2jm0h36e435v0yc3gf1566gk2fj0dy2ro0m86ht1b80n81jj0uq6kc3zf0xi49214s6lp43x0pt4ft14j6mq22a0yw2oz1c66ok2su0xj2zs12b6pl1em0rr1lw0xb6qa1in0mh1nt0st6qx3ey0zi3j01266rn1r809l1xl0ew6sk11m03x1ao0ae6ti0ue07o0y20d36us03n0oy0br0uq6w90gp0i00oz0ni6xe19q18x1fx1er6xt1fk1331jl1716z70sy0nf12t0v36zy1920uk1ma1447151sr0mw1xm0pj71u3hh1293l516m72633h13m3bv19s73915o12b1az17h73z3en1463rh1ce75p1c60dk1iw0j976n0nx0pt0ti0u278704j0mx0ad0rd78p24a0e729h0iv7ah0kg0ix0rz0n27c21es08f1lt0gr7d20t10ch0yt0h47e124a0p22cx0wz7em3ed0n53je0rr7fx2e60in2kp0qo7gq3v30xr3zw13c7hd2tq0n931i0sk7ii0it0et0ns0jl7kf1t711v21516w7ld1vh0ty26p12w7ma0qf0u50zm1087n50e20s00ks0wc7nk2dg0pa2mz0zh7o02q50r92z90zk7ov04r0ei0i50qb7qu1sh0n321l0ul7rt12p0001cq06b7tf3630mi3e60q67uk2ih11s2rk1aw7v233u0p23f80xk7vq3q510d3z717j7wf0u50xn16014z7x83fj0jr3s90t37yy1oa13o2141ce7zq3x40nz4660vz8141wh09d2640hr81r23b0u32a913y82v3qk0p93ve0y584g1hi0or1sr0vs85l2yn0nh39q0w286e1lo0b61xc0jt8763te0hu3vm0jd87h0830be09d0cp88107r0cr0b50fa89a0if0pj0o10tx89o0k60790n908q8ap1hu0ko1le0nh8aw3981313be15u8b407408g0b90c18bu0zp07311j08d8c60aj0bl0d40e98d40f90940iz0c08dj3u40mo3yr0ry8dz1g31b61jv1dz8el0uw0ft0z10jp8fw11m0fo14d0hw8gc2u11672zx1bm8h80zd0n011v0rt8ia1j40yx1nf11t8j63gz0qf3mu0wc8jp1520n71aa0qr8km0pd0ds0r30fv8kr0pq0hw0th0ky8la23d0hr2aa0nw8lp25l16w28b19v8ly17g0uo1ai0yb8m625z0ca2f10il8mr1qi0ig1xk0pd8n414b0aq1az0g28nm0xa09h0zz0dp8om0se0op0uw0sr8px1jw14w1o018h8qv3dn17p3kn1bx8ro2h00xp2ka11x8rt0s30380yz08k8s901a0k305i0n38so0xr0e112o0h48tu0bt0fo0ed0hy8ur1hg06a1ix08a8us1da01k1kl05n8vo0dq0ki0id0o38vz3hg0ye3nd12x8wl15g0ku1ew0r28xb0zg0uv14z0xv8xx1yl11j23l1618yj1zs1dn2531gu8yk0ym0i918p0p88zd2nb0kl2q60m38ze2hh0sr2pc0zc8zq10m14015718m90616806r1dx0cc90w2zq16s3581c091b3l31673ww1dg92210700019o064', SK_IS = '61C19076';
/** What the survey office says a building is, where osm.js has only a general word. */
const USES = { 50: 'church', 3: 'church', 305: 'church', 306: 'church', 307: 'church', 308: 'church', 4: 'castle', 337: 'castle', 338: 'castle', 16: 'house', 343: 'house', 17: 'flats', 342: 'garage', 328: 'garage', 98: 'shed', 335: 'shed', 315: 'shed', 20: 'glass', 1: 'hall', 19: 'hall', 24: 'hall', 27: 'hall', 30: 'hall', 351: 'hall', 349: 'hall', 28: 'office' };

/** All buildings of the Slovak state map in a box: a field with the number of the building on each spot, and [height above its lowest ground, use] of each number. */
async function blocks(P, half, stop) {
  const src = SOURCES.zbgis, [w0, s0] = P.back(-half[0], -half[1]), [e0, n0] = P.back(...half), T = layer(src, P, [w0, s0, e0, n0], stop), code = i => parseInt(SK.slice(i, i + 3), 36), first = [];
  for (let i = 0; i < SK.length; i += 15) if (16.8 + code(i + 3) / 1000 < e0 && 47.7 + code(i + 6) / 1000 < n0 && 16.8 + code(i + 9) / 1000 > w0 && 47.7 + code(i + 12) / 1000 > s0) first.push(code(i));
  let wave = await pool(first, 8, T.node); if (!wave.length) return null; if (wave.some(n => !n?.version?.startsWith(SK_IS) || n.parentIndex)) wave = [await T.node(0)];      // a newer edition: the long way
  const leaves = []; while (wave.length && !stop.aborted) { const near = wave.filter(n => n && T.share(n)); leaves.push(...near.filter(n => !n.children?.length && n.mesh)); wave = await pool(near.flatMap(n => n.children || []), 12, T.node); }
  const d = Math.max(0.5, Math.max(...half) / 700), w = Math.ceil(2 * half[0] / d), h = Math.ceil(2 * half[1] / d), id = new Int32Array(w * h), list = [null], X = half[0], Y = half[1]; let lost = 0;
  await pool(leaves, 5, async n => {
    const [b, a, u] = await Promise.all([T.load(n), T.field(n, 'f_10'), T.field(n, 'f_8')]); if (!b || !a) { lost++; return; }
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), av = new DataView(a.buffer, a.byteOffset, a.byteLength), uv = u && new DataView(u.buffer, u.byteOffset, u.byteLength), nv = v.getUint32(0, true), nf = v.getUint32(4, true), at = 8 + nv * 36 + nf * 8, [cx, cy] = n.obb.center, kx = R * RAD * P.k, x0 = (cx - P.lon) * kx, ys = new Map();
    for (let f = 0; f < nf; f++) {
      const from = v.getUint32(at + f * 8, true), to = v.getUint32(at + f * 8 + 4, true), top = av.getFloat64(8 + f * 8, true), k = list.length; if (!(top > 0 && top < 400)) continue; let any = false;
      for (let t = from; t <= to; t++) {
        const p = [0, 1, 2].map(j => { const o = 8 + (t * 3 + j) * 12; return [x0 + v.getFloat32(o, true) * kx, v.getFloat32(o + 4, true)]; }); if (Math.max(p[0][0], p[1][0], p[2][0]) < -X || Math.min(p[0][0], p[1][0], p[2][0]) > X) continue;
        for (const q of p) { let y = ys.get(q[1]); if (y === undefined) ys.set(q[1], y = (mercY(cy + q[1]) - P.y) * P.k); q[1] = y; }
        // only the lid, and walls seen from above are nothing: what is left is the outline
        const [A, B, C] = p, area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (area < 0.02) continue;
        const i0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], C[0]) + X) / d - 0.5)), i1 = Math.min(w - 1, Math.floor((Math.max(A[0], B[0], C[0]) + X) / d - 0.5)), j0 = Math.max(0, Math.ceil((Math.min(A[1], B[1], C[1]) + Y) / d - 0.5)), j1 = Math.min(h - 1, Math.floor((Math.max(A[1], B[1], C[1]) + Y) / d - 0.5));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * d - X, y = (j + 0.5) * d - Y, side = (P1, P2) => (P2[0] - P1[0]) * (y - P1[1]) - (P2[1] - P1[1]) * (x - P1[0]); if (side(A, B) >= 0 && side(B, C) >= 0 && side(C, A) >= 0) { id[j * w + i] = k; any = true; } }
      }
      if (any) list.push([top, uv ? uv.getInt16(4 + f * 2, true) : 0]);
    }
  });
  return list.length > 1 ? { w, h, d, x0: d / 2 - X, y0: d / 2 - Y, id, list, whole: !lost && !stop.aborted } : null;
}

// ---------------------------------------------------------------- the surface of a box

/** The border between Czechia and Slovakia from south to north, so that the right office is asked first. */
const BORDER = [[16.94, 48.62], [17.13, 48.83], [17.4, 48.82], [17.7, 48.87], [17.88, 48.94], [18.08, 49.06], [18.15, 49.25], [18.41, 49.4], [18.55, 49.5], [18.85, 49.52]];
const czech = (lon, lat) => { if (lon < 16.94) return true; for (let i = 1; i < BORDER.length; i++) if (lon < BORDER[i][0]) { const [a, b] = BORDER[i - 1], [c, d] = BORDER[i]; return lat > b + (d - b) * (lon - a) / (c - a); } return false; };
const within = (P, [w, s, e, n]) => P.lon > w && P.lon < e && P.lat > s && P.lat < n;

/**
 * The ground as a map of a few houses needs it. Its samples lie two or three metres apart, so between them goes a soft curve and no facets; and where the laser has seen the ground itself its points count,
 * so walls and terraces stay crisp. Under a house it stays what the survey office has drawn there.
 */
function groundOf(F, [hw, hh], cloud) {
  const d = Math.max(0.8, Math.sqrt(hw * hh / 1e5)); if (!F || d > F.d * 0.75) return F; const w = Math.ceil(2 * hw / d), h = Math.ceil(2 * hh / d), G = new Field(w, h, (1 - w) * d / 2, (1 - h) * d / 2, d), three = t => [(0.5 - t) ** 2 / 2, 0.75 - t * t, (0.5 + t) ** 2 / 2];
  // tiles reach further than the box, and so do some houses
  G.at = (x, y) => { const z = Field.prototype.at.call(G, x, y); return z === z ? z : F.at(x, y); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = G.x0 + i * d, y = G.y0 + j * d, u = (x - F.x0) / F.d, v = (y - F.y0) / F.d, a = Math.round(u), b = Math.round(v), A = three(u - a), B = three(v - b); let z = 0; if (a > 0 && b > 0 && a < F.w - 1 && b < F.h - 1) for (let q = 0; q < 9; q++) z += A[q % 3] * B[q / 3 | 0] * F.z[(b - 1 + (q / 3 | 0)) * F.w + a - 1 + q % 3]; else z = NaN; G.z[j * w + i] = z === z ? z : F.at(x, y); }
  if (!cloud?.kinds) return G; const D = new Float32Array(w * h), N = new Uint16Array(w * h); for (const p of cloud.list) if (p.kind) for (let i = 0; i < p.n; i++) if (p.kind[i] === 2) { const a = Math.round((p.x[i] - G.x0) / d), b = Math.round((p.y[i] - G.y0) / d); if (a >= 0 && b >= 0 && a < w && b < h) { D[b * w + a] += p.z[i]; N[b * w + a]++; } }
  // how far its points lie above the samples; beside them that fades out within a few metres
  for (let o = 0; o < N.length; o++) D[o] = N[o] ? D[o] / N[o] - G.z[o] : NaN; for (let r = 0; r < 7; r++) { const was = D.slice(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (N[o]) continue; let n = 0, s = 0; for (const q of [i ? o - 1 : o, i < w - 1 ? o + 1 : o, j ? o - w : o, j < h - 1 ? o + w : o]) if (was[q] === was[q]) { n++; s += was[q]; } if (n) D[o] = s / n * 0.85; } }
  for (let o = 0; o < N.length; o++) if (D[o] === D[o]) G.z[o] += D[o]; return G;
}

/** What has to be asked where. Each gives { top, base, blocks } on the plane of the box, as far as it gets an answer. */
const PLANS = [
  { on: (P, half) => cloudFor(P, half), id: 'laser', share: 0.6, load: async (P, half, step, stop, on, [src, first]) => {
    const F = SOURCES.freemap, most = step < 0.4 ? 18e5 : 9e5, [c, base] = await Promise.all([points(src, first, P, half, most, stop).then(q => (on(0.8), q)), tiles(F.ground, F.zoom, P, half, stop).then(q => (on(0.2), q))]); if (!c || !base || c.dense < 0.4) return null; tidy(c, base, half);
    const d = clamp(Math.sqrt(2 / c.dense), clamp(step * 0.5, 0.25, 1), 1.2), w = Math.ceil(2 * half[0] / d), h = Math.ceil(2 * half[1] / d), top = mend(raster(c.list, new Field(w, h, (1 - w) * d / 2, (1 - h) * d / 2, d)), 8); return { source: 'laser', credit: credit(src, F), year: src.year, top, base, blocks: null, cloud: c, whole: c.whole };
  } },
  { on: P => within(P, SOURCES.zbgis.where) && !czech(P.lon, P.lat), id: 'zbgis', load: async (P, half, step, stop, on) => {
    const F = SOURCES.freemap, [b, top, base] = await Promise.all([blocks(P, half, stop).then(q => (on(0.4), q)), tiles(F.top, F.zoom, P, half, stop).then(q => (on(0.3), q)), tiles(F.ground, F.zoom, P, half, stop).then(q => (on(0.3), q))]);
    return b || top && base ? { source: 'zbgis', credit: credit(...(b ? [SOURCES.zbgis] : []), ...(top ? [F] : [])), year: SOURCES.zbgis.year, blocks: b, top: base && top, base, whole: !!(b?.whole && top && base) } : null;
  } },
  { on: P => within(P, SOURCES.cuzk.where) && czech(P.lon, P.lat), id: 'cuzk', load: async (P, half, step, stop, on) => {
    const S = SOURCES.cuzk, d = Math.max(S.finest, Math.min(1, step), Math.sqrt(half[0] * half[1] * 4 / 2.6e6)), [top, base] = await Promise.all([image(S.server + 'dmp', P, half, d, 0.05, stop).then(q => (on(0.7), q)), image(S.server + 'dmr5g', P, half, 2, 0.05, stop).then(q => (on(0.3), q))]);
    return top && base && top.z.reduce((n, z) => n + (z === z), 0) > top.z.length * 0.4 ? { source: 'cuzk', credit: credit(S), year: S.year, top, base, blocks: null, whole: true } : null;
  } },
];

const kept = [];
/**
 * The measured surface of a box {south, west, north, east}, or null where no open source covers it or none answers in time.
 * step: metres that the smallest visible thing of the print is wide. known: only what is here already. -> { source, credit, year, step, at(lng, lat), ground(lng, lat), grid, plane, top, base, blocks }
 */
export async function loadSurface(bounds, { step = 1, signal, known = false, onProgress = () => {}, limit = LIMIT } = {}) {
  signal?.throwIfAborted(); const b = ['south', 'west', 'north', 'east'].map(k => +bounds?.[k]), P = planeOf({ south: b[0], west: b[1], north: b[2], east: b[3] }); if (!(P.half[0] > 0 && P.half[1] > 0 && Math.max(...P.half) < 1600)) return null;
  const old = kept.find(k => (k.asked <= step * 1.01 || step >= 0.4 && k.step <= Math.max(1, step) * 1.01) && k.box[0] <= b[0] + 1e-7 && k.box[1] <= b[1] + 1e-7 && k.box[2] >= b[2] - 1e-7 && k.box[3] >= b[3] - 1e-7 && k.half[0] * k.half[1] < P.half[0] * P.half[1] * 6 + 4e4); if (old) { onProgress(1); return old.surface; } if (known) return null;
  const late = AbortSignal.timeout(limit), stop = signal ? AbortSignal.any([signal, late]) : late, half = P.half.map(v => v + 15); let done = 0;
  for (const plan of PLANS) {
    const door = plan.on(P, half); if (!door) continue; done = 0; const r = await plan.load(P, half, step, plan.share ? AbortSignal.any([stop, AbortSignal.timeout(limit * plan.share)]) : stop, v => onProgress(Math.min(0.99, done += v)), door).catch(() => null); signal?.throwIfAborted(); if (!r) continue; r.base = groundOf(r.base, half, r.cloud);
    const { whole, ...s } = r, d = s.top?.d ?? 1, surface = { ...s, step: d, plane: P, grid: s.top, at: (lon, lat) => s.top ? s.top.at(...P.xy(lon, lat)) : NaN, ground: (lon, lat) => s.base ? s.base.at(...P.xy(lon, lat)) : NaN };
    // what came only in part is good enough for now, but asked again next time
    if (whole) { kept.push({ box: b, half: P.half, asked: step, step: plan.id === 'zbgis' ? 0 : d, surface }); while (kept.length > 3) kept.shift(); } onProgress(1); return surface;
  }
  return null;
}
// ---------------------------------------------------------------- point clouds

/** Esri's LEPCC: points as whole steps of their error, in rows from south to north. */
export function readLepcc(b) {
  if (String.fromCharCode(...b.subarray(0, 5)) !== 'LEPCC') throw new Error('no LEPCC'); const v = new DataView(b.buffer, b.byteOffset, b.byteLength), f = i => v.getFloat64(24 + i * 8, true), n = v.getUint32(96, true); let p = 104; if (n > 1e6) throw new Error('too many');
  // a list of numbers, each with as many bits as the largest of them needs, the lowest first; or places in a short table of numbers
  const bits = (m, k) => { const out = new Uint32Array(m); if (!k) return out; const K = 2 ** k; let buf = 0, left = 0, q = p; for (let i = 0; i < m; i++) { while (left < k) { buf += b[q++] * 2 ** left; left += 8; } const hi = Math.floor(buf / K); out[i] = buf - hi * K; buf = hi; left -= k; } p += Math.ceil(m * k / 8); return out; };
  const list = () => { const h = b[p++], t = h >> 6, m = t === 0 ? v.getUint32(p, true) : t === 1 ? v.getUint16(p, true) : b[p]; p += t === 0 ? 4 : t === 1 ? 2 : 1; if (!(h & 32)) return bits(m, h & 31); const k = b[p++] - 1, table = bits(k, h & 31); return bits(m, 32 - Math.clz32(k)).map(q => q ? table[q - 1] : 0); };
  const row = () => { const out = []; for (const l of list()) for (const q of list()) out.push(q + l); return out; }, dy = row(), many = row(), dx = row(), dz = row(), x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), sx = 2 * f(6), sy = 2 * f(7), sz = 2 * f(8), x0 = f(0), y0 = f(1), z0 = f(2); let o = 0, iy = 0;
  for (let r = 0; r < dy.length; r++) { iy += dy[r]; let ix = 0; for (let j = 0; j < many[r]; j++, o++) { ix += dx[o]; x[o] = x0 + ix * sx; y[o] = y0 + iy * sy; z[o] = z0 + dz[o] * sz; } } return { n: o, x, y, z };
}

/** The places in the cloud of the monuments: node and box, twelve signs each, half thousandths of a degree from 16.9 48.1; half their size in steps of 10 m. */
const PAM = '000610w0w70f000832w0jr0600092l711s0g000e1tz0c30q000f1uy0dh0i000k3fr0qa07000l3oa11d0d000m3101np0d000n3sl1sk0e000q0o50ga14000r0tl0mz0i000v1jf12d0l000w1rl18512001304d0440k002p0a405318002z0cs05513003g0cr0320z003h0d40320z003i0cr03e0z003j0d403e0z053r0cr03q0z053s0d303q0z053t0cr0430z053u0d30430z09eh0cr01p0z09ei0d601q0o09ej0cr0200z09ek0d60200z0e0p0cr02d0z0e0q0d502d0z0e0r0cr02p0z0e0s0d502p0z0j2a0ap0320z0j2b0b70320z0j2c0ap03e0z0j2d0b703e0z0s6a0bq0320z0s6b0c90320z0s6c0bq03e0z0s6d0c903e0z0zd80ap03q0z0zd90b703q0z0zda0ap0430z0zdb0b70430z1att0bq03q0z1atu0c903q0z1atv0bq0430z1atw0c90430z1l040a70320z1l050a603e0z1owf09w03r0u1owg0a603q0z1owh09w0430z1owi0a60430z1xan0ap01o0z1xao0b701p0z1xap0ap0200z1xaq0b70200z257f0bq01p0z257g0c901p0z257h0bq0200z257i0c90200z2at00ap02d0z2at10b702d0z2at20ap02p0z2at30b702p0z2jcj0bq02d0z2jck0c902d0z2jcl0bq02p0z2jcm0c902p0z2qvk0a901o0z2qvl0a80200z2ux60a802d0z2ux70a702p0z2ye90cr04f0z2yea0d204f0z2yeb0cr04s0z2yec0d204s0z35ii0ap04f0z35ij0b704f0z35ik0ap04s0z35il0b704s0z3qlh0bq04f0z3qli0c904f0z3qlj0bq04s0z3qlk0c904s0z46oo0ap0540z46op0b70540z4h2q0bq0540z4h2r0c90540z4h2s0bu05b0i4h2t0c905b0z4pjf09v04f0z4pjg0a604f0z4pjh09v04s0z4pji0a604s0z';
/** The first nodes of a cloud for a box, or null where it does not reach. */
function doors(P, half) {
  const c = (i, n) => parseInt(PAM.slice(i, i + n), 36), out = []; for (let i = 0; i < PAM.length; i += 12) { const [x, y] = P.xy(16.9 + c(i + 4, 3) / 2000, 48.1 + c(i + 7, 3) / 2000), r = c(i + 10, 2) * 10 + 40; if (Math.abs(x) < r + half[0] && Math.abs(y) < r + half[1]) out.push({ i: c(i, 4), x, y, r }); }
  // the four corners of the box and its middle have to lie in one of them, or it is only touched
  return [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].every(([a, b]) => out.some(q => Math.abs(q.x - a * half[0] * 0.9) < q.r && Math.abs(q.y - b * half[1] * 0.9) < q.r)) ? out.map(q => q.i) : null;
}

/** The cloud that covers a box well enough to be asked, and where to begin in its tree. */
function cloudFor(P, half) { const l = doors(P, half); if (l) return [SOURCES.pamiatky, l]; const [w, s, e, n] = SOURCES.bratislava.where, [a, b] = P.back(-half[0], -half[1]), [c, d] = P.back(...half); return a > w && c < e && b > s && d < n ? [SOURCES.bratislava, [0]] : null; }

/** The points of a cloud in a box, from the deepest level of its tree that has no more than `most` of them: [{ n, x, y, z, kind }] on the plane, and how many there are on a square metre. */
async function points(src, first, P, half, most, stop) {
  const [w, s] = P.back(-half[0], -half[1]), [e, n] = P.back(...half), box = src.globe ? [w, s, e, n] : [P.x - half[0] / P.k, P.y - half[1] / P.k, P.x + half[0] / P.k, P.y + half[1] / P.k], L = layer(src, P, box, stop), size = q => q.vertexCount ?? q.pointCount ?? 0, near = l => l.filter(q => q && L.share(q));
  let use = near(await pool(first, 8, L.node)), many = Infinity; while (use.length && !stop.aborted) { const next = near((await pool(use, 16, async q => q.children?.length ? Promise.all(q.children.map(L.node)) : [q])).flat()), m = sum(next.map(q => size(q) * L.share(q))); if (m > most || !next.length) break; many = m; if (next.every(q => use.includes(q))) break; use = next; }
  if (!use.length || use.length > 260 || stop.aborted) return null; const deg = R * RAD * P.k; let lost = 0;
  const list = await pool(use, 16, async q => {
    const at = `${src.layer}/nodes/${q.resourceId}/`, [g, c] = await Promise.all([ask(at + 'geometries/0', stop), src.kinds ? ask(at + 'attributes/8', stop) : null]); if (!g) { lost++; return null; }
    try { const p = readLepcc(g), { x, y } = p; for (let i = 0; i < p.n; i++) if (src.globe) { x[i] = (x[i] - P.lon) * deg; y[i] = (mercY(y[i]) - P.y) * P.k; } else { x[i] = (x[i] - P.x) * P.k; y[i] = (y[i] - P.y) * P.k; } p.kind = c?.length === p.n ? c : null; return p; } catch { lost++; return null; }
  });
  return stop.aborted || lost > use.length * 0.1 ? null : { list: list.filter(Boolean), kinds: src.kinds, dense: sum(use.map(q => size(q) * L.share(q))) / (4 * half[0] * half[1]), whole: !lost };
}

/** A crane, a wire or a bird is what hangs high in the air without a roof close below it: those points get the class of noise. Low ones stay, as many a castle wall has no class either. */
function tidy(cloud, base, [hx, hy]) {
  if (!cloud.kinds) return cloud; const w = Math.ceil(2 * hx) + 3, h = Math.ceil(2 * hy) + 3, high = new Float32Array(w * h).fill(-1e9), cell = (p, i) => { const x = Math.floor(p.x[i] + hx) + 1, y = Math.floor(p.y[i] + hy) + 1; return x > 0 && y > 0 && x < w - 1 && y < h - 1 ? y * w + x : -1; };
  for (const p of cloud.list) if (p.kind) for (let i = 0; i < p.n; i++) if (p.kind[i] === 6) { const o = cell(p, i); if (o >= 0 && p.z[i] > high[o]) high[o] = p.z[i]; }
  for (const p of cloud.list) if (p.kind) for (let i = 0; i < p.n; i++) if (p.kind[i] < 2) { const o = cell(p, i); if (o < 0 || !(p.z[i] - base.at(p.x[i], p.y[i]) > 8)) continue; let near = -1e9; for (const q of [0, 1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1]) near = Math.max(near, high[o + q]); if (p.z[i] > near + 3) p.kind[i] = 18; } return cloud;
}
/** A field out of points: each cell keeps the middle of those near its highest one; ox, oy: how far beside the middle of the cell that lies. Trees, wires and birds are left out where the cloud knows them. The cells lie along the direction c, s. */
function raster(list, F, c = 1, s = 0) {
  const { w, h, d, z } = F, n = w * h, S = new Float32Array(n), N = new Uint16Array(n), ox = F.ox = new Float32Array(n), oy = F.oy = new Float32Array(n), each = fn => { for (const p of list) for (let i = 0; i < p.n; i++) { const k = p.kind ? p.kind[i] : 0; if (k > 2 && k < 6 || k === 7 || k === 18) continue; const u = (p.x[i] * c + p.y[i] * s - F.x0) / d, v = (p.y[i] * c - p.x[i] * s - F.y0) / d, x = Math.round(u), y = Math.round(v); if (x >= 0 && y >= 0 && x < w && y < h) fn(y * w + x, p.z[i], u - x, v - y); } };
  each((o, v) => { if (!(z[o] >= v)) z[o] = v; }); each((o, v, a, b) => { if (v > z[o] - 0.6 - d) { S[o] += v - z[o]; ox[o] += a; oy[o] += b; N[o]++; } }); for (let o = 0; o < n; o++) if (N[o]) { z[o] += S[o] / N[o]; ox[o] /= N[o]; oy[o] /= N[o]; } return F;
}
/** The laser also hits the walls: single heights between the eaves and the street, close below an edge that is far above them. They say nothing about roofs, so their cells become empty. */
function bare(F) {
  const { w, h, d, z } = F, out = []; for (let j = 4; j < h - 4; j++) for (let i = 4; i < w - 4; i++) {
    const o = j * w + i, v = z[o]; if (v !== v) continue; let near = -1e9, high = -1e9, low = 1e9, like = 0; for (let b = -4; b < 5; b++) for (let a = -4; a < 5; a++) { const q = z[o + b * w + a], r = Math.max(Math.abs(a), Math.abs(b)); if (q !== q || !r) continue; if (q < low) low = q; if (r < 3 && q > high) high = q; if (r < 2) { if (q > near) near = q; if (Math.abs(q - v) < 1.1) like++; } }
    if (like < 3 && v - low > 2.2 && (near - v > 16 * d + 1 || high - v > 32 * d + 2)) out.push(o);
  } for (const o of out) { z[o] = NaN; F.ox[o] = F.oy[o] = 0; }
  // and a cell of which the edge of a roof covers less than half belongs to the street: then its points lie on the inner side. Corners stay
  const part = []; for (let j = 4; j < h - 4; j++) for (let i = 4; i < w - 4; i++) { const o = j * w + i; for (const [s, t, k] of [[1, w, F.ox[o]], [-1, w, -F.ox[o]], [w, 1, F.oy[o]], [-w, 1, -F.oy[o]]]) if (k < -0.25 && Math.abs(z[o] - z[o - s]) < 2.2 && !(z[o] - z[o - s + t] > 2.2 || z[o] - z[o - s - t] > 2.2)) { let q = o + s, n = 0; while (z[q] !== z[q] && n++ < 3) q += s; if (z[o] - z[q] > 2.2) { part.push([o, z[q]]); break; } } }
  for (const [o, v] of part) { z[o] = v; F.ox[o] = F.oy[o] = 0; } return F;
}
/** Empty cells take the middle of their neighbours, round by round from the edge of the gap. */
function mend(F, rounds) {
  const { w, h, z } = F; for (let r = 0; r < rounds; r++) { const todo = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (z[o] === z[o]) continue; const l = []; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (i + a >= 0 && i + a < w && j + b >= 0 && j + b < h) { const v = z[o + b * w + a]; if (v === v) l.push(v); } if (l.length > 2) todo.push([o, l.sort((p, q) => p - q)[l.length >> 1]]); } if (!todo.length) break; for (const [o, v] of todo) z[o] = v; } return F;
}

// ---------------------------------------------------------------- roofs out of samples

/** The walls of an outline as lines: where they start, which way they run and how long they are; `end` is the short side of a wing, which may carry a gable. */
function wallsOf(rings) {
  const out = []; for (const r of rings) {
    const n = r.length, W = r.map((p, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; return { x: p[0], y: p[1], l, ux: (q[0] - p[0]) / l, uy: (q[1] - p[1]) / l, end: false }; }).filter(w => w.l > 0.05), m = W.length;
    W.forEach((w, i) => { const a = W[(i + m - 1) % m], b = W[(i + 1) % m]; w.end = a.ux * w.uy - a.uy * w.ux > 0.6 && w.ux * b.uy - w.uy * b.ux > 0.6 && a.ux * b.ux + a.uy * b.uy < -0.75 && w.l < 2.2 * Math.min(a.l, b.l); }); out.push(...W);
  }
  return out;
}
/** Metres from a point to the nearest of these walls. */
const toWall = (x, y, W) => { let d = 1e9; for (const w of W) { const a = x - w.x, b = y - w.y, u = clamp(a * w.ux + b * w.uy, 0, w.l), v = (a - u * w.ux) ** 2 + (b - u * w.uy) ** 2; if (v < d) d = v; } return Math.sqrt(d); };
const holds = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** The direction most walls keep to, radians, within 45 degrees of the x axis. */
const grain = W => { let a = 0, b = 0; for (const w of W) { const t = 4 * Math.atan2(w.uy, w.ux); a += w.l * Math.cos(t); b += w.l * Math.sin(t); } return Math.atan2(b, a) / 4; };

/**
 * Every roof with straight slopes that houses.js could put on an outline: { shape, f, T, dir, along }. f is how far each of the spots x, y lies from the eaves, so its height is eaves + pitch * f; T is the most f can be.
 * dir (radians) points downhill; a ridge runs across it.
 */
function roofs(rings, W, x, y) {
  const n = x.length, all = new Float64Array(n), out = []; for (let i = 0; i < n; i++) all[i] = toWall(x[i], y[i], W);
  // the middle of the roof is where all walls are far away
  let T = 0, m = [0, 0]; for (let i = 0; i < n; i++) if (all[i] > T) { T = all[i]; m = [x[i], y[i]]; } for (let s = Math.max(0.5, T / 6); s > 0.04; s /= 2) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const p = [m[0] + a * s, m[1] + b * s]; if (holds(rings, ...p)) { const d = toWall(...p, W); if (d > T) { T = d; m = p; } } }
  out.push({ shape: 'hipped', f: all, T, dir: null, along: null });
  // gables: either all short ends of the wings, or only those that the ridge runs into. A plain box has one across and one along
  const box = rings.length === 1 && W.length === 4 && W.every(w => w.end || w.l > 4.4 * T), ends = W.filter(w => w.end), a = grain(W), run = (t, w) => Math.abs(w.ux * Math.cos(t) + w.uy * Math.sin(t)), seen = new Set();
  if (ends.length || box) for (const way of box ? [0, 1] : [null, 0, 1]) {
    const t = a + (way || 0) * Math.PI / 2, gone = (box ? W : ends).filter(w => way === null || run(t, w) < 0.7), rest = W.filter(w => !gone.includes(w)), key = gone.map(w => W.indexOf(w)).join(); if (!gone.length || rest.length < 2 || seen.has(key)) continue; seen.add(key);
    const f = new Float64Array(n); let top = 0; for (let i = 0; i < n; i++) { f[i] = toWall(x[i], y[i], rest); if (f[i] > top) top = f[i]; } if (box) top = Math.abs((rest[0].x - rest[1].x) * -Math.sin(t) + (rest[0].y - rest[1].y) * Math.cos(t)) / 2;
    const len = k => sum(W.filter(w => run(t, w) > 0.7 === k).map(w => w.l)); out.push({ shape: 'gabled', f, T: top, dir: way === null ? null : t + Math.PI / 2, along: box ? len(true) >= len(false) : null });
  }
  for (let k = 0; k < 4; k++) { const t = a + k * Math.PI / 2, c = Math.cos(t), s = Math.sin(t), v = rings[0].map(p => p[0] * c + p[1] * s), hi = Math.max(...v), f = new Float64Array(n); for (let i = 0; i < n; i++) f[i] = hi - x[i] * c - y[i] * s; out.push({ shape: 'skillion', f, T: hi - Math.min(...v), dir: t, along: null }); }
  return out;
}

/** The share by which samples miss the roof a + b f: whatever is more than `tol` off (a tree above it, a chimney, a yard) counts as one whole miss, however far off it is. Every `w`th sample is asked. */
const miss = (z, f, a, b, tol, w = 1) => { let c = 0, m = 0; for (let i = 0; i < z.length; i += w, m++) { const d = Math.abs(z[i] - a - b * f[i]) / tol; c += d < 1 ? d : 1; } return c / m; };
/** The samples from the lowest f to the highest, sorted into 64 heaps, which is good enough here and much faster than properly. */
function heaps(f) { const n = f.length, at = new Uint32Array(65), out = new Uint32Array(n); let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { if (f[i] < lo) lo = f[i]; if (f[i] > hi) hi = f[i]; } const k = 63.999 / (hi - lo || 1); for (let i = 0; i < n; i++) at[(f[i] - lo) * k + 1 | 0]++; for (let i = 1; i < 65; i++) at[i] += at[i - 1]; for (let i = 0; i < n; i++) out[at[(f[i] - lo) * k | 0]++] = i; return out; }
/** z = a + b f for most of the samples. Pairs of a low and a high one propose, others vote, then all that agree settle it. */
function line(f, z, tol, most) {
  const n = z.length, order = heaps(f), k = Math.max(1, Math.floor(n * 0.4)), few = Math.max(1, Math.floor(n / 110)); let best = null;
  const offer = (a, b, w) => { if (!(b >= 0 && b <= most)) return; const c = miss(z, f, a, b, tol, w); if (!best || c < best.c) best = { a, b, c }; };
  for (let t = 0; t < 24; t++) { const i = order[t * 7919 % k], j = order[n - 1 - t * 4001 % k], d = f[j] - f[i]; if (d > 0.3) { const b = (z[j] - z[i]) / d; offer(z[i] - b * f[i], b, few); } } if (best) best.c = miss(z, f, best.a, best.b, tol);
  for (let t = 0; t < 3 && best; t++) { let m = 0, F = 0, Z = 0, FF = 0, FZ = 0; for (let i = 0; i < n; i++) if (Math.abs(z[i] - best.a - best.b * f[i]) < tol) { m++; F += f[i]; Z += z[i]; FF += f[i] * f[i]; FZ += f[i] * z[i]; } const d = m * FF - F * F; if (m < 3 || d < 1e-6) break; const b = (m * FZ - F * Z) / d; offer((Z - b * F) / m, b, 1); }
  return best;
}
/** One level for most of the samples: the middle of the fullest step of 2 tol. */
function level(z, tol) {
  const s = Float64Array.from(z).sort(), n = s.length, all = new Float64Array(n + 1); for (let i = 0; i < n; i++) all[i + 1] = all[i] + s[i]; const from = v => { let lo = 0, hi = n; while (lo < hi) { const m = lo + hi >> 1; if (s[m] < v) lo = m + 1; else hi = m; } return lo; };
  let best = null; for (let k = 1; k < 20; k++) { let a = s[Math.floor(n * k / 20)]; for (let t = 0; t < 2; t++) { const i = from(a - tol), j = from(a + tol); if (j > i) a = (all[j] - all[i]) / (j - i); } const i = from(a - tol), m = from(a), j = from(a + tol), c = (n - j + i + (a * (m - i) - all[m] + all[i] + all[j] - all[m] - a * (j - m)) / tol) / n; if (!best || c < best.c) best = { a, c }; } return best;
}
/** A mansard as houses.js builds it: steep up to 72 % of its height, then nearly flat. */
const mansard = (d, T, H) => { const t = clamp(0.7 * H / 2.6, T * 0.06, T * 0.45); return d < t ? 0.72 * d / t : 0.72 + 0.28 * Math.min(1, (d - t) / (T - t)); };

/** The steepest pitch of each shape, rise over run, and what a shape has to be better by than the simpler ones. */
const STEEP = { hipped: 3.7, gabled: 3.7, skillion: 0.9 }, DEAR = { flat: 0, hipped: 0.03, gabled: 0.03, skillion: 0.05, mansard: 0.07 };
/** The roof that fits samples {x, y, z} well inside an outline best: { shape, eaves, top, dir, along, c: the share that misses it, off: metres it is wrong in the mean }. */
function roofFor(rings, W, S, tol) {
  const { x, y, z } = S, n = z.length, flat = level(z, tol), list = [{ shape: 'flat', eaves: flat.a, top: flat.a, c: flat.c, of: () => flat.a }], all = roofs(rings, W, x, y), { f, T } = all[0];
  for (const q of all) { const r = line(q.f, z, tol, STEEP[q.shape]), H = r ? r.b * q.T : 0; if (H > 0.8 && (q.shape !== 'skillion' || H < 5)) list.push({ shape: q.shape, eaves: r.a, top: r.a + H, dir: q.dir, along: q.along, c: r.c + DEAR[q.shape], of: i => r.a + r.b * q.f[i] }); }
  if (T > 2.5) { let H = 4.5, r = null, g = null; for (let i = 0; i < 2; i++) { g = f.map(d => mansard(d, T, H)); r = line(g, z, tol, 14); if (!r) break; H = clamp(r.b, 1.5, 12); } if (r && r.b > 2.2) list.push({ shape: 'mansard', eaves: r.a, top: r.a + r.b, dir: null, along: null, c: r.c + DEAR.mansard, of: i => r.a + r.b * g[i] }); }
  // where no roof fits well, a wide house has rather a ridge than one slope from wall to wall
  list.sort((p, q) => p.c - q.c); const doubt = T > 3.5 ? 0.14 * clamp((list[0].c - 0.45) / 0.2, 0, 1) : 0, worth = q => q.c + (q.shape === 'skillion' ? doubt : 0); if (doubt) list.sort((p, q) => worth(p) - worth(q)); const best = list[0]; let off = 0; for (let i = 0; i < n; i++) off += Math.min(5, Math.abs(z[i] - best.of(i))); return { ...best, off: off / n, list };
}

/** Cuts an outline along the line x cos t + y sin t = c: the pieces before it and those behind it, each with its yards. */
function cut(rings, t, c) {
  const C = Math.cos(t), s = Math.sin(t), out = [[], []], runs = [[], []], yards = [[], []], cross = [], side = p => +(p[0] * C + p[1] * s - c > -1e-7);
  for (const r of rings) {
    const n = r.length, first = r.findIndex((p, i) => side(p) !== side(r[(i + n - 1) % n])); if (first < 0) { if (ringArea(r) > 0) out[side(r[0])].push([r]); else yards[side(r[0])].push(r); continue; }
    // the ring falls into runs that stay on one side; where one ends at the line, the next begins
    const own = []; for (let k = 0; k < n; k++) { const p = r[(first + k) % n]; if (!k || side(p) !== own.at(-1).side) { const q = r[(first + k + n - 1) % n], v = q[0] * C + q[1] * s - c, w = p[0] * C + p[1] * s - c, u = clamp(v / (v - w || 1), 0, 1), x = [q[0] + (p[0] - q[0]) * u, q[1] + (p[1] - q[1]) * u]; own.push({ side: side(p), pts: [], from: { p: x, at: x[1] * C - x[0] * s } }); } own.at(-1).pts.push(p); }
    own.forEach((q, k) => { q.to = own[(k + 1) % own.length].from; cross.push(q.from); runs[q.side].push(q); });
  }
  // along the line the house lies between the first and the second crossing, the third and the fourth, and so on: that is where the new walls go
  cross.sort((p, q) => p.at - q.at).forEach((x, i) => { x.i = i; });
  for (const k of [0, 1]) {
    const todo = new Set(runs[k]); for (const a of todo) { const ring = []; let l = a; while (l && todo.delete(l)) { ring.push(l.from.p, ...l.pts, l.to.p); const mate = cross[l.to.i ^ 1]; l = runs[k].find(q => q.from === mate); } const r = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; }); if (r.length > 2 && ringArea(r) > 0.5) out[k].push([r]); }
    for (const y of yards[k]) out[k].find(o => holds([o[0]], y[0][0], y[0][1]))?.push(y);
  }
  return out;
}
/** Samples as {x, y, z}: those of a list of triples, and some of them. */
function samples(l) { const n = l.length, o = { x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) }; for (let i = 0; i < n; i++) [o.x[i], o.y[i], o.z[i]] = l[i]; return o; }
function only(S, use) { const l = []; for (let i = 0; i < S.z.length; i++) if (use(i)) l.push(i); return { x: Float64Array.from(l, i => S.x[i]), y: Float64Array.from(l, i => S.y[i]), z: Float64Array.from(l, i => S.z[i]) }; }
/**
 * A high front with a low wing behind it is one outline on the map. It is cut in two along its walls where the samples jump, as long as that makes the roofs clearly fit better.
 * -> [{ rings, walls, fit }], one entry when nothing is to be cut. The search asks every k-th sample, the roofs that come out of it all of them.
 */
function pieces(rings, walls, S, fitter, least, few = 30) {
  const n = S.z.length, k = Math.ceil(n / 240), T = k > 1 ? only(S, i => i % k === 0) : S, fit = fitter(rings, walls, S); if (n < few || fit.off < least) return [{ rings, walls, fit }];
  const parts = split(rings, walls, T, k > 1 ? fitter(rings, walls, T) : fit, fitter, least, 0, Math.min(few, 30)); if (parts.length === 1) return [{ rings, walls, fit }];
  for (const q of parts) if (k > 1) { const l = only(S, i => holds(q.rings, S.x[i], S.y[i])); if (l.z.length > 4) q.fit = fitter(q.rings, q.walls, l); } return parts;
}
function split(rings, walls, S, fit, fitter, least, depth, few) {
  const whole = [{ rings, walls, fit }], n = S.z.length, side = Math.min(6, Math.floor(few / 4)); if (depth > 4 || n < few || fit.off < least) return whole;
  const a = grain(walls), tries = [], wings = []; for (const t of [a, a + Math.PI / 2]) {
    const C = Math.cos(t), s = Math.sin(t), p = Array.from(S.z, (z, i) => [S.x[i] * C + S.y[i] * s, z]).sort((q, r) => q[0] - r[0]), Z = sum(p.map(q => q[1])), gain = []; let left = 0; for (let i = 0; i < n - 1; i++) { left += p[i][1]; const k = i + 1; gain.push(left * left / k + (Z - left) ** 2 / (n - k) - Z * Z / n); }
    // a jump near a corner of the outline is a jump at that corner
    for (let k = 0; k < 2; k++) { let j = -1; for (let i = side; i < n - 1 - side; i++) if (gain[i] > (j < 0 ? 0 : gain[j]) && p[i + 1][0] - p[i][0] > 1e-6 && tries.every(q => q.t !== t || Math.abs(q.c - p[i][0]) > 2)) j = i; if (j < 0) break; const at = (p[j][0] + p[j + 1][0]) / 2; let c = at, near = 1.1; for (const r of rings) for (const q of r) { const v = q[0] * C + q[1] * s; if (Math.abs(v - at) < near) { near = Math.abs(v - at); c = v; } } tries.push({ t, c, gain: gain[j] }); }
    // and where a wing meets the house, the outline has a corner that points inwards
    for (const r of rings) r.forEach((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], ux = q[0] - a[0], uy = q[1] - a[1], vx = b[0] - q[0], vy = b[1] - q[1], c = q[0] * C + q[1] * s; if (ux * vy - uy * vx > -0.5 * Math.hypot(ux, uy) * Math.hypot(vx, vy) || wings.concat(tries).some(o => o.t === t && Math.abs(o.c - c) < 1)) return; const j = p.findIndex(o => o[0] > c) - 1; if (j >= side && j < n - 1 - side) wings.push({ t, c, gain: gain[j] }); });
  }
  const most = (l, k) => l.sort((p, q) => q.gain - p.gain).slice(0, k); let best = null; for (const { t, c } of [...most(tries, 3), ...most(wings, 3)]) {
    const parts = cut(rings, t, c).flat().map(r => ({ rings: r, walls: wallsOf(r) })); if (parts.length < 2 || parts.length > 5 || parts.some(q => { const m = sum(q.rings.map(ringArea)); return m < 9 || 4 * m / sum(q.walls.map(w => w.l)) < 1.9; })) continue;
    let off = 0, seen = 0; for (const q of parts) { q.S = only(S, i => holds(q.rings, S.x[i], S.y[i])); if (q.S.z.length < Math.min(5, side)) { off = 1e9; break; } q.fit = fitter(q.rings, q.walls, q.S); off += q.fit.off * q.S.z.length; seen += q.S.z.length; } off /= seen || 1; if (off < (best ? best.off : fit.off - Math.max(0.2, fit.off * 0.18))) best = { off, parts };
  }
  return best ? best.parts.flatMap(q => split(q.rings, q.walls, q.S, q.fit, fitter, least, depth + 1, few)) : whole;
}

/** Fills an outline into a field of whole numbers; tell(k, x, y) hears about every spot. */
function put(F, id, rings, v, tell) {
  let y0 = 1e9, y1 = -1e9; for (const p of rings[0]) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let j = Math.max(0, Math.ceil((y0 - F.y0) / F.d)); j <= Math.min(F.h - 1, Math.floor((y1 - F.y0) / F.d)); j++) {
    const y = F.y0 + j * F.d, xs = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i][1] > y) !== (r[k][1] > y)) xs.push(r[i][0] + (r[k][0] - r[i][0]) * (y - r[i][1]) / (r[k][1] - r[i][1])); xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - F.x0) / F.d)); i <= Math.min(F.w - 1, Math.floor((xs[k + 1] - F.x0) / F.d)); i++) { const o = j * F.w + i; if (id) id[o] = v; if (tell) tell(o, F.x0 + i * F.d, y); }
  }
}

/** How far the outlines of the map lie beside the scan, metres: the shift with which most is high just inside the walls and low just outside. high(x, y) -> 0 to 1. */
function shiftOf(list, high, most = 3) {
  const P = []; for (const o of list) if (!o.b.part && o.m2 > 40 && o.m2 < 4000) for (const w of o.walls) for (let u = 1; u < w.l - 0.5; u += 2.5) P.push([w.x + u * w.ux, w.y + u * w.uy, -w.uy, w.ux]); if (P.length < 40) return [0, 0];
  const some = P.filter((_, i) => i % Math.ceil(P.length / 6000) === 0), g = 1.2, worth = (a, b) => { let v = 0; for (const [x, y, nx, ny] of some) { const q = high(x + a + nx * g, y + b + ny * g) - high(x + a - nx * g, y + b - ny * g); if (q === q) v += q; } return v / some.length; };
  let best = [0, 0], c = worth(0, 0) + 0.004; for (let s = 1; s > 0.1; s /= 2) for (let round = 0, go = true; go && round < 6; round++) { go = false; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const p = [best[0] + a * s, best[1] + b * s]; if (Math.hypot(...p) > most) continue; const v = worth(...p); if (v > c) { c = v; best = p; go = true; } } }
  // where the walls of the scan are sharp, a whole patch of shifts is equally good: the middle of it is meant
  let X = 0, Y = 0, S = 0; for (let b = -1.5; b < 1.6; b += 0.5) for (let a = -1.5; a < 1.6; a += 0.5) { const p = [best[0] + a, best[1] + b], k = Math.max(0, worth(...p) / c - 0.95); X += k * p[0]; Y += k * p[1]; S += k; } return S && c > 0.05 ? [+(X / S).toFixed(2), +(Y / S).toFixed(2)] : best;
}
/** A point of an outline, near its middle. */
const inside = o => { const r = o.rings[0], m = [sum(r.map(p => p[0])) / r.length, sum(r.map(p => p[1])) / r.length]; return holds(o.rings, ...m) ? m : [o.walls[0].x + o.walls[0].ux * o.walls[0].l / 2 - o.walls[0].uy * 0.3, o.walls[0].y + o.walls[0].uy * o.walls[0].l / 2 + o.walls[0].ux * 0.3]; };
const middle = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
/** A height that somebody measured, and not floors times three metres: those come out with odd decimals. */
const exact = b => b.known && !b.measured && (b.exact ?? !(b.levels > 0 && (Math.abs((b.h - b.roof.h) / b.levels - 3.1) < 0.01 || Math.abs(b.h * 10 - Math.round(b.h * 10)) > 0.02)));

/**
 * Gives the records of osm.js (rings in mm on the piece) the heights and roofs that were measured: sets h, roof {shape, h, dir, along}, known and measured in place. toLngLat(x, y) -> [lon, lat]; flat: how
 * usual flat roofs are in this part of the world, see flatRoofs in city.js.
 * A house that is not in the scan, or that no simple roof fits, keeps what it had, and so does a part whose height the map knows, unless that is wrong by more than a third.
 * -> { n: how many got a height, roofs: how many a roof, source, credit, shift: how far the outlines lay beside the scan }
 */
export function measure(records, surface, { toLngLat, groundAt, flat = 0 } = {}) {
  const out = { n: 0, roofs: 0, source: surface?.source || '', credit: surface?.credit || '', shift: [0, 0] }; if (!surface?.plane || !records?.length || !toLngLat) return out;
  // whole metres and a flat roof are a guess; where the scan is fine it knows better
  const { plane: P, top, base, blocks: B } = surface, list = [], rough = top?.d <= 1.2;
  // a tower that is only guessed from the height on the map waits: where the house was measured, the scan knows better
  const made = records.filter(b => b.made); for (const b of made) records.splice(records.indexOf(b), 1);
  records.forEach((b, i) => { try {
    const rings = b.rings.map(r => r.map(p => P.xy(...toLngLat(p[0], p[1])))), [x, y] = b.rings[0][0], a = P.xy(...toLngLat(x, y)), c = P.xy(...toLngLat(x + 1, y)), ux = c[0] - a[0], uy = c[1] - a[1], k = ux * ux + uy * uy; if (rings[0].length < 3 || !rings.flat(2).every(Number.isFinite)) return;
    // the way back to the piece, for outlines that get cut
    list.push({ b, i, rings, walls: wallsOf(rings), turn: Math.atan2(uy, ux), m2: b.area * k, sure: b.part && exact(b) && !(rough && Number.isInteger(b.h) && /^(flat)?$/.test(b.roof.shape)), drawn: { ...b.roof, ...(b.roof.guess && rough ? { shape: '' } : {}) }, mm: p => { const u = p[0] - out.shift[0] - a[0], v = p[1] - out.shift[1] - a[1]; return [x + (u * ux + v * uy) / k, y + (v * ux - u * uy) / k]; }, k });
  } catch { /* a record without an outline */ } });
  for (const o of list) o.made = !o.b.part && made.find(b => b.of === o.b.of) || null;
  const land = base ? (x, y) => base.at(x, y) : groundAt ? (x, y) => groundAt(...P.back(x, y)) : null, block = B && ((x, y) => { const i = Math.round((x - B.x0) / B.d), j = Math.round((y - B.y0) / B.d); return i < 0 || j < 0 || i >= B.w || j >= B.h ? 0 : B.id[j * B.w + i]; });
  out.shift = shiftOf(list, B ? (x, y) => +!!block(x, y) : top && land ? (x, y) => clamp((top.at(x, y) - land(x, y) - 1) / 4, 0, 1) : () => 0);
  for (const o of list) { for (const r of o.rings) for (const p of r) { p[0] += out.shift[0]; p[1] += out.shift[1]; } for (const w of o.walls) { w.x += out.shift[0]; w.y += out.shift[1]; } }
  /** The height it stands on: in the middle of its walls, as houses.js counts it. */
  const foot = o => { if (land) { const l = o.rings[0].map(p => land(p[0], p[1])).filter(z => z === z); return l.length ? sum(l) / l.length : NaN; } const l = []; for (const w of o.walls) for (const g of [1.5, 3, 5]) l.push(top.at(w.x + w.l / 2 * w.ux + g * w.uy, w.y + w.l / 2 * w.uy - g * w.ux)); const s = l.filter(z => z === z).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length * 0.2)] : NaN; };
  const set = (o, h, f) => {
    const { b } = o; if (!(h > 1.5) || o.sure && !(Math.abs(h - b.h) > Math.max(b.h, h) / 3)) return; b.h = +h.toFixed(2); if (b.min > b.h - 1) b.min = 0; if (!b.measured) out.n++; b.known = b.measured = true;
    if (!f) { if (b.roof.h > b.h * 0.7) b.roof.h = +(b.h * 0.7).toFixed(2); return; } if (f.shape !== 'flat' && !o.roof) { out.roofs++; o.roof = true; }
    b.roof = { shape: f.shape, h: +clamp(f.top - f.eaves, 0, h * 0.9).toFixed(2), dir: Number.isFinite(f.dir) ? +(((f.dir - o.turn) / RAD % 360 + 360) % 360).toFixed(1) : f.way ?? null, along: f.along ?? null };
  };
  /** Several houses in one outline: the record keeps the biggest, the others follow at the end of the list. */
  const share = (o, parts) => { const m2 = q => sum(q.rings.map(ringArea)), [first, ...rest] = parts.sort((p, q) => m2(q) - m2(p)), to = (q, w) => { q.b = w; w.rings = q.rings.map(r => r.map(o.mm)); w.area = m2(q) / o.k; q.m2 = m2(q); q.turn = o.turn; q.mm = o.mm; q.k = o.k; q.up = o; q.drawn = o.drawn; q.wide = 4 * q.m2 / sum(q.walls.map(l => l.l)); q.g = foot(q); return q; }, more = rest.map(q => { const w = { ...o.b, roof: { ...o.b.roof }, levels: 0 }; q.i = records.push(w) - 1; return to(q, w); }); Object.assign(o, first); to(o, o.b); o.up = null; list.push(...more); return [o, ...more]; };
  // narrow parts show the scan nothing of themselves, and of parts that stand over each other it sees only the highest
  for (const o of list) { const { b } = o; o.g = foot(o); o.was = b.h; o.wide = 4 * o.m2 / Math.max(1, sum(o.walls.map(w => w.l))); o.fixed = o.sure && (o.wide < 8 || list.some(q => q !== o && q.b.part && q.b.of === b.of && holds(o.rings, ...inside(q)))) || /tower|chimney/.test(b.kind) && exact(b) || b.part && b.known && o.wide < 4; }
  for (const step of [() => B && official(list, B, block, land, set), () => top && land && (top.d <= 1.2 ? scanned : blurred)(list, top, land, set, share, records, flat)]) try { step(); } catch { /* what was measured so far is still true */ }
  // a turret or a porch of which only the floors are known gets floors as high as those of the house it belongs to
  for (const o of list) if (o.b.part && o.b.known && !o.b.measured && !o.sure) { const [x, y] = inside(o); let on = null, near = 25; for (const q of list) if (q !== o && !q.up && q.b.of === o.b.of && q.b.measured && q.wide >= 4) { const d = holds(q.rings, x, y) ? 0 : toWall(x, y, q.walls); if (d < near) { near = d; on = q; } } if (!on) continue; const k = clamp(on.b.h / on.was, 0.75, 1.7), { b } = o; b.h = +(b.h * k).toFixed(2); b.min = +(b.min * k).toFixed(2); b.measured = true; }
  for (const b of made) if (!records.some(q => q.of === b.of && q.part && q.kind === 'tower' && q.h > 0.6 * b.h) && !list.some(o => o.made === b && (o.b.h > 0.75 * b.h || o.peak < o.b.h + 3))) records.push(b);
  if (surface.tell) surface.tell(list); return out;
}

/** The official height of these is that of their tower, which says nothing about the rest. */
const steeple = b => /church|castle/.test(b.kind) && !b.part;

/** Roofs that no fit knows, and that somebody has therefore seen with their own eyes. */
const SPECIAL = /pyramidal|cone|dome|onion|round|gambrel|half-hipped/;
/** Of the roofs that fit, the one that the map names, as long as it fits nearly as well as the best. A spire, a dome or a round roof stays what it is and never gets flatter. */
function asDrawn({ drawn: r, b }, f, slack) {
  if (SPECIAL.test(r.shape) || r.shape && b.kind === 'tower') return { ...f, shape: r.shape, eaves: f.top - Math.max(r.h, f.top - f.eaves), dir: null, along: r.along, way: r.dir };
  return f.list?.find(q => q.shape === r.shape && q.c < f.c + slack) || f;
}

/** Heights out of the building list of a survey office: one for every block, from its lowest ground to its highest point. */
function official(list, B, block, land, set) {
  // the lowest ground of each block; houses.js counts from the middle one
  const low = new Float32Array(B.list.length).fill(1e9); if (land) for (let j = 0; j < B.h; j += 3) for (let i = 0; i < B.w; i += 3) { const k = B.id[j * B.w + i]; if (k) low[k] = Math.min(low[k], land(B.x0 + i * B.d, B.y0 + j * B.d)); }
  for (const o of list) {
    const x = o.rings[0].map(p => p[0]), y = o.rings[0].map(p => p[1]), d = clamp(Math.sqrt(o.m2) / 9, 0.5, 4), n = new Map(); let all = 0; for (let v = Math.min(...y) + d / 2; v < Math.max(...y); v += d) for (let u = Math.min(...x) + d / 2; u < Math.max(...x); u += d) if (holds(o.rings, u, v)) { all++; const k = block(u, v); if (k) n.set(k, (n.get(k) || 0) + 1); }
    const by = [...n].sort((p, q) => q[1] - p[1]); if (!by.length || sum(by.map(q => q[1])) < all * 0.45) continue;
    const [k] = by[0], [H, use] = B.list[k]; o.block = k; o.use = use; o.high = H + (o.g === o.g && low[k] < 1e8 ? Math.min(0, low[k] - o.g) : 0);
  }
  // the height of a block is that of its highest point. A part, or a house that is only a corner of the block, need not reach it
  const biggest = new Map(); for (const o of list) if (o.block) { const q = biggest.get(o.block); if (!q || o.m2 > q.m2) biggest.set(o.block, o); }
  for (const o of list) if (o.high) { const { b } = o; if (o.fixed || steeple(b) || b.part && (o.sure || biggest.get(o.block) !== o)) continue; if (USES[o.use] && /^(other|house|flats|shed|garage)$/.test(b.kind) && !b.part) b.kind = USES[o.use]; set(o, o.high, null); }
}

/** A tower that is only a point on the map. */
const pointed = o => o.b.kind === 'tower' && /^n/.test(o.b.id);

/** Heights and roofs out of a fine scan. */
function scanned(list, top, land, set, share, records) {
  // every spot belongs to the smallest outline around it, so a tower that is a part of its own does not lift the church. Of a tower that is a point nobody knows the outline
  const who = new Int32Array(top.w * top.h).fill(-1), spots = new Map(); for (const o of list.slice().sort((p, q) => q.m2 - p.m2)) if (!pointed(o)) put(top, who, o.rings, o.i); for (let k = 0; k < who.length; k++) if (who[k] >= 0) { const l = spots.get(who[k]); if (l) l.push(k); else spots.set(who[k], [k]); }
  const done = []; for (const o of list.slice()) {
    const all = spots.get(o.i) || [], { g } = o; if (o.fixed || all.length < 6 || !(g === g) || o.b.part && o.b.known && all.length * top.d * top.d < o.m2 * 0.5) continue;
    // not too near to the walls, where the scan is half roof and half street; and in big buildings not every sample
    const wide = 4 * o.m2 / Math.max(1, sum(o.walls.map(w => w.l))), edge = Math.min(1, wide * 0.16), take = Math.max(1, Math.ceil(all.length / (top.d < 0.8 ? 600 : 300))), L = [], tall = o.m2 > 60 ? slim(o, all, top) : null;
    for (let k = 0; k < all.length; k += take) { const x = top.x0 + all[k] % top.w * top.d, y = top.y0 + Math.floor(all[k] / top.w) * top.d, z = top.z[all[k]]; if (z === z && !tall?.has(all[k]) && toWall(x, y, o.walls) >= edge) L.push([x, y, z - g]); }
    const S = samples(L); if (S.z.length < 5 || middle(S.z) < 1.8) continue;      // not there any more, or not yet
    // a narrow tower comes out too low rather than too high: its highest samples count
    if (/tower|chimney/.test(o.b.kind)) { const s = S.z.sort(), h = s[Math.floor(s.length * 0.97)], r = o.drawn; set(o, h, r.shape ? { shape: r.shape, top: h, eaves: h - r.h, way: r.dir, along: r.along } : null); continue; }
    const parts = o.sure || SPECIAL.test(o.drawn.shape) ? [{ fit: roofFor(o.rings, o.walls, S, 0.5) }] : pieces(o.rings, o.walls, S, (r, w, s) => roofFor(r, w, s, 0.5), 0.6);
    if (parts.length === 1) { o.fit = asDrawn(o, parts[0].fit, 0.12); if (o.fit.c > 0.72 && !o.drawn.shape) { const l = S.z.slice().sort(), q = k => l[Math.floor(l.length * k)]; set(o, q(0.93), { shape: '', top: q(0.93), eaves: q(0.3), dir: null, along: null }); } else set(o, o.fit.top, o.fit); done.push([o, all, [o], o.rings]); } else { const { rings } = o, qs = share(o, parts); done.push([o, all, qs, rings]); for (const q of qs) { const f = q.fit, d = g - q.g; f.top += d; f.eaves += d; set(q, f.top, f); } }
  }
  for (const [o, all, qs, rings] of done) if (o.m2 > (o.b.part ? 120 : 60) && !/tower|chimney|canopy|glass|garage|shed|hall/.test(o.b.kind) && !SPECIAL.test(o.drawn.shape)) raisedOn(o, all, qs, rings, list, top, who, records);
}

/** Takes the spots out of a set in groups that hang together. */
const groups = (over, W) => { const out = []; for (const first of over) { const own = [first]; over.delete(first); for (let i = 0; i < own.length; i++) for (const q of [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1]) if (over.delete(own[i] + q)) own.push(own[i] + q); out.push(own); } return out; };
/** The spots of whatever rises out of a house by more than it is wide: its roof has to be found without them. */
function slim(o, all, { w: W, d, z }) {
  const l = all.filter(k => z[k] === z[k]).map(k => z[k] - o.g).sort((a, b) => a - b), usual = l[Math.floor(l.length * 0.65)]; if (!(usual > 3)) return null;
  const over = new Set(all.filter(k => z[k] - o.g > usual + Math.max(4, 0.3 * usual))), out = new Set(); if (over.size * d * d < 5) return null;
  for (const own of groups(over, W)) { const A = own.length * d * d, h = own.map(k => z[k] - o.g).sort((a, b) => a - b)[Math.floor(own.length * 0.9)]; if (A > 5 && A < 0.35 * o.m2 && h - usual > 1.2 * Math.sqrt(A)) for (const k of own) for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) out.add(k + a + b * W); } return out.size ? out : null;
}

/**
 * Towers in a fine scan that nobody has drawn: what rises far above the roof around it, is as compact as a tower and ends where the house ends. A tree beside the house goes on outside. The roof on it is as high as the samples fall from its middle to its walls.
 * A tower that the map knows as a point only gets the place and the walls that it really has.
 */
function raisedOn(o, all, qs, rings, list, top, who, records) {
  const { w: W, d } = top, X = k => top.x0 + k % W * d, Y = k => top.y0 + Math.floor(k / W) * d, roof = k => { const q = qs.length < 2 ? o : qs.find(q => holds(q.rings, X(k), Y(k))); return q ? q.b.h + q.g : NaN; }, over = new Set(), body = Math.max(...qs.map(q => q.b.h)); if (body < 3.5) return;
  for (const k of all) { const r = roof(k); if (top.z[k] > r + Math.max(4, 0.3 * (r - o.g))) over.add(k); } o.peak = Math.max(...all.map(k => top.z[k] === top.z[k] ? top.z[k] : -1e9)) - o.g; if (over.size * d * d < 5) return; const walls = wallsOf(rings), a0 = grain(walls), places = juts(rings[0]); let n = 0, told = o.made;
  for (const own of groups(over, W).sort((p, q) => q.length - p.length)) {
    const A = own.length * d * d; if (A < 5 || A > Math.max(60, 0.35 * o.m2) || A > 260) continue;
    // on both sides of the wall: a crown that hangs over the roof is higher still outside, and what goes on in another outline is the edge of the tower that is drawn there
    const low = Math.min(...own.map(k => top.z[k])), seen = new Set(own), out = own.slice(); let away = 0, theirs = 0; for (let i = 0; i < out.length && Math.max(away, theirs) * d * d < A; i++) for (const q of [1, -1, W, -W]) { const k = out[i] + q; if (seen.has(k) || k < 0 || k >= top.z.length || !(top.z[k] > low)) continue; seen.add(k); if (who[k] < 0) away++; else if (who[k] !== o.i) theirs++; out.push(k); } if (away * d * d > 0.3 * A + 2 * d * Math.sqrt(A) || theirs * d * d > 0.5 * A + 2 * d * Math.sqrt(A)) continue;
    const cx = sum(own.map(X)) / own.length, cy = sum(own.map(Y)) / own.length, jut = places.map(q => [Math.hypot(q.x - cx, q.y - cy), q]).sort((p, q) => p[0] - q[0]).find(q => q[0] < 0.3 * q[1].w + 1 && q[1].w ** 2 > 0.6 * A && q[1].w ** 2 < 1.9 * A)?.[1], t = jut ? jut.t : a0, c = Math.cos(t), s = Math.sin(t), edge = l => { l.sort((p, q) => p - q); return [l[Math.floor(l.length * 0.03)] - d / 2, l[Math.ceil(l.length * 0.97) - 1] + d / 2]; };
    const [u0, u1] = edge(own.map(k => X(k) * c + Y(k) * s)), [v0, v1] = edge(own.map(k => Y(k) * c - X(k) * s)); let wu = u1 - u0, wv = v1 - v0, x = (u0 + u1) / 2 * c - (v0 + v1) / 2 * s, y = (u0 + u1) / 2 * s + (v0 + v1) / 2 * c;
    const point = list.find(q => pointed(q) && Math.hypot(sum(q.rings[0].map(p => p[0])) / q.rings[0].length - x, sum(q.rings[0].map(p => p[1])) / q.rings[0].length - y) < 0.7 * Math.max(wu, wv)); const known = point?.b || told; if (Math.min(wu, wv) < 1.8 || Math.max(wu, wv) > 2 * Math.min(wu, wv) || A < (known ? 0.3 : 0.55) * wu * wv) continue; if (known && !point) wu = wv = Math.max(Math.sqrt(wu * wv), 0.8 * Math.sqrt(told.area * o.k)); if (Math.max(wu, wv) < 1.3 * Math.min(wu, wv)) wu = wv = Math.sqrt(wu * wv); if (jut) { x = jut.x; y = jut.y; wu = wv = jut.w + 0.3; }
    // how the roof on it falls from its middle to its walls: a straight line through the samples, whose upper end is the tip that no sample hit
    const at = own.map(k => [Math.max(Math.abs((X(k) - x) * c + (Y(k) - y) * s) / wu, Math.abs((Y(k) - y) * c - (X(k) - x) * s) / wv) * 2, top.z[k] - o.g]), z = at.map(q => q[1]).sort((p, q) => p - q), in9 = at.filter(q => q[0] < 0.9), m = sum(in9.map(q => q[0])) / in9.length, M = sum(in9.map(q => q[1])) / in9.length, fall = -sum(in9.map(q => (q[0] - m) * (q[1] - M))) / (sum(in9.map(q => (q[0] - m) ** 2)) || 1), top0 = z[Math.floor(z.length * 0.985)], h = in9.length > 5 && fall > 1.5 ? clamp(M + fall * m, top0, top0 + 2.5) : top0, up = in9.length > 5 ? Math.max(0, fall) : 0; if (h < body + 3.5) continue;
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + p * wu / 2 * c - q * wv / 2 * s, y + p * wu / 2 * s + q * wv / 2 * c]);
    const roofed = up > 1.5 ? { shape: 'pyramidal', h: +Math.min(up, 0.6 * h).toFixed(2), dir: null, along: null } : { shape: 'flat', h: 0, dir: null, along: null }; n++;
    if (point) { point.b.rings = [ring.map(o.mm)]; point.b.area = wu * wv / o.k; } else if (told) { const w = Math.sqrt(wu * wv), up = told.h - body; records.push({ ...told, rings: [ring.map(o.mm)], area: wu * wv / o.k, roof: { ...told.roof, h: +helm(w, up, o.b).toFixed(2) }, measured: true }); told = null; } else records.push({ ...o.b, part: true, rings: [ring.map(o.mm)], area: wu * wv / o.k, h: +h.toFixed(2), min: 0, levels: 0, roof: roofed, kind: 'tower', known: true, measured: true, made: true }); if (n > 7) return;
  }
}

/** The tower of a church or a town hall: what the samples hold more than the roof does, in cubic metres each, says where it stands and how thick it is, and the survey office how high. A piece that stands out of the outline there is its place exactly. */
function spire(o, f, cells, records) {
  const best = cells.reduce((p, q) => q.v > p.v ? q : p), near = cells.filter(q => q.v > 0 && Math.hypot(q.x - best.x, q.y - best.y) < 6), V = sum(near.map(q => q.v)); if (V < 40) return;
  let x = sum(near.map(q => q.v * q.x)) / V, y = sum(near.map(q => q.v * q.y)) / V, w = 5; const up = o.high - (f.eaves + f.top) / 2; for (let k = 0; k < 20; k++) w = clamp(Math.sqrt(V / (up - Math.min(1.7 * w, up * 0.6) * 0.67)), 2.5, 10);
  const jut = juts(o.rings[0]).map(q => [Math.min(Math.hypot(q.x - x, q.y - y), Math.hypot(q.x - best.x, q.y - best.y)) - q.w / 2, q]).sort((p, q) => p[0] - q[0]).find(q => q[0] < 2)?.[1]; let a = grain(o.walls), min = 0; if (jut) { ({ x, y, t: a } = jut); w = jut.w + 0.3; }
  // all of it inside the outline, along its walls
  const ring = (u, v) => square(u, v, w, a), out = (u, v) => sum(ring(u, v).map(p => holds(o.rings, ...p) ? 0 : toWall(...p, o.walls))); let cost = jut ? 0 : out(x, y);
  for (let step = 2; step > 0.1; step /= 2) for (let k = 0; k < 4 && cost > 0.2; k++) { let to = null; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const v = out(x + p * step, y + q * step); if (v < cost - 1e-6) { cost = v; to = [x + p * step, y + q * step]; } } if (!to) break; [x, y] = to; }
  // what is that slender is a turret on the ridge: it stands where the walls are far away, and ends in the roof instead of running down to the ground
  if (w < 3.4 && o.wide > 1.6 * w && !jut) { let far = toWall(x, y, o.walls), at = [x, y]; for (let k = 0; k < 60; k++) { const r = 0.7 * Math.sqrt(k), p = [x + r * Math.cos(k * 2.4), y + r * Math.sin(k * 2.4)]; if (holds(o.rings, ...p)) { const d = toWall(...p, o.walls); if (d > far + 0.05) { far = d; at = p; } } } [x, y] = at; min = Math.max(0, f.eaves + (f.top - f.eaves) * clamp((far - w * 0.7) / (f.q?.T || far), 0, 1) - 0.8); }
  const high = helm(w, up, o.b); records.push({ ...o.b, part: true, rings: [ring(x, y).map(o.mm)], area: w * w / o.k, h: +o.high.toFixed(2), min: +min.toFixed(2), levels: 0, roof: { shape: 'pyramidal', h: +high.toFixed(2), dir: null, along: null }, kind: 'tower', known: true, measured: true, made: true });
}

/**
 * Roofs out of a surface whose samples are as wide as half a house. No sample shows a ridge or a wall there, but each is the average of what lies under it, and that can be worked out for every roof
 * that an outline allows: the one whose averages come closest was measured, as long as it is clearly closer than the others.
 */
function blurred(list, top, land, set, share, records, usual) {
  // each sample is the average of its own square; `tol`: from here on a sample counts as missed, metres
  const BLUR = top.d, tol = 1.5;
  // big houses first: samples more than half a window from the walls see nothing but the own roof, and may show that it is really two houses
  for (const o of list.slice()) if (o.m2 > 220 && !o.sure && !o.fixed && !SPECIAL.test(o.drawn.shape) && o.g === o.g) {
    const L = []; put(top, null, o.rings, 0, (k, x, y) => { if (top.z[k] === top.z[k] && toWall(x, y, o.walls) > BLUR * 0.6) L.push([x, y, top.z[k] - o.g]); }); if (L.length < 16) continue; const S = samples(L);
    const parts = pieces(o.rings, o.walls, S, (r, w, s) => roofFor(r, w, s, 0.9), 1, 12), high = o.high, block = o.block; if (parts.length < 2) continue;
    const l = share(o, parts.map(p => ({ rings: p.rings, walls: p.walls, seen: p.fit.top }))), most = Math.max(...l.map(q => q.seen)); for (const q of l) { q.block = block; q.high = q.seen > most - 0.5 && high ? high : 0; set(q, q.high || q.seen, null); }
  }
  const X = -top.x0, d = Math.max(0.6, Math.min(X, 900) / 800), box = [1e9, 1e9, -1e9, -1e9]; for (const o of list) for (const p of o.rings[0]) { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); }
  const F = { d, x0: box[0] - 2 * BLUR, y0: box[1] - 2 * BLUR }; F.w = Math.ceil((box[2] - box[0] + 4 * BLUR) / d); F.h = Math.ceil((box[3] - box[1] + 4 * BLUR) / d); if (!(F.w * F.h < 2e7)) return;
  // everything as it is believed to be so far: the ground, and on it blocks whose roofs are a third lower than their ridge
  const now = new Float32Array(F.w * F.h); for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) now[j * F.w + i] = land(F.x0 + i * d, F.y0 + j * d); const order = list.filter(o => o.g === o.g && o.m2 > 4).sort((p, q) => q.m2 - p.m2); for (const o of order) put(F, now, o.rings, o.g + Math.max(2, o.b.h - 1.2));
  const n = Math.round(BLUR / d), N = n * n, half = (n - 1) / 2, sat = new Float64Array((F.w + 1) * (F.h + 1)), own = new Int32Array(F.w * F.h).fill(-1); for (const o of order) put(F, own, o.rings, o.i);
  for (let round = 0; round < 2; round++) {
    for (let j = 0; j < F.h; j++) { let s = 0; for (let i = 0; i < F.w; i++) { const z = now[j * F.w + i]; s += z === z ? z : 0; sat[(j + 1) * (F.w + 1) + i + 1] = sat[j * (F.w + 1) + i + 1] + s; } }
    for (const o of order) {
      if (o.m2 < 25 || o.sure || o.fixed) continue; const at = [], x = [], y = []; put(F, null, o.rings, 0, (k, u, v) => { if (own[k] === o.i) { at.push(k); x.push(u); y.push(v); } }); if (at.length < 12) continue;
      // the samples that see this house, and how much of it: each spot of it lies under two or three of them
      const cells = new Map(), under = at.map((k, q) => { const l = [], i0 = Math.ceil((x[q] - half * d - 0.5 * d - top.x0) / top.d), i1 = Math.floor((x[q] + half * d + 0.5 * d - 1e-6 - top.x0) / top.d), j0 = Math.ceil((y[q] - half * d - 0.5 * d - top.y0) / top.d), j1 = Math.floor((y[q] + half * d + 0.5 * d - 1e-6 - top.y0) / top.d); for (let j = Math.max(0, j0); j <= Math.min(top.h - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(top.w - 1, i1); i++) { const c = j * top.w + i; let e = cells.get(c); if (!e) cells.set(c, e = { c, i, j, n: 0, z: 0, f: 0 }); e.n++; e.z += now[k]; l.push(e); } return l; });
      const seen = [...cells.values()].filter(e => { const a = Math.round((top.x0 + e.i * top.d - F.x0) / d - half), b = Math.round((top.y0 + e.j * top.d - F.y0) / d - half); if (e.n < N * 0.3 || a < 0 || b < 0 || a + n > F.w || b + n > F.h) return false; const s = (p, q) => sat[q * (F.w + 1) + p]; e.rest = (top.z[e.c] * N - (s(a + n, b + n) - s(a, b + n) - s(a + n, b) + s(a, b)) + e.z) / N; e.share = e.n / N; return e.rest === e.rest; }); if (seen.length < 4) continue;
      // the official height of a church is that of its tower, and so is that of a town hall or a school that is much lower for the scan than for the survey office
      let believed = o.high && !steeple(o.b) && !o.crown ? o.g + o.high : NaN; const weight = sum(seen.map(e => e.share)), plain = middle(seen.map(e => e.rest / e.share)) - o.g, shapes = roofs(o.rings, o.walls, x, y);
      /** The best eaves and pitch for one shape: samples that a tree or a new wing has spoilt lose their say step by step. */
      const solve = (T, dear, more) => {
        let best = null; for (const start of T ? [0.45, 1] : [0]) {
          let b = start, a = (believed || middle(seen.map(e => e.rest / e.share)) + 1.5) - b * T; for (let t = 0; t < 12; t++) {
            let A = 0, B = 0, C = 0, U = 0, V = 0; const say = (p, q, r, s, tol) => { const e = r - p * a - q * b, w = s / (1 + (e / tol) ** 2); A += w * p * p; B += w * p * q; C += w * q * q; U += w * p * r; V += w * q * r; };
            for (const e of seen) say(e.share, e.f, e.rest, e.share, 0.5); if (believed) say(1, T, believed, T ? weight * 0.3 : weight * 0.05, 0.8);
            if (!T) { a = U / A; continue; } const D = A * C - B * B; if (Math.abs(D) < 1e-9) break; a = (U * C - V * B) / D; b = (A * V - B * U) / D; if (b < 0) { b = 0; a = U / A; } if (b > 1.9) { b = 1.9; a = (U - B * b) / A; }
          }
          let c = 0; for (const e of seen) c += e.share * Math.min(1, Math.abs(e.rest - e.share * a - e.f * b) / tol); c = c / weight + dear + (believed ? 0.12 * Math.min(1, Math.abs(a + b * T - believed) / 3) : 0); if (!best || c < best.c) best = { eaves: a - o.g, top: a + b * T - o.g, c, ...more };
        } return best;
      };
      const all = () => { const l = [solve(0, 0, { shape: 'flat', mid: 1 })]; for (const q of shapes) { for (const e of seen) e.f = 0; let mid = 0; for (let k = 0; k < at.length; k++) { mid += q.f[k]; for (const e of under[k]) e.f += q.f[k]; } for (const e of seen) e.f /= N; l.push(solve(q.T, DEAR[q.shape] * 0.7, { shape: q.shape, dir: q.dir, along: q.along, q, mid: mid / at.length / (q.T || 1) })); } return l; }, best = l => l.reduce((p, q) => q.c < p.c ? q : p);
      let list = null, f = null; if (believed && !round && plain > 2 && o.high > 1.2 * plain + 4) {
        const was = believed; believed = NaN; list = all(); f = best(list); const up = o.high - f.top, peak = Math.max(...seen.map(e => e.rest / e.share)) - o.g - f.top; if (f.c < 0.8 && f.top > 1.8 && up > Math.max(4, 0.15 * f.top) && (peak > 0.3 * up || f.c < 0.45)) o.crown = true; else { believed = was; list = null; }
      }
      if (!list) { list = all(); f = best(list); } if (f.c > 0.8 || f.top < 1.8) { o.fit = { ...f, list }; if (o.crown) set(o, plain + 1.5, null); continue; }
      // samples as wide as half a house say how high it is, but hardly what roof it has: the worse they fit, the more it gets the one that is usual, as steep as carpenters build it, at the height that was measured
      const old = o.b.year < 1800, box = !old && /^(office|glass|hall|garage|canopy)$/.test(o.b.kind), holy = /church|castle/.test(o.b.kind) || o.b.year < 1650,
        // a block of eight floors or more has a flat roof: its lifts and chimneys only look like a ridge from that far
        block = !old && !holy && /^(flats|office|glass|other)$/.test(o.b.kind) && (o.b.levels > 7 || !(o.b.levels > 0) && plain > 26), doubt = block ? 1 : clamp((f.c - 0.06) / 0.2, 0, 1), even = f.c < 0.28 && o.wide > 3 * BLUR && list.every(q => !q.q || q.shape === 'skillion' || q.top - q.eaves < 0.12 * q.q.T), lean = q => q.c + doubt * (q.shape === 'flat' ? usual || even || block || o.m2 > 1500 ? 0 : box ? 0.08 : 0.3 : block ? 0.4 : q.shape === 'skillion' ? o.wide < 6.5 ? 0.05 : 0.3 : box || usual > 1 ? 0.05 : 0);
      f = list.find(q => q.shape === o.drawn.shape && q.c < f.c + 0.3 * doubt) || list.reduce((p, q) => lean(q) < lean(p) ? q : p); if (f.q && doubt) {
        const T = f.q.T, b = (f.top - f.eaves) / T, [lo, hi] = f.shape === 'skillion' ? [0.12, 0.45] : box ? [0.15, 0.6] : holy ? [0.8, 1.6] : [0.62, 1.05], at = f.eaves + b * T * f.mid; let rise = Math.min(clamp(b, lo, hi) * T, 0.6 * Math.max(3, at)); if (T > 9 && !holy) rise = Math.min(rise, 7.5); f = { ...f, eaves: at - rise * f.mid, top: at + rise * (1 - f.mid) };
      }
      o.fit = { ...f, list }; const lift = believed && Math.abs(f.top - o.high) < 2.4 ? o.high : f.top; f.eaves += (lift - f.top) * 0.6; f.top = lift; set(o, f.top, o.b.kind === 'tower' && !o.drawn.shape ? null : asDrawn(o, { ...f, list: null }, 0));
      if (round && o.high > f.top + 4 && (steeple(o.b) || o.crown)) spire(o, f, seen.map(e => ({ x: top.x0 + e.i * top.d, y: top.y0 + e.j * top.d, v: (e.rest - e.share * (o.g + f.eaves) - (f.q ? e.f * (f.top - f.eaves) / f.q.T : 0)) * top.d * top.d })), records);
      for (let k = 0; k < at.length; k++) now[at[k]] = o.g + (!f.q ? f.top : f.eaves + (f.top - f.eaves) * f.q.f[k] / f.q.T);
    }
  }
}
// ---------------------------------------------------------------- a building as it was measured

/**
 * Keeps edges and takes the noise away: each cell gets its height from the flattest piece of surface around it, nine, five or three cells wide, which never reaches across a wall, a ridge or the edge of a roof.
 * noise: how much the samples of one plane differ, metres. The first round knows where in its cell each sample really lies (ox, oy), which matters on steep roofs.
 */
function facets(F, rounds, noise = 0.06) {
  const { w, h } = F, N = noise * noise, zero = new Float32Array(w * h), kinds = [[4, 1, 0], [2, 1, N * 0.6], [1, 1.6, N * 2]]; let { z, ox = zero, oy = zero } = F; for (let round = 0; round < rounds; round++) {
    const out = z.slice(), best = new Float32Array(w * h).fill(1e9); for (const [r, k, dear] of kinds) for (let j = r; j < h - r; j++) for (let i = r; i < w - r; i++) {
      // the best plane through this window, and how badly it fits
      const o = j * w + i, m = z[o]; if (m !== m) continue; let n = 0, X = 0, Y = 0, Z = 0, XX = 0, XY = 0, YY = 0, XZ = 0, YZ = 0, ZZ = 0; for (let b = -r; b <= r; b++) for (let a = -r, q = o + b * w - r; a <= r; a++, q++) { const x = a + ox[q], y = b + oy[q], v = z[q] - m; n++; X += x; Y += y; Z += v; XX += x * x; XY += x * y; YY += y * y; XZ += x * v; YZ += y * v; ZZ += v * v; }
      X /= n; Y /= n; Z /= n; XX -= n * X * X; XY -= n * X * Y; YY -= n * Y * Y; XZ -= n * X * Z; YZ -= n * Y * Z; const D = XX * YY - XY * XY, p = (XZ * YY - YZ * XY) / D, q = (YZ * XX - XZ * XY) / D, e = Math.max(0, ZZ - n * Z * Z - p * XZ - q * YZ) / (n - 3) * k + dear; if (!(e < 1e8)) continue;
      // every cell under it takes it if it knows nothing flatter
      const a0 = m + Z - p * X - q * Y; for (let b = -r; b <= r; b++) for (let a = -r, g = o + b * w - r; a <= r; a++, g++) { const c = e + (a * a + b * b) * N * 0.02; if (c < best[g]) { best[g] = c; out[g] = a0 + p * a + q * b; } }
    }
    z = out; ox = oy = zero;
  } F.z = z; return F;
}

/**
 * A church, a castle or a hall as the scan shows it: a clean height field, cut to the outline and what belongs to it, edges kept, noise and birds gone. rings: its outline on the plane of the surface; step: the smallest cell worth having, metres;
 * inner: the outlines [ring, hole, ...] of its wings and towers, where the map knows them: their walls run as straight as these, but where the scan has seen them.
 * -> { w, h, d, x0, y0, c, s, z, g }: cells along the direction c, s of its walls, heights in metres above `foot` (the lowest ground around it), NaN outside, and the ground; or null when the scan does not show it.
 */
export function relief(rings, S, { step = 0.25, pad = 3, inner = [] } = {}) {
  const { top, base, cloud } = S; let W = wallsOf(rings); const land = (x, y) => base.at(x, y), high = (x, y) => clamp((top.at(x, y) - land(x, y) - 1) / 4, 0, 1), m2 = sum(rings.map(ringArea)), as = r => ({ b: {}, m2: clamp(sum(r.map(ringArea)), 41, 3999), walls: wallsOf(r) }), push = (r, [a, b]) => r.map(q => q.map(p => [p[0] + a, p[1] + b])), shift = shiftOf((inner.length ? inner : [rings]).map(as), high, 1.6);
  rings = push(rings, shift); W = wallsOf(rings); const t = grain(W), c = Math.cos(t), s = Math.sin(t), U = rings.map(r => r.map(p => [p[0] * c + p[1] * s, p[1] * c - p[0] * s])), xs = U[0].map(p => p[0]), ys = U[0].map(p => p[1]), x0 = Math.min(...xs) - pad - 1, y0 = Math.min(...ys) - pad - 1, wide = Math.max(...xs) - x0 + pad + 1, deep = Math.max(...ys) - y0 + pad + 1;
  const d = Math.max(step, cloud ? Math.sqrt(1.8 / cloud.dense) : top.d * 0.8, Math.sqrt(wide * deep / 6e5)), w = Math.ceil(wide / d), h = Math.ceil(deep / d), F = new Field(w, h, x0, y0, d), at = (i, j) => { const u = x0 + i * d, v = y0 + j * d; return [u * c - v * s, u * s + v * c]; };
  if (cloud) mend(bare(raster(cloud.list, F, c, s)), 12); else for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) F.z[j * w + i] = top.at(...at(i, j));
  const g = new Float32Array(w * h), far = new Float32Array(w * h), V = wallsOf(U); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i, x = x0 + i * d, y = y0 + j * d; g[o] = land(...at(i, j)); if (F.z[o] !== F.z[o]) F.z[o] = g[o]; const e = toWall(x, y, V); far[o] = holds(U, x, y) ? -e : e; }
  // a single cell that sticks out by more than three metres is a bird, a mast or a cross
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const o = j * w + i; let m = -1e9; for (const q of [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1]) m = Math.max(m, F.z[o + q]); if (F.z[o] > m + 3) F.z[o] = m; }
  facets(F, 3, cloud ? 0.06 : 0.12);
  // what stands inside the outline belongs to it, and so does what leans on it from outside, a buttress or a porch; what goes on beyond the margin is a neighbour or a tree
  const on = new Uint8Array(w * h), tall = o => F.z[o] - g[o] > 1.8; let seen = 0, all = 0; for (let o = 0; o < on.length; o++) if (far[o] <= 0) { all++; if (tall(o)) { on[o] = 1; seen++; } } if (seen < all * (m2 > 5000 && cloud?.kinds ? 0.08 : 0.35)) return null;
  const spread = (from, ok) => { const l = [from], done = [from]; mark[from] = 1; while (l.length) { const o = l.pop(), i = o % w, j = (o - i) / w; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (i + a < 0 || j + b < 0 || i + a >= w || j + b >= h) continue; const q = o + b * w + a; if (!mark[q] && ok(q)) { mark[q] = 1; l.push(q); done.push(q); } } } return done; }, mark = new Uint8Array(w * h);
  for (let o = 0; o < on.length; o++) if (far[o] > 0 && far[o] < pad && tall(o) && !mark[o]) { const l = spread(o, q => far[q] > 0 && far[q] < pad && tall(q)), out = l.filter(q => far[q] > pad - 1.5 * d).length; if (out < 3 && l.some(q => [1, -1, w, -w].some(k => on[q + k]))) for (const q of l) on[q] = 2; }
  // walls between two cells and not somewhere in one: first where the map has drawn them, then wherever the scan shows a straight one
  for (let o = 0; o < on.length; o++) if (!on[o]) F.z[o] = g[o]; const T = steps({ w, h, z: F.z }), A = { w, h, d, z: F.z, on, T }, cell = ([x, y]) => [(x * c + y * s - x0) / d, (y * c - x * s - y0) / d]; sharpen(A);
  const R = Math.max(1.4, 0.7 / d); if (inner.length) { conform(A, inner.flatMap(q => push(q, shift).flatMap(p => corners(p.map((v, i) => settle(A, cell(v), cell(p[(i + 1) % p.length]))).filter(Boolean), true, d))), R); T.set(steps(A)); sharpen(A); }
  conform(A, wallsIn({ ...A, z: F.z.map((v, o) => on[o] ? v : NaN) }).chains.flatMap(q => corners(stretches(q.cells.map(v => [v % w, Math.floor(v / w)]), q.closed, Math.max(1.4, 0.6 / d)).lines.filter(l => l && l.l * d > 2).map(l => {
    const e = Math.abs(Math.abs(l.c) - Math.abs(l.s)) / 2, x = l.x - l.s * e, y = l.y + l.c * e, k = l.l / 2; return { x, y, c: l.c, s: l.s, a: [x - l.c * k, y - l.s * k], b: [x + l.c * k, y + l.s * k] }; }), q.closed, d)), Math.max(1.4, 0.6 / d) + 1);
  // crumbs go, and holes too small for a yard close
  mark.fill(0); for (let o = 0; o < on.length; o++) if (!mark[o]) { const k = !!on[o], l = spread(o, q => !!on[q] === k); if (l.length * d * d < (k ? 6 : 3)) for (const q of l) { on[q] = +!k; if (!k) F.z[q] = Math.max(F.z[q], g[q] + 2); } }
  const low = []; for (let o = 0; o < g.length; o++) if (on[o] && g[o] === g[o]) low.push(g[o]); low.sort((a, b) => a - b); const foot = low[Math.floor(low.length * 0.02)]; for (let o = 0; o < on.length; o++) { F.z[o] = on[o] ? F.z[o] - foot : NaN; g[o] -= foot; }
  return Object.assign(F, { c, s, foot, shift, g, T });
}

/** Photographs lose the thin end of a spire. Where the height h of a building is known, its towers get theirs back: a cone from where they begin to get thinner. */
function finish(F, h) {
  const { w, z, d } = F, l = Float32Array.from(z.filter(v => v === v)).sort(), body = l[Math.floor(l.length * 0.9)], top = l[l.length - 1]; if (!(h > top + 3 && h < top * 2.2 && top > body + 4)) return false;
  const from = body + (top - body) * 0.3, mark = new Uint8Array(z.length); for (let o = 0; o < z.length; o++) if (z[o] > from && !mark[o]) {
    const own = [o]; mark[o] = 1; for (let k = 0; k < own.length; k++) for (const q of [own[k] + 1, own[k] - 1, own[k] + w, own[k] - w]) if (z[q] > from && !mark[q]) { mark[q] = 1; own.push(q); } own.sort((p, q) => z[q] - z[p]); const high = z[own[0]]; if (high < body + (top - body) * 0.75 || own.length * d * d < 3) continue;
    const n = Math.max(3, Math.ceil(own.length * 0.45)), x = Math.round(sum(own.slice(0, n).map(q => q % w)) / n), y = Math.round(sum(own.slice(0, n).map(q => Math.floor(q / w))) / n), v = z[own[n - 1]], r = Math.sqrt(n / Math.PI); for (const q of own) { const e = Math.hypot(q % w - x, Math.floor(q / w) - y) / r; if (e < 1) z[q] = Math.max(z[q], h - (h - v) * e); }
  } return true;
}

/**
 * How much of a building its simple roofs already explain, 0 to 1: the share of its spots where the scan lies on them, or close to them. list: what the map and the measuring know of it,
 * [{ rings: on the plane, h, min, roof }]; of parts that stand over each other the highest counts.
 */
export function explained(list, S) {
  const { top, base } = S, all = list.map(b => { const W = wallsOf(b.rings); return { b: {}, ...b, W, walls: W, m2: clamp(sum(b.rings.map(ringArea)), 41, 3999) }; }), [dx, dy] = shiftOf(all.map(({ walls, m2 }) => ({ b: {}, walls, m2 })), (x, y) => clamp((top.at(x, y) - base.at(x, y) - 1) / 4, 0, 1), 1.6), best = new Map(), d = Math.max(0.5, Math.sqrt(sum(all.map(b => sum(b.rings.map(ringArea)))) / 6000));
  for (const { rings, W, h, min = 0, roof } of all) {
    const X = [], Y = [], xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]), foot = sum(rings[0].map(p => base.at(p[0] + dx, p[1] + dy))) / rings[0].length; for (let y = Math.ceil(Math.min(...ys) / d) * d; y < Math.max(...ys); y += d) for (let x = Math.ceil(Math.min(...xs) / d) * d; x < Math.max(...xs); x += d) if (holds(rings, x, y)) { X.push(x); Y.push(y); } if (!X.length || !(foot === foot)) continue;
    const kind = roof?.shape === 'flat' || !(roof?.h > 0.3) ? 'flat' : /gab|gambrel|round/.test(roof.shape) ? 'gabled' : roof.shape === 'skillion' ? 'skillion' : 'hipped', known = roof?.shape || '', H = kind === 'flat' ? 0 : roof.h, tries = kind === 'flat' ? [{ f: X, T: 1 }] : roofs(rings, W, X, Y).filter(q => q.shape === kind); let use = null;
    // which way a gable looks is the business of houses.js: here the better way counts
    for (const q of tries) { const z = X.map((x, i) => foot + h - H + H * Math.min(1, q.f[i] / q.T)), tol = 1.5 + 0.5 * H / q.T; let hit = 0; const ok = X.map((x, i) => { const v = top.at(x + dx, Y[i] + dy), good = known && Math.abs(v - z[i]) < tol; if (good) hit++; return good; }); if (!use || hit > use.hit) use = { hit, z, ok }; }
    if (use) X.forEach((x, i) => { const k = `${Math.round(x / d)} ${Math.round(Y[i] / d)}`, was = best.get(k); if (!was || use.z[i] > was[0]) best.set(k, [use.z[i], use.ok[i]]); });
  }
  let good = 0; for (const [, ok] of best.values()) if (ok) good++; return best.size ? good / best.size : 0;
}

// ---- the walls of a height field

/** From here on a step from one cell to the next is a wall and no roof, metres (a number that a Float32Array keeps exactly). */
const WALL = 2.25;
/** The same for every cell: on a spire, which is steeper than any roof, only what is much more than its own slope. Its steps go on from cell to cell, so a plane fits them; a wall is flat on both sides, also one that is smeared over a few cells. */
function steps({ w, h, z }) {
  const T = new Float32Array(w * h).fill(WALL); for (let j = 4; j < h - 4; j++) for (let i = 4; i < w - 4; i++) {
    const o = j * w + i; let S = 0, X = 0, Y = 0, lo = 1e9, hi = -1e9; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const v = z[o + b * w + a]; S += v; X += a * v; Y += b * v; if (v < lo) lo = v; if (v > hi) hi = v; } if (!(hi - lo > 2 * WALL)) continue;
    S /= 25; X /= 50; Y /= 50; let e = 0; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) e += (z[o + b * w + a] - S - X * a - Y * b) ** 2; const t = 1.8 * Math.hypot(X, Y); if (Math.sqrt(e / 25) > 0.1 * (hi - lo) || t < WALL) continue; const m = Math.max(Math.abs(X), Math.abs(Y)), u = Math.round(X / m) + Math.round(Y / m) * w, on = (z[o + 2 * u] - z[o - 2 * u]) * 0.2; if (!(z[o + 4 * u] - z[o + 2 * u] > on || z[o - 2 * u] - z[o - 4 * u] > on)) continue; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (t > T[o + b * w + a]) T[o + b * w + a] = t;
  }
  // and the tip, on which no plane lies
  for (let r = 0; r < 3; r++) { const was = T.slice(); for (let o = w; o < T.length - w; o++) if (was[o] === WALL) { let n = 0, t = 0; for (const q of [o - 1, o + 1, o - w, o + w]) if (was[q] > WALL && z[q] <= z[o]) { n++; t += was[q]; } if (n > 1) T[o] = t / n; } } return T;
}

/** The edge of a wall: a cell that caught a bit of the roof and a bit of the street goes to the one that it is nearer to (turrets are too small for that), and the last cells of a roof go on as the roof does. z: heights with the ground around it, on: where the building is. */
function sharpen({ w, h, d, z, on, T }) {
  for (let round = 0; round < 3; round++) {
    const was = z.slice(), had = on.slice(); for (let j = 3; j < h - 3; j++) for (let i = 3; i < w - 3; i++) {
      const o = j * w + i; if (T[o] > WALL) continue; let D = WALL * 1.1, hi = -1, lo = -1; for (const s of [1, w, w + 1, w - 1]) { const a = was[o + s], b = was[o - s], e = Math.abs(a - b); if (e > D && Math.abs(was[o + 2 * s] - a) < 0.35 * e && Math.abs(was[o - 2 * s] - b) < 0.35 * e) { if (Math.abs(a > b ? was[o + 3 * s] - a : was[o - 3 * s] - b) > 0.5 * e) continue; D = e; hi = a > b ? o + s : o - s; lo = a > b ? o - s : o + s; } }
      if (hi < 0) continue; const e = (was[o] - was[lo]) / D; if (e < 0.08 && had[o] === had[lo] || e > 0.92) continue; const t = e > 0.5 ? hi : lo; z[o] = was[t]; on[o] = had[t];
    }
  }
  const was = z.slice(); for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) { const o = j * w + i; if (on[o] && T[o] === WALL) for (const s of [1, -1, w, -w]) if (was[o] - was[o + s] > WALL && Math.abs(was[o - s] - was[o]) < 1.2 && Math.abs(was[o - 2 * s] - was[o - s]) < 1.6 * d) { const v = was[o - s] + Math.min(0, was[o - s] - was[o - 2 * s]); if (v > z[o] + 0.05) z[o] = v; } }
}
/** A line of the map from a to b (in cells) goes to where the scan has the wall, up to a metre and a half beside it; null where it shows none. */
function settle({ w, h, d, z }, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, r = Math.ceil(1.5 / d) + 1, off = []; if (!(l > 3)) return null;
  for (let u = 0.5; u < l; u++) { const at = t => { const i = Math.round(a[0] + u * c - t * s), j = Math.round(a[1] + u * s + t * c); return i < 0 || j < 0 || i >= w || j >= h ? NaN : z[j * w + i]; }, D = at(r) - at(-r); let most = Math.abs(D) / 2, m = 0; if (!(most > WALL / 2)) continue; for (let t = -r; t < r; t++) { const e = (at(t + 1) - at(t)) * Math.sign(D); if (e > most) { most = e; m = t + 0.5; } } if (m) off.push(m); }
  const m = off.sort((p, q) => p - q)[off.length >> 1]; if (off.length < l * 0.4 || off.filter(v => Math.abs(v - m) < Math.max(1.2, 0.6 / d)).length < off.length * 0.6) return null; const go = p => [p[0] - m * s, p[1] + m * c], [x, y] = go(a); return { x, y, c, s, a: [x, y], b: go(b) };
}
/** Lines one after the other as [x, y, x, y]. The corner between two of them, which has often crumbled away, is where they cross. */
function corners(L, closed, d) {
  L.forEach((p, i) => { const r = L[i + 1] || closed && L[0]; if (!r || r === p) return; const D = p.c * r.s - p.s * r.c, u = ((r.x - p.x) * r.s - (r.y - p.y) * r.c) / D, m = [p.x + u * p.c, p.y + u * p.s]; if (Math.abs(D) > 0.4 && Math.hypot(m[0] - p.b[0], m[1] - p.b[1]) * d < 2 && Math.hypot(m[0] - r.a[0], m[1] - r.a[1]) * d < 2) p.b = r.a = m; }); return L.map(p => [...p.a, ...p.b]);
}
/** Lets walls stand on given lines [x, y, x, y] (in cells): where it is high on one side and low on the other, no cell up to `reach` cells beside the line stays undecided. */
function conform({ w, h, d, z, on, T }, lines, reach) {
  for (const [ax, ay, bx, by] of lines) {
    const l = Math.hypot(bx - ax, by - ay), ex = (bx - ax) / l, ey = (by - ay) / l, both = [[], []], look = (u, t) => { const i = Math.round(ax + u * ex - t * ey), j = Math.round(ay + u * ey + t * ex); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; }; if (!(l > 2)) continue;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by) - reach)); j <= Math.min(h - 1, Math.max(ay, by) + reach); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, bx) - reach)); i <= Math.min(w - 1, Math.max(ax, bx) + reach); i++) { const x = i - ax, y = j - ay, u = x * ex + y * ey, t = y * ex - x * ey; if (u >= -0.5 && u <= l + 0.5 && Math.abs(t) <= reach) both[+(t < 0)].push([Math.abs(t), u, j * w + i]); }
    both.forEach((cells, k) => { const s = k ? -1 : 1; cells.sort((p, q) => q[0] - p[0]); for (const [t, u, o] of cells) {
      const a = look(u, s * (reach + 0.5)), b = look(u, -s * (reach + 0.5)); if (a < 0 || b < 0 || T[o] > WALL) continue; const D = z[a] - z[b]; if (Math.abs(D) < WALL) continue; const p = look(u, s * (t + 1)), q = look(u, s * (t + 2)); if (p < 0 || q < 0 || p === o) continue;
      if (Math.abs(z[p] - z[q]) > WALL) continue; if (D > 0) { const v = z[p] + clamp(z[p] - z[q], -1.3 * d, 0); if (z[o] < v - WALL / 2) { z[o] = v; on[o] = on[p]; } } else if (z[o] > z[p] + WALL / 2) { z[o] = z[p]; on[o] = on[p]; }
    } });
  }
}

/**
 * Where the walls of a height field stand. Four neighbouring cells make a block of roof; where there is a wall between them, the block takes the side of most of them, so that the wall runs between two blocks and stands upright.
 * z: heights, NaN where there is no building. -> { pick, tops, knot, lines }: which height each corner of a block has, all heights of a cell, what meets at a cell where walls end, and the walls as chains of cells with the high side on the left
 */
function wallsIn({ w, h, d, z, T }) {
  const n = w * h, OFF = -1e6, val = o => z[o] > OFF ? z[o] : OFF, corner = [0, 1, w + 1, w], X = [0, 1, 1, 0], Y = [0, 0, 1, 1], pick = new Int8Array(n * 4).fill(-1), all = new Map(), lim = 3 * d;
  /** How a roof goes on beside a cell, metres a cell. */
  const slope = (o, v) => [1, w].map(s => { const a = val(o + s), b = val(o - s), A = Math.abs(a - v) < T[o], B = Math.abs(b - v) < T[o]; return clamp(A && B ? (a - b) / 2 : A ? a - v : B ? v - b : 0, -lim, lim); });
  /** All heights at a cell: its own first, then those of the roofs that end beside it, drawn out as far as here. */
  const tops = o => {
    let l = all.get(o); if (l) return l; const own = val(o), near = []; l = [own === OFF ? null : [own, ...slope(o, own)]]; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (a || b) { const q = o + b * w + a, v = val(q); if (v === OFF || Math.abs(v - own) <= Math.max(T[o], T[q])) continue; const [p, r] = slope(q, v), e = v - p * a - r * b; if (!(Math.abs(e - own) < WALL / 2)) near.push([e, p, r, a && b ? 0.5 : 1]); }
    near.sort((p, q) => p[0] - q[0]); for (let i = 0; i < near.length;) { let k = i + 1; while (k < near.length && near[k][0] - near[k - 1][0] < WALL * 0.8) k++; const m = near.slice(i, k), S = sum(m.map(q => q[3])); l.push([0, 1, 2].map(f => sum(m.map(q => q[f] * q[3])) / S)); i = k; } all.set(o, l); return l;
  };
  for (let j = 1; j + 2 < h; j++) for (let i = 1; i + 2 < w; i++) {
    const o = j * w + i, v = [val(o), val(o + 1), val(o + w + 1), val(o + w)], hi = Math.max(...v), lo = Math.min(...v), most = Math.max(T[o], T[o + 1], T[o + w], T[o + w + 1]); if (hi === OFF) continue; if (hi - lo <= most) { for (let k = 0; k < 4; k++) pick[o * 4 + k] = 0; continue; }
    let set = [0, 1, 2, 3]; for (;;) { const l = set.map(k => v[k]).sort((a, b) => a - b); let gap = most, at = 0; for (let k = 1; k < l.length; k++) if (l[k] - l[k - 1] > gap) { gap = l[k] - l[k - 1]; at = k; } if (!at) break; const up = l.length - at >= at; set = set.filter(k => v[k] >= l[at] === up); } if (v[set[0]] === OFF) continue;
    for (let k = 0; k < 4; k++) {
      if (set.includes(k)) { pick[o * 4 + k] = 0; continue; } let ref = 0; const from = set.map(q => tops(o + corner[q])[0]); set.forEach((q, m) => ref += (from[m][0] + from[m][1] * (X[k] - X[q]) + from[m][2] * (Y[k] - Y[q])) / set.length);
      const l = tops(o + corner[k]); let best = -1; l.forEach((t, m) => { if (t && !(best >= 0 && Math.abs(l[best][0] - ref) <= Math.abs(t[0] - ref))) best = m; }); if (best < 0 || Math.abs(l[best][0] - ref) > most) best = l.push([ref, 0, 0]) - 1; pick[o * 4 + k] = best;
    }
  }
  // two roofs never cross along the edge between them: then the lower one takes the height of the other at the nearer end
  const height = (o, k) => { const p = pick[o * 4 + k]; return p > 0 ? all.get(o + corner[k])[p][0] : z[o + corner[k]]; }; for (let go = true, round = 0; go && round < 30; round++) { go = false; for (let o = w; o < n - w; o++) for (const [A, a, b, B, p, q] of [[o - 1, 1, 2, o, 0, 3], [o, 0, 1, o - w, 3, 2]]) {
    const i = pick[A * 4 + a], j = pick[B * 4 + p]; if (i < 0 || j < 0 || i === j && pick[A * 4 + b] === pick[B * 4 + q]) continue; const e = height(A, a) - height(B, p), f = height(A, b) - height(B, q); if (!(e * f < 0)) continue; go = true; const [c, m] = Math.abs(e) < Math.abs(f) ? [a, p] : [b, q]; if (height(A, c) < height(B, m)) pick[A * 4 + c] = pick[B * 4 + m]; else pick[B * 4 + m] = pick[A * 4 + c]; } }
  const knots = new Map(), ends = new Uint8Array(n), step = [w, -1, -w, 1];
  /** What meets at a cell: the heights of the four blocks around it (from the north-east one to the left), all heights from the ground up, and which blocks hang together at each of them; null where all four are the same roof and no wall ends. */
  const knot = v => {
    const a = pick[v * 4], b = pick[(v - 1) * 4 + 1], c = pick[(v - 1 - w) * 4 + 2], e = pick[(v - w) * 4 + 3]; if (a >= 0 && a === b && a === c && a === e && !ends[v]) return null; let q = knots.get(v); if (q) return q; const p = [a, b, c, e].map(i => i ?? -1);
    const top = p.map(i => i < 0 ? OFF : i ? all.get(v)[i][0] : z[v]), hs = [OFF, ...new Set(top.filter(t => t > OFF))].sort((a, b) => a - b), level = top.map(t => t > OFF ? hs.indexOf(t) : 0), group = hs.map((_, l) => { const on = [0, 1, 2, 3].map(k => p[k] >= 0 && level[k] >= l), g = [0, 1, 2, 3], first = g.find(k => on[k] && !on[(k + 3) % 4]); if (first === undefined) return on[0] ? [0, 0, 0, 0] : [-1, -1, -1, -1]; for (let m = 0, id = -1; m < 4; m++) { const k = (first + m) % 4; if (!on[k]) g[k] = -1; else { if (!on[(k + 3) % 4]) id++; g[k] = id; } } return g; });
    q = { p, top, hs, level, group, ids: hs.map(() => []) }; knots.set(v, q); return q;
  };
  // the walls, each from one cell to the next with the high side on the left; key: where from and which way (north, west, south, east)
  const walls = new Map(), next = new Map(), before = new Set(); for (let o = w; o < n - w; o++) for (const [A, a, b, B, p, q, way, to] of [[o - 1, 1, 2, o, 0, 3, 0, o + w], [o, 0, 1, o - w, 3, 2, 3, o + 1]]) {
    if (pick[A * 4 + a] === pick[B * 4 + p] && pick[A * 4 + b] === pick[B * 4 + q]) continue; ends[o] = ends[to] = 1; const s = knot(o), t = knot(to), e = s.top[a] - s.top[p], f = t.top[b] - t.top[q], left = Math.abs(e) > Math.abs(f) ? e > 0 : f > 0; if (!e && !f) continue;
    if (left) walls.set(o * 4 + way, { a: o, b: to, up: [a, b], low: [p, q] }); else walls.set(to * 4 + (way + 2) % 4, { a: to, b: o, up: [q, p], low: [b, a] });
  }
  // at each end a wall goes on in the one that bounds the same roof, the highest first
  for (const [v, q] of knots) for (let l = q.hs.length - 1; l > 0; l--) for (let k = 0; k < 4; k++) if (q.group[l][k] >= 0 && q.group[l][(k + 3) % 4] < 0) { let e = k; while (q.group[l][(e + 1) % 4] >= 0 && e < k + 3) e++; e %= 4; const from = (v + step[e]) * 4 + (e + 2) % 4, to = v * 4 + (k + 3) % 4; if (walls.has(from) && walls.has(to) && !next.has(from) && !before.has(to)) { next.set(from, to); before.add(to); } }
  const chains = [], used = new Set(), follow = k => { const l = [], first = k; let drop = 0; while (k !== undefined && !used.has(k)) { used.add(k); const e = walls.get(k), A = knots.get(e.a), B = knots.get(e.b), foot = q => q > OFF ? q : -3; l.push(e); drop += Math.max(A.top[e.up[0]] - foot(A.top[e.low[0]]), B.top[e.up[1]] - foot(B.top[e.low[1]])); k = next.get(k); } if (l.length) chains.push({ walls: l, cells: [...l.map(e => e.a), l[l.length - 1].b], closed: k === first, drop }); };
  for (const k of walls.keys()) if (!before.has(k)) follow(k); for (const k of walls.keys()) follow(k); return { pick, tops, knot, walls, chains, OFF };
}

/** Cuts a chain of points into straight stretches: [{ a, b (their numbers), x, y (a point of it), c, s (which way it runs), l }], as long as no point lies more than tol beside. Directions that are nearly those of the grid become them. */
function stretches(P, closed, tol) {
  const n = closed ? P.length - 1 : P.length, at = k => P[k % n], off = (p, a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]); }; let from = 0, keys = [0, n - 1];
  // a closed one begins at a corner: the point farthest out in one direction, and the one farthest from it
  if (closed) { for (let i = 1; i < n; i++) if (P[i][0] + P[i][1] * 0.37 < P[from][0] + P[from][1] * 0.37) from = i; let e = 1; for (let i = 1; i < n; i++) if (Math.hypot(at(from + i)[0] - P[from][0], at(from + i)[1] - P[from][1]) > Math.hypot(at(from + e)[0] - P[from][0], at(from + e)[1] - P[from][1])) e = i; keys = [0, e, n]; } const Q = k => at(from + k), todo = keys.slice(1).map((b, i) => [keys[i], b]);
  while (todo.length) { const [a, b] = todo.pop(); let m = -1, v = tol; for (let k = a + 1; k < b; k++) { const q = off(Q(k), Q(a), Q(b)); if (q > v) { v = q; m = k; } } if (m > 0) { keys.push(m); todo.push([a, m], [m, b]); } } keys.sort((a, b) => a - b);
  return { n, from, keys, lines: keys.slice(1).map((b, i) => {
    const a = keys[i], m = b - a + 1; if (m < 3) return null; let X = 0, Y = 0, XX = 0, XY = 0, YY = 0; for (let k = a; k <= b; k++) { const [x, y] = Q(k); X += x; Y += y; XX += x * x; XY += x * y; YY += y * y; } X /= m; Y /= m; const [p, q] = [Q(a), Q(b)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let t = m > 4 ? Math.atan2(2 * (XY / m - X * Y), XX / m - X * X - YY / m + Y * Y) / 2 : Math.atan2(q[1] - p[1], q[0] - p[0]);
    const g = Math.round(t / Math.PI * 2) * Math.PI / 2, e = Math.abs(t - g); if (e < 0.18 && Math.sin(e) * l < 1.6) t = g; if (Math.cos(t) * (q[0] - p[0]) + Math.sin(t) * (q[1] - p[1]) < 0) t += Math.PI; return { a, b, x: X, y: Y, c: Math.cos(t), s: Math.sin(t), l };
  }) };
}

/**
 * A height field as a closed solid down to `floor`, around the middle at x, y: { pos, tri, walls }. Its walls stand upright, also those between a high roof and a lower one, and run straight wherever they are nearly straight.
 * walls: the straight ones, from a to b with the building on the left: { a, b, top: where the lowest roof above it begins, foot: the ground or the highest roof before it }.
 */
export function fieldSolid(F, { x = 0, y = 0, floor = 0 } = {}) {
  const { w, h, d, x0, y0, z, c, s, g, T = new Float32Array(z.length).fill(WALL) } = F, n = w * h, { pick, tops, knot, walls, chains, OFF } = wallsIn({ w, h, d, z, T }), corner = [0, 1, w + 1, w], dx = new Float32Array(n), dy = new Float32Array(n), set = new Uint8Array(n), flat = [];
  // walls that are nearly straight become it: their cells move onto the line, by little more than a cell at most; the highest walls first, for where three meet the others have to follow
  for (const chain of chains.sort((a, b) => b.drop - a.drop)) {
    // a wall that is only a cell thick must not become a line
    const P = chain.cells.map(v => [v % w, Math.floor(v / w)]), S = [1.05, 0.55].map(t => stretches(P, chain.closed, t)), area = l => Math.abs(ringArea(l)), { from, n: m, keys, lines } = !chain.closed || area(S[0].keys.slice(1).map(k => P[(S[0].from + k) % S[0].n])) > area(P) * 0.6 ? S[0] : S[1]; if (P.length < 6) continue; const at = k => chain.cells[(from + k) % m], beside = (l, a, b) => (b - l.y) * l.c - (a - l.x) * l.s, onto = (l, v) => { const q = beside(l, v % w, Math.floor(v / w)); return [q * l.s, -q * l.c]; }, move = (v, [a, b]) => { if (set[v] || Math.hypot(a, b) > 1.4) return; dx[v] = a; dy[v] = b; set[v] = 1; };
    // a block belongs to the high side when half of its cells do, so walls along the grid stand half a cell too far out
    for (const l of lines) if (l) { const q = Math.abs(Math.abs(l.c) - Math.abs(l.s)) / 2; l.x -= l.s * q; l.y += l.c * q; }
    keys.forEach((k, i) => { if (chain.closed && i === lines.length) return; const p = lines[i - 1] || (chain.closed && !i ? lines[lines.length - 1] : null), q = lines[i], v = at(k); if (p && q) { const D = p.c * q.s - p.s * q.c; if (Math.abs(D) > 0.2) { const u = ((q.x - p.x) * q.s - (q.y - p.y) * q.c) / D; move(v, [p.x + u * p.c - v % w, p.y + u * p.s - Math.floor(v / w)]); } } if (p || q) move(v, onto(!p || q && q.l > p.l ? q : p, v)); });
    for (const l of lines) if (l) {
      for (let k = l.a + 1; k < l.b; k++) move(at(k), onto(l, at(k))); const good = k => Math.abs(beside(l, at(k) % w + dx[at(k)], Math.floor(at(k) / w) + dy[at(k)])) < 0.02; let a = l.a, b = l.b; while (a < b && !good(a)) a++; while (b > a && !good(b)) b--; let all = true; for (let k = a; k <= b; k++) if (!good(k)) all = false; if (!all || l.l * d < 2.5) continue;
      let top = 1e9, foot = -1e9; for (let k = a; k < b; k++) { const e = chain.walls[(from + k) % m]; [e.a, e.b].forEach((v, i) => { const q = knot(v), low = q.top[e.low[i]]; top = Math.min(top, q.top[e.up[i]]); foot = Math.max(foot, low > OFF ? low : g ? g[v] : floor); }); } if (top - foot > 2.5) flat.push([at(a), at(b), top, foot]);
    }
  }
  // the cells beside them follow half the way, so that none is run over
  { const add = new Map(); for (let v = 0; v < n; v++) if (set[v]) for (const q of [v - 1, v + 1, v - w, v + w]) if (!set[q] && !knot(q)) { const a = add.get(q) || [0, 0, 0]; a[0] += dx[v]; a[1] += dy[v]; a[2]++; add.set(q, a); } for (const [v, [a, b, m]] of add) { dx[v] = a / m / 2; dy[v] = b / m / 2; } }
  const pos = [], tri = [], own = new Int32Array(n).fill(-1), deep = new Int32Array(n).fill(-1), place = v => { const a = x0 + (v % w + dx[v]) * d, b = y0 + (Math.floor(v / w) + dy[v]) * d; return [a * c - b * s - x, a * s + b * c - y]; };
  /** A corner of the solid: a cell at one of its heights (null: the floor). A roof that is moved sideways keeps its slope. */
  const point = (v, t) => { pos.push(...place(v), t ? t[0] + clamp(t[1] * dx[v] + t[2] * dy[v], -0.8, 0.8) : floor); return pos.length / 3 - 1; };
  const id = (v, l, k) => { const q = knot(v); if (!q) return l ? own[v] < 0 ? own[v] = point(v, pick[v * 4] || dx[v] || dy[v] ? tops(v)[pick[v * 4]] : [z[v], 0, 0]) : own[v] : deep[v] < 0 ? deep[v] = point(v, null) : deep[v]; const m = q.group[l][k]; return q.ids[l][m] ??= point(v, l ? tops(v)[q.p.find((_, i) => q.p[i] >= 0 && q.level[i] === l)] : null); }, level = (v, k) => { const q = knot(v); return q ? q.level[k] : 1; };
  const wall = (o, k) => { const [N, a, b] = [[o - w, 3, 2], [o + 1, 0, 3], [o + w, 1, 0], [o - 1, 2, 1]][k], l = (k + 1) % 4; return pick[o * 4 + k] !== pick[N * 4 + a] || pick[o * 4 + l] !== pick[N * 4 + b]; };
  for (let o = 0; o < n; o++) if (pick[o * 4] >= 0) {
    // cut in two along the ridge or the edge; where a wall goes around the block, from its corner
    const p = corner.map((q, k) => id(o + q, level(o + q, k), k)), Z = k => pos[p[k] * 3 + 2], at = [0, 1, 2, 3].find(k => wall(o, k) && wall(o, (k + 3) % 4)), k = at === undefined ? Math.abs(Z(0) - Z(2)) < Math.abs(Z(1) - Z(3)) ? 0 : 1 : at % 2; if (k) tri.push(p[0], p[1], p[3], p[1], p[2], p[3]); else tri.push(p[0], p[1], p[2], p[0], p[2], p[3]);
  }
  const keep = new Uint8Array(n); for (const e of walls.values()) {
    const side = (v, up, low) => { const q = knot(v), l = []; if (q.p[low] < 0) keep[v] = 1; for (let i = q.level[low]; i <= q.level[up]; i++) l.push(id(v, i, up)); return l; }, L = side(e.a, e.up[0], e.low[0]), R = side(e.b, e.up[1], e.low[1]); let l = 0, r = 0;
    while (l + 1 < L.length || r + 1 < R.length) if (r + 1 === R.length || l + 1 < L.length && pos[L[l + 1] * 3 + 2] <= pos[R[r + 1] * 3 + 2]) { tri.push(L[l], R[r], L[l + 1]); l++; } else { tri.push(L[l], R[r], R[r + 1]); r++; }
  }
  // the bottom is flat, so it needs only the points of the edge: strips from row to row
  for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) if (pick[(j * w + i) * 4] >= 0) {
    const a = j * w + i; while (i + 1 < w && pick[(j * w + i) * 4] >= 0) i++; const b = j * w + i, line = (o, first, rest) => { const l = []; for (let q = o; q <= o + b - a; q++) if (keep[q]) l.push([q - o, id(q, 0, q === o ? first : rest)]); return l; }, L = line(a, 0, 1), U = line(a + w, 3, 2); let l = 0, u = 0;
    while (l + 1 < L.length || u + 1 < U.length) if (u + 1 === U.length || l + 1 < L.length && L[l + 1][0] <= U[u + 1][0]) { tri.push(L[l + 1][1], L[l][1], U[u][1]); l++; } else { tri.push(U[u + 1][1], L[l][1], U[u][1]); u++; }
  }
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri), walls: flat.map(([a, b, top, foot]) => ({ a: place(a), b: place(b), top, foot })) };
}

// ---------------------------------------------------------------- one building out of a photo model

/** Open photo models of whole cities, the finest first. */
const MESHES = ['praha'];
/** How far a point lies outside of some rings, metres; inside it is negative. */
const beside = (rings, W) => (x, y) => { const d = toWall(x, y, W); return holds(rings, x, y) ? -d : d; };
/** Cuts a triangle [x, y, z, how far outside] where it leaves the outline. */
const trim = p => p.flatMap((a, j) => { const b = p[(j + 1) % p.length], o = a[3] <= 0 ? [a] : []; if (a[3] <= 0 !== b[3] <= 0) { const u = a[3] / (a[3] - b[3]); o.push(a.map((v, m) => m < 3 ? v + (b[m] - v) * u : 0)); } return o; });

/** Places spread evenly over an outline and `pad` metres around it, about a hundred. */
function spots(away, [hx, hy], pad) { let l = [], d = Math.sqrt((hx + pad) * (hy + pad) / 25); for (let i = 0; i < 9 && !(l.length > 60 && l.length < 140); i++) { if (i) d *= Math.sqrt(clamp(l.length, 9, 900) / 95); l = []; for (let y = d / 2 - hy - pad; y < hy + pad; y += d) for (let x = d / 2 - hx - pad; x < hx + pad; x += d) if (away(x, y) < pad) l.push([x, y]); } return l; }
/** The ground around a photographed building: the lowest point of every patch outside its walls, as far as they lie on one gentle slope. The roof next door does not. */
function around(pos, away, [hx, hy]) {
  const d = clamp((hx + hy) / 22, 0.8, 5), low = new Map(); for (let i = 0; i < pos.length; i += 3) if (away(pos[i], pos[i + 1]) > 0.6) { const k = Math.floor(pos[i] / d) + ',' + Math.floor(pos[i + 1] / d), q = low.get(k); if (!q || pos[i + 2] < q[2]) low.set(k, [pos[i], pos[i + 1], pos[i + 2]]); }
  const all = [...low.values()].sort((a, b) => a[2] - b[2]); let use = all.slice(0, Math.ceil(all.length / 2)); for (let i = 0; i < 4 && use.length > 5; i++) { const f = plane(use); use = all.filter(p => Math.abs(p[2] - f(p[0], p[1])) < 1.2); } const n = Math.ceil(use.length / 150); return use.filter((_, i) => i % n === 0);
}
/** The plane that fits some points best. */
function plane(l) {
  const n = l.length, m = [0, 1, 2].map(i => sum(l.map(p => p[i])) / n); let xx = 1e-6, xy = 0, yy = 1e-6, xz = 0, yz = 0; for (const [x, y, z] of l) { const a = x - m[0], b = y - m[1], c = z - m[2]; xx += a * a; xy += a * b; yy += b * b; xz += a * c; yz += b * c; } const D = xx * yy - xy * xy, p = (xz * yy - yz * xy) / D, q = (yz * xx - xz * xy) / D; return (x, y) => m[2] + p * (x - m[0]) + q * (y - m[1]);
}

/**
 * One building as it was photographed from the air, cut out of the open photo model of its city: null where there is none. ringLL: its outline [[lon, lat], ...], or a list of such rings.
 * most: no more triangles than about this; h: its height in metres if somebody knows it, for spires that a photograph has lost; parts: of how many shapes the map draws it, outlines and drawn: their rings, their heights and roofs. -> { pos, tri } in metres, x east, y north, z up from the ground, the middle of the outline at 0 0; { key, title, author, licence, page, year, credit }; { size, high, away, soil: places on the ground under it and around it }.
 * It is a skin and no solid: open at the bottom, with crumbs in the air, and up to `pad` metres around the outline it also holds what stands there.
 */
export async function cityMesh(ringLL, { signal, onProgress = () => {}, most = 300000, pad = 2, limit = 2 * LIMIT, h = 0, parts = 0, outlines = [], drawn = [], fine = 0 } = {}) {
  signal?.throwIfAborted(); const rings = (Array.isArray(ringLL?.[0]?.[0]) ? ringLL : [ringLL || []]).map(r => r.filter(p => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]))).filter(r => r.length > 2); if (!rings.length) return null;
  const all = rings.flat(), b = [0, 1].flatMap(i => [Math.min(...all.map(p => p[i])), Math.max(...all.map(p => p[i]))]), P = planeOf({ west: b[0], east: b[1], south: b[2], north: b[3] }), out = rings.map(r => r.map(p => P.xy(...p))), away = beside(out, wallsOf(out)); if (Math.max(...P.half) > 400) return null;
  const late = AbortSignal.timeout(limit), stop = signal ? AbortSignal.any([signal, late]) : late, X = P.half[0] + pad, Y = P.half[1] + pad;
  for (const id of MESHES) {
    const src = SOURCES[id]; if (!within(P, src.where)) continue; const L = layer(src, P, [P.x - X / P.k, P.y - Y / P.k, P.x + X / P.k, P.y + Y / P.k], stop);
    // down the tree from the coarse to the fine, as long as it does not become too much
    let use = [await L.node(0)], total = 0; while (use[0] && !stop.aborted) { const next = (await Promise.all(use.map(n => n.children?.length ? Promise.all(n.children.map(L.node)) : [n]))).flat().filter(n => n && L.share(n) > 0), n = sum(next.map(q => (q.mesh?.geometry.vertexCount || 0) / 3 * L.share(q))); if (!next.length || n > most || next.every(q => use.includes(q))) break; use = next; total = n; onProgress(0.2); }
    signal?.throwIfAborted(); const nodes = use.filter(n => n?.mesh); if (!nodes.length || !total) continue;
    const pos = [], tri = [], known = new Map(), at = p => { const q = Math.round(p[0] * 200) + ',' + Math.round(p[1] * 200) + ',' + Math.round(p[2] * 200); let i = known.get(q); if (i === undefined) { known.set(q, i = pos.length / 3); pos.push(p[0], p[1], p[2]); } return i; }, parts = await pool(nodes, 6, async n => { const g = await L.load(n); onProgress(0.2 + 0.7 / nodes.length); return g; });
    signal?.throwIfAborted(); if (parts.some(g => !g)) continue;
    nodes.forEach((n, k) => {
      const g = parts[k], v = new DataView(g.buffer, g.byteOffset, g.byteLength), nv = v.getUint32(0, true), c = n.obb.center, x0 = (c[0] - P.x) * P.k, y0 = (c[1] - P.y) * P.k;
      for (let i = 0; i + 2 < nv; i += 3) {
        let p = [0, 1, 2].map(j => { const o = 8 + (i + j) * 12; return [x0 + v.getFloat32(o, true) * P.k, y0 + v.getFloat32(o + 4, true) * P.k, c[2] + v.getFloat32(o + 8, true), 0]; }); if (Math.max(p[0][0], p[1][0], p[2][0]) < -X || Math.min(p[0][0], p[1][0], p[2][0]) > X || Math.max(p[0][1], p[1][1], p[2][1]) < -Y || Math.min(p[0][1], p[1][1], p[2][1]) > Y) continue;
        for (const q of p) q[3] = away(q[0], q[1]) - pad; if (p.every(q => q[3] > 0)) continue; if (p.some(q => q[3] > 0)) p = trim(p); const l = p.map(at); for (let j = 1; j + 1 < l.length; j++) if (l[0] !== l[j] && l[j] !== l[j + 1] && l[0] !== l[j + 1]) tri.push(l[0], l[j], l[j + 1]);
      }
    });
    if (tri.length < 300) continue;
    // the ground is what is low just outside the walls
    const low = []; for (let i = 0; i < pos.length; i += 3) if (away(pos[i], pos[i + 1]) > 0.5) low.push(pos[i + 2]); if (low.length < 20) for (let i = 2; i < pos.length; i += 3) low.push(pos[i]); low.sort((p, q) => p - q); const g = low[Math.floor(low.length * 0.1)]; let high = 0; for (let i = 2; i < pos.length; i += 3) { pos[i] -= g; high = Math.max(high, pos[i]); }
    onProgress(1); return { pos: new Float32Array(pos), tri: new Uint32Array(tri), key: `${id}-${P.lon.toFixed(5)}-${P.lat.toFixed(5)}`, title: src.name, author: src.by, licence: src.licence, page: src.page, year: src.year, credit: credit(src), size: [2 * P.half[0], 2 * P.half[1]], high, away, soil: around(pos, away, P.half) };
  }
  // no photo model: a church or a castle as the laser saw it. The Czech surface comes from photographs too, and is worth less than a building that somebody has drawn part by part, or that a plain roof explains
  const own = cloudFor(P, P.half.map(v => v + 24)); if (!own && (parts >= 6 || !czech(P.lon, P.lat) || !within(P, SOURCES.cuzk.where))) return null;
  const dx = 9 / R / RAD / P.k, dy = 9 / R / RAD, S = await loadSurface({ west: b[0] - dx, east: b[1] + dx, south: b[2] - dy, north: b[3] + dy }, { step: 0.25, signal, limit, onProgress: v => onProgress(v * 0.8) });
  if (!S?.top || !S.base || S.top.d > 0.6) return null; const flat = l => l.map(r => r.map(p => S.plane.xy(...p))); if (!own && drawn.length && explained(drawn.map((b, i) => ({ ...b, rings: flat(outlines[i]) })), S) > 0.6) return null; const F = relief(flat(rings), S, { inner: outlines.map(flat) }); if (!F) return null; const grown = !S.cloud && finish(F, h); if (grown) F.T = steps({ ...F, z: F.z.map((v, o) => v === v ? v : F.g[o]) }); const [mx, my] = S.plane.xy(P.lon, P.lat), x = mx + F.shift[0], y = my + F.shift[1], land = (a, b) => S.base.at(a + x, b + y) - F.foot, low = F.z.reduce((a, v) => v < a ? v : a, 9), solid = { x, y, floor: low < 1 ? low - 1 : 0 }, flatly = (await import('./planes.js')).planar(F, { ...solid, fine }), m = flatly || fieldSolid(F, solid), src = SOURCES[S.source === 'laser' ? 'pamiatky' : S.source]; let high = 0; for (let i = 2; i < m.pos.length; i += 3) { if (grown && m.pos[i] > h) m.pos[i] = h; high = Math.max(high, m.pos[i]); }
  const soil = spots(away, P.half, 4).map(p => [...p, land(...p)]).filter(p => p[2] === p[2]);
  onProgress(1); return { ...m, solid: true, clean: !!flatly, key: `${S.source}-${P.lon.toFixed(5)}-${P.lat.toFixed(5)}`, title: src.name, author: src.by, licence: src.licence, page: src.page, year: S.year, credit: S.credit, size: [2 * P.half[0], 2 * P.half[1]], high, away, soil, cell: F.d };
}
