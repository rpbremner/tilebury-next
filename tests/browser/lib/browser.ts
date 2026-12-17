// Launching a browser and opening the game for the browser tests and benchmarks.
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// The folder the game is served from.
export function siteRoot(): string {
  return process.env.TILEBURY_SITE ? resolve(process.env.TILEBURY_SITE) : REPO;
}

// Edge locally (the installed browser, with the real GPU); Playwright's own Chromium in CI, or
// whatever TILEBURY_BROWSER names ('' for Playwright's Chromium).
export async function launch(): Promise<Browser> {
  const channel = process.env.TILEBURY_BROWSER ?? (process.env.CI ? '' : 'msedge');
  return chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
}

export interface Opened {
  page: Page;
  errors: string[];
}

// Collects page errors and console errors and warnings.
export function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`console ${m.type()}: ${m.text()}`);
  });
  return errors;
}

// The game's storage keys (js/config.js).
export const SAVE_KEY = 'tilebury-next.save.v1';
export const SETTINGS_KEY = 'tilebury-next.settings.v1';

// Runs in the page before the game: a seeded Math.random, and no sound or music. Until round F6
// the sound effects draw their noise from Math.random, the stream the simulation uses, so playing
// a sound would change the simulation.
function prepare(args: { seed: number; key: string }): void {
  let a = args.seed >>> 0;
  Math.random = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    const settings = JSON.parse(localStorage.getItem(args.key) || '{}');
    localStorage.setItem(args.key, JSON.stringify({ ...settings, sound: false, music: false }));
  } catch {
    // storage unavailable
  }
}

export const CLOCK_START = new Date('2026-06-01T09:00:00Z');

// Opens the game in a new page with a fake clock, paused from the start: no frame runs until the
// test advances the clock with page.clock.runFor(), and each frame is exactly 16 ms. `scripts` run
// in the page first.
export async function openGame(context: BrowserContext, url: string, seed: number, scripts: Array<() => void> = []): Promise<Opened> {
  const page = await context.newPage();
  const errors = watch(page);
  await page.clock.install({ time: CLOCK_START });
  await page.clock.pauseAt(CLOCK_START);
  await page.addInitScript(prepare, { seed, key: SETTINGS_KEY });
  for (const s of scripts) await page.addInitScript(s);
  await page.goto(url);
  const clock = await page.evaluate(() => (window as any).tilebury ? (window as any).tilebury.clock : null);
  if (clock === null) throw new Error(`The game did not start at ${url}: ${errors.join('; ')}`);
  if (clock !== 0) throw new Error(`Frames ran before the test drove the clock (game clock ${clock})`);
  // The game times its first frame from when it started, and loading takes a few milliseconds of
  // fake time, more or less from run to run. That shifted every simulation tick by a frame now and
  // then, and runs of the same code ended with different towns. So the first frame, like every
  // other, lasts exactly 16 ms.
  await page.evaluate(() => {
    const g = (window as any).tilebury, frame = g.frame;
    let first = true;
    g.frame = function (now: number) {
      if (first) { first = false; this.last = now - 16; }
      return frame.call(this, now);
    };
  });
  return { page, errors };
}
