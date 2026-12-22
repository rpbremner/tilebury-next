// After build.ts: check the file itself, with no server or seeded browser storage.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Locator, Page } from 'playwright';
import { BT, LAND_Z, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { lookFamily, lookType, LOOK_STREET } from '../../src/core/look.ts';
import type { SavedTown } from '../../src/core/saves.ts';
import { Town } from '../../src/core/town.ts';
import { SPRITE } from '../../src/view/frame.ts';
import { RIOT_ROLES, ROLE, THING } from '../../src/view/street/looks.ts';
import { launch, watch } from '../../tests/browser/lib/browser.ts';
import { alderBend } from '../../tests/fast/fixtures/alder-bend.ts';
import { factoryRow, millStreet } from '../../tests/fast/fixtures/factory-row.ts';
import { parkStreet } from '../../tests/fast/fixtures/park-street.ts';
import { farmCountry } from './fields.ts';

const dist = join(import.meta.dirname, 'dist');
const file = pathToFileURL(join(dist, 'tilebury-expansion.html')).href;

// Compare the shell's first paused frame with an ordinary save reopened
// in the core and played for three seconds. No extra month or payment.
function withTraffic(save: SavedTown) {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.fromSave(save);
  while (town.clock < 3) town.update(1 / 16, 1);
  assert.equal(town.funds, save.funds);
  assert.equal(town.month, save.month);
  return town.toSave();
}

const fields = farmCountry(), bend = alderBend(), { townHall, stadium, visit } = parkStreet();
const { camera, ...fieldTown } = fields.save; // The shell stores the camera separately from the town.
const { town, to } = factoryRow();
to(14);
const row = town.toSave();
to(34);
const mill = millStreet();
for (let i = 0; i < 19; i++) mill.update(SIM_STEP, 1);
const starts: { label: string; expected: SavedTown; site?: number; sprite?: number }[] = [
  { label: fields.label, expected: fieldTown, site: BT.LIVESTOCK_FARM_3 },
  { label: bend.name, expected: withTraffic(bend.toSave()), site: BT.FARMERS_MARKET },
  { label: 'Town Hall', expected: withTraffic(townHall), site: BT.TOWNHALL },
  { label: 'Stadium at night', expected: withTraffic(stadium), site: BT.STADIUM },
  { label: 'Park Street', expected: withTraffic(visit), site: BT.PARK },
  { label: 'Factory Row', expected: row, sprite: THING.BILLOW },
  { label: 'Artist lofts', expected: town.toSave(), sprite: ROLE.ARTIST },
  { label: 'Mill Street', expected: mill.toSave(), sprite: THING.TRASH_FIRE },
];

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
    const shot = async (name: string) => {
      if (process.argv.includes('--shots')) await page.screenshot({ path: join(dist, `${viewport.width}-${name}.png`) });
    };
    const errors = watch(page);
    page.on('request', request => {
      const url = request.url();
      if (!url.startsWith('data:') && url.split(/[?#]/)[0] !== file) errors.push(url.slice(0, 150));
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
    const use = (button: Locator) => phone ? button.tap() : button.click();
    const press = (name: string) => use(page.getByRole('button', { name, exact: true }));
    await page.goto(file + (phone ? '?renderer=canvas' : ''));
    console.log(browser.version(), await page.evaluate(() => (window as any).tilebury.renderer.webgl ? 'WebGL2' : 'Canvas'));
    for (const { label, expected, site, sprite } of starts) {
      if (label !== fields.label) {
        await press('Menu');
        await press('Choose a start…');
        if (site === BT.TOWNHALL) await shot('starts');
        await Promise.all([page.waitForEvent('load'), press(label)]);
      }
      await page.waitForFunction(step => {
        const g = (window as any).tilebury;
        return g?.renderer.v && g.clock > step;
      }, SIM_STEP);
      const state = await page.evaluate(() => {
        const g = (window as any).tilebury;
        return { save: g.town.toSave(), speed: g.speedIndex, tool: g.tool, playlist: g.music.playlist,
          hud: document.querySelector('#stHappy span')!.textContent, unlocked: g.allUnlocked,
          tax: g.sim.figures.tax?.rate, night: g.nightFactor(), pop: g.sim.stats.pop,
          crossing: g.cars.list.some((c: any) => c.task?.kind === 'delivery' && g.world.isWater(Math.floor(c.x), Math.floor(c.y))),
          fans: g.cars.list.some((c: any) => c.task?.kind === 'fan' && c.alpha > 0),
          byPark: g.cars.list.some((c: any) => g.town.squirrels?.tiles.includes(c.path[c.k])) };
      });
      assert.deepEqual(errors, []);
      assert.deepEqual(state.save, expected);
      assert.equal(state.speed, 0);
      assert.equal(state.tool, 'inspect');
      assert.deepEqual(state.playlist, [0, 1, 2]);
      assert.equal(state.unlocked, false);
      console.log(viewport.width, label, expected.tick, state.pop, state.hud, expected.funds);
      const name = new URL(page.url()).hash.slice(1) || fields.id;
      await shot(name);
      if (site) {
        // A visible lot is only useful if the player can actually select it.
        const id = expected.world.buildings.find(b => b.type === site)!.id;
        const [x, y] = await page.evaluate(([id, z]) => {
          const g = (window as any).tilebury, b = g.world.buildings.get(id);
          return g.renderer.toScreen(b.x + b.size / 2, b.y + b.size / 2, z);
        }, [id, LAND_Z + 0.35]);
        if (phone) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        assert.equal(await page.evaluate(() => (window as any).tilebury.selectedId), id, label);
        if (label === fields.label) {
          const plot = await page.locator('#inspector').innerText();
          assert.match(plot, /Working months\s*0 \/ 8/);
          assert.match(plot, /First harvest\s*Growth on hold/);
        }
        await press('Close inspector');
        if (site === BT.FARMERS_MARKET) assert.ok(state.crossing);
        if (site === BT.TOWNHALL) assert.equal(state.tax, 'normal');
        if (site === BT.STADIUM) assert.ok(state.night === 1 && state.fans);
        if (site === BT.PARK) assert.ok(expected.squirrels?.parkId === id && state.byPark);
      } else {
        const types = await visibleStreet(page);
        assert.ok(types.includes(sprite!));
        if (expected.street.riot) assert.ok(RIOT_ROLES.some(role => types.includes(role)) && parseInt(state.hud!) < 10);
      }

      if (label === fields.label) {
        await use(page.locator('#btnData'));
        await use(page.locator('#flyout [data-overlay=happy]'));
        assert.match(await page.locator('#legend').innerText(), /Start the clock/);
      }
      if (site === BT.FARMERS_MARKET) {
        await press('Menu');
        assert.doesNotMatch(await page.locator('#menu').innerText(), /Save now/);
        await press('How to play');
        await use(page.locator('#dialog nav [data-go="topic/saving"]'));
        assert.match(await page.locator('#dialog article').innerText(), /Temporary town/);
        await press('Close');
      }
      if (site === BT.FARMERS_MARKET || label === 'Artist lofts') {
        await use(page.locator(`#toolbar [data-group=${phone ? 'build' : 'services'}]`));
        if (phone) await page.getByRole('tab', { name: 'Services' }).tap();
        await press('Public Art');
        assert.equal(await page.locator('#serviceChoices [data-tool=street_sculpture]').getAttribute('aria-disabled'),
          label === 'Artist lofts' ? 'false' : 'true');
        await use(page.locator('#toolbar [data-tool=inspect]'));
      }
      if (phone) await press('Normal speed');
      else await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => (window as any).tilebury.speedIndex), 1);
      await page.waitForFunction(tick => (window as any).tilebury.sim.tick > tick, expected.tick);
      if (label === fields.label) {
        await page.locator('.news-flash').waitFor({ state: 'visible' });
        assert.match(await page.locator('.news-flash').innerText(), /Farm Country/);
        assert.equal(await page.locator('#happyHint').textContent(), '');
        assert.equal(await page.evaluate(() => (window as any).tilebury.town.news.readThrough), 0);
      }
      if (site === BT.STADIUM) {
        const match = expected.matches![0];
        await page.waitForFunction(m => (window as any).tilebury.town.matches.get(m.siteId).current.attendance >
          m.current!.attendance, match);
      }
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
      await use(page.locator(`[data-value="${mode}"]`));
      await use(page.locator('#ncCreate'));
      assert.deepEqual(await page.evaluate(() => {
        const g = (window as any).tilebury;
        return [g.mode, g.sim.tick, g.allUnlocked, g.town.culture, g.music.playlist];
      }), [mode, 0, mode === 'sandbox', 0, [0, 1, 2]]);
    }
    await page.goto('about:blank');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally { await browser.close(); }
