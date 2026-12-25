// Writes the Claude server into two files: mcp/trailtile.mcpb, the extension for Claude Desktop, and mcp/trailtile.tgz, a package that npx can start
// from the address of the site. Both hold this whole site without the video guide.  node scripts/bundle.mjs [another folder for the two files]
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { gzipSync, zipSync } from '../vendor/fflate.js';
import { encodePng } from '../src/core/platform-node.js';
import { CONFIG } from '../config.js';

const root = fileURLToPath(new URL('..', import.meta.url)), to = resolve(process.argv[2] || join(root, 'mcp')), pack = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')), files = {};
const take = async p => { const full = join(root, p); for (const e of await readdir(full, { withFileTypes: true })) { const q = p ? `${p}/${e.name}` : e.name; if (q === 'assets/guide') continue; if (e.isDirectory()) await take(q); else files[q] = new Uint8Array(await readFile(join(root, q))); } };
for (const d of ['src', 'vendor', 'assets']) await take(d);
files['src/ui/guide-data.js'] = new TextEncoder().encode('// The extension comes without the video guide, which would make it about ten times as large.\nexport const GUIDE = null;\n');
for (const f of ['index.html', 'style.css', 'config.js', 'llms.txt', 'package.json', 'mcp/server.mjs', 'mcp/tools.mjs', 'scripts/serve.mjs']) files[f] = new Uint8Array(await readFile(join(root, f)));

const when = new Date('2026-01-01T00:00:00Z');
/** A package as npm wants it: a tar with everything in the folder "package". */
function tarball(all) {
  const out = [], text = new TextEncoder(), oct = (n, len) => n.toString(8).padStart(len, '0') + '\0';
  for (const [name, data] of Object.entries(all)) {
    const head = new Uint8Array(512), put = (at, s) => head.set(text.encode(s), at); if (name.length > 92) throw new Error(`The name is too long for a package: ${name}`);
    put(0, `package/${name}`); put(100, oct(0o644, 7)); put(108, oct(0, 7)); put(116, oct(0, 7)); put(124, oct(data.length, 11)); put(136, oct(when / 1000, 11)); put(148, '        '); put(156, '0'); put(257, 'ustar\x0000');
    put(148, oct(head.reduce((a, b) => a + b, 0), 6) + ' '); out.push(head, data, new Uint8Array((512 - data.length % 512) % 512));
  }
  out.push(new Uint8Array(1024)); const tar = new Uint8Array(out.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of out) { tar.set(b, at); at += b.length; } return gzipSync(tar, { level: 9, mtime: when });
}
const tgz = tarball(files); await mkdir(to, { recursive: true }); await writeFile(join(to, 'trailtile.tgz'), tgz); console.log(`trailtile.tgz: ${Object.keys(files).length} files, ${(tgz.length / 1e6).toFixed(1)} MB`);

/** The logo as a picture: a hexagon with a red trail mark. */
function icon(n) {
  const px = new Uint8Array(n * n * 4), s = 4, R = n * 0.47, k = Math.sqrt(3) / 2, inside = (x, y, r) => Math.abs(y) <= r * k && Math.abs(x) * k + Math.abs(y) / 2 <= r * k;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let c = [0, 0, 0], hit = 0; for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) { const x = i + (a + 0.5) / s - n / 2, y = j + (b + 0.5) / s - n / 2, q = !inside(x, y, R) ? null : !inside(x, y, R * 0.93) ? [22, 24, 26] : Math.abs(y) < R * 0.3 ? [216, 35, 42] : [255, 255, 255]; if (q) { hit++; c = c.map((v, m) => v + q[m]); } } if (hit) px.set([...c.map(v => Math.round(v / hit)), Math.round(hit / s / s * 255)], (j * n + i) * 4); }
  return encodePng(n, n, px);
}
files['icon.png'] = new Uint8Array(icon(512));
const { TOOLS } = await import('../mcp/tools.mjs');
files['manifest.json'] = new TextEncoder().encode(JSON.stringify({
  manifest_version: '0.3', name: pack.name, display_name: CONFIG.name, version: pack.version, description: 'Makes 3D-printable maps of runs, hikes and cities.',
  long_description: 'Ask Claude for a 3D map of a run, a hike or a city. Claude finds the route on real paths or reads the file of your run, shows you the map, changes it with you and saves the file for your 3D printer. Everything is made on your computer; only map data is loaded from public map services.',
  author: { name: CONFIG.name, ...(CONFIG.site ? { url: CONFIG.site } : {}) }, ...(CONFIG.site ? { homepage: CONFIG.site } : {}), icon: 'icon.png', keywords: ['3d printing', 'map', 'running', 'hiking', 'gpx'],
  server: { type: 'node', entry_point: 'mcp/server.mjs', mcp_config: { command: 'node', args: ['${__dirname}/mcp/server.mjs'], env: { TRAILTILE_FOLDER: '${user_config.folder}' } } },
  tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.say.split('. ')[0].replace(/\.?$/, '.') })),
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=20.0.0' } },
  user_config: { folder: { type: 'directory', title: 'Folder for saved files', description: 'Print files and pictures are saved here.', required: false, default: '${DOCUMENTS}' } },
}, null, 2));
const zip = zipSync(files, { level: 9, mtime: new Date('2026-01-01T00:00:00') }); await writeFile(join(to, 'trailtile.mcpb'), zip); console.log(`trailtile.mcpb: ${Object.keys(files).length} files, ${(zip.length / 1e6).toFixed(1)} MB`);
