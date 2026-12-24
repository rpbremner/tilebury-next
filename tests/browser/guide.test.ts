import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Town } from '../../src/core/town.ts';
import { tradeItem } from '../../src/core/trade-items.ts';
import { MUSIC_TRACKS, type Music } from '../../src/ui/audio.js';
import { ENCYCLOPEDIA_STATUS as status, GUIDE_UI, HELP_TOPICS } from '../../src/ui/guide-copy.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: { town: Town; music: Music; setSpeed(speed: number): void; tool: string };
};

test('Help opens at the top; keyboard, search and touch can browse the v5 city without changing it', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1060, height: 700 }, hasTouch: true });
    const old = readFileSync(new URL('../fast/fixtures/meadowbank-v5.json', import.meta.url), 'utf8');
    const [locked, granted] = MUSIC_TRACKS.filter(song => song.unlock);
    await context.addInitScript(({ save, settings, old, id }) => {
      localStorage.setItem(save, old);
      localStorage.setItem(settings, JSON.stringify({ sound: false, music: false, unlockedSongs: [id] }));
    }, { save: SAVE_KEY, settings: SETTINGS_KEY, old, id: granted.id });
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 712);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    await page.clock.resume();
    await page.getByRole('button', { name: 'Carry on' }).click(); // The city is older than the new buildings.
    const snapshot = () => page.evaluate(key => {
      const game = (window as GameWindow).tilebury;
      return { saved: game.town.toSave(), tool: game.tool, settings: localStorage.getItem(key), loaded: game.music.loaded };
    }, SETTINGS_KEY);
    const before = await snapshot();
    const menu = page.locator('#btnMenu'), guide = page.getByRole('dialog', { name: GUIDE_UI.dialog });
    const article = guide.locator('article'), search = guide.getByRole('searchbox'), back = article.locator('.guide-crumb');
    const heading = article.locator('h3'), tab = (name: string) => guide.getByRole('tab', { name });
    const key = (name: string) => page.keyboard.press(name);
    const atTop = async () => {
      assert.ok(await guide.evaluate(d => d.dataset.view === 'index' && !d.scrollTop && !d.querySelector('nav')!.scrollTop
        && document.activeElement === d.querySelector('header')));
      assert.equal(await tab(GUIDE_UI.help).getAttribute('aria-selected'), 'true');
      assert.equal(await guide.locator('.guide-item').count(), HELP_TOPICS.length);
      assert.equal(await search.inputValue(), '');
      assert.ok(await article.isHidden());
    };
    await key('h');
    await atTop();
    await key('Tab');
    await key('ArrowRight');
    assert.equal(await tab(GUIDE_UI.encyclopedia).getAttribute('aria-selected'), 'true');
    await key('Tab');
    await page.keyboard.type('Fiddle');
    assert.ok(await search.evaluate(el => el === document.activeElement));
    assert.equal(await article.locator('mark').first().innerText(), 'Fiddle');
    await key('Enter');
    assert.equal(await heading.innerText(), tradeItem('secondhand-fiddle').name);
    assert.equal(await article.locator('blockquote').innerText(), tradeItem('secondhand-fiddle').note);
    assert.ok(await article.evaluate(el => el === document.activeElement && !el.scrollTop));
    await key('Backspace');
    assert.equal(await search.inputValue(), 'Fiddle');
    assert.ok(await search.evaluate(el => el === document.activeElement));
    await search.fill('Practice Pad');
    await key('ArrowDown');
    await key('Enter');
    assert.equal(await heading.innerText(), tradeItem('practice-pad').name, 'the pending June trade is still searchable');
    assert.equal(await article.locator('.guide-badge').innerText(), status.notFound);
    assert.equal(await article.locator('blockquote').count(), 0);
    await back.tap();
    await search.fill(tradeItem('practice-pad').note);
    assert.equal(await article.locator('.guide-result').count(), 0, 'do not index the note before the trade');
    await search.fill('x<em>y</em>');
    assert.ok((await article.locator('.guide-empty').innerText()).includes('x<em>y</em>'));
    assert.equal(await article.locator('em').count(), 0);
    await key('Escape');
    assert.equal(await search.inputValue(), '');
    await key('Escape');
    assert.ok(await guide.isHidden());
    assert.ok(await menu.evaluate(el => el === document.activeElement));

    await page.setViewportSize({ width: 320, height: 640 });
    await menu.tap();
    await page.getByRole('button', { name: GUIDE_UI.encyclopedia, exact: true }).tap();
    await guide.locator('.guide-cat[data-go="category/songs"]').tap();
    const songs = article.locator('.guide-card');
    assert.equal(await songs.count(), MUSIC_TRACKS.length);
    assert.equal(await article.locator('[data-state="next"] .guide-card-name').innerText(), locked.name);
    assert.equal(await article.locator(`[data-go="songs/${granted.id}"] .guide-card-sub`).innerText(), status.unlocked);
    await article.locator('summary').tap();
    assert.ok((await article.locator('details').innerText()).includes(locked.unlock!));
    await songs.last().tap();
    assert.equal(await heading.innerText(), MUSIC_TRACKS.at(-1)!.name);
    assert.equal(await article.evaluate(el => el.scrollTop), 0);
    await back.tap();
    assert.ok(await songs.last().evaluate(el => el === document.activeElement));
    await back.tap();
    await guide.locator('[data-go="category/buildings"]').tap();
    await article.locator('[data-go="buildings/house"]').tap();
    await article.locator('img').evaluate(img => (img as HTMLImageElement).decode());
    await article.locator('[data-go="topic/homes"]').tap();
    await article.locator('summary').tap();
    await page.setViewportSize({ width: 568, height: 320 });
    await guide.getByRole('button', { name: GUIDE_UI.close, exact: true }).tap();
    await key('?');
    await atTop();
    await guide.locator('[data-go="topic/controls"]').tap();
    await key('/');
    await search.fill('Ctrl+Z');
    assert.ok(await article.locator('.guide-result[data-go="topic/controls"]').isVisible());
    assert.equal(await article.locator('[data-go="topic/controls"] p').innerText(), 'Undo Ctrl+Z');
    await search.fill('locked songs');
    assert.equal(await article.locator('.guide-result[data-go^="songs/"]').count(),
      MUSIC_TRACKS.filter(track => track.unlock && track.id !== granted.id).length);
    assert.equal(await article.locator(`.guide-result[data-go="songs/${granted.id}"]`).count(), 0);
    assert.ok(await article.locator(`.guide-result[data-go="songs/${locked.id}"]`).isVisible());
    await guide.getByRole('button', { name: GUIDE_UI.close, exact: true }).tap();
    await menu.tap();
    await page.getByRole('button', { name: GUIDE_UI.help, exact: true }).tap();
    await atTop();
    await key('Escape');
    assert.deepEqual(await snapshot(), before, 'no tick, claim, playback, news read or change of tool');
    await page.setViewportSize({ width: 320, height: 640 });
    await menu.tap();
    assert.equal(await page.locator('#songList').count(), 0);
    assert.ok(await page.getByRole('button', { name: 'Previous song' }).isDisabled());
    await key('m');
    await page.getByRole('button', { name: 'Previous song' }).tap();
    assert.equal(await page.locator('.song-name').textContent(), granted.name, 'a gap in the playlist keeps the real catalog index');
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).musicTrackId, SETTINGS_KEY), granted.id);
    await page.getByRole('button', { name: 'Next song' }).tap();
    assert.equal(await page.locator('.song-name').textContent(), MUSIC_TRACKS[0].name);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
