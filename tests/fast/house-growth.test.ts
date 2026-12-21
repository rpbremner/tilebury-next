import assert from 'node:assert/strict';
import test from 'node:test';
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { figuresNow } from '../../src/core/economy.ts';
import { afterHouseMonth, assessHouse, houseProgress, NEW_HOUSE } from '../../src/core/houses.ts';
import { buildingLook, lookLevel, lookVariant } from '../../src/core/look.ts';
import { checkSave, SAVE_VERSION } from '../../src/core/saves.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { december, july, june, may, top } from './fixtures/house-growth.ts';
import { assertRules, Ledger, marketStreet as street, run, use } from './lib/towns.ts';

test('two Houses on one street: the east House needs a nearer working Shop', () => {
  const unmet = (sample: typeof may) => sample.progress.next?.checks.filter(c => !c.met).map(c => c.key);
  assert.equal(may.progress.goodMonths, 5);
  assert.deepEqual(unmet(may), []);
  assert.deepEqual(unmet(june.west), ['police', 'fire']);
  assert.deepEqual(unmet(june.east), ['shop']);
  assert.equal(june.east.progress.goodMonths, 0);
  assert.deepEqual(unmet(july), []);
  assert.equal(july.progress.goodMonths, 1);
  assert.equal(december.progress.level, 2);
  assert.equal(top.progress.next, null);
  for (const [sample, level, capacity, rate] of [
    [june.west, 2, 9, 2], [june.east, 1, 6, 1.5], [top, 3, 12, 2.5],
  ] as const) {
    const look = buildingLook(sample.building);
    assert.equal(lookVariant(look), sample.building.variant);
    assert.deepEqual([lookLevel(look), sample.progress.level, sample.progress.capacity, sample.progress.taxPerResident],
      [level, level, capacity, rate]);
  }
});

test('the street grows in place at month close, with new rates in the forecast but not the paid bill', () => {
  for (const mode of ['budget', 'sandbox'] as const) {
    const { town, ledger, west, east, x, y, to } = street(mode);
    const unmet = () => houseProgress(town, east)!.next!.checks.filter(c => !c.met).map(c => c.key);
    const { id, variant } = west;
    to(5);
    assert.deepEqual(west.house, may.building.house);
    const before = town.funds, version = town.world.version;
    to(6);
    assert.deepEqual([west.house, east.house], [june.west.building.house, june.east.building.house]);
    assert.deepEqual(unmet(), ['shop']);
    assert.equal(town.world.buildingAt(x, y), west);
    assert.deepEqual([west.id, west.variant, lookLevel(buildingLook(west))], [id, variant, 2]);
    assert.ok(town.world.version > version);
    const f = town.sim.figures;
    assert.equal(f.cap, 15);
    assert.equal(f.income, Math.round(west.occ * 2 + east.occ * 1.5 + f.workers * 1.25));
    const paid = Math.round(f.pop * 1.5 + f.workers * 1.25) - f.upkeep;
    assert.equal(ledger.months[5].net, paid);
    assert.equal(town.funds, mode === 'budget' ? before + paid : 0);

    assert.ok(use(town, 'shop', x + 9, y));
    assert.deepEqual(unmet(), ['shop'], 'the new Shop must hire first');
    to(7);
    assert.deepEqual(unmet(), []);
    assert.deepEqual(east.house, july.building.house);
    assert.ok(west.occ > 6);
    to(12);
    assert.deepEqual(east.house, december.building.house);
    assert.ok(use(town, 'police', x + 2, y + 2) && use(town, 'fire', x + 5, y + 2));
    to(23);
    assert.equal(east.house?.goodMonths, 11);
    to(24);
    assert.deepEqual(east.house, top.building.house);
    to(25);
    assert.ok(east.occ > 9);
    assert.equal(town.sim.figures.cap, 24);
    assert.equal(town.sim.figures.income, Math.round(town.sim.figures.pop * 2.5 + town.sim.figures.workers * 1.25));
    assert.equal(houseProgress(town, town.world.buildingAt(x + 1, y)), null);
  }
});

test('only working retail counts, and a failed month breaks the streak without any action on pause', () => {
  const { town, west, x, y, to } = street();
  const shop = town.world.buildingAt(x + 1, y);
  const served = () => houseProgress(town, west)!.next!.checks.find(c => c.key === 'shop')!.met;
  to(3);
  assert.ok(served());
  assert.ok(use(town, 'bulldoze', x + 1, y + 1));
  assert.ok(shop.occ > 0 && !served(), 'workers still leaving a disconnected Shop');
  assert.ok(town.undo() && served());
  town.settings.fires = true;
  town.fires.ignite(shop);
  assert.ok(!served(), 'burning Shop');
  town.fires.putOut(shop);
  town.settings.fires = false;
  assert.ok(town.demolish(shop.id) && use(town, 'office', x + 2, y - 1));
  assert.equal(west.house?.goodMonths, 3);
  to(4);
  assert.ok(town.sim.factorsFor(west).shop === 0 && !served(), 'an Office provides jobs but no shopping');
  assert.equal(west.house?.goodMonths, 0);
  assert.ok(use(town, 'mall', x + 4, y - 2));
  to(5);
  assert.ok(served());
  assert.equal(west.house?.goodMonths, 1);
  const before = town.toSave();
  town.sim.refresh();
  houseProgress(town, west);
  town.update(1, 0);
  assert.deepEqual(town.toSave(), before);
});

test('the longest streak wins, ties follow tiles, and promotions share spare jobs only on their own roads', () => {
  const { town } = street();
  const w = town.world = new World(48, 16, 'river');
  // Each row is a separate job market. Build east-to-west to oppose tile order.
  for (const [y, homes, shops] of [[5, 2, 1], [15, 4, 4], [25, 3, 1]]) {
    for (let x = 1; x <= 4; x++) w.addRoad(x, y);
    for (let x = homes; x >= 1; x--) {
      const b: Building = w.addBuilding(BT.HOUSE, x, y - 1, 0, 6);
      b.happy = 90;
      b.house = { ...NEW_HOUSE, goodMonths: x === 4 ? 7 : 5 };
    }
    for (let x = 1; x <= shops; x++) w.addBuilding(BT.SHOP, x, y + 1, 0, 6);
  }
  town.fromSave({ ...town.toSave(), tick: 8 * TICKS_PER_MONTH - 1, month: 7 });
  assert.ok(town.sim.figures.unemp < 0.15);
  const read = (x: number, y: number) => houseProgress(town, town.world.buildingAt(x, y - 1))!;
  assert.equal(read(1, 25).next!.checks.find(c => c.key === 'jobs')!.met, false);
  town.sim.step();
  const levels = (y: number, n: number) => Array.from({ length: n }, (_, i) => read(i + 1, y).level);
  assert.deepEqual(levels(5, 2), [2, 1], 'eight jobs support one expansion, not two');
  assert.deepEqual(levels(15, 4), [2, 1, 1, 2], 'three slots town-wide, including the longest wait');
  assert.equal(read(2, 15).goodMonths, 6, 'deferred, not reset');
  assert.equal(read(1, 25).goodMonths, 0, 'too few jobs on this street today');
});

test('thresholds are inclusive; one good month interrupts a year of decline', () => {
  const near = { shop: true, park: true, police: true, fire: true };
  const net = { jobless: 0, jobs: 8, labor: 3.3 };
  const b = { ...may.building, happy: 60 };
  const step = (home: typeof b) => afterHouseMonth(assessHouse(home, near, net));
  assert.equal(step(b).level, 2);
  for (const change of [{ happy: 59.99 }, { fire: 0.1 }, { occ: 0 }]) assert.equal(step({ ...b, ...change }).goodMonths, 0);
  const ready = { ...june.west.building.house, goodMonths: 11 };
  assert.equal(step({ ...b, house: ready, happy: 72 }).level, 3);
  const atRisk = { ...june.west.building.house, badMonths: 11 };
  assert.equal(step({ ...b, house: atRisk, happy: 45 }).badMonths, 0);
  assert.deepEqual(step({ ...b, house: atRisk, happy: 44 }), NEW_HOUSE);
});

test('after twelve bad closes a House loses one level, not its identity, and residents still fit', () => {
  const { town, x, y, east, to } = street();
  assert.ok(use(town, 'shop', x + 9, y));
  to(6);
  assert.ok(use(town, 'police', x + 2, y + 2) && use(town, 'fire', x + 5, y + 2));
  to(19);
  assert.equal(east.house?.level, 3);
  assert.ok(town.demolish(town.world.buildingAt(x + 9, y).id));
  to(30);
  assert.ok(east.occ > 9);
  assert.deepEqual(east.house, { level: 3, goodMonths: 0, badMonths: 11 });
  const copy = new Town({ settings: town.settings });
  copy.fromSave(town.toSave());
  const ledger = new Ledger(copy);
  run(copy, ledger, SIM_STEP, 1, () => ledger.months.length === 1);
  const b = copy.world.buildingAt(east.x, east.y);
  assert.deepEqual([b.id, b.occ, b.house], [east.id, 9, { level: 2, goodMonths: 0, badMonths: 0 }]);
  const history = copy.toSave().cityHistory!;
  assert.equal(history.year.levelsLost, 1);
  assert.equal(history.homes.find(([id]) => id === east.id)![1].occupants, 9);
  assert.equal(copy.sim.figures.cap, 21);
  assert.equal(copy.sim.trips.total, copy.sim.figures.pop);
});

test('a level change seals both histories for that site, not later independent edits or a new demolition', () => {
  const { town, ledger, west, x, y, to } = street();
  to(5);
  const before = town.funds;
  assert.ok(use(town, 'park', x + 4, y - 1));
  const price = before - town.funds;
  assert.ok(town.demolish(west.id) && town.undo());
  const live = town.world.buildings.get(west.id);
  assert.equal(live.house.goodMonths, 5);
  to(6);
  const paid = town.funds, rng = town.rng.toSave();
  assert.equal(live.house.level, 2);
  assert.ok(!town.redo(), 'cannot replay the older demolition');
  assert.ok(!town.undoStack.some(e => e.added.some(b => b.id === west.id)));
  assert.ok(town.undo(), 'can still remove the later park');
  assert.equal(town.funds, paid + price);
  assert.ok(town.demolish(west.id) && town.undo() && town.redo() && town.undo());
  assert.deepEqual(town.world.buildings.get(west.id).house, live.house);
  assert.deepEqual(town.rng.toSave(), rng);
  assertRules(town, ledger, 'Undo after growth');
});

test('only House occupants get the higher rate and fractional taxes combine before rounding', () => {
  const w = new World(48, 16, 'river');
  const home: Building = w.addBuilding(BT.HOUSE, 1, 1, 0, 5);
  home.house = june.west.building.house;
  w.addBuilding(BT.APARTMENT, 2, 1, 0, 11);
  w.addBuilding(BT.TOWER, 3, 1, 0, 20);
  w.addBuilding(BT.SHOP, 6, 1, 0, 2);
  const f = figuresNow(w.buildings, 0, 0, 0);
  assert.deepEqual([f.pop, f.cap, f.residentTaxes, f.workerTaxes, f.income], [36, 429, 56.5, 2.5, 59]);
});

test('v2-v4 Houses start at level 1; only a saved qualifying streak can finish on the next tick', () => {
  const { town, ledger, west } = street();
  run(town, ledger, SIM_STEP, 1, () => town.sim.tick === 6 * TICKS_PER_MONTH - 1);
  const saved = town.toSave();
  for (const v of [2, 3, 4, 5, 6, SAVE_VERSION]) {
    const input = structuredClone(saved);
    input.world.buildings.find(b => b.id === west.id)!.variant = 130;
    if (v < 5) for (const b of input.world.buildings) delete b.house;
    const { street, culture, cityHistory, ...beforeV6 } = input;
    const old = { ...(v < 6 ? beforeV6 : input), v, news: v === 2 ? { next: 1, items: [] } : input.news };
    const copy = new Town({ settings: town.settings });
    copy.fromSave(old);
    const loaded = copy.toSave();
    assert.deepEqual(loaded, checkSave(old).saved);
    assert.deepEqual([loaded.tick, loaded.funds, loaded.rng], [saved.tick, saved.funds, saved.rng]);
    const home = copy.world.buildings.get(west.id);
    assert.equal(home.variant, v < 6 ? 4 : 130);
    assert.equal(input.world.buildings.find(b => b.id === west.id)!.variant, 130);
    assert.deepEqual(home.house, v >= 5 ? may.building.house : NEW_HOUSE);
    const book = new Ledger(copy);
    copy.sim.step();
    assert.deepEqual(home.house, v >= 5 ? june.west.building.house : { ...NEW_HOUSE, goodMonths: 1 });
    const settled = copy.toSave();
    copy.endMonth(999);
    assert.deepEqual(copy.toSave(), settled);
    assert.equal(book.months.length, 1);
    assertRules(copy, book, 'reopened June');
  }
});

test('invalid or out-of-time progress cannot replace the town or attach to a non-House', () => {
  const { town, to } = street();
  to(7);
  const saved = town.toSave(), row = saved.world.buildings[0];
  assert.equal(row.type, BT.HOUSE);
  const damage = [
    { house: undefined }, { house: { level: 2 } }, { house: { ...NEW_HOUSE, level: 4 } },
    { house: { ...NEW_HOUSE, level: 3 } }, { house: { ...NEW_HOUSE, goodMonths: 8 } },
    { house: { ...NEW_HOUSE, badMonths: 1 } }, { house: { ...NEW_HOUSE, goodMonths: -1 } },
    { house: { ...NEW_HOUSE, goodMonths: 1.5 } }, { house: { ...NEW_HOUSE, bonus: 5 } },
    { house: { level: 2, goodMonths: 1, badMonths: 1 } }, { house: NEW_HOUSE, occ: 7 }, { occ: 10 },
  ];
  for (const change of damage) {
    const bad = structuredClone(saved);
    Object.assign(bad.world.buildings[0], change);
    assert.throws(() => town.fromSave(bad), { kind: 'damaged' });
  }
  const other = structuredClone(saved);
  other.world.buildings.find(b => b.type === BT.SHOP)!.house = NEW_HOUSE;
  assert.throws(() => town.fromSave(other), { kind: 'damaged' });
  const { street: history, culture, cityHistory, ...beforeV6 } = saved;
  assert.throws(() => town.fromSave({ ...beforeV6, v: 4 }), { kind: 'damaged' });
  assert.deepEqual(town.toSave(), saved);
});
