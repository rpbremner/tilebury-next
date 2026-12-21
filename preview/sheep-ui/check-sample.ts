// Separate from the offline bundle. Point this at Coordination's sheep worktree.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { earlier, plots, story } from './examples.ts';
import { barn, tradeNotice } from '../../src/ui/farm-reports.ts';
import { fmtMoney } from '../../src/core/util.js';

if (!process.argv[2]) throw new Error('Pass the worktree containing the shared sheep example.');
const load = (path: string) => import(pathToFileURL(resolve(process.argv[2], path)).href);
const { savedFarm, newsEvent, flockEvent, city, farm } = await load('tests/fast/fixtures/sheep-trade.ts');
const { tradeItem } = await load('src/core/trade-items.ts');
const { headline } = await load('src/core/news.ts');
const plot = plots.find(p => p.kind === 'sheep' && p.size === farm.size)!;
const first = story(plot).find(s => s.farm?.receipts.length === 1)!;
const site = { ...farm, farm: savedFarm };
const before = structuredClone(savedFarm);
const row = tradeNotice(newsEvent, tradeItem);
assert.ok(row);
assert.equal(first.farm?.stage, savedFarm.stage);
assert.equal(newsEvent.item.siteId, farm.id);
assert.equal(row.headline, headline(newsEvent.item, city.name));
assert.deepEqual(first.news, [row]);
assert.deepEqual(barn(site, tradeItem), [row]);
assert.equal(tradeNotice(flockEvent, tradeItem), null);
assert.equal(tradeNotice({ type: 'news', item: { id: 2, month: 4, year: city.year, kind: 'debt' } }, tradeItem), null);
assert.deepEqual(barn(site, tradeItem), [row]);
assert.deepEqual(savedFarm, before);
console.log('Shared example: barn, trade notice and headline agree. The flock adds nothing.');

// The second checkpoint keeps the original site and its receipts when its use changes.
const { BUILDINGS, BT, outcomeType } = await load('src/core/catalog.ts');
if (outcomeType) {
  const { TICKS_PER_MONTH, TOOL_BY_ID } = await load('src/core/config.js');
  for (const p of plots) {
    const def = BUILDINGS[BT[`${p.kind.toUpperCase()}_FARM_${p.size}`]];
    assert.equal(`${p.sizeName} ${p.name}`, def.name);
    assert.equal(p.price, fmtMoney(def.cost));
    assert.equal(p.jobs, def.jobs);
    assert.equal(p.does, def.does);
    assert.equal(p.build, def.build);
    assert.ok(def.needsRoad && def.needsStaff);
    assert.equal(Object.hasOwn(TOOL_BY_ID, def.key), p.kind !== 'sheep');
  }
  const last = story(plot).at(-1)!;
  assert.ok(last.result);
  assert.deepEqual(barn({ id: farm.id, tradeHistory: last.tradeHistory }, tradeItem), last.news.slice(1));
  const outcomes: Record<string, string> = { mill: 'wool_mill', petting: 'petting_farm', space: 'space_center' };
  for (const r of [last.result, ...earlier]) {
    const buildingType = outcomeType(outcomes[r.icon] ?? r.icon, plot.size);
    assert.equal(r.headline, headline({ kind: 'transformation', buildingType }, city.name));
  }

  // Read the actual Meadowbank test site across both closes. The later items in
  // the standalone story are examples and need not be this town's draws.
  const { meadowbank } = await load('tests/fast/lib/towns.ts');
  const example = meadowbank();
  assert.equal(example.plot().type, BT.LIVESTOCK_FARM_3);
  example.to(15 * TICKS_PER_MONTH);
  assert.equal(example.plot().type, BT.SHEEP_FARM_3);
  assert.deepEqual(barn(example.plot(), tradeItem), first.news);
  example.to(26 * TICKS_PER_MONTH);
  const [closingTrade, transformation] = example.town.news.items.slice(-2);
  const history = barn(example.plot(), tradeItem);
  assert.equal(closingTrade.kind, 'trade');
  assert.equal(transformation.kind, 'transformation');
  assert.equal(transformation.siteId, farm.id);
  assert.equal(transformation.month, closingTrade.month);
  assert.equal(headline(transformation, city.name), last.result.headline);
  assert.equal(history.length, 3);
  assert.deepEqual(history[0], tradeNotice({ type: 'news', item: closingTrade }, tradeItem));
  assert.deepEqual(history.at(-1), row);
  console.log('Meadowbank: nine farm types, six tools, March barn, February trade and change, retained history and all six notices agree.');
}
