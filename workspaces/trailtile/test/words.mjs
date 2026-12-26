// Maps from words: a few requests, all links in llms.txt, and messages for mistakes.  node test/words.mjs   (needs the internet)
import { readFile } from 'node:fs/promises';
import { check, rejects, end } from './check.mjs';
import { designFrom, WORDS } from '../src/core/words.js';
import { guessStyle } from '../src/core/guess.js';
import { candidates } from '../src/core/names.js';
import { layout } from '../src/core/layout.js';
import { loadArea } from '../src/core/scene.js';
import { platform } from '../src/core/platform-node.js';

const text = await readFile(new URL('../llms.txt', import.meta.url), 'utf8'), links = [...text.matchAll(/^- [^:]+: (http\S+#\S+)$/gm)].map(m => Object.fromEntries(new URLSearchParams(m[1].split('#')[1]))); check('llms.txt has examples', links.length >= 4); check('llms.txt explains every word', Object.keys(WORDS).every(k => text.includes(`\`${k}\``)));
for (const q of links) { const r = await designFrom(q), d = r.design; check(`link for ${q.title}`, d.title === q.title && (q.place ? d.area && !d.route : d.route?.km > 2) && (!q.mark || d.marks.length === 1 && d.marks[0].big === 2) && (!q.tourist || d.tour.on) && (!q.km || d.route.km === +q.km) && (!q.time || d.route.seconds > 0), `${r.places.map(p => p.name).join(' > ')}${d.route ? `, ${d.route.km} km` : `, ${d.area.width} m wide`}`); }
const base = (await designFrom({ place: 'Zermatt', width: 8, names: ['Matterhorn'], colors: 'route:#ff3300|water:#112233' })).design; check('own names and colours', base.names.own.length === 1 && base.colors.route === '#ff3300');
const c = (await designFrom({ title: '', hide: ['Matterhorn'], colors: [], palette: 'night', message: 'For Dad', runs: ['2024 4:12:07', '17 May 2025 3:59:01', '2026'] }, { base })).design; check('changes and takes away', c.title === '' && !c.names.own.length && !Object.keys(c.colors).length && c.palette === 'night' && c.message === 'For Dad' && JSON.stringify(c.frame.runs) === '[["2024","4:12:07"],["17 May 2025","3:59:01"],["2026",""]]', JSON.stringify(c.frame.runs));
await rejects('unknown place', () => designFrom({ place: 'Qwxzyvut Hlmnop' }), /found/i); await rejects('one place is no route', () => designFrom({ via: 'Rysy' }), /two places/); await rejects('wrong style', () => designFrom({ place: '48.1,17.1', style: 'cartoon' }), /Choose from/); await rejects('nothing to show', () => designFrom({ title: 'x' }), /Say what the map should show/); await rejects('places far apart', () => designFrom({ via: '48.14,17.10|52.52,13.40' }), /km apart/);
// a city map only where the print shows houses; a small town in its hills is a mountain map
for (const [place, style] of [['Praha', 'city'], ['Nitra', 'city'], ['Bansk\u00e1 \u0160tiavnica', 'relief']]) check(`${place} becomes ${style}`, await guessStyle((await designFrom({ place })).design, platform) === style);
const route = (await designFrom({ via: ['Edinburgh Castle', "Arthur's Seat", 'Calton Hill'], style: 'city' })).design, best = candidates(route, layout(route), await loadArea(route, platform, layout(route)), null).slice(0, 5).map(c => c.name);
check('the places of a route come first among the names', route.names.like.length === 3 && route.names.like.every(n => best.includes(n)), best.join(', '));
end();
