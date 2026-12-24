// The saved city in the page's storage, through the game's own dialog and menu. A save the game
// can't open is kept through startup, Save now, autosave and leaving the page; starting a new city
// from the menu sets a damaged save aside and saves again, while a newer one stays. The save from
// before version 2 is set aside, and the original game's keys are left alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { type Page } from 'playwright';
import { serveGame } from './lib/server.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { KEPT_KEY, OLD_BACKUP_KEY, OLD_SAVE_KEY } from '../../src/storage.ts';
import { SAVE_VERSION } from '../../src/core/saves.ts';

// What the page has stored, and how it treats the save it couldn't open.
function look(keys: string[]) {
  const g = (window as any).tilebury;
  return {
    stored: Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])),
    kept: g.slot.kept, dialog: (document.getElementById('dialog') as HTMLElement).dataset.kind, open: g.modalOpen,
  };
}

// Clicks a button as the player would; the clock is paused, so the click is sent straight to it.
// A menu item is found by its label, after opening the menu.
async function click(page: Page, selector: string, label?: string) {
  await page.evaluate(([sel, text]) => {
    if (text !== undefined) (document.getElementById('btnMenu') as HTMLElement).click();
    const all = [...document.querySelectorAll<HTMLElement>(sel)];
    const el = text === undefined ? all[0] : all.find((b) => b.textContent?.trim() === text);
    if (!el) throw new Error(`no ${sel} ${text ?? ''}`);
    el.click();
  }, [selector, label] as const);
}

const toasts = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent ?? ''));

test('a save the game cannot open is kept until the player starts a new city', async (t) => {
  const site = await serveGame(), browser = await launch();
  const ORIGINAL = { 'tilebury.save.v1': 'the original game\'s city', 'tilebury.settings.v1': '{"sound":true}' };
  const keys = [SAVE_KEY, KEPT_KEY, OLD_SAVE_KEY, OLD_BACKUP_KEY, ...Object.keys(ORIGINAL)];
  try {
    for (const [kind, save] of [['damaged', '{"v":2,"name":'], ['newer', JSON.stringify({ v: SAVE_VERSION + 1, name: 'From the future' })]]) {
      await t.test(kind, async () => {
        const context = await browser.newContext();
        // Storage as the page finds it, set before the game starts.
        await context.addInitScript((items: Record<string, string>) => {
          for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, { ...ORIGINAL, [OLD_SAVE_KEY]: 'the city before version 2', [SAVE_KEY]: save });
        const { page, errors } = await openGame(context, site.url, 3001);
        const before = { ...ORIGINAL, [SAVE_KEY]: save, [KEPT_KEY]: null, [OLD_SAVE_KEY]: null, [OLD_BACKUP_KEY]: 'the city before version 2' };
        assert.deepEqual(await page.evaluate(look, keys), { stored: before, kept: kind, dialog: 'kept', open: true });

        // Play anyway, then Save now from the menu, which says why it can't save.
        await click(page, '#dialog [data-act="close"]');
        await click(page, '#menu .menu-item', 'Save now');
        assert.match((await toasts(page)).at(-1) ?? '', /^Not saving/);
        // Playing (the first frame autosaves) and leaving the page write nothing over it either.
        await page.evaluate(() => { (window as any).tilebury.setSpeed(3); window.dispatchEvent(new Event('pagehide')); });
        await page.clock.runFor(2_000);
        assert.deepEqual((await page.evaluate(look, keys)).stored, before);

        // New city from the menu.
        await click(page, '#menu .menu-item', 'New city\u2026');
        await page.evaluate(() => { (document.getElementById('ncName') as HTMLInputElement).value = 'Fresh Start'; });
        await click(page, '#ncCreate');
        const after = await page.evaluate(look, keys);
        if (kind === 'newer') {
          assert.deepEqual([after.stored, after.kept], [before, 'newer']);
          assert.ok((await toasts(page)).some((text) => text.startsWith('Not saving: a newer version')));
        } else {
          assert.deepEqual({ ...after.stored, [SAVE_KEY]: null }, { ...before, [SAVE_KEY]: null, [KEPT_KEY]: save });
          assert.equal(JSON.parse(after.stored[SAVE_KEY]!).name, 'Fresh Start');
          assert.equal(after.kept, null);
        }
        // The game said once that it kept the save, and nothing else went wrong.
        assert.equal(errors.length, 1, errors.join('\n'));
        assert.ok(errors[0].startsWith('console warning: The saved city could not be opened. It is kept as it was, and this city is not saved.'), errors[0]);
        await context.close();
      });
    }

    await t.test('a save that failed is tried again, even while paused', async () => {
      const context = await browser.newContext();
      const { page, errors } = await openGame(context, site.url, 3002);
      // Storage fills up: Save now says it couldn't save.
      await page.evaluate((key) => {
        const set = Storage.prototype.setItem;
        (window as any).__roomAgain = () => { Storage.prototype.setItem = set; };
        Storage.prototype.setItem = function (k: string, v: string) {
          if (k === key) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
          return set.call(this, k, v);
        };
      }, SAVE_KEY);
      await click(page, '#menu .menu-item', 'Save now');
      assert.match((await toasts(page)).at(-1) ?? '', /^Couldn\u2019t save/);
      // While the game stays paused behind its welcome dialog, the town changes and storage has room
      // again: the next autosave goes through.
      const saved = await page.evaluate((key) => {
        const g = (window as any).tilebury;
        g.town.name = 'Saved while paused';
        (window as any).__roomAgain();
        return { open: g.modalOpen, before: JSON.parse(localStorage.getItem(key)!).name };
      }, SAVE_KEY);
      assert.equal(saved.open, true);
      assert.notEqual(saved.before, 'Saved while paused');
      await page.clock.runFor(1_000);
      assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).name, SAVE_KEY), 'Saved while paused');
      assert.deepEqual(errors, []);
      await context.close();
    });
    await t.test('a city from before the new buildings is told once how its bill has changed', async () => {
      const context = await browser.newContext();
      const old = await readFile(new URL('../fast/fixtures/alder-bend-v7.json', import.meta.url), 'utf8');
      await context.addInitScript(([key, save]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, save); }, [SAVE_KEY, old]);
      const { page, errors } = await openGame(context, site.url, 3003);
      const dialog = await page.evaluate(() => {
        const g = (window as any).tilebury, el = document.getElementById('dialog') as HTMLElement;
        return { kind: el.dataset.kind, open: g.modalOpen, text: el.innerText, net: g.town.sim.figures.income - g.town.sim.figures.upkeep };
      });
      assert.deepEqual([dialog.kind, dialog.open], ['returning', true]);
      assert.match(dialog.text, /There are 29 new buildings/);
      assert.ok(dialog.net > 0 && dialog.text.includes(`now makes $${dialog.net.toLocaleString('en-US')} a month`), dialog.text);
      await click(page, '#dialog [data-act="close"]');
      await click(page, '#menu .menu-item', 'Save now');
      assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).v, SAVE_KEY), SAVE_VERSION);
      await page.reload();
      await page.waitForFunction(() => (window as any).tilebury?.ui);
      assert.equal(await page.evaluate(() => (window as any).tilebury.modalOpen ?? false), false);
      assert.deepEqual(errors, []);
      await context.close();
    });
  } finally {
    await browser.close();
    await site.close();
  }
});
