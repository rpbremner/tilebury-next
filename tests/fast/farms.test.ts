import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { buildingLook, lookStage } from '../../src/core/look.ts';
import { headline, NEWS_LIMIT } from '../../src/core/news.ts';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { Town, type Building, type TownEvent } from '../../src/core/town.ts';
import { offers, TRADE_ITEMS, tradeItem } from '../../src/core/trade-items.ts';
import { apartment, city, farm, flockEvent, newsEvent, road, savedFarm, shop } from './fixtures/sheep-trade.ts';
import { Ledger, assertRules, findSite, run, use } from './lib/towns.ts';

const FIRST = 4 * TICKS_PER_MONTH;

function meadowbank() {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity(city);
  const ledger = new Ledger(town);
  assert.ok(use(town, 'road', ...road[0], ...road.at(-1)!));
  assert.ok(road.every(([x, y]) => town.world.hasRoad(x, y)));
  assert.ok(use(town, 'sheep_farm_3', farm.x, farm.y));
  assert.ok(use(town, 'shop', shop.x, shop.y));
  assert.ok(use(town, 'apartment', apartment.x, apartment.y));
  const plot = (): Building => town.world.buildings.get(farm.id);
  const to = (tick: number) => run(town, ledger, SIM_STEP, 1, () => town.sim.tick >= tick);
  return { town, ledger, plot, to };
}

test('a staffed sheep farm grows, trades with the reachable Shop and gets one Secondhand Fiddle at the April close', () => {
  const { town, ledger, plot, to } = meadowbank();
  const looks = () => lookStage(buildingLook(plot()));
  assert.equal(looks(), 0);
  const version = town.world.version;
  to(TICKS_PER_MONTH);
  assert.equal(looks(), 1);
  to(2 * TICKS_PER_MONTH);
  assert.equal(looks(), 2);
  assert.equal(town.world.version, version + 2);
  to(FIRST - 1);
  assert.deepEqual(plot().farm?.receipts, []);
  assert.ok(plot().occ > 0 && plot().comp === town.world.buildings.get(shop.id).comp);
  town.on(e => {
    if (e.type !== 'flock') return;
    assert.deepEqual(plot().farm, savedFarm);
    assert.deepEqual(town.news.items, [newsEvent.item]);
    town.endMonth(999);
  });
  to(FIRST);
  assert.deepEqual(town.toSave().world.buildings.find(b => b.id === farm.id)?.farm, savedFarm);
  assert.deepEqual(ledger.events.filter(e => e.type === 'news' || e.type === 'flock'), [newsEvent, flockEvent]);
  assert.equal(tradeItem(flockEvent.trip.itemId).name, 'Secondhand Fiddle');
  assert.equal(headline(town.news.items[0], town.name), 'Flock from the Sheep Farm traded with the Shop for Secondhand Fiddle.');
  assert.equal(ledger.months.length, 4);
  assertRules(town, ledger, 'Fiddle in barn');
});

test('only working months count; all sizes grow, but only sheep trade', () => {
  for (const def of Object.values(BUILDINGS)) {
    if (def.kind !== 'farm') continue;
    const town = new Town({ settings: { fires: false, dayNight: false } });
    town.newCity({ ...city, mode: 'sandbox' });
    const ledger = new Ledger(town), { x, y } = findSite(town, 6, 6);
    assert.ok(use(town, def.key, x, y));
    const b = town.world.buildingAt(x, y);
    assert.equal(b.size, def.size);
    assert.ok(use(town, 'road', x, y + 4, x + 5, y + 4));
    const advance = (month: number) => run(town, ledger, SIM_STEP, 4, () => town.month === month);
    advance(1);
    assert.equal(b.farm.stage, 0, def.key);
    assert.ok(use(town, 'apartment', x + 5, y + 5));
    assert.ok(use(town, 'road', x + def.size, y, x + def.size, y + 4));
    advance(7);
    assert.equal(b.farm.stage, 2, def.key);
    assert.equal(b.farm.receipts.length, def.focus === 'sheep' ? 2 : 0, def.key);
    assert.equal(town.sim.figures.jobs, def.jobs);
    assert.equal(town.sim.factorsFor(b).poll, 0);
    assert.equal(town.funds, 0);
  }
});

test('a cut before settlement changes reach; a missing workforce or partner postpones the draw', () => {
  {
    const { town, plot, to } = meadowbank();
    to(FIRST - 1);
    assert.ok(use(town, 'bulldoze', 9, 10));
    assert.notEqual(plot().comp, town.world.buildings.get(shop.id).comp);
    to(FIRST);
    assert.equal(plot().farm!.receipts[0].partnerId, apartment.id);
  }
  {
    const { town, plot, to } = meadowbank();
    to(FIRST - 1);
    assert.ok(town.demolish(apartment.id));
    to(FIRST);
    assert.ok(plot().occ > 0, 'workers still leaving');
    assert.deepEqual(plot().farm, { stage: 2, tradeIn: 1, receipts: [] });
    assert.ok(town.undo());
    town.settings.fires = true;
    town.fires.ignite(town.world.buildings.get(shop.id));
    town.fires.ignite(town.world.buildings.get(apartment.id));
    to(FIRST + TICKS_PER_MONTH);
    assert.deepEqual(plot().farm, { stage: 2, tradeIn: 0, receipts: [] });
    town.fromSave(town.toSave());
    town.fires.extinguishAll();
    to(FIRST + 2 * TICKS_PER_MONTH);
    assert.deepEqual(plot().farm!.receipts, [{ ...savedFarm.receipts[0], month: 5 }]);
  }
});

test('reloading either side of settlement, losing the route and aging out news cannot lose or replay a trade', () => {
  const { town, plot, to } = meadowbank();
  to(FIRST - 1);
  const before = town.toSave();
  to(FIRST);
  const heard: TownEvent[] = [];
  town.on(e => heard.push(e));
  town.fromSave(before);
  town.sim.refresh();
  assert.equal(heard.length, 0);
  town.update(SIM_STEP / 4, 4);
  assert.deepEqual(heard.filter(e => e.type === 'flock'), [flockEvent]);
  assert.deepEqual(plot().farm, savedFarm);
  assert.ok(use(town, 'bulldoze', 9, 10) && town.demolish(shop.id));
  const after = town.toSave();
  assert.doesNotMatch(JSON.stringify(after), /"flock"|"trip"|"route"|"facing"/);
  heard.length = 0;
  town.fromSave(structuredClone(after));
  town.fromSave(after);
  town.endMonth(500);
  assert.equal(heard.length, 0);
  assert.deepEqual(town.toSave(), after);
  assert.deepEqual(town.news.items, [newsEvent.item]);
  for (let i = 0; i < NEWS_LIMIT; i++) town.recordNews({ kind: 'note', text: 'Later news' });
  assert.ok(!town.news.items.some(n => n.kind === 'trade'));
  town.fromSave(town.toSave());
  assert.deepEqual(plot().farm, savedFarm);
});

test('a sale seals both parties on both stacks, but later independent edits and demolition remain reversible', () => {
  for (const id of [farm.id, shop.id]) {
    const { town, ledger, plot, to } = meadowbank();
    to(FIRST - 1);
    assert.ok(use(town, 'road', 14, 9) && town.demolish(id) && town.undo() && town.undo());
    to(FIRST);
    const settled = town.toSave();
    assert.ok(town.redo());
    assert.equal(town.redo(), false, 'old demolition no longer available');
    assert.ok(town.undo() && town.undo()); // road and apartment
    assert.equal(town.undo(), false, 'cannot reach the Shop or farm purchase');
    assert.ok(town.redo());
    assert.deepEqual(town.toSave(), settled);
    assert.ok(town.demolish(farm.id));
    to(FIRST + 2 * TICKS_PER_MONTH);
    assert.ok(town.undo() && town.redo() && town.undo());
    assert.deepEqual(plot().farm, savedFarm);
    assert.deepEqual(town.news.items, [newsEvent.item]);
    assert.equal(ledger.events.filter(e => e.type === 'flock').length, 1);
    assertRules(town, ledger, 'restored farm');
  }
});

test('rebuilding on the same land and unrelated draws do not reroll; grown towns keep the early offers', () => {
  const { town, to } = meadowbank();
  to(FIRST);
  assert.ok(town.demolish(farm.id) && use(town, 'sheep_farm_3', farm.x, farm.y));
  town.rng.events();
  town.rng.traffic();
  to(2 * FIRST);
  const rebuilt = town.world.buildingAt(farm.x, farm.y);
  assert.notEqual(rebuilt.id, farm.id);
  assert.deepEqual(rebuilt.farm.receipts, [{ ...savedFarm.receipts[0], month: 7 }]);
  assert.equal(new Set(TRADE_ITEMS.map(i => i.id)).size, TRADE_ITEMS.length);
  for (const item of TRADE_ITEMS) {
    assert.equal(offers(0).get(item.partnerType)?.includes(item), item.stage === 'Early');
    assert.ok(offers(250).get(item.partnerType)?.includes(item));
  }
});

test('pre-farm saves upgrade in place; damaged barns and contradictory news are rejected before replacing the town', () => {
  const { town, to } = meadowbank();
  const copy = new Town();
  copy.newCity(city);
  assert.ok(use(copy, 'shop', shop.x, shop.y));
  const original = copy.toSave();
  for (const v of [2, 3]) {
    const news = v === 2 ? { items: [], next: 1 } : original.news;
    copy.fromSave({ ...original, v, news });
    assert.deepEqual(copy.toSave(), original);
  }
  to(FIRST);
  const good = town.toSave();
  assert.equal(good.v, SAVE_VERSION);
  const row = good.world.buildings[0];
  for (const change of [
    { farm: undefined }, { farm: { ...savedFarm, stage: 1 } }, { farm: { ...savedFarm, tradeIn: -1 } },
    { farm: { ...savedFarm, receipts: [] } }, { farm: { ...savedFarm, receipts: [...savedFarm.receipts, ...savedFarm.receipts] } },
    ...[{ itemId: 'unknown' }, { lean: 'space' }, { farmTile: 0 }, { partnerType: BT.HOUSE }, { tradeNumber: 2 },
      { partnerId: good.world.nextId }, { month: good.month }, { route: road }].map(fields => ({
      farm: { ...savedFarm, receipts: [{ ...savedFarm.receipts[0], ...fields }] },
    })),
  ]) {
    const bad = structuredClone(good);
    Object.assign(bad.world.buildings[0], change);
    assert.throws(() => copy.fromSave(bad), { kind: 'damaged' });
  }
  assert.throws(() => copy.fromSave({ ...good, v: 3 }), { kind: 'damaged' });
  assert.deepEqual(copy.toSave(), original);
  copy.fromSave(good);
  assert.deepEqual(copy.toSave(), good);
  Object.assign(row.farm!.receipts[0], { itemId: 'other' });
  assert.deepEqual(town.world.buildings.get(farm.id).farm, savedFarm);
  assert.deepEqual(copy.world.buildings.get(farm.id).farm, savedFarm);
  assert.deepEqual(good.news.items, [newsEvent.item]);
});
