import assert from 'node:assert/strict';
import { after, before, test, type TestContext } from 'node:test';
import type { Browser, Page } from 'playwright';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { taxChoices } from '../../src/core/economy.ts';
import type { Town } from '../../src/core/town.ts';
import { fmtMoney } from '../../src/core/util.js';
import type { UI } from '../../src/ui/ui.js';
import { civicTown, squirrelTrial } from '../fast/fixtures/civic.ts';
import { marketStreet, use } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY, SETTINGS_KEY } from './lib/browser.ts';
import { serveGame, type Site } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; ui: UI; selectedId: number; speedIndex: number; unsaved: boolean;
    setSpeed(speed: number): void; select(id: number): void; saveGame(): boolean;
    renderer: { centerOn(x: number, y: number): void };
  };
};

let site: Site, browser: Browser;
before(async () => { site = await serveGame(); browser = await launch(); });
after(async () => { await browser.close(); await site.close(); });

async function open(t: TestContext, town: Town, width = 320, height = 640) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' });
  await context.addInitScript(([key, save, settings, options]) => {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, save);
    localStorage.setItem(settings, options);
  }, [SAVE_KEY, JSON.stringify(town.toSave()), SETTINGS_KEY, JSON.stringify({ ...town.settings, sound: false, music: false })]);
  const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 104);
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  page.setDefaultTimeout(5000);
  await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
  await page.clock.runFor(16);
  return page;
}

async function reopen(page: Page) {
  assert.ok(await page.evaluate(() => (window as GameWindow).tilebury.saveGame()));
  await page.reload();
  await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
  await page.clock.runFor(16);
}

const select = (page: Page, id: number) => page.evaluate(i => (window as GameWindow).tilebury.select(i), id);
const advance = (page: Page, tick: number) => page.evaluate(end => {
  const { town, ui } = (window as GameWindow).tilebury;
  while (town.sim.tick < end) town.update(0.125, 1);
  ui.update();
}, tick);

test('a Budget Hall quotes all three choices before a tap, keeps focus and reopens without a tick', async t => {
  const { town, x, y, to, west } = marketStreet();
  to(6);
  assert.ok(use(town, 'townhall', x + 3, y - 1));
  const hall = town.world.buildingAt(x + 3, y - 1);
  const page = await open(t, town);
  await page.evaluate(([x, y]) => (window as GameWindow).tilebury.renderer.centerOn(x, y), [hall.x + 1, hall.y + 1]);
  await page.clock.runFor(16);
  await page.touchscreen.tap(160, 320);
  const field = page.locator('#townTax'), buttons = field.locator('button');
  assert.ok(await field.evaluate(el => el.matches('fieldset:disabled')), await field.innerText());
  assert.equal(await buttons.count(), 0);
  town.sim.step();
  await advance(page, town.sim.tick);
  const rates = () => taxChoices(town.sim.figures);
  const state = () => page.evaluate(() => {
    const g = (window as GameWindow).tilebury;
    return [g.town.taxRate, g.town.sim.figures.income, g.town.funds, g.town.sim.tick, g.speedIndex, g.selectedId, g.unsaved];
  });
  const check = async (i: number, dirty: boolean) => {
    const { rate, income } = rates()[i];
    assert.deepEqual(await state(), [rate, income, town.funds, town.sim.tick, 0, hall.id, dirty]);
    assert.equal(await field.locator('[aria-pressed=true]').getAttribute('data-rate'), rate);
  };
  await check(1, false);
  assert.equal(await buttons.count(), 3);
  for (const [i, { label, percent, net, happiness }] of rates().entries()) {
    const text = await buttons.nth(i).innerText();
    for (const value of [label, `${percent}%`, fmtMoney(net), `${happiness} pts`]) assert.ok(text.includes(value), text);
  }
  const reachable = () => field.evaluate(el => {
    const body = el.closest('.insp-body')!;
    return body.scrollWidth === body.clientWidth && [...el.querySelectorAll('button')].every(button => {
      const r = button.getBoundingClientRect();
      return r.height >= 44 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
  });
  assert.ok(await reachable());
  await page.locator('#btnMenu').tap();
  await buttons.first().tap({ position: { x: 6, y: 20 } });
  await check(1, false); // First tap outside closes the menu, not a tax change.
  await page.setViewportSize({ width: 568, height: 320 });
  await page.clock.runFor(32);
  await page.locator('#inspector .insp-body > .insp-head').waitFor();
  await buttons.first().evaluate(el => el.scrollIntoView({ block: 'center' }));
  assert.ok(await reachable());
  await buttons.first().tap();
  await check(0, true);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.runFor(32);
  await buttons.first().focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await check(1, true);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Delete');
  await check(2, true);
  await reopen(page);
  town.sim.refresh(); // A load requotes after the previous tick's move-ins.
  await select(page, hall.id);
  await check(2, false);
  await select(page, west.id);
  assert.match(await page.locator('#houseGrowth').innerText(), /12 residents at \$2\.40 each/);
  assert.match(await page.locator('#inspFactors').innerText(), /High taxes/);
  await page.locator('#stHappy').tap();
  assert.match(await page.locator('.stats-chips').innerText(), /High taxes \u221210/);
  await page.keyboard.press('Escape');
  await page.locator('#stFunds').tap();
  assert.match(await page.getByRole('tabpanel').innerText(), /High.*120%.*\$1\.20 to \$2\.40.*\$0\.90/s);
  await page.keyboard.press('Escape');
  await page.keyboard.press('h');
  const article = page.getByRole('dialog').locator('article');
  await page.locator('[data-go="topic/money"]').tap();
  assert.match(await article.innerText(), /High tax rate.*\$1\.20.*\$0\.90/s);
  await article.locator('[data-go="topic/homes"]').tap();
  await article.locator('summary').tap();
  assert.match(await article.innerText(), /\$1\.20.*\$2\.40.*\$1\.20.*\$2\.40/s);
  await article.locator('[data-go="category/levels"]').tap();
  await article.locator('[data-go="levels/house-2"]').tap();
  assert.match(await article.innerText(), /\$1\.80 per resident/);
  await page.keyboard.press('Escape');
  await select(page, hall.id);
  assert.ok(await page.evaluate(([sx, sy]) => (window as GameWindow).tilebury.town.commit({
    tool: 'bulldoze', sx, sy, ex: sx + 1, ey: sy,
  }), [x + 3, y + 1]));
  assert.ok(await field.evaluate(el => el.matches('fieldset:disabled')), await field.innerText());
  assert.equal(await buttons.count(), 0);
  assert.ok(await page.evaluate(() => (window as GameWindow).tilebury.town.undo()));
  await check(2, true);
  // The first Hall is working again. A newly placed second one still can't
  // control the first one's bill.
  const second = await page.evaluate(([sx, sy]) => {
    const { town } = (window as GameWindow).tilebury;
    return town.commit({ tool: 'townhall', sx, sy, ex: sx, ey: sy }) && town.world.buildingAt(sx, sy).id;
  }, [x + 6, y - 1]);
  assert.ok(second);
  await select(page, second);
  assert.equal(await buttons.count(), 0);
});

test('admitted fans become one Budget gate, retail visits and a saved result, never Sandbox cash', async t => {
  for (const mode of ['budget', 'sandbox'] as const) {
    const { town, stadium, shop, hall, to } = civicTown(mode);
    if (mode === 'sandbox') {
      assert.ok(use(town, 'house', 30, 26));
      assert.ok(use(town, 'mall', 24, 17));
    }
    const retail = mode === 'sandbox' ? town.world.buildingAt(24, 17) : shop;
    const travel = to(32);
    const page = await open(t, town, mode === 'budget' ? 1160 : 360, 740);
    const rows = page.locator('#inspRows');
    await select(page, stadium.id);
    const arriving = await rows.innerText();
    assert.match(arriving, /Next kickoff\s*Apr 2031.*Fan travel now\s*Feb 2031.*Mar 2031/s);
    assert.ok(arriving.includes(`${travel.attendance} / ${travel.target}`));
    await advance(page, travel.kickoff);
    const live = await page.evaluate(([stadium, shop]) => {
      const { town } = (window as GameWindow).tilebury;
      return { game: town.matches.get(stadium)!.current!, shop: town.sim.operations.get(shop)!,
        income: town.sim.figures.operatingIncome, funds: town.funds };
    }, [stadium.id, retail.id]);
    assert.ok(live.game.attendance > travel.attendance && live.game.attendance < travel.target);
    const match = await rows.innerText();
    assert.match(match, /Match now\s*Apr 2031.*Next kickoff\s*Oct 2031/s);
    assert.ok(match.includes(`${live.game.attendance} / ${travel.target}`));
    assert.doesNotMatch(match, /full staff|Operating income|Ticket forecast\s*\$\S+\/mo/);
    if (mode === 'budget') {
      assert.ok(live.income && match.includes(fmtMoney(live.income)));
      await page.locator('#stFunds').tap();
      const sources = page.getByRole('region', { name: 'Operating income' });
      assert.ok((await sources.getByRole('row', { name: /Stadium/ }).innerText()).includes(fmtMoney(live.income)));
      assert.doesNotMatch(await sources.innerText(), /full staff/);
      await page.keyboard.press('Escape');
    } else {
      assert.doesNotMatch(match, /Taxes|Ticket forecast/);
      await select(page, hall.id);
      assert.equal(await page.locator('#townTax').count(), 0);
      await select(page, town.world.buildingAt(30, 26).id);
      assert.doesNotMatch(await page.locator('#houseGrowth').innerText(), /\$|tax/i);
    }
    await select(page, retail.id);
    assert.ok(live.shop.served && (await rows.innerText()).replace(/\s+/g, ' ').includes(`Stadium visitors ${live.shop.served}`));
    await reopen(page);
    await select(page, retail.id);
    await advance(page, travel.fullTime);
    assert.doesNotMatch(await rows.innerText(), /Stadium visitors/);
    await select(page, stadium.id);
    const result = await rows.innerText();
    assert.match(result, /Last match.*Apr 2031.*Win.*Last attendance/s);
    assert.ok(result.includes(`${live.game.attendance} of ${travel.target}`));
    if (mode === 'budget') assert.ok(result.includes(fmtMoney(live.income)));
    else assert.doesNotMatch(result, /ticket receipts|Taxes/i);
    await select(page, town.world.buildingAt(22, 19).id);
    assert.match(await page.locator('#inspFactors').innerText(), /\+ 8 Match result/);
    await page.locator('#stHappy').tap();
    assert.match(await page.locator('.stats-chips').innerText(), /Match result \+8/);
    await page.keyboard.press('Escape');
    await page.locator('.news-open').tap();
    for (const channel of [3, 6]) {
      await page.locator(`.news-ch[data-channel="${channel}"]`).tap();
      const news = await page.locator('#newsCard').innerText();
      assert.ok(news.includes('Sports') && news.includes(`Attendance: ${live.game.attendance} of ${travel.target}`));
      if (mode === 'sandbox') assert.doesNotMatch(news, /\$/);
    }
    await reopen(page);
    const settled = await page.evaluate(() => {
      const { town, ui } = (window as GameWindow).tilebury;
      return { games: town.news.items.filter(i => i.kind === 'match'), month: ui.cityHistory.report().months.at(-1)!,
        income: town.sim.figures.operatingIncome, funds: town.funds };
    });
    assert.equal(settled.games.length, 1);
    assert.equal(settled.games[0].receipts, live.income);
    assert.equal(settled.income, 0);
    assert.equal(settled.funds - live.funds, settled.month.net ?? 0);
  }
});

test('Odd events is independent, clears a live visit on pause and stays off after reload', async t => {
  const { town, park } = squirrelTrial(), home = town.world.buildingAt(22, 19);
  const page = await open(t, town);
  const rows = page.locator('#inspRows');
  await select(page, home.id);
  assert.ok((await rows.innerText()).includes(`${Math.round(town.sim.happiness(home))}%`));
  assert.match(await page.locator('#inspFactors').innerText(), /Squirrels/);
  await page.locator('#stHappy').tap();
  const residents = page.getByRole('tabpanel');
  assert.match(await residents.locator('.stats-chips').innerText(), /Squirrels/);
  assert.equal(await residents.locator('.stats-topic').count(), 6);
  assert.ok(await residents.evaluate(el => el.scrollWidth === el.clientWidth));
  await residents.getByRole('button', { name: /Show on map: Squirrels/ }).tap();
  assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.selectedId), park.id);
  assert.match(await rows.innerText(), /Squirrels.*Slower traffic until Aug 2031/s);
  const menu = page.locator('#btnMenu'), odd = page.locator('input[data-setting=oddEvents]');
  await menu.tap();
  assert.ok(await odd.isChecked());
  assert.doesNotMatch(await page.locator('#menu').innerText(), /release|debug/i);
  await odd.focus();
  await page.keyboard.press('Space');
  assert.ok(!await odd.isChecked() && !await page.locator('input[data-setting=fires]').isChecked());
  assert.doesNotMatch(await rows.innerText(), /Squirrels/);
  const state = () => page.evaluate(() => {
    const g = (window as GameWindow).tilebury, { town } = g;
    return [g.speedIndex, town.sim.tick, town.settings.oddEvents, town.squirrels, town.sim.stats.happy,
      town.news.items.filter(i => i.kind === 'squirrelsGone').map(i => i.reason)];
  });
  const ended = [0, town.sim.tick, false, null, town.sim.usualHappy, ['disabled']];
  assert.deepEqual(await state(), ended);
  await reopen(page);
  assert.deepEqual(await state(), ended);
  await menu.tap();
  assert.ok(!await odd.isChecked());
  await menu.tap();
  await select(page, home.id);
  assert.ok((await rows.innerText()).includes(`${Math.round(home.happy)}%`));
  assert.doesNotMatch(await page.locator('#inspFactors').innerText(), /Squirrels/);
  await advance(page, 50 * TICKS_PER_MONTH);
  assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.town.news.items.filter(i => i.kind === 'squirrels').length), 1);
});
