// The start page, the page below it, and the small dialogs.
import { el, svg, icon, copy, toast } from './dom.js';
import { tx, rich, number, filament, comma } from './lang.js';
import { CONFIG } from '../../config.js';
import { DETAIL } from '../core/design.js';
import { isBuilding, spanOf, widthFor } from '../core/data.js';
import { searchField } from './search.js';
import { sizeArt } from './art.js';
import { guideCard, guideBox, hasGuide } from './guide.js';
import { findRun, appNames } from './findrun.js';
import { source } from './sources.js';
import { LISTS } from './addresses.js';

export const logo = (s = 30) => svg('svg', { viewBox: '0 0 100 88', width: s, height: s * 0.88, 'aria-hidden': 'true' }, svg('clipPath', { id: 'lg' }, svg('path', { d: 'M97 44 73.500 84.700H26.500L3 44 26.500 3.300H73.500Z' })), svg('g', { 'clip-path': 'url(#lg)' }, svg('rect', { width: 100, height: 88, fill: '#fff' }), svg('rect', { y: 30, width: 100, height: 28, fill: '#d8232a' })), svg('path', { d: 'M97 44 73.500 84.700H26.500L3 44 26.500 3.300H73.500Z', fill: 'none', stroke: '#16181a', 'stroke-width': 6, 'stroke-linejoin': 'round' }));

/** The website that this one is a part of. Where Trailtile runs alone, there is nothing above it to go back to. */
export const whole = CONFIG.partOf && new URL(CONFIG.partOf.href, location.href).pathname !== location.pathname.replace(/index\.html$/, '') ? CONFIG.partOf : null;

export function startPage(app, examples) {
  const sign = (ico, title, small, f) => el('button.post-sign', { type: 'button', onclick: f }, el('span.in', icon(ico, 28), el('b', title), el('small', small)));
  const plate = el('div.plate', el('span', el('i', tx('No file?'), ' '), tx('Find it in')), ['strava', 'garmin'].map(source).map(s => el('a', { href: LISTS[s.id], target: '_blank', onclick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); findRun(app, s.id, e); } }, s.watch || s.name)), el('button', { type: 'button', onclick: () => findRun(app) }, tx('Another app#link')));
  const again = el('div.again', { hidden: true }), show = () => { const d = app.last?.(); again.hidden = !d; if (d) again.replaceChildren(el('button.btn', { type: 'button', onclick: () => app.open(d, 'route') }, icon('edit', 20), el('span', d.title ? tx('Continue with {title}', { title: d.title }) : tx('Continue your last map')))); }; setTimeout(show);
  const cards = el('div.examples', examples.map(e => el('button', { type: 'button', onclick: () => app.example(e.id) }, el('img', { src: `assets/examples/${e.id}${comma ? '-comma' : ''}.webp`, alt: '', width: 320, height: 240, loading: 'lazy', decoding: 'async' }), el('b', tx(e.title)), el('small', tx(e.note)))));
  const box = el('div.start', el('div.hello', el('h1', tx('Your run as a 3D map')), el('p.lead', tx('Upload a run or draw any route. Choose the style and colours, turn it around in 3D, then print it yourself or have it printed.')),
    el('div.post', sign('upload', tx('Upload a run'), tx('GPX, FIT or TCX'), () => app.chooseFile()), plate, sign('draw', tx('Draw a route'), tx('along real paths'), () => app.openMap('draw', { fresh: true })), sign('map', tx('Choose a place'), tx('no route needed'), () => app.openMap('area', { fresh: true })), sign('tower', tx('Choose a building'), tx('even your house'), () => buildingBox(app))), again), guideCard(), el('div.shelf', el('h2', tx('Or start from one of these')), cards));
  return { box, again: show };
}

export function aboutPage(app) {
  const sizes = el('div.scale', [[80, 'Magnet'], [120, 'Small'], [200, 'Shelf'], [300, 'Wall']].map(([mm, t]) => el('figure', sizeArt('hexagon', mm), el('figcaption', el('b', tx(t)), ` ${mm} mm`))));
  return el('div.about', el('section', el('div.head', el('h2', tx('How it works')), hasGuide && el('button.btn', { type: 'button', onclick: () => guideBox() }, icon('play', 20), el('span', tx('Watch the video')))), el('ol.steps', el('li', el('b', tx('Choose the route')), el('span', tx('Upload the file from your watch or app, or click along the map. The line follows real paths and streets.'))), el('li', el('b', tx('Make it yours')), el('span', tx('Mountains or a city with its buildings, four shapes, sixteen palettes, any colour you like. Name the run, add the time and date, mark the places that matter.'))), el('li', el('b', tx('Get it#step')), el('span', tx('Download a file for a 3D printer, or send the link to someone who prints it for you.'))))),
    el('section', el('h2', tx('From fridge magnet to wall piece')), el('p', tx('The dashed line is a sheet of A4 paper.')), sizes),
    el('section.two', el('div', el('h2', tx('Three levels of detail')), el('p', rich('{standard} prints with the common 0.4 mm nozzle. {fine} uses a 0.2 mm nozzle: small houses, courtyards and thin streams stay visible, and letters can be half as big. It takes longer and costs more. {resin} is the finest: an SLA printer makes the map in one colour, with roofs, towers and rows of windows, and you glue in the route, the water and the parks as separate coloured parts. The 3D view always shows what the printer can really do.', { standard: el('b', tx('Standard')), fine: el('b', tx('Fine')), resin: el('b', tx('Resin')) }))), el('div', el('h2', tx('Your run stays private')), el('p', tx('The file is read in your browser and is not sent anywhere. Only the map around your route is loaded from public map services. You can also hide the start and finish. A link you share does not contain them then.')))),
    el('section.two', el('div', el('h2', tx('Where do I find my file?')), el('p', tx('In your running app, or on its website. Choose yours and see where to click.')), appNames(app)), el('div', el('h2', tx('Make maps with Claude')), el('p', tx('Claude can make a map for you from one sentence, such as \u201ca poster of the Tre Cime loop in warm colours\u201d.')), el('button.btn', { type: 'button', onclick: () => claudeBox(app) }, icon('plug', 20), el('span', tx('How to connect Claude'))))),
    el('footer', whole && el('p', rich('{name} is one of the studios on {site}.', { name: CONFIG.name, site: el('a', { href: whole.href }, whole.name) })), el('p', rich('Map data \u00a9 {osm} (ODbL), tiles by {free} and {tiles}. Single houses: {overpass} and {overture}. Heights: {heights} and {terrain}. Search: {photon} and {nominatim}. Paths: {valhalla}, {brouter} and {osrm}. Marked trails: {trails}. Where a map uses a 3D model or a laser scan, its source is named next to the map. The examples and the video also show data \u00a9 \u00daGKK SR, \u010c\u00daZK and IPR Praha (CC BY 4.0).', { osm: a('https://www.openstreetmap.org/copyright', tx('OpenStreetMap contributors')), overpass: a('https://overpass.private.coffee', 'Overpass API'), overture: a('https://docs.overturemaps.org/attribution/', 'Overture Maps Foundation'), free: a('https://openfreemap.org', 'OpenFreeMap'), tiles: a('https://openmaptiles.org', 'OpenMapTiles'), heights: a('https://mapterhorn.com/attribution', 'Mapterhorn'), terrain: a('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles'), photon: a('https://photon.komoot.io', 'Photon'), nominatim: a('https://nominatim.org', 'Nominatim'), valhalla: a('https://valhalla.openstreetmap.de', 'Valhalla'), brouter: a('https://brouter.de', 'BRouter'), osrm: a('https://project-osrm.org', 'OSRM'), trails: a('https://hiking.waymarkedtrails.org', 'Waymarked Trails') }))));
}
const a = (href, t) => el('a', { href, target: '_blank', rel: 'noopener' }, t);

function dialog(title, ...kids) { const d = el('dialog.box', { 'aria-label': title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, el('div.box-in', el('header', el('h2', title), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), ...kids)); document.body.append(d); d.showModal(); return d; }

/** Buildings to try, as they stand in OpenStreetMap: their middle, and their size and height in metres. */
const TRY = [
  { name: 'D\u00f3m sv\u00e4tej Al\u017ebety', town: 'Ko\u0161ice', lon: 21.25815, lat: 48.720276, size: 62, h: 52 },
  { name: 'Bratislavsk\u00fd hrad', town: 'Bratislava', lon: 17.100106, lat: 48.142297, size: 92, h: 31 },
  { name: 'Starom\u011bstsk\u00e1 mosteck\u00e1 v\u011b\u017e', town: tx('Prague'), title: 'Mosteck\u00e1 v\u011b\u017e', lon: 14.413606, lat: 50.086167, size: 14, h: 50 },
];
/** For people without a run: one building, up close. */
export function buildingBox(app) {
  const go = p => { box.close(); app.building(p); };
  /** A town or a street is no building, but the map can start there. */
  const there = async p => { box.close(); await app.openMap('area', { fresh: true }); app.map.goTo(p, p.sort === 'highway' ? Math.max(250, spanOf(p) * 1.1) : widthFor(p, app.store.d)); toast(tx('{name} is not a single building. Move the map until yours is in the frame.', { name: p.name }), { ms: 7000 }); };
  const f = searchField({ placeholder: tx('Church, castle, address'), label: tx('Name or address of the building'), first: isBuilding, pick: p => isBuilding(p) ? go(p) : there(p), sorry: tx('The search does not answer right now. Try again in a minute, or choose it on the map.') });
  const box = dialog(tx('Choose a building'), el('p', tx('Type its name or address. The map shows this one building up close, with a little of what stands around it.')), f.box, el('h3', tx('Or try one of these')), el('div.ones', TRY.map(p => el('button', { type: 'button', onclick: () => go(p) }, el('b', p.name), el('small', p.town)))), el('button.link', { type: 'button', onclick: () => { box.close(); app.openMap('area', { fresh: true }); } }, tx('Choose it on the map')));
  box.classList.add('one'); box.addEventListener('close', f.stop); f.q.focus();
}

export function printedBox(app) {
  if (app.store.d.detail === 'resin') { gluedBox(app); return; } const d = app.store.d, p = app.plan(), fine = d.detail === 'fine';
  dialog(tx('Your print file is ready'), el('ol.steps', el('li', el('b', tx('Open it in your slicer')), el('span', tx('Bambu Studio, OrcaSlicer or PrusaSlicer. If Bambu Studio says it will load only the geometry, click OK; the colours are kept.'))), el('li', el('b', tx('Give every colour its filament')), el('span', el('span.need', p.groups.map(g => el('span', el('i', { style: { background: g.color } }), `${g.slot} ${filament(g.name)}`))))), el('li', el('b', tx('Use a {n} mm nozzle with {l} mm layers', { n: number(fine ? 0.2 : 0.4), l: number(fine ? 0.12 : 0.2) })), el('span', tx('It prints lying flat, without supports. Move the small colour tower to a free corner of the plate.')))), el('p.hint', tx('The map is made for these layers, so land colours change exactly between two of them.')));
}

/** After the download of a resin map: from the ZIP to the finished piece. */
function gluedBox(app) {
  const d = app.store.d, D = DETAIL[d.resin.nozzle], n = app.estimate('resin')?.pieces || 1;
  dialog(tx('Your files are ready'), el('ol.steps', el('li', el('b', tx('Try the fit first')), el('span', tx('Print the small block in resin and the strip with your filament. The tightest pocket that the strip drops into without force shows how much room your printers need. If it is not {gap} mm, change the room here and download again.', { gap: number(d.resin.gap) }))),
    el('li', el('b', tx('Print the map in resin')), el('span', n > 1 ? tx('{n} pieces, lying flat, without supports. Layers of 0.05 mm, anti-aliasing on.', { n }) : tx('One piece, lying flat, without supports. Layers of 0.05 mm, anti-aliasing on.'))),
    el('li', el('b', tx('Print the frame and the coloured parts')), el('span', tx('With a {n} mm nozzle and {l} mm layers. There is one file for each colour.', { n: number(D.nozzle), l: number(D.layer) }))),
    el('li', el('b', tx('Glue it together')), el('span', tx('Lay the map into the frame, then drop the parts into their pockets. The drawing in the ZIP shows where each one goes.')))), el('p.hint', tx('All of this is also in the READ ME file.')));
}

export async function claudeBox(app) {
  const has = document.body.dataset.screen === 'edit', home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), here = home ? CONFIG.site : location.origin + location.pathname.replace(/index\.html$/, '');
  const row = t => { const b = el('button.icon', { type: 'button', title: tx('Copy'), 'aria-label': tx('Copy'), onclick: async () => toast(await copy(t) ? tx('Copied') : tx('Could not be copied'), { ms: 1800 }) }, icon('copy', 19)); return el('div.code', el('code', t), b); };
  const own = home ? (await fetch('trailtile.json').then(r => r.json()).catch(() => ({}))).server : '', command = `claude mcp add --scope user trailtile -- ${own ? `node "${own}"` : here ? `npx -y ${here}mcp/trailtile.tgz` : 'node path/to/trailtile/mcp/server.mjs'}`;
  const chat = [el('h3', tx('In any Claude chat')), !here ? el('p', tx('Once this site is online, any Claude can use it with a short sentence and a link. A chat on claude.ai cannot reach your own computer, so until then use one of the other two ways.')) : el('p', tx('Paste this and finish the sentence. Claude reads a short guide and answers with a link that opens the finished map here.')), here && row(tx('Read {here}llms.txt and make me a 3D map of ', { here }))];
  const local = [el('h3', tx('In Claude Code')), el('p', tx('Run this once in a terminal. Then ask for a map, or give Claude the file of your run. It sees pictures of the map and can save the print file.')), row(command), el('h3', tx('In Claude Desktop')), el('p', tx('Download the extension, open it and choose Install.')), el('a.btn', { href: 'mcp/trailtile.mcpb', download: 'trailtile.mcpb' }, icon('download', 20), el('span', tx('Download the extension')))];
  dialog(tx('Use with Claude'), ...(home ? [...local, ...chat] : [...chat, ...local]), has && el('h3', tx('With this map')), has && el('p', tx('Give Claude the link to your map and say what to change.')), has && el('button.btn', { type: 'button', onclick: () => app.copyLink() }, icon('link', 20), el('span', tx('Copy the link to this map'))));
}
