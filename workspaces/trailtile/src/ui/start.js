// The start page: one photo of a finished map in a room with the ways to begin, then examples, then everything the editor can do, each with a picture that leads straight to it.
import { el, svg, icon, touch } from './dom.js';
import { tx, rich, comma } from './lang.js';
import { CONFIG } from '../../config.js';
import { searchField } from './search.js';
import { sizeArt } from './art.js';
import { findRun, appNames } from './findrun.js';
import { source } from './sources.js';
import { LISTS } from './addresses.js';
import { claudeBox, whole } from './pages.js';
import { WALL } from './wall.js';
import { readyShelf, readyFor } from './ready.js';
import { PAINTED, LEVELS, paintAs } from '../core/handmade.js';
import { painting } from './hidden.js';

const pic = (name, w, h, alt = '') => el('img', { src: `assets/${name}.webp`, alt, width: w, height: h, loading: 'lazy', decoding: 'async' });
/** Places to try, as the search would find them. */
const TRY = [
  { name: 'Bansk\u00e1 \u0160tiavnica', lon: 18.8929, lat: 48.4586, sort: 'place', kind: 'town' },
  { name: 'Matterhorn', lon: 7.6585, lat: 45.9766, sort: 'natural', kind: 'peak' },
  { name: 'Bratislavsk\u00fd hrad', lon: 17.100106, lat: 48.142297, size: 92, h: 31 },
];
/** Everything the editor can do: its part, the example that shows it best, and a few words. The pictures are assets/can/<part>.webp */
const CAN = [
  ['style', 'snowdon', tx('Mountains, city, layers'), tx('Five ways to draw the land, and how steep it gets')],
  ['colours', 'krumlov', tx('Any colours'), tx('Ready palettes, or click a part and choose its colour')],
  ['text', 'tatry', tx('Name, time, flag'), tx('Six kinds of letters, up to eight runs on one frame')],
  ['shape', 'trecime', tx('Four shapes, any size'), tx('Hexagon, circle, square or poster, 5 to 34 cm')],
  ['tiles', 'tatry', tx('One picture of many tiles'), tx('As wide as your sofa, joined at the back')],
  ['places', 'krumlov', tx('Landmarks that stand out'), tx('Churches and castles larger than life, as on a tourist map')],
  ['names', 'tatry', tx('Names where you want them'), tx('Peaks, towns or your own words, drag them around')],
  ['route', 'praha', tx('Your line'), tx('Thicker, another colour, and your home stays hidden')],
  ['detail', 'dom', tx('Down to single windows'), tx('Three levels of detail, from quick to finest')],
  ['home', 'tatry', tx('See it in a room'), tx('Above the sofa, on a shelf or on the desk')],
  ['printed', 'praha', tx('See it as a print'), tx('A photo of the finished piece, layer by layer')],
  ['back', 'tatry', tx('A message on the back'), tx('For a present, with a slot for one nail')],
];

/** Examples that are painted by hand once they are printed: which one, the way it is painted, and how finely. The pictures are assets/home/painted-<example>.webp, and one with a comma where numbers stand on the frame. */
const PAINT = [['tatry', 'snow', 'quick'], ['krumlov', 'story', 'fine'], ['dom', 'nature', 'fine'], ['trecime', 'glow', 'quick']];
/** What people ask before they order, with short answers. */
const ASK = [
  [tx('How does it hang?'), tx('On one nail: the back has a hidden slot. You can also choose magnets, or a stand for the desk.')],
  [tx('How long does it take?'), tx('Next to the price you see how long your map prints, from a few hours to several days. You agree the day of delivery with the maker.')],
  [tx('What is it made of?'), tx(painting ? 'Usually of PLA, a hard plastic. The colours go all the way through. If you like, somebody paints the map by hand on top of that, with acrylic paint. The finest level is made of resin.' : 'Usually of PLA, a hard plastic. The colours go all the way through, nothing is painted. The finest level is made of resin.')],
  [tx('What if a tile breaks?'), tx('Every tile of a large picture is a piece of its own, with a letter and a number. Only that one is printed again, the others stay on the wall.')],
  [tx('Sun, dust and water?'), tx('It is made for indoors. A soft brush takes the dust off. Do not leave it in a hot car, from about 50 \u00b0C it can bend.')],
  [tx('Can I come back to it later?'), tx('Yes. This browser remembers your last map and your basket, and the link you copy opens the map on any device.')],
];

export function startPage(app, examples) {
  const sign = (ico, title, small, f) => el('button.post-sign', { type: 'button', onclick: f }, el('span.in', icon(ico, 28), el('b', title), el('small', small)));
  const go = p => { find.q.value = ''; find.stop(); app.begin(p); };
  const find = searchField({ placeholder: tx('Town, mountain, castle, address'), label: tx('Search for a place'), pick: go, extra: async t => (await readyFor(t, shelf.land())).map(r => ({ name: r.name, detail: tx('Ready map, just add your name'), pick: () => { find.q.value = ''; find.stop(); app.openReady(r.id); } })), sorry: tx('The search does not answer right now. Try again in a minute, or choose it on the map.') });
  find.box.append(el('button.sign.look-up', { type: 'button', onclick: () => { if (find.q.value.trim().length > 1) find.q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); find.q.focus(); } }, el('span', tx('Show#place'))));
  // the best known ready maps of the country stand right under the search; without them a few places to try
  const shelf = readyShelf(app), tries = el('p.tries'), all = () => el('button.all', { type: 'button', onclick: () => shelf.box.scrollIntoView() }, tx('More ready maps'), icon('down', 18)); app.readyHere = (land, list) => { const best = ['hike', 'race', 'building'].map(k => list.find(t => t.kind === k)).filter(Boolean); tries.replaceChildren(el('span', tx('For example')), ...best.map(t => el('button', { type: 'button', onclick: () => app.openReady(t.id) }, t.title)), all()); };
  app.toSearch = () => { scrollTo({ top: 0, behavior: 'smooth' }); find.q.focus({ preventScroll: true }); }; app.popular = l => { shelf.show(l); shelf.box.scrollIntoView(); };
  shelf.start.then(() => { if (!tries.childElementCount) tries.replaceChildren(el('span', tx('For example')), ...TRY.map(p => el('button', { type: 'button', onclick: () => go(p) }, p.name))); });
  const plate = el('div.plate', el('span', el('i', tx('No file?'), ' '), tx('Find it in')), ['strava', 'garmin'].map(source).map(s => el('a', { href: LISTS[s.id], target: '_blank', onclick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); findRun(app, s.id, e); } }, s.watch || s.name)), el('button', { type: 'button', onclick: () => findRun(app) }, tx('Another app#link')));
  const again = el('div.again', { hidden: true }), show = () => { const d = app.last?.(); again.hidden = !d; if (d) again.replaceChildren(el('button.btn', { type: 'button', onclick: () => app.open(d) }, icon('edit', 20), el('span', d.title ? tx('Continue with {title}', { title: d.title }) : tx('Continue your last map')))); }; setTimeout(show);
  const photo = el('picture.photo', el('source', { media: '(max-width: 599px) and (orientation: portrait)', srcset: 'assets/home/hero-tall.webp' }), el('img', { src: 'assets/home/hero.webp', alt: tx('Seven 3D maps of towns, mountains and islands on the wall above a sofa'), width: 2400, height: 1350, fetchPriority: 'high', decoding: 'async' }));
  // every map in the photo can be clicked and opens in 3D; the shapes fill their box the same way as the photo does
  const say = i => tag.replaceChildren(...i === undefined ? [el('b', tx('All made here')), el('small', touch ? tx('Tap a map and turn it in 3D') : tx('Click a map and turn it in 3D'))] : [el('b', WALL[i][0]), el('small', tx('Turn it in 3D'))]), tag = el('p.tag');
  const hung = (kind, w, h, x, y, R, fit) => svg('svg', { class: 'hung ' + kind, viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: fit }, WALL.map(([name, code], i) => { const [u, v] = [[0, -2], [-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [0, 2]][i], a = R * Math.sqrt(0.75), cx = x + u * 1.5 * R, cy = y + v * a, open = () => app.hung(code); const g = svg('polygon', { points: [[R, 0], [R / 2, a], [-R / 2, a], [-R, 0], [-R / 2, -a], [R / 2, -a]].map(p => [cx + p[0], cy + p[1]].join()).join(' '), role: 'button', tabindex: 0, 'aria-label': tx('{name}: turn it in 3D', { name }) }); g.onclick = open; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }; g.onpointerenter = g.onfocus = () => say(i); g.onpointerleave = g.onblur = () => say(); return g; })); say();
  const hero = el('div.hero', el('div.hello', el('h1', tx('Your town, your run, your mountain')), el('p.lead', tx('As a 3D printed map for the wall or the desk. Design it here in a few minutes, then order it or print it yourself.')),
    find.box, tries, el('div.post', sign('upload', tx('Upload a run'), tx('GPX, FIT or TCX'), () => app.chooseFile()), plate, sign('draw', tx('Draw a route'), tx('along real paths'), () => app.openMap('draw', { fresh: true })), sign('map', tx('Choose on the map'), tx('any place on Earth'), () => app.openMap('area', { fresh: true }))), again), el('div.wall', photo, hung('wide', 2400, 1350, 1728, 540, 150, 'xMaxYMin slice'), hung('tall', 1000, 1291, 500, 549, 150, 'xMidYMin slice'), tag));
  const cards = el('div.examples', examples.map(e => el('div.example', el('button', { type: 'button', onclick: () => app.example(e.id) }, pic(`examples/${e.id}${comma ? '-comma' : ''}`, 320, 240), el('b', tx(e.title)), el('small', tx(e.note))), app.howMade?.(e))));
  const box = el('div.start', hero, shelf.box, el('section.shelf.variety', el('h2', tx('Every map can look different')), el('p', tx('The same tools, eight other looks. Open one and change it, or see how it was made.')), cards),
    painting && el('section.shelf.by-brush', el('h2', tx('Or painted by hand')), el('p', tx('Printed first, then painted with a real brush. Take one of twelve ways, with a few fast strokes or down to every window, or paint on the map yourself.')), el('div.brushed', PAINT.map(([id, kind, level]) => el('button', { type: 'button', onclick: () => app.example(id, d => { paintAs(d, kind); d.paint.level = level; }) }, pic(`home/painted-${id}${id === 'tatry' && comma ? '-comma' : ''}`, 720, 480), el('b', tx(PAINTED[kind].label)), el('small', `${tx(examples.find(e => e.id === id).title)}, ${tx(LEVELS[level].label).toLowerCase()}`)))), el('button.link.how', { type: 'button', onclick: () => app.lead('paint') }, tx('Show me how it works'))));
  return { box, again: show, shelf };
}

export function aboutPage(app) {
  const sizes = el('div.scale', [[80, tx('Magnet')], [120, tx('Small')], [200, tx('Shelf')], [300, tx('Wall')]].map(([mm, t]) => el('figure', sizeArt('hexagon', mm), el('figcaption', el('b', t), ` ${mm / 10} cm`))));
  const can = el('div.can', CAN.map(([part, id, title, says]) => el('button', { type: 'button', 'data-can': part, onclick: () => app.tryOut(id, part) }, pic(`can/${part}${part === 'back' && comma ? '-comma' : ''}`, 480, 320), el('b', title), el('small', says))));
  const level = (name, title, says) => el('figure', pic(`can/${name}`, 480, 320), el('figcaption', el('b', title), el('span', says)));
  return el('div.about',
    el('section', el('h2', tx('Everything you can do here')), el('p', tx('Click a picture and try it on an example. Nothing to install, no account.')), can),
    el('section', el('h2', tx('From the idea to your wall')), el('ol.steps', el('li', el('b', tx('Choose the place')), el('span', tx('Upload the file from your watch or app, type the name of a town, or click along the map. The line follows real paths and streets.'))), el('li', el('b', tx('Make it yours')), el('span', tx('Change the colours, the shape and the texts. Look at the map on a wall, or as a photo of the finished print.'))), el('li', el('b', tx('Order it or print it')), el('span', tx('Put it in the basket and send the order, or save the file and print it on your own 3D printer.'))))),
    el('section', el('h2', tx('Three levels of detail')), el('div.levels', level('simple', tx('Simple'), tx('In colour, with the common 0.4 mm nozzle. Quick and cheap, good for mountains.')), level('fine', tx('Fine#quality'), tx('In colour, with a 0.2 mm nozzle. Small houses, courtyards and thin streams stay visible.')), level('finest', tx('Finest, one colour'), tx('From a resin printer: roofs, towers and rows of windows. The route and the water are glued in, in colour.')))),
    el('section', el('h2', tx('From fridge magnet to wall piece')), el('p', tx('The dashed line is a sheet of A4 paper. Larger pictures are made of several tiles.')), sizes),
    el('section', el('h2', tx('Good to know')), el('div.answers', ASK.map(([q, says]) => el('div', el('h3', q), el('p', says))))),
    el('section.two', el('div', el('h2', tx('Your run stays private')), el('p', tx('The file is read in your browser and is not sent anywhere. Only the map around your route is loaded from public map services. You can also hide the start and finish. A link you share does not contain them then.')), el('p', tx('To show the maps of your own country first, the page asks the map service which country you are in. Nothing about it is kept.'))), el('div', el('h2', tx('Where do I find my file?')), el('p', tx('In your running app, or on its website. Choose yours and see where to click.')), appNames(app))),
    el('section.two', el('div', el('h2', tx('Make maps with Claude')), el('p', tx('Claude can make a map for you from one sentence, such as \u201ca poster of the Tre Cime loop in warm colours\u201d.')), el('button.btn', { type: 'button', onclick: () => claudeBox(app) }, icon('plug', 20), el('span', tx('How to connect Claude')))), el('div', el('h2', tx('With your own 3D printer')), el('p', tx('Save the map as one file with all its colours. It opens in Bambu Studio, OrcaSlicer and PrusaSlicer and prints lying flat, without supports. The file is free.')))),
    credits());
}
const a = (href, t) => el('a', { href, target: '_blank', rel: 'noopener' }, t);
const credits = () => el('footer', whole && el('p', rich('{name} is one of the studios on {site}.', { name: CONFIG.name, site: el('a', { href: whole.href }, whole.name) })), el('p', rich('Map data \u00a9 {osm} (ODbL), tiles by {free} and {tiles}. Single houses: {overpass} and {overture}. Heights: {heights} and {terrain}. Search: {photon} and {nominatim}. Paths: {valhalla}, {brouter} and {osrm}. Marked trails: {trails}. Where a map uses a 3D model or a laser scan, its source is named next to the map. The examples also show data \u00a9 \u00daGKK SR, \u010c\u00daZK and IPR Praha (CC BY 4.0).', { osm: a('https://www.openstreetmap.org/copyright', tx('OpenStreetMap contributors')), overpass: a('https://overpass.private.coffee', 'Overpass API'), overture: a('https://docs.overturemaps.org/attribution/', 'Overture Maps Foundation'), free: a('https://openfreemap.org', 'OpenFreeMap'), tiles: a('https://openmaptiles.org', 'OpenMapTiles'), heights: a('https://mapterhorn.com/attribution', 'Mapterhorn'), terrain: a('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles'), photon: a('https://photon.komoot.io', 'Photon'), nominatim: a('https://nominatim.org', 'Nominatim'), valhalla: a('https://valhalla.openstreetmap.de', 'Valhalla'), brouter: a('https://brouter.de', 'BRouter'), osrm: a('https://project-osrm.org', 'OSRM'), trails: a('https://hiking.waymarkedtrails.org', 'Waymarked Trails') })));
