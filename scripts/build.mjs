import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const source = new URL('../src/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
const [html, css, { metafile }] = await Promise.all([
  readFile(new URL('index.html', source), 'utf8'),
  readFile(new URL('style.css', source)),
  build({
    entryPoints: [new URL('app.js', source).pathname],
    outdir: output.pathname,
    bundle: true,
    format: 'esm',
    splitting: true,
    minify: true,
    target: ['es2022'],
    entryNames: '[name]-[hash]',
    metafile: true,
  }),
  cp(new URL('art/', source), new URL('art/', output), { recursive: true }),
  writeFile(new URL('.nojekyll', output), ''),
]);
const entry = Object.keys(metafile.outputs).find(key => metafile.outputs[key].entryPoint?.endsWith('/app.js'));
const stylesheet = 'style-' + createHash('sha256').update(css).digest('hex').slice(0, 12) + '.css';
await Promise.all([
  writeFile(new URL(stylesheet, output), css),
  writeFile(new URL('index.html', output), html.replace('./app.js', './' + basename(entry)).replace('./style.css', './' + stylesheet)),
]);
