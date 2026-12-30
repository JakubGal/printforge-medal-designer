// The walks through the page: how every example is made step by step, the runs that they bring along, and whether everything they point at still exists. No internet.  node test/tour.mjs
import { readFile, readdir, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, end } from './check.mjs';
import { EXAMPLES } from '../src/ui/examples.js';
import { GROUPS, RUNS, changes, take, rest, allOf, read, raw, placeOf, gpxOf, sameLand, sameRun } from '../src/ui/made.js';
import { clean, unpack, blank } from '../src/core/design.js';
import { wear, looksFor, kindOf, KINDS } from '../src/core/looks.js';
import { unpackRoute } from '../src/core/route.js';
import { runsFrom } from '../src/core/open.js';
import { fromRuns } from '../src/core/begin.js';
import { distM } from '../src/core/geo.js';

const at = p => new URL('../' + p, import.meta.url), text = p => readFile(at(p), 'utf8'), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), few = l => `${l.length}: ${l.slice(0, 5).join(', ')}`;
const goals = EXAMPLES.map(e => [e.id, clean(unpack(e.design))]), MOST = 5, tours = await text('src/ui/tours.js'), guide = await text('src/ui/guide.js');

// ------------------------------------------------------------------ from the first map to the example
/** Goes the way as the page does it: what a step is about, then what comes along, at last what nobody can see. */
function go(from, goal) {
  const d = clean({ ...structuredClone(from), route: goal.route, area: goal.area && from.area ? { ...goal.area, width: goal.area.width * 1.3 } : goal.area }), list = changes(d, goal, MOST); let before = JSON.stringify(d); const idle = [];
  for (const c of list) { take(d, goal, c.lead); if (JSON.stringify(d) === before) idle.push(c.id); take(d, goal, [...allOf(c.id), ...c.small].filter(p => p !== 'route')); before = JSON.stringify(d); }
  const seen = rest(d, goal).filter(p => !rest(d, goal, true).includes(p)); take(d, goal, rest(d, goal, true)); return { list, idle, seen, done: same(clean(d), goal) };
}
const first = goal => { const k = kindOf(goal); return wear(clean({ ...blank(), detail: 'fine', frame: { ...blank().frame, facts: [...blank().frame.facts, 'coords'] }, route: goal.route, area: goal.area, style: KINDS[k].built ? 'city' : 'relief', title: goal.title, comma: goal.comma }), looksFor(k)[0], k); };
for (const [id, goal] of goals) {
  const f = go(first(goal), goal), r = go(raw(goal), goal), lead = f.list.flatMap(c => c.lead);
  check(`${id}: the way from its first map ends at the example`, f.done && !f.seen.length && f.list.length <= MOST && !f.idle.length, `${f.list.map(c => `${c.id} (${c.lead.join(' ')}${c.small.length ? ' + ' + c.small.join(' ') : ''})`).join(', ')} ${f.seen} ${f.idle}`);
  check(`${id}: ... and from an empty one`, r.done && !r.seen.length && !r.idle.length, r.seen.join()); check(`${id}: something is left to do`, lead.length > 0);
}
const odd = []; for (const [a, from] of goals) for (const [b, goal] of goals) { const w = go(from, goal); if (!w.done || w.seen.length || w.list.length > MOST) odd.push(`${a} to ${b}: ${w.seen}`); } check('every example can become every other one', !odd.length, few(odd));
check('nothing is left to do on the example itself', goals.every(([, g]) => !changes(g, g).length && !rest(g, g).length));
const keys = Object.keys(clean(blank())).flatMap(k => ['names', 'frame', 'paint'].includes(k) ? Object.keys(blank()[k]).map(q => `${k}.${q}`) : [k]).filter(k => k !== 'v'), known = GROUPS.flatMap(g => [...g.lead, ...g.with]); check('every value of a design belongs to a step', keys.every(k => known.includes(k)), few(keys.filter(k => !known.includes(k))));

// ------------------------------------------------------------------ the runs
for (const [name, r] of Object.entries(RUNS)) {
  const [run] = await runsFrom(new File([await readFile(at('assets/runs/' + r.file))], r.file), () => { throw new Error('one run'); }), { route } = fromRuns([run]); check(`the recording "${name}" is the one that its walk knows`, sameRun(route, r) && route.km > 2 && route.ele?.length > 10, `${route.km} km, ${route.climb} m, ${route.date}, ${route.seconds} s`);
}
for (const [id, goal] of goals) {
  if (!goal.route) { const p = placeOf(goal); check(`${id}: begins with a place that has a name`, !!p?.name && distM([p.lon, p.lat], goal.area.center) < 1, p?.name); continue; }
  const [run] = await runsFrom(new File([gpxOf(goal)], 'Morning_Run.gpx'), () => { throw new Error('one run'); }), { route, title } = fromRuns([run]), a = unpackRoute(route), b = unpackRoute(goal.route), d = clean({ ...blank(), route });
  check(`${id}: its file is the same run`, sameRun(route, goal.route) && Math.abs(route.km / goal.route.km - 1) < 0.03 && a.length === b.length && distM(a[0][0], b[0][0]) < 20 && sameLand(d, goal) && !title, `${route.km} of ${goal.route.km} km, ${title}`);
}
check('another run is not taken for the example', !sameLand(goals.find(g => g[0] === 'praha')[1], goals.find(g => g[0] === 'tatry')[1]) && !sameRun(RUNS.town, RUNS.mountains));

// ------------------------------------------------------------------ what the walks point at
const broken = ['tour', 'tours', 'made', 'guide'].map(f => `src/ui/${f}.js`).filter(f => spawnSync(process.execPath, ['--check', fileURLToPath(at(f))]).status); check('the files of the walks can be read', !broken.length, broken.join());
const files = (await readdir(at('src/ui/'))).filter(f => f.endsWith('.js') && !/^(tour|tours|made|guide)\.js$/.test(f)), others = (await Promise.all(files.map(f => text('src/ui/' + f)))).join('\n') + guide + await text('src/ui/tour.js') + await text('index.html'), parts = [...(await text('src/ui/parts.js')).matchAll(/^ {2}\['(\w+)', tx\(/gm)].map(m => m[1]);
const lines = [...tours.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map(m => (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, '')).filter(s => /(^|[\s(])[a-z]*[#.][a-z]/.test(s) && !/[A-Z\u201c,;?!]\S* |\.(js|css|gpx|webp)\b|^\.\.?\//.test(s));
const ids = new Set(), classes = new Set(); for (const s of lines) { for (const m of s.matchAll(/#([a-z][\w-]*)/g)) ids.add(m[1]); for (const m of s.matchAll(/(?<![\w\d])[a-z]*\.([a-z][\w-]*)/g)) classes.add(m[1]); }
const has = w => new RegExp(`(?<![\\w-])${w}(?![\\w-])`).test(others), lostIds = [...ids].filter(i => !(i.startsWith('part-') ? !i.slice(5) || parts.includes(i.slice(5)) : i.startsWith('way-') ? !i.slice(4) || others.includes(`'${i.slice(4)}'`) : has(i)));
check(`every control that a walk points at is still there (${ids.size} names)`, ids.size > 15 && !lostIds.length, few(lostIds)); const paths = new Set(known.concat('names', 'frame', 'route')), lost = [...classes].filter(c => !c.startsWith('walk-') && !has(c) && ![...paths].some(p => p.endsWith('.' + c) || p === c)); check(`... and every part of the page (${classes.size} names)`, classes.size > 25 && !lost.length, few(lost));
check('a switch is found by its own name, not by its place: another one may come before it', !/\.switch\b/.test(tours) && ['trim-field', 'tour-field', 'show-name-field'].every(i => ids.has(i)));
const DO = tours.slice(tours.indexOf('const DO = {'), tours.indexOf('/** The numbers that this frame can show')), SMALL = tours.slice(tours.indexOf('const SMALL = {'), tours.indexOf('const smallOf')), named = (s, p) => new RegExp(`(^|[\\s{,])'?${p.replace('.', '\\.')}'?: `, 'm').test(s), all = GROUPS.flatMap(g => g.lead);
check('every change can be shown and done', all.every(p => named(DO, p)), few(all.filter(p => !named(DO, p)))); const along = GROUPS.flatMap(g => g.with).filter(p => !/^(route|comma)$/.test(p) && !named(SMALL, p) && !named(SMALL, p.split('.')[0])); check('... and every small one has a name', !along.length, few(along));
check('every step of an example has its part of the settings', GROUPS.every(g => parts.includes(g.id)), GROUPS.map(g => g.id).filter(i => !parts.includes(i)).join());

// ------------------------------------------------------------------ the window that offers them
const wishes = [...guide.slice(guide.indexOf('const WISHES')).matchAll(/^ {2}\['(\w+)', tx\(/gm)].map(m => m[1]), walks = [...tours.slice(tours.indexOf('export const WALKS')).matchAll(/^ {2}(\w+): (?:app|\(\)) =>/gm)].map(m => m[1]), fits = guide.slice(guide.indexOf('export const FITS'), guide.indexOf('/** What people come for'));
check('every walk is offered, and every offer leads to one', wishes.length > 4 && same([...wishes].sort(), [...walks].sort()) && wishes.every(w => new RegExp(`\\b${w}: `).test(fits)), `${wishes} / ${walks}`); const kinds = [...fits.matchAll(/'(\w+)'/g)].map(m => m[1]); check('they go on with kinds of maps that exist', kinds.length > 4 && kinds.every(k => k in KINDS), kinds.filter(k => !(k in KINDS)).join());
const bare = []; for (const w of wishes) for (const c of ['', '-comma']) if (!await stat(at(`assets/walks/${w}${c}.webp`)).catch(() => null)) bare.push(w + c); check('every offer has a picture with a point and one with a comma', !bare.length, few(bare));
end();
