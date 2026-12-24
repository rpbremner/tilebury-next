// Launching a browser and opening the game for the browser tests and benchmarks.
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAVE_KEY, SETTINGS_KEY } from '../../../src/storage.ts';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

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
export function watch(page: Page, renderer?: { swiftShader: boolean }): string[] {
  const errors: string[] = [];
  let reportedReadback = false;
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    // Software Canvas must read the GL layer back from SwiftShader. Report that
    // specific driver diagnostic separately, never GL errors or hardware stalls.
    if (renderer?.swiftShader && m.type() === 'warning' && m.text().startsWith('[.WebGL-') &&
        m.text().includes('GL Driver Message (OpenGL, Performance,') && m.text().includes('GPU stall due to ReadPixels')) {
      if (!reportedReadback) console.info('SwiftShader: ReadPixels stall while compositing WebGL2');
      reportedReadback = true;
      return;
    }
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`console ${m.type()}: ${m.text()}`);
  });
  return errors;
}

// The game's storage keys.
export { SAVE_KEY, SETTINGS_KEY };

// Seed Math.random for the initial map choice and repeatable particles, and mute the page.
// The town draws from its own streams, seeded by the map in each scenario.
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
// The fake clock runs from when it's installed until it's paused. On a busy machine that's long
// enough to be past its start already, and it can't go back.
const CLOCK_LEAD = 60_000;

// GitHub's machines draw the interface in DejaVu Sans, which is much wider than Windows' own font and
// has broken phone layouts there twice. TILEBURY_FONT=Verdana comes close enough to find that here.
function useFont(font: string): void {
  addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = `* { font-family: ${font} !important; }`;
    document.head.append(style);
  });
}

// Opens the game in a new page with a fake clock, paused from the start: no frame runs until the
// test advances the clock with page.clock.runFor(), and each frame is exactly 16 ms. `scripts` run
// in the page first.
export async function openGame(context: BrowserContext, url: string, seed: number, scripts: Array<() => void> = []): Promise<Opened> {
  const page = await context.newPage();
  const renderer = { swiftShader: false };
  const errors = watch(page, renderer);
  await page.clock.install({ time: CLOCK_START.getTime() - CLOCK_LEAD });
  await page.clock.pauseAt(CLOCK_START);
  await page.addInitScript(prepare, { seed, key: SETTINGS_KEY });
  if (process.env.TILEBURY_FONT) await page.addInitScript(useFont, process.env.TILEBURY_FONT);
  for (const s of scripts) await page.addInitScript(s);
  await page.goto(url);
  const { clock, swiftShader } = await page.evaluate(() => {
    const game = (window as typeof window & {
      tilebury?: { clock: number; renderer: { webgl: { gl: WebGL2RenderingContext } | null } };
    }).tilebury;
    const gl = game?.renderer.webgl?.gl;
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return { clock: game?.clock ?? null, swiftShader: !!gl && !!ext && String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).includes('SwiftShader') };
  });
  renderer.swiftShader = swiftShader;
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
