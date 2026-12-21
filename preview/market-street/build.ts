// node preview/market-street/build.ts. Both openings use the actual game and its normal tools.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../scripts/build.ts';
import { temporaryGuide } from '../temporary-guide.ts';
import { MUSIC_TRACKS } from '../../src/ui/audio.js';
import { findSite, marketStreet, use } from '../../tests/fast/lib/towns.ts';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { Town } from '../../src/core/town.ts';

function street() {
  const { town, west, east, x, y, to } = marketStreet();
  to(5);
  return { save: town.toSave(), x, y, west: west.id, east: east.id };
}

// A larger free-play town with older homes by the park and new construction across the road.
function neighborhood() {
  const town = new Town({ settings: { fires: false, dayNight: false } });
  town.newCity({ name: 'Orchard Park', size: 'small', mode: 'sandbox', style: 'river', relief: 'flat', seed: 16, year: 2026 });
  const { x, y } = findSite(town, 17, 15);
  function place(tool: string, a: number, b: number, c = a, d = b) {
    if (!use(town, tool, x + a, y + b, x + c, y + d)) throw new Error(`Cannot place ${tool} at ${a}, ${b}`);
  }
  const months = (m: number) => {
    for (let i = 0; i < TICKS_PER_MONTH * m; i++) town.update(SIM_STEP, 1);
  };
  for (const row of [2, 7, 12]) place('road', 0, row, 16, row);
  for (const col of [0, 8, 16]) place('road', col, 2, col, 12);
  place('police', 6, 8);
  place('fire', 9, 8);
  place('townhall', 7, 0);
  for (const offset of [0, 8]) {
    place('house', offset + 1, 3, offset + 7, 3);
    place('park', offset + 2, 4, offset + 6, 4);
    place('shop', offset + 2, 1);
    place('shop', offset + 6, 1);
    place('shop', offset + 4, 6);
    place('shop', offset + 3, 11);
    place('shop', offset + 5, 11);
  }
  place('office', 15, 0);
  months(13);
  for (const offset of [0, 8]) {
    place('house', offset + 1, 6, offset + 3, 6);
    place('house', offset + 5, 6, offset + 7, 6);
    place('park', offset + 2, 10, offset + 6, 10);
  }
  months(6);
  for (const offset of [0, 8]) place('house', offset + 1, 13, offset + 7, 13);
  months(4);
  return { save: town.toSave(), x, y };
}

const here = import.meta.dirname;
const site = join(ROOT, 'public');
const result = await build({
  entryPoints: [join(here, 'play.js')], inject: [join(here, 'memory.js')],
  bundle: true, write: false, format: 'iife', target: 'es2022', minify: true,
});
let code = temporaryGuide(result.outputFiles[0].text);
if (/\b(localStorage|sessionStorage|indexedDB)\b/.test(code)) throw new Error('A browser storage binding escaped the preview');
for (const song of MUSIC_TRACKS) {
  if (!code.includes(song.src)) throw new Error(`Missing song ${song.id}`);
  code = code.replaceAll(song.src, `data:audio/mpeg;base64,${readFileSync(join(site, song.src)).toString('base64')}`);
}
const entry = '<script type="module" src="main.js"></script>';
const css = '<link rel="stylesheet" href="css/style.css">';
const html = readFileSync(join(site, 'index.html'), 'utf8');
if (!html.includes(entry) || !html.includes(css)) throw new Error('The Tilebury entry page changed');
const openings = JSON.stringify({ street: street(), neighborhood: neighborhood() }).replaceAll('<', '\\u003c');
const output = join(here, 'out', 'tilebury-market-street.html');
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(output, html
  .replace('<title>Tilebury</title>', '<title>Tilebury | Market Street</title>')
  .replace(/<link rel="stylesheet" href="(css\/[\w-]+\.css)">/g,
    (_, path) => `<style>${readFileSync(join(site, path), 'utf8')}</style>`)
  .replace(entry, () => `${readFileSync(join(here, 'guide.html'), 'utf8')}
<script id="openings" type="application/json">${openings}</script>
<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`));
console.log(output);
