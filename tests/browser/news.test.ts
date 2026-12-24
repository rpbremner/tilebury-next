import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Page } from 'playwright';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { neighborhoodAt } from '../../src/core/neighborhoods.ts';
import { NEWS_LIMIT, type NewsItem } from '../../src/core/news.ts';
import { checkSave } from '../../src/core/saves.ts';
import { surfaceZ } from '../../src/core/terrain.js';
import type { Drag, Town } from '../../src/core/town.ts';
import { CHANNELS, NEWS_BEATS, NEWS_UI, fillNews, reportCopy, type ChannelId, type NewsSubject } from '../../src/ui/news-copy.ts';
import { channelReport } from '../../src/ui/news-report.ts';
import type { Renderer } from '../../src/view/render.js';
import { factoryRow, millStreet } from '../fast/fixtures/factory-row.ts';
import { farm, newsEvent } from '../fast/fixtures/sheep-trade.ts';
import { streetStarts } from '../fast/fixtures/street-stories.ts';
import { meadowbank, twoNetworkTown } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; selectedId: number; tool: string; speedIndex: number; renderer: Renderer; drag: Drag | null;
    setTool(tool: string): void; setSpeed(speed: number): void; saveGame(): boolean; rotate(step: number): void;
    loadGame(): string; jumpToNews(item: NewsItem): void; update(dt: number): void; select(id: number): void;
    beginDrag(at: { x: number; y: number }): void; cancelDrag(): void; saveNow(): void;
    setSetting(key: string, value: unknown): void;
    sfx: { play(name: string): void; tone(...args: unknown[]): void };
    ui: { toast(text: string, kind?: string): void; news: { coversNotice(): boolean } };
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

type Listening = typeof window & { heard: string[] };

// The sounds that really played, one entry per sound (Sfx can keep a sting quiet). Browsers let a
// page make sound only after the player clicks, so click the city's name first.
async function listen(page: Page) {
  await page.mouse.click(20, 20);
  await page.evaluate(() => {
    const g = (window as GameWindow).tilebury, sfx = g.sfx, play = sfx.play, tone = sfx.tone;
    const heard: string[] = [];
    let playing = '';
    g.setSetting('sound', true);
    sfx.play = (name: string) => {
      playing = name;
      try {
        play.call(sfx, name);
      } finally {
        playing = '';
      }
    };
    sfx.tone = (...args: unknown[]) => {
      if (playing) heard.push(playing);
      playing = '';
      tone.apply(sfx, args);
    };
    (window as Listening).heard = heard;
  });
  return () => page.evaluate(() => [...(window as Listening).heard]);
}

// The flash under the pill: station, beat and headline, or null while there is none.
const flashed = (page: Page) => page.locator('.news-flash').evaluate(el =>
  (el as HTMLElement).hidden ? null : [...el.querySelectorAll('b, small > span, strong')].map(part => part.textContent));

// Everything a passing headline must leave as it was.
const calm = (page: Page) => page.evaluate(() => {
  const g = (window as GameWindow).tilebury, r = g.renderer, dock = document.getElementById('newsDock')!;
  return {
    stage: dock.dataset.stage, read: g.town.news.readThrough, selected: g.selectedId, tool: g.tool, drag: g.drag,
    focus: document.activeElement?.className, back: dock.querySelector<HTMLElement>('.news-return')!.hidden,
    camera: [r.camU, r.camV, r.zoom, r.rot],
  };
});

const runTo = (page: Page, month: number) => page.evaluate(({ tick, dt }) => {
  const g = (window as GameWindow).tilebury;
  while (g.town.sim.tick < tick) g.town.update(dt, 1);
}, { tick: month * TICKS_PER_MONTH, dt: SIM_STEP });

// Fire reports in the page, as the town's fires make them. Returns the newest report.
const fire = (page: Page, steps: Array<['ignite' | 'putOut', number]>) => page.evaluate(steps => {
  const t = (window as GameWindow).tilebury.town;
  for (const [step, id] of steps) {
    const b = t.world.buildings.get(id);
    if (step === 'ignite') t.fires.ignite(b);
    else t.fires.putOut(b);
  }
  return t.news.items.at(-1)!;
}, steps);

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
    await page.getByRole('button', { name: 'Carry on' }).tap(); // The city is older than the new buildings.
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

test('a new story flashes its headline on the watched channel with one short sting, and nothing else moves', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, to, office, at } = factoryRow();
    to(14);
    const [first, second, third] = [at(23, 23), at(25, 23), at(26, 21)].map(b => b.id);
    const context = await browser.newContext({ viewport: { width: 1280, height: 768 }, reducedMotion: 'reduce' });
    await context.addInitScript(([key, settings, save]) => {
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, save);
      localStorage.setItem(settings, JSON.stringify({ music: false, fires: false }));
    }, [SAVE_KEY, SETTINGS_KEY, JSON.stringify(town.toSave())]);
    const opened = await openGame(context, site.url, 805), { page } = opened;
    page.setDefaultTimeout(5000);
    const dock = page.locator('#newsDock'), open = dock.locator('.news-open'), flash = dock.locator('.news-flash');
    const key = (k: string) => page.keyboard.press(k);
    const headline = (item: NewsItem, channel: ChannelId = 3) => channelReport(item, town.name, channel).headline;
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    const heard = await listen(page);
    // Test real-time deadlines, not thousands of identical paused GPU frames.
    // Allow the fade timer, scheduled by the five-second timer, to run too.
    const wait = async (ms: number) => {
      const until = await page.evaluate(ms => (window as GameWindow).tilebury.town.clock + ms / 1000, ms);
      if (ms > 5000) await page.clock.fastForward(ms - 400);
      await page.clock.fastForward(ms > 5000 ? 400 : ms);
      // One skipped animation frame advances the real-time alarm clock by
      // at most 100 ms. Bring it up to the same instant, without a town tick.
      await page.evaluate(until => {
        const t = (window as GameWindow).tilebury.town;
        t.update(Math.max(0, until - t.clock), 0);
      }, until);
    };
    assert.equal(await flashed(page), null, 'a reopened city replays nothing');

    // Wide screens, in wide letters: Notifications has a row of its own under the switch and News.
    await page.evaluate(() => { document.body.style.fontFamily = '"DejaVu Sans", Verdana, sans-serif'; });
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const [channels, news, bell, pill] = [await box('.news-channels'), await box('.news-open'), await box('.news-bell'), await box('.news-bar')];
    assert.ok(bell.y >= news.y + news.height && bell.y + bell.height <= pill.y + pill.height, 'underneath');
    assert.ok(bell.x <= channels.x + 1 && bell.x + bell.width >= news.x + news.width - 1, 'as wide as the row above');
    assert.ok(await dock.locator('.news-bar').evaluate(el => el.scrollWidth <= el.clientWidth));

    // A quiet dock: the story takes the space under the pill on the channel being watched.
    let before = await calm(page);
    const unread = dock.locator('.news-unread'), waiting = Number.parseInt(await unread.textContent() ?? '');
    await runTo(page, 15);
    const complaints = (channel: ChannelId) => reportCopy(streetStarts.complaints, channel, { city: town.name }, '');
    assert.deepEqual(await flashed(page), [CHANNELS[3].name, NEWS_BEATS[complaints(3).beat], complaints(3).headline]);
    assert.deepEqual(await calm(page), before);
    assert.equal(await unread.textContent(), `${waiting + 1} new`);
    assert.deepEqual(await heard(), ['news']);
    assert.equal(await flash.getAttribute('aria-hidden'), 'true', 'the unread count stays the announcement');
    assert.equal(await flash.evaluate(el => getComputedStyle(el).pointerEvents), 'none');
    const under = await flash.evaluate(el => {
      const r = el.getBoundingClientRect(), bar = document.querySelector('.news-bar')!.getBoundingClientRect();
      return r.top >= bar.bottom && r.right <= innerWidth;
    });
    assert.ok(under);
    await key('c');
    assert.equal((await flashed(page))![2], complaints(6).headline);
    assert.ok(!(await dock.innerText()).includes(complaints(3).headline));
    await key('c');
    await wait(5400);
    assert.equal(await flashed(page), null, 'gone after a few seconds');

    // A busy dock: Show on map chose the office, Previous view waits and the bell has focus.
    await open.press('Enter');
    await key('j');
    await page.clock.runFor(1500);
    await key('Escape');
    await dock.locator('.news-bell').focus();
    before = await calm(page);
    assert.deepEqual([before.stage, before.selected, before.back, before.focus], ['pill', office.id, false, 'news-bell']);
    await runTo(page, 28);
    assert.equal((await flashed(page))![2], reportCopy(streetStarts.lofts, 3, { city: town.name }, '').headline);
    assert.deepEqual(await calm(page), before);
    assert.deepEqual(await heard(), ['news', 'news']);

    // A burst with its own alarm, mid-drag: one headline, the newest, and no sting over the alarm.
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSetting('fires', true);
      g.setTool('road');
      g.beginDrag({ x: 2.5, y: 2.5 });
    });
    await wait(5400);
    before = await calm(page);
    let newest = await fire(page, [['ignite', first], ['ignite', second], ['putOut', first]]);
    assert.equal(newest.kind, 'extinguished');
    assert.equal((await flashed(page))![2], headline(newest));
    assert.deepEqual(await calm(page), before);
    assert.ok(before.drag, 'the drag goes on');
    assert.deepEqual(await heard(), ['news', 'news', 'alarm']);
    await page.evaluate(() => (window as GameWindow).tilebury.cancelDrag());

    // After the alarm a quiet report rings once; the next one so soon only flashes, once the first
    // has had time to be read.
    await wait(3500);
    newest = await fire(page, [['putOut', second]]);
    assert.equal((await flashed(page))![2], headline(newest));
    const later = await fire(page, [['ignite', third]]);
    assert.equal((await flashed(page))![2], headline(newest));
    await wait(2000);
    assert.equal((await flashed(page))![2], headline(later));
    assert.deepEqual(await heard(), ['news', 'news', 'alarm', 'news']);

    // Never over a dialog, and nothing waits to replay when it closes.
    await wait(6500);
    await key('h');
    assert.ok(await dock.evaluate(el => el.hasAttribute('inert')));
    await fire(page, [['putOut', third]]);
    assert.equal(await flashed(page), null);
    await key('Escape');
    await page.clock.runFor(500);
    assert.equal(await flashed(page), null);
    assert.deepEqual(await heard(), ['news', 'news', 'alarm', 'news']);

    // With a story open, a new one rings but leaves the reader on the story they chose.
    await fire(page, [['ignite', first]]);
    await wait(6500);
    await open.press('Enter');
    const reading = await dock.locator('.news-headline').textContent();
    await fire(page, [['putOut', first]]);
    assert.equal(await flashed(page), null);
    assert.equal(await dock.getAttribute('data-stage'), 'chyron');
    assert.equal(await dock.locator('.news-headline').textContent(), reading);
    assert.deepEqual(await heard(), ['news', 'news', 'alarm', 'news', 'alarm', 'news']);
    await key('Escape');

    // With sound effects off, the flash still comes, silently.
    await page.evaluate(() => (window as GameWindow).tilebury.setSetting('sound', false));
    await wait(6500);
    newest = await fire(page, [['ignite', second]]);
    assert.equal((await flashed(page))![2], headline(newest));
    assert.deepEqual(await heard(), ['news', 'news', 'alarm', 'news', 'alarm', 'news']);

    // Reopening, or loading the save again, brings back the reports but never their arrival.
    assert.ok(await page.evaluate(() => (window as GameWindow).tilebury.saveGame()));
    await page.close();
    const reopened = await openGame(context, site.url, 806);
    await reopened.page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    const again = await listen(reopened.page);
    await reopened.page.clock.runFor(500);
    assert.equal(await flashed(reopened.page), null);
    assert.equal(await reopened.page.evaluate(() => (window as GameWindow).tilebury.loadGame()), 'loaded');
    await reopened.page.clock.runFor(500);
    assert.equal(await flashed(reopened.page), null);
    assert.deepEqual(await again(), []);
    assert.deepEqual([...opened.errors, ...reopened.errors], []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('notifications wait under the bell beside News, once each, clear of the map on phones and gone with the town', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, to } = factoryRow();
    to(14);
    const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 360, height: 740 } });
    await context.addInitScript(([key, settings, save]) => {
      if (localStorage.getItem(key) !== null) return;
      localStorage.setItem(key, save);
      localStorage.setItem(settings, JSON.stringify({ music: false, fires: false }));
    }, [SAVE_KEY, SETTINGS_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 807);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      // Wide letters everywhere, not just in one panel.
      document.body.style.fontFamily = '"DejaVu Sans", Verdana, sans-serif';
    });
    await page.clock.resume();
    const dock = page.locator('#newsDock'), bar = dock.locator('.news-bar'), bell = dock.locator('.news-bell');
    const count = bell.locator('.news-bell-count'), panel = dock.locator('.news-notices'), rows = panel.locator('li');
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
    const fits = (selector: string) => page.locator(selector).evaluate(el => {
      const r = el.getBoundingClientRect(), tools = document.getElementById('toolbar')!.getBoundingClientRect();
      return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= tools.top, flat: el.scrollWidth <= el.clientWidth };
    });

    // One row: the bell and its count beside News, a full fingertip wide.
    const row = async () => {
      // Read all three in the same frame, after the HUD's resize observer.
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const [b, n, p] = await bar.evaluate(el => [el.querySelector('.news-bell')!, el.querySelector('.news-open')!, el]
        .map(node => node.getBoundingClientRect().toJSON()));
      assert.ok(Math.abs(b.y - n.y) < 1 && b.width >= 44 && b.height >= 44 && p.height < 70 &&
        b.bottom <= p.bottom && n.bottom <= p.bottom, JSON.stringify([b, n, p]));
      assert.ok(await bar.evaluate(el => el.scrollWidth <= el.clientWidth));
    };
    await row();
    assert.equal(await bell.getAttribute('aria-label'), NEWS_UI.notifications);

    // Each message once: a repeat replaces its toast and counts in the list.
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.saveNow();
      g.ui.toast('Not enough money: that costs $1,200', 'bad');
      g.saveNow();
      g.saveNow();
    });
    const toasts = page.locator('#toasts .toast');
    assert.deepEqual(await toasts.allTextContents(), ['Not enough money: that costs $1,200', 'City saved']);
    assert.equal(await count.textContent(), '2');
    assert.equal(await bell.getAttribute('aria-label'), fillNews(NEWS_UI.notificationsUnread, { count: '2' }));
    const pill = await box('.news-bar');
    for (const t of await toasts.all()) {
      const r = (await t.boundingBox())!;
      assert.ok(r.y >= pill.y + pill.height && r.x >= 0 && r.x + r.width <= 360, 'under the pill, never over it');
    }

    await bell.tap();
    assert.equal(await bell.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await rows.evaluateAll(items => items.map(li => [li.lastElementChild!.textContent, (li as HTMLElement).dataset.kind, li.hasAttribute('data-unread')])),
      [['City saved', '', true], ['Not enough money: that costs $1,200', 'bad', true]]);
    assert.match(await rows.first().innerText(), /\u00d73/);
    assert.equal(await count.textContent(), '');
    assert.equal(await bell.getAttribute('aria-label'), NEWS_UI.notifications);
    assert.deepEqual(await fits('#newsNotices'), { inside: true, flat: true });
    assert.ok((await box('#toasts')).width <= 1, 'the list shows the messages; the toasts step aside');
    await page.evaluate(() => (window as GameWindow).tilebury.ui.toast('Screenshot saved'));
    assert.equal(await rows.first().locator('span').last().textContent(), 'Screenshot saved');
    assert.equal(await count.textContent(), '');

    // A tap on the map only closes the list.
    const city = () => page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      return [g.tool, g.town.funds, g.town.world.buildings.size, g.selectedId];
    });
    const was = await city();
    const gap = await panel.evaluate(el => {
      const y = (el.getBoundingClientRect().bottom + document.getElementById('toolbar')!.getBoundingClientRect().top) / 2;
      return { y, target: document.elementFromPoint(innerWidth / 2, y)?.id };
    });
    assert.equal(gap.target, 'view');
    await page.touchscreen.tap(180, gap.y);
    assert.ok(await panel.isHidden());
    assert.deepEqual(await city(), was);

    // Keyboard: open, into the list, and Escape back to the bell.
    await bell.focus();
    await page.keyboard.press('Enter');
    assert.ok(await panel.isVisible());
    await page.keyboard.press('Tab');
    assert.ok(await panel.locator('.news-notices-close').evaluate(el => el === document.activeElement));
    await page.keyboard.press('Escape');
    assert.ok(await panel.isHidden());
    assert.ok(await bell.evaluate(el => el === document.activeElement));

    // The list and a story share one place.
    await bell.tap();
    await dock.locator('.news-open').tap();
    assert.equal(await dock.getAttribute('data-stage'), 'chyron');
    assert.ok(await panel.isHidden());
    await bell.tap();
    assert.equal(await dock.getAttribute('data-stage'), 'pill');
    assert.ok(await panel.isVisible());
    await panel.locator('.news-notices-close').tap();
    assert.ok(await panel.isHidden());

    // Choosing a building closes it, and the sheet keeps clear of the one-row pill as before.
    await bell.tap();
    await page.evaluate(id => (window as GameWindow).tilebury.select(id), town.world.buildingAt(16, 25).id);
    assert.ok(await panel.isHidden());
    assert.equal(await page.evaluate(() => document.body.style.getPropertyValue('--news-row')),
      `${await bar.evaluate(el => (el as HTMLElement).offsetHeight + 6)}px`);
    await page.evaluate(() => (window as GameWindow).tilebury.select(0));

    // A phone on its side: the list and a new story's flash stand beside the pill.
    await page.setViewportSize({ width: 568, height: 320 });
    await row();
    await bell.tap();
    const beside = async (selector: string) => {
      assert.deepEqual(await fits(selector), { inside: true, flat: true });
      assert.ok((await box(selector)).x + (await box(selector)).width <= (await box('.news-bar')).x + 1);
    };
    await beside('#newsNotices');
    await bell.tap();
    await runTo(page, 15);
    assert.notEqual(await flashed(page), null);
    await beside('.news-flash');

    // Another city, or the same one loaded again, starts an empty list.
    assert.equal(await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      return g.saveGame() && g.loadGame();
    }), 'loaded');
    assert.equal(await rows.count(), 0);
    assert.equal(await count.textContent(), '');
    assert.equal(await flashed(page), null);
    await bell.tap();
    assert.equal(await panel.locator('.news-notices-empty').textContent(), NEWS_UI.noNotifications);
    // Keep the newest unread arrival while the list covers the headline.
    await runTo(page, 28);
    assert.equal(await flashed(page), null);
    await bell.tap();
    await dock.locator('.news-flash').waitFor({ state: 'visible' });
    assert.equal((await flashed(page))![2], channelReport(streetStarts.lofts, town.name, 3).headline);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('a sheep trade waits for its flock: the farm slip is that story\u2019s notice, with the sting and a place in the list', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const example = meadowbank();
    example.to(15 * TICKS_PER_MONTH - 1);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(example.town.toSave())]);
    const { page, errors } = await openGame(context, site.url, 808);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(0);
      g.town.settings.fires = false;
    });
    const heard = await listen(page);
    const advance = (ticks: number) => page.evaluate(({ ticks, dt }) => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(1);
      for (let i = 0; i < ticks; i++) g.update(dt);
      g.setSpeed(0);
    }, { ticks, dt: SIM_STEP });
    const notice = page.locator('#farmNotice');
    const kind = () => page.evaluate(() => (window as GameWindow).tilebury.town.news.items.at(-1)!.kind);
    const covers = () => page.evaluate(() => (window as GameWindow).tilebury.ui.news.coversNotice());
    await advance(1);
    assert.equal(await kind(), 'trade');
    assert.equal(await notice.textContent(), '');
    assert.equal(await flashed(page), null, 'nothing before the flock is home');
    assert.deepEqual(await heard(), []);
    await advance(2 * TICKS_PER_MONTH - 1);
    assert.match(await notice.innerText(), /Shop.*Secondhand Fiddle/s);
    assert.equal(await flashed(page), null, 'no second picture of the same trade');
    assert.deepEqual(await heard(), ['news']);
    const bell = page.locator('.news-bell');
    assert.equal(await bell.locator('.news-bell-count').textContent(), '1');
    await bell.press('Enter');
    const entry = page.locator('.news-notices li');
    assert.equal(await entry.locator('small span').first().textContent(), NEWS_BEATS.trade);
    assert.equal(await entry.locator('time').textContent(), 'Mar 2027', 'the receipt date, not the return trip');
    assert.equal(await entry.locator(':scope > span').textContent(), 'Secondhand Fiddle \u00b7 From the Shop');
    assert.ok(await covers(), 'the list uses the slip area');
    await advance(6 * TICKS_PER_MONTH + 1);
    assert.equal(await entry.count(), 2, 'the open list receives the next find when the flock returns');
    assert.match(await entry.first().innerText(), /Practice Pad/i);
    assert.equal(await notice.textContent(), '', 'no second picture behind the list');
    await page.keyboard.press('Escape');
    assert.equal(await covers(), false);
    await advance(1);
    assert.equal(await notice.textContent(), '', 'no stale receipt after closing the list');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
