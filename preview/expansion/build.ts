// node preview/expansion/build.ts. Open the printed file, press Space or tap Play.
// Menu > Choose a start switches towns. node preview/expansion/smoke.ts [--shots] checks the file.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { ROOT } from '../../scripts/build.ts';
import { BT, buildingLock } from '../../src/core/catalog.ts';
import { SIM_STEP } from '../../src/core/config.js';
import { riotHome } from '../../src/core/street.ts';
import { MUSIC_TRACKS } from '../../src/ui/audio.js';
import { alderBend } from '../../tests/fast/fixtures/alder-bend.ts';
import { factoryRow, millStreet } from '../../tests/fast/fixtures/factory-row.ts';
import { parkStreet } from '../../tests/fast/fixtures/park-street.ts';
import { firstVisit } from '../../tests/fast/fixtures/street-stories.ts';
import { Ledger, run } from '../../tests/fast/lib/towns.ts';

// Build the saves here, not in the browser. No fixture code in the game.
function openings() {
  const bend = alderBend();
  const { townHall, stadium, visit } = parkStreet();

  // The two --show dates and the below-10% sample from tests/browser/factory-row.ts.
  const { town, to } = factoryRow();
  const camera = { u: -1.2, v: 11.02, zoom: 60, rot: 0 };
  to(firstVisit.opened - 1);
  assert.equal(town.street.blocks[0].complaints, undefined);
  const row = { ...town.toSave(), camera };
  to(34);
  assert.ok(town.street.blocks[0].firstLoft && !buildingLock(BT.STREET_SCULPTURE, town));
  const lofts = { ...town.toSave(), camera: { ...camera, u: -0.25, v: 11.4 } };
  const mill = millStreet();
  run(mill, new Ledger(mill), SIM_STEP, 1, () => mill.sim.tick === 19);
  assert.ok(mill.street.riot && riotHome(mill));
  return [
    { id: 'alder-bend', label: bend.name, traffic: true, compact: { u: -0.65, v: 12.3, rot: 3, zoom: 34 },
      save: { ...bend.toSave(), camera: { u: -0.6, v: 10.7, zoom: 48, rot: 0 } } },
    { id: 'town-hall', label: 'Town Hall', traffic: true, compact: { zoom: 72 },
      save: { ...townHall, camera: { u: -1, v: 10.35, zoom: 98, rot: 0 } } },
    { id: 'stadium', label: 'Stadium at night', traffic: true, compact: { zoom: 54 },
      save: { ...stadium, camera: { u: 0.8, v: 11.25, zoom: 88, rot: 0 } } },
    { id: 'park-street', label: visit.name, traffic: true, compact: { zoom: 88 },
      save: { ...visit, camera: { u: -2.15, v: 11.55, zoom: 112, rot: 3 } } },
    { id: 'factory-row', label: town.name, compact: { zoom: 40 }, save: row },
    { id: 'lofts', label: 'Artist lofts', compact: { zoom: 44 }, save: lofts },
    { id: 'mill-street', label: mill.name, compact: { zoom: 60 },
      save: { ...mill.toSave(), camera: { u: -1.9, v: 11.2, zoom: 98, rot: 0 } } },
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
  ['Autosave, new cities and screenshots.', 'Temporary towns, new cities and screenshots.'],
  ['Autosave', 'Temporary town'],
  ['Your city saves itself in this browser. Save now in the menu saves at once.', 'Reloading or choosing another start replaces this town.'],
  ['Kept for good', 'This session'],
  ['in this browser, even in a new city. Reloading never earns a song twice, and Sandbox',
    'until you reload or switch starts, even in a new city. Sandbox'],
]) {
  assert.ok(js.includes(live), `Check the playtest wording for: ${live}`);
  js = js.replace(live, local);
}
assert.doesNotMatch(js, /\b(localStorage|sessionStorage|indexedDB|document\.cookie|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/);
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
const output = join(here, 'dist', 'tilebury-expansion.html');
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(output, html
  .replace('<title>Tilebury</title>', `<meta http-equiv="Content-Security-Policy" content="${policy}">
  <title>Tilebury | Expansion</title>
  ${theme}`)
  .replace(entry, () => `<script id="openings" type="application/json">${data}</script>
  <script>${code.replace(/<\/script/gi, '<\\/script')}</script>`));
console.log(output);
