import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { SUPPORTED_LOCALES } from '../localization.js';
import { TRAILTILE_PICTURES, TRAILTILE_SERVICES } from '../server.mjs';
import { workspaceById } from '../workspace-registry.js';
import { CONFIG } from '../workspaces/trailtile/config.js';

const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root), 'utf8');
const runTrailtile = (script, ...args) => promisify(execFile)(process.execPath, [fileURLToPath(new URL(`workspaces/trailtile/${script}`, root)), ...args]);

test('the gallery offers Trailtile as a ready studio in every interface language', async () => {
  const workspace = workspaceById('trailtile');
  assert.equal(workspace?.status, 'ready');
  assert.equal(workspace.href, './workspaces/trailtile/');

  const hub = await read('workspace-hub.js');
  assert.equal([...hub.matchAll(/^ {4}trailtile: Object\.freeze\(\{$/gmu)].length, SUPPORTED_LOCALES.length);
  assert.match(await read('workspace-hub.css'), /url\('\.\/workspace-trailtile\.webp'\)/u);
  assert.match(await read('sync-static.mjs'), /'workspace-trailtile\.webp'/u);
});

test('Trailtile leads back to the gallery and starts in the language chosen there', async () => {
  const languageKey = (await read('localization-runtime.js')).match(/const STORAGE_KEY = '([^']+)'/u)?.[1];
  assert.ok(languageKey);
  assert.equal(CONFIG.partOf.name, 'PrintForge');
  assert.equal(CONFIG.partOf.lang, languageKey);
  assert.equal(new URL(CONFIG.partOf.href, CONFIG.site).href, 'https://jakubgal.github.io/printforge-medal-designer/');
});

test('the guide for assistants matches the address and the words of Trailtile', async () => {
  // When this fails: run `node scripts/llms.mjs` in workspaces/trailtile.
  await runTrailtile('scripts/llms.mjs', '--check');
});

test('the security policy lets Trailtile ask its map services and nothing else', async () => {
  const files = ['data', 'osm', 'overture', 'surface', 'models'].map(name => `src/core/${name}.js`).concat('src/ui/map.js');
  const sources = (await Promise.all(files.map(file => read(`workspaces/trailtile/${file}`)))).join('\n');
  const asked = new Set([...sources.matchAll(/https:\/\/[a-z0-9.-]+/gu)].map(match => match[0]));
  // Pages about the data and the models: people open them, Trailtile itself never asks them.
  for (const page of ['https://sketchfab.com', 'https://www.skgeodesy.sk', 'https://www.cuzk.gov.cz', 'https://geoportalpraha.cz']) assert.ok(asked.delete(page), `${page} is not in use any more`);
  asked.add('https://*.hf.co'); // Hugging Face sends its files from there
  assert.deepEqual([...asked].sort(), TRAILTILE_SERVICES.map(service => service.includes('*') ? service : new URL(service).origin).sort());

  const headers = await read('_headers');
  const policy = headers.match(/^\/workspaces\/trailtile\/\*$[\s\S]*?Content-Security-Policy: (.+)$/mu)?.[1] || '';
  assert.ok(policy.includes(`connect-src 'self' ${TRAILTILE_SERVICES.join(' ')};`), '_headers and server.mjs must name the same services');
  assert.ok(policy.includes(`img-src 'self' data: blob: ${TRAILTILE_PICTURES.join(' ')};`), '_headers and server.mjs must name the same pictures');
});

test('Trailtile reads run files, keeps a hidden start and finish out of links, and has no untranslated text', async () => {
  // Its other tests build real maps from the internet: run `npm test` in workspaces/trailtile.
  await Promise.all([runTrailtile('test/offline.mjs', 'files'), runTrailtile('test/private.mjs'), runTrailtile('test/lang.mjs')]);
});
