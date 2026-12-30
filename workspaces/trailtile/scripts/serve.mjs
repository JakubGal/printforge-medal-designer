#!/usr/bin/env node
// A small web server for this site on your own computer:  node scripts/serve.mjs [port] [/path/to/pretend] [--downloads <folder> | --no-downloads]
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../config.js';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
/** Maps that Claude made are kept here, so a short link can open them: http://localhost:8321/m/rysy-k3f */
export const MAPS = process.env.TRAILTILE_MAPS || join(homedir(), '.trailtile', 'maps');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.mcpb': 'application/octet-stream', '.tgz': 'application/gzip' };

/** Slovak for a browser or a computer that is set to Slovak or Czech, like on the page. */
const slovak = lang => /^(sk|cs)\b/i.test(lang || '');

/** The folder where browsers save files. Windows and Linux remember it when somebody has moved it. */
async function downloads() {
  const home = homedir(), ask = (...a) => new Promise(ok => execFile(...a, { windowsHide: true }, (e, out) => ok(e ? '' : out))); let to = '';
  if (process.platform === 'win32') to = /REG_\w*SZ\s+(.+?)\s*$/m.exec(await ask('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', '{374DE290-123F-4565-9164-39C4925E467B}']))?.[1].replace(/%(\w+)%/g, (all, k) => process.env[k] ?? all) || '';
  else if (process.platform === 'linux') to = /^XDG_DOWNLOAD_DIR="(.+)"/m.exec(await readFile(join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'user-dirs.dirs'), 'utf8').catch(() => ''))?.[1].replace('$HOME', home) || '';
  return to && await stat(to).then(q => q.isDirectory(), () => false) ? to : join(home, 'Downloads');
}

const RUN = /\.(gpx|fit|tcx|kml|kmz|geojson|zip)(\.gz)?$/i;
/** Run files that arrive in a folder while a page waits for one. Nobody looks into the folder before that, nor afterwards, and every file with another ending is passed over. */
function arrivals(folder) {
  const waits = new Map(), given = new Map(), look = async () => { const dir = await folder, out = new Map(); for (const n of await readdir(dir).catch(() => [])) if (RUN.test(n)) { const q = await stat(join(dir, n)).catch(() => null); if (q?.isFile()) out.set(n, `${q.size} ${q.mtimeMs}`); } return out; };
  return {
    file: id => given.get(id),
    /** Calls tell({id, name}) for every file that is new since the page with this key began to wait, as soon as it stops growing. Gives back what ends it. A page whose line broke comes back with the same key and misses nothing. */
    async wait(key, tell) {
      let w = waits.get(key), timer, on = true; if (!w) waits.set(key, w = { old: await look() }); clearTimeout(w.end); let last = new Map();
      const turn = async () => {
        const now = await look(); if (!on) return; for (const [n, state] of now) if (w.old.get(n) !== state && last.get(n) === state && !state.startsWith('0 ')) { w.old.set(n, state); const id = randomUUID(); given.set(id, join(await folder, n)); tell({ id, name: n }); }
        last = now; timer = setTimeout(turn, 600);
      };
      timer = setTimeout(turn, 300); return () => { on = false; clearTimeout(timer); w.end = setTimeout(() => waits.delete(key), 600000); w.end.unref(); };
    },
  };
}

/** Starts the server. Only this computer can reach it. Fails when the port is taken. watch: the folder where a page that waits for a run finds it, true for the one of the browsers, or false. */
export function serve(port = 8321, base = '/', site = process.env.TRAILTILE_SITE ?? CONFIG.site, watch = process.env.TRAILTILE_DOWNLOADS || true) {
  base = base.replace(/\/?$/, '/'); if (watch === 'off') watch = false; let runs = null; const box = () => runs ??= arrivals(watch === true ? downloads() : watch);
  const server = createServer(async (req, res) => {
    const end = (code, body = '', head = {}) => { res.writeHead(code, { 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ...head }); res.end(req.method === 'HEAD' ? undefined : body); }, text = { 'Content-Type': 'text/plain; charset=utf-8' };
    if (!['GET', 'HEAD'].includes(req.method)) return end(405); if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '')) return end(403);
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return end(400); }
    if (!path.startsWith(base)) return end(302, '', { Location: base }); path = path.slice(base.length);
    if (path === 'trailtile.json') return end(200, JSON.stringify({ name: 'Zdol\u00e1no', maps: true, downloads: !!watch, server: join(root, 'mcp', 'server.mjs') }), { 'Content-Type': TYPES['.json'] });
    const run = /^new-runs(?:\/([0-9a-f-]{36}))?$/.exec(path); if (run) {
      if ((req.headers['sec-fetch-site'] ?? 'same-origin') !== 'same-origin') return end(403); if (!watch) return end(204);      // no other website may ask
      if (run[1]) { const f = box().file(run[1]), size = f && await stat(f).then(q => q.size, () => 0); if (!size) return end(404); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(f), res, () => {}); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); if (req.method === 'HEAD') return res.end(); let gone = false, stop; res.on('close', () => { gone = true; stop?.(); });
      stop = await box().wait(new URL(req.url, 'http://x').search, q => res.write(`data: ${JSON.stringify(q)}\n\n`)); if (gone) stop(); else res.write('retry: 2000\ndata: {}\n\n'); return;      // the empty message says that the looking has begun
    }
    const map = /^m\/([a-z0-9-]{1,60})$/.exec(path); if (map) { try { return end(302, '', { Location: `${site || base}#d=${JSON.parse(await readFile(join(MAPS, map[1] + '.json'), 'utf8')).d}` }); } catch { return end(404, slovak(req.headers['accept-language']) ? 'T\u00e1to mapa u\u017e v po\u010d\u00edta\u010di nie je. Po\u017eiadajte Claude, aby ju vytvoril znova.' : 'This map is no longer on this computer. Ask Claude to make it again.', text); } }
    let file = normalize(join(root, path)); if (file !== root && !file.startsWith(root.endsWith(sep) ? root : root + sep) || /(^|[\\/])\.(?!nojekyll)/.test(path)) return end(403);
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); const body = await readFile(file), size = body.length, head = { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes' };
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); if (!m || !m[1] && !m[2]) return end(200, body, head);      // browsers ask for videos in pieces
      const from = m[1] ? +m[1] : Math.max(0, size - m[2]), to = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (from > to) return end(416, '', { 'Content-Range': `bytes */${size}` }); end(206, body.subarray(from, to + 1), { ...head, 'Content-Range': `bytes ${from}-${to}/${size}` });
    } catch { end(404, 'Not found', text); }
  });
  return new Promise((ok, bad) => { server.once('error', bad); server.listen(port, '127.0.0.1', () => { server.off('error', bad); ok({ server, port: server.address().port, url: `http://localhost:${server.address().port}${base}` }); }); });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const words = process.argv.slice(2), no = words.indexOf('--no-downloads'), at = words.indexOf('--downloads'); let watch = process.env.TRAILTILE_DOWNLOADS || true; if (at >= 0) [, watch] = words.splice(at, 2); if (no >= 0) { words.splice(words.indexOf('--no-downloads'), 1); watch = false; }
  const port = +(words[0] || process.env.PORT || 8321), sk = slovak(new Intl.DateTimeFormat().resolvedOptions().locale);
  try {
    const s = await serve(port, words[1] || '/', '', watch); console.log(sk ? `Zdol\u00e1no be\u017e\u00ed na adrese ${s.url}  (zastav\u00edte ho kl\u00e1vesmi Ctrl+C)` : `Zdol\u00e1no runs at ${s.url}  (press Ctrl+C to stop)`);
    if (watch && watch !== 'off') console.log(sk ? 'Ke\u010f str\u00e1nka \u010dak\u00e1 na v\u00e1\u0161 beh, sama otvor\u00ed nov\u00fd s\u00fabor z prie\u010dinka so stiahnut\u00fdmi s\u00fabormi. Vypnete to pomocou --no-downloads.' : 'While the page waits for your run, it opens a new run file from your downloads folder by itself. Turn this off with --no-downloads.');
  } catch (e) { console.error(e.code !== 'EADDRINUSE' ? e.message : sk ? `Port ${port} sa u\u017e pou\u017e\u00edva. Zdol\u00e1no mo\u017eno u\u017e be\u017e\u00ed: http://localhost:${port}/` : `Port ${port} is already in use. Zdol\u00e1no may be running already: http://localhost:${port}/`); process.exit(1); }
}
