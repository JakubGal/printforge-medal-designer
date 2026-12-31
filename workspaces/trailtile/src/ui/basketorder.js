// The two ways out of the basket: the order, which is a text that somebody sends to a maker, and the files for the own 3D printer.
import { el, icon, copy, save, touch } from './dom.js';
import { tx } from './lang.js';
import { basket } from './basket.js';
import { painted } from '../core/handmade.js';
import { words, copiedBy } from './basketpage.js';
import { addressFor } from './hidden.js';
import { designOf, titleOf, orderText, orderMail, ownModels, readyText, tomorrow, fileOf, sheet, zipName } from '../core/basket.js';
import { fileName } from '../core/files.js';
import { ownName } from '../core/own.js';
import { Zip, ZipDeflate, ZipPassThrough, unzipSync, strToU8 } from '../../vendor/fflate.js';
import { CONFIG } from '../../config.js';

const KEEP = 'trailtile.order';
/** Mail programs on Windows open nothing at all when the address of an email is longer than about 2000 characters. */
const ROOM = /Win/i.test(navigator.userAgentData?.platform || navigator.platform || '') ? 1900 : 12000;
function box(page, title, cls, gone, ...kids) { const d = el('dialog.box', { class: cls, 'aria-label': title, onclose: () => { d.remove(); gone(); }, onclick: e => { if (e.target === d && !d.dataset.stay) d.close(); } }, el('div.box-in', el('header', el('h2', title), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), ...kids)); page.box.append(d); d.showModal(); return d; }

// ------------------------------------------------------------------ the order
export async function orderBox(page) {
  const to = CONFIG.orderEmail; let list = page.pieces().filter(designOf); if (!list.length) return; let was = {}; try { was = JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch { /* nothing was typed yet */ }
  const own = {}; for (const p of list) { const l = ownModels(designOf(p)); if (l.length) own[p.id] = await Promise.all(l.map(async h => (await ownName(h).catch(() => '')) || tx('3D model'))); }
  const field = (label, e, more) => { e.id = 'order-' + e.name; e.addEventListener('input', () => { show(); paper.scrollTop = paper.scrollHeight; }); return el('div.field', el('label', { htmlFor: e.id }, label), e, more); }, typed = () => ({ name: name.value, contact: contact.value, by: by.validity.valid ? by.value : '', note: note.value });
  const name = el('input', { type: 'text', name: 'name', value: was.name || '', autocomplete: 'name', maxLength: 100 }), contact = el('input', { type: 'text', name: 'contact', value: was.contact || '', autocomplete: 'email', inputMode: 'email', maxLength: 200 }), note = el('textarea', { name: 'note', value: was.note || '', maxLength: 2000, rows: 3, placeholder: tx('For example: it is a present, so please leave the price out of the parcel') });
  const first = tomorrow(), usual = readyText(CONFIG.readyInDays, words), when = el('p.hint.bk-when', { id: 'order-when', role: 'status' }, usual), by = el('input', { type: 'date', name: 'by', min: first, max: '9999-12-31', value: was.by >= first ? was.by : '', 'aria-describedby': 'order-when', onblur: () => check(true), oninput: () => check(false) });
  /** A day that has passed is only spoken of when somebody leaves the field: while a year is being typed, it is always one from long ago. */
  const check = left => { const bad = !by.validity.valid; if (bad && !left) return; when.classList.toggle('bad', bad); when.textContent = bad ? tx('Choose a day from tomorrow on.') : usual; };
  const narrow = matchMedia('(max-width: 860px)').matches, paper = el('div.bk-paper', { tabIndex: 0, role: 'region', 'aria-label': tx('The text of your order') }), said = el('p.hint.bk-after', { role: 'status', hidden: true });
  const o = () => ({ ...typed(), base: addressFor, own, to, site: CONFIG.name, room: ROOM }), full = () => { const each = orderText(list, words, o()); return each.length < 60000 ? each : orderText(list, words, { ...o(), links: 'all' }); };
  let whole = false;      // the links are shown short, unless somebody has to copy the text by hand
  function show() { try { sessionStorage.setItem(KEEP, JSON.stringify(typed())); } catch { /* it stays until the window closes */ } if (whole) paper.textContent = full(); else paper.replaceChildren(...full().split('\n').map(l => /^https?:\S+$/.test(l) ? el('a', { href: l, target: '_blank', rel: 'noopener' }, l.replace(/^https?:\/\//, '').replace(/(#\w+=.{10}).*/s, '$1\u2026')) : el('p', l || '\u00a0'))); }
  const tell = t => { said.hidden = false; said.textContent = t; }, take = async e => { const b = e.currentTarget; if (await copied()) copiedBy(b); }, copied = async () => { const ok = await copy(full()); if (!ok) { whole = text.open = true; show(); getSelection().selectAllChildren(paper); } tell(ok ? to ? tx('The order is copied. Paste it into an email to {email}.', { email: to }) : tx('The order is copied. Paste it into an email or a message to whoever prints for you.') : tx('It could not be copied by itself. The text is selected: press Ctrl+C or choose Copy.')); return ok; };
  const mail = async () => { const m = orderMail(list, words, o()); if (m.paste && !await copied()) return; location.href = m.url; tell(m.paste ? tx('The order is copied. Paste it into the email that has just opened. Did none open? Send it to {email}.', { email: to }) : tx('Your email program opens with the order in it. Did it not open? Copy the order and send it to {email}.', { email: to })); };
  const share = async () => { try { await navigator.share({ title: tx('Order#noun'), text: full() }); } catch (e) { if (e.name !== 'AbortError') copied(); } }, b = (cls, ico, text, f) => el('button.' + cls, { type: 'button', onclick: f }, icon(ico, 20), el('span', text)), send = navigator.share && touch;
  let text; const off = basket.on(() => { const now = page.pieces().filter(designOf); if (now.length) { list = now; show(); } });      // prices that were still being worked out
  box(page, tx('Order#noun'), 'bk-order', off, el('p', to ? tx('This text is your order. Send it to {email}: the maker answers with the final price, the delivery, how to pay and when it can be ready. Nothing is paid here.', { email: to }) : tx('This text is your order. Send it to a maker or a print shop with a 3D printer for several colours, or to a friend who has one. They answer with the final price, the delivery, how to pay and when it can be ready. Nothing is paid here.')),
    el('div.bk-two', el('div.stack', field(tx('Your name'), name), field(tx('Your email or phone'), contact), field(tx('Do you need it by a certain day?'), by, when), field(tx('Anything to add'), note), Object.keys(own).length > 0 && el('p.warn.calm', tx('Your own 3D models are not in the links. Send these files too: {files}', { files: Object.values(own).flat().join(', ') }))), text = el('details.bk-text', { open: !narrow }, el('summary', { onclick: e => { if (!narrow) e.preventDefault(); }, tabIndex: narrow ? 0 : -1 }, tx('The text of your order')), paper)),
    el('div.btns.bk-send', to ? b('sign', 'mail', tx('Open it as an email'), mail) : send ? b('sign', 'out', tx('Send the order'), share) : b('sign', 'copy', tx('Copy the order'), take), to || send ? b('btn', 'copy', tx('Copy the order'), take) : navigator.share && b('btn', 'out', tx('Send it'), share), said), el('p.hint', tx('This site sends nothing by itself, and what you type here stays in this window until you send it.'))); show();
}

// ------------------------------------------------------------------ the files
/** Files that are being made right now. When somebody stops and begins again, the running one is not made twice. */
const running = new Map();
function make(app, p, on) {
  const d = designOf(p), key = p.d + titleOf(p, words); let job = running.get(key); if (!job) { job = { on, done: app.engine.ask('make', { design: d, what: '3mf', title: titleOf(p, words) }, (t, v) => job.on(t, v)).then(r => new Blob([r.file])).finally(() => running.delete(key)) }; running.set(key, job); } job.on = on; return job.done;
}
/** One ZIP out of all files. Every file is read only when its turn comes, so many big ones do not fill the memory. */
async function pack(files, text) {
  const out = [], zip = new Zip((e, chunk) => { if (e) throw e; out.push(new Blob([chunk])); }), put = (name, bytes) => { const f = /\.3mf$/i.test(name) ? new ZipPassThrough(name) : new ZipDeflate(name, { level: 5 }); zip.add(f); f.push(bytes, true); };      // a 3MF is packed already
  put(`${tx('READ ME')}.txt`, strToU8('\ufeff' + text)); for (const f of files) if (f?.blob) { const u = new Uint8Array(await f.blob.arrayBuffer()); if (f.folder) for (const [name, bytes] of Object.entries(unzipSync(u))) { if (!name.endsWith('/')) put(`${f.folder}/${name}`, bytes); } else put(f.file, u); } zip.end(); return new Blob(out, { type: 'application/zip' });
}

export async function filesBox(page) {
  const { app } = page, list = page.pieces().filter(designOf), done = []; if (!list.length) return; let stopped = false, zip = null;
  const rows = list.map(p => { const says = el('span'), bar = el('i'), mark = el('span.bk-mark'); return { says, bar, mark, box: el('li', el('div.bk-small', page.art(p)), el('div', el('b', titleOf(p, words)), says, el('div.bk-line', bar)), mark) }; });
  const head = el('p', { role: 'status' }), again = el('button.btn', { type: 'button', hidden: true, onclick: () => run() }, icon('loop', 20), el('span', tx('Try again'))), get = el('button.sign', { type: 'button', hidden: true, onclick: () => keep() }, icon('download', 20), el('span', tx('Save the ZIP'))), stop = el('button.btn', { type: 'button', onclick: () => d.close() }, tx('Stop')), next = el('div.bk-next', { hidden: true });
  const d = box(page, tx('Files for your 3D printer'), 'bk-files', () => { stopped = true; page.busy = false; }, head, el('ul.bk-jobs', rows.map(r => r.box)), el('div.btns.bk-send', get, again, stop), next);
  const keep = () => { if (zip) save(zip, zipName(list, words)); }, size = b => tx('{n} MB', { n: words.number(Math.max(0.1, Math.round(b.size / 1e5) / 10)) });
  const run = async () => {
    page.busy = true; d.dataset.stay = '1'; again.hidden = get.hidden = next.hidden = true; stop.hidden = false; const n = list.length;
    for (let i = 0; i < n && !stopped; i++) {
      if (done[i]?.blob) continue; const p = list[i], r = rows[i], name = fileOf(p, i, words); r.box.className = 'on'; r.box.scrollIntoView({ block: 'nearest' }); head.textContent = n > 1 ? tx('The files are made here in your browser, one after another: {i} of {n}. Keep this page open.', { i: i + 1, n }) : tx('The file is made here in your browser. Keep this page open.');
      try { const blob = await make(app, p, (t, v) => { r.says.textContent = t; r.bar.style.transform = `scaleX(${Math.max(0.03, Math.min(1, v || 0))})`; }), folder = fileName(designOf(p), '3mf').endsWith('.zip') && name.replace(/\.zip$/, ''); done[i] = { blob, ...folder ? { folder } : { file: name } }; r.box.className = 'ok'; r.says.textContent = size(blob); r.mark.replaceChildren(icon('check', 22)); }
      catch (e) { if (stopped) return; console.error(e); done[i] = { error: e.message }; r.box.className = 'bad'; r.says.textContent = e.message; r.mark.replaceChildren(icon('close', 20)); }
    }
    if (stopped) return; page.busy = false; delete d.dataset.stay; stop.hidden = true; const ok = done.filter(q => q.blob).length; again.hidden = ok === n; get.hidden = !ok; if (!ok) { head.textContent = tx('No file could be made. Look at the reason below and try again.'); return; }
    const facts = list.map(p => page.pieces().find(q => q.id === p.id) || p); zip = await pack(done, sheet(facts, done, words)); if (stopped) return; head.textContent = n === 1 ? tx('The file is ready, {size}.', { size: size(zip) }) : ok === n ? tx('All files are ready, {size} together.', { size: size(zip) }) : tx('{ok} of {n} are ready. The others could not be made.', { ok, n }); if (ok === n) keep();
    next.hidden = false; next.replaceChildren(el('h3', tx('And now')), el('ol.steps', el('li', el('b', tx('Unpack the ZIP')), el('span', n > 1 ? tx('There is one file for every piece, and a sheet that says how to print it.') : tx('There is the file with your map, and a sheet that says how to print it.'))), el('li', el('b', tx('Open a file in the program of your printer')), el('span', tx('Bambu Studio, OrcaSlicer or PrusaSlicer. If it says that it loads only the geometry, click OK: the colours are kept.'))), el('li', el('b', tx('Give every colour its filament and print')), el('span', tx('The sheet names the colours, the nozzle and the layers. Nothing needs supports.'))), list.some(p => painted(designOf(p))) && el('li', el('b', tx('Paint it by hand')), el('span', tx('Open the map again and choose Painting, then Painting plan: there are the paints, the brushes and every step with a picture.')))));
  };
  run();
}
