#!/usr/bin/env node
// Lets Claude make 3D maps on your computer. It is an MCP server without any packages to install:
//   claude mcp add --scope user trailtile -- node <this folder>/mcp/server.mjs
// It uses the same engine as the website, talks over stdin and stdout, and understands the MCP versions from 2024 to 2026.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

console.log = console.info = console.debug = (...a) => console.error(...a);          // stdout belongs to the protocol
const { TOOLS, text } = await import('./tools.mjs');
const ME = { name: 'trailtile', title: 'Trailtile', version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version }, VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const HELP = `Trailtile makes 3D maps of runs, hikes and places for a 3D printer: real mountains or city buildings, the route, names, and a frame with the title, distance, climb, time and date.
Start with make_map. Look at the picture it returns before you answer, and fix what looks wrong with change_map (for example names that hide the route, or a title that was cut).
Then give the person the link: it opens the finished map in 3D in their browser, where they can turn it and change everything by hand. Tell them size, price and print time in a sentence.
Change an existing map with change_map instead of making a new one. Save a file with save_map only when the person wants the file. Prices are examples from the settings of the site.`;

let chain = Promise.resolve(); const turn = f => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };      // one map at a time
const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'), running = new Map(), P = 'io.modelcontextprotocol/', oops = (code, message, data) => Object.assign(new Error(message), { code, data });
async function call({ name, arguments: args = {}, _meta }, id) {
  const t = Object.hasOwn(TOOLS, name) ? TOOLS[name] : null; if (!t) throw oops(-32602, `Unknown tool: ${name}`); const stop = new AbortController(), token = _meta?.progressToken; let far = 0; running.set(id, stop);
  const on = (message, f = 0) => { f = Math.min(0.99, f); if (token === undefined || stop.signal.aborted || f <= far) return; far = f; send({ method: 'notifications/progress', params: { progressToken: token, progress: Math.round(f * 1000) / 10, total: 100, message } }); };
  try { return { content: await turn(() => { if (stop.signal.aborted) throw new Error('stopped'); return t.run(args, { on, signal: stop.signal }); }) }; }
  catch (e) { if (!stop.signal.aborted && !/^"|not |[.!]$/.test(e.message)) console.error(e); return { content: [text(/fetch failed|timed out|TimeoutError|answered 5/i.test(e.name + ' ' + e.message) ? 'A map service did not answer. Try again in a minute.' : e.message)], isError: true }; } finally { running.delete(id); }
}
async function answer({ id, method, params = {} }) {
  const v = params._meta?.[P + 'protocolVersion'], full = r => v ? { resultType: 'complete', ...r, _meta: { [P + 'serverInfo']: ME } } : r; if (v && !VERSIONS.includes(v)) throw oops(-32022, 'Unsupported protocol version', { supported: VERSIONS, requested: v });
  if (method === 'initialize') { const old = VERSIONS.slice(1); return { protocolVersion: old.includes(params.protocolVersion) ? params.protocolVersion : old[0], capabilities: { tools: {} }, serverInfo: ME, instructions: HELP }; }
  if (method === 'server/discover') return { resultType: 'complete', supportedVersions: VERSIONS, capabilities: { tools: {} }, instructions: HELP, ttlMs: 3600000, cacheScope: 'public', _meta: { [P + 'serverInfo']: ME } };
  if (method === 'ping') return {};
  if (method === 'tools/list') return full({ tools: Object.entries(TOOLS).map(([name, t]) => ({ name, title: t.title, description: t.say, inputSchema: t.input, annotations: { title: t.title, ...t.note } })), ...(v ? { ttlMs: 3600000, cacheScope: 'public' } : {}) });
  if (method === 'tools/call') return full(await call(params, id)); throw oops(-32601, `Method not found: ${method}`);
}
async function got(m) {
  if (Array.isArray(m)) { for (const q of m) got(q); return; } if (!m || typeof m !== 'object') { send({ id: null, error: { code: -32600, message: 'Invalid request' } }); return; }
  if (m.method === 'notifications/cancelled') { running.get(m.params?.requestId)?.abort(); running.delete(m.params?.requestId); return; } if (m.id === undefined || !m.method) return;
  const mine = () => m.method !== 'tools/call' || !stopped.has(m.id); try { const result = await answer(m); if (mine()) send({ id: m.id, result }); } catch (e) { if (mine()) send({ id: m.id, error: { code: e.code || -32603, message: e.message, ...(e.data ? { data: e.data } : {}) } }); } stopped.delete(m.id);
}
const stopped = new Set(), input = createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on('line', l => { if (!l.trim()) return; let m; try { m = JSON.parse(l); } catch { send({ id: null, error: { code: -32700, message: 'Parse error' } }); return; } if (m?.method === 'notifications/cancelled') stopped.add(m.params?.requestId); got(m); });
input.on('close', () => process.exit(0));
