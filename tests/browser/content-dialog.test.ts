import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UI } from '../../src/ui/ui.js';
import { launch, openGame } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

test('a menu panel can focus its heading instead of the last button and return focus on dismissal', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { page, errors } = await openGame(await browser.newContext(), site.url + '?renderer=canvas', 709);
    await page.evaluate(() => {
      const { ui } = (window as typeof window & { tilebury: { ui: UI } }).tilebury;
      ui.closeModal();
      ui.addMenuItem('help', 'Example panel', () => {
        ui.openContentDialog('example', dlg => {
          dlg.innerHTML = '<h2 tabindex="-1">Example</h2><div style="height:1600px"></div>' +
            '<button class="primary" data-act="close">Done</button>';
          return dlg.querySelector('h2');
        }, ui.$('btnMenu'));
      });
    });
    const menu = page.locator('#btnMenu'), dialog = page.getByRole('dialog');
    for (const how of ['Escape', 'button', 'backdrop']) {
      await menu.dispatchEvent('click');
      await page.getByRole('button', { name: 'Example panel' }).dispatchEvent('click');
      assert.ok(await dialog.evaluate(d => d.scrollTop === 0 && document.activeElement === d.querySelector('h2')));
      if (how === 'Escape') await page.keyboard.press('Escape');
      else if (how === 'button') await dialog.getByRole('button', { name: 'Done' }).dispatchEvent('click');
      else await page.mouse.click(5, 5);
      assert.ok(await dialog.isHidden());
      assert.ok(await menu.evaluate(b => document.activeElement === b), how);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
