// Talks to the MCP server like Claude does:  node test/mcp.mjs [folder for the pictures]
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, rm, stat } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';

const tmp = await mkdtemp(join(tmpdir(), 'trailtile-')), pics = process.argv[2], server = fileURLToPath(new URL('../mcp/server.mjs', import.meta.url)), run = fileURLToPath(new URL('files/run.gpx', import.meta.url)), run2 = fileURLToPath(new URL('files/run-2025.gpx', import.meta.url));
const p = spawn(process.execPath, [server], { env: { ...process.env, TRAILTILE_MAPS: join(tmp, 'maps'), TRAILTILE_PORT: '8390', TRAILTILE_SITE: '' }, stdio: ['pipe', 'pipe', 'inherit'] }), wait = new Map(), notes = []; let n = 0, bad = 0;
createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); if (m.id !== undefined && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else notes.push(m); });
const ask = (method, params) => new Promise(ok => { const id = ++n; wait.set(id, ok); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const check = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, more); if (!ok) bad++; };
const use = async (name, args, meta) => { const t = performance.now(), m = await ask('tools/call', { name, arguments: args, ...(meta ? { _meta: meta } : {}) }), r = m.result; return { ms: Math.round(performance.now() - t), error: m.error, isError: r?.isError, text: (r?.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n'), pics: (r?.content || []).filter(c => c.type === 'image'), raw: r }; };
let shot = 0; const keep = async r => { for (const c of r.pics) if (pics) await writeFile(join(pics, `mcp-${++shot}.jpg`), Buffer.from(c.data, 'base64')); };

const hello = await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }); check('handshake', hello.result?.protocolVersion === '2025-06-18' && hello.result.serverInfo.name === 'trailtile'); p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
const V = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} }, d = await ask('server/discover', { _meta: V }); check('discover', d.result?.supportedVersions?.includes('2026-07-28') && d.result.resultType === 'complete' && d.result.ttlMs > 0);
check('unknown version', (await ask('server/discover', { _meta: { ...V, 'io.modelcontextprotocol/protocolVersion': '1999-01-01' } })).error?.code === -32022); check('unknown method', (await ask('nonsense', {})).error?.code === -32601); check('unknown tool', (await use('nonsense', {})).error?.code === -32602);
const tools = (await ask('tools/list', { _meta: V })).result; check('tools', tools.tools.length === 6 && tools.resultType === 'complete' && tools.tools.every(t => t.inputSchema.type === 'object' && t.description), JSON.stringify(tools).length + ' characters');
check('painting by hand is offered only where visitors see it, too', /"paint":/.test(JSON.stringify(tools)) === CONFIG.painting);

const a = await use('make_map', { run_file: [run, run2], palette: 'nordic', size: 160 }, { progressToken: 'p1' }); await keep(a); console.log(a.text); check('map from two run files', !a.isError && a.pics.length === 1 && /2025 .*2026 /.test(a.text) && /Snowdon/.test(a.text), `${a.ms} ms, picture ${Math.round(a.pics[0]?.data.length / 1366)} kB`);
const prog = notes.filter(m => m.method === 'notifications/progress').map(m => m.params.progress); check('progress grows', prog.length > 3 && prog.every((v, i) => !i || v > prog[i - 1]), prog.length + ' messages');
const id = /Map id: ([\w-]+)/.exec(a.text)?.[1], url = /https?:\S+/.exec(a.text)?.[0], hop = await fetch(url, { redirect: 'manual' }); check('short link', hop.status === 302 && /#d=[\w-]{200,}/.test(hop.headers.get('location')), url);
check('page behind the link', (await (await fetch(url.replace(/m\/.*/, ''))).text()).includes('Zdoláno')); check('other hosts are refused', await new Promise(ok => import('node:http').then(h => h.get({ host: '127.0.0.1', port: new URL(url).port, path: '/', headers: { host: 'evil.example' } }, r => ok(r.statusCode === 403)))));
const b = await use('change_map', { map: id, title: 'Snowdon', palette: 'forest', runs: [], hide: ['Y Garn'], date: '2026-08-03', until: '2026-08-08' }); await keep(b); check('change', !b.isError && /Title: Snowdon/.test(b.text) && /Route: .*2026-08-03 to 2026-08-08/.test(b.text) && !/Runs on the frame/.test(b.text) && !/Names on the map:.*Y Garn/.test(b.text) && b.text.includes(id), `${b.ms} ms`);
const c = await use('change_map', { palette: 'pink' }); check('a wrong palette is explained', c.isError && /Choose from/.test(c.text), c.text.slice(0, 90)); const e = await use('make_map', {}); check('an empty request is explained', e.isError && /run_file/.test(e.text)); const f = await use('show_map', { map: 'nothing-here' }); check('an unknown map is explained', f.isError && /There is no map/.test(f.text));
const g = await use('show_map', { view: 'compare' }); await keep(g); check('compare', g.pics.length === 2 && /Standard detail/.test(g.text) && /Fine detail/.test(g.text), `${g.ms} ms`);
const s = await use('save_map', { as: '3mf', folder: tmp }), file = /Saved: (.*?\.3mf)/.exec(s.text)?.[1]; check('save 3mf', !s.isError && (await stat(file)).size > 1e5, `${s.ms} ms, ${s.text.split('\n')[0].slice(-70)}`); const s2 = await use('save_map', { as: '3mf', folder: tmp }); check('nothing is overwritten', /-2\.3mf/.test(s2.text));
// several tiles as one picture
const w = await use('change_map', { tiles: 'flower3', size: 90 }); await keep(w); check('three tiles', !w.isError && w.pics.length === 1 && /Picture: 3 tiles \(A1, .*together \d+ x \d+ mm/.test(w.text), `${w.ms} ms, ${/Picture:[^\n]*/.exec(w.text)?.[0]}`); const w2 = await use('save_map', { as: '3mf', folder: tmp }), zip = /Saved: (.*?\.zip)/.exec(w2.text)?.[1]; check('a zip with a file for every tile', !w2.isError && (await stat(zip)).size > 2e5 && /Tile A1\.3mf/.test(w2.text) && /paper plan/.test(w2.text), `${w2.ms} ms`); const w3 = await use('save_map', { as: 'stand', folder: tmp }); check('no feet for several tiles', w3.isError && /wall/.test(w3.text)); await use('change_map', { tiles: '', size: 160 });
// a stopped request must not be answered
const early = ask('tools/call', { name: 'make_map', arguments: { place: 'Zermatt' } }), stop = n; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: stop } }) + '\n'); check('stopping', await Promise.race([early.then(() => false), use('show_map', { view: 'top' }).then(r => !r.isError && r.pics.length === 1)]));
p.stdin.end(); await new Promise(ok => p.on('exit', ok)); await rm(tmp, { recursive: true, force: true }); console.log(bad ? `${bad} checks failed` : 'All checks passed'); process.exit(bad ? 1 : 0);
