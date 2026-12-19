// Pictures of the farm art for review, taken from the built preview in the installed Edge,
// headless, so that several people can take them at once without sharing a browser. Build the
// preview first (node preview/farms/build.ts), then:
//   node preview/farms/shot.ts --art 14 --out <folder> [--zoom 110]
// For the building with that art number (model.ts ART), it writes:
//   gallery-day-r0.png to gallery-day-r3.png   every size and look by day, in the four rotations
//   gallery-night-r0.png                       the same at night
//   town-0.png, town-1.png and so on           the 3x3 in the preview town, one per look
//   town-night.png                             its last look at night
// and for a building with animation (fx), the 3x3 in the town over a few seconds:
//   fx-day-0.png to fx-day-3.png, fx-night-0.png to fx-night-3.png
// and for one with an event (a launch), through the event by day and at night:
//   event-day-0.png and on, event-night-0.png and on (whole window, sky included)
//
// For trade items instead: node preview/farms/shot.ts --items <page 0-3> --out <folder>
//   items-day-d0.png to items-day-d3.png       the page by day, its sheep facing each way
//   items-night.png                            the page at night
//   carry-<art>.png                            each item's lead sheep coming home, close up
//   popup-<art>.png                            each item's trade pop-up
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const art = Number(arg('art', '16')), out = arg('out', join(HERE, 'out', 'shots')), zoom = Number(arg('zoom', '110'));
const itemsPage = Number(arg('items', '-1'));
mkdirSync(out, { recursive: true });

interface Hook {
  set(o: object): void; looks(): string[]; event(): void; info(): { fx: boolean; event: string | null; length: number };
  send(): void; times(): { deal: number; total: number } | null; leadAt(): [number, number] | null;
  items(): { art: number; name: string; building: string; page: number }[];
}
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const problems: string[] = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
await page.goto(pathToFileURL(join(HERE, 'out', 'sheep-farm-preview.html')).href);
await page.waitForFunction(() => 'tileburyPreview' in window);
const set = async (o: object, wait = 350) => {
  await page.evaluate((o) => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.set(o), o);
  await page.waitForTimeout(wait);
};

if (itemsPage >= 0) {
  await set({ auto: false, mode: 'items', page: itemsPage, speed: 0, night: 0 });
  for (let d = 0; d < 4; d++) {
    await set({ itemDir: d }, 500);
    await page.screenshot({ path: join(out, `items-day-d${d}.png`) });
  }
  await set({ itemDir: 1, night: 1 }, 500);
  await page.screenshot({ path: join(out, 'items-night.png') });
  const items = (await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.items())).filter((it) => it.page === itemsPage);
  await set({ mode: 'town', art: 16, stage: 2, size: 3, night: 0, zoom: 140, speed: 0, item: -1 });
  for (const it of items) {
    await set({ item: it.art }, 100);
    await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.send());
    const t = await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.times());
    if (!t) { problems.push(`no trip for ${it.name}`); continue; }
    await set({ tripTime: t.deal + (t.total - t.deal) * 0.55 }, 200);
    const lead = await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.leadAt());
    if (lead) await set({ center: lead }, 500);
    await page.screenshot({ path: join(out, `carry-${it.art}.png`), clip: { x: 640, y: 400, width: 320, height: 200 } });
    await set({ tripTime: t.total + 0.01 }, 700);
    await page.screenshot({ path: join(out, `popup-${it.art}.png`), clip: { x: 620, y: 62, width: 360, height: 150 } });
  }
  console.log(JSON.stringify({ out, items: items.map((it) => `${it.art} ${it.name}`), problems }));
  await browser.close();
  process.exit(0);
}
const town = { x: 400, y: 150, width: 800, height: 600 };

await set({ auto: false, art, mode: 'gallery', speed: 0 });
for (let rot = 0; rot < 4; rot++) {
  await set({ rot });
  await page.screenshot({ path: join(out, `gallery-day-r${rot}.png`) });
}
await set({ rot: 0, night: 1 });
await page.screenshot({ path: join(out, 'gallery-night-r0.png') });
const looks = await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.looks());
for (let stage = 0; stage < looks.length; stage++) {
  await set({ mode: 'town', night: 0, size: 3, stage, zoom, center: [4.5, 8.5] }, 500);
  await page.screenshot({ path: join(out, `town-${stage}.png`), clip: town });
}
await set({ night: 1 });
await page.screenshot({ path: join(out, 'town-night.png'), clip: town });

// Animation: the same moments every run, with the game clock paused and set by hand.
const info = await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.info());
const wide = { x: 300, y: 0, width: 1000, height: 900 };
if (info.fx) {
  for (const [light, night] of [['day', 0], ['night', 1]] as const) {
    for (let i = 0; i < 4; i++) {
      await set({ mode: 'town', night, size: 3, zoom: 90, center: [4.5, 7.6], speed: 0, clock: 20 + i * 0.4 });
      await page.screenshot({ path: join(out, `fx-${light}-${i}.png`), clip: wide });
    }
  }
}
if (info.event) {
  for (const [light, night] of [['day', 0], ['night', 1]] as const) {
    await set({ mode: 'town', night, size: 3, zoom: 70, center: [4.5, 6.4], speed: 0, clock: 60 });
    await page.evaluate(() => (window as unknown as { tileburyPreview: Hook }).tileburyPreview.event());
    const times = [0.2, 0.8, 1.6, 2.6, 4, info.length + 1.5];
    for (let i = 0; i < times.length; i++) {
      await set({ since: times[i] });
      await page.screenshot({ path: join(out, `event-${light}-${i}.png`) });
    }
  }
}
console.log(JSON.stringify({ out, looks, info, problems }));
await browser.close();
