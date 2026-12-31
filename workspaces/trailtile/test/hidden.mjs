// The hidden setting: painting by hand is there, but nobody sees it until somebody switches it on.  node test/hidden.mjs
import { readFile } from 'node:fs/promises';
import { check, end } from './check.mjs';
import { CONFIG } from '../config.js';
import { TOOLS } from '../mcp/tools.mjs';
import { addStroke, blankPaint, offered, paintAs, painted } from '../src/core/handmade.js';
import { clean, colorsOf, pack, unpack } from '../src/core/design.js';
import { layout } from '../src/core/layout.js';
import { designOf, freeze, linksOf, packBasket, piece, sum, thaw, unpackBasket } from '../src/core/basket.js';
import { WORDS, designFrom, wordsNow } from '../src/core/words.js';
import { EXAMPLES } from '../src/ui/examples.js';

const HAND = ['paint', 'paint_detail', 'paint_base'], same = (a, b) => JSON.stringify(a) === JSON.stringify(b), bare = d => same(d.paint, blankPaint());
check('it is hidden from visitors', CONFIG.painting === false);

// ------------------------------------------------------------------ the tools for Claude, and what assistants read
const told = JSON.stringify(TOOLS.make_map.input) + JSON.stringify(TOOLS.change_map.input), text = await readFile(new URL('../llms.txt', import.meta.url), 'utf8');
check('the tools for Claude do not offer it', offered.painting === false && TOOLS.make_map.input.properties.palette && !HAND.some(k => k in TOOLS.make_map.input.properties || k in TOOLS.change_map.input.properties) && !/by hand with a brush|acrylic/i.test(told));
check('nor does the text for assistants', !HAND.some(k => text.includes(`\`${k}\``) || text.includes(`&${k}=`)) && !/painted by hand|acrylic/i.test(text) && Object.keys(wordsNow()).every(k => text.includes(`\`${k}\``)));
for (const f of ['README.md', 'README.sk.md']) { const s = await readFile(new URL('../' + f, import.meta.url), 'utf8'), said = s.split(/^(?=## )/m).filter(p => /painted by hand|painting by hand|ručne maľovan|ručné maľovan/i.test(p)); check(`${f} speaks of it in one chapter only`, said.length === 1 && said[0].includes('?painting=on') && said[0].includes('painting: true'), String(said.map(p => p.split('\n')[0]))); }

// ------------------------------------------------------------------ designs, links and the basket
offered.painting = true;
const plain = clean(unpack(EXAMPLES.find(e => e.id === 'tatry').design)), snow = structuredClone(plain); paintAs(snow, 'snow'); snow.paint.level = 'fine'; const mid = layout(snow).mid; addStroke(snow, layout(snow).placement, { p: 'red', w: 1.5, k: 'brush', P: [mid, [mid[0] + 9, mid[1] + 4]] });
const hand = clean(snow), link = pack(hand), kept = { id: 'a', d: freeze(hand), n: 2, facts: { price: 90, hours: 20, grams: 200, colours: ['#222323'], hand: 3.4, rate: 'x' } }, other = { id: 'b', d: freeze(plain), n: 1, facts: { price: 40, hours: 14, grams: 210, colours: ['#222323', '#f2f2ec'], rate: 'x' } }, all = packBasket([kept, other].map(piece));
check('switched on, a painted map stays painted', painted(hand) && hand.paint.own.length === 1 && same(unpack(link), hand) && painted(designOf(piece(kept))) && piece(kept).facts.hand === 3.4);
offered.painting = false;
check('hidden, the same link opens the plain print', bare(unpack(link)) && same({ ...unpack(link), paint: 0 }, { ...hand, paint: 0 }) && pack(unpack(link)) === pack(plain));
check('and so does a design from anywhere else', [hand, { ...plain, paint: { kind: 'gold' } }, { ...plain, paint: null }].every(d => bare(clean(d))));
const p = piece(kept), q = piece(other), s = sum([p, q]); check('a price with painting in it is worked out again, others stay', p.facts === null && q.facts.price === 40 && s.open === 1 && s.hand === 0 && s.price === 40);
check('a map in the basket has its own colours, not the one that lies below the paint', same(thaw(kept.d), plain) && same(colorsOf(thaw(kept.d)), colorsOf(plain)), JSON.stringify(thaw(kept.d).colors).slice(0, 90));
{ const own = structuredClone(plain); own.colors.water = '#3dc7d1'; paintAs(own, 'shade'); offered.painting = true; const t = freeze(clean(own)); offered.painting = false; const d = thaw(t); check('colours that somebody chose stay', bare(d) && colorsOf(d).water === '#3dc7d1' && colorsOf(d).peak === colorsOf(plain).peak); }
const sent = unpackBasket(all); check('a whole basket out of a link, too', sent.length === 2 && sent[0].facts === null && sent[0].n === 2 && sent[1].facts.price === 40 && sent.every(p => bare(designOf(p))));
offered.painting = true; check('nothing is lost: the basket has the paint again when it is switched on', p.d === kept.d && same(unpack(link).paint, hand.paint));
const to = w => `https://maps.example/${w ? '?painting=once' : ''}`, l = linksOf(to, [kept, other].map(piece)), m = linksOf(to, [piece(other)]), n = linksOf('https://maps.example/', [piece(kept)]); check('only links to painted maps switch it on', l.each[0].startsWith('https://maps.example/?painting=once#d=') && l.each[1].startsWith('https://maps.example/#d=') && l.all.startsWith('https://maps.example/?painting=once#basket=') && m.all.startsWith('https://maps.example/#basket=') && n.each[0].startsWith('https://maps.example/#d='));

// ------------------------------------------------------------------ maps from words
const from = async () => { const r = await designFrom({ title: 'Rysy', paint: 'gold', paint_detail: 'fine', size: 180 }, { base: plain }); return [r.design.paint.kind, r.design.size, r.design.title, r.notes.join(' ')].join('|'); };
const on = await from(), known = Object.keys(wordsNow()).length; offered.painting = false; const off = await from(), left = Object.keys(wordsNow()); check('its words work when it is switched on, and are strange ones when not', on.startsWith('gold|180|Rysy|') && !/Not understood/.test(on) && off === '|180|Rysy|Not understood: paint, paint_detail.' && known === Object.keys(WORDS).length && left.length === known - 3 && !HAND.some(k => left.includes(k)), off);

// ------------------------------------------------------------------ the switch in the address of the page (src/ui/hidden.js), in a browser that only pretends
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, m }; }, shut = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
let turn = 0, loaded = 0; const visit = async (search, tab, home) => {
  const go = u => { const { href, origin, pathname, hash, search } = new URL(u); globalThis.location = { href, origin, pathname, hash, search, reload: () => { loaded++; } }; }; go('https://maps.example/studio/' + search); globalThis.sessionStorage = tab; globalThis.localStorage = home; globalThis.history = { state: { edit: true }, replaceState(s, _, u) { this.state = s; go(u); } };
  const h = await import(`../src/ui/hidden.js?${++turn}`); return { ...h, core: offered.painting, at: location.href.slice('https://maps.example/studio/'.length) };
};
const home = box(), tab = box(), says = v => [v.painting, v.core, v.secret, v.at].join();
const a = await visit('', tab, home), b = await visit('?lang=sk&painting=on#d=abc', tab, home), c = await visit('', box(), home), d = await visit('?painting=off', tab, home), e = await visit('', box(), home); check('on and off, from the end of the address', [a, b, c, d, e].map(says).join(' ') === 'false,false,false, true,true,true,?lang=sk#d=abc true,true,true, false,false,false, false,false,false,', [a, b, c, d, e].map(says).join(' '));
const guest = box(), f = await visit('?painting=once#basket=1.x', tab, guest), g = await visit('', tab, guest), h = await visit('', box(), guest); check('a link shows it until the tab is closed, and says nothing about a setting', [f, g, h].map(says).join(' ') === 'true,true,false,#basket=1.x true,true,false, false,false,false,' && !guest.m.size, [f, g, h].map(says).join(' '));
const i = await visit('?painting=on#d=abc', shut, shut), j = await visit('', shut, shut), k = await visit('?painting=1', box(), box()); check('a browser that keeps nothing, and a word that means nothing', [i, j, k].map(says).join(' ') === 'true,true,true,?painting=on#d=abc false,false,false, false,false,false,?painting=1', [i, j, k].map(says).join(' '));
const mine = box(), here = box(), o = await visit('?painting=on', here, mine); here.setItem('trailtile.painting', 'on'); o.hide(); const r = await visit('', here, mine); check('hiding it from the settings loads the page anew', loaded === 1 && says(r) === 'false,false,false,' && !mine.m.size && !here.m.size); const u = await visit('?painting=on#x', shut, shut); u.hide(); check('also where nothing is kept', loaded === 2 && location.href.endsWith('/studio/#x'));
check('links that others open', o.addressFor(true) === 'https://maps.example/studio/?painting=once' && o.addressFor(false) === 'https://maps.example/studio/');
CONFIG.painting = true; const w = await visit('', box(), box()), x = box(), y = await visit('?painting=off', box(), x), z = await visit('', box(), x); check('the owner can offer it to everybody', says(w) === 'true,true,false,' && w.addressFor(true) === 'https://maps.example/studio/' && says(y) === 'false,false,false,' && says(z) === 'false,false,false,'); CONFIG.painting = false;
end();
