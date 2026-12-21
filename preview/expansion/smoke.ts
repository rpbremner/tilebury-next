// After build.ts: check the file itself, with no server or seeded browser storage.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import { SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { lookFamily, lookType, LOOK_STREET } from '../../src/core/look.ts';
import { SPRITE } from '../../src/view/frame.ts';
import { RIOT_ROLES, ROLE, THING } from '../../src/view/street/looks.ts';
import { launch, watch } from '../../tests/browser/lib/browser.ts';
import { factoryRow, millStreet } from '../../tests/fast/fixtures/factory-row.ts';

const file = pathToFileURL(join(import.meta.dirname, 'dist', 'tilebury-factory-row.html')).href;
const { town, to } = factoryRow();
to(14);
const row = town.toSave();
to(34);
const mill = millStreet();
for (let i = 0; i < 19; i++) mill.update(SIM_STEP, 1);
const starts = [
  ['Factory Row', row, THING.BILLOW],
  ['Artist lofts', town.toSave(), ROLE.ARTIST],
  ['Mill Street', mill.toSave(), THING.TRASH_FIRE],
] as const;

async function visibleStreet(page: Page) {
  const keys = await page.evaluate(kind => {
    const g = (window as any).tilebury, r = g.renderer, list = r.frameList;
    const visible: number[] = [];
    for (let i = 0; i < list.count; i++) {
      if (list.kind[i] !== kind) continue;
      const [x, y] = r.toScreen(list.a[i], list.b[i], list.z[i]);
      if (document.elementFromPoint(x, y) === g.canvas) visible.push(list.key[i]);
    }
    return visible;
  }, SPRITE);
  return keys.filter(key => lookFamily(key) === LOOK_STREET).map(lookType);
}

const browser = await launch();
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
    const phone = viewport.width === 360;
    const page = await browser.newPage({ viewport, hasTouch: phone, isMobile: phone, offline: true });
    const errors = watch(page);
    page.on('request', request => {
      const url = request.url();
      if (!url.startsWith('data:') && url.split('#')[0] !== file) errors.push(url.slice(0, 150));
    });
    await page.addInitScript(() => {
      // Make even a caught attempt to access storage fail the run.
      function block(target: object, key: string) {
        const fail = () => { console.error(`Browser storage: ${key}`); throw new Error(key); };
        Object.defineProperty(target, key, { get: fail, set: fail });
      }
      for (const key of ['localStorage', 'sessionStorage', 'indexedDB', 'caches', 'cookieStore']) block(window, key);
      block(document, 'cookie');
      block(navigator, 'storage');
    });
    const press = (name: string) => {
      const button = page.getByRole('button', { name, exact: true });
      return phone ? button.tap() : button.click();
    };
    await page.goto(file);
    for (const [label, expected, sprite] of starts) {
      if (label !== 'Factory Row') {
        await press('Menu');
        await Promise.all([page.waitForEvent('load'), press(label)]);
      }
      await page.waitForFunction(step => (window as any).tilebury?.clock > step, SIM_STEP);
      const state = await page.evaluate(() => {
        const g = (window as any).tilebury;
        return { save: g.town.toSave(), speed: g.speedIndex, zoom: g.renderer.zoom, playlist: g.music.playlist,
          hud: document.querySelector('#stHappy span')!.textContent, settings: Object.keys(g.settings) };
      });
      assert.deepEqual(errors, []);
      assert.deepEqual(state.save, expected);
      assert.equal(state.speed, 0);
      assert.equal(state.zoom, 40);
      assert.deepEqual(state.playlist, [0, 1, 2]);
      assert.ok(!state.settings.includes('allBuildingsUnlocked'));
      const types = await visibleStreet(page);
      console.log(viewport.width, label, expected.tick, state.hud, 'visible street sprites', types.length);
      assert.ok(types.includes(sprite));
      if (expected.street.riot) {
        assert.ok(RIOT_ROLES.some(role => types.includes(role)) && parseInt(state.hud!) < 10);
      }

      if (phone) await press('Normal speed');
      else await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => (window as any).tilebury.speedIndex), 1);
      await page.waitForFunction(tick => (window as any).tilebury.sim.tick > tick, expected.tick);
      if (label === 'Factory Row') {
        await press('Fastest (4×)');
        await page.waitForFunction(tick => (window as any).tilebury.sim.tick >= tick, 16 * TICKS_PER_MONTH);
        const line = await visibleStreet(page);
        for (const item of [THING.TRUCK, THING.LAUNDRY, ROLE.FORM]) assert.ok(line.includes(item));
        await page.waitForFunction(() => (window as any).tilebury.music.audio?.readyState >= 2);
      }
      if (phone) await press('Pause (Space)');
      else await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => (window as any).tilebury.speedIndex), 0);
    }
    for (const mode of ['budget', 'sandbox']) {
      await press('Menu');
      await press('New city…');
      await page.locator(`[data-value="${mode}"]`).click();
      await page.locator('#ncCreate').click();
      assert.deepEqual(await page.evaluate(() => {
        const g = (window as any).tilebury;
        return [g.mode, g.sim.tick, g.music.playlist];
      }), [mode, 0, [0, 1, 2]]);
    }
    await page.goto('about:blank');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally { await browser.close(); }
