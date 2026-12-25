#!/usr/bin/env node
// A small web server for this site on your own computer:  node scripts/serve.mjs [port] [/path/to/pretend]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONFIG } from '../config.js';

const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
/** Maps that Claude made are kept here, so a short link can open them: http://localhost:8321/m/rysy-k3f */
export const MAPS = process.env.TRAILTILE_MAPS || join(homedir(), '.trailtile', 'maps');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.mcpb': 'application/octet-stream', '.tgz': 'application/gzip' };

/** Slovak for a browser or a computer that is set to Slovak or Czech, like on the page. */
const slovak = lang => /^(sk|cs)\b/i.test(lang || '');

/** Starts the server. Only this computer can reach it. Fails when the port is taken. */
export function serve(port = 8321, base = '/', site = process.env.TRAILTILE_SITE ?? CONFIG.site) {
  base = base.replace(/\/?$/, '/');
  const server = createServer(async (req, res) => {
    const end = (code, body = '', head = {}) => { res.writeHead(code, { 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', ...head }); res.end(req.method === 'HEAD' ? undefined : body); }, text = { 'Content-Type': 'text/plain; charset=utf-8' };
    if (!['GET', 'HEAD'].includes(req.method)) return end(405); if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '')) return end(403);
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return end(400); }
    if (!path.startsWith(base)) return end(302, '', { Location: base }); path = path.slice(base.length);
    if (path === 'trailtile.json') return end(200, JSON.stringify({ name: 'Trailtile', maps: true, server: join(root, 'mcp', 'server.mjs') }), { 'Content-Type': TYPES['.json'] });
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
  const port = +(process.argv[2] || process.env.PORT || 8321), sk = slovak(new Intl.DateTimeFormat().resolvedOptions().locale);
  try { const s = await serve(port, process.argv[3] || '/', ''); console.log(sk ? `Trailtile be\u017e\u00ed na adrese ${s.url}  (zastav\u00edte ho kl\u00e1vesmi Ctrl+C)` : `Trailtile runs at ${s.url}  (press Ctrl+C to stop)`); } catch (e) { console.error(e.code !== 'EADDRINUSE' ? e.message : sk ? `Port ${port} sa u\u017e pou\u017e\u00edva. Trailtile mo\u017eno u\u017e be\u017e\u00ed: http://localhost:${port}/` : `Port ${port} is already in use. Trailtile may be running already: http://localhost:${port}/`); process.exit(1); }
}
