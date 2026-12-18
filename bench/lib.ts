// Shared by the benchmarks: a developed city, built straight into the map, in the real game with
// real time and the real GPU. Uses only window.tilebury, so it keeps working as the code changes.
import { type Browser, type Page } from 'playwright';
import { launch, watch, SETTINGS_KEY } from '../tests/browser/lib/browser.ts';

export const VIEW = { width: 1664, height: 1000, dpr: 1.5 };

// Building types by id (src/core/config.js BT): footprint and residents or jobs.
const TYPES: Record<number, [number, number]> = {
  1: [1, 6], 2: [1, 60], 3: [1, 8], 4: [2, 120], 5: [2, 80], 6: [1, 0],
  7: [2, 20], 8: [2, 20], 9: [2, 20], 10: [3, 360], 11: [3, 240], 12: [4, 60],
};

export interface City {
  n: number;
  buildings: number;
  roads: number;
  trees: number;
}

// Runs in the page: a road grid over the whole map and buildings scattered along it, full of
// residents and staff. Fires are off so that runs stay comparable.
function buildCity(args: { size: string; types: Record<number, [number, number]> }): City {
  const g = (window as any).tilebury, T = args.types;
  g.newCity({ name: 'Bench', size: args.size, style: 'river', relief: 'rolling', mode: 'sandbox', seed: 31337 });
  const w = g.world, n = w.n;
  let a = 5;
  const rnd = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const WATER = 2;
  for (let y = 3; y < n - 3; y += 5) for (let x = 2; x < n - 2; x++) if (w.terrain[y * n + x] !== WATER && !w.bld[y * n + x]) w.addRoad(x, y);
  for (let x = 3; x < n - 3; x += 7) for (let y = 3; y < n - 3; y++) if (w.terrain[y * n + x] !== WATER && !w.bld[y * n + x]) w.addRoad(x, y);
  const place = (t: number) => {
    const [s, occ] = T[t];
    for (let k = 0; k < 400; k++) {
      const x = 1 + Math.floor(rnd() * (n - s - 2)), y = 1 + Math.floor(rnd() * (n - s - 2));
      if (w.canPlace(t, x, y) === null && w.hasRoadAccess({ x, y, size: s })) { w.addBuilding(t, x, y, Math.floor(rnd() * 8), occ); return; }
    }
  };
  for (const t of [7, 8, 8, 8, 9, 9, 9, 12, 11, 11, 10, 10, 10]) place(t);
  const mix = [1, 1, 1, 2, 2, 3, 4, 5, 6];
  const tries = args.size === 'large' ? 3200 : 1400;
  for (let k = 0; k < tries; k++) place(mix[k % mix.length]);
  g.afterChange();
  g.settings.fires = false;
  g.setSpeed(3);
  let trees = 0;
  for (let i = 0; i < w.deco.length; i++) if (w.deco[i] >= 1 && w.deco[i] <= 32) trees++;
  return { n, buildings: w.buildings.size, roads: w.road.reduce((s: number, v: number) => s + v, 0), trees };
}

export interface Bench {
  browser: Browser;
  page: Page;
  errors: string[];
  city: City;
}

export async function openBench(url: string, size: string): Promise<Bench> {
  const browser = await launch();
  const context = await browser.newContext({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: VIEW.dpr });
  const page = await context.newPage();
  const errors = watch(page);
  await page.addInitScript((key) => {
    try { localStorage.setItem(key, JSON.stringify({ sound: false, music: false })); } catch { /* none */ }
  }, SETTINGS_KEY);
  await page.goto(url);
  await page.waitForTimeout(500);
  await page.evaluate(() => { const g = (window as any).tilebury; if (g.modalOpen) g.ui.closeModal(); });
  const city = await page.evaluate(buildCity, { size, types: TYPES });
  return { browser, page, errors, city };
}

// Sets the view: zoom 'default' (as a new city starts), 'fit' (whole map) or tile size in pixels;
// the time of day as a night factor from 0 (day) to 1 (night); and a data view.
export function setView(page: Page, o: { zoom: string | number; night: number; overlay?: string }) {
  return page.evaluate((o) => {
    const g = (window as any).tilebury, r = g.renderer, n = g.world.n;
    g.nightFactor = () => o.night;
    if (o.zoom === 'fit') r.setZoomNow(r.fitZoom());
    else if (o.zoom === 'default') r.setZoomNow(Math.min(56, Math.max(22, r.fitZoom() * 1.7)));
    else r.setZoomNow(o.zoom);
    r.centerOn(n / 2, n / 2);
    g.setOverlay(o.overlay || 'none');
  }, o);
}
