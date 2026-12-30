// The logo and the small dialogs.
import { el, svg, icon, copy, toast } from './dom.js';
import { tx, number, filament } from './lang.js';
import { CONFIG } from '../../config.js';
import { DETAIL, spoolOf } from '../core/design.js';
import { painted } from '../core/handmade.js';
import { perColour } from '../core/estimate.js';
import { oneTile, joinBox } from './tiles.js';

export const logo = (s = 30) => svg('svg', { viewBox: '0 0 100 88', width: s, height: s * 0.88, 'aria-hidden': 'true' }, svg('clipPath', { id: 'lg' }, svg('path', { d: 'M97 44 73.500 84.700H26.500L3 44 26.500 3.300H73.500Z' })), svg('g', { 'clip-path': 'url(#lg)' }, svg('rect', { width: 100, height: 88, fill: '#fff' }), svg('rect', { y: 30, width: 100, height: 28, fill: '#d8232a' })), svg('path', { d: 'M97 44 73.500 84.700H26.500L3 44 26.500 3.300H73.500Z', fill: 'none', stroke: '#16181a', 'stroke-width': 6, 'stroke-linejoin': 'round' }));

/** The website that this one is a part of. Where Zdoláno runs alone, there is nothing above it to go back to. */
export const whole = CONFIG.partOf && new URL(CONFIG.partOf.href, location.href).pathname !== location.pathname.replace(/index\.html$/, '') ? CONFIG.partOf : null;

export function dialog(title, ...kids) { const d = el('dialog.box', { 'aria-label': title, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, el('div.box-in', el('header', el('h2', title), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), ...kids)); document.body.append(d); d.showModal(); return d; }

/** The last step when somebody paints the print. */
export const paintStep = (app, d) => painted(d) && el('li', el('b', tx('Paint it by hand')), el('span', tx('The painting plan has the paints, the brushes and every step with a picture.'), ' ', el('button.link', { type: 'button', onclick: e => { e.target.closest('dialog').close(); app.paintPlan(); } }, tx('Open the painting plan'))));
/** After the download: what to do with this file. d: the map in it, which may have been changed since; plan: its filaments, raw: how many grams of each. */
export function printedBox(app, { d, tile, raw, plan: p }) {
  if (!tile && oneTile(d) !== d) { joinBox(app, d, p); return; } if (d.detail === 'resin') { gluedBox(app, d); return; } const fine = d.detail === 'fine', g = perColour(app.state.prices.of(d, d.detail), raw, tile), n = v => number(Math.max(1, Math.round(v)));
  dialog(tx('Your print file is ready'), el('ol.steps', el('li', el('b', tx('Open it in your slicer')), el('span', tx('Bambu Studio, OrcaSlicer or PrusaSlicer. If Bambu Studio says it will load only the geometry, click OK; the colours are kept.'))), el('li', el('b', tx('Give every colour its filament')), el('span', el('span.need', p.groups.map(q => el('span', el('i', { style: { background: q.color } }), el('span', `${q.slot} ${filament(q.name)}${g?.of[q.slot] ? `, ${n(g.of[q.slot])} g` : ''}`, spoolOf(q.color) && el('small', spoolOf(q.color))))))), g && el('small', tx('About {all} g of filament. {n} g of it are flushed when the printer changes the colour.', { all: n(g.all), n: n(g.flushed) }))), el('li', el('b', tx('Use a {n} mm nozzle with {l} mm layers', { n: number(fine ? 0.2 : 0.4), l: number(fine ? 0.12 : 0.2) })), el('span', tx('It prints lying flat, without supports. Move the small colour tower to a free corner of the plate.'))), paintStep(app, d)), el('p.hint', tx('The map is made for these layers, so land colours change exactly between two of them.')));
}

/** After the download of a resin map: from the ZIP to the finished piece. */
function gluedBox(app, d) {
  const D = DETAIL[d.resin.nozzle], n = app.state.prices.of(d, 'resin')?.pieces || 1;
  dialog(tx('Your files are ready'), el('ol.steps', el('li', el('b', tx('Try the fit first')), el('span', tx('Print the small block in resin and the strip with your filament. The tightest pocket that the strip drops into without force shows how much room your printers need. If it is not {gap} mm, change the room here and download again.', { gap: number(d.resin.gap) }))),
    el('li', el('b', tx('Print the map in resin')), el('span', n > 1 ? tx('{n} pieces, lying flat, without supports. Layers of 0.05 mm, anti-aliasing on.', { n }) : tx('One piece, lying flat, without supports. Layers of 0.05 mm, anti-aliasing on.'))),
    el('li', el('b', tx('Print the frame and the coloured parts')), el('span', tx('With a {n} mm nozzle and {l} mm layers. There is one file for each colour.', { n: number(D.nozzle), l: number(D.layer) }))),
    el('li', el('b', tx('Glue it together')), el('span', tx('Lay the map into the frame, then drop the parts into their pockets. The drawing in the ZIP shows where each one goes.'))), paintStep(app, d)), el('p.hint', tx('All of this is also in the READ ME file.')));
}

export async function claudeBox(app) {
  const has = document.body.dataset.screen === 'edit', home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), here = home ? CONFIG.site : location.origin + location.pathname.replace(/index\.html$/, '');
  const row = t => { const b = el('button.icon', { type: 'button', title: tx('Copy'), 'aria-label': tx('Copy'), onclick: async () => toast(await copy(t) ? tx('Copied') : tx('Could not be copied'), { ms: 1800 }) }, icon('copy', 19)); return el('div.code', el('code', t), b); };
  const own = home ? (await fetch('trailtile.json').then(r => r.json()).catch(() => ({}))).server : '', command = `claude mcp add --scope user zdolano -- ${own ? `node "${own}"` : here ? `npx -y ${here}mcp/trailtile.tgz` : 'node path/to/trailtile/mcp/server.mjs'}`;
  const chat = [el('h3', tx('In any Claude chat')), !here ? el('p', tx('Once this site is online, any Claude can use it with a short sentence and a link. A chat on claude.ai cannot reach your own computer, so until then use one of the other two ways.')) : el('p', tx('Paste this and finish the sentence. Claude reads a short guide and answers with a link that opens the finished map here.')), here && row(tx('Read {here}llms.txt and make me a 3D map of ', { here }))];
  const local = [el('h3', tx('In Claude Code')), el('p', tx('Run this once in a terminal. Then ask for a map, or give Claude the file of your run. It sees pictures of the map and can save the print file.')), row(command), el('h3', tx('In Claude Desktop')), el('p', tx('Download the extension, open it and choose Install.')), el('a.btn', { href: 'mcp/trailtile.mcpb', download: 'zdolano.mcpb' }, icon('download', 20), el('span', tx('Download the extension')))];
  dialog(tx('Use with Claude'), ...(home ? [...local, ...chat] : [...chat, ...local]), has && el('h3', tx('With this map')), has && el('p', tx('Give Claude the link to your map and say what to change.')), has && el('button.btn', { type: 'button', onclick: () => app.copyLink() }, icon('link', 20), el('span', tx('Copy the link to this map'))));
}
