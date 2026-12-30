// Small helpers to build the page without a framework.
import { tx } from './lang.js';

export function el(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || (v === false && k !== 'spellcheck' && k !== 'draggable')) continue;      // these two are on unless they are told otherwise
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const s in v) e.style.setProperty(s, v[s]); else if (k === 'class') e.className += ' ' + v; else if (k in e && !k.includes('-') && !['list', 'form', 'width', 'height'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter(k => k !== null && k !== undefined && k !== false)); return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, props = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) e.setAttribute(k, v); e.append(...kids.flat(3).filter(Boolean)); return e; }

const ICONS = {
  down: 'M6 9.500l6 6 6-6', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.500 2.600 3.800 5.600 3.800 9s-1.300 6.400-3.800 9c-2.500-2.600-3.800-5.600-3.800-9S9.500 5.600 12 3Z', star: 'M12 3.700l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8L12 3.700Z',
  route: 'M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  look: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9L12 3ZM4.4 13.2l4-3.4 3.2 2.6 3.6-4.6 4.4 4.6',
  frame: 'M4 4.5h16v15H4zM8 9.5h8M8 14h5',
  drop: 'M12 3.500s6.200 6.600 6.200 11a6.200 6.200 0 0 1-12.400 0C5.800 10.100 12 3.500 12 3.500ZM9 14.800a3 3 0 0 0 2.600 2.900', hexa: 'M21 12l-4.500 7.800h-9L3 12l4.500-7.800h9L21 12Z', ruler: 'M3.500 15.500l12-12 5 5-12 12-5-5ZM7 12l2 2M10 9l2.500 2.500M13 6l2 2', fine: 'M12 3l2.200 6.800L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200L12 3Z',
  basket: 'M3.500 9.500h17l-1.700 10.500H5.200L3.500 9.500ZM8 9.500L11 3.500M16 9.500l-3-6M9 13v3.500M12 13v3.500M15 13v3.500', sofa: 'M5.500 11V8a2.500 2.500 0 0 1 2.500-2.500h8A2.500 2.500 0 0 1 18.500 8v3M3.500 12.800a1.900 1.900 0 0 1 3.800 0V14h9.400v-1.200a1.900 1.900 0 0 1 3.800 0V18h-17v-5.200ZM5.500 18v2M18.500 18v2',
  names: 'M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21ZM12 12.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z',
  print: 'M5 3.5h14v4H5zM9.5 7.5v3l2.5 3 2.5-3v-3M7 17h10M4 20.5h16',
  upload: 'M12 16.5V4.5M7 9.5l5-5 5 5M5 20h14', download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  brush: 'M20.500 3.500c-4.200 1.200-8.300 4.800-10.700 8.500l2.200 2.200c3.700-2.400 7.300-6.500 8.500-10.700ZM8.600 13.100c-2.300 0-3.500 1.600-3.700 3.700-.1 1.400-.7 2.500-1.900 3.200 3.500 1.200 8 .4 8-3.300 0-1.900-1-3.300-2.400-3.600Z',
  dab: 'M12 5.500c3.800 0 6.500 2.700 6.500 6.300 0 3.900-2.800 6.700-6.700 6.700-3.700 0-6.300-2.500-6.300-6.200C5.500 8.300 8.200 5.500 12 5.500ZM9.300 10.300c.5-.9 1.200-1.400 2.100-1.600', bucket: 'M10.500 4.500l8 8-7 7a1.800 1.800 0 0 1-2.500 0l-5.500-5.500a1.800 1.800 0 0 1 0-2.500l7-7ZM8 2.500l3.500 3.500M4 12.500h14M20.500 15.500s-1.600 2-1.600 3.200a1.600 1.600 0 0 0 3.200 0c0-1.200-1.600-3.200-1.600-3.200Z', eraser: 'M9 19.500l-4.700-4.700a1.700 1.700 0 0 1 0-2.400l7.800-7.800a1.700 1.700 0 0 1 2.400 0l4.700 4.700a1.700 1.700 0 0 1 0 2.400L11.500 19.500H9ZM8.200 8.500l7.200 7.200M11.500 19.500H20',
  draw: 'M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20ZM14.2 6.6l3.2 3.2',
  map: 'M9 4L3.5 6.4v13.2L9 17.2l6 2.8 5.5-2.4V4.4L15 6.8 9 4ZM9 4v13.2M15 6.8V20',
  undo: 'M8.5 5l-4.5 4.5L8.5 14M4 9.5h9.5a5.5 5.5 0 0 1 0 11H10', redo: 'M15.5 5l4.5 4.5-4.5 4.5M20 9.5h-9.5a5.5 5.5 0 0 0 0 11H14',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5', tiles: 'M8 3.700l4 2.300v4.600l-4 2.300-4-2.300V6l4-2.300ZM16 3.700l4 2.300v4.600l-4 2.300-4-2.300V6l4-2.300ZM12 10.600l4 2.300v4.600l-4 2.300-4-2.300v-4.600l4-2.300Z',
  link: 'M10 13.8a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10.2a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.2-1.2',
  play: 'M8.5 5.5v13L19 12 8.5 5.5Z', close: 'M6 6l12 12M18 6L6 18', search: 'M10.5 16.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM15 15l5 5', warn: 'M12 4.500 3 19.500h18L12 4.500ZM12 10.500v4M12 17v.2', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
  trash: 'M5 7h14M10 7V4.5h4V7M7 7l.9 12.5h8.2L17 7', edit: 'M5 19l.8-3.4L15.6 5.8l2.6 2.6-9.8 9.8L5 19Z', chevron: 'M7 10l5 5 5-5', left: 'M14.5 5.5L8 12l6.5 6.5', right: 'M9.500 5.500L16 12l-6.500 6.500', out: 'M9.5 5H5v14h14v-4.5M13.5 4.5h6v6M19 5l-8 8', back: 'M4 9h14l-4-4M20 15H6l4 4', loop: 'M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4',
  flip: 'M12 3.5v2M12 8.5v2M12 13.5v2M12 18.5v2M9 7L3.5 17H9ZM15 7l5.5 10H15Z', gift: 'M4.5 11.5h15V20h-15zM3 7.5h18v4H3zM12 7.5V20M12 7.5S10.8 3.2 8.3 3.2a2.1 2.1 0 0 0 0 4.3H12ZM12 7.5s1.2-4.3 3.7-4.3a2.1 2.1 0 0 1 0 4.3H12Z',
  apart: 'M12 3l7 3.4-7 3.4-7-3.4L12 3ZM5 12l7 3.4 7-3.4M5 17l7 3.4 7-3.4', whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', above: 'M12 4l7 4v8l-7 4-7-4V8l7-4ZM12 12h.01', side: 'M3 17h18M5 17l5-8 3 4 2-2.6L19 17', close_up: 'M10.5 16.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM15 15l5 5M10.5 8v5M8 10.5h5',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.500v-9L12 3ZM4 7.500l8 4.500 8-4.500M12 12v9', hide: 'M4 4l16 16M9.500 5.300A9 9 0 0 1 12 5c5 0 8.300 4.300 9.300 7a12.500 12.500 0 0 1-2.500 3.800M6.200 7.300A12.500 12.500 0 0 0 2.700 12c1 2.700 4.300 7 9.300 7 1.500 0 2.800-.4 4-1M9.900 9.900a3 3 0 0 0 4.200 4.200', tower: 'M12 2.500v4M10.300 4.200h3.400M12 6.500l3.500 4.500v9h-7v-9L12 6.500ZM15.500 13.500H20V20h-4.500M8.500 13.500H4V20h4.500M12 13v2.500',
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.4a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z', target: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 2.5V7M12 17v4.5M2.5 12H7M17 12h4.5', turn: 'M12 4a8 8 0 1 0 8 8M12 4l3-2.2M12 4l3 2.4M12 8v5l3 2', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', text: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6', plug: 'M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4', mail: 'M4 6h16v12H4zM4 7l8 6.5L20 7',
};
export const icon = (name, size = 22) => svg('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] || ICONS.map }));

/** The narrow layout with the panel below; the same words stand in style.css. */
export const narrow = matchMedia('(max-width: 860px) and (min-height: 501px), (max-width: 860px) and (orientation: portrait)');
/** Fingers tap, mice click. */
export const touch = matchMedia('(pointer: coarse)').matches, Tap = touch ? tx('Tap') : tx('Click');
export const debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.now = (...a) => { clearTimeout(t); fn(...a); }; f.stop = () => clearTimeout(t); return f; };
export function save(data, name, type = 'application/octet-stream') { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
/** Puts a text on the clipboard. Some browsers never answer when they would have to ask first: after a moment the old way is taken. */
export async function copy(text) {
  try { await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 700))]); return true; } catch { const t = el('textarea', { value: text, style: { position: 'fixed', opacity: 0 } }), was = document.activeElement, top = [...document.querySelectorAll('dialog:modal')].at(-1); (top || document.body).append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); was?.focus?.({ preventScroll: true }); return ok; }      // the page under a window cannot be selected
}
/** Where messages appear: in the window that is open, because everything outside of it can neither be clicked nor be heard. */
export function toasts() {
  const box = document.getElementById('toasts') || el('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }), top = [...document.querySelectorAll('dialog:modal')].at(-1) || document.body; if (box.parentNode === top) return box;
  top.append(box); if (top !== document.body) top.addEventListener('close', () => { if (box.parentNode !== top) return; document.body.append(box); if (box.children.length) box.showPopover?.(); }, { once: true }); return box;
}
/** A message about the change that was just made, with "Undo". It goes with the next change, because then the button would take back that one. */
export function undoable(store, text) { const gone = toast(text, { action: tx('Undo'), onaction: () => store.undo() }), off = store.on((_, why) => { if (why !== 'amend') { off(); gone(); } }); }
/** A short message at the bottom of the screen. */
export function toast(text, { bad = false, action, ms = action ? 9000 : 4200, onaction } = {}) {
  const box = toasts(); if (box.matches(':popover-open')) box.hidePopover(); box.popover = 'manual'; box.showPopover?.();
  const t = el('div.toast', { class: bad ? 'bad' : '' }, el('span', text), action && el('button', { type: 'button', onclick: () => { onaction?.(); t.remove(); } }, action)); while (box.children.length > 2) box.firstChild.remove(); box.append(t); let timer; const gone = () => { t.remove(); if (!box.children.length) box.hidePopover?.(); }, wait = n => { clearTimeout(timer); timer = setTimeout(gone, n); }; t.onpointerenter = () => clearTimeout(timer); t.onpointerleave = () => wait(4000); t.addEventListener('focusin', () => clearTimeout(timer)); t.addEventListener('focusout', () => wait(4000)); wait(bad ? ms * 1.8 : ms); return gone;      // it stays while the pointer or the focus rests on it
}
