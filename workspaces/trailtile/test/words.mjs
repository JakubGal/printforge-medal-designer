// Maps from words: a few requests, all links in llms.txt, and messages for mistakes.  node test/words.mjs   (needs the internet)
import { readFile } from 'node:fs/promises';
import { check, rejects, end } from './check.mjs';
import { designFrom, wordsNow } from '../src/core/words.js';
import { offered } from '../src/core/handmade.js';
import { CONFIG } from '../config.js';
import { candidates } from '../src/core/names.js';
import { layout } from '../src/core/layout.js';
import { loadArea } from '../src/core/scene.js';
import { platform } from '../src/core/platform-node.js';
import { blank, clean } from '../src/core/design.js';
import { layoutsOf } from '../src/core/tiles.js';
import { bounds } from '../src/core/layout.js';

offered.painting = !!CONFIG.painting; const text = await readFile(new URL('../llms.txt', import.meta.url), 'utf8'), links = [...text.matchAll(/^- [^:]+: (http\S+#\S+)$/gm)].map(m => Object.fromEntries(new URLSearchParams(m[1].split('#')[1]))); check('llms.txt has examples', links.length >= 4); check('llms.txt explains every word', Object.keys(wordsNow()).every(k => text.includes(`\`${k}\``)));
for (const q of links) { const r = await designFrom(q), d = r.design; check(`link for ${q.title || q.place}`, d.title === (q.title || r.places[0].name) && (q.place ? d.area && !d.route : d.route?.km > 2) && !d.border === !/^Slovensko$/.test(q.place) && (!q.mark || d.marks.length === 1 && d.marks[0].big === 2) && (!q.tourist || d.tour.on) && (!q.km || d.route.km === +q.km) && (!q.time || d.route.seconds > 0), `${r.places.map(p => p.name).join(' > ')}${d.route ? `, ${d.route.km} km` : `, ${d.area.width} m wide`}`); }
const base = (await designFrom({ place: 'Zermatt', width: 8, names: ['Matterhorn'], colors: 'route:#ff3300|water:#112233' })).design; check('own names and colours', base.names.own.length === 1 && base.colors.route === '#ff3300');
const c = (await designFrom({ title: '', hide: ['Matterhorn'], colors: [], palette: 'night', message: 'For Dad', runs: ['2024 4:12:07', '17 May 2025 3:59:01', '2026'] }, { base })).design; check('changes and takes away', c.title === '' && !c.names.own.length && !Object.keys(c.colors).length && c.palette === 'night' && c.message === 'For Dad' && JSON.stringify(c.frame.runs) === '[["2024","4:12:07"],["17 May 2025","3:59:01"],["2026",""]]', JSON.stringify(c.frame.runs));
await rejects('unknown place', () => designFrom({ place: 'Qwxzyvut Hlmnop' }), /found/i); await rejects('one place is no route', () => designFrom({ via: 'Rysy' }), /two places/); await rejects('wrong style', () => designFrom({ place: '48.1,17.1', style: 'cartoon' }), /Choose from/); await rejects('nothing to show', () => designFrom({ title: 'x' }), /Say what the map should show/); await rejects('places far apart', () => designFrom({ via: '48.14,17.10|52.52,13.40' }), /km apart/);
// wherever people live the houses are what somebody wants to see; mountains, countries and islands are land
for (const [place, style] of [['Praha', 'city'], ['Nitra', 'city'], ['Bansk\u00e1 \u0160tiavnica', 'city'], ['Rysy', 'relief']]) { const { design: d, guess } = await designFrom({ place }); check(`${place} becomes ${style}`, d.style === style && d.detail === 'fine' && !guess, `${Math.round(d.area.width)} m`); }
const moved = (await designFrom({ place: 'Nitra' }, { base: clean({ ...blank(), title: 'Mine', palette: 'night', shape: 'circle' }) })).design; check('another place for a map that exists keeps its look', moved.style === 'city' && moved.palette === 'night' && moved.shape === 'circle' && moved.detail === 'standard' && moved.title === 'Mine' && moved.area.width < 5000);
const route = (await designFrom({ via: ['Edinburgh Castle', "Arthur's Seat", 'Calton Hill'], style: 'city' })).design, best = candidates(route, layout(route), await loadArea(route, platform, layout(route)), null).slice(0, 5).map(c => c.name);
check('the places of a route come first among the names', route.names.like.length === 3 && route.names.like.every(n => best.includes(n)), best.join(', '));
// several tiles as one picture: width and place speak of all of it
const land = d => { const l = layoutsOf(d), b = bounds(l.flatMap(t => t.lay.inner.map(p => [p[0] + t.at[0], p[1] + t.at[1]]))); return (b[2] - b[0]) / l[0].lay.placement.mmPerM / 1000; };
const four = (await designFrom({ place: 'Zermatt', width: 8, shape: 'square', tiles: 'grid2' })).design; check('four squares show the width that was asked for', four.tiles.length === 4 && Math.abs(land(four) - 8) < 0.8, `${land(four).toFixed(2)} km`);
const far = (await designFrom({ width: 12, title: 'Matterhorn' }, { base: four })).design; check('another width keeps the tiles', far.tiles.length === 4 && Math.abs(land(far) - 12) < 1.2, `${land(far).toFixed(2)} km`);
const flower = (await designFrom({ shape: 'hexagon' }, { base: far })).design, single = (await designFrom({ tiles: '' }, { base: far })).design, row = (await designFrom({ via: ['Edinburgh Castle', "Arthur's Seat", 'Calton Hill'], tiles: 'row3', shape: 'poster' })).design; check('another shape takes a fitting arrangement, and nothing goes back to one tile', flower.tiles.length === 3 && single.tiles.length === 1 && row.tiles.length === 3 && !row.area);
await rejects('an arrangement for another shape', () => designFrom({ tiles: 'flower7' }, { base: four }), /grid2/); await rejects('circles stay alone', () => designFrom({ tiles: 'row3', shape: 'circle' }, { base: four }), /circle/i);
end();
