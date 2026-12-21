import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Town } from '../../src/core/town.ts';
import { fmtInt, fmtMoney } from '../../src/core/util.js';
import type { UI } from '../../src/ui/ui.js';
import { twoNetworkTown } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; ui: UI; tool: string; selectedId: number; speedIndex: number;
    setSpeed(index: number): void;
  };
};

test('HUD statistics use live figures and monthly history; a Residents map jump visits an affected home', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town } = twoNetworkTown();
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 710);
    page.setDefaultTimeout(5000);
    const expected = await page.evaluate(({ dt, ticks }) => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      g.town.settings.fires = false;
      for (let i = 0; i < ticks; i++) {
        g.town.update(dt, 1);
        g.ui.update();
      }
      const f = g.town.sim.figures;
      return { pop: f.pop, jobs: f.jobs, funds: g.town.funds, happy: g.town.sim.stats.happy };
    }, { dt: SIM_STEP, ticks: TICKS_PER_MONTH });
    await page.clock.resume();
    const dialog = page.getByRole('dialog', { name: 'City Statistics' });
    const panel = dialog.getByRole('tabpanel');
    const selected = () => dialog.getByRole('tab', { selected: true });
    const entries = [
      ['stPop', 'Population', fmtInt(expected.pop)], ['stJobs', 'Jobs', fmtInt(expected.jobs)],
      ['stHappy', 'Residents', `${fmtInt(expected.happy)}%`], ['stFunds', 'Finances', fmtMoney(expected.funds)],
    ];
    for (const [id, tab, reading] of entries) {
      const opener = page.locator(`#${id}`);
      assert.match(await opener.getAttribute('aria-label') ?? '', /Opens City Statistics/);
      await opener.tap();
      assert.equal(await selected().innerText(), tab);
      assert.ok(await selected().evaluate(b => b === document.activeElement));
      assert.ok((await panel.innerText()).includes(reading), tab);
      assert.doesNotMatch(await panel.innerText(), /undefined|NaN|\{\w+\}/);
      await page.keyboard.press('Escape');
      assert.ok(await opener.evaluate(b => b === document.activeElement));
    }
    await page.locator('#stHappy').focus();
    await page.keyboard.press('Space');
    assert.equal(await selected().innerText(), 'Residents');
    assert.equal(await panel.locator('.stats-topic').count(), 6);
    assert.match(await panel.innerText(), /Fires are off.*Overlapping problems.*This year/s);
    await panel.getByRole('button', { name: 'By road network' }).tap();
    assert.match(await panel.locator('#statsComparison').innerText(), /Road network 1.*Road network 2/s);
    await panel.getByRole('button', { name: 'History' }).tap();
    assert.match(await panel.locator('#statsComparison').innerText(), /Apr 2026/);
    await selected().focus();
    await page.keyboard.press('End');
    assert.equal(await selected().innerText(), 'Demand');
    await page.keyboard.press('ArrowRight');
    assert.equal(await selected().innerText(), 'Population');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.speedIndex), 0);
    await page.keyboard.press('Enter');
    await panel.locator('[data-topic="jobs"] button').tap();
    assert.ok(await dialog.isHidden());
    const visit = await page.evaluate(() => {
      const g = (window as GameWindow).tilebury, b = g.town.world.buildings.get(g.selectedId);
      return { group: b.comp, tool: g.tool, count: g.ui.statisticsMap?.homeIds.size, funds: g.town.funds };
    });
    assert.deepEqual(visit, { group: 0, tool: 'inspect', count: 14, funds: expected.funds });
    await page.locator('#stHappy').tap();
    await panel.locator('[data-topic="shops"]').getByRole('button', { name: /Homes without a working shop/ }).tap();
    assert.ok(await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      const ids = g.ui.statisticsMap!.homeIds;
      return ids.size > 0 && ids.has(g.selectedId) && [...ids].every(id => {
        const home = g.town.world.buildings.get(id);
        return home.occ > 0 && !g.town.sim.hasShopping(home);
      });
    }));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('fresh, empty and Sandbox dialogs never inherit another panel’s focus, class or label', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { page, errors } = await openGame(await browser.newContext(), site.url + '?renderer=canvas', 711);
    const dialog = page.getByRole('dialog');
    assert.doesNotMatch(await dialog.innerText(), /[Cc]lick a demand bar|Sheep Farm/);
    assert.ok(await dialog.evaluate(d => d.scrollTop === 0 && document.activeElement === d));
    await page.keyboard.press('Escape');
    await page.locator('#stFunds').dispatchEvent('click');
    assert.match(await dialog.innerText(), /Sandbox mode: unlimited funds/);
    assert.equal(await dialog.locator('.stats-table').count(), 0);
    await page.keyboard.press('Escape');
    await page.locator('#stHappy').dispatchEvent('click');
    assert.match(await dialog.innerText(), /No history yet.*No data yet.*Not applicable/s);
    await page.evaluate(() => {
      const { ui } = (window as GameWindow).tilebury;
      ui.openContentDialog('long', d => {
        d.innerHTML = '<h2>Long</h2><div style="height:1600px"></div><button class="primary">Last</button>';
      });
    });
    assert.ok(await dialog.evaluate(d => d.scrollTop === 0 && document.activeElement === d && !d.classList.contains('city-stats')
      && d.getAttribute('aria-labelledby') === d.querySelector('h2')?.id));
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#stHappy').evaluate(b => b === document.activeElement));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
