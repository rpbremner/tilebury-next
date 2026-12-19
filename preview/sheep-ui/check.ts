import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import { launch, watch } from '../../tests/browser/lib/browser.ts';

const out = join(import.meta.dirname, 'out');
const url = pathToFileURL(join(out, 'tilebury-farms.html')).href;
const browser = await launch();

async function shot(page: Page, name: string) {
  if (!process.argv.includes('--shots')) return;
  await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled' });
}

async function open(width: number, height: number, hasTouch: boolean) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch, offline: true });
  const errors = watch(page);
  page.on('request', req => { if (req.url() !== url) errors.push(req.url()); });
  page.setDefaultTimeout(4000);
  await page.goto(url);
  assert.deepEqual(errors, []);
  return { page, errors };
}

async function checkPalette(page: Page) {
  const geometry = await page.locator('#flyout').evaluate(el => {
    const box = el.getBoundingClientRect();
    const card = el.querySelector('.tool-card[aria-hidden=false]')!.getBoundingClientRect();
    const buttons = el.querySelector('.choices')!.getBoundingClientRect();
    const close = el.querySelector('.close')!.getBoundingClientRect();
    return {
      separated: buttons.right <= card.left || buttons.bottom <= card.top,
      cardVisible: card.top >= box.top && card.bottom <= box.bottom + 1 && card.right <= box.right,
      closeVisible: close.top >= box.top - 1 && close.right <= box.right,
      fits: el.scrollWidth <= el.clientWidth,
    };
  });
  assert.ok(Object.values(geometry).every(Boolean), `${JSON.stringify(page.viewportSize())}: ${JSON.stringify(geometry)}`);
}

try {
  const { page, errors } = await open(1280, 800, false);
  const menu = page.locator('#flyout'), card = menu.locator('.tool-card[aria-hidden=false]');
  const choices = menu.getByRole('menuitemradio');
  await shot(page, 'desktop');
  await checkPalette(page);
  assert.equal(await choices.count(), 9);
  const top = (await choices.first().boundingBox())!.y;
  await choices.first().hover();
  assert.match(await card.innerText(), /Small Crop Farm.*2×2.*free to run.*stays a farm/s);
  assert.equal((await choices.first().boundingBox())!.y, top);
  await choices.last().click();
  assert.ok(await menu.isHidden());
  assert.match(await page.locator('#flag').innerText(), /Place Sheep Farm.*4×4/);
  await page.keyboard.press('Escape');
  await page.locator('#build').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowLeft');
  assert.match(await card.innerText(), /Medium Sheep Farm/);
  await page.keyboard.press('Enter');
  await page.locator('#plot').click();
  await page.locator('#play').click();
  const growth = page.locator('#growth [aria-current]');
  assert.equal(await growth.textContent(), 'New plot');
  await page.locator('#step').click();
  assert.equal(await growth.textContent(), 'Growing');
  await shot(page, 'growing');
  await page.locator('#step').click();
  assert.equal(await growth.textContent(), 'Grown');
  await page.locator('#step').click();
  await shot(page, 'first-trade');
  assert.equal(await page.locator('#date').innerText(), 'May 2026');
  assert.match(await page.locator('#inventory').innerText(), /Shop.*Apr 2026.*Secondhand Fiddle.*Pawn tag/s);
  assert.match(await page.locator('#notice').innerText(), /Secondhand Fiddle/);
  await page.locator('#news').click();
  await shot(page, 'news');
  const first = page.locator('.news-list li').first();
  assert.match(await first.innerText(), /Flock from the Sheep Farm traded with the Shop for Secondhand Fiddle\./);
  await first.getByRole('button').click();
  assert.equal(await page.locator('#inventory .slip').count(), 1);
  await page.locator('#step').click();
  await page.locator('#step').click();
  assert.equal(await page.locator('#inventory .slip').count(), 3);
  await page.locator('#light').click();
  await shot(page, 'change');
  assert.equal(await page.locator('#site-title').innerText(), 'Wool Mill');
  assert.match(await page.locator('#notice').innerText(), /Sheep reassigned to inventory.*Last trade: Backyard Telescope/s);
  assert.ok(await page.locator('#step').isDisabled());
  await page.locator('#news').click();
  await page.getByRole('button', { name: 'Show on map' }).nth(1).click();
  assert.ok(await page.locator('#inspector').isVisible(), 'the changed use retained the farm site ID');
  assert.equal(await page.locator('#site-title').innerText(), 'Wool Mill');
  await page.locator('#build').click();
  await page.locator('#flyout .close').click();
  assert.equal(await page.locator('#inventory .slip').count(), 3);
  await page.locator('#restart').click();
  assert.equal(await page.locator('#inventory .slip').count(), 0);
  assert.deepEqual(errors, []);
  await page.close();

  const phone = await open(390, 844, true);
  const p = phone.page;
  const farm = p.getByRole('menuitemradio', { name: /Medium Sheep Farm/ });
  await shot(p, 'phone-menu');
  await farm.tap();
  assert.ok(await p.locator('#flyout').isVisible());
  await p.locator('#plot').tap();
  assert.ok(await p.locator('#flyout').isHidden());
  assert.ok(await p.locator('#inspector').isHidden());
  await p.locator('#plot').tap();
  await p.locator('#play').tap();
  await p.locator('#step').tap();
  await p.locator('#step').tap();
  await p.locator('#step').tap();
  await shot(p, 'phone-barn');
  assert.match(await p.locator('#notice').innerText(), /Secondhand Fiddle/);
  await p.locator('#news').tap();
  await shot(p, 'phone-news');
  await p.getByRole('button', { name: 'Show on map' }).tap();
  assert.equal(await p.locator('#inventory .slip').count(), 1);
  await p.locator('#build').tap();
  for (const [width, height] of [[320, 568], [360, 640], [640, 760], [641, 760], [568, 320], [740, 360], [915, 412]]) {
    await p.setViewportSize({ width, height });
    await shot(p, `menu-${width}`);
    assert.equal(await p.locator('#build').innerText(), width <= 640 ? 'Build' : 'Farms');
    await checkPalette(p);
    assert.ok(await p.locator('#toolbar').evaluate(el => el.scrollWidth <= el.clientWidth), `Dock width at ${width}`);
    const choice = p.getByRole('menuitemradio', { name: /Large Livestock/ });
    await choice.tap();
    assert.match(await p.locator('.tool-card[aria-hidden=false]').innerText(), /4×4.*mix of animals/s);
    await checkPalette(p);
    await farm.tap();
    assert.ok(await p.locator('#flyout').isVisible());
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await farm.tap();
  assert.ok(await p.locator('#flyout').isHidden());
  await p.locator('#build').tap();
  await p.getByRole('menuitemradio', { name: /Small Crop Farm/ }).tap();
  await p.locator('#plot').tap();
  await p.locator('#plot').tap();
  await p.locator('#step').tap();
  await p.locator('#step').tap();
  assert.equal(await p.locator('#site-title').innerText(), 'Crop Farm');
  assert.ok(await p.locator('#step').isDisabled() && await p.locator('#barn').isHidden());
  assert.deepEqual(phone.errors, []);
  await p.close();

  const automatic = await open(1120, 680, false);
  const a = automatic.page;
  await a.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'dark' });
  await a.clock.install();
  await a.reload();
  await a.locator('#play').click();
  for (let i = 0; i < 3; i++) await a.clock.fastForward(3000);
  assert.equal(await a.locator('#inventory .slip').count(), 1);
  assert.equal(await a.locator('#notice').innerText(), '');
  await a.clock.fastForward(4400);
  assert.match(await a.locator('#notice').innerText(), /Secondhand Fiddle/);
  await a.locator('#inspector .close').click();
  await a.clock.fastForward(5600);
  await a.clock.fastForward(9600);
  await a.clock.fastForward(500);
  assert.match(await a.locator('#flag').textContent() ?? '', /Wool Mill/);
  await a.locator('#news').click();
  assert.equal(await a.getByRole('button', { name: 'Show on map' }).count(), 4);
  await a.getByRole('button', { name: 'View notice' }).nth(1).click();
  assert.match(await a.locator('#notice').innerText(), /Music Production Studio.*backup singers/s);
  await a.emulateMedia({ reducedMotion: 'reduce' });
  await a.locator('#restart').click();
  for (let i = 0; i < 3; i++) await a.clock.fastForward(3000);
  assert.equal(await a.locator('#inventory .slip').count(), 1);
  assert.match(await a.locator('#notice').innerText(), /Secondhand Fiddle/);
  assert.deepEqual(automatic.errors, []);
  console.log('Passed: offline desktop, keyboard, touch, growth, barn, notices and news.');
} finally {
  await browser.close();
}
