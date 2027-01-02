// Writes dist/sw.js with the list of built files to precache, and removes a duplicate of the speech runtime.
import { readdirSync, readFileSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
const dist = process.env.DIST ? process.env.DIST.replace(/\/?$/, '/') : new URL('../dist/', import.meta.url).pathname;
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

// Vite copies the ONNX Runtime WebAssembly file into assets/, but the worker loads it from ort/ (wasmPaths)
for (const f of readdirSync(join(dist, 'assets'))) if (/^ort-wasm.*\.wasm$/.test(f)) { unlinkSync(join(dist, 'assets', f)); console.log('removed duplicate', f); }

// translations are kept only for the language in use: the app names it to the service worker
const langOf = p => (/^(?:data|assets)\/([a-z]{2})(?:\/|-[\w-]+\.js$)/.exec(p) || [])[1];
const big = p => p.startsWith('audio/') || p.startsWith('models/') || p.startsWith('ort/') || (p.startsWith('data/stories/') && !p.endsWith('index.json'));
const shell = walk(dist).map(p => relative(dist, p)).filter(p => !big(p) && p !== 'sw.js' && !p.endsWith('.map'));
const langs = {};
for (const p of shell.filter(langOf).sort()) (langs[langOf(p)] ||= []).push('./' + p);
const common = shell.filter(p => !langOf(p));
const hash = createHash('sha1');
// by content: a corrected letter must reach the learners too
for (const f of shell.sort()) hash.update(f).update(readFileSync(join(dist, f)));
const texts = createHash('sha1');
for (const p of walk(join(dist, 'data/stories')).sort()) texts.update(relative(dist, p)).update(readFileSync(p));
hash.update(readFileSync(join(dist, 'data/files.json')));
const tpl = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
writeFileSync(join(dist, 'sw.js'), tpl.replace('__VERSION__', hash.digest('hex').slice(0, 10)).replace('__PRECACHE__', JSON.stringify(common.map(f => './' + f))).replace('__LANGS__', JSON.stringify(langs)).replace('__TEXTS__', texts.digest('hex').slice(0, 10)));
console.log('sw.js precache', common.length, 'files;', Object.entries(langs).map(([l, f]) => `${l} ${f.length}`).join(', '));
