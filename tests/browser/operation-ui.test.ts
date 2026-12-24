import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { previewIndustry } from '../../src/core/industry.ts';
import { previewService } from '../../src/core/services.ts';
import { Town } from '../../src/core/town.ts';
import { fmtMoney } from '../../src/core/util.js';
import { OPERATION_LABELS as label } from '../../src/ui/operations-copy.ts';
import type { UI } from '../../src/ui/ui.js';
import { findSite, use } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; ui: UI; selectedId: number;
    renderer: { centerOn(x: number, y: number): void };
    setSpeed(index: number): void;
  };
};

test('narrow touch: compare streets, build a Cannery and Market, then cut the supply road', async () => {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Farm Road', size: 'small', style: 'island', relief: 'flat', seed: 243, mode: 'budget' });
  const area = findSite(town, 18, 8), x = area.x, y = area.y + 2;
  for (const row of [y, y + 4]) assert.ok(use(town, 'road', x, row, x + 17, row));
  assert.ok(use(town, 'apartment', x + 1, y - 1, x + 10, y - 1));
  for (const dx of [11, 13]) assert.ok(use(town, 'office', x + dx, y - 2));
  assert.ok(use(town, 'crop_farm_2', x + 15, y - 2));
  assert.ok(use(town, 'apartment', x + 17, y - 1));
  for (let i = 0; i < 2 * TICKS_PER_MONTH; i++) town.sim.step();
  const near = previewIndustry(town, BT.CANNERY, x + 10, y + 1)!;
  const far = previewIndustry(town, BT.CANNERY, x + 1, y + 1)!;
  assert.ok(near.income > far.income && near.partnerId);

  const site = await serveGame(), browser = await launch();
  try {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 320, height: 640 } });
    await context.addInitScript(([key, save, settings]) => {
      localStorage.setItem(key, save);
      localStorage.setItem(settings, JSON.stringify({ fires: false }));
    }, [SAVE_KEY, JSON.stringify(town.toSave()), SETTINGS_KEY]);
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 825);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    await page.clock.resume();
    const center = (dx: number, dy = 1) => page.evaluate(([x, y]) => {
      (window as GameWindow).tilebury.renderer.centerOn(x, y);
    }, [x + dx + 1, y + dy + 1]);
    const funds = () => page.evaluate(() => (window as GameWindow).tilebury.town.funds);
    const build = page.locator('.cat[data-group=build]'), menu = page.locator('#flyout');
    const tip = page.locator('#cursorLabel'), view = page.locator('#view');
    // On a screen this small a long card scrolls, but all of it can be read.
    const readable = () => menu.evaluate(fly => {
      const r = fly.getBoundingClientRect(), scroller = fly.querySelector('.cards')!;
      const card = fly.querySelector('.tool-card[aria-hidden=false]')!, top = card.getBoundingClientRect();
      scroller.scrollTop = scroller.scrollHeight;
      const { bottom } = card.getBoundingClientRect();
      scroller.scrollTop = 0;
      return top.left >= r.left && top.right <= r.right && top.top >= r.top && bottom <= r.bottom;
    });
    const fits = () => tip.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 &&
        r.bottom <= document.querySelector('#toolbar')!.getBoundingClientRect().top && el.clientWidth >= el.scrollWidth;
    });
    await build.tap();
    await menu.getByRole('tab', { name: 'Industry' }).tap();
    const cannery = menu.locator('[data-tool=cannery]');
    await cannery.tap();
    assert.match(await menu.locator('#card-cannery').innerText(), /Operating income.*Farm link/s);
    assert.ok(await readable());
    await cannery.tap();
    for (const [dx, quote] of [[1, far], [10, near]] as const) {
      await center(dx);
      await page.mouse.move(160, 320);
      const hint = await tip.innerText();
      assert.ok(hint.includes(`Operating income: ${fmtMoney(quote.income)}/mo`), hint);
      assert.ok(hint.includes(`Estimated crew: ${quote.crew} of ${BUILDINGS[BT.CANNERY].jobs}`), hint);
      assert.ok(await fits(), hint);
    }
    assert.equal(await funds(), town.funds);
    await page.touchscreen.tap(160, 320);
    assert.ok(use(town, 'cannery', x + 10, y + 1));
    assert.equal(await funds(), town.funds);

    await build.tap();
    await menu.getByRole('tab', { name: 'Services' }).tap();
    await menu.getByRole('combobox', { name: 'Services' }).selectOption('civic');
    const market = menu.locator('[data-tool=farmers_market]');
    await market.tap();
    assert.match(await menu.locator('#card-farmers_market').innerText(), /Capacity.*road steps.*Stall rent/s);
    assert.ok(await readable());
    await market.tap();
    const hold = { pointerType: 'touch', pointerId: 41, button: 0, buttons: 1, clientX: 160, clientY: 320 };
    for (const dy of [2, 1]) {
      const quote = previewService(town, { type: BT.FARMERS_MARKET, x: x + 7, y: y + dy })!;
      assert.equal(quote.income > 0, dy === 1);
      await center(7, dy);
      await view.dispatchEvent('pointerdown', hold);
      const hint = await tip.innerText();
      assert.ok(hint.includes(label.potential) && hint.includes(`${quote.served} of ${quote.capacity}`), hint);
      assert.ok(hint.includes(`${fmtMoney(quote.income)}/mo`), hint);
      assert.ok(await fits(), hint);
      const reach = await page.evaluate(() => (window as GameWindow).tilebury.ui.placementEffect!.residents);
      assert.equal(reach, quote.reachable);
      await view.dispatchEvent('pointercancel', hold);
      assert.ok(await tip.isHidden());
      assert.equal(await funds(), town.funds);
    }
    await page.touchscreen.tap(160, 320);
    assert.ok(use(town, 'farmers_market', x + 7, y + 1));
    assert.equal(await funds(), town.funds);
    const bill = await page.evaluate(ticks => {
      const { town, ui } = (window as GameWindow).tilebury;
      const start = town.funds;
      for (let i = 0; i < ticks; i++) town.sim.step();
      ui.update();
      return { paid: town.funds - start, history: ui.cityHistory.report().months.at(-1)!, figures: town.sim.figures };
    }, TICKS_PER_MONTH);
    assert.equal(bill.paid, bill.history.income! - bill.history.upkeep!);
    assert.equal(bill.history.income, bill.figures.income);
    await page.locator('#stHappy').tap();
    const panel = page.getByRole('tabpanel'), row = panel.locator('[data-service=farmers_market]');
    assert.equal(await panel.locator('.stats-topic').count(), 6);
    assert.match(await row.innerText(), /Small Crop Farm/);
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    await row.getByRole('button').tap();
    const visit = await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      return { id: g.selectedId, first: [...g.ui.statisticsMap!.homeIds][0], op: g.town.sim.operations.get(g.selectedId)! };
    });
    assert.equal(visit.id, town.world.buildingAt(x + 7, y + 1).id);
    assert.equal(visit.first, visit.id);
    assert.ok(visit.op.income > 0);
    const inspector = page.locator('#inspector');
    assert.ok((await inspector.innerText()).includes(`${fmtMoney(visit.op.income)}/mo`));
    const cut = await page.evaluate(([sx, sy]) => {
      const g = (window as GameWindow).tilebury, { town } = g;
      const ok = town.commit({ tool: 'bulldoze', sx, sy, ex: sx, ey: sy });
      const id = town.world.buildingAt(sx - 4, sy + 1).id;
      return { ok, market: town.sim.operations.get(g.selectedId)!, cannery: town.sim.operations.get(id)!, f: town.sim.figures };
    }, [x + 14, y]);
    assert.ok(cut.ok && cut.cannery.income > 0 && !cut.cannery.bonus);
    assert.equal(cut.market.income, 0);
    assert.equal(cut.f.operatingIncome, cut.cannery.income);
    assert.equal(cut.f.food.local, bill.figures.food.local);
    const closed = await inspector.innerText();
    assert.match(closed, /Closed.*Supply farm\s+None.*Operating income\s+\$0\/mo/s);
    assert.doesNotMatch(closed, /Short of workers|Small Crop Farm/);
    await page.locator('#stFunds').tap();
    const sources = panel.getByRole('region', { name: label.income });
    assert.ok((await sources.getByRole('row', { name: /Cannery/ }).innerText()).includes(fmtMoney(cut.cannery.income)));
    assert.match(await sources.getByRole('row', { name: /Farmers Market/ }).innerText(), /\$0/);
    assert.ok((await panel.getByRole('region', { name: 'Funds over time' }).innerText()).includes(fmtMoney(bill.history.income!)));
    assert.equal(await funds(), town.funds + bill.paid);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
