// Characterization: runs the scripted towns in the real game with a fixed clock and seeded random
// numbers, and records what came out: digests of the game's state at checkpoints, the rules that
// must always hold, and pictures of the town by day, at dusk and at night in all four rotations.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { type Page } from 'playwright';
import { launch, openGame, watch, REPO, SAVE_KEY } from './browser.ts';
import { installHarness, diffPngs } from './page-lib.ts';

export const GOLDEN_FILE = join(REPO, 'tests', 'browser', 'golden', 'digests.json');
export const SCREENS_DIR = join(REPO, '.golden', 'screens');
const VIEW = { width: 1280, height: 800 };

export type Digest = Record<string, unknown> & { info: Record<string, number> };
export type Digests = Record<string, Record<string, Digest>>;

export interface Run {
  digests: Digests;
  screens: Map<string, Buffer>;
  errors: string[];
  problems: string[];
  logs: Record<string, unknown>;
  // The budget town as the page showed it on reopening, with the save it loaded.
  reopened?: { save: string | null; shown: Record<string, unknown> };
}

const LIGHTS: Array<[string, number]> = [['day', 0.5], ['dusk', 0.25], ['night', 0.05]];

// A sample of the game's top-level names. As ES modules they stay out of the page's global scope;
// as classic scripts they were all in it.
const GAME_NAMES = ['BUILDINGS', 'SAVE_KEY', 'World', 'Game', 'Renderer', 'Sim', 'Cars', 'Fires', 'UI', 'mulberry32', 'planRoadGrades', 'buildingSprite'];

export async function characterize(site: string, opts: { screens: boolean }): Promise<Run> {
  // The reference images are Canvas. The default renderer is compared to Canvas on the same frames.
  const url = site + '?renderer=canvas';
  const run: Run = { digests: {}, screens: new Map(), errors: [], problems: [], logs: {} };
  const browser = await launch();
  const checkpoint = async (page: Page, scenario: string, name: string) => {
    const [d, problems] = await page.evaluate(() => [(window as any).__harness.digest(), (window as any).__harness.invariants()]);
    (run.digests[scenario] ??= {})[name] = d as Digest;
    for (const p of problems as string[]) run.problems.push(`${scenario}/${name}: ${p}`);
  };
  try {
    // A town on a budget: built, run for a minute at top speed, saved, reopened, run again.
    let context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
    let { page, errors } = await openGame(context, url, 1001, [installHarness]);
    const leaked = await page.evaluate(`[${GAME_NAMES.map((n) => `typeof ${n} !== 'undefined' && '${n}'`).join(', ')}].filter(Boolean)`) as string[];
    for (const n of leaked) run.problems.push(`the game's name ${n} is in the page's global scope`);
    await page.evaluate(() => (window as any).__harness.start());
    run.logs.budget = await page.evaluate(() => (window as any).__harness.budgetTown());
    await checkpoint(page, 'budget', 'built');
    await page.evaluate(() => (window as any).tilebury.setSpeed(3));
    await page.clock.runFor(60_000);
    await checkpoint(page, 'budget', 'ran');
    await page.evaluate(() => (window as any).tilebury.saveGame());
    run.errors.push(...errors.map((e) => `budget: ${e}`));
    await page.close();
    ({ page, errors } = await openGame(context, url, 1002, [installHarness]));
    await checkpoint(page, 'budget', 'reopened');
    run.reopened = await page.evaluate((key) => {
      const g = (window as any).tilebury;
      return {
        save: localStorage.getItem(key),
        shown: { figures: g.sim.figures, stats: g.sim.stats, funds: g.funds, month: g.month, year: g.year, tick: g.sim.tick },
      };
    }, SAVE_KEY);
    await page.evaluate(() => (window as any).tilebury.setSpeed(3));
    await page.clock.runFor(20_000);
    await checkpoint(page, 'budget', 'ran-after-reopening');
    run.errors.push(...errors.map((e) => `budget, reopened: ${e}`));
    await context.close();

    // A bigger sandbox town with every building type, run for 90 seconds at top speed.
    context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
    ({ page, errors } = await openGame(context, url, 2001, [installHarness]));
    await page.evaluate(() => (window as any).__harness.start());
    const sandbox = await page.evaluate(() => (window as any).__harness.sandboxTown());
    run.logs.sandbox = sandbox;
    await checkpoint(page, 'sandbox', 'built');
    await page.evaluate(() => (window as any).tilebury.setSpeed(3));
    await page.clock.runFor(90_000);
    await checkpoint(page, 'sandbox', 'ran');

    // The views for the pictures: day, dusk and night in four rotations, and a data view. They run
    // in every mode, so the last checkpoint is the same whether or not pictures are captured (CI
    // doesn't capture them: they are compared locally, on a real GPU).
    const [sx, sy] = sandbox.site as [number, number];
    const FRAME_MS = 16;
    const VIEW_MS = 500;
    let viewCount = 0;
    let advancedMs = 0;
    const view = async (name: string, timeOfDay: number, overlay: string) => {
      await page.evaluate(([cx, cy, t, o]) => (window as any).__harness.frameView(cx, cy, t, o), [sx + 17, sy + 13, timeOfDay, overlay] as const);
      // Round cumulative time down to whole animation frames.
      // This preserves the baseline cadence of 31, 31, 31, 32 frames
      // without depending on Playwright's initial clock offset.
      viewCount++;
      const targetMs = Math.floor(viewCount * VIEW_MS / FRAME_MS) * FRAME_MS;
      await page.clock.runFor(targetMs - advancedMs);
      advancedMs = targetMs;
      if (!opts.screens) return;
      const data = await page.evaluate(() => (window as any).__harness.capture());
      run.screens.set(name, Buffer.from(String(data).split(',')[1], 'base64'));
    };
    for (const [light, t] of LIGHTS) {
      for (let rot = 0; rot < 4; rot++) {
        await view(`${light}-r${rot}`, t, 'none');
        await page.evaluate(() => (window as any).tilebury.rotate(1));
      }
    }
    await view('traffic-view', 0.5, 'traffic');
    await checkpoint(page, 'sandbox', 'after-views');
    run.errors.push(...errors.map((e) => `sandbox: ${e}`));
    await context.close();
  } finally {
    await browser.close();
  }
  return run;
}

// Differences between golden digests and a run, as readable lines.
export function compareDigests(golden: Digests, got: Digests): string[] {
  const out: string[] = [];
  for (const scenario of new Set([...Object.keys(golden), ...Object.keys(got)])) {
    for (const name of new Set([...Object.keys(golden[scenario] ?? {}), ...Object.keys(got[scenario] ?? {})])) {
      const a = golden[scenario]?.[name], b = got[scenario]?.[name];
      if (!a || !b) { out.push(`${scenario}/${name}: ${a ? 'missing from this run' : 'not in the golden file'}`); continue; }
      const parts = Object.keys(a).filter((k) => k !== 'info' && a[k] !== b[k]);
      if (!parts.length) continue;
      const info = Object.keys(a.info).filter((k) => a.info[k] !== b.info?.[k]).map((k) => `${k} ${a.info[k]} -> ${b.info?.[k]}`);
      out.push(`${scenario}/${name}: ${parts.join(', ')} differ${info.length ? ` (${info.join(', ')})` : ''}`);
    }
  }
  return out;
}

export async function readGolden(): Promise<Digests> {
  return JSON.parse(await readFile(GOLDEN_FILE, 'utf8'));
}

export async function writeGolden(d: Digests): Promise<void> {
  await writeFile(GOLDEN_FILE, JSON.stringify(d, null, 2) + '\n');
}

export async function writeScreens(screens: Map<string, Buffer>): Promise<void> {
  await mkdir(SCREENS_DIR, { recursive: true });
  for (const [name, png] of screens) await writeFile(join(SCREENS_DIR, `${name}.png`), png);
}

// The GPU can anti-alias an edge slightly differently from one run to the next (seen: 4 pixels off
// by up to 5 of 255 in a night picture), so a picture matches when at most this many pixels differ,
// each by at most this much. A real change, such as a sprite missing or moved, differs in hundreds.
export const PICTURE_TOLERANCE = { pixels: 50, delta: 48 };

// Compares pictures with the baseline in .golden/screens: a line per picture that differs, marked
// when it is beyond the tolerance. Returns null when there is no baseline.
export async function compareScreens(screens: Map<string, Buffer>): Promise<Array<{ line: string; fail: boolean }> | null> {
  const files = await readdir(SCREENS_DIR).catch(() => null);
  if (!files) return null;
  const browser = await launch();
  const out: Array<{ line: string; fail: boolean }> = [];
  try {
    const page = await browser.newPage();
    const errors = watch(page);
    for (const [name, png] of screens) {
      if (!files.includes(`${name}.png`)) { out.push({ line: `${name}: no baseline picture`, fail: true }); continue; }
      const base = await readFile(join(SCREENS_DIR, `${name}.png`));
      const d = await page.evaluate(diffPngs, [base.toString('base64'), png.toString('base64')] as [string, string]);
      if (d.size) out.push({ line: `${name}: size ${d.size}`, fail: true });
      else if (d.pixels) {
        const fail = d.pixels > PICTURE_TOLERANCE.pixels || d.max > PICTURE_TOLERANCE.delta;
        out.push({ line: `${name}: ${d.pixels} pixels differ, by up to ${d.max}, within ${JSON.stringify(d.box)}`, fail });
      }
    }
    for (const e of errors) out.push({ line: e, fail: true });
  } finally {
    await browser.close();
  }
  return out;
}
