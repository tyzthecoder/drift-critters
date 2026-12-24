// Packs the whole game and three.js into one file for browsers that can't load modules by name (older consoles),
// or that aren't allowed to reach the three.js download. index.html only loads it when it's needed.
// Run after changing anything in js/:   npm install --no-save esbuild three@0.187.0 && node tools/build-old-browsers.mjs
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export function stamp(dir = join(root, 'js')) { // changes whenever a source file does
  const hash = createHash('sha256');
  const walk = (at) => readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => {
    if (f.isDirectory()) walk(join(at, f.name));
    else if (f.name.endsWith('.js') && f.name !== 'old-browsers.js') hash.update(f.name).update(readFileSync(join(at, f.name), 'utf8').replaceAll('\r\n', '\n'));
  });
  walk(dir);
  return hash.digest('hex').slice(0, 16);
}

if (process.argv[1]?.endsWith('build-old-browsers.mjs')) {
  await build({
    stdin: { contents: "import './tools/missing-parts.js';\nimport './js/main.js';", resolveDir: root },
    bundle: true, format: 'iife', minify: true, target: ['safari13', 'chrome79'], supported: { destructuring: true }, outfile: join(root, 'js/old-browsers.js'),
    banner: { js: `/* made by tools/build-old-browsers.mjs from ${stamp()}, don't edit */` }, legalComments: 'none',
    nodePaths: (process.env.NODE_PATH ?? '').split(':').filter(Boolean),
    plugins: [{ name: 'no-version-stamps', setup(b) { b.onResolve({ filter: /\?v=/ }, (a) => b.resolve(a.path.replace(/\?v=.*/, ''), { resolveDir: a.resolveDir, kind: a.kind })); } }],
  });
}
