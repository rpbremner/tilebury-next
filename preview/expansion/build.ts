// node preview/expansion/build.ts. Open the printed file, press Space or pick another start in Menu.
// node preview/expansion/smoke.ts checks the same file on desktop and phone.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { ROOT } from '../../scripts/build.ts';
import { SIM_STEP } from '../../src/core/config.js';
import { riotHome } from '../../src/core/street.ts';
import { MUSIC_TRACKS } from '../../src/ui/audio.js';
import { factoryRow, millStreet } from '../../tests/fast/fixtures/factory-row.ts';
import { firstVisit } from '../../tests/fast/fixtures/street-stories.ts';
import { Ledger, run } from '../../tests/fast/lib/towns.ts';

// Build the saves here, not in the browser. Use the two --show dates and the
// below-10% sample from tests/browser/factory-row.ts (tick 17 is still above it).
function openings() {
  const { town, to } = factoryRow();
  const camera = { u: -1.2, v: 11.02, zoom: 40, rot: 0 };
  to(firstVisit.opened - 1);
  assert.equal(town.street.blocks[0].complaints, undefined);
  const row = { ...town.toSave(), camera };
  to(34);
  assert.ok(town.street.blocks[0].firstLoft && town.culture > 0);
  const lofts = { ...town.toSave(), camera: { ...camera, u: -0.25, v: 11.4 } };
  const mill = millStreet();
  run(mill, new Ledger(mill), SIM_STEP, 1, () => mill.sim.tick === 19);
  assert.ok(mill.street.riot && riotHome(mill));
  return [
    { id: 'factory-row', label: town.name, save: row },
    { id: 'lofts', label: 'Artist lofts', save: lofts },
    { id: 'mill-street', label: mill.name, save: { ...mill.toSave(), camera: { ...camera, u: -1.9, v: 11.55 } } },
  ];
}

const here = import.meta.dirname;
const site = join(ROOT, 'public');
const result = await build({
  entryPoints: [join(here, 'play.js')], inject: [join(here, 'memory.js')],
  bundle: true, write: false, format: 'iife', target: 'es2022', minify: true,
});
// The live Help pages promise persistence. Only this copy starts fresh on reload.
let js = result.outputFiles[0].text;
for (const [live, local] of [
  ['Your city saves itself in this browser. Save now in the menu saves at once.', 'Temporary town. Reload to start over.'],
  ['Kept for good', 'This session'],
  ['in this browser, even in a new city. Reloading never earns a song twice, and Sandbox',
    'until you reload, even in a new city. Sandbox'],
]) {
  assert.ok(js.includes(live), `Check the playtest wording for: ${live}`);
  js = js.replace(live, local);
}
assert.doesNotMatch(js, /\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/);
const songs = new Set(MUSIC_TRACKS.map(track => track.src));
assert.equal(songs.size, 15);
const code = js.replace(/music\/[\w-]+\.mp3/g, src => {
  assert.ok(songs.delete(src), `Unexpected song: ${src}`);
  return `data:audio/mpeg;base64,${readFileSync(join(site, src)).toString('base64')}`;
});
assert.equal(songs.size, 0, `Missing recordings: ${[...songs].join(', ')}`);

const entry = '<script type="module" src="main.js"></script>';
const html = readFileSync(join(site, 'index.html'), 'utf8').replace(
  /<link rel="stylesheet" href="(css\/[\w-]+\.css)">/g,
  (_, path) => `<style>${readFileSync(join(site, path), 'utf8')}</style>`);
assert.ok(html.includes(entry) && html.includes('<title>Tilebury</title>'), 'The Tilebury entry page changed');
assert.doesNotMatch(html, /<link rel="stylesheet"|@import\b|url\((?!\s*['"]?data:)/i);

// Reuse the exact theme preamble, not Market Street's walkthrough or its game styling.
const guide = readFileSync(join(here, '..', 'market-street', 'guide.html'), 'utf8');
const end = guide.indexOf('#walk {');
assert.ok(end > 0, 'The Market Street preview theme changed');
const theme = `${guide.slice(0, end)}</style>`;
const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:";
const data = JSON.stringify(openings()).replaceAll('<', String.raw`\u003c`);
const output = join(here, 'dist', 'tilebury-factory-row.html');
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(output, html
  .replace('<title>Tilebury</title>', `<meta http-equiv="Content-Security-Policy" content="${policy}">
  <title>Tilebury | Factory Row</title>
  ${theme}`)
  .replace(entry, () => `<script id="openings" type="application/json">${data}</script>
  <script>${code.replace(/<\/script/gi, '<\\/script')}</script>`));
console.log(output);
