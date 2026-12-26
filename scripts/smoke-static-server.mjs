import assert from 'node:assert/strict';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createMedalForgeServer } from '../server.mjs';

const server = createMedalForgeServer({ root: resolve(process.cwd(), 'public'), env: {} });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address === 'object');
const origin = `http://127.0.0.1:${address.port}`;

async function request(path, options = {}) {
  return fetch(`${origin}${path}`, { redirect: 'manual', ...options });
}

try {
  const hub = await request('/');
  assert.equal(hub.status, 200);
  assert.match(hub.headers.get('content-type') || '', /^text\/html/u);
  assert.match(await hub.text(), /PrintForge/u);

  const studio = await request('/workspaces/medals/');
  assert.equal(studio.status, 200);
  assert.match(studio.headers.get('content-security-policy') || '', /wasm-unsafe-eval/u);
  assert.doesNotMatch(studio.headers.get('content-security-policy') || '', /(?:^|\s)'unsafe-eval'(?:;|\s|$)/u);

  const voronoi = await request('/workspaces/voronoi/');
  assert.equal(voronoi.status, 200);
  assert.match(await voronoi.text(), /Voronoi/u);
  assert.match(voronoi.headers.get('content-security-policy') || '', /worker-src\s+'self'/u);
  const voronoiCanonical = await request('/workspaces/voronoi?source=hub');
  assert.equal(voronoiCanonical.status, 308);
  assert.equal(voronoiCanonical.headers.get('location'), '/workspaces/voronoi/?source=hub');
  for (const asset of ['lattice-app.js', 'lattice-engine.js', 'lattice-worker.js', 'lattice-viewer.js', 'lattice-settings.js', 'lattice-solid.js', 'lattice-rods.js', 'lattice-surface.js', 'lattice-manifold.js', 'lattice-validate.js', 'manifold/manifold.js', 'lattice.css']) {
    const response = await request(`/assets/voronoi/${asset}?v=20260901-release37`, { method: 'HEAD' });
    assert.equal(response.status, 200, `${asset} must be served`);
    assert.match(response.headers.get('content-type') || '', asset.endsWith('.js') ? /^text\/javascript/u : /^text\/css/u);
  }
  const rodKernel = await request('/assets/voronoi/manifold/manifold.wasm', { method: 'HEAD' });
  assert.equal(rodKernel.status, 200);
  assert.equal(rodKernel.headers.get('content-type'), 'application/wasm');
  const rodWorker = await request('/assets/voronoi/lattice-worker.js', { method: 'HEAD' });
  assert.match(rodWorker.headers.get('content-security-policy') || '', /(?:^|\s)'unsafe-eval'(?:;|\s|$)/u);
  assert.doesNotMatch(voronoi.headers.get('content-security-policy') || '', /(?:^|\s)'unsafe-eval'(?:;|\s|$)/u);

  const trailtile = await request('/workspaces/trailtile/');
  assert.equal(trailtile.status, 200);
  assert.match(await trailtile.text(), /Trailtile/u);
  const trailtilePolicy = trailtile.headers.get('content-security-policy') || '';
  assert.match(trailtilePolicy, /connect-src 'self' https:\/\/tiles\.openfreemap\.org /u);
  assert.doesNotMatch(trailtilePolicy, /(?:^|\s)'unsafe-eval'(?:;|\s|$)/u);
  for (const other of [hub, studio, voronoi]) assert.match(other.headers.get('content-security-policy') || '', /connect-src 'self';/u, 'only Trailtile may ask outside services');
  const trailtileCanonical = await request('/workspaces/trailtile?lang=sk');
  assert.equal(trailtileCanonical.status, 308);
  assert.equal(trailtileCanonical.headers.get('location'), '/workspaces/trailtile/?lang=sk');
  for (const [asset, type] of [
    ['src/ui/app.js', /^text\/javascript/u], ['src/worker.js', /^text\/javascript/u], ['style.css', /^text\/css/u], ['llms.txt', /^text\/plain/u],
    ['vendor/manifold/manifold.wasm', /^application\/wasm/u], ['vendor/fonts/fira-sans-latin-400-normal.woff2', /^font\/woff2/u], ['assets/examples/tatry.webp', /^image\/webp/u],
    ['assets/app.webmanifest', /^application\/manifest\+json/u], ['assets/ready/sk.json', /^application\/json/u], ['assets/runs/washington-town.gpx', /^application\/gpx\+xml/u], ['mcp/trailtile.tgz', /^application\/gzip/u], ['mcp/trailtile.mcpb', /^application\/octet-stream/u],
  ]) {
    const response = await request(`/workspaces/trailtile/${asset}`, { method: 'HEAD' });
    assert.equal(response.status, 200, `${asset} must be served`);
    assert.match(response.headers.get('content-type') || '', type);
    assert.equal(response.headers.get('content-security-policy'), trailtilePolicy, `${asset} must share the policy of its page, because workers bring their own`);
  }
  assert.equal((await request('/workspaces/trailtile/src/ui/app.js', { method: 'HEAD' })).headers.get('cache-control'), 'no-cache');
  assert.equal((await request('/workspace-trailtile.webp', { method: 'HEAD' })).headers.get('content-type'), 'image/webp');
  const filmPart = await request('/assets/medals/guides/01-overview.mp4', { headers: { Range: 'bytes=100-199' } });
  assert.equal(filmPart.status, 206, 'films must be served in parts, or nobody can jump to a place in them');
  assert.match(filmPart.headers.get('content-range') || '', /^bytes 100-199\/\d{6,}$/u);
  assert.equal((await filmPart.arrayBuffer()).byteLength, 100);
  assert.equal((await request('/assets/medals/guides/01-overview.mp4', { headers: { Range: 'bytes=99999999999-' } })).status, 416);
  for (const unpublished of ['package.json', 'README.md', 'mcp/server.mjs', 'test/all.mjs']) assert.equal((await request(`/workspaces/trailtile/${unpublished}`)).status, 404, `${unpublished} of Trailtile must stay in the repository`);

  const canonical = await request('/workspaces/medals?qa=workflow&runtime=static');
  assert.equal(canonical.status, 308);
  assert.equal(canonical.headers.get('location'), '/workspaces/medals/?qa=workflow&runtime=static');

  const runtime = await request('/assets/medals/runtime-config.js', { method: 'HEAD' });
  assert.equal(runtime.status, 200);
  assert.match(runtime.headers.get('content-type') || '', /^text\/javascript/u);

  const wasm = await request('/assets/medals/cad-kernel/replicad_single.wasm', { method: 'HEAD' });
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');
  assert.equal(wasm.headers.get('cache-control'), 'public, max-age=86400, must-revalidate');

  const stepWorker = await request('/assets/medals/cad-step-worker.js', { method: 'HEAD' });
  assert.equal(stepWorker.status, 200);
  assert.match(stepWorker.headers.get('content-security-policy') || '', /(?:^|\s)'unsafe-eval'(?:;|\s|$)/u);

  for (const privatePath of ['/missing.js', '/.git/config', '/.env', '/package.json']) {
    const response = await request(privatePath);
    assert.equal(response.status, 404, `${privatePath} must return 404`);
    assert.match(response.headers.get('content-type') || '', /^text\/html/u);
  }

  const wrongMethod = await request('/', { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'GET, HEAD');

  console.log('Live static server smoke passed: routes, redirect, MIME, cache, CSP, film parts, 404, and private-file boundaries.');
} finally {
  server.close();
  await once(server, 'close');
}
