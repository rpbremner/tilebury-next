// A city saved one tick before December closes, reopened in the page: it shows what loading the
// same save in Node shows, with no time passing and nothing paid; then one tick closes December
// once and enters January, paying the net in Budget mode only, as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town, type TownEvent } from '../../src/core/town.ts';
import { BT, LAND_Z, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Renderer } from '../../src/view/render.js';
import { serveGame } from './lib/server.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { installHarness } from './lib/page-lib.ts';

const LAST = 12 * TICKS_PER_MONTH - 1;
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

// Runs in the page: a small town built with the game's tools, run without drawing to the tick
// before December closes, and saved.
function buildAndSave([mode, last, key]: [string, number, string]) {
  const g = (window as any).tilebury, h = (window as any).__harness;
  h.start();
  g.newCity({ name: 'December', size: 'small', style: 'river', relief: 'rolling', mode, seed: 4242 });
  const { x, y } = h.findSite(16, 10);
  h.use('level', x, y, x + 15, y + 9);
  for (const [tool, x0, y0, x1, y1] of [
    ['road', x, y + 1, x + 15, y + 1], ['road', x, y + 6, x + 15, y + 6], ['road', x + 1, y + 1, x + 1, y + 6],
    ['road', x + 14, y + 1, x + 14, y + 6], ['house', x + 2, y + 2, x + 9, y + 2], ['apartment', x + 2, y + 5, x + 5, y + 5],
    ['shop', x + 6, y + 5, x + 9, y + 5], ['factory', x + 10, y + 2, x + 10, y + 2], ['park', x + 2, y + 7, x + 4, y + 7],
  ] as Array<[string, number, number, number, number]>) h.use(tool, x0, y0, x1, y1);
  while (g.sim.tick < last) g.town.update(0.5, 1);
  g.saveGame();
  return localStorage.getItem(key);
}

// Runs in the page: what the reopened town shows, and its save as it is stored now.
function shown(key: string) {
  const g = (window as any).tilebury;
  return {
    save: localStorage.getItem(key),
    town: { figures: g.sim.figures, stats: g.sim.stats, funds: g.funds, month: g.month, year: g.year, tick: g.sim.tick },
  };
}

// Runs in the page: one simulation tick, and the months it closed.
function oneTick() {
  const g = (window as any).tilebury, months: unknown[] = [];
  const stop = g.town.on((e: any) => { if (e.type === 'month') months.push({ month: e.month, year: e.year, net: e.net }); });
  g.town.update(0.5, 1);
  stop();
  return { months, funds: g.funds, month: g.month, year: g.year, tick: g.sim.tick };
}

test('Vast is available on a phone and a far-bank plot survives rotation and reload in both renderers', async () => {
  const site = await serveGame(), browser = await launch();
  type WindowWithGame = typeof window & { tilebury: {
    town: Town; renderer: Renderer; setSpeed(n: number): void; saveGame(): boolean;
  } };
  try {
    for (const query of ['', '?renderer=canvas']) {
      const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true });
      const { page, errors } = await openGame(context, site.url + query, 447);
      await page.evaluate(() => (window as WindowWithGame).tilebury.setSpeed(0));
      await page.clock.resume();
      await page.keyboard.press('Escape');
      await page.locator('#btnMenu').tap();
      await page.getByRole('button', { name: 'New city\u2026' }).tap();
      const sizes = page.locator('[data-field="size"]');
      assert.equal(await sizes.locator('button').count(), 5);
      assert.ok(await sizes.evaluate(el => el.scrollWidth <= el.clientWidth));
      await sizes.getByRole('button', { name: /Vast.*160/ }).tap();
      await page.locator('[data-value="flat"]').tap();
      await page.locator('[data-value="budget"]').tap();
      await page.locator('#ncSeed').fill('243');
      await page.locator('#ncCreate').tap();
      await page.setViewportSize({ width: 1200, height: 720 });
      const result = await page.evaluate(({ type, z }) => {
        const game = (window as WindowWithGame).tilebury, { town, renderer: r } = game;
        const { world: w } = town, n = w.n, y = n - 6;
        let x = n - 4;
        while (x > 0 && w.canPlace(type, x, y)) x--;
        if (!x || !town.commit({ tool: 'crop_farm_4', sx: x, sy: y, ex: x, ey: y })) throw new Error('No far plot');
        const seen: number[] = [];
        for (let i = 0; i < 4; i++) {
          r.setZoomNow(46);
          r.centerOn(x + 2, y + 2);
          r.render(0);
          const [sx, sy] = r.toScreen(x + 1.5, y + 1.5, z);
          const p = r.toWorld(sx, sy);
          seen.push(w.buildingAt(Math.floor(p.x), Math.floor(p.y))?.type);
          r.rotate(1);
        }
        return { n, seen, gpu: !!r.webgl, saved: game.saveGame(), funds: town.funds };
      }, { type: BT.CROP_FARM_4, z: LAND_Z });
      assert.deepEqual(result.seen, Array(4).fill(BT.CROP_FARM_4));
      assert.ok(result.saved && result.n === 160 && result.gpu === !query);
      const storageState = await context.storageState();
      await context.close();
      const reopened = await browser.newContext({ storageState });
      const again = await openGame(reopened, site.url + query, 448);
      assert.deepEqual(await again.page.evaluate(() => {
        const { town } = (window as WindowWithGame).tilebury;
        return [town.world.n, town.world.buildings.size, town.sim.tick, town.funds];
      }), [160, 1, 0, result.funds]);
      assert.deepEqual([...errors, ...again.errors], []);
      await reopened.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});

test('a city saved a tick before December closes reopens as it was, and its next tick closes December once', async (t) => {
  const site = await serveGame(), browser = await launch();
  try {
    for (const mode of ['budget', 'sandbox']) {
      await t.test(mode, async () => {
        const context = await browser.newContext();
        const first = await openGame(context, site.url, 4001, [installHarness]);
        const save = await first.page.evaluate(buildAndSave, [mode, LAST, SAVE_KEY] as [string, number, string]);
        assert.ok(save, 'saved');
        await first.page.close();

        // Reopened, paused: the same figures as in Node, the save untouched, no time and no payment.
        const { page, errors } = await openGame(context, site.url, 4002);
        const reopened = await page.evaluate(shown, SAVE_KEY);
        const saved = JSON.parse(save), town = new Town();
        town.fromSave(saved);
        assert.equal(reopened.save, save);
        assert.deepEqual(plain(reopened.town), plain({
          figures: town.sim.figures, stats: town.sim.stats, funds: town.funds, month: town.month, year: town.year, tick: town.sim.tick,
        }));
        assert.deepEqual([reopened.town.tick, reopened.town.month, reopened.town.funds], [LAST, 11, saved.funds]);

        // One tick closes December once and enters January, in the page as in Node.
        const heard: unknown[] = [];
        town.on((e: TownEvent) => { if (e.type === 'month') heard.push({ month: e.month, year: e.year, net: e.net }); });
        town.update(0.5, 1);
        const after = await page.evaluate(oneTick);
        assert.deepEqual(after.months, heard);
        const [closed] = heard as Array<{ net: number }>;
        assert.deepEqual(after, {
          months: [{ month: 0, year: saved.year + 1, net: closed.net }],
          funds: mode === 'budget' ? saved.funds + closed.net : 0, month: 0, year: saved.year + 1, tick: LAST + 1,
        });
        assert.notEqual(closed.net, 0);
        assert.deepEqual([...first.errors, ...errors], []);
        await context.close();
      });
    }
  } finally {
    await browser.close();
    await site.close();
  }
});
