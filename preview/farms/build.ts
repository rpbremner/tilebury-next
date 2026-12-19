// Builds the standalone farm art preview: one HTML file with the bundled script inline, so it
// opens straight from disk without a server.
//   node preview/farms/build.ts                writes preview/farms/out/sheep-farm-preview.html
//   node preview/farms/build.ts --watch        rebuilds it on every change
//   node preview/farms/build.ts --serve 8752   also serves it at http://127.0.0.1:8752/ (for
//                                              browsers that won't open files from disk)
import * as esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out', 'sheep-farm-preview.html');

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
  // Node's server fails if the port is taken, rather than sharing it with another server.
  const port = Number(process.argv[serveAt + 1]) || 8752;
  createServer((req, res) => {
    if ((req.url || '/').split('?')[0] !== '/') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(readFileSync(OUT));
  }).listen(port, '127.0.0.1', () => console.log(`Serving http://127.0.0.1:${port}/`));
}
