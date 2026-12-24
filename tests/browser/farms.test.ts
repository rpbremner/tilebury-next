import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Town } from '../../src/core/town.ts';
import type { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { MUSIC_TRACKS, type Music } from '../../src/ui/audio.js';
import { farm, flockEvent, savedFarm, studioSeed } from '../fast/fixtures/sheep-trade.ts';
import { meadowbank } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; music: Music; farms: FarmDriver; tool: string; selectedId: number;
    saveGame(): boolean; setSpeed(speed: number): void; select(id: number): void; update(dt: number): void;
    renderer: { webgl: unknown; centerOn(x: number, y: number): void; render(dt: number): void };
  };
};

test('Agriculture offers Crop and Livestock plots by size, six other farms and no sheep, and a touch dismissal never buys one', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 740 } });
    const { town } = meadowbank();
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url, 810);
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    await page.clock.resume();
    await page.locator('.cat[data-group="build"]').tap();
    await page.getByRole('tab', { name: 'Agriculture' }).tap();
    const menu = page.locator('#flyout'), farmTools = menu.getByRole('menuitemradio');
    assert.equal(await farmTools.count(), 12);
    assert.equal(await menu.getByRole('menuitemradio', { name: /Sheep/ }).count(), 0);
    await menu.getByRole('menuitemradio', { name: 'Medium Livestock Farm' }).tap();
    assert.match(await menu.locator('.tool-card[aria-hidden="false"]').innerText(), /Medium Livestock Farm.*6 jobs.*\$900/s);
    assert.ok(await menu.evaluate(el => el.scrollWidth === el.clientWidth));
    const gap = await menu.evaluate(el => {
      const top = document.querySelector('.news-bar')!.getBoundingClientRect().bottom;
      const bottom = el.getBoundingClientRect().top;
      return { y: (top + bottom) / 2, height: bottom - top, target: document.elementFromPoint(180, (top + bottom) / 2)?.id };
    });
    assert.equal(gap.target, 'view');
    assert.ok(gap.height >= 44, 'leave a touch target between News and the farm menu');
    await page.touchscreen.tap(180, gap.y);
    assert.ok(await menu.isHidden());
    assert.deepEqual(await page.evaluate(() => {
      const g = (window as GameWindow).tilebury;
      return [g.tool, g.town.funds, g.town.world.buildings.size];
    }), ['livestock_farm_3', town.funds, town.world.buildings.size]);
    await page.setViewportSize({ width: 568, height: 320 });
    await page.locator('.cat[data-group="build"]').tap();
    assert.equal(await farmTools.count(), 12);
    for (const font of ['', '"DejaVu Sans", Verdana, sans-serif']) {
      const layout = await menu.evaluate((el, family) => {
        el.style.fontFamily = family;
        const box = el.getBoundingClientRect();
        const items = el.querySelectorAll('[role="tab"], [role="menuitemradio"], .tool-card[aria-hidden="false"]');
        const clipped = [...items].filter(item => {
          const r = item.getBoundingClientRect();
          return r.top < box.top || r.bottom > box.bottom || r.left < box.left || r.right > box.right;
        }).map(item => item.id || item.getAttribute('data-tool'));
        return { clipped, across: el.scrollWidth - el.clientWidth };
      }, font);
      // Only the longest cards, when picked, need a scroll.
      assert.deepEqual(layout, { clipped: [], across: 0 },
        `all farms, the card and the tabs fit in landscape with ${font || 'the default font'}`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('the real barn keeps the final trade and the notice follows the flock or transformation', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const example = meadowbank();
    example.to(15 * TICKS_PER_MONTH - 1);
    for (const query of ['', '?renderer=canvas']) {
      const context = await browser.newContext();
      await context.addInitScript(([key, save]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, save);
      }, [SAVE_KEY, JSON.stringify(example.town.toSave())]);
      const { page, errors } = await openGame(context, site.url + query, 815);
      const advance = (ticks: number) => page.evaluate(({ ticks, dt }) => {
        const g = (window as GameWindow).tilebury;
        g.setSpeed(1);
        for (let i = 0; i < ticks; i++) g.update(dt);
        g.setSpeed(0);
        g.renderer.render(0);
      }, { ticks, dt: SIM_STEP });
      const gpu = await page.evaluate(plot => {
        const g = (window as GameWindow).tilebury;
        g.town.settings.fires = false;
        g.renderer.centerOn(plot.x + 1.5, plot.y + 1.5);
        g.select(plot.id);
        g.renderer.render(0);
        return !!g.renderer.webgl;
      }, farm);
      assert.equal(gpu, query === '');
      const panel = page.locator('#inspector'), notice = page.locator('#farmNotice');
      assert.equal(await panel.locator('[aria-current="step"]').innerText(), 'Grown');
      assert.match(await panel.innerText(), /Next trade\s*At month-end/);
      await advance(1);
      assert.equal(await notice.textContent(), '');
      assert.match(await panel.innerText(), /Barn.*Secondhand Fiddle/s);
      await advance(2 * TICKS_PER_MONTH - 1);
      assert.match(await notice.innerText(), /Shop.*Secondhand Fiddle/s);
      await advance(9 * TICKS_PER_MONTH);
      await page.locator('.news-open').dispatchEvent('click');
      await page.locator('.news-foot .news-jump').dispatchEvent('click');
      await advance(1);
      assert.equal(await notice.textContent(), '');
      assert.equal(await panel.locator('.insp-title').innerText(), 'Medium Sheep Farm');
      await advance(1);
      assert.match(await notice.innerText(), /Wool Mill.*Last trade:/s);
      assert.equal(await panel.locator('.farm-barn .farm-slip').count(), 3);
      assert.doesNotMatch(await panel.innerText(), /undefined|\$0 to build/);
      assert.deepEqual(await page.evaluate(() => {
        const g = (window as GameWindow).tilebury;
        return [g.selectedId, g.town.news.items.slice(-2).map(item => item.kind), g.saveGame()];
      }), [farm.id, ['trade', 'transformation'], true]);
      await page.close();
      const reopened = await openGame(context, site.url + query, 816);
      await reopened.page.evaluate(id => (window as GameWindow).tilebury.select(id), farm.id);
      assert.match(await reopened.page.locator('#inspector').innerText(), /Wool Mill.*Last trades.*Secondhand Fiddle/s);
      assert.equal(await reopened.page.locator('#farmNotice').textContent(), '');
      assert.deepEqual([...errors, ...reopened.errors], []);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});

test('the game reopens with the Fiddle but no trip; replaying the same Studio cannot unlock a second track', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const example = meadowbank(), studio = meadowbank(studioSeed);
    example.to(15 * TICKS_PER_MONTH - 1);
    studio.to(45 * TICKS_PER_MONTH - 1);
    const context = await browser.newContext();
    await context.addInitScript(([key, save]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, save);
    }, [SAVE_KEY, JSON.stringify(example.town.toSave())]);
    const first = await openGame(context, site.url, 16);
    const trips = await first.page.evaluate(dt => {
      const g = (window as GameWindow).tilebury, trips: unknown[] = [];
      g.setSpeed(0);
      g.town.on(e => { if (e.type === 'flock') trips.push(e); });
      g.town.update(dt, 1);
      if (!g.saveGame()) throw new Error('Trade not saved');
      return trips;
    }, SIM_STEP);
    assert.deepEqual(trips, [flockEvent]);
    await first.page.clock.runFor(32);
    await first.page.close();
    const second = await openGame(context, site.url, 17);
    const songs = second.page.locator('.menu-song');
    const [firstRelease, nextRelease] = MUSIC_TRACKS.filter(song => song.unlock);
    assert.equal(await second.page.locator('#farmNotice').textContent(), '', 'no trip on reopening');
    assert.equal(await second.page.evaluate(id => (window as GameWindow).tilebury.farms.awaitingReveal(id), farm.id), false);
    const checkSongs = async (count: number, next: typeof firstRelease) => {
      assert.equal(await second.page.locator('#songList, #songHint').count(), 0);
      assert.equal(await songs.locator('button').count(), 2);
      assert.equal(await second.page.evaluate(() => (window as GameWindow).tilebury.music.playlist.length), count);
      assert.doesNotMatch(await songs.textContent() ?? '', /locked|Music Production Studio/);
      assert.ok(!(await songs.textContent())?.includes(next.name));
      await second.page.locator('#btnMenu').dispatchEvent('click');
      await second.page.getByRole('button', { name: 'Encyclopedia', exact: true }).dispatchEvent('click');
      const guide = second.page.getByRole('dialog'), category = guide.locator('.guide-cat[data-go="category/songs"]');
      assert.equal(await category.locator('small').textContent(), `${count} of ${MUSIC_TRACKS.length} unlocked`);
      await category.dispatchEvent('click');
      assert.equal(await guide.locator('.guide-card').count(), MUSIC_TRACKS.length);
      assert.equal(await guide.locator('.guide-card[data-state="locked"]').count(), MUSIC_TRACKS.length - count - 1);
      const release = guide.locator('.guide-card[data-state="next"]');
      assert.equal(await release.locator('.guide-card-name').textContent(), next.name);
      await release.dispatchEvent('click');
      assert.ok((await guide.locator('.guide-entry').innerText()).includes(next.genre));
      assert.match(await guide.locator('.guide-how').innerText(), /Locked: .*Music Production Studio/);
      await second.page.keyboard.press('Escape');
    };
    await checkSongs(3, firstRelease);
    const result = await second.page.evaluate(({ dt, farmId, before, settingsKey, ticks }) => {
      const g = (window as GameWindow).tilebury, t = g.town;
      const barn = t.world.buildings.get(farmId).farm;
      t.fromSave(before);
      g.setSpeed(1);
      g.update(dt);
      const news = document.querySelector<HTMLButtonElement>('.news-open')!;
      news.click(); // Reading the report must not eat the pending release.
      for (let i = 1; i < ticks; i++) g.update(dt);
      news.click();
      news.click(); // Or erase the announcement while it's on screen.
      const notice = document.getElementById('farmNotice')!.textContent;
      t.fromSave(before);
      t.update(dt, 1);
      const settings = JSON.parse(localStorage.getItem(settingsKey)!);
      return { barn, notice, granted: settings.unlockedSongs, claimed: settings.studioAwards, playing: settings.music, loaded: g.music.loaded };
    }, { dt: SIM_STEP, farmId: farm.id, before: studio.town.toSave(), settingsKey: SETTINGS_KEY, ticks: 2 * TICKS_PER_MONTH });
    assert.deepEqual(result.barn, savedFarm);
    assert.ok(result.notice.includes(firstRelease.name) && result.notice.includes(firstRelease.genre));
    assert.deepEqual(result.granted, [firstRelease.id]);
    assert.deepEqual(result.claimed, [`${studio.town.world.seed}:${studio.town.world.n}:${savedFarm.receipts[0].farmTile}`]);
    assert.equal(result.playing, false);
    assert.equal(result.loaded, -1);
    await checkSongs(4, nextRelease);
    await second.page.locator('#btnMenu').dispatchEvent('click');
    assert.equal(await songs.locator('button:enabled').count(), 0, 'browsing does not turn music on');
    await second.page.locator('input[data-setting="music"]').dispatchEvent('click');
    assert.equal(await songs.locator('button:enabled').count(), 2);
    assert.equal(await songs.getByRole('button', { name: nextRelease.name }).count(), 0);
    assert.equal(await second.page.evaluate(id => {
      const m = (window as GameWindow).tilebury.music;
      return m.playlist.includes(id) || !m.lock(id);
    }, MUSIC_TRACKS.indexOf(nextRelease)), false, 'the next song is still locked, not just hidden from the picker');
    await songs.getByRole('button', { name: 'Previous song' }).dispatchEvent('click');
    assert.equal(await second.page.locator('.song-name').textContent(), firstRelease.name);
    await songs.getByRole('button', { name: 'Next song' }).dispatchEvent('click');
    assert.equal(await second.page.locator('.song-name').textContent(), MUSIC_TRACKS[0].name);
    assert.deepEqual([...first.errors, ...second.errors], []);
  } finally {
    await browser.close();
    await site.close();
  }
});
