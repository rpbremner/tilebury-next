import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, SIM_STEP, TICKS_PER_MONTH, TOOL_GROUPS } from '../../src/core/config.js';
import type { CityOptions, Town } from '../../src/core/town.ts';
import { factoryRow } from '../fast/fixtures/factory-row.ts';
import { budgetTown, findSite, twoNetworkTown } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town;
    tool: string;
    selectedId: number;
    speedIndex: number;
    newCity(opts: CityOptions): void;
    setSpeed(index: number): void;
    setHover(point: { x: number; y: number } | null, screen: { x: number; y: number } | null): void;
    select(id: number): void;
    renderer: { centerOn(x: number, y: number): void; pan(x: number, y: number): void };
  };
};

test('demand bars and cards explain the paused town without changing it', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, home, shop } = twoNetworkTown();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url, 701);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
    await page.clock.resume();
    const bar = (group: string) => page.locator(`.rci[data-group="${group}"]`);
    const category = (group: string) => page.locator(`.cat[data-group="${group}"]`);
    const details = page.getByRole('dialog', { name: 'City Statistics' });
    const menu = page.locator('#flyout'), card = menu.locator('.tool-card[aria-hidden=false]');
    const choices = menu.locator('.choices .tool');
    const r = bar('homes'), c = bar('commerce');
    const current = () => page.evaluate(() => {
      const { tool, selectedId, speedIndex, town } = (window as GameWindow).tilebury;
      return { tool, selectedId, speedIndex, save: town.toSave() };
    });
    const before = await current();
    const culture = page.locator('#stCulture');
    assert.ok(await culture.isVisible());
    await culture.click();
    assert.match(await details.innerText(), /Occupied artist lofts.*Street Sculpture unlocks at 4 Culture/s);
    await page.keyboard.press('Escape');
    assert.ok(await culture.evaluate(b => b === document.activeElement));
    const letters = TOOL_GROUPS.flatMap(g => 'bar' in g ? [g.bar.toUpperCase()] : []);
    assert.deepEqual(await page.locator('.rci b').allTextContents(), letters);
    if (letters.includes('A')) {
      assert.deepEqual(letters, ['R', 'A', 'C', 'I']);
      const a = bar('farms');
      assert.equal(await a.evaluate(b => b.style.getPropertyValue('--stripe')), '#d79570');
      assert.equal(await bar('industry').evaluate(b => b.style.getPropertyValue('--stripe')), '#f0c94a');
      await a.hover();
      const tip = await page.locator('#tooltip').innerText();
      assert.match(tip, /Agriculture.*Residents \d+ .*Grown here 0 .*Imported \d+.*before imports/s);
      assert.doesNotMatch(tip, /click to open/i);
      await a.click();
      assert.match(await details.locator('[data-group="farms"]').innerText(), /Grocers cover it automatically/);
      assert.ok(await menu.isHidden());
      await page.keyboard.press('Escape');
    }
    await r.hover();
    assert.match(await page.locator('#tooltip').innerText(), /Jobs 32 .*Job seekers.*2 separate road networks/s);
    assert.doesNotMatch(await page.locator('#tooltip').innerText(), /click|open/i);
    assert.match(await r.getAttribute('aria-label') ?? '', /Opens demand details/);
    assert.equal(await r.getAttribute('aria-controls'), 'dialog');
    await r.click();
    assert.ok(await menu.isHidden());
    assert.ok(await page.locator('#tooltip').isHidden());
    assert.deepEqual(await details.locator('.stats-bar-letter').allTextContents(), letters);
    assert.match(await details.innerText(), /Jobs 32 .*Job seekers.*2 separate road networks/s);
    assert.equal(await details.locator('[data-tool], [data-open], .stats-demand button').count(), 0);
    await page.keyboard.press('Escape');
    assert.ok(await r.evaluate(b => b === document.activeElement));
    for (const key of ['Space', 'Enter']) {
      await c.focus();
      await page.keyboard.press(key);
      assert.ok(await details.isVisible());
      assert.ok(await menu.isHidden());
      const commerce = details.locator('.stats-bar[data-group="commerce"]');
      assert.equal(await commerce.getAttribute('data-neg'), '0');
      assert.match(await commerce.innerText(), /Needs shops.*jobs 32.*8 homes \(16 residents\) without a working shop/s);
      await details.getByRole('button', { name: 'Close' }).click();
      assert.ok(await c.evaluate(b => b === document.activeElement));
    }
    assert.deepEqual(await current(), before);
    await category('homes').click();
    assert.match(await card.innerText(), /6 residents.*Pollution output: 0/s);
    assert.doesNotMatch(await card.innerText(), /Homes \(R\)|R bar/);
    await category('homes').click();
    assert.ok(await menu.isHidden());
    assert.equal(await c.locator('i').evaluate(i => getComputedStyle(i).backgroundColor), 'rgb(90, 169, 240)');
    await c.hover();
    assert.match(await page.locator('#tooltip').innerText(), /Guide only/);
    for (const [group, tip] of [['farms', /^Agriculture\s+Crop Farm, Livestock Farm, .*Orchard/], ['land', /^Landscape\s+Plant Trees, /], ['services', /^Services\s+Safety/]] as const) {
      await category(group).hover();
      assert.match(await page.locator('#tooltip').innerText(), tip);
    }
    await category('homes').click();
    await menu.getByRole('button', { name: 'Commerce' }).click();
    assert.deepEqual(await choices.evaluateAll(buttons => buttons.map(b => b.getAttribute('aria-label'))),
      ['Shop', 'Gas Station', 'Office Tower', 'Shopping Mall', 'Diner', 'Supermarket', 'Movie Theater', 'Nightclub', 'Hotel',
        'Broadcast Center', 'Corporate Headquarters']);
    const top = (await choices.first().boundingBox())!.y, mall = menu.getByRole('menuitemradio', { name: 'Shopping Mall' });
    await choices.last().hover();
    assert.match(await card.innerText(), /Locked.*Corporate Headquarters.*800 jobs/s);
    await mall.hover();
    assert.match(await card.innerText(), /Shopping Mall.*240 jobs.*\$8,000.*free to run/s);
    assert.equal((await choices.first().boundingBox())!.y, top);
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.tool), 'shop');
    await mall.click();
    assert.ok(await menu.isHidden());
    assert.equal(await page.locator('.cat[data-group="commerce"]').getAttribute('data-shows'), 'mall');
    await page.keyboard.press('5');
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.tool), 'factory');
    await page.evaluate(({ x, y }) => (window as GameWindow).tilebury.setHover({ x: x + 5, y: y + 3 }, { x: 300, y: 350 }), home);
    assert.match(await page.locator('#cursorLabel').innerText(), /80 jobs on these roads.*More smoke for .*residents.*smoke-free today/s);
    await page.evaluate(() => (window as GameWindow).tilebury.setHover(null, null));
    await page.keyboard.press('Escape');
    await page.evaluate(id => (window as GameWindow).tilebury.select(id), home.id);
    const inspector = page.locator('#inspector');
    assert.match(await inspector.innerText(),
      /Homes \u00b7 Cottage, level 1 of 3.*add workplaces on these roads \(or connect them to the rest of town\).*0 jobs.*\u2212 25 Unemployment/s);
    assert.equal(await page.locator('#inspNote').textContent(), '', 'the growth advice already gives the job note');
    await page.evaluate(id => (window as GameWindow).tilebury.select(id), shop.id);
    assert.match(await inspector.innerText(), /Taxes.*\$0\.75\/mo.*3 job seekers .* 32 jobs.*Short of workers/s);
    await c.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.selectedId), shop.id);
    await category('commerce').click();
    const result = await page.evaluate(id => {
      const { town } = (window as GameWindow).tilebury;
      town.demolish(id);
      return { tick: town.sim.tick, funds: town.funds };
    }, shop.id);
    assert.deepEqual(result, { tick: town.sim.tick, funds: town.funds });
    assert.match(await menu.innerText(), /Commerce jobs 24/);
    assert.match(await page.locator('#stJobs').innerText(), /\/ 24/);
    assert.equal(await c.locator('i').evaluate(i => getComputedStyle(i).backgroundColor), 'rgb(90, 169, 240)');
    await choices.first().click();
    await page.keyboard.press('Space');
    assert.ok(await page.locator('#speedButtons [data-speed="1"].active').isVisible());
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('Services keeps one shelf open as Culture arrives; touch can place the earned sculpture', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, to } = factoryRow();
    to(31);
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 740 } });
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url + '?renderer=canvas', 703);
    page.setDefaultTimeout(5000);
    await page.evaluate(() => {
      const game = (window as GameWindow).tilebury;
      game.setSpeed(0);
      game.town.settings.fires = false;
      game.renderer.centerOn(19.5, 24.5);
    });
    await page.clock.resume();
    const tool = () => page.evaluate(() => (window as GameWindow).tilebury.tool);
    const build = page.locator('.cat[data-group="build"]'), menu = page.locator('#flyout');
    const shelf = menu.getByRole('combobox', { name: 'Services' });
    const card = menu.locator('.tool-card[aria-hidden=false]');
    const sculpture = menu.getByRole('menuitemradio', { name: 'Street Sculpture' });
    assert.match(await page.locator('#stPop').innerText(), /Village.*1,000/s);
    await build.tap();
    await menu.getByRole('tab', { name: 'Services' }).tap();
    assert.equal(await shelf.inputValue(), 'parks');
    await menu.getByRole('button', { name: 'Public Art' }).tap();
    assert.equal(await shelf.inputValue(), 'public_art');
    assert.equal(await menu.getByRole('menuitemradio').count(), 6);
    assert.match(await card.innerText(), /Locked: 4 Culture.*Street Sculpture/s);
    assert.ok(await sculpture.isDisabled());
    await sculpture.focus();
    await page.keyboard.press('Enter');
    assert.equal(await tool(), 'inspect');
    await page.evaluate(({ step, ticks }) => {
      const { town } = (window as GameWindow).tilebury;
      for (let i = 0; i < ticks; i++) town.update(step, 1);
    }, { step: SIM_STEP, ticks: 3 * TICKS_PER_MONTH });
    assert.ok(await sculpture.evaluate(b => document.activeElement === b));
    assert.equal(await menu.locator('#menuCulture').innerText(), 'Culture: 8');
    assert.ok(await page.locator('#stCulture').isHidden());
    assert.equal(await page.locator('#popCulture').innerText(), '8');
    assert.match(await page.locator('#popCulture').getAttribute('title') ?? '', /Sculpture Garden at 12/);
    assert.ok(await sculpture.isEnabled());
    assert.doesNotMatch(await card.innerText(), /Locked/);
    await sculpture.tap();
    assert.equal(await tool(), 'street_sculpture');
    assert.equal(await sculpture.getAttribute('aria-checked'), 'true');
    await sculpture.tap();
    await page.touchscreen.tap(180, 370);
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.town.world.buildingAt(19, 24)?.type), BT.STREET_SCULPTURE);
    await page.locator('#stPop').tap();
    const dialog = page.getByRole('dialog');
    assert.match(await dialog.innerText(), /Village.*Town \(1,000 residents\).*Culture\s+8.*Public Art.*Street Sculpture.*Unlocked.*Fountain.*Locked/is);
    await page.keyboard.press('Escape');
    await page.locator('#btnMenu').tap();
    await page.getByRole('button', { name: 'Encyclopedia' }).tap();
    await dialog.locator('[data-go="category/effects"]').tap();
    assert.match(await dialog.locator('[data-go="effects/lofts"]').innerText(), /Smokestack Lofts.*Seen/s);
    assert.doesNotMatch(await dialog.locator('[data-go="effects/riot"]').innerText(), /Riots/);
    await page.keyboard.press('Escape');
    await page.evaluate(() => (window as GameWindow).tilebury.newCity({
      name: 'New', size: 'small', style: 'island', relief: 'flat', seed: 243, mode: 'sandbox',
    }));
    assert.equal(await tool(), 'inspect');
    await build.tap();
    assert.equal(await shelf.inputValue(), 'parks');
    assert.equal(await tool(), 'park');
    await shelf.focus();
    await page.keyboard.press('End');
    assert.equal(await shelf.inputValue(), 'public_art');
    assert.ok(await sculpture.isDisabled());
    await page.keyboard.press('Escape');
    assert.ok(await menu.isHidden());
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('touch and pen can read and dismiss a card without buying it; mouse placement still takes one click', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town } = budgetTown(), { x, y } = findSite(town, 3, 3);
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 740 } });
    await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
    const { page, errors } = await openGame(context, site.url, 702);
    page.setDefaultTimeout(5000);
    await page.evaluate(({ x, y }) => {
      const game = (window as GameWindow).tilebury;
      game.setSpeed(0);
      game.renderer.centerOn(x + 0.5, y + 0.5);
      game.renderer.pan(0, -180);
    }, { x, y });
    await page.clock.resume();
    const menu = page.locator('#flyout'), build = page.locator('.cat[data-group="build"]');
    const balance = () => page.evaluate(() => (window as GameWindow).tilebury.town.funds);
    await page.locator('.rci[data-group="industry"]').tap();
    assert.ok(await menu.isHidden());
    assert.match(await page.getByRole('dialog').innerText(), /Industrial jobs.*Guide only/s);
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).tap();
    assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.tool), 'inspect');
    await build.tap();
    const farmGroup = TOOL_GROUPS.find(g => g.id === 'farms')!, agriculture = 'bar' in farmGroup;
    const order = agriculture ? ['homes', 'farms', 'commerce', 'industry'] : ['homes', 'commerce', 'industry', 'farms'];
    assert.deepEqual(await menu.getByRole('tab').evaluateAll(tabs => tabs.slice(0, 4).map(t => t.id)), order.map(g => `tab-${g}`));
    await menu.getByRole('tab', { name: 'Homes' }).press('ArrowRight');
    assert.equal(await menu.getByRole('tab', { selected: true }).getAttribute('id'), `tab-${order[1]}`);
    await menu.getByRole('tab', { name: agriculture ? 'Agriculture' : 'Farms' }).tap();
    assert.equal(await menu.getByRole('menuitemradio').count(), agriculture ? 12 : 9);
    assert.equal(await menu.locator('[data-tool^="sheep_farm_"]').count(), agriculture ? 0 : 3);
    await menu.locator('[data-tool="crop_farm_3"]').press('ArrowDown');
    assert.ok(await menu.locator('[data-tool="livestock_farm_3"]').evaluate(b => b === document.activeElement));
    await page.keyboard.press('ArrowUp');
    assert.ok(await menu.locator('[data-tool="crop_farm_3"]').evaluate(b => b === document.activeElement));
    await menu.getByRole('tab', { name: 'Industry' }).tap();
    assert.match(await menu.innerText(), /Guide only.*Factory.*80 jobs.*Pollution output: 1\.2.*46 happiness points/s);
    await menu.getByRole('tab', { name: 'Services' }).tap();
    await menu.locator('[data-tool="park"]').tap();
    assert.match(await menu.innerText(), /No road needed.*\$150.*\$10\/mo/s);
    assert.ok(await menu.isVisible());
    await page.touchscreen.tap(180, 190);
    assert.ok(await menu.isHidden());
    assert.equal(await balance(), town.funds);
    const hold = { pointerType: 'touch', pointerId: 31, button: 0, clientX: 180, clientY: 190 };
    await page.locator('#view').dispatchEvent('pointerdown', hold);
    assert.match(await page.locator('#cursorLabel').innerText(), /park bonus/);
    await page.locator('#view').dispatchEvent('pointercancel', hold);
    assert.ok(await page.locator('#cursorLabel').isHidden());
    assert.equal(await balance(), town.funds);
    await page.touchscreen.tap(180, 190);
    assert.equal(await balance(), town.funds - 150);
    await build.tap();
    assert.equal(await menu.getByRole('tab', { name: 'Services' }).getAttribute('aria-selected'), 'true');
    const pen = { pointerType: 'pen', pointerId: 34, button: 0, clientX: 180, clientY: 190 };
    await page.locator('#view').dispatchEvent('pointerdown', pen);
    await page.locator('#view').dispatchEvent('pointerup', pen);
    assert.ok(await menu.isHidden());
    await page.keyboard.press('Control+z');
    assert.equal(await balance(), town.funds);
    await build.click();
    await page.mouse.click(180, 190);
    assert.equal(await balance(), town.funds - 150);
    for (const width of [320, 640, 641, 861, 1151]) {      await page.setViewportSize({ width, height: 640 });
      assert.equal(await build.isVisible(), width <= 640);
      assert.ok(await page.locator('#toolbar').evaluate(t => t.scrollWidth === t.clientWidth));
      assert.ok(await page.locator('.rci').evaluateAll(bars => bars.every(b => b.clientWidth >= 24 && b.clientHeight >= 24)));
    }
    const cardFits = () => menu.evaluate(fly => {
      const card = fly.querySelector('.tool-card[aria-hidden=false]')!.getBoundingClientRect();
      const panel = fly.getBoundingClientRect();
      return card.top >= panel.top && card.bottom <= panel.bottom && card.left >= panel.left && card.right <= panel.right;
    });
    await page.mouse.move(2, 2); // A pointer left over the menu would show the card under it.
    for (const [width, height] of [[740, 360], [844, 390], [915, 412], [568, 320]]) {
      await page.setViewportSize({ width, height });
      if (width <= 640) {
        await build.tap();
        await menu.getByRole('tab', { name: 'Homes' }).tap();
      } else await page.locator('.cat[data-group="homes"]').tap();
      assert.ok(await cardFits(), `Homes card at ${width}x${height}`);
      if (width <= 640) await menu.getByRole('tab', { name: 'Services' }).tap();
      else await page.locator('.cat[data-group="services"]').tap();
      await menu.getByRole('combobox', { name: 'Services' }).selectOption('safety');
      await menu.locator('[data-tool="police"]').tap();
      assert.ok(await cardFits(), `Police card at ${width}x${height}`);
      await page.keyboard.press('Escape');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('on phones every menu leaves room to tap the map, even in a wide font, and only long cards scroll', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const save = JSON.stringify(budgetTown().town.toSave());
    for (const [width, height] of [[360, 740], [390, 780], [430, 932]]) {
      const context = await browser.newContext({ hasTouch: true, viewport: { width, height } });
      await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, save]);
      const { page, errors } = await openGame(context, site.url, 703);
      await page.evaluate(() => (window as GameWindow).tilebury.setSpeed(0));
      await page.clock.resume();
      const menu = page.locator('#flyout'), cards = menu.locator('.cards'), shelf = menu.getByRole('combobox', { name: 'Services' });
      await page.locator('.cat[data-group="build"]').tap();
      for (const font of ['', '"DejaVu Sans", Verdana, sans-serif']) {
        if (font) await page.addStyleTag({ content: `* { font-family: ${font} !important; }` });
        const roomy = async (name: string) => {
          const { gap, over } = await menu.evaluate(el => ({
            gap: el.getBoundingClientRect().top - document.querySelector('.news-bar')!.getBoundingClientRect().bottom, over: el.scrollHeight - el.clientHeight,
          }));
          assert.ok(gap >= 44 && over <= 1, `${name} at ${width}x${height} in ${font || 'the default font'}: ${gap} px above it, ${over} px too long`);
        };
        for (const group of ['homes', 'farms', 'commerce', 'industry', 'services']) {
          await menu.locator(`#tab-${group}`).tap();
          if (group !== 'services') await roomy(group);
          else for (const id of await shelf.locator('option').evaluateAll(options => options.map(o => (o as HTMLOptionElement).value))) {
            await shelf.selectOption(id);
            await roomy(id);
          }
        }
      }
      await menu.locator('#tab-commerce').tap();
      const below = () => cards.evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight]);
      await menu.locator('[data-tool="headquarters"]').tap({ force: true }); // Locked, but it still shows its card.
      assert.ok((await below())[1] > 1, 'the longest card scrolls');
      await cards.evaluate(el => { el.scrollTop = 999; });
      await menu.locator('[data-tool="shop"]').tap();
      assert.deepEqual(await below(), [0, 0], 'a short one fits, from the top');
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});
