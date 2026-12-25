// Writes the address of the site into config.js:  node scripts/address.mjs https://name.github.io/trailtile
import { readFile, writeFile } from 'node:fs/promises';
const file = new URL('../config.js', import.meta.url), given = process.argv[2] || '', site = given && given.replace(/\/?$/, '/'), old = await readFile(file, 'utf8'), line = /(\n  site: )'[^'\n]*'/;
if (!/^[\w.:/~-]*$/.test(site)) throw new Error(`"${site}" does not look like an address.`); if (!line.test(old)) throw new Error('config.js has no line for site.');
await writeFile(file, old.replace(line, `$1'${site}'`)); console.log(`site: ${site || '(this computer)'}`);
