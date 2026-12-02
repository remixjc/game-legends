import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const output = new URL('../dist/', import.meta.url);
const source = new URL('../src/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await Promise.all([
  cp(new URL('index.html', source), new URL('index.html', output)),
  cp(new URL('style.css', source), new URL('style.css', output)),
  cp(new URL('art/', source), new URL('art/', output), { recursive: true }),
  writeFile(new URL('.nojekyll', output), ''),
  build({
    entryPoints: [new URL('app.js', source).pathname],
    outdir: output.pathname,
    bundle: true,
    format: 'esm',
    splitting: true,
    minify: true,
    target: ['es2022'],
  }),
]);
