// The 3D models that somebody brings along: they stay on this computer, in the store of the browser, under a short name made from what is in them.
// The page keeps them, the worker reads them. Outside a browser there are none.
const DB = 'trailtile', TABLE = 'models', KEEP = 24, ROOM = 400e6;
/** What a file may be, and how big. */
export const TYPES = ['stl', 'obj', '3mf', 'glb'], BIGGEST = 150e6;

/** A name made from the content (64 bits and the length): the same file always gets the same one. */
export function hashOf(bytes) {
  let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < bytes.length; i++) { const v = bytes[i]; a = Math.imul(a ^ v, 2654435761); b = Math.imul(b ^ v, 1597334677); }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return [b, a, bytes.length].map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
/** 'stl', 'obj', '3mf' or 'glb' by what is in the file, or '' for anything else. The ending of its name does not count. */
export function typeOf(bytes) {
  const head = String.fromCharCode(...bytes.subarray(0, 600)), n = bytes.length; if (head.startsWith('glTF')) return 'glb'; if (head.startsWith('PK\u0003\u0004')) return /\.model\b/.test(String.fromCharCode(...bytes.subarray(-30000))) || head.includes('[Content_Types].xml') ? '3mf' : '';      // the list at the end of a ZIP file
  if (n >= 134 && 84 + 50 * new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true) === n) return 'stl';      // the number of triangles stands in the file and gives its length
  const text = String.fromCharCode(...bytes.subarray(0, 20000)); if (/^\s*solid\b/.test(head) && /facet|endsolid/.test(text)) return 'stl';
  return /^\s*v\s+-?[\d.]/.test(text.split('\n').find(l => l.trim() && !/^\s*(#|(mtllib|usemtl|o|g|s)\s)/.test(l)) || '') ? 'obj' : '';      // the first line that says something is a corner
}

const done = r => new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
let open = null;
const base = () => open ||= new Promise((ok, bad) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { const t = r.result.createObjectStore(TABLE, { keyPath: 'hash' }); t.createIndex('age', ['time', 'size']); t.createIndex('name', 'name'); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); open = null; }; ok(r.result); }; r.onerror = () => bad(r.error); }).catch(e => { open = null; throw e; });
const table = async mode => (await base()).transaction(TABLE, mode).objectStore(TABLE);

/** {bytes, name} of a model that was kept on this computer, or null. */
export async function readOwn(hash) {
  if (typeof indexedDB === 'undefined') return null; try { const m = await done((await table('readonly')).get(String(hash))); return m ? { bytes: new Uint8Array(m.data), name: m.name } : null; } catch { return null; }
}
/** The name of the file, without loading it, or null when it is not on this computer. */
export async function ownName(hash) {
  try { const t = (await table('readonly')).index('name'); return await new Promise((ok, bad) => { const r = t.openKeyCursor(); r.onerror = () => bad(r.error); r.onsuccess = () => { const c = r.result; if (!c || c.primaryKey === hash) ok(c ? c.key : null); else c.continue(); }; }); } catch { return null; }
}
/** Keeps a model and returns its hash. The oldest ones go when there are many. */
export async function keepOwn(bytes, name) {
  const hash = hashOf(bytes), t = await table('readwrite'); await done(t.put({ hash, name, size: bytes.length, time: Date.now(), data: bytes.slice().buffer }));
  let n = 0, room = 0; await new Promise((ok, bad) => { const r = t.index('age').openKeyCursor(null, 'prev'); r.onerror = () => bad(r.error); r.onsuccess = () => { const c = r.result; if (!c) return ok(); room += c.key[1]; if (c.primaryKey !== hash && (++n >= KEEP || room > ROOM)) t.delete(c.primaryKey); c.continue(); }; });      // the newest first, without loading them
  return hash;
}
