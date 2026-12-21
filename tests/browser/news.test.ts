import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { neighborhoodAt } from '../../src/core/neighborhoods.ts';
import { NEWS_LIMIT, type NewsItem } from '../../src/core/news.ts';
import { checkSave } from '../../src/core/saves.ts';
import { surfaceZ } from '../../src/core/terrain.js';
import type { Town } from '../../src/core/town.ts';
import { NEWS_UI, reportCopy, type ChannelId, type NewsSubject } from '../../src/ui/news-copy.ts';
import type { Renderer } from '../../src/view/render.js';
import { factoryRow, millStreet } from '../fast/fixtures/factory-row.ts';
import { farm, newsEvent } from '../fast/fixtures/sheep-trade.ts';
import { streetStarts } from '../fast/fixtures/street-stories.ts';
import { twoNetworkTown } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; selectedId: number; tool: string; speedIndex: number; renderer: Renderer;
    setTool(tool: string): void; setSpeed(speed: number): void; saveGame(): boolean; rotate(step: number): void;
    loadGame(): string; jumpToNews(item: NewsItem): void; update(dt: number): void;
  };
};

const camera = (page: Page) => page.evaluate(() => {
  const { camU, camV, zoom, rot } = (window as GameWindow).tilebury.renderer;
  return { camU, camV, zoom, rot };
});

async function landing(page: Page, x: number, y: number, z: number, id: number) {
  const state = await page.evaluate(({ x, y, z }) => {
    const g = (window as GameWindow).tilebury, r = g.renderer;
    const [sx, sy] = r.toScreen(x, y, z);
    const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const panel = rect('#inspector'), bar = rect('.news-bar'), dock = rect('#newsDock');
    const back = rect('.news-return');
    return {
      selection: g.selectedId, tool: g.tool, map: document.elementFromPoint(sx, sy)?.id,
      clear: !panel.width || panel.left >= dock.right || panel.top >= bar.bottom,
      aboveTools: Math.max(panel.bottom, dock.bottom) <= rect('#toolbar').top,
      reachable: !!document.elementFromPoint(back.x + back.width / 2, back.y + back.height / 2)?.closest('.news-return'),
    };
  }, { x, y, z });
  assert.deepEqual(state, { selection: id, tool: 'inspect', map: 'view', clear: true, aboveTools: true, reachable: true });
}

async function checkStory(page: Page, city: string, subject: NewsSubject, channel: ChannelId) {
  const report = (id: ChannelId) => reportCopy(subject, id, { city }, '');
  const expected = report(channel);
  assert.equal(await page.locator('.news-headline').textContent(), expected.headline);
  assert.equal(await page.locator('.news-desk').textContent(), expected.desk);
  assert.ok(!(await page.locator('#newsDock').innerText()).includes(report(channel === 3 ? 6 : 3).headline));
}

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
    const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 360, height: 640 } });
    await context.addInitScript(([key, save]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, save);
    }, [SAVE_KEY, JSON.stringify(old)]);
    const url = site.url + '?renderer=canvas';
    const first = await openGame(context, url, 801);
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
    assert.equal(await first.page.locator('#toasts .toast').count(), 0, 'the reports have one home');
    await first.page.close();

    const { page, errors } = await openGame(context, url, 802);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      g.rotate(1);
      g.renderer.setZoomNow(16);
      g.setTool('bulldoze');
    });
    await page.clock.resume();
    const before = await camera(page);
    const dock = page.locator('#newsDock'), list = dock.locator('.news-feed');
    const back = dock.locator('.news-return');
    const open = async () => {
      await dock.locator('.news-open').tap();
      assert.equal(await dock.getAttribute('data-stage'), 'chyron');
      await dock.locator('.news-feed-toggle').tap();
    };
    const jump = async (index: number, x: number, y: number, id: number) => {
      await list.locator('li').nth(index).getByRole('button', { name: 'Show on map' }).tap();
      assert.ok(await list.isHidden());
      await landing(page, x + 0.5, y + 0.5, surfaceZ(town.world, x + 0.5, y + 0.5), id);
      assert.ok((await camera(page)).zoom > before.zoom);
    };
    assert.equal(await dock.locator('.news-unread').textContent(), '5 new');
    await open();
    assert.equal(await list.locator('li').count(), 5);
    assert.match(await list.locator('li').last().innerText(), /City <i>report<\/i>/);
    assert.equal(await list.locator('li').last().locator('i, .news-jump').count(), 0);
    assert.equal(await list.locator('[data-plain]').count(), 2);
    assert.ok(await list.evaluate(el => el.scrollWidth === el.clientWidth));
    await list.locator('.news-item-open').first().tap();
    assert.equal(await dock.getAttribute('data-stage'), 'chyron');
    assert.deepEqual(await camera(page), before);
    assert.ok(await back.isHidden());
    await dock.locator('.news-feed-toggle').tap();
    await jump(0, home.x, home.y, home.id);
    assert.equal(await dock.getAttribute('data-stage'), 'pill');
    await back.tap();
    assert.deepEqual(await camera(page), before);
    await open();
    assert.equal(await list.getByText('New', { exact: true }).count(), 0);
    await jump(2, shop.x, shop.y, 0);
    assert.ok(await dock.getByText(NEWS_UI.siteGone).isVisible());
    await dock.locator('.news-feed-toggle').tap();
    await jump(3, 0, 0, 0);
    assert.equal(await dock.locator('.news-headline').textContent(), 'First bridge');
    assert.ok(await dock.locator('.news-desk').isHidden());
    await back.tap();
    assert.deepEqual(await camera(page), before);
    await open();
    const ids = await page.evaluate(({ home, limit }) => {
      const t = (window as GameWindow).tilebury.town, b = t.world.buildings.get(home);
      for (let i = 0; i < limit; i += 2) {
        t.fires.ignite(b);
        t.fires.putOut(b);
      }
      return t.news.items.map(item => item.id).reverse();
    }, { home: home.id, limit: NEWS_LIMIT });
    assert.deepEqual(await list.locator('li').evaluateAll(rows => rows.map(row => Number(row.getAttribute('data-id')))), ids);
    assert.equal(await dock.locator('.news-unread').textContent(), `${NEWS_LIMIT} new`);
    await dock.locator('.news-close').tap();
    await page.evaluate(() => (window as GameWindow).tilebury.setTool('bulldoze'));
    await dock.locator('.news-open').tap();
    const gap = await dock.evaluate(el => {
      const y = (el.getBoundingClientRect().bottom + document.getElementById('toolbar')!.getBoundingClientRect().top) / 2;
      return { y, target: document.elementFromPoint(innerWidth / 2, y)?.id };
    });
    assert.equal(gap.target, 'view');
    await page.touchscreen.tap(180, gap.y);
    assert.equal(await dock.getAttribute('data-stage'), 'pill', 'a tap outside dismisses, not a tool gesture');
    assert.deepEqual([...first.errors, ...errors], []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('v5 Meadowbank opens on either channel and keeps the real June trade, read position and barn', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 320, height: 640 } });
    const old = readFileSync(new URL('../fast/fixtures/meadowbank-v5.json', import.meta.url), 'utf8');
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, old]);
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 803);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    await page.clock.resume();
    const dock = page.locator('#newsDock'), open = dock.locator('.news-open');
    const subject = { kind: 'trade', partner: 'shop', item: newsEvent.item.receipt.itemId } as const;
    const before = await camera(page);
    await dock.getByRole('radio', { name: 'Channel 6' }).tap();
    assert.equal(await dock.locator('.news-unread').textContent(), '1 new');
    await open.tap();
    await checkStory(page, 'Meadowbank', subject, 6);
    await dock.getByRole('radio', { name: 'Channel 3' }).tap();
    await checkStory(page, 'Meadowbank', subject, 3);
    const settled = await page.evaluate(step => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(1);
      g.update(step / 2);
      g.setSpeed(0);
      return g.town.toSave();
    }, SIM_STEP);
    assert.equal(settled.tick, 96);
    assert.deepEqual(settled.news.items.map(i => i.kind === 'trade' && i.receipt.itemId), ['secondhand-fiddle', 'practice-pad']);
    assert.equal(settled.news.readThrough, 1);
    assert.equal(await dock.locator('.news-unread').textContent(), '1 new');
    await checkStory(page, 'Meadowbank', subject, 3);
    await dock.locator('.news-foot .news-jump').tap();
    const x = farm.x + farm.size / 2, y = farm.y + farm.size / 2, z = surfaceZ(checkSave(JSON.parse(old)).world, x, y);
    await landing(page, x, y, z, farm.id);
    assert.equal(await page.locator('#inspector .farm-slip').count(), 2);
    await dock.locator('.news-return').tap();
    assert.deepEqual(await camera(page), before);
    assert.ok(await page.evaluate(() => (window as GameWindow).tilebury.saveGame()));
    await page.setViewportSize({ width: 568, height: 320 });
    await open.tap();
    await dock.locator('.news-foot .news-jump').tap();
    assert.equal(await dock.getAttribute('data-stage'), 'pill');
    await landing(page, x, y, z, farm.id);
    const loaded = await page.evaluate(() => {
      const g = (window as GameWindow).tilebury, stale = g.town.news.items[0];
      if (g.loadGame() !== 'loaded') throw new Error('Cannot reopen');
      g.jumpToNews(stale);
      return { saved: g.town.toSave(), selected: g.selectedId };
    });
    assert.deepEqual(loaded, { saved: settled, selected: 0 });
    assert.ok(await dock.locator('.news-return').isHidden());
    assert.equal(await dock.locator('.news-unread').textContent(), '1 new');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('Factory Row goes on air once per event, with keyboard navigation, live play and a reversible glide', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, to, office } = factoryRow();
    to(14);
    const context = await browser.newContext({ viewport: { width: 1280, height: 768 } });
    await context.addInitScript(([key, settings, save]) => {
      localStorage.setItem(key, save);
      localStorage.setItem(settings, JSON.stringify({ sound: false, music: false, fires: false }));
    }, [SAVE_KEY, SETTINGS_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url, 804);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      g.rotate(1);
      g.renderer.setZoomNow(18);
      g.setTool('bulldoze');
    });
    const before = await camera(page);
    const dock = page.locator('#newsDock'), open = dock.locator('.news-open');
    const toggle = dock.locator('.news-feed-toggle'), feed = dock.locator('.news-feed');
    const key = (key: string) => page.keyboard.press(key);
    const runTo = (month: number) => page.evaluate(({ tick, dt }) => {
      const g = (window as GameWindow).tilebury;
      while (g.town.sim.tick < tick) g.town.update(dt, 1);
      return g.town.toSave();
    }, { tick: month * TICKS_PER_MONTH, dt: SIM_STEP });
    await open.press('Space');
    assert.ok(await dock.locator('.news-foot .news-jump').isHidden(), 'no borrowed location for a milestone');
    await key('Escape');
    const first = await runTo(15);
    assert.deepEqual(first.news.items.at(-1), streetStarts.complaints);
    assert.equal(await dock.locator('.news-unread').textContent(), '1 new');
    await open.press('Enter');
    await checkStory(page, town.name, streetStarts.complaints, 3);
    assert.ok((await dock.innerText()).includes(neighborhoodAt(town.world, office.x, office.y)));
    await dock.getByRole('radio', { name: 'Channel 3' }).press('ArrowRight');
    await checkStory(page, town.name, streetStarts.complaints, 6);
    await toggle.focus();
    await key('h');
    assert.ok(await dock.evaluate(el => el.hasAttribute('inert')));
    await key('j');
    await key('Escape');
    assert.ok(await toggle.evaluate(el => !el.closest('[inert]') && el === document.activeElement));
    assert.deepEqual(await camera(page), before);
    assert.deepEqual(await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      return [g.selectedId, g.speedIndex, g.tool];
    }), [0, 0, 'bulldoze']);
    await key('j');
    assert.deepEqual(await camera(page), before, 'the camera does not snap');
    await page.clock.runFor(144);
    const moving = await camera(page);
    assert.ok(moving.zoom > before.zoom);
    await page.clock.runFor(320);
    assert.ok((await camera(page)).zoom > moving.zoom);
    await landing(page, office.x + 1, office.y + 1, surfaceZ(town.world, office.x + 1, office.y + 1), office.id);
    const settled = await runTo(28);
    assert.deepEqual(settled.news.items.slice(-2), [streetStarts.complaints, streetStarts.lofts]);
    await toggle.press('Space');
    assert.equal(await feed.locator('li').count(), settled.news.items.length);
    const newest = feed.locator('li').first();
    assert.equal(await newest.getAttribute('data-id'), String(streetStarts.lofts.id));
    const article = (c: ChannelId) => reportCopy(streetStarts.lofts, c, { city: town.name }, '');
    assert.equal(await newest.locator('b').textContent(), article(6).headline);
    await key('c');
    assert.equal(await newest.locator('b').textContent(), article(3).headline);
    assert.ok(!(await dock.innerText()).includes(article(6).headline));
    await newest.locator('.news-item-open').press('Enter');
    assert.equal(await dock.getAttribute('data-stage'), 'chyron');
    await checkStory(page, town.name, streetStarts.lofts, 3);
    await dock.getByRole('button', { name: NEWS_UI.older }).press('Enter');
    await checkStory(page, town.name, streetStarts.complaints, 3);
    await toggle.press('Enter');
    await key('Escape');
    assert.equal(await dock.getAttribute('data-stage'), 'chyron');
    await key('Escape');
    assert.ok(await open.evaluate(el => el === document.activeElement));
    await key('q');
    await dock.locator('.news-return').press('Space');
    await page.clock.runFor(464);
    assert.deepEqual(await camera(page), before, 'return to the first view, including rotation');
    settled.news.readThrough = streetStarts.lofts.id;
    assert.deepEqual(await page.evaluate(() => (window as GameWindow).tilebury.town.toSave()), settled);
    assert.ok(await page.evaluate(({ id, x, y }) => {
      const g = (window as GameWindow).tilebury, t = g.town;
      return t.demolish(id) && t.commit({ tool: 'office', sx: x, sy: y, ex: x, ey: y }) &&
        g.saveGame() && g.loadGame() === 'loaded' && t.world.buildingAt(x, y).id !== id;
    }, { id: office.id, x: office.x, y: office.y }));
    await open.press('Enter');
    await toggle.press('Enter');
    await feed.locator(`[data-id="${streetStarts.complaints.id}"] .news-jump`).press('Enter');
    await page.clock.runFor(464);
    await landing(page, office.x + 0.5, office.y + 0.5, surfaceZ(town.world, office.x + 0.5, office.y + 0.5), 0);
    assert.ok(await dock.getByText(NEWS_UI.siteGone).isVisible());
    await dock.locator('.news-return').press('Enter');
    await page.clock.runFor(464);
    assert.deepEqual(await camera(page), before);
    const mill = millStreet();
    assert.deepEqual(await page.evaluate(({ save, dt }) => {
      const t = (window as GameWindow).tilebury.town;
      t.fromSave(save);
      for (let i = 0; i < 19; i++) t.update(dt, 1);
      return t.news.items.at(-1);
    }, { save: mill.toSave(), dt: SIM_STEP }), streetStarts.riot);
    await open.press('Enter');
    await checkStory(page, mill.name, streetStarts.riot, 3);
    await key('c');
    await checkStory(page, mill.name, streetStarts.riot, 6);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
