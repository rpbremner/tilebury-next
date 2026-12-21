// node tests/browser/factory-row.ts                small isolated smoke
// node tests/browser/factory-row.ts --show         Space starts the month before Complaints
// node tests/browser/factory-row.ts --show --lofts or --show --riot
// These are real Budget cities in disposable browser contexts, not another game build.
import assert from 'node:assert/strict';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { buildSite } from '../../scripts/build.ts';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { lookFamily, lookType, LOOK_STREET } from '../../src/core/look.ts';
import type { Town } from '../../src/core/town.ts';
import { RIOT_ROLES, ROLE, THING } from '../../src/view/street/looks.ts';
import { factoryRow, millStreet } from '../fast/fixtures/factory-row.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serve } from './lib/server.ts';

function opening(): Town {
  if (process.argv.includes('--riot')) {
    const town = millStreet();
    for (let i = 0; i < 17; i++) town.update(SIM_STEP, 1);
    return town;
  }
  const { town, to } = factoryRow();
  to(process.argv.includes('--lofts') ? 34 : 14);
  return town;
}

async function seed(context: BrowserContext, town: Town) {
  const camera = { u: -1.2, v: 11.02, zoom: 40, rot: 0 };
  await context.addInitScript(([key, settings, save]) => {
    if (localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, save);
    localStorage.setItem(settings, JSON.stringify({ music: false, sound: false, fires: false, allBuildingsUnlocked: false }));
  }, [SAVE_KEY, SETTINGS_KEY, JSON.stringify({ ...town.toSave(), camera })]);
}

// Drive ticks, not rendered frames. Inspect the game's own scene, save slot and
// actual WebGL submission (having a context alone doesn't rule out fallback).
async function sample(page: Page, tick: number, load?: unknown) {
  const result = await page.evaluate(({ tick, load, step }) => {
    const g = (window as any).tilebury, r = g.renderer;
    g.setSpeed(0);
    if (load) g.town.fromSave(load);
    while (g.sim.tick < tick) g.town.update(step, 1);
    g.appearance.update(0);
    g.ui.update();
    const gpu = r.webgl, draw = gpu?.draw;
    let submitted = false;
    if (gpu) gpu.draw = function (...args: unknown[]) { return submitted = draw.apply(this, args); };
    try {
      r.render(0);
      // The stock atlas deliberately spreads cold uploads across frames.
      for (let i = 0; gpu && !submitted && i < 16; i++) r.render(0);
    } finally {
      if (gpu) gpu.draw = draw;
    }
    const list = r.frameList;
    return { looks: Array.from(list.key.subarray(0, list.count)) as number[], gpu: !!gpu, submitted,
      tick: g.sim.tick, culture: g.town.culture, news: g.town.news.next, hud: document.querySelector('#stHappy span')?.textContent };
  }, { tick, load, step: SIM_STEP });
  assert.equal(result.tick, tick);
  assert.equal(result.submitted, result.gpu, 'WebGL2 should finish warming the street sprites');
  return { ...result, types: result.looks.filter(key => lookFamily(key) === LOOK_STREET).map(lookType) };
}

async function smoke(url: string) {
  const browser = await launch();
  try {
    for (const renderer of ['canvas', 'webgl2']) {
      const context = await browser.newContext({ viewport: { width: 880, height: 600 } });
      const { town, to } = factoryRow();
      to(14);
      await seed(context, town);
      const { page, errors } = await openGame(context, `${url}?renderer=${renderer}`, 243);
      const tick = 16 * TICKS_PER_MONTH;
      const line = await sample(page, tick);
      assert.equal(line.gpu, renderer === 'webgl2', 'the smoke needs both back ends');
      for (const k of [THING.TRUCK, THING.BILLOW, THING.LAUNDRY, ROLE.FORM]) assert.ok(line.types.includes(k), `street type ${k}`);
      assert.ok(await page.evaluate(() => {
        const game = (window as any).tilebury;
        return game.saveGame() && game.loadGame() === 'loaded';
      }));
      const again = await sample(page, tick);
      assert.deepEqual(again.types, line.types);
      assert.equal(again.news, line.news);
      const lofts = await sample(page, 34 * TICKS_PER_MONTH + 2);
      assert.ok(lofts.types.includes(ROLE.ARTIST) && lofts.culture > 0 && !lofts.types.includes(THING.TRUCK));
      const riot = await sample(page, 19, millStreet().toSave());
      assert.ok(RIOT_ROLES.some(role => riot.types.includes(role)) && riot.types.includes(THING.TRASH_FIRE));
      assert.ok(riot.hud && Number.parseInt(riot.hud) < 10);
      assert.deepEqual(errors, []);
      console.log(renderer, { line: line.types.length, lofts: lofts.types.length, riot: riot.hud, submitted: [line, again, lofts, riot].map(s => s.submitted) });
      await context.close();
    }
  } finally { await browser.close(); }
}

async function show(url: string) {
  const browser = await chromium.launch({ channel: 'msedge', headless: false });
  try {
    const context = await browser.newContext({ viewport: null });
    await seed(context, opening());
    const page = await context.newPage();
    await page.goto(url);
    await page.evaluate(() => (window as any).tilebury.setSpeed(0));
    console.log('Press Space to play. Close the window to discard the demonstration city.');
    await page.waitForEvent('close', { timeout: 0 });
  } finally { await browser.close(); }
}

const site = await serve(process.env.TILEBURY_SITE || await buildSite());
try {
  if (process.argv.includes('--show')) await show(site.url);
  else await smoke(site.url);
} finally { await site.close(); }
