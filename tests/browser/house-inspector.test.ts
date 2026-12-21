import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, SIM_STEP, TAX_PER_RESIDENT, TAX_PER_WORKER, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { Town } from '../../src/core/town.ts';
import { buildingCard } from '../../src/ui/build-info.ts';
import { taxText } from '../../src/ui/inspector.ts';
import { marketStreet } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { serveGame } from './lib/server.ts';

type GameWindow = typeof window & {
  tilebury: {
    town: Town; setSpeed(speed: number): void; select(id: number): void; update(dt: number): void;
  };
};

// The shared street at the end of June, with the town's settings as the fast tests run it.
function june(mode: 'budget' | 'sandbox') {
  const example = marketStreet(mode);
  example.to(6);
  return example;
}

async function open(context: import('playwright').BrowserContext, url: string, save: unknown, seed: number) {
  await context.addInitScript(([key, text]) => localStorage.setItem(key, text), [SAVE_KEY, JSON.stringify(save)]);
  const opened = await openGame(context, url, seed);
  await opened.page.evaluate(() => {
    const g = (window as GameWindow).tilebury;
    g.setSpeed(0);
    Object.assign(g.town.settings, { fires: false, dayNight: false });
  });
  return opened;
}

test('the inspector shows each House\u2019s level, capacity, taxes and needs, and follows it as it grows', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, west, east, x, y } = june('budget');
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const { page, errors } = await open(context, site.url, town.toSave(), 931);
    page.setDefaultTimeout(5000);
    const select = (id: number) => page.evaluate(i => (window as GameWindow).tilebury.select(i), id);
    const months = (n: number) => page.evaluate(({ ticks, dt }) => {
      const g = (window as GameWindow).tilebury;
      g.setSpeed(1);
      for (let i = 0; i < ticks; i++) g.update(dt);
      g.setSpeed(0);
    }, { ticks: n * TICKS_PER_MONTH, dt: SIM_STEP });
    const sub = page.locator('#inspSub'), rows = page.locator('#inspRows'), growth = page.locator('#houseGrowth');
    const current = page.locator('#houseLevels [aria-current="step"]');
    const homes = buildingCard(BUILDINGS[BT.HOUSE]).category;

    await select(east.id);
    assert.equal(await sub.innerText(), `${homes} \u00b7 Cottage, level 1 of 3`);
    assert.equal(await current.innerText(), 'Cottage');
    const portrait = page.locator('#inspector .insp-thumb');
    const pictures = await page.locator('#houseLevels img').evaluateAll(images => images.map(img => img.getAttribute('src')));
    assert.equal(pictures.length, 3);
    assert.ok(pictures.every(Boolean));
    assert.equal(new Set(pictures).size, 3, 'each level has its own artwork');
    assert.equal(await portrait.getAttribute('src'), pictures[0]);
    assert.match(await rows.innerText(), new RegExp(`Residents\\s*${east.occ} / 6.*Taxes\\s*\\${taxText(east.occ * 1.5)}/mo`, 's'));
    assert.match(await growth.innerText(),
      /Next: Family Home\s*0 of 6 months\s*Room for 9 residents at \$2 each.*Needs:\s*Working shop nearby.*To grow, build a Shop within 6 tiles\./s);

    await select(west.id);
    assert.equal(await sub.innerText(), `${homes} \u00b7 Family Home, level 2 of 3`);
    assert.match(await rows.innerText(), new RegExp(`Residents\\s*${west.occ} / 9.*Taxes\\s*\\${taxText(west.occ * 2)}/mo`, 's'));
    assert.match(await growth.innerText(), /Next: Townhouses.*Needs:\s*Police cover.*Needs:\s*Fire cover.*build a Police Station and a Fire Station nearby\./s);

    await select(east.id);
    assert.ok(await page.evaluate(({ sx, sy }) => (window as GameWindow).tilebury.town.commit({ tool: 'shop', sx, sy, ex: sx, ey: sy }),
      { sx: x + 9, sy: y }));
    assert.match(await growth.innerText(), /Needs:\s*Working shop nearby.*a new Shop counts once it has workers\./s,
      'the new Shop hires before it counts');
    await months(1);
    assert.match(await growth.innerText(), /1 of 6 months.*Can grow in 5 months if nothing changes\./s);
    assert.doesNotMatch(await growth.innerText(), /Needs:/);
    await months(5);
    assert.equal(await sub.innerText(), `${homes} \u00b7 Family Home, level 2 of 3`);
    assert.equal(await current.innerText(), 'Family Home');
    assert.equal(await portrait.getAttribute('src'), pictures[1], 'the selected House keeps its style as it grows');
    assert.match(await rows.innerText(), /Residents\s*\d+ \/ 9/);

    await page.keyboard.press('h');
    const guide = page.getByRole('dialog'), article = guide.locator('article');
    await guide.locator('[data-go="topic/homes"]').dispatchEvent('click');
    assert.equal(await article.locator('.guide-levels img').count(), 3);
    assert.doesNotMatch(await article.innerText(), /months in a row/, 'keep the checklist behind its summary');
    await article.locator('summary').dispatchEvent('click');
    const help = await article.innerText();
    assert.match(help, /A House starts as a Cottage for 6 residents .* Family Home for 9, then Townhouses for 12/);
    assert.match(help, /Residents pay \$1\.50 a month each in taxes, \$2 in a Family Home and \$2\.50 in Townhouses\./);
    assert.match(help, /6 months in a row with happiness of 60.*12 more months with happiness of 72.*below 45.*below 57/);
    await article.locator('.guide-crumb').dispatchEvent('click');
    await guide.locator('[data-go="topic/money"]').dispatchEvent('click');
    const money = await article.innerText();
    assert.ok(money.includes(taxText(TAX_PER_RESIDENT)) && money.includes(taxText(TAX_PER_WORKER)));
    assert.match(money, /more as Houses grow/);
    await guide.getByRole('tab', { name: 'Encyclopedia' }).dispatchEvent('click');
    await guide.locator('[data-go="category/buildings"]').dispatchEvent('click');
    await article.locator('[data-go="buildings/house"]').dispatchEvent('click');
    assert.equal(await article.locator('h3').innerText(), 'House');
    assert.equal(await article.locator('kbd').innerText(), '1');
    assert.match(await article.innerText(), /6 residents, up to 12/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});

test('on phones the House inspector keeps its header and growth in view, and nothing spills sideways', async () => {
  const site = await serveGame(), browser = await launch();
  try {
    const { town, west } = june('sandbox');
    const context = await browser.newContext({ hasTouch: true, viewport: { width: 360, height: 740 } });
    const { page, errors } = await open(context, site.url, town.toSave(), 932);
    await page.evaluate(id => (window as GameWindow).tilebury.select(id), west.id);
    assert.doesNotMatch(await page.locator('#inspRows').innerText(), /Taxes/, 'Sandbox collects no taxes');
    const layout = () => page.locator('#inspector').evaluate(panel => {
      const body = panel.querySelector('.insp-body')!, box = panel.getBoundingClientRect(), view = body.getBoundingClientRect();
      const head = panel.querySelector('.insp-head')!.getBoundingClientRect();
      const next = panel.querySelector('#houseGrowth .growth-head')!.getBoundingClientRect();
      return {
        inside: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
        header: head.top >= box.top && head.bottom <= view.top + 1,
        sideways: body.scrollWidth - body.clientWidth,
        nextShown: next.top >= view.top && next.bottom <= view.bottom,
      };
    });
    assert.deepEqual(await layout(), { inside: true, header: true, sideways: 0, nextShown: true }, 'portrait');
    for (const [width, height] of [[740, 360], [568, 320]]) {
      await page.setViewportSize({ width, height });
      const { inside, header, sideways } = await layout();
      assert.deepEqual({ inside, header, sideways }, { inside: true, header: true, sideways: 0 }, `${width}x${height}`);
    }
    await page.keyboard.press('?');
    const guide = page.getByRole('dialog'), article = guide.locator('article');
    await guide.locator('[data-go="topic/homes"]').dispatchEvent('click');
    await article.locator('summary').dispatchEvent('click');
    assert.match(await article.innerText(), /Family Home.*60.*Townhouses.*72/s);
    assert.doesNotMatch(await article.innerText(), /tax|\$/i);
    await article.locator('[data-go="category/levels"]').dispatchEvent('click');
    await article.getByRole('button', { name: 'Family Home' }).dispatchEvent('click');
    assert.match(await article.innerText(), /9 residents.*6 months in a row.*60.*45/s);
    assert.doesNotMatch(await article.innerText(), /tax|\$/i);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await site.close();
  }
});
