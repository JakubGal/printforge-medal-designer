// The map: draw a route along real paths, take a marked trail, or choose the area to print.
import * as ML from '../../vendor/maplibre/maplibre-gl.js';
import { el, svg, icon, debounce, toast, Tap, narrow } from './dom.js';
import { searchPlace, lookUp, named, widthFor, leg, trailsIn, trailInfo, SOURCES } from '../core/data.js';
import { distM, metresPerWorld } from '../core/geo.js';
import { outline, layout } from '../core/layout.js';
import { packRoute, unpackRoute, lineLength } from '../core/route.js';
import { tx, num, kind, lang } from './lang.js';

await new Promise(ok => { const l = el('link', { rel: 'stylesheet', href: new URL('../../vendor/maplibre/maplibre-gl.css', import.meta.url).href, onload: ok, onerror: ok }); document.head.append(l); });
ML.setWorkerUrl(new URL('../../vendor/maplibre/maplibre-gl-worker.js', import.meta.url).href);
const KEY = 'trailtile.mapview', fc = f => ({ type: 'FeatureCollection', features: f }), ls = (c, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: c } });
/** Where to begin on the first visit: the part of the world the clock of this device is set to. */
const home = () => { const z = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; } })(), a = { America: [[-97, 39], 3.4], US: [[-97, 39], 3.4], Canada: [[-97, 50], 3], Asia: [[95, 32], 2.8], Australia: [[134, -27], 3.5], Pacific: [[172, -40], 4], Africa: [[20, 3], 3], Atlantic: [[-18, 40], 3.5] }[z.split('/')[0]]; return a || [[14, 48.6], 4]; };
const total = lines => lines.reduce((s, l) => s + lineLength(l), 0);

export class MapBox {
  constructor(app) {
    this.app = app; this.pts = []; this.legs = []; this.base = []; this.markers = []; this.mode = 'draw'; this.follow = true;
    this.view = el('div.map-view'); this.mask = svg('svg', { class: 'map-mask', 'aria-hidden': 'true' });
    this.q = el('input', { type: 'search', placeholder: tx('Search a town, mountain or address'), 'aria-label': tx('Search the map'), autocomplete: 'off', spellcheck: false, oninput: () => this.look(), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const first = this.hits.querySelector('button'); if (first && this.listed === this.q.value.trim()) first.click(); else this.search(true); } } }); this.hits = el('div.hits');
    this.seg = el('div.choice.chips.seg', { role: 'radiogroup', 'aria-label': tx('What to do on the map') }, [['draw', tx('Route')], ['area', tx('Area')]].map(([id, t]) => { const i = el('input', { type: 'radio', name: 'mapmode', value: id, onchange: () => this.setMode(id) }); return el('label.opt', i, el('span.t', el('b', t))); }));
    this.info = el('div.map-info', { 'aria-live': 'polite' }); this.tools = el('div.map-tools'); this.ok = el('button.sign', { type: 'button', onclick: () => this.done() }, el('span', tx('Use this route')));
    this.box = el('dialog', { id: 'mapbox', 'aria-label': tx('Map'), oncancel: () => this.close() }, this.view, this.mask, el('div.map-top', el('div.search', icon('search', 20), this.q, this.hits), el('button.icon.solid', { type: 'button', 'aria-label': tx('Close the map'), title: tx('Close'), onclick: () => this.close() }, icon('close'))), el('div.map-side', this.seg, this.info, this.tools, this.ok));
    document.body.append(this.box); this.look = debounce(() => this.search(), 260); new ResizeObserver(() => this.frame()).observe(this.box); new ResizeObserver(() => { if (this.mode !== 'area') this.frame(); }).observe(this.box.querySelector('.map-side'));
  }
  open(mode = 'draw', { fresh = false } = {}) {
    const d = this.app.store.d; this.fresh = fresh; this.trail = null; this.peek = null; this.place = null; this.touched = false; this.pts = []; this.legs = []; this.base = fresh ? [] : unpackRoute(d.route); if (this.base.length) this.pts = [this.base.at(-1).at(-1).slice(0, 2)];
    this.box.showModal(); this.q.value = ''; this.hits.replaceChildren(); let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* none */ }
    if (!this.map) {
      this.map = new ML.Map({ container: this.view, style: 'https://tiles.openfreemap.org/styles/liberty', center: saved?.c || home()[0], zoom: saved?.z ?? home()[1], maxPitch: 0, attributionControl: false, dragRotate: false, pitchWithRotate: false, maxZoom: 18, locale: { 'AttributionControl.ToggleAttribution': tx('Toggle attribution'), 'GeolocateControl.FindMyLocation': tx('Find my location'), 'GeolocateControl.LocationNotAvailable': tx('Location not available'), 'Map.Title': tx('Map'), 'Marker.Title': tx('Map marker'), 'NavigationControl.ZoomIn': tx('Zoom in'), 'NavigationControl.ZoomOut': tx('Zoom out') } });
      this.map.addControl(new ML.AttributionControl({ compact: true, customAttribution: tx('Trails: Waymarked Trails · Heights: Mapterhorn · Search: Photon, Nominatim') }), 'bottom-left'); this.map.addControl(new ML.NavigationControl({ showCompass: false }), 'bottom-right'); this.map.addControl(new ML.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'bottom-right');
      this.map.on('load', () => { this.layers(); if (narrow.matches || innerHeight <= 500) this.view.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); }); this.map.on('click', e => this.click(e)); this.map.on('move', () => { if (this.mode === 'area') this.say(); }); this.map.on('moveend', () => { try { localStorage.setItem(KEY, JSON.stringify({ c: this.map.getCenter().toArray().map(v => +v.toFixed(3)), z: +this.map.getZoom().toFixed(1) })); } catch { /* fine */ } }); this.map.on('error', e => console.warn(e.error?.message || e));
    } else this.map.resize();
    this.setMode(mode, true); this.draw(); this.start(mode, d);
  }
  start(mode, d) {
    const L = !this.fresh && (d.route || d.area) ? layout(d) : null; if (!L) { if (mode === 'area' || this.fresh) setTimeout(() => this.q.focus(), 60); return; }
    if (mode === 'area') { this.frame(); this.map.jumpTo({ center: L.center, bearing: -d.turn, zoom: Math.log2(metresPerWorld(L.center[1]) / 512 / (L.width / this.fw)) }); this.say(); }
    else if (this.base.flat().length) this.fit(this.base); else this.map.jumpTo({ center: L.center, zoom: 12 });
  }
  /** Shows all of these lines. */
  fit(lines, duration = 0) { const b = [180, 90, -180, -90], a = Math.min(48, innerWidth * 0.07); for (const l of lines) for (const p of l) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } this.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { duration, padding: { left: a, right: a, bottom: a, top: innerWidth > 860 ? 84 : a } }); }
  close() { this.ask?.abort(); if (this.box.open) this.box.close(); }

  /** Towns, mountains and waters on the map below, in the language of the page where the map data has such a name. */
  labels() {
    const m = this.map, own = `name:${lang}`; if (lang === 'en') return;
    for (const l of m.getStyle().layers) { const t = l.layout?.['text-field']; if (Array.isArray(t) && t[0] === 'case' && JSON.stringify(t).includes('name_en')) m.setLayoutProperty(l.id, 'text-field', ['case', ['has', own], ['get', own], ...t.slice(1, -1), ['get', 'name']]); }
  }
  layers() {
    this.labels(); const m = this.map, first = m.getStyle().layers.find(l => l.type === 'line' && /tunnel|road|highway/.test(l.id))?.id;
    m.addSource('dem', { type: 'raster-dem', tiles: [SOURCES.demFine('{z}', '{x}', '{y}')], tileSize: 512, encoding: 'terrarium', maxzoom: 12 }); m.addLayer({ id: 'shade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#40505c' } }, first);
    m.addSource('marked', { type: 'raster', tiles: ['https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18 }); m.addLayer({ id: 'marked', type: 'raster', source: 'marked', minzoom: 10, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.35, 13, 0.75] } });
    for (const s of ['print', 'route', 'wait']) m.addSource(s, { type: 'geojson', data: fc([]) });
    m.addLayer({ id: 'print', type: 'line', source: 'print', paint: { 'line-color': '#16181a', 'line-width': 2, 'line-dasharray': [3, 2] } });
    m.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 8 } }); m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#d8232a', 'line-width': 4.5 } });
    m.addLayer({ id: 'wait', type: 'line', source: 'wait', paint: { 'line-color': '#d8232a', 'line-width': 3, 'line-dasharray': [1.5, 1.5] } }); this.ready = true; this.draw(); if (this.mode === 'area') this.start('area', this.app.store.d);
  }

  // ---------------------------------------------------------------- search
  /** While typing, only the quick search is asked. Enter, or the button that comes when it does not know the name, asks the second one too. */
  async search(all = false) {
    const t = this.q.value.trim(); this.ask?.abort(); if (t.length < 2) { this.hits.replaceChildren(); return; } this.ask = new AbortController();
    const more = () => el('button', { type: 'button', onclick: () => this.search(true) }, el('b', tx('Search for \u201c{t}\u201d', { t })), el('small', tx('in OpenStreetMap')));
    const show = (r, ...last) => { if (this.q.value.trim() !== t) return; this.listed = t; this.hits.replaceChildren(...r.map(p => el('button', { type: 'button', onclick: () => this.goTo(p) }, el('b', p.name), el('small', p.detail || kind(p.kind) || ''))), ...last); };
    try { const c = this.map.getCenter(), o = { near: this.map.getZoom() > 7 ? [c.lng, c.lat] : null, limit: 6, signal: this.ask.signal, lang }; if (all) this.hits.replaceChildren(el('p', tx('Searching'))); const r = await (all ? lookUp(t, { ...o, all }) : searchPlace(t, { ...o, slow: own => show(own, more()) })); show(r, ...(all ? r.length ? [] : [el('p', tx('Nothing found. Try another spelling.'))] : named(t, r, true) && !r.every(p => p.local) ? [] : [more()])); } catch (e) { if (e.name !== 'AbortError' && this.q.value.trim() === t) this.listed = t, this.hits.replaceChildren(all ? el('p', tx('The search does not answer right now. You can still move the map by hand.')) : more()); }
  }
  goTo(p) {
    this.hits.replaceChildren(); this.q.value = p.name; this.place = p; this.q.blur(); const town = p.box && distM([p.box[0], p.box[1]], [p.box[2], p.box[3]]) < 60000;
    if (this.mode === 'area') { const w = widthFor(p, this.app.store.d); this.map.easeTo({ center: [p.lon, p.lat], zoom: Math.log2(metresPerWorld(p.lat) / 512 / (w / this.fw)), duration: 900 }); }
    else if (town) this.map.fitBounds([[p.box[0], p.box[1]], [p.box[2], p.box[3]]], { maxZoom: 14.5, duration: 900 }); else this.map.easeTo({ center: [p.lon, p.lat], zoom: 14, duration: 900 });
  }

  // ---------------------------------------------------------------- modes
  setMode(mode, first) {
    this.mode = mode; for (const i of this.seg.querySelectorAll('input')) i.checked = i.value === mode; this.box.dataset.mode = mode; const area = mode === 'area'; if (this.map.touchZoomRotate) area ? this.map.touchZoomRotate.enableRotation() : this.map.touchZoomRotate.disableRotation();
    if (!first && area) { const lines = this.lines(), d = { ...this.app.store.d }; if (this.touched || this.fresh) { d.route = lines.length ? packRoute(lines) : null; d.area = null; } this.frame(); if (lines.length || d.area) { const L = layout(d); this.map.jumpTo({ center: L.center, bearing: -d.turn, zoom: Math.log2(metresPerWorld(L.center[1]) / 512 / (L.width / this.fw)) }); } } else if (!first) this.map.easeTo({ bearing: 0, duration: 300 });
    this.frame(); this.toolbar(); this.draw(); this.say(); this.frame();
  }
  /** The window that gets printed, drawn over the map; the map moves below it. */
  frame() {
    if (!this.box.open || !this.map) return; const W = this.box.clientWidth, H = this.box.clientHeight, side = this.box.querySelector('.map-side'), wide = !narrow.matches, area = this.mode === 'area', pad = wide ? { left: 0, top: H <= 500 ? 60 : 0, right: side.offsetWidth + 24, bottom: 0 } : { left: 0, top: 60, right: 0, bottom: side.offsetHeight }; this.map.setPadding(pad);
    if (!area) { this.mask.replaceChildren(); return; }
    const o = outline(this.app.store.d), w = o.box[2] - o.box[0], X = o.outer.map(p => p[0]), Y = o.outer.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), k = Math.min((W - pad.left - pad.right - 28) / (x1 - x0), (H - pad.top - pad.bottom - 28) / (y1 - y0)), cx = (pad.left + W - pad.right) / 2 - ((x0 + x1) / 2 - o.mid[0]) * k, cy = (pad.top + H - pad.bottom) / 2 + ((y0 + y1) / 2 - o.mid[1]) * k; this.fw = w * k; this.map.setPadding({ left: Math.max(0, 2 * cx - W), right: Math.max(0, W - 2 * cx), top: Math.max(0, 2 * cy - H), bottom: Math.max(0, H - 2 * cy) }); const at = p => `${(cx + (p[0] - o.mid[0]) * k).toFixed(1)} ${(cy - (p[1] - o.mid[1]) * k).toFixed(1)}`, d = 'M' + o.inner.map(at).join('L') + 'Z', out = 'M' + o.outer.map(at).join('L') + 'Z';
    this.mask.setAttribute('viewBox', `0 0 ${W} ${H}`); this.mask.replaceChildren(svg('path', { d: `M0 0H${W}V${H}H0Z${d}`, 'fill-rule': 'evenodd', fill: 'rgba(228,232,234,.72)' }), svg('path', { d: out, fill: 'none', stroke: 'rgba(22,24,26,.35)', 'stroke-width': 1.5 }), svg('path', { d, fill: 'none', stroke: '#16181a', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  }
  toolbar() {
    const b = (t, i, f, short) => el('button.btn', { type: 'button', onclick: f, title: t }, icon(i, 20), short ? [el('span.long', t), el('span.short', short)] : el('span', t));
    if (this.mode === 'area') {
      const r = el('input', { type: 'range', min: -180, max: 180, step: 1, value: Math.round(-this.map.getBearing()), 'aria-label': tx('Turn the map'), oninput: () => { this.map.setBearing(-(Math.abs(+r.value) < 3 ? 0 : +r.value)); r.style.setProperty('--at', (+r.value + 180) / 3.6 + '%'); } }); r.style.setProperty('--at', (+r.value + 180) / 3.6 + '%');
      this.tools.replaceChildren(el('div.field', el('div.row', el('label', tx('Turn'))), r)); this.ok.firstChild.textContent = tx('Use this area');
    } else {
      const f = el('input', { type: 'checkbox', role: 'switch', checked: this.follow, onchange: () => { this.follow = f.checked; } });
      this.tools.replaceChildren(el('label.switch', el('span', tx('Follow paths and streets')), f), el('div.btns.line-tools', ...this.steps = [b(tx('Undo'), 'undo', () => this.undo(), tx('Undo#short')), b(tx('Back the same way'), 'back', () => this.back(), tx('Way back')), b(tx('Close the loop'), 'loop', () => this.loop(), tx('Close loop')), b(tx('Start over'), 'trash', () => this.clear(), tx('Start over#short'))]), el('button.link', { type: 'button', onclick: () => this.marked() }, tx('Show marked hiking trails here')), this.list = el('div.trails')); this.ok.firstChild.textContent = tx('Use this route');
    }
  }
  say() {
    const state = (begun, ready) => { const c = this.box.querySelector('.map-side').classList; c.toggle('begun', begun); c.toggle('ready', ready); };      // phones leave out what cannot be used yet
    if (this.mode === 'area') { state(true, true); const c = this.map.getCenter(), w = this.fw * metresPerWorld(c.lat) / 512 / 2 ** this.map.getZoom(); this.width = w; const mi = this.app.store.d.units === 'mi', v = w / (mi ? 1609.344 : 1000); this.info.replaceChildren(el('b', tx('{far} across#area', { far: `${num(v, v < 10 ? 1 : 0)} ${mi ? tx('miles') : 'km'}` })), el('p', w > 150000 ? tx('That is a very large area. Small details will not be visible.') : tx('Move and zoom the map until the frame shows what you want to print.'))); this.ok.disabled = false; return; }
    const lines = this.lines(), km = total(lines) / 1000, mi = this.app.store.d.units === 'mi', wait = this.legs.some(l => l.wait), rough = this.legs.some(l => !l.wait && !l.snapped && l.asked); this.ok.disabled = km < 0.05 || wait; state(!!km || !!this.pts.length, !!km); this.steps.forEach((q, i) => { q.disabled = i % 3 ? !km : !km && !this.pts.length; });
    const far = m => `${num(m / (mi ? 1609.344 : 1000), 1)} ${mi ? tx('miles') : 'km'}`;
    if (this.trail && this.whole) { this.info.replaceChildren(el('b', far(km * 1000)), el('p', tx('This is the part of the trail that you see on the map.')), el('button.link', { type: 'button', onclick: () => { this.trail = this.whole; this.whole = null; this.draw(); this.fit(this.trail, 600); } }, tx('Take the whole trail, {far}', { far: far(total(this.whole)) }))); return; }
    this.info.replaceChildren(...(km ? [el('b', far(km * 1000)), el('p', wait ? tx('Looking for the path') : rough ? tx('No path was found for some parts, so they are straight.') : tx('{Tap} to go on. Drag a dot to move it.', { Tap }))] : [el('b', this.pts.length ? tx('{Tap} the next point', { Tap }) : tx('{Tap} where the route starts', { Tap })), el('p', tx('Set a point at every turn that matters. The line follows real paths in between.'))]));
  }

  // ---------------------------------------------------------------- the route
  lines() {
    const add = this.legs.flatMap((l, i) => i ? l.line.slice(1) : l.line); if (this.trail) return this.trail; if (!this.base.length) return add.length > 1 ? [add] : [];
    return add.length > 1 ? [...this.base.slice(0, -1), [...this.base.at(-1), ...add.slice(1)]] : this.base;
  }
  click(e) { if (this.mode !== 'draw' || this.busy) return; this.hits.replaceChildren(); this.add([e.lngLat.lng, e.lngLat.lat]); }
  add(p) { this.keep(); this.touched = true; this.pts.push(p); if (this.pts.length > 1) this.route(this.legs.length, this.pts.at(-2), p); this.draw(); }
  async route(i, a, b) {
    const l = this.legs[i] = { line: [a, b], wait: this.follow, asked: this.follow, snapped: false }; this.draw(); if (!this.follow) return;
    const r = await leg(a, b).catch(() => null); if (this.legs[i] !== l) return; Object.assign(l, r || {}, { wait: false }); this.draw();
  }
  undo() { if (this.trail) { this.trail = null; this.draw(); return; } if (this.legs.length) { this.legs.pop(); this.pts.pop(); } else if (this.base.length) { this.base = []; this.pts = []; this.touched = true; } else this.pts = []; this.draw(); }
  clear() { this.trail = null; this.base = []; this.pts = []; this.legs = []; this.touched = true; this.draw(); }
  back() { const l = this.lines(); if (!l.length) return; const all = l.at(-1).map(p => p.slice(0, 2)).reverse(); this.keep(); this.pts.push(all.at(-1)); this.legs.push({ line: all, snapped: true }); this.touched = true; this.draw(); }
  loop() { const l = this.lines(); if (!l.length) return; const a = l[0][0].slice(0, 2); this.keep(); if (distM(this.pts.at(-1), a) < 20) return; this.add(a); }
  /** A marked trail becomes the base, so more can be drawn after it. */
  keep() { if (!this.trail) return; this.base = this.trail; this.trail = null; this.pts = [this.base.at(-1).at(-1).slice(0, 2)]; this.legs = []; }
  /** The marked trails in this view. Pointing at one shows it on the map, a click takes it. */
  /** The part of the map that no panel covers. */
  shown() { const p = this.map.getPadding(); return new ML.LngLatBounds().extend(this.map.unproject([p.left, p.top])).extend(this.map.unproject([this.box.clientWidth - p.right, this.box.clientHeight - p.bottom])); }
  async marked() {
    const b = this.shown(), say = s => this.list.replaceChildren(el('p.hint', s)); if (this.map.getZoom() < 8) return say(tx('Zoom in to the area you want first.')); say(tx('Looking for trails')); let r;
    try { r = await trailsIn([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], { limit: 16 }); } catch { return say(tx('The list of trails does not answer right now.')); } if (!r.length) return say(tx('No marked trails in this view.'));
    const list = this.list, mi = this.app.store.d.units === 'mi', rows = r.map(t => {
      const name = el('b', t.named ? t.name : tx('Trail {name}', { name: t.name })), more = el('small', t.named && t.ref !== t.name ? t.ref || '' : ''), pic = t.symbol ? el('img', { src: t.symbol, alt: '', width: 26, height: 26, loading: 'lazy', onerror: () => { pic.style.visibility = 'hidden'; } }) : el('i');
      const load = async () => { const f = await trailInfo(t.id); if (!t.named && f.name && f.name !== t.ref) { name.textContent = f.name.replace(/\s+-\s+/g, ' – '); } if (f.length) more.textContent = [!t.named || t.ref === t.name ? '' : t.ref, `${num(f.length / (mi ? 1609.344 : 1000), 1)} ${mi ? tx('miles') : 'km'}`].filter(Boolean).join(', '); return f; };
      const show = async () => { row.dataset.on = 1; const f = await load().catch(() => null); if (f && row.dataset.on) { this.peek = f.lines; this.draw(); } }, hide = () => { delete row.dataset.on; if (this.peek) { this.peek = null; this.draw(); } };
      const row = el('button', { type: 'button', onpointerenter: e => { if (e.pointerType === 'mouse') show(); }, onpointerleave: hide, onfocus: () => { if (row.matches(':focus-visible')) show(); }, onblur: hide, onclick: () => this.take(row, load, t) }, pic, el('span', name, more)); return { row, load };
    });
    list.replaceChildren(...rows.map(q => q.row)); this.tools.scrollTo({ top: list.offsetTop - this.tools.offsetTop - 4 }); for (const q of rows) { if (!q.row.isConnected || !this.box.open) return; await q.load().catch(() => {}); }
  }
  async take(row, load, t) {
    row.disabled = true;
    try {
      const f = await load(), l = f.lines; if (!l.length) throw new Error('empty'); const whole = total(l), seen = cutTo(l, this.shown()), part = total(seen) > 300 && total(seen) < whole * 0.98; this.peek = null; this.trail = part ? seen : l; this.whole = part ? l : null; this.trailName = t.named ? t.name : f.name; this.touched = true; this.draw();
    } catch { toast(tx('This trail could not be loaded.'), { bad: true }); }
    row.disabled = false;
  }
  draw() {
    this.say(); if (!this.ready) return; const m = this.map, lines = this.lines(), area = this.mode === 'area';
    const solid = this.trail || [...this.base, ...this.legs.filter(l => !l.wait).map(l => l.line)]; m.getSource('route').setData(fc(solid.map(l => ls(l.map(p => p.slice(0, 2)))))); m.getSource('wait').setData(fc([...this.legs.filter(l => l.wait).map(l => l.line), ...(this.peek || [])].map(l => ls(l.map(p => p.slice(0, 2))))));
    let print = []; if (!area && lines.length && total(lines) > 100) { try { const L = layout({ ...this.app.store.d, route: packRoute(lines), area: this.touched || this.fresh ? null : this.app.store.d.area }), c = L.inner.map(p => L.placement.toLonLat(p[0], p[1])); print = [ls([...c, c[0]])]; } catch { /* only a hint */ } } m.getSource('print').setData(fc(print));
    for (const k of this.markers) k.remove(); this.markers = []; if (area || this.trail) return;
    const from = this.base.length ? 1 : 0; this.pts.forEach((p, i) => {
      if (i < from) return; const dot = el('div.dot', { class: i === 0 ? 'first' : '' }), k = new ML.Marker({ element: dot, draggable: true }).setLngLat(p).addTo(m); dot.addEventListener('click', e => e.stopPropagation());
      k.on('dragstart', () => { this.busy = true; }); k.on('dragend', () => { const q = k.getLngLat().toArray(); this.pts[i] = q; setTimeout(() => { this.busy = false; }, 50); this.touched = true; if (i > 0) this.route(i - 1, this.pts[i - 1], q); if (i < this.pts.length - 1) this.route(i, q, this.pts[i + 1]); this.draw(); }); this.markers.push(k);
    });
  }
  done() {
    const lines = this.lines(), c = this.map.getCenter(); let area = null, turn = null; if (this.mode === 'area') { area = { center: [+c.lng.toFixed(6), +c.lat.toFixed(6)], width: Math.round(this.width) }; turn = Math.round(-this.map.getBearing()); }
    this.close(); this.app.fromMap({ lines, changed: this.touched || this.fresh, anew: this.fresh, area, turn, place: this.place, name: this.trail ? this.trailName : '' });
  }
}
/** The pieces of lines inside a map view. */
function cutTo(lines, b) { const out = []; for (const l of lines) { let cur = []; for (const p of l) { if (b.contains([p[0], p[1]])) cur.push(p); else { if (cur.length > 1) out.push(cur); cur = []; } } if (cur.length > 1) out.push(cur); } return out; }
