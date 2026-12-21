import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { FarmState } from '../../src/core/farms.ts';
import { TownRng } from '../../src/core/rng.ts';
import { checkSave, type SavedTown } from '../../src/core/saves.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { apartment, farm, newsEvent, savedFarm } from './fixtures/sheep-trade.ts';
import { Ledger, assertRules, run } from './lib/towns.ts';

function archived(): SavedTown {
  return JSON.parse(readFileSync(new URL('./fixtures/meadowbank-v5.json', import.meta.url), 'utf8'));
}

// Frozen on d51f5f8: meadowbank(), to(95), town.update(SIM_STEP / 2, 1), then town.toSave().
// This city must still open when the tools for placing farms change.
test('v5 Meadowbank keeps the April receipt and settles its pending June trade exactly once', () => {
  const save = archived();
  assert.equal(save.v, 5);
  const town = new Town({ settings: { fires: false, dayNight: true } });
  const ledger = new Ledger(town), plot = (): Building => town.world.buildings.get(farm.id);
  ledger.expected = save.funds;
  town.fromSave(save);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.deepEqual(plot().farm, { ...savedFarm, tradeIn: 1 });
  assert.deepEqual(town.news.items, [newsEvent.item]);
  assert.deepEqual(town.rng.toSave(), save.rng);
  assert.deepEqual(town.toSave(), checkSave(save).saved);
  assert.equal(town.toSave().cityHistory, undefined);
  assert.deepEqual(town.sim.figures.food, { local: 180, imports: 0, surplus: 140 });
  assert.deepEqual([town.month, town.sim.tick, town.simAcc], [5, 95, SIM_STEP / 2]);
  assertRules(town, ledger, 'reopened in June');

  town.update(SIM_STEP / 4, 1);
  assert.equal(town.sim.tick, 95);
  assert.equal(ledger.events.length, 0);
  town.update(SIM_STEP / 4, 1);
  const june = {
    farmTile: 339, tradeNumber: 2, month: 5, year: 2026,
    partnerId: apartment.id, partnerType: BT.APARTMENT, partnerTile: 533, itemId: 'practice-pad', lean: 'music',
  } as const;
  const barn: FarmState = { stage: 2, tradeIn: 2, receipts: [...savedFarm.receipts, june] };
  assert.deepEqual([town.month, town.sim.tick, town.simAcc], [6, 96, 0]);
  assert.deepEqual(plot().farm, barn);
  assert.deepEqual(town.news.items, [newsEvent.item, { ...newsEvent.item, id: 2, month: 5, receipt: june }]);
  assert.deepEqual(ledger.months.map(m => m.tick), [96]);
  assert.equal(ledger.events.filter(e => e.type === 'news' && e.item.kind === 'trade').length, 1);
  assert.deepEqual(ledger.events.filter(e => e.type === 'flock').map(e => e.trip.tradeNumber), [2]);

  const settled = town.toSave(), count = ledger.events.length;
  const history = settled.cityHistory!;
  assert.deepEqual([history.started, history.year.sinceMonth, history.months.length], [95, 5, 1]);
  assert.deepEqual([history.months[0].month, history.months[0].net, history.months[0].oftenJammed],
    [5, ledger.months[0].net, null], 'one observed tick is not a traffic history');
  assert.equal(history.homes[0][1].jamShare, null);
  town.fromSave(JSON.parse(JSON.stringify(settled)));
  town.endMonth(999);
  assert.deepEqual(town.toSave(), settled);
  town.update(SIM_STEP, 1);
  assert.deepEqual(plot().farm, barn);
  assert.equal(ledger.events.length, count, 'no replay');
  assertRules(town, ledger, 'reopened after settlement');
  run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 8 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.WOOL_MILL_3);
  assert.deepEqual(plot().tradeHistory, [...barn.receipts, { ...june, tradeNumber: 3, month: 7 }]);
  assert.equal(town.sim.figures.food.local, 0);
  const mill = town.toSave();
  assert.deepEqual(mill.cityHistory!.months.map(m => m.month), [5, 6, 7]);
  assert.notEqual(mill.cityHistory!.homes[0][1].jamShare, null);
  town.fromSave(mill);
  assert.deepEqual(town.toSave(), mill);
  assert.equal(ledger.events.filter(e => e.type === 'news' && e.item.kind === 'transformation').length, 1);
});

test('v5 Sheep and mature Livestock, and both immature v4/v5 Livestock stages, keep their identity', t => {
  // Saved before removing the Sheep tool, at ticks 16 and 32 on the identical Meadowbank
  // map. Keep the original building rows and reuse the frozen terrain and roads.
  const base = archived();
  const common = { ...base, simAcc: 0, fires: { acc: 0, trees: [] }, news: { next: 1, readThrough: 0, items: [] } };
  const young: SavedTown = {
    ...common, tick: 16, month: 1, funds: 28204, timeOfDay: 0.36333333333333323,
    rng: { ...base.rng, occupancy: 1705879079, traffic: 872589583 },
    world: { ...base.world, buildings: [
      { id: 1, type: 16, x: 3, y: 7, variant: 18, occ: 6, happy: 60, crime: 0, farm: { stage: 1, tradeIn: 0, receipts: [] } },
      { id: 2, type: 3, x: 14, y: 14, variant: 113, occ: 8, happy: 60, crime: 0.343015031675644 },
      { id: 3, type: 2, x: 5, y: 11, variant: 193, occ: 42, happy: 50.78889051435578, crime: 0.2785081108288144 },
    ] },
  };
  const mature: SavedTown = {
    ...common, tick: 32, month: 2, funds: 28298, timeOfDay: 0.39666666666666645,
    rng: { ...base.rng, occupancy: 1641937882, traffic: 744707189 },
    world: { ...base.world, buildings: [
      { id: 1, type: 15, x: 3, y: 7, variant: 205, occ: 6, happy: 60, crime: 0, farm: { stage: 2, tradeIn: 0, receipts: [] } },
      { id: 2, type: 3, x: 14, y: 14, variant: 113, occ: 8, happy: 60, crime: 0.39576880420278887 },
      { id: 3, type: 2, x: 5, y: 11, variant: 193, occ: 40, happy: 42.999513221017935, crime: 0.4999838492500524 },
    ] },
  };
  const herd = t.mock.method(TownRng.prototype, 'livestock');
  for (const save of [young, mature]) {
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(save);
    const ledger = new Ledger(town), b: Building = town.world.buildings.get(farm.id);
    assert.deepEqual(town.toSave(), checkSave(save).saved);
    assert.equal(town.sim.figures.food.local, save === young ? 90 : 180);
    run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 4 * TICKS_PER_MONTH);
    assert.equal(b.type, save.world.buildings[0].type);
    assert.deepEqual(b.farm, save === young ? savedFarm : save.world.buildings[0].farm);
    assert.deepEqual(town.news.items, save === young ? [newsEvent.item] : []);
    assert.equal(town.sim.figures.food.local, 180);
  }
  for (const v of [4, 5]) for (const stage of [0, 1] as const) {
    const mixed = { ...structuredClone(young), v };
    const row = mixed.world.buildings[0];
    row.type = BT.LIVESTOCK_FARM_3;
    row.farm = { stage, tradeIn: 0, receipts: [] };
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(mixed);
    assert.equal(row.farm.legacyHerd, undefined);
    if (!stage) for (let i = 0; i < TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);
    assert.ok(town.demolish(farm.id) && town.undo());
    const growing = town.toSave();
    assert.deepEqual(growing.world.buildings[0].farm, { ...row.farm, stage: 1, legacyHerd: true });
    town.fromSave(growing);
    for (let i = 0; i < 3 * TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);
    const original = town.world.buildings.get(farm.id);
    assert.equal(original.type, BT.LIVESTOCK_FARM_3);
    assert.deepEqual(original.farm, { stage: 2, tradeIn: 0, receipts: [] });
    const after = town.toSave();
    town.fromSave(after);
    assert.deepEqual(town.toSave(), after);
    Object.assign(row.farm, { legacyHerd: true });
    assert.throws(() => town.fromSave(mixed), { kind: 'damaged' }, 'not a pre-v6 field');
    const bad = structuredClone(growing);
    bad.world.buildings[0].type = BT.SHEEP_FARM_3;
    assert.throws(() => town.fromSave(bad), { kind: 'damaged' });
    Object.assign(growing.world.buildings[0].farm!, { legacyHerd: false });
    assert.throws(() => town.fromSave(growing), { kind: 'damaged' });
    const matureHerd = structuredClone(after);
    Object.assign(matureHerd.world.buildings[0].farm!, { legacyHerd: true });
    assert.throws(() => town.fromSave(matureHerd), { kind: 'damaged' });
    assert.deepEqual(town.toSave(), after);
  }
  assert.equal(herd.mock.callCount(), 0);
});
