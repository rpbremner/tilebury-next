// Headless Edge screenshot runner for the House progression preview (3.4).
// Build first: node preview/houses/build.ts
// Then run:    node preview/houses/shot.ts [--out <folder>]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const outIdx = process.argv.indexOf('--out');
const out = outIdx >= 0 && process.argv[outIdx + 1] ? process.argv[outIdx + 1] : join(HERE, 'out', 'shots');
mkdirSync(out, { recursive: true });

interface PreviewHook {
  set(o: object): void;
  counts(): { buildings: number; houses: number };
}

const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
const problems: string[] = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

await page.goto(pathToFileURL(join(HERE, 'out', 'house-progression-preview.html')).href);
await page.waitForFunction(() => 'tileburyHousePreview' in window);

const set = async (o: object, wait = 220) => {
  await page.evaluate((arg) => (window as unknown as { tileburyHousePreview: PreviewHook }).tileburyHousePreview.set(arg), o);
  await page.waitForTimeout(wait);
};

// 1. Mixed neighborhood at normal gameplay zoom (40 px/tile): daylight, dusk and nighttime.
await set({ mode: 'town', preset: 'mixed', rot: 0, zoom: 40, night: 0, showGeom: false, selectTile: [13, 9] });
await page.screenshot({ path: join(out, '01-neighborhood-mixed-day-z40.png') });

await set({ night: 0.5 });
await page.screenshot({ path: join(out, '02-neighborhood-mixed-dusk-z40.png') });

await set({ night: 1.0 });
await page.screenshot({ path: join(out, '03-neighborhood-mixed-night-z40.png') });

// 2. Mixed neighborhood in all four rotations (r0..r3) at normal gameplay zoom (40 px/tile).
for (let rot = 0; rot < 4; rot++) {
  await set({ night: 0, zoom: 40, rot, center: [11.8, 10.6] });
  await page.screenshot({ path: join(out, `04-neighborhood-rot-${rot}.png`), clip: { x: 310, y: 75, width: 980, height: 850 } });
}

// 3. Classic (0-5) and Expanded (6-11) lineage galleries showing L1 -> L2 -> L3 side-by-side.
await set({ mode: 'lineages', lineageFilter: 'classic', rot: 0, zoom: 76, night: 0, center: [9.0, 10.2], selectTile: [-1, -1] });
await page.screenshot({ path: join(out, '05-lineages-classic-0-5-day.png'), clip: { x: 290, y: 55, width: 1040, height: 890 } });

await set({ lineageFilter: 'expanded', night: 0, center: [9.0, 10.2] });
await page.screenshot({ path: join(out, '06-lineages-expanded-6-11-day.png'), clip: { x: 290, y: 55, width: 1040, height: 890 } });

await set({ lineageFilter: 'classic', night: 1.0, center: [9.0, 10.2] });
await page.screenshot({ path: join(out, '07-lineages-classic-0-5-night.png'), clip: { x: 290, y: 55, width: 1040, height: 890 } });

// 4. Selection, shadow & massing geometry verification at close zoom (110 px/tile).
await set({ mode: 'town', preset: 'mixed', rot: 0, night: 0, zoom: 110, showGeom: true, center: [13.5, 10.2], selectTile: [14, 9] });
await page.screenshot({ path: join(out, '08-selection-and-shadow-geometry.png'), clip: { x: 290, y: 70, width: 1040, height: 860 } });

// 5. Shared 3.4 West vs East two-House progression example.
await set({ mode: 'town', preset: 'example', rot: 0, night: 0, zoom: 64, showGeom: false, wave: 1, center: [10.5, 9.8] });
await page.screenshot({ path: join(out, '09-shared-example-west-grows-east-waits.png'), clip: { x: 290, y: 120, width: 1040, height: 760 } });

// 6. Four-way orientation check (all 4 road facings x L1/L2/L3).
await set({ mode: 'rotations', rotVariant: 3, rot: 0, night: 0, zoom: 76, showGeom: false, center: [9.5, 7.5], selectTile: [7, 4] });
await page.screenshot({ path: join(out, '10-four-way-facings-day.png'), clip: { x: 290, y: 70, width: 1040, height: 860 } });

const counts = await page.evaluate(() => (window as unknown as { tileburyHousePreview: PreviewHook }).tileburyHousePreview.counts());
console.log(JSON.stringify({ out, counts, problems }));
await browser.close();
if (problems.length) process.exit(1);
