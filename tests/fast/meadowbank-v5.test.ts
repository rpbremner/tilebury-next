import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BT, MAP_SIZES, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import type { FarmState } from '../../src/core/farms.ts';
import { TownRng } from '../../src/core/rng.ts';
import { checkSave, SAVE_VERSION, type SavedTown } from '../../src/core/saves.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { apartment, farm } from './fixtures/sheep-trade.ts';
import { Ledger, assertRules, run } from './lib/towns.ts';

function archived(): SavedTown {
  return JSON.parse(readFileSync(new URL('./fixtures/meadowbank-v5.json', import.meta.url), 'utf8'));
}

// Frozen on d51f5f8: meadowbank(), to(95), town.update(SIM_STEP / 2, 1), then town.toSave().
// This city must still open when the tools and pacing for farms change.
test('v5 Meadowbank keeps the April receipt and settles its pending June trade exactly once', () => {
  const save = archived();
  assert.equal(save.v, 5);
  assert.equal(SAVE_VERSION, 7);
  const april = save.world.buildings[0].farm!.receipts[0];
  const aprilNews = save.news.items[0];
  assert.deepEqual([april.month, april.year, april.itemId], [3, 2026, 'secondhand-fiddle']);
  const town = new Town({ settings: { fires: false, dayNight: true } });
  const ledger = new Ledger(town), plot = (): Building => town.world.buildings.get(farm.id);
  ledger.expected = save.funds;
  town.fromSave(save);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.deepEqual(plot().farm, { stage: 2, grownMonths: 8, tradeIn: 1, receipts: [april] });
  assert.deepEqual(town.news.items, [aprilNews]);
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
  const barn: FarmState = { stage: 2, grownMonths: 8, tradeIn: 5, receipts: [april, june] };
  assert.deepEqual([town.month, town.sim.tick, town.simAcc], [6, 96, 0]);
  assert.deepEqual(plot().farm, barn);
  assert.deepEqual(town.news.items, [aprilNews, { ...aprilNews, id: 2, month: 5, receipt: june }]);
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
  run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 11 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.WOOL_MILL_3);
  assert.deepEqual(plot().tradeHistory, [...barn.receipts, { ...june, tradeNumber: 3, month: 10 }]);
  assert.equal(town.sim.figures.food.local, 0);
  const mill = town.toSave();
  assert.deepEqual(mill.cityHistory!.months.map(m => m.month), [5, 6, 7, 8, 9, 10]);
  assert.notEqual(mill.cityHistory!.homes[0][1].jamShare, null);
  town.fromSave(mill);
  assert.deepEqual(town.toSave(), mill);
  assert.equal(ledger.events.filter(e => e.type === 'news' && e.item.kind === 'transformation').length, 1);
});

test('v5 Sheep and mature Livestock, and both immature v4/v5 Livestock stages, keep their identity', t => {
  // Saved before removing the Sheep tool, at ticks 16 and 32 on the identical Meadowbank
  // map. Keep the original building rows and reuse the frozen terrain and roads.
  const base = archived();
  const april = base.world.buildings[0].farm!.receipts[0];
  const aprilNews = base.news.items[0];
  const common = { ...base, simAcc: 0, fires: { acc: 0, trees: [] }, news: { next: 1, readThrough: 0, items: [] } };
  const young = {
    ...common, tick: 16, month: 1, funds: 28204, timeOfDay: 0.36333333333333323,
    rng: { ...base.rng, occupancy: 1705879079, traffic: 872589583 },
    world: { ...base.world, buildings: [
      { id: 1, type: 16, x: 3, y: 7, variant: 18, occ: 6, happy: 60, crime: 0, farm: { stage: 1, tradeIn: 0, receipts: [] } },
      { id: 2, type: 3, x: 14, y: 14, variant: 113, occ: 8, happy: 60, crime: 0.343015031675644 },
      { id: 3, type: 2, x: 5, y: 11, variant: 193, occ: 42, happy: 50.78889051435578, crime: 0.2785081108288144 },
    ] },
  };
  const mature = {
    ...common, tick: 32, month: 2, funds: 28298, timeOfDay: 0.39666666666666645,
    rng: { ...base.rng, occupancy: 1641937882, traffic: 744707189 },
    world: { ...base.world, buildings: [
      { id: 1, type: 15, x: 3, y: 7, variant: 205, occ: 6, happy: 60, crime: 0, farm: { stage: 2, tradeIn: 0, receipts: [] } },
      { id: 2, type: 3, x: 14, y: 14, variant: 113, occ: 8, happy: 60, crime: 0.39576880420278887 },
      { id: 3, type: 2, x: 5, y: 11, variant: 193, occ: 40, happy: 42.999513221017935, crime: 0.4999838492500524 },
    ] },
  };
  const decemberReceipt = { ...april, month: 11, year: 2026 };
  const herd = t.mock.method(TownRng.prototype, 'livestock');
  for (const save of [young, mature]) {
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(save);
    const ledger = new Ledger(town), b: Building = town.world.buildings.get(farm.id);
    assert.deepEqual(town.toSave(), checkSave(save).saved);
    assert.equal(town.sim.figures.food.local, save === young ? 90 : 180);
    if (save === young) {
      run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 4 * TICKS_PER_MONTH);
      assert.deepEqual(b.farm, { stage: 1, grownMonths: 7, tradeIn: 0, receipts: [] });
      run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 5 * TICKS_PER_MONTH);
      assert.deepEqual(b.farm, { stage: 2, grownMonths: 8, tradeIn: 7, receipts: [] });
    }
    run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 12 * TICKS_PER_MONTH);
    assert.equal(b.type, save.world.buildings[0].type);
    assert.deepEqual(b.farm, save === young
      ? { stage: 2, grownMonths: 8, tradeIn: 6, receipts: [decemberReceipt] }
      : { stage: 2, grownMonths: 8, tradeIn: 0, receipts: [] });
    assert.deepEqual(town.news.items, save === young ? [{ ...aprilNews, month: 11, receipt: decemberReceipt }] : []);
    assert.equal(town.sim.figures.food.local, 180);
  }
  for (const v of [4, 5]) for (const stage of [0, 1] as const) {
    const mixed = { ...structuredClone(young), v };
    const row: Record<string, any> = mixed.world.buildings[0];
    row.type = BT.LIVESTOCK_FARM_3;
    row.farm = { stage, tradeIn: 0, receipts: [] };
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(mixed);
    assert.equal(row.farm.legacyHerd, undefined);
    assert.equal(row.farm.grownMonths, undefined);
    if (!stage) for (let i = 0; i < 4 * TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);
    assert.ok(town.demolish(farm.id) && town.undo());
    const growing = town.toSave();
    assert.deepEqual(growing.world.buildings[0].farm, { stage: 1, grownMonths: 4, legacyHerd: true, tradeIn: 0, receipts: [] });
    town.fromSave(growing);
    for (let i = 0; i < 4 * TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);
    const original = town.world.buildings.get(farm.id);
    assert.equal(original.type, BT.LIVESTOCK_FARM_3);
    assert.deepEqual(original.farm, { stage: 2, grownMonths: 8, tradeIn: 0, receipts: [] });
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

test('v6 legacyHerd, due trades, House styles and v7 map widths follow version contracts strictly', t => {
  const base = archived();
  const april = base.world.buildings[0].farm!.receipts[0];
  const herd = t.mock.method(TownRng.prototype, 'livestock');

  // v6 immature Livestock: legacyHerd=true stays frozen; absent legacyHerd remains eligible at maturity.
  for (const legacyHerd of [true, false] as const) {
    const v6 = {
      ...structuredClone(base), v: 6, tick: 16, month: 1, simAcc: 0,
      culture: 0, street: { riot: false, blocks: [] }, news: { next: 1, readThrough: 0, items: [] },
    };
    const b0 = v6.world.buildings[0] as unknown as Record<string, unknown>;
    b0.type = BT.LIVESTOCK_FARM_3;
    b0.farm = {
      stage: 1, tradeIn: 0, receipts: [], ...(legacyHerd ? { legacyHerd: true } : {}),
    };
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(v6);
    assert.deepEqual(town.toSave(), checkSave(v6).saved);
    assert.equal(town.world.buildings.get(farm.id).farm?.legacyHerd, legacyHerd ? true : undefined);
    const beforeCalls = herd.mock.callCount();
    for (let i = 0; i < 4 * TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);
    const matured = town.world.buildings.get(farm.id);
    assert.equal(herd.mock.callCount() - beforeCalls, legacyHerd ? 0 : 1);
    assert.equal(matured.type, legacyHerd ? BT.LIVESTOCK_FARM_3 : BT.SHEEP_FARM_3);
    assert.deepEqual(matured.farm, {
      stage: 2, grownMonths: 8, tradeIn: legacyHerd ? 0 : 7, receipts: [],
    });
  }

  // v6 saved due trades (tradeIn 0 and 1) keep their wait on upgrade and settle on the next working close.
  for (const tradeIn of [0, 1] as const) {
    const v6Due = {
      ...structuredClone(base), v: 6, tick: 95, simAcc: SIM_STEP / 2,
      culture: 0, street: { riot: false, blocks: [] },
    };
    (v6Due.world.buildings[0] as unknown as Record<string, unknown>).farm = { stage: 2, tradeIn, receipts: [april] };
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.fromSave(v6Due);
    assert.equal(town.world.buildings.get(farm.id).farm?.tradeIn, tradeIn);
    town.update(SIM_STEP / 2, 1);
    const settled = town.world.buildings.get(farm.id).farm!;
    assert.equal(settled.receipts.length, 2);
    assert.equal(settled.receipts[1].itemId, 'practice-pad');
    assert.ok(settled.tradeIn >= 5 && settled.tradeIn <= 7);
  }

  // v<6 modulo-6 House variants and v6 rounded (0..5) and 12-style (0..255) House variants all pass.
  for (const [v, rawVariant, expectedVariant] of [[5, 130, 4], [6, 4, 4], [6, 130, 130], [7, 130, 130]] as const) {
    const world = new World(48, 16, 'river');
    const home = world.addBuilding(BT.HOUSE, 10, 10, rawVariant, 4);
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.newCity({ name: 'Styles', size: 'small', style: 'river', relief: 'flat', mode: 'budget', seed: 16, year: 2026 });
    const snap = town.toSave();
    snap.world = world.serialize() as SavedTown['world'];
    const { street, culture, cityHistory, ...preV6 } = snap;
    const candidate = v < 6 ? { ...preV6, v } : { ...snap, v };
    town.fromSave(candidate);
    assert.equal(town.world.buildings.get(home.id).variant, expectedVariant);
  }

  // Map sizes: v7 accepts MAP_SIZES (including 128/160 once configured) and rejects unknown widths; v<7 accepts 48/64/96 only.
  const sizes = MAP_SIZES as Record<string, number>;
  try {
    sizes.wide = 128;
    sizes.vast = 160;
    for (const [key, width] of [['wide', 128], ['vast', 160]] as const) {
      const town = new Town({ settings: { fires: false, dayNight: false } });
      town.newCity({ name: 'Wide', size: key, style: 'river', relief: 'flat', mode: 'sandbox', seed: 16, year: 2026 });
      assert.equal(town.world.n, width);
      const v7 = town.toSave();
      assert.equal(v7.v, 7);
      const copy = new Town();
      copy.fromSave(v7);
      assert.equal(copy.world.n, width);
      assert.throws(() => copy.fromSave({ ...v7, v: 6 }), { kind: 'damaged' });
      const { street, culture, cityHistory, ...preV6 } = v7;
      for (const oldV of [2, 3, 4, 5]) {
        const news = oldV === 2 ? { next: 1, items: [] } : v7.news;
        assert.throws(() => copy.fromSave({ ...preV6, v: oldV, news }), { kind: 'damaged' });
      }
    }
    for (const unknownWidth of [32, 80, 192]) {
      const badWorld = new World(unknownWidth, 16, 'river').serialize();
      const town = new Town();
      town.newCity({ name: 'Check', size: 'small', style: 'river', relief: 'flat', mode: 'sandbox', seed: 16, year: 2026 });
      const bad = { ...town.toSave(), world: badWorld };
      assert.throws(() => town.fromSave(bad), { kind: 'damaged' });
    }
  } finally {
    delete sizes.wide;
    delete sizes.vast;
  }

  // Pre-v7 converted outcomes with earlier 2-month receipt dates upgrade and re-save cleanly in v7.
  const v6Outcome = {
    ...structuredClone(base), v: 6, tick: 128, month: 8, simAcc: 0,
    culture: 0, street: { riot: false, blocks: [] },
    news: {
      next: 4, readThrough: 0,
      items: [
        base.news.items[0],
        { ...base.news.items[0], id: 2, month: 5, receipt: { ...april, tradeNumber: 2, month: 5 } },
        { id: 3, kind: 'transformation', buildingType: BT.WOOL_MILL_3, month: 7, year: 2026, x: 3, y: 7, siteId: 1 },
      ],
    },
  };
  const convertedRow = v6Outcome.world.buildings[0] as unknown as Record<string, unknown>;
  convertedRow.type = BT.WOOL_MILL_3;
  delete convertedRow.farm;
  convertedRow.tradeHistory = [
    april,
    { ...april, tradeNumber: 2, month: 5 },
    { ...april, tradeNumber: 3, month: 7 },
  ];
  const convertedTown = new Town({ settings: { fires: false, dayNight: true } });
  convertedTown.fromSave(v6Outcome);
  const upgradedOutcome = convertedTown.toSave();
  assert.equal(upgradedOutcome.v, 7);
  assert.equal(convertedTown.world.buildings.get(farm.id).type, BT.WOOL_MILL_3);
  assert.equal(convertedTown.world.buildings.get(farm.id).tradeHistory?.length, 3);
  convertedTown.fromSave(upgradedOutcome);
  assert.deepEqual(convertedTown.toSave(), upgradedOutcome);

  // Damaged v6/v7 farm bounds and future v8 saves are rejected without replacing the current town.
  const live = new Town({ settings: { fires: false, dayNight: true } });
  live.fromSave(base);
  for (let i = 0; i < 4; i++) live.update(SIM_STEP / 4, 1);
  const valid = live.toSave();
  assert.throws(() => live.fromSave({ ...valid, v: SAVE_VERSION + 1 }), { kind: 'newer' });
  for (const badFarm of [
    { stage: 2, tradeIn: 5, receipts: valid.world.buildings[0].farm!.receipts },
    { stage: 2, grownMonths: 7, tradeIn: 5, receipts: valid.world.buildings[0].farm!.receipts },
    { stage: 2, grownMonths: 9, tradeIn: 5, receipts: valid.world.buildings[0].farm!.receipts },
    { stage: 2, grownMonths: 8, tradeIn: 8, receipts: valid.world.buildings[0].farm!.receipts },
    { stage: 0, grownMonths: 4, tradeIn: 0, receipts: [] },
    { stage: 1, grownMonths: 3, tradeIn: 0, receipts: [] },
  ]) {
    const copy = structuredClone(valid);
    (copy.world.buildings[0] as unknown as Record<string, unknown>).farm = badFarm;
    assert.throws(() => live.fromSave(copy), { kind: 'damaged' });
  }
  const v6Extra = {
    ...structuredClone(base), v: 6, culture: 0, street: { riot: false, blocks: [] },
  };
  (v6Extra.world.buildings[0] as unknown as Record<string, unknown>).farm = {
    ...base.world.buildings[0].farm!, grownMonths: 8,
  };
  assert.throws(() => live.fromSave(v6Extra), { kind: 'damaged' }, 'grownMonths is v7+ only');
  const v6LongWait = {
    ...structuredClone(base), v: 6, culture: 0, street: { riot: false, blocks: [] },
  };
  (v6LongWait.world.buildings[0] as unknown as Record<string, unknown>).farm = {
    ...base.world.buildings[0].farm!, tradeIn: 5,
  };
  assert.throws(() => live.fromSave(v6LongWait), { kind: 'damaged' }, 'v6 maxWait remains 2');
  assert.deepEqual(live.toSave(), valid);
});
