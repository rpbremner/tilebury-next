import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtMoney } from '../../src/core/util.js';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { launch, openGame } from './lib/browser.ts';
import { installHarness } from './lib/page-lib.ts';
import { serveGame } from './lib/server.ts';

test('Undo cancels a drag, refreshes the paused forecast and keeps the money earned since placement', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { page, errors } = await openGame(await browser.newContext(), site.url, 951, [installHarness]);
    const before = await page.evaluate((ticks) => {
      const g = (window as any).tilebury, h = (window as any).__harness;
      h.start();
      g.newCity({ name: 'History', size: 'small', style: 'river', relief: 'flat', mode: 'budget', seed: 4242 });
      g.setSpeed(0);
      const { x, y } = h.findSite(8, 3);
      h.use('road', x, y + 1, x + 7, y + 1);
      const start = g.funds;
      h.use('apartment', x, y);
      const paid = start - g.funds;
      while (g.sim.tick < ticks) g.town.update(0.5, 1);
      g.setTool('road');
      const p = { x: x + 0.5, y: y + 2.5 };
      g.setHover(p, { x: 150, y: 150 });
      g.beginDrag(p);
      return { start, paid, funds: g.funds, home: g.town.toSave().world.buildings[0] };
    }, 2 * TICKS_PER_MONTH);
    assert.ok(before.home.occ > 0 && before.funds > before.start - before.paid);
    await page.keyboard.press('Control+z');
    const undone = await page.evaluate(() => {
      const g = (window as any).tilebury;
      return { drag: g.drag, count: g.world.buildings.size, tick: g.sim.tick, upkeep: g.sim.stats.upkeep };
    });
    assert.equal(undone.drag, null);
    assert.equal(undone.count, 0);
    assert.equal(undone.tick, 2 * TICKS_PER_MONTH);
    assert.ok(await page.locator('#cursorLabel').isHidden());
    assert.equal(await page.locator('#stFunds span').first().textContent(), fmtMoney(before.funds + before.paid));
    assert.equal(await page.locator('#stNet').textContent(), `${fmtMoney(-undone.upkeep)}/mo`);
    assert.ok(await page.locator('#btnRedo').isEnabled());
    await page.locator('#btnRedo').dispatchEvent('click');
    assert.deepEqual(await page.evaluate((id: number) => {
      const g = (window as any).tilebury;
      g.setTool('inspect');
      g.select(id);
      return g.town.toSave().world.buildings;
    }, before.home.id), [before.home]);
    await page.keyboard.press('Delete');
    assert.equal(await page.evaluate(() => (window as any).tilebury.selectedId), 0);
    await page.locator('#btnUndo').dispatchEvent('click');
    assert.deepEqual(await page.evaluate(() => (window as any).tilebury.town.toSave().world.buildings), [before.home]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
