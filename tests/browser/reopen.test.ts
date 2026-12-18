// A city saved one tick before December closes, reopened in the page: it shows what loading the
// same save in Node shows, with no time passing and nothing paid; then one tick closes December
// once and enters January, paying the net in Budget mode only, as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town, type TownEvent } from '../../src/core/town.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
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
