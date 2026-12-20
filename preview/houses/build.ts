// Builds the standalone House level progression preview: one HTML file with the bundled script
// inline so it opens straight from disk without a server.
//   node preview/houses/build.ts               writes preview/houses/out/house-progression-preview.html
//   node preview/houses/build.ts --watch       rebuilds on every change
//   node preview/houses/build.ts --serve 8758  serves at http://127.0.0.1:8758/
import * as esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out', 'house-progression-preview.html');

const inline: esbuild.Plugin = {
  name: 'inline-html',
  setup(build) {
    build.onEnd((result) => {
      if (result.errors.length || !result.outputFiles) return;
      const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
      const html = readFileSync(join(HERE, 'index.html'), 'utf8').replace('<!-- BUNDLE -->', () => `<script>\n${js}</script>`);
      mkdirSync(dirname(OUT), { recursive: true });
      writeFileSync(OUT, html);
      console.log(`Wrote ${OUT}`);
    });
  },
};

const options: esbuild.BuildOptions = {
  entryPoints: [join(HERE, 'main.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  logLevel: 'warning',
  plugins: [inline],
};

const serveAt = process.argv.indexOf('--serve');
if (process.argv.includes('--watch') || serveAt >= 0) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('Watching for changes (Ctrl+C to stop)');
} else {
  await esbuild.build(options);
}
if (serveAt >= 0) {
  const port = Number(process.argv[serveAt + 1]) || 8758;
  createServer((req, res) => {
    if ((req.url || '/').split('?')[0] !== '/') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(readFileSync(OUT));
  }).listen(port, '127.0.0.1', () => console.log(`Serving http://127.0.0.1:${port}/`));
}
