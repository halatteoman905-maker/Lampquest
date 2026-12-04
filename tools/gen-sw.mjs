// Regenerates the precache list and cache version inside sw.js from the files on disk.
// Usage: node tools/gen-sw.mjs   (run before publishing; the version is a hash of every file)
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const include = ['index.html', 'manifest.webmanifest', 'css', 'js', 'vendor', 'icons'];
const files = [];
const walk = (p) => { const st = statSync(p); if (st.isDirectory()) { for (const f of readdirSync(p).sort()) walk(join(p, f)); } else files.push(p); };
for (const i of include) walk(join(root, i));
const rel = files.map((f) => relative(root, f).split('\\').join('/')).filter((f) => !f.endsWith('.map') && !f.endsWith('.md'));
const hash = createHash('sha1'); for (const f of rel) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 10);
const swPath = join(root, 'sw.js');
let sw = readFileSync(swPath, 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
sw = sw.replace(/const ASSETS = \[[\s\S]*?\];/, 'const ASSETS = [\n  \'./\',\n' + rel.map((f) => `  './${f}',`).join('\n') + '\n];');
writeFileSync(swPath, sw);
console.log(`sw.js: ${rel.length} files, version ${version}`);
