// What takes several days: from - to on the frame, the two fields for it, links, and recordings that go on for days. Needs no internet.  node test/days.mjs
import { check, end } from './check.mjs';
import { fmtDate, dates, daysOf, dayAfter, moveDay, statsOf, factText, packRoute } from '../src/core/route.js';
import { fromRuns } from '../src/core/begin.js';
import { designFrom } from '../src/core/words.js';
import { blank, clean, pack, unpack, FONTS, DETAIL } from '../src/core/design.js';
import { forOthers } from '../src/core/layout.js';
import { loadFont } from '../src/core/text.js';
import { readAsset } from '../src/core/platform-node.js';
import { layout } from '../src/core/layout.js';
import { buildFrame } from '../src/core/frame.js';
import { levels } from '../src/core/scene.js';

// ------------------------------------------------------------------ how it is written
const texts = [['2026-08-03', '2026-08-08', '3\u20138 AUG 2026', '3. \u2013 8. 8. 2026'], ['2026-07-28', '2026-08-03', '28 JUL \u2013 3 AUG 2026', '28. 7. \u2013 3. 8. 2026'], ['2026-12-28', '2027-01-03', '28 DEC 2026 \u2013 3 JAN 2027', '28. 12. 2026 \u2013 3. 1. 2027'], ['2026-08-03', '2027-08-08', '3 AUG 2026 \u2013 8 AUG 2027', '3. 8. 2026 \u2013 8. 8. 2027'], ['2026-08-03', '', '3 AUG 2026', '3. 8. 2026'], ['2026-08-03', undefined, '3 AUG 2026', '3. 8. 2026'], ['2026-08-03', '2026-08-03', '3 AUG 2026', '3. 8. 2026'], ['2026-08-03', '2026-08-01', '3 AUG 2026', '3. 8. 2026'], [null, '2026-08-01', '', '']];
const wrong = texts.filter(([a, b, en, sk]) => fmtDate(a, false, b) !== en || fmtDate(a, true, b) !== sk); check('from - to says nothing twice, in both ways of writing', !wrong.length, wrong.map(([a, b]) => fmtDate(a, false, b)).join(' ; '));
check('the days are counted with the first and the last one', daysOf({ date: '2026-08-03', until: '2026-08-08' }) === 6 && daysOf({ date: '2026-08-03' }) === 1 && daysOf({}) === 0 && daysOf({ date: '2026-03-28', until: '2026-03-30' }) === 3 && daysOf({ date: '2028-02-28', until: '2028-03-01' }) === 3);
check('the day after, also over the end of a year and when the clocks change', dayAfter('2026-12-31') === '2027-01-01' && dayAfter('2026-03-28') === '2026-03-29' && dayAfter('2026-10-25') === '2026-10-26' && dayAfter('2028-02-28') === '2028-02-29' && dayAfter('2026-08-08', -5) === '2026-08-03');

// ------------------------------------------------------------------ the two fields
const A = { date: '2026-08-03', until: '2026-08-08' }, one = { date: '2026-08-08', until: '' }, say = q => `${q.date}/${q.until}`, moves = [
  ['another first day', A, false, '2026-08-05', '2026-08-05/2026-08-08'], ['a first day after the last one takes it along', A, false, '2026-09-10', '2026-09-10/2026-09-15'], ['another last day', A, true, '2026-08-20', '2026-08-03/2026-08-20'],
  ['a last day before the first one takes it along', A, true, '2026-08-01', '2026-07-27/2026-08-01'], ['a last day before a single day: they change places', one, true, '2026-08-03', '2026-08-03/2026-08-08'], ['the last day of a single day', one, true, '2026-08-12', '2026-08-08/2026-08-12'],
  ['a last day alone waits', { date: '', until: '' }, true, '2026-08-08', '/2026-08-08'], ['... for the first one', { date: '', until: '2026-08-08' }, false, '2026-08-03', '2026-08-03/2026-08-08'], ['... also when it is the later one', { date: '', until: '2026-08-08' }, false, '2026-08-12', '2026-08-08/2026-08-12'],
  ['no first day', A, false, '', '/2026-08-08'], ['no last day', A, true, '', '2026-08-03/'], ['the same day twice', A, true, '2026-08-03', '2026-08-03/2026-08-03'],
].filter(([, was, last, v, want]) => say(moveDay(was, last, v)) !== want); check('a day that is written anew never brings the other one into disorder', !moves.length, moves.map(m => `${m[0]}: ${say(moveDay(...m.slice(1, 4)))}`).join(' ; '));

// ------------------------------------------------------------------ designs and links
const line = Array.from({ length: 60 }, (_, i) => [20 + i * 0.002, 49.1 + 0.01 * Math.sin(i / 9), 900 + i]), run = q => clean({ ...blank(), title: 'Hills', route: packRoute([line], { km: 49, climb: 2560, seconds: null, ...q }) }), hike = run(A);
check('a design keeps both days', hike.route.date === A.date && hike.route.until === A.until && factText(hike).date === '3\u20138 AUG 2026');
check('... and so does a link, also one for others', [unpack(pack(hike)), unpack(pack(forOthers(clean({ ...hike, trim: 200 }))))].every(e => e.route.date === A.date && e.route.until === A.until));
const odd = [{ date: '2026-08-08', until: '2026-08-08' }, { date: '2026-08-08', until: '2026-08-03' }, { until: '2026-08-08' }, { date: null, until: '2026-08-08' }, { date: '2026-08-08', until: '2026-13-40' }, { date: '2026-08-08', until: 5 }, { date: '2026-08-08', until: null }, { date: '2026-08-08', until: '' }].filter(q => 'until' in run(q).route); check('a last day that is none is left out', !odd.length, JSON.stringify(odd));
check('what takes one day looks in a link as it always did', JSON.stringify(run({ date: '2026-08-08' }).route) === JSON.stringify(run({ date: '2026-08-08', until: '' }).route) && !JSON.stringify(run({ date: '2026-08-08' })).includes('until')); check('two dates as the engine gives them', JSON.stringify([dates(), dates('2026-08-03'), dates('2026-08-03', '2026-08-08'), dates('2026-08-03', '2026-08-03'), dates('', '2026-08-08')]) === JSON.stringify([{ date: null }, { date: '2026-08-03' }, A, { date: '2026-08-03' }, { date: null }]));

// ------------------------------------------------------------------ recordings
const H = 36e5, T = Date.UTC(2026, 6, 28, 8), part = (from, hours, north = 0, n = 200) => Array.from({ length: n }, (_, i) => [17 + 0.002 * Math.sin(i / 7), 48 + north + i * 0.001, 300 + i, T + (from + hours * i / (n - 1)) * H]), days = (...l) => { const s = statsOf(l); return `${s.date}${s.until ? ` ${s.until}` : ''} ${(s.seconds / 3600).toFixed(1)}`; };
const files = [
  ['three days in one file, with nights', '2026-07-28 2026-07-30 24.0', part(0, 8), part(24, 8, 0.2), part(48, 8, 0.4)], ['the same as one line without a break', '2026-07-28 2026-07-30 56.0', [...part(0, 8), ...part(24, 8, 0.2), ...part(48, 8, 0.4)]], ['a race through the night keeps the day of its start', '2026-07-28 7.0', part(12, 7)], ['one of thirty hours has two days', '2026-07-28 2026-07-29 30.0', part(0, 30)],
  ['one of exactly a day has one', '2026-07-28 24.0', part(0, 24)], ['a watch that went on for some steps the next morning', '2026-07-28', part(8, 3), part(24, 0.1, 0.2, 3)], ['a rest at noon is no night', '2026-07-28 7.0', part(0, 3), part(5, 2, 0.2)], ['a run of an hour', '2026-07-28 1.0', part(0, 1)],
].map(([name, want, ...l]) => [name, want, days(...l)]).filter(([, want, got]) => !got.startsWith(want)); check('a recording knows on which days it was', !files.length, files.map(f => `${f[0]}: ${f[2]}`).join(' ; '));
check('a file without times has no days', JSON.stringify(statsOf([line])).includes('"date":null') && !('until' in statsOf([line])));
const file = (name, ...lines) => ({ name, file: `${name}.gpx`, lines }), stages = fromRuns([file('Day 3', part(48, 8, 0.4)), file('Day 1', part(0, 8)), file('Day 2', part(24, 8, 0.2))]).route; check('one file for every day: the map goes from the first to the last', stages.date === '2026-07-28' && stages.until === '2026-07-30' && stages.lines.length === 3, `${stages.date} ${stages.until}`);
const same = fromRuns([file('a', part(0, 8)), file('b', part(4, 8, 0.4))]).route; check('two files of one day are one day', same.date === '2026-07-28' && !('until' in same)); const late = fromRuns([file('a', part(0, 8)), file('b', part(24, 30, 0.4))]).route; check('the last file may take several days itself', late.until === '2026-07-30', late.until);
const bare = fromRuns([file('a', part(0, 8).map(p => p.slice(0, 3))), file('b', part(24, 8, 0.4))]).route; check('a stage without times does no harm', bare.date === null && !('until' in bare), JSON.stringify([bare.date, bare.until]));
const again = fromRuns([file('a', part(0, 30)), file('b', part(24 * 40, 30))], true); check('the same way twice in a year: every line of the frame has its days', again.runs.map(r => r[0]).join(' ; ') === '28. \u2013 29. 7. 2026 ; 6. \u2013 7. 9. 2026', again.runs.map(r => r[0]).join(' ; '));

const name = l => fromRuns(l.map((n, i) => ({ name: n, file: '', lines: [part(24 * i, 8, 0.4 * i)] }))).title, names = [[['Stage 1', 'Stage 2', 'Stage 3'], ''], [['1. de\u0148', '2. de\u0148'], ''], [['Magistr\u00e1la \u2013 day 1', 'Magistr\u00e1la \u2013 day 2'], 'Magistr\u00e1la'], [['TMB Day 1: Les Houches \u2013 Les Contamines', 'TMB Day 2: Les Contamines \u2013 Les Chapieux'], 'TMB'],
  [['Day 1 \u0160trbsk\u00e9 Pleso \u2013 Popradsk\u00e9 Pleso', 'Day 2 Popradsk\u00e9 Pleso \u2013 Sliezsky dom'], ''], [['Etappe 1 von 5 Karwendel', 'Etappe 2 von 5 Karwendel'], 'Karwendel'], [['Camino 1', 'Camino 2'], 'Camino'], [['Kriv\u00e1\u0148', 'Rysy'], 'Kriv\u00e1\u0148'], [['Tatry', 'Tatry'], 'Tatry'], [['Morning Run', 'Evening Run'], ''], [['Partiz\u00e1nska 5', 'Dedinky 2'], 'Partiz\u00e1nska 5']].filter(([l, want]) => name(l) !== want);
check('the number of a stage is no name for the whole way', !names.length, names.map(([l]) => `${l[0]}: ${name(l)}`).join(' ; '));

// ------------------------------------------------------------------ in words, as links and assistants write it
const said = async (w, was = {}) => { try { const { route: q } = (await designFrom(w, { base: run({ date: null, ...was }) })).design; return `${q.date} ${q.until || ''}`.trim(); } catch (e) { return e.message; } }, bad = [];
for (const [w, was, want] of [[{ date: '2026-08-03', until: '2026-08-08' }, {}, /^2026-08-03 2026-08-08$/], ...['2026-08-03/2026-08-08', '2026-8-3 to 2026-8-8', '2026-08-03 - 2026-08-08', '2026-08-03\u20132026-08-08'].map(date => [{ date }, {}, /^2026-08-03 2026-08-08$/]), [{ date: '2026-08-04' }, A, /^2026-08-04 2026-08-08$/], [{ date: '2026-08-10' }, A, /^2026-08-10$/], [{ until: '2026-08-09' }, { date: '2026-08-03' }, /^2026-08-03 2026-08-09$/], [{ until: '' }, A, /^2026-08-03$/], [{ date: '' }, A, /^null$/], [{ title: 'Other' }, A, /^2026-08-03 2026-08-08$/],
  [{ until: '2026-08-08' }, {}, /Say the first one as well/], [{ date: '2026-08-08', until: '2026-08-03' }, {}, /before the first day/], [{ date: '3.8.2026' }, {}, /not a date/], [{ date: '2026-02-31' }, {}, /not a date/], [{ date: '2026-08-03', until: 'Friday' }, {}, /not a date/]]) { const got = await said(w, was); if (!want.test(got)) bad.push(`${JSON.stringify(w)}: ${got}`); }
check('links and assistants can say both days', !bad.length, bad.join(' ; '));

// ------------------------------------------------------------------ on the frame
const F = Object.fromEntries(await Promise.all(Object.keys(FONTS).map(async k => [k, await loadFont(k, readAsset)]))), cut = [], long = [], lost = []; let n = 0;
for (const [date, until] of [['2026-08-03', '2026-08-08'], ['2026-07-28', '2026-08-03'], ['2026-12-28', '2027-01-03']]) for (const comma of [false, true]) for (const font in F) for (const shape of ['hexagon', 'circle', 'square', 'poster']) for (const size of [80, 130, 200, 300]) for (const detail of ['standard', 'fine']) for (const seconds of [null, 187200]) {
  const e = clean({ ...blank(), comma, shape, size, detail, title: 'Magistr\u00e1la', route: packRoute([line], { km: 49.2, climb: 2560, seconds, date, until }), frame: { ...blank().frame, font, facts: ['km', 'climb', 'time', 'date'] } }), lay = layout(e), r = buildFrame(e, lay, F[font], levels(lay)), full = fmtDate(date, comma, until), at = `${font} ${shape} ${size} ${detail}${comma ? ' with commas' : ''}`; n++;
  const d = s => s.split('-').map(Number), [a, b] = [d(date), d(until)], short = a[0] === b[0] ? a[1] === b[1] ? `${a[2]}.\u2013${b[2]}.${b[1]}.${b[0]}` : `${a[2]}.${a[1]}.\u2013${b[2]}.${b[1]}.${b[0]}` : `${a[2]}.${a[1]}.${a[0]}\u2013${b[2]}.${b[1]}.${b[0]}`, least = a[0] === b[0] ? `${a[0]}` : `${a[0]}\u2013${b[0]}`;
  const says = r.texts.filter(t => t.slot !== 'title').map(t => ` ${t.text.replace(/\s+/g, ' ')} `.toUpperCase()).join('|'), form = [full, short, least].find(w => says.includes(` ${w} `)), told = r.warnings.some(q => q.text === full); if (says.includes('\u2013') && !form) cut.push(`${at}: ${says}`); if (!form && !told) lost.push(`${at}: ${says}`); if (form === least && !told) lost.push(`${at}: ${form} instead of ${full}`); if (size >= 200 && form !== full && form !== short && (detail === 'fine' || !seconds && a[0] === b[0])) long.push(`${at}: ${form}`);
}
check(`the days are never cut (${n} frames)`, !cut.length, `${cut.length}: ${cut.slice(0, 3).join(' ; ')}`); check('when only the year has room, or not even that, it is told', !lost.length, `${lost.length}: ${lost.slice(0, 3).join(' ; ')}`); check('from 20 cm on both days have room, in standard detail when they lie in one year and no time stands beside them', !long.length, `${long.length}: ${long.slice(0, 4).join(' ; ')}`);
end();
