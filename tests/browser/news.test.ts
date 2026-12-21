import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Town } from '../../src/core/town.ts';
import { twoNetworkTown } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; selectedId: number; tool: string;
    setTool(tool: string): void; setSpeed(speed: number): void; saveGame(): boolean; rotate(step: number): void;
    renderer: { w: number; h: number; toWorld(x: number, y: number): { x: number; y: number } };
  };
};

test('touch news survives reopening and visits the reported tile without selecting its replacement', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, home, shop } = twoNetworkTown();
    const { street, culture, cityHistory, ...beforeV6 } = town.toSave();
    const old = { ...beforeV6, v: 2, news: { next: 3, items: [
      { id: 1, month: 0, year: town.year, text: 'City <i>report</i>' },
      { id: 2, month: 1, year: town.year, text: 'First bridge', x: 0, y: 0 },
    ] } };
    for (const b of old.world.buildings) delete b.house; // Version 2 predates House growth.
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 640 } });
    await context.addInitScript(([key, save]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, save);
    }, [SAVE_KEY, JSON.stringify(old)]);
    const first = await openGame(context, site.url, 801);
    const saved = await first.page.evaluate(([a, b]) => {
      const g = (window as GameWindow).tilebury, t = g.town;
      const house = t.world.buildings.get(a), store = t.world.buildings.get(b);
      t.fires.ignite(store);
      t.fires.ignite(house);
      t.fires.putOut(house);
      const { x, y } = store;
      return t.demolish(b) && t.commit({ tool: 'shop', sx: x, sy: y, ex: x, ey: y }) && g.saveGame();
    }, [home.id, shop.id]);
    assert.ok(saved);
    await first.page.close();

    const { page, errors } = await openGame(context, site.url, 802);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      g.rotate(1);
      g.setTool('bulldoze');
    });
    await page.clock.resume();
    const open = async () => {
      await page.locator('#btnMenu').tap();
      await page.getByRole('button', { name: /^News/ }).tap();
    };
    const list = page.locator('.news-list');
    const jump = async (text: string) => {
      await list.locator('li').filter({ hasText: text }).getByRole('button', { name: 'Show on map' }).tap();
      assert.ok(await list.isHidden());
      return page.evaluate(() => {
        const g = (window as GameWindow).tilebury, r = g.renderer;
        const p = r.toWorld(r.w / 2, r.h / 2);
        return [Math.floor(p.x), Math.floor(p.y), g.selectedId, g.tool];
      });
    };
    await open();
    assert.equal(await list.locator('li').count(), 5);
    assert.match(await list.locator('li').first().innerText(), /House fire put out/);
    assert.match(await list.locator('li').last().innerText(), /City <i>report<\/i>/);
    assert.equal(await list.locator('li').last().getByRole('button').count(), 0);
    assert.ok(await list.evaluate(el => el.scrollWidth === el.clientWidth));
    assert.deepEqual(await jump('House fire put out'), [home.x, home.y, home.id, 'inspect']);
    await open();
    assert.equal(await list.getByText('New', { exact: true }).count(), 0);
    assert.deepEqual(await jump('Shop on fire'), [shop.x, shop.y, 0, 'inspect']);
    await open();
    assert.deepEqual(await jump('First bridge'), [0, 0, 0, 'inspect']);
    assert.deepEqual([...first.errors, ...errors], []);
  } finally {
    await browser.close();
    await site.close();
  }
});
