import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, BUILDINGS, SIM_STEP, TAX_PER_RESIDENT, TAX_PER_WORKER, TICKS_PER_MONTH } from '../../src/core/config.js';
import { farmCapacity, farmFood, networkOf } from '../../src/core/economy.ts';
import { buildingLook, lookStage } from '../../src/core/look.ts';
import { headline, NEWS_LIMIT } from '../../src/core/news.ts';
import { TownRng } from '../../src/core/rng.ts';
import { SAVE_VERSION } from '../../src/core/saves.ts';
import { Town, type TownEvent } from '../../src/core/town.ts';
import { offers, TRADE_ITEMS, tradeItem } from '../../src/core/trade-items.ts';
import { World } from '../../src/core/world.js';
import { apartment, city, farm, flockEvent, meadowbankChanges, newsEvent, road, savedFarm, shop } from './fixtures/sheep-trade.ts';
import { Ledger, assertRules, findSite, meadowbank, run, use } from './lib/towns.ts';

const FIRST = 4 * TICKS_PER_MONTH;

test('livestock grow into sheep and trade with the reachable Shop for one Secondhand Fiddle at the April close', () => {
  const { town, ledger, plot, to } = meadowbank();
  const looks = () => lookStage(buildingLook(plot()));
  const first = plot(), grid = town.world.bld.slice(), { variant } = first;
  assert.equal(first.type, BT.LIVESTOCK_FARM_3);
  assert.equal(town.sim.figures.food.local, 0);
  assert.equal(looks(), 0);
  const version = town.world.version;
  to(TICKS_PER_MONTH);
  assert.equal(looks(), 1);
  assert.equal(plot().type, BT.LIVESTOCK_FARM_3);
  assert.equal(town.sim.figures.food.local, 90);
  to(2 * TICKS_PER_MONTH);
  assert.equal(looks(), 2);
  assert.equal(plot(), first);
  assert.deepEqual([plot().id, plot().variant, plot().type, plot().farm?.tradeIn], [farm.id, variant, BT.SHEEP_FARM_3, 2]);
  assert.deepEqual(town.world.bld, grid);
  assert.equal(town.sim.figures.food.local, 180);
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

test('only working months count; crops and mixed herds feed the same number at every size', () => {
  for (const def of Object.values(BUILDINGS)) {
    if (def.kind !== 'farm' || !def.group) continue;
    const town = new Town({ settings: { fires: false, dayNight: false } });
    town.newCity({ ...city, mode: 'sandbox' });
    const ledger = new Ledger(town), x = 21, y = 21; // Herd stays mixed on this plot.
    assert.ok(use(town, def.key, x, y));
    const b = town.world.buildingAt(x, y);
    assert.equal(b.size, def.size);
    const full = { 2: 80, 3: 180, 4: 320 }[def.size];
    assert.equal(farmCapacity(def), full);
    const check = (stage: number, food: number) => {
      const f = town.sim.figures;
      assert.equal(b.farm.stage, stage, def.key);
      assert.equal(f.food.local, food, def.key);
      assert.equal(farmFood(b, networkOf(f, b)?.fill ?? 0), food);
    };
    assert.ok(use(town, 'road', x, y + 4, x + 5, y + 4));
    const advance = (month: number) => run(town, ledger, SIM_STEP, 4, () => town.month === month);
    advance(1);
    check(0, 0);
    assert.ok(use(town, 'apartment', x + 5, y + 5));
    assert.ok(use(town, 'road', x + def.size, y, x + def.size, y + 4));
    advance(2);
    check(1, full / 2);
    advance(3);
    check(2, full);
    advance(7);
    check(2, full);
    assert.equal(BUILDINGS[b.type].key, def.key);
    assert.equal(b.farm.receipts.length, 0, def.key);
    assert.equal(town.sim.figures.jobs, def.jobs);
    assert.equal(town.sim.factorsFor(b).poll, 0);
    assert.equal(town.funds, 0);
  }
});

test('a stalled herd draws only at first maturity, independently of trades, time away and reload', t => {
  t.mock.method(Math, 'random', () => assert.fail('unseeded draw'));
  const herd = t.mock.method(TownRng.prototype, 'livestock');
  const trades = t.mock.method(TownRng.prototype, 'sheepTrade');
  const { town, plot, to } = meadowbank();
  to(TICKS_PER_MONTH);
  assert.ok(use(town, 'bulldoze', 4, 10, 5, 10));
  assert.ok(plot().occ > 0 && !plot().road);
  assert.equal(town.sim.figures.food.local, 0);
  to(2 * TICKS_PER_MONTH);
  assert.equal(plot().farm?.stage, 1);
  assert.ok(town.undo());
  to(3 * TICKS_PER_MONTH - 1);
  assert.equal(town.sim.figures.food.local, 90);
  const young = town.toSave();
  assert.equal(herd.mock.callCount(), 0);
  to(3 * TICKS_PER_MONTH);
  assert.equal(herd.mock.callCount(), 1);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.equal(town.sim.figures.food.local, 180);
  assert.equal(trades.mock.callCount(), 0);

  const copy = new Town({ settings: town.settings });
  copy.fromSave(young);
  copy.sim.refresh();
  assert.equal(herd.mock.callCount(), 1);
  copy.rng.traffic();
  copy.rng.events();
  copy.rng.sheepTrade(339, 1)();
  copy.update(SIM_STEP, 1);
  assert.equal(herd.mock.callCount(), 2);
  assert.equal(copy.world.buildings.get(farm.id).type, plot().type);
  assert.deepEqual(copy.world.buildings.get(farm.id).farm, plot().farm);
  copy.fromSave(town.toSave());
  copy.sim.refresh();
  copy.update(SIM_STEP, 1);
  assert.equal(herd.mock.callCount(), 2);
  assert.equal(trades.mock.callCount(), 1, 'only the unrelated trade draw above');
});

test('a Sheep reveal seals the old purchase and demolition, not unrelated edits or the new barn', () => {
  const { town, ledger, plot, to } = meadowbank();
  to(2 * TICKS_PER_MONTH - 1);
  assert.ok(use(town, 'road', 14, 9) && town.demolish(farm.id) && town.undo());
  const site = plot(), funds = town.funds;
  to(2 * TICKS_PER_MONTH);
  assert.equal(plot(), site);
  assert.equal(town.funds, funds + ledger.months.at(-1)!.net, 'no second land charge');
  assert.equal(town.redo(), false);
  assert.ok(!town.undoStack.some(e => e.added.some(b => b.id === farm.id)));
  assert.ok(town.undo() && town.redo(), 'the newer road edit survives');
  const revealed = town.toSave();
  assert.ok(town.demolish(farm.id));
  assert.equal(town.sim.figures.food.local, 0);
  assert.ok(town.undo() && town.redo() && town.undo());
  assert.deepEqual(town.toSave(), revealed);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.deepEqual(plot().farm, { stage: 2, tradeIn: 2, receipts: [] });
  assert.equal(town.sim.figures.food.local, 180);
  assertRules(town, ledger, 'restored Sheep Farm');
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
    assert.equal(town.sim.figures.food.local, 0);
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
    assert.equal(plot().farm?.tradeIn, 0);
    assert.equal(town.sim.figures.food.local, 180);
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
  assert.ok(town.demolish(farm.id) && use(town, 'livestock_farm_3', farm.x, farm.y));
  town.rng.events();
  town.rng.traffic();
  to(2 * FIRST);
  const rebuilt = town.world.buildingAt(farm.x, farm.y);
  assert.notEqual(rebuilt.id, farm.id);
  assert.deepEqual(rebuilt.farm.receipts, [{ ...savedFarm.receipts[0], month: 7 }]);
  assert.equal(new Set(TRADE_ITEMS.map(i => i.id)).size, TRADE_ITEMS.length);
  for (const item of TRADE_ITEMS) {
    assert.equal(!!offers(0).get(item.partnerType)?.includes(item), !item.retired && item.stage === 'Early');
    assert.equal(!!offers(250).get(item.partnerType)?.includes(item), !item.retired);
  }
});

test('a version 4 barn and headline keep their original partner and lean after catalog changes', () => {
  // A fixed April save with the Shop gone. The empty ground needs no stored base64 fixture.
  const v4 = {
    v: 4, name: 'Meadowbank', mode: 'budget', funds: 18000, tick: 64, simAcc: 0, month: 4, year: 2026,
    timeOfDay: 0, milestone: 0, variantSalt: 3, fires: { acc: 0, trees: [] },
    rng: { occupancy: 1, traffic: 2, fire: 3, events: 4, trees: 5 },
    news: { next: 2, readThrough: 0, items: [newsEvent.item] },
    world: { ...new World(48, 16, 'river').serialize(), nextId: 4, buildings: [
      { id: 1, type: 16, x: 3, y: 7, variant: 0, occ: 4, happy: 60, crime: 0, farm: savedFarm },
    ] },
  };
  const item = tradeItem('secondhand-fiddle'), original = { ...item }, town = new Town();
  try {
    Object.assign(item, { partnerType: BT.HOUSE, lean: 'space' });
    town.fromSave(v4);
    assert.deepEqual(town.toSave(), { ...v4, v: SAVE_VERSION, culture: 0, street: { riot: false, blocks: [] } });
    assert.match(headline(town.news.items[0], city.name), /Shop for Secondhand Fiddle/);
  } finally {
    Object.assign(item, original);
  }
});

test('a House and a sheep trade settle together before the first listener can save', () => {
  const { town, plot, to } = meadowbank();
  const { x, y } = findSite(town, 5, 4);
  assert.ok(use(town, 'road', x, y + 2, x + 4, y + 2));
  assert.ok(use(town, 'house', x + 1, y + 1) && use(town, 'shop', x + 2, y + 1));
  assert.ok(use(town, 'park', x, y, x + 2, y));
  const house = town.world.buildingAt(x + 1, y + 1);
  assert.notEqual(house.comp, plot().comp);
  to(FIRST);
  const { street, culture, cityHistory, ...old } = town.toSave(), copy = new Town({ settings: town.settings });
  for (const b of old.world.buildings) delete b.house;
  copy.fromSave({ ...old, v: 4 });
  assert.deepEqual(copy.world.buildings.get(farm.id).farm, savedFarm);
  assert.deepEqual(copy.world.buildings.get(house.id).house, { level: 1, goodMonths: 0, badMonths: 0 });
  assert.deepEqual(copy.news, old.news);

  to(6 * TICKS_PER_MONTH - 1);
  let saved = false;
  town.on(e => {
    if (saved || (e.type !== 'news' && e.type !== 'changed')) return;
    copy.fromSave(town.toSave());
    saved = true;
    assert.equal(copy.world.buildings.get(house.id).house.level, 2);
    assert.equal(copy.world.buildings.get(farm.id).farm.receipts.length, 2);
    const history = copy.toSave().cityHistory!;
    assert.equal(history.year.levelsGained, 1);
    assert.deepEqual([history.months.length, history.months.at(-1)!.funds, history.observations], [6, copy.funds, 0]);
    town.endMonth(999);
  });
  to(6 * TICKS_PER_MONTH);
  assert.ok(saved);
  copy.endMonth(999);
  assert.deepEqual(copy.toSave().cityHistory, town.toSave().cityHistory);
  assert.deepEqual(copy.toSave().world, town.toSave().world);
  assert.equal(copy.funds, town.funds);
});

test('pre-farm saves upgrade in place; damaged barns and contradictory news are rejected before replacing the town', () => {
  const { town, to } = meadowbank();
  const copy = new Town();
  copy.newCity(city);
  assert.ok(use(copy, 'shop', shop.x, shop.y));
  const original = copy.toSave();
  const { street, culture, cityHistory, ...beforeV6 } = original;
  for (const v of [2, 3]) {
    const news = v === 2 ? { items: [], next: 1 } : original.news;
    copy.fromSave({ ...beforeV6, v, news });
    assert.deepEqual(copy.toSave(), original);
  }
  to(FIRST);
  const good = town.toSave();
  assert.equal(good.v, SAVE_VERSION);
  const row = good.world.buildings[0];
  for (const change of [
    { farm: undefined }, { farm: { ...savedFarm, stage: 1 } }, { farm: { ...savedFarm, tradeIn: -1 } },
    { farm: { ...savedFarm, receipts: [] } }, { farm: { ...savedFarm, receipts: [...savedFarm.receipts, ...savedFarm.receipts] } },
    ...[{ itemId: 'unknown' }, { lean: 'unknown' }, { lean: 'space' }, { farmTile: 0 }, { partnerType: BT.HOUSE }, { tradeNumber: 2 },
      { partnerId: good.world.nextId }, { month: good.month }, { route: road }].map(fields => ({
      farm: { ...savedFarm, receipts: [{ ...savedFarm.receipts[0], ...fields }] },
    })),
  ]) {
    const bad = structuredClone(good);
    Object.assign(bad.world.buildings[0], change);
    assert.throws(() => copy.fromSave(bad), { kind: 'damaged' });
  }
  const { street: history, culture: earned, cityHistory: observations, ...legacy } = good;
  assert.throws(() => copy.fromSave({ ...legacy, v: 3 }), { kind: 'damaged' });
  assert.deepEqual(copy.toSave(), original);
  copy.fromSave(good);
  assert.deepEqual(copy.toSave(), good);
  Object.assign(row.farm!.receipts[0], { itemId: 'other' });
  assert.deepEqual(town.world.buildings.get(farm.id).farm, savedFarm);
  assert.deepEqual(copy.world.buildings.get(farm.id).farm, savedFarm);
  assert.deepEqual(good.news.items, [newsEvent.item]);
});

test('small and large farms sharing a partner settle together and survive every monthly save', () => {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ ...city, seed: 5 });
  const ledger = new Ledger(town), x = 16, y = 21;
  assert.ok(use(town, 'road', x, y + 4, x + 8, y + 4));
  assert.ok(use(town, 'livestock_farm_2', x, y + 2));
  assert.ok(use(town, 'livestock_farm_4', x + 5, y));
  assert.ok(use(town, 'apartment', x + 4, y + 5));
  const small = town.world.buildingAt(x, y + 2), large = town.world.buildingAt(x + 5, y);
  const neighbor = town.world.buildingAt(x + 4, y + 5);
  let first = true;
  town.on(e => {
    if (!first || e.type !== 'news' || e.item.kind !== 'trade') return;
    first = false;
    assert.equal(e.item.siteId, large.id, 'tile order, not construction order');
    for (const plot of [small, large]) assert.equal(plot.farm.receipts[0].partnerId, neighbor.id);
    assert.equal(town.undoStack.length, 0, 'the last purchase was the shared partner');
  });
  const copy = new Town();
  for (let m = 1; m <= 14; m++) {
    run(town, ledger, SIM_STEP, 1, () => town.sim.tick >= m * TICKS_PER_MONTH);
    if (m === 2) assert.deepEqual([small.type, large.type], [BT.SHEEP_FARM_2, BT.SHEEP_FARM_4]);
    const harvest = m === 1 ? 200 : (small.farm ? 80 : 0) + (large.farm ? 320 : 0);
    assert.equal(town.sim.figures.food.local, harvest);
    const snapshot = town.toSave();
    copy.fromSave(structuredClone(snapshot));
    assert.deepEqual(copy.toSave(), snapshot, `month ${m}`);
    assert.equal(copy.sim.figures.food.local, harvest);
  }
  assert.equal(first, false);
  for (const plot of [small, large]) {
    assert.equal(BUILDINGS[plot.type].kind, 'outcome');
    assert.equal(BUILDINGS[plot.type].size, plot.size);
    assert.ok(town.demolish(plot.id));
  }
  copy.fromSave(town.toSave());
  assert.deepEqual(copy.news, town.news, 'both farms are gone, but their news is still readable');
});

test('the last trade changes the whole plot once, preserving the barn through load and demolition Undo', () => {
  for (const [seed, result, trades] of meadowbankChanges) {
    const type = BT[`${result}_3`];
    const { town, ledger, plot, to } = meadowbank(seed);
    const when = (2 + 2 * trades) * TICKS_PER_MONTH;
    to(when - 1);
    const before = town.toSave(), grid = town.world.bld.slice(), old = plot(), version = town.world.version;
    assert.equal(old.farm!.receipts.length, trades - 1);
    assert.equal(town.sim.figures.food.local, 180);
    to(when);
    assert.equal(plot(), old);
    assert.equal(plot().type, type);
    assert.equal(plot().farm, undefined);
    assert.equal(plot().tradeHistory!.length, trades);
    assert.deepEqual(town.sim.figures.food, { local: 0, imports: town.sim.figures.pop, surplus: 0 });
    assert.equal(town.world.version, version + 1);
    assert.deepEqual(town.world.bld, grid);
    const reports = town.news.items.slice(-2);
    assert.deepEqual(reports.map(i => i.kind), ['trade', 'transformation']);
    const def = BUILDINGS[type];
    assert.ok(def.kind === 'outcome' && headline(reports[1], city.name).includes(def.notice));
    const copy = new Town({ settings: { ...town.settings } });
    copy.fromSave(before);
    const replay = new Ledger(copy);
    copy.update(SIM_STEP, 1);
    assert.equal(copy.world.buildings.get(farm.id).type, type);
    assert.deepEqual(copy.world.buildings.get(farm.id).tradeHistory, plot().tradeHistory);
    const settled = town.toSave();
    assert.ok(town.demolish(farm.id) && town.undo());
    assert.deepEqual(town.toSave(), settled);
    town.fromSave(settled);
    assert.deepEqual(town.toSave(), settled);
    to(when + 2 * TICKS_PER_MONTH);
    assert.equal(ledger.events.filter(e => e.type === 'flock').length, trades);
    const claims = type === BT.STUDIO_3 ? [{ type: 'studio', siteId: farm.id, awardKey: `${seed}:48:339` }] : [];
    for (const book of [ledger, replay]) assert.deepEqual(book.events.filter(e => e.type === 'studio'), claims);
    assert.equal(town.news.items.filter(i => i.kind === 'transformation').length, 1);
    assertRules(town, ledger, def.name);
  }
});

test('only an operating Casino adds income, starting the month after conversion; launches honor the same staffing rule', () => {
  const { town, ledger, to } = meadowbank(7);
  const extra = () => {
    const f = town.sim.figures;
    return f.income - Math.round(f.pop * TAX_PER_RESIDENT + f.workers * TAX_PER_WORKER);
  };
  let paid = 0;
  town.schedule.every(12, ({ figures: f }) => {
    paid = Math.round(f.pop * TAX_PER_RESIDENT + f.workers * TAX_PER_WORKER) - f.upkeep;
  });
  to(12 * TICKS_PER_MONTH);
  assert.equal(ledger.months.at(-1)!.net, paid, 'no Casino income on the conversion bill');
  assert.equal(extra(), BUILDINGS[BT.CASINO_3].income, 'the new forecast includes the Casino');
  to(13 * TICKS_PER_MONTH);
  assert.equal(extra(), BUILDINGS[BT.CASINO_3].income);
  assert.equal(ledger.months.at(-1)!.net, town.sim.figures.income - town.sim.figures.upkeep);
  assert.ok(town.demolish(apartment.id));
  assert.equal(extra(), 0);
  const space = meadowbank(26);
  space.to(8 * TICKS_PER_MONTH);
  space.town.fromSave(space.town.toSave());
  space.to(12 * TICKS_PER_MONTH);
  assert.ok(space.town.demolish(apartment.id));
  space.to(18 * TICKS_PER_MONTH);
  assert.deepEqual(space.ledger.events.filter(e => e.type === 'launch'), [{ type: 'launch', siteId: farm.id }]);
});
