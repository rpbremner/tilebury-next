// Builds the game into a folder that is the whole site: the modules in src/ bundled by esbuild
// into one ES module, main.js (with a source map), next to everything in public/ (the page, the
// stylesheet and the music).
//   node scripts/build.ts            build into dist/
//   node scripts/build.ts --serve    build, then serve at http://127.0.0.1:8000/, rebuilding and
//                                    reloading the page on every change
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, watch } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function options(outdir: string, dev: boolean): esbuild.BuildOptions {
  return {
    entryPoints: [join(ROOT, 'src', 'main.js')],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    outfile: join(outdir, 'main.js'),
    sourcemap: true,
    minify: !dev,
    logLevel: 'warning',
    // In development the page reloads itself when the build changes.
    banner: dev ? { js: "new EventSource('/esbuild').addEventListener('change', () => location.reload());" } : undefined,
  };
}

// A fresh build of the site in outdir (dist/ unless given).
export async function buildSite(outdir = join(ROOT, 'dist')): Promise<string> {
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });
  cpSync(join(ROOT, 'public'), outdir, { recursive: true });
  await esbuild.build(options(outdir, false));
  return outdir;
}

async function serveSite(): Promise<void> {
  const outdir = join(ROOT, 'dist');
  rmSync(outdir, { recursive: true, force: true });
  cpSync(join(ROOT, 'public'), outdir, { recursive: true });
  const ctx = await esbuild.context(options(outdir, true));
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: outdir, host: '127.0.0.1', port: 8000 });
  // Changes in public/ are copied over, and a rebuild tells the page to reload.
  watch(join(ROOT, 'public'), { recursive: true }, () => {
    cpSync(join(ROOT, 'public'), outdir, { recursive: true });
    ctx.rebuild().catch(() => {});
  });
  console.log(`Tilebury is at http://127.0.0.1:${port}/ (Ctrl+C to stop)`);
}

if (import.meta.main) {
  if (process.argv.includes('--serve')) await serveSite();
  else console.log(`Built ${await buildSite()}`);
}
