import assert from 'node:assert/strict';
import { access, readFile, readdir, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = process.cwd();
const output = join(root, 'public');

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

function assertInsideOutput(target, message) {
  const fromOutput = relative(output, target);
  assert.ok(fromOutput === '' || (!fromOutput.startsWith('..') && !isAbsolute(fromOutput)), message);
}

async function assertLocalReferences(htmlFile) {
  const html = await readFile(htmlFile, 'utf8');
  const references = [...html.matchAll(/(?:href|src)="([^"#]+)"/gu)].map(match => match[1]);
  for (const reference of references) {
    if (/^(?:https?:|mailto:|data:)/u.test(reference)) continue;
    const clean = reference.split(/[?#]/u)[0];
    const target = resolve(dirname(htmlFile), clean || '.');
    assertInsideOutput(target, `${reference} from ${htmlFile} must not escape public/`);
    assert.equal(await exists(target), true, `${reference} from ${htmlFile} must resolve inside the static release`);
  }
}

const visitedModules = new Set();
async function assertModuleGraph(moduleFile, { releaseKey = true } = {}) {
  const normalized = resolve(moduleFile);
  if (visitedModules.has(normalized)) return;
  visitedModules.add(normalized);
  assert.equal(await exists(normalized), true, `module ${normalized} must exist`);
  const source = await readFile(normalized, 'utf8');
  const references = new Set([
    ...[...source.matchAll(/(?:from\s*|import\s*\()\s*['"](\.[^'"]+)['"]/gu)].map(match => match[1]),
    ...[...source.matchAll(/new\s+URL\(\s*['"](\.[^'"]+)['"]\s*,\s*(?:import\.meta\.url|self\.location\.href)/gu)].map(match => match[1]),
  ]);
  for (const reference of references) {
    const target = resolve(dirname(normalized), reference.split(/[?#]/u)[0]);
    assertInsideOutput(target, `${reference} from ${normalized} must not escape public/`);
    assert.equal(await exists(target), true, `${reference} from ${normalized} must exist`);
    if (target.endsWith('.js')) {
      if (releaseKey) assert.match(reference, /\?v=20261227-release54$/u, `${reference} from ${normalized} must carry the current release cache key`);
      await assertModuleGraph(target, { releaseKey });
    }
  }
}

const hub = join(output, 'index.html');
const medal = join(output, 'workspaces', 'medals', 'index.html');
const voronoi = join(output, 'workspaces', 'voronoi', 'index.html');
const trailtileFolder = join(output, 'workspaces', 'trailtile');
const trailtile = join(trailtileFolder, 'index.html');
const notFound = join(output, '404.html');
const wasm = join(output, 'assets', 'medals', 'cad-kernel', 'replicad_single.wasm');
const shapeLibrary = join(output, 'assets', 'medals', 'shape-library.js');
const guideLibrary = join(output, 'assets', 'medals', 'guide-library.js');

assert.equal(await exists(hub), true, 'workspace hub must be emitted');
assert.equal(await exists(medal), true, 'medal workspace must be emitted');
assert.equal(await exists(voronoi), true, 'Voronoi workspace must be emitted');
assert.equal(await exists(trailtile), true, 'Trailtile workspace must be emitted');
assert.equal(await exists(notFound), true, 'a physical 404 page must disable Cloudflare SPA fallback');
assert.equal(await exists(shapeLibrary), true, 'the canonical symbol library must be emitted');
assert.equal(await exists(guideLibrary), true, 'the quick-guide catalog must be emitted');
assert.match(await readFile(hub, 'utf8'), /PrintForge/u);
assert.match(await readFile(medal, 'utf8'), /MedalForge/u);
assert.match(await readFile(voronoi, 'utf8'), /Voronoi/u);
assert.match(await readFile(trailtile, 'utf8'), /Trailtile/u);
assert.match(await readFile(notFound, 'utf8'), /PrintForge · 404/u);
await assertLocalReferences(hub);
await assertLocalReferences(medal);
await assertLocalReferences(voronoi);
await assertLocalReferences(trailtile);
await assertModuleGraph(join(output, 'workspace-hub.js'));
await assertModuleGraph(join(output, 'assets', 'medals', 'app.js'));
await assertModuleGraph(join(output, 'assets', 'voronoi', 'lattice-app.js'));
await assertModuleGraph(join(output, 'assets', 'voronoi', 'lattice-worker.js'));
assert.ok((await stat(join(output,'assets','voronoi','manifold','manifold.wasm'))).size > 100000, 'local rod Boolean kernel must be emitted');
assert.equal(await exists(join(output,'assets','voronoi','manifold','LICENSE')), true, 'rod kernel license must be included');
// Trailtile's modules load each other by plain relative addresses, without a release key.
for (const entry of ['ui/app.js', 'worker.js', 'helper.js']) await assertModuleGraph(join(trailtileFolder, 'src', ...entry.split('/')), { releaseKey: false });
// The guided walks open these recorded runs, the rooms are photographs, the ready maps come from lists with one picture each, and the installed app needs its description and its helper.
for (const file of ['assets/runs/washington-town.gpx', 'assets/runs/lysefjord-mountains.gpx', 'assets/rooms/living-day.webp', 'assets/home/hero.webp', 'assets/ready/names.json', 'assets/ready/sk.json', 'assets/ready/sk-maps.json', 'assets/ready/sk/sk-rysy.webp', 'assets/app.webmanifest', 'src/share/sw.js']) {
  const { size } = await stat(join(trailtileFolder, ...file.split('/')));
  assert.ok(size > 300 && size < 25 * 1024 * 1024, `${file} must be complete and below Cloudflare Pages' 25 MiB file limit`);
}
const { CONFIG: trailtileConfig } = await import(`${pathToFileURL(join(trailtileFolder, 'config.js')).href}?release=${Date.now()}`);
assert.match(trailtileConfig.site, /^https:\/\/.+\/workspaces\/trailtile\/$/u, 'Trailtile must know its public address');
assert.ok((await readFile(join(trailtileFolder, 'llms.txt'), 'utf8')).includes(`${trailtileConfig.site}mcp/trailtile.tgz`), 'the guide for assistants must lead to the public Claude Code package');
const claudeCodePackage = gunzipSync(await readFile(join(trailtileFolder, 'mcp', 'trailtile.tgz')));
for (const entry of ['package/package.json', 'package/mcp/server.mjs', 'package/config.js']) assert.ok(claudeCodePackage.includes(entry), `the Claude Code package must contain ${entry}`);
assert.ok((await stat(join(trailtileFolder, 'mcp', 'trailtile.mcpb'))).size > 1_000_000, 'the Claude Desktop extension must be complete');
assert.deepEqual((await readdir(trailtileFolder)).sort(), ['assets', 'config.js', 'index.html', 'llms.txt', 'mcp', 'src', 'style.css', 'vendor'], 'only the page of Trailtile must be published, not its tests, scripts, or documents');
const guideLibraryUrl = `${pathToFileURL(guideLibrary).href}?release=${Date.now()}`;
const { GUIDE_LIBRARY } = await import(guideLibraryUrl);
assert.equal(GUIDE_LIBRARY.length, 8, 'all eight quick guides must be present in the static release');
for (const guide of GUIDE_LIBRARY) {
  assert.ok(guide.durationSeconds > 0 && guide.durationSeconds < 30, `${guide.id} must be declared under 30 seconds`);
  for (const field of ['video', 'poster', 'captions']) {
    const asset = join(output, 'assets', 'medals', 'guides', guide[field]);
    assert.equal(await exists(asset), true, `${guide.id} ${field} must be emitted`);
    assert.ok((await stat(asset)).size > 20, `${guide.id} ${field} must not be empty`);
  }
}
const registryUrl = `${pathToFileURL(join(output, 'workspace-registry.js')).href}?release=${Date.now()}`;
const { WORKSPACES } = await import(registryUrl);
for (const workspace of WORKSPACES.filter(item => item.status === 'ready')) {
  assert.equal(typeof workspace.href, 'string', `ready workspace ${workspace.id} must declare a route`);
  const route = resolve(output, workspace.href.split(/[?#]/u)[0]);
  assertInsideOutput(route, `ready workspace ${workspace.id} route must stay inside public/`);
  const entry = workspace.href.endsWith('/') ? join(route, 'index.html') : route;
  assert.equal(await exists(entry), true, `ready workspace ${workspace.id} must emit ${entry}`);
}
const wasmBytes = (await stat(wasm)).size;
assert.ok(wasmBytes > 20_000_000, 'full local OpenCascade kernel must be present');
assert.ok(wasmBytes < 25 * 1024 * 1024, 'OpenCascade kernel must remain below Cloudflare Pages\' 25 MiB file limit');
assert.equal(await exists(join(output, '.nojekyll')), true, 'GitHub Pages must bypass Jekyll processing');
assert.equal(await exists(join(output, '.env')), false, 'local secrets must never enter the static artifact');
assert.equal(await exists(join(output, 'package.json')), false, 'repository metadata must never enter the static artifact');
assert.equal(await exists(join(output, '.git')), false, 'Git metadata must never enter the static artifact');
const headers = await readFile(join(output, '_headers'), 'utf8');
assert.match(headers, /Referrer-Policy:\s*no-referrer/u);
assert.match(headers, /X-Content-Type-Options:\s*nosniff/u);
assert.match(headers, /X-Frame-Options:\s*SAMEORIGIN/u);
assert.match(headers, /^\/\s*[\s\S]*?Content-Security-Policy:/mu);
assert.match(headers, /^\/workspaces\/medals\/\*\s*[\s\S]*?Content-Security-Policy:/mu);
assert.match(headers, /^\/workspaces\/voronoi\/\*\s*[\s\S]*?Content-Security-Policy:/mu);
assert.match(headers, /^\/workspaces\/trailtile\/\*\s*[\s\S]*?Content-Security-Policy:/mu);
assert.match(headers, /media-src\s+'self'/u);
assert.match(headers, /cad-step-worker\.js[\s\S]*unsafe-eval/u);
assert.doesNotMatch(headers.split(/\r?\n\r?\n/u)[0], /Content-Security-Policy/u, 'the broad Cloudflare rule must not add a second CSP to the STEP worker');

console.log('Static release verified: hub, medal, Voronoi and Trailtile workspaces, assets, worker policy, and repository boundary are intact.');
