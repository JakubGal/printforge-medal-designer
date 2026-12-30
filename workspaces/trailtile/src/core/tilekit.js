// The files of a picture made of several tiles, all in one ZIP: every tile as a print of its own, the bow ties that join them,
// a page that says how to put them together, and a paper plan for the wall in true size.
import { estimate, tileOf } from './estimate.js';
import { nailAt, magnets, ties, tieRing, TIE } from './back.js';
import { colourPlan } from './picture.js';
import { spoolOf } from './palettes.js';
import { painted, paintNote } from './handmade.js';
import { onLargest } from './printers.js';
import { to3mf, toStl } from './print.js';
import { bounds } from './layout.js';
import { modelCredits, named, printFile } from './files.js';
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from '../../vendor/fflate.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), safe = s => s.replace(/[\\/:*?"<>|]/g, '').trim(), move = (r, [x, y]) => r.map(p => [p[0] + x, p[1] + y]);
/** Hours and grams do not depend on what the maker asks for them. */
const FREE = { price: Object.fromEntries(['standard', 'fine', 'resin'].map(k => [k, { base: 0, atLeast: 0, perGram: 0, perHour: 0, perColour: 0, perMl: 0 }])) };

/** How many bow ties hold a picture together. */
export const tiesIn = r => (r.tiles || []).reduce((n, t) => n + ties(t.b.lay).length, 0) / 2;
/** n bow ties side by side, ready for the plate: {pos, tri}. */
export function tiePrint(K, n) {
  const w = TIE.end * 2 + 2, h = TIE.long * 2 + 2, across = Math.max(1, Math.round(Math.sqrt(n * h / w))), at = i => ({ x: (i % across) * w, y: -Math.floor(i / across) * h, u: [1, 0], v: [0, 1] });
  return K.sync(() => K.mesh(K.Manifold.union(Array.from({ length: n }, (_, i) => K.section([tieRing(at(i))]).extrude(TIE.thick)))));
}

/** Where the nails go: [{name, x, y}] in mm of the picture. With bow ties the tiles below hang on the ones above them, so only a tile without one in its upper edge needs a nail. */
function nailsOf(r, keys) {
  const list = r.tiles, up = t => keys && ties(t.b.lay).some(q => q.v[1] < -0.9);
  return list.filter(t => !up(t)).map(t => ({ name: t.name, x: t.at[0], y: t.at[1] + nailAt(t.b.lay).y })).sort((a, b) => a.x - b.x || b.y - a.y);
}
/** A drawing of the picture in mm. back: seen from behind, with the bow ties; nails: with crosses and how far they are from the left and from the top. */
function drawing(r, { back = false, nails = [], tx, number }) {
  const list = r.tiles, box = bounds(list.flatMap(t => move(t.b.lay.outer, t.at))), W = box[2] - box[0], H = box[3] - box[1], s = Math.max(W, H) / 60, X = x => (back ? box[2] - x : x - box[0]).toFixed(1), Y = y => (box[3] - y).toFixed(1), path = p => 'M' + p.map(q => `${X(q[0])} ${Y(q[1])}`).join('L') + 'Z', big = Math.min(W, H, (list[0].b.lay.full[2] - list[0].b.lay.full[0])) * 0.16, out = [];
  const text = (x, y, size, t, more = '') => `<text x="${x}" y="${y}" font-size="${size.toFixed(1)}" text-anchor="middle" dominant-baseline="central" ${more}>${esc(t)}</text>`;
  for (const t of list) { const c = bounds(t.b.lay.outer).map((v, i) => v + t.at[i % 2]); out.push(`<path d="${path(move(t.b.lay.outer, t.at))}" fill="${back ? '#dfe3e5' : '#fff'}" stroke="#16181a" stroke-width="${(s / 9).toFixed(2)}"/>`, text(X((c[0] + c[2]) / 2), Y((c[1] + c[3]) / 2), big, t.name, 'font-weight="700"')); }
  if (back) for (const t of list) for (const q of ties(t.b.lay)) out.push(`<path d="${path(move(tieRing(q), t.at))}" fill="#d8232a"/>`);      // drawn from both sides of the seam, one on top of the other
  const n = v => number(Math.round(v)); for (const q of nails) { const x = +X(q.x), y = +Y(q.y), k = s * 0.8; out.push(`<path d="M${x - k} ${y}h${2 * k}M${x} ${y - k}v${2 * k}" stroke="#d8232a" stroke-width="${(s / 4).toFixed(2)}" fill="none"/>`, text(x, y + k + s * 1.1, s * 1.35, `${n(q.x - box[0])} | ${n(box[3] - q.y)}`, 'fill="#b0171d" font-weight="700"')); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[-s, -s, W + 2 * s, H + 2 * s].map(v => v.toFixed(1)).join(' ')}" role="img" aria-label="${esc(back ? tx('The tiles from behind') : tx('The tiles from the front'))}">${out.join('')}</svg>`;
}

const page = (lang, title, css, body) => `<!DOCTYPE html>\n<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><style>${css}</style></head><body>\n${body}\n</body></html>\n`;
/** The page that explains everything: which file is which tile, how they lie, where the bow ties and the nails go. */
function guide(d, r, facts, o) {
  const { words, title, plan, keys, nails, paper, file } = o, { tx, number, filament } = words, F = r.lay.F, box = bounds(r.tiles.flatMap(t => move(t.b.lay.outer, t.at))), n = r.tiles.length, resin = !!r.resin, p = t => `<p>${esc(t)}</p>`, h = (i, t) => `<h2>${i}. ${esc(t)}</h2>`, hrs = v => tx('about {n} h', { n: number(Math.max(1, Math.round(v))) }), size = v => number(Math.round(v / 10)), draw = q => drawing(r, { tx, number, ...q }); let i = 0;
  const colours = plan.groups.map(g => `<li><i style="background:${g.color}"></i><b>${g.slot}</b> ${esc([filament(g.name), spoolOf(g.color)].filter(Boolean).join(', '))}</li>`).join(''), rows = facts.tiles.map(t => `<tr><td><b>${t.name}</b></td><td>${esc(file(t.name))}</td><td>${esc(hrs(t.hours))}</td><td>${number(Math.round(t.grams))} g</td></tr>`).join(''), fits = onLargest(d, facts);
  const hang = { nail: () => [keys ? tx('Turn the picture over with a board under it, better with two people. The tiles at the top carry the others, so it hangs on {n} nails.', { n: nails.length }) : tx('Every tile hangs on a nail of its own: {n} nails.', { n: nails.length }), tx('The numbers beside each cross are millimetres from the left edge and from the top edge of the picture. The height has to be exact, to the side there is room in the slot. Let the heads stand about 3 mm out of the wall.'), ...(paper ? [tx('The file "{name}" shows the same in true size. Print it at 100 %, tape the sheets together, hold them to the wall and put the nails through the crosses.', { name: tx('Paper plan for the wall') })] : [])], magnets: () => [{ 4: tx('Every tile has four holes for round magnets, 10 mm wide and 2 mm thick. Glue them in with the same side up everywhere.'), 2: tx('Every tile has two holes for round magnets, 10 mm wide and 2 mm thick. Glue them in with the same side up everywhere.'), 1: tx('Every tile has one hole for a round magnet, 10 mm wide and 2 mm thick. Glue them in with the same side up everywhere.') }[magnets(r.tiles[0].b.lay).length]] }[d.back] || (() => [tx('The back is flat. Choose adhesive strips that carry the weight: a tile weighs about {g} g.', { g: number(Math.round(Math.max(...facts.tiles.map(t => t.grams)) / 10) * 10) })]);
  const out = [`<h1>${esc(title)}</h1>`, p(tx('{n} tiles, {w} × {h} cm', { n, w: size(box[2] - box[0]), h: size(box[3] - box[1]) })), h(++i, tx('Print the tiles')), p(resin ? tx('Every tile has a folder of its own with everything it needs: the map for the resin printer, its frame and its coloured parts, and a short guide. Try the fit first, once for all of them.') : tx('Every tile is one file and one print. All of them use the same filaments with the same numbers, so you load them only once. Take the same spools for all tiles, then the colours match.')), ...(resin ? [] : [p(tx('It prints lying flat, without supports. Move the small colour tower to a free corner of the plate.'))]),
    `<table><tr><th>${esc(tx('Tile'))}</th><th>${esc(resin ? tx('Folder') : tx('File'))}</th><th>${esc(tx('Printing time'))}</th><th>${esc(tx('Filament'))}</th></tr>${rows}</table>`, p([tx('Nozzle: {n} mm', { n: number(F.nozzle) }), tx('Layer height: {n} mm', { n: number(F.layer) })].join(', ')), `<ul class="colours">${colours}</ul>`, ...(resin || fits.fits ? [] : [p(tx('A tile of {size} mm does not fit on a Bambu Lab H2S with so many colours, because their colour tower needs room beside it.', { size: d.size }))]),
    h(++i, tx('Clean the edges')), p(tx('The tiles have to touch. Take a brim and small bumps off the edges with a knife.')),
    ...(painted(d) ? [h(++i, tx('Paint them')), p(paintNote(d, tx))] : []),
    h(++i, tx('Lay them face down')), p(tx('Put them on a blanket or a towel, as in this drawing. Every tile has its name on its back.')), draw({ back: true }),
    ...(keys ? [h(++i, tx('Press in the bow ties')), p(tx('{n} bow ties are needed, a few more are in the file. Each one goes into two pockets, half of it into one tile and half into its neighbour. Press it in as far as it goes. If one sits loosely, a drop of glue holds it.', { n: keys }))] : []),
    h(++i, tx('Hang it up')), ...hang().map(p), draw({ nails }),
    `<h2>${esc(tx('If a tile breaks'))}</h2>`, p(tx('Print only that tile again, for example tile {name}: "{file}" in the folder "{folder}". All the others stay as they are. Keep this ZIP, then you have the file at hand.', { name: r.tiles.at(-1).name, file: file(r.tiles.at(-1).name).replace(/\/$/, ''), folder: safe(tx('1 Tiles')) })), `<p class="small">${[tx('Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).'), ...modelCredits(r, tx), tx('If you sell the print, put this line on the packaging and on the product page.')].map(esc).join('<br>')}</p>`];
  return page(o.lang, `${title}: ${tx('How to put it together')}`, 'body{font:16px/1.5 system-ui,sans-serif;color:#16181a;max-width:46rem;margin:2rem auto;padding:0 1rem}h1{margin:0}h2{margin:2rem 0 .4rem;break-after:avoid}p{margin:.4rem 0}svg{display:block;width:100%;max-height:70vh;margin:1rem 0;break-inside:avoid}table{border-collapse:collapse;margin:1rem 0}td,th{border-bottom:1px solid #ccc;padding:.3rem 1.2rem .3rem 0;text-align:left}.colours{list-style:none;padding:0;columns:2}.colours i{display:inline-block;width:1em;height:1em;border:1px solid #888;border-radius:50%;margin-right:.5em;vertical-align:-.15em}.small{font-size:.8rem;color:#555;margin-top:2rem}', out.join('\n'));
}

/** Sheets of paper that show the picture in true size, or null when there would be too many. They fit A4 and the American Letter. */
const SHEET = [180, 245], MANY = 60;
export function paperPlan(r, { words, title, nails, lang = 'en' }) {
  const { tx } = words, box = bounds(r.tiles.flatMap(t => move(t.b.lay.outer, t.at))), [w, h] = SHEET, C = Math.ceil((box[2] - box[0]) / w), R = Math.ceil((box[3] - box[1]) / h); if (C * R > MANY) return null;
  const x0 = (box[0] + box[2] - C * w) / 2, y1 = (box[1] + box[3] + R * h) / 2, X = x => (x - x0).toFixed(2), Y = y => (y1 - y).toFixed(2), path = p => 'M' + p.map(q => `${X(q[0])} ${Y(q[1])}`).join('L') + 'Z', ring = (x, y, q) => `<circle cx="${X(x)}" cy="${Y(y)}" r="${q}" fill="none" stroke="#000" stroke-width=".4"/>`, cross = (x, y, q = 6) => `<path d="M${X(x - q)} ${Y(y)}H${X(x + q)}M${X(x)} ${Y(y + q)}V${Y(y - q)}" stroke="#000" stroke-width=".5" fill="none"/>`;
  const all = r.tiles.map(t => `<path d="${path(move(t.b.lay.outer, t.at))}" fill="none" stroke="#000" stroke-width=".4"/><text x="${X(t.at[0])}" y="${Y(t.at[1])}" font-size="24" fill="#aaa" text-anchor="middle" dominant-baseline="central">${t.name}</text>${t.b.lay.back === 'magnets' ? magnets(t.b.lay).map(q => ring(q[0] + t.at[0], q[1] + t.at[1], 5)).join('') : ''}`).join('') + nails.map(q => cross(q.x, q.y) + ring(q.x, q.y, 1.5)).join(''), sheets = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) sheets.push(`<section><p><b>${j * C + i + 1} / ${C * R}</b> ${esc(tx('row {a}, column {b}', { a: j + 1, b: i + 1 }))}, ${esc(title)}. ${esc(tx('Print it at 100 %: this line is 10 cm long.'))}</p><svg class="rule" viewBox="0 0 100 3" width="100mm" height="3mm"><path d="M.2 0v3M99.800 0v3M0 1.500h100" stroke="#000" stroke-width=".4"/></svg><svg class="sheet" viewBox="${i * w} ${j * h} ${w} ${h}" width="${w}mm" height="${h}mm"><use href="#all"/><rect x="${i * w}" y="${j * h}" width="${w}" height="${h}" fill="none" stroke="#999" stroke-width=".4" stroke-dasharray="3 2"/></svg></section>`);
  return page(lang, `${title}: ${tx('Paper plan for the wall')}`, '@page{margin:8mm}body{font:10px/1.4 system-ui,sans-serif;margin:0}section{break-after:page;break-inside:avoid;margin:0 auto;width:180mm}section:last-child{break-after:auto}p{margin:0 0 1mm}svg{display:block}.rule{margin-bottom:1mm}@media screen{section{margin:1rem auto}}', `<svg width="0" height="0" style="position:absolute"><defs><g id="all">${all}</g></defs></svg>${sheets.join('\n')}`);
}

/**
 * Everything for a picture of several tiles as a ZIP. what: '3mf' or 'stl'; resin maps have their own files for every tile. words: the language of the names in the files.
 * One file after the other is made and packed, so only one tile needs the memory. put(bytes) gets the ZIP in pieces; without it the whole ZIP is returned.
 */
export async function tileKit(K, d, r, what, on, words, put = null, grams = null) {
  const { tx } = words, title = d.title || tx('Map'), pieces = [], zip = new Zip((e, u) => { if (e) throw e; (put || (v => pieces.push(v)))(u); }), add = (name, bytes, level = 0) => { const f = level ? new ZipDeflate(name, { level }) : new ZipPassThrough(name); zip.add(f); f.push(bytes, true); };
  r = { ...r, tiles: r.tiles.slice().sort((a, b) => a.name < b.name ? -1 : 1) };      // A1 comes first, whichever was built first
  const n = r.tiles.length, resin = !!r.resin, facts = estimate(d, r, FREE), plan = colourPlan(d, r), first = safe(tx('1 Tiles')), name = t => safe(tx('Tile {name}', { name: t })), stl = what === 'stl', need = tiesIn(r), nails = d.back === 'nail' ? nailsOf(r, need) : [], lang = words.lang || 'en', paper = nails.length || d.back === 'magnets' ? paperPlan(r, { words, title, nails, lang }) : null, kit = resin ? await import('./kit.js') : null;
  const file = t => resin || stl ? `${name(t)}/` : `${name(t)}.3mf`; add(`${safe(tx('How to put it together'))}.html`, strToU8(guide(d, r, facts, { words, title, plan, keys: need, nails, paper, file, lang })), 6); if (paper) add(`${safe(tx('Paper plan for the wall'))}.html`, strToU8(paper), 6);
  for (const [i, t] of r.tiles.entries()) {
    const q = tileOf(d, r, t.id), say = (text, f) => on(text, (i + f) / n, { tile: i + 1, of: n }), own = `${title} ${t.name}`;
    if (resin) { const test = safe(tx('3 Try the fit first')); for (const [k, [bytes, { level }]] of Object.entries(kit.resinFiles(K, q.d, q.b, say, words, { title: own, test: !i }))) add(k.startsWith(test + '/') ? k : `${first}/${name(t.name)}/${k}`, bytes, level); continue; }
    if (stl) { const { parts, plan: P } = named(K, q.d, q.b, say, words); for (const g of P.groups) { const l = parts.filter(p => p.slot === g.slot); if (l.length) add(`${first}/${name(t.name)}/${g.slot} ${safe(g.name)}.stl`, toStl(l), 4); } } else add(`${first}/${file(t.name)}`, printFile(K, q.d, q.b, '3mf', say, words, own, grams));
  }
  if (need) { const m = tiePrint(K, need + Math.max(1, Math.ceil(need / 8))), called = tx('Bow ties'); if (stl) add(`${safe(tx('2 Bow ties'))}.stl`, toStl([m]), 4); else add(`${safe(tx('2 Bow ties'))}.3mf`, to3mf([{ ...m, name: called, slot: 1, color: '#2e3038', filament: '' }], { groups: [{ color: '#2e3038', name: tx('Any'), slot: 1 }] }, { title: called, layer: r.lay.F.layer })); }
  zip.end(); if (put) return null; let size = 0; for (const u of pieces) size += u.length; const all = new Uint8Array(size); let o = 0; for (const u of pieces) { all.set(u, o); o += u.length; } return all;
}
