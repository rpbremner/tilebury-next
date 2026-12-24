// Pictures of the district art for review, painted by the game's own code in the installed Edge,
// headless, so that several people can take them at once without sharing a browser.
//   node preview/districts/shot.ts --out <folder> [--keys clinic,library] [--bucket 96]
// For each building it writes <key>.png: its four views by day, then its busy, closed and event
// looks, its night with and without staff, its other variants and its toolbar icon. The last row
// shows it at the size it has on screen at normal zoom, where a tile is 40 pixels wide.
//   --stages     instead, <key>-looks.png: every look by day and at night, for each variant
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  out: { type: 'string' }, keys: { type: 'string' }, bucket: { type: 'string', default: '96' }, stages: { type: 'boolean', default: false },
} });
const out = resolve(values.out ?? join(import.meta.dirname, 'out'));
mkdirSync(out, { recursive: true });

const page = `
import { DISTRICT_ART, DISTRICT_KEYS, STAGE, districtIcon, districtSprite } from './src/view/districts/index.ts';
import { LIGHT_DARK, LIGHT_LIT } from './src/core/look.ts';
window.keys = DISTRICT_KEYS;
window.draw = (key, bucket, stages) => {
  const art = DISTRICT_ART[key], canvas = document.querySelector('canvas'), rows = [];
  const label = o => [o.light === LIGHT_LIT ? 'night, staffed' : o.light === LIGHT_DARK ? 'night, empty' : 'day',
    art.stages[o.stage ?? 0], o.view ? 'view ' + o.view : '', art.variants > 1 ? 'variant ' + (o.variant ?? 0) : ''].filter(Boolean).join(' / ');
  if (stages) {
    for (let variant = 0; variant < art.variants; variant++) for (const light of [undefined, LIGHT_LIT]) {
      rows.push([0, 1, 2, 3].map(stage => ({ variant, stage, light })));
    }
  } else {
    rows.push([0, 1, 2, 3].map(view => ({ view })));
    rows.push([{ stage: STAGE.BUSY }, { stage: STAGE.CLOSED }, { stage: STAGE.EVENT }, { light: LIGHT_LIT }]);
    rows.push([{ light: LIGHT_DARK }, { stage: STAGE.EVENT, light: LIGHT_LIT }, ...Array.from({ length: art.variants - 1 }, (_, k) => ({ variant: k + 1 }))]);
  }
  const sprites = rows.map(row => row.map(o => ({ o, s: districtSprite(key, bucket, o).canvas })));
  const small = stages ? [] : [...[0, 1, 2, 3].map(view => ({ view })), { stage: STAGE.BUSY }, { stage: STAGE.EVENT }, { light: LIGHT_LIT },
    ...Array.from({ length: art.variants - 1 }, (_, k) => ({ variant: k + 1 }))].map(o => districtSprite(key, 40, o).canvas);
  const icon = districtIcon(key, 64), gap = 10, head = 34, line = 16;
  const widths = sprites.map(row => row.reduce((w, { s }) => w + s.width + gap, gap));
  const heights = sprites.map(row => Math.max(...row.map(({ s }) => s.height)) + line + gap);
  const tail = stages ? 0 : Math.max(icon.height, ...small.map(s => s.height)) + gap;
  canvas.width = Math.max(720, ...widths, small.reduce((w, s) => w + s.width + gap, icon.width + 2 * gap));
  canvas.height = head + heights.reduce((a, b) => a + b, 0) + tail;
  const g = canvas.getContext('2d');
  g.fillStyle = '#7cbf63'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#1d2a1a'; g.font = '600 15px "Segoe UI", sans-serif';
  g.fillText(art.name + ' (' + art.size + 'x' + art.size + ')', gap, 22);
  let y = head;
  sprites.forEach((row, r) => {
    let x = gap;
    for (const { o, s } of row) {
      if (o.light !== undefined) { g.fillStyle = '#33506b'; g.fillRect(x - 3, y - 3, s.width + 6, heights[r] - 4); }
      g.drawImage(s, x, y + heights[r] - line - gap - s.height);
      g.fillStyle = o.light !== undefined ? '#e8f0f8' : '#1d2a1a'; g.font = '11px "Segoe UI", sans-serif';
      g.fillText(label(o), x, y + heights[r] - gap - 2, s.width);
      x += s.width + gap;
    }
    y += heights[r];
  });
  let x = gap;
  if (!stages) {
    for (const s of small) { g.drawImage(s, x, y + tail - gap - s.height); x += s.width + gap; }
    g.fillStyle = '#2b3442'; g.fillRect(x, y + tail - gap - icon.height, icon.width, icon.height);
    g.drawImage(icon, x, y + tail - gap - icon.height);
  }
};`;
const { outputFiles } = await build({
  stdin: { contents: page, resolveDir: resolve(import.meta.dirname, '..', '..'), loader: 'ts' }, bundle: true, write: false, format: 'iife', target: 'es2022',
});

const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', headless: true });
const tab = await browser.newPage({ viewport: { width: 1600, height: 1000 } }), problems: string[] = [];
tab.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text()); });
tab.on('pageerror', e => problems.push(e.message));
await tab.setContent('<body style="margin:0"><canvas style="display:block"></canvas></body>');
await tab.addScriptTag({ content: outputFiles[0].text });
const known = await tab.evaluate(() => (window as unknown as { keys: string[] }).keys);
const keys = values.keys?.split(',') ?? known;
for (const key of keys) {
  if (!known.includes(key)) { problems.push(`no district art called ${key}`); continue; }
  await tab.evaluate(([key, bucket, stages]) => (window as unknown as { draw(k: string, b: number, s: boolean): void }).draw(key as string, bucket as number, stages as boolean),
    [key, Number(values.bucket), values.stages] as const);
  await tab.locator('canvas').screenshot({ path: join(out, `${key}${values.stages ? '-looks' : ''}.png`) });
}
await browser.close();
console.log(JSON.stringify({ out, pictures: keys.length, problems }));
if (problems.length) process.exitCode = 1;
