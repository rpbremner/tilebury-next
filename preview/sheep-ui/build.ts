// node preview/sheep-ui/build.ts <farm art worktree>
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const here = import.meta.dirname;
const root = resolve(here, '../..');
const out = join(here, 'out');
const art = resolve(process.argv[2] ?? root, 'src/view/farms');
if (!existsSync(join(art, 'farm-sprites.ts'))) {
  throw new Error('Pass the worktree containing the farm artwork as the first argument.');
}
mkdirSync(out, { recursive: true });

// Only the preview sees this read-only import. Neither source tree needs a link or a merge.
const tsconfig = join(out, 'tsconfig.json');
const artPath = relative(out, art).split(sep).join('/');
writeFileSync(tsconfig, JSON.stringify({
  extends: '../../../tsconfig.json',
  compilerOptions: { paths: { 'farm-art/*': [`${artPath}/*`] } },
  include: ['../*.ts'],
}, null, 2));
const result = await build({
  entryPoints: [join(here, 'main.ts')], tsconfig, format: 'iife', target: 'es2022',
  bundle: true, minify: true, write: false,
});
const read = (file: string) => readFileSync(join(here, file), 'utf8');
const html = read('index.html')
  .replace('/* GAME */', () => read('../../public/css/style.css'))
  .replace('/* PREVIEW */', () => read('farms.css'))
  .replace('/* BUNDLE */', () => result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
const file = join(out, 'tilebury-farms.html');
writeFileSync(file, html);
console.log(`Wrote ${file}`);
