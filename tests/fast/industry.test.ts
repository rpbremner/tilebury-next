import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS, TAX_PER_RESIDENT, TAX_PER_WORKER, TICKS_PER_MONTH } from '../../src/core/config.js';
import { figuresNow, type TownFigures } from '../../src/core/economy.ts';
import { effectNumbers, POINTS } from '../../src/core/effects.ts';
import { previewIndustry, quoteIndustry } from '../../src/core/industry.ts';
import { placementImpact } from '../../src/core/local-effects.ts';
import type { Operations } from '../../src/core/operations.ts';
import { Town, type Building, type Mode } from '../../src/core/town.ts';
import { World } from '../../src/core/world.js';
import { canning } from './fixtures/operations.ts';
import { assertRules, Ledger, meadowbank, use } from './lib/towns.ts';

function street(mode: Mode = 'budget') {
  const town = new Town();
  town.newCity({ name: 'Mill Road', size: 'small', style: 'river', relief: 'flat', seed: 4242, mode, year: 2026 });
  const w = town.world = new World(48, 4242, 'river');
  for (let x = 3; x <= 42; x++) w.addRoad(x, 10);
  w.addBuilding(BT.TOWER, 4, 7, 0, 360);
  town.afterChange();
  return { town, ledger: new Ledger(town), w, sim: town.sim };
}

// These streets have no higher-rate Houses. Count the operating part of the
// actual bill independently of the individual quotes.
function operating(f: TownFigures) {
  return f.income - Math.round(f.pop * TAX_PER_RESIDENT + f.workers * TAX_PER_WORKER);
}

test('nine industrial returns use the quoted shift, round per site and add to taxes once', () => {
  const { town, w, sim, ledger } = street();
  assert.ok(use(town, 'water', 26, 15, 29, 15));
  for (const x of [8, 12, 16]) w.addBuilding(BT.TOWER, x, 7, 0, 360);
  const types = [BT.FACTORY, BT.MACHINE_SHOP, BT.WRECKING_YARD, BT.CANNERY, BT.FIREWORKS_PLANT,
    BT.CEMENT_WORKS, BT.FREIGHT_YARD, BT.SHIPYARD, BT.OPTICS_PLANT];
  const lots: Building[] = types.map((type, i) =>
    w.addBuilding(type, [4, 7, 9, 13, 16, 18, 22, 26, 31][i], 11, 0, BUILDINGS[type].jobs));
  w.addBuilding(BT.OFFICE, 34, 11, 0, 120);
  town.afterChange();
  const incomes = (sites: Operations) => lots.map(b => sites.get(b.id)!.income);
  const full = [48, 8, 30, 16, 45, 40, 25, 220, 150];
  assert.deepEqual(incomes(sim.operations), full);
  assert.equal(operating(sim.figures), 582);
  const partial: Operations = new Map();
  assert.equal(quoteIndustry(town, new Float64Array([0.5]), partial), 292);
  assert.deepEqual(incomes(partial), [24, 4, 15, 8, 23, 20, 13, 110, 75]);
  assert.equal(quoteIndustry(town, new Float64Array([0]), partial), 0);
  assert.ok([...partial.values()].every(op => op.state === 'closed'));
  sim.step();
  assert.deepEqual(incomes(sim.operations), full);
  assert.equal(operating(sim.figures), 582);
  assertRules(town, ledger, 'full shift');
});

test('one farm serves one Cannery within ten tiles on its roads, even through a cut and a fire', () => {
  const { town, w, sim, ledger } = street();
  w.addBuilding(BT.TOWER, 26, 7, 0, 360);
  w.nextId = canning.connected.partnerId;
  const plot: Building = w.addBuilding(BT.CROP_FARM_2, 14, 11, 0, 4);
  plot.farm = { ...plot.farm!, stage: 2 };
  const east = w.addBuilding(BT.CANNERY, 24, 11, 0, 36);
  w.addBuilding(BT.CROP_FARM_4, 33, 11, 0, 8); // Nine tiles by origin, just over ten by center.
  town.afterChange();
  assert.deepEqual(sim.operations.get(east.id), canning.connected);
  const before = town.toSave();
  assert.equal(previewIndustry(town, BT.CANNERY, 3, 11)?.potential, 16, 'eleven tiles away');
  assert.deepEqual(previewIndustry(town, BT.CANNERY, 4, 11),
    { ...canning.connected, crew: 36, comp: 0, displacedId: east.id });
  assert.deepEqual(town.toSave(), before);
  assert.deepEqual(sim.operations.get(east.id), canning.connected);

  assert.ok(use(town, 'cannery', 4, 11));
  const west = w.buildingAt(4, 11);
  assert.deepEqual(sim.operations.get(east.id), canning.connected, 'no claim until hiring');
  sim.step();
  assert.equal(sim.operations.get(west.id)?.partnerId, plot.id, 'equal distances favor tile order, not ID');
  assert.equal(sim.operations.get(east.id)?.income, 16);
  assert.equal(previewIndustry(town, BT.CANNERY, 18, 11)?.displacedId, west.id, 'distance comes before tile order');
  assert.equal(sim.figures.food.local, 80);
  assert.ok(use(town, 'bulldoze', 9, 10));
  assert.ok(west.road && west.comp !== plot.comp);
  assert.equal(sim.operations.get(west.id)?.potential, 16);
  assert.deepEqual(sim.operations.get(east.id), canning.connected);
  assert.ok(town.undo() && use(town, 'bulldoze', 4, 10, 5, 10));
  assert.ok(west.occ > 0);
  assert.deepEqual(sim.operations.get(west.id), canning.isolated);
  assert.ok(town.undo());
  town.fires.ignite(west);
  sim.refresh();
  assert.deepEqual(sim.operations.get(west.id), canning.isolated);
  assert.deepEqual(sim.operations.get(east.id), canning.connected);
  assert.equal(sim.figures.food.local, 80);
  town.fires.ignite(plot);
  sim.step();
  assert.equal(sim.operations.get(east.id)?.income, 16);
  town.fires.extinguishAll();
  assert.equal(sim.figures.food.local, 80);
  assertRules(town, ledger, 'farm road');
});

test('the paid Livestock link ends at Sheep reveal; a later Casino keeps its flat income and barn', () => {
  const { town, ledger, plot, to } = meadowbank(119);
  assert.ok(use(town, 'cannery', 8, 8));
  const id = town.world.buildingAt(8, 8).id, sim = town.sim;
  const line = () => sim.operations.get(id)!;
  const bills: number[] = [];
  town.schedule.every(1, close => {
    assert.equal(close.net, close.figures.income - close.figures.upkeep);
    bills.push(operating(close.figures) - line().income);
    if (close.number === 8) assert.equal(line().partnerId, plot().id);
    if (close.number === 32) assert.equal(close.figures.food.local, 260);
  });
  to(8 * TICKS_PER_MONTH - 1);
  assert.equal(sim.figures.food.local, 90);
  assert.equal(line().potential, 52);
  to(8 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.equal(sim.figures.food.local, 180);
  assert.equal(line().potential, 16);
  assert.equal(operating(sim.figures), line().income);
  assert.ok(use(town, 'crop_farm_2', 11, 8));
  to(32 * TICKS_PER_MONTH - 1);
  assert.equal(plot().farm!.receipts.length, 3);
  const due = town.toSave();
  town.fromSave(due);
  assert.deepEqual(town.toSave(), due);
  to(32 * TICKS_PER_MONTH);
  assert.equal(plot().type, BT.CASINO_3);
  assert.equal(plot().tradeHistory!.length, 4);
  assert.equal(sim.figures.food.local, 80, 'the linked crop still feeds the town');
  assert.equal(line().potential, 52);
  assert.equal(operating(sim.figures), line().income + 100);
  assert.deepEqual(bills, Array(32).fill(0), 'no Casino payment on the conversion bill');
  const settled = town.toSave();
  town.endMonth(999);
  town.fromSave(settled);
  town.endMonth(999);
  assert.deepEqual(town.toSave(), settled);
  to(33 * TICKS_PER_MONTH);
  assert.equal(bills[32], 100);
  assert.equal(ledger.months.length, 33);
});

test('only a reachable edge road and a rise behind the pad earn the two higher rates', () => {
  const { town, w, sim, ledger } = street();
  w.addRoad(0, 10);
  const freight = w.addBuilding(BT.FREIGHT_YARD, 10, 11, 0, 54);
  town.afterChange();
  assert.equal(sim.operations.get(freight.id)?.income, 25);
  assert.equal(previewIndustry(town, BT.CEMENT_WORKS, 25, 11)?.potential, 40);
  assert.ok(use(town, 'raise', 26, 15));
  assert.equal(w.cementRiseSide(25, 11), 2);
  assert.equal(previewIndustry(town, BT.CEMENT_WORKS, 25, 11)?.income, 95);
  w.addBuilding(BT.CEMENT_WORKS, 25, 11, 0, 90);
  town.afterChange();
  assert.ok(use(town, 'road', 1, 10, 2, 10));
  assert.equal(operating(sim.figures), 215);
  assert.equal(previewIndustry(town, BT.FREIGHT_YARD, 15, 11)?.income, 120);
  const { roads, bridges } = w.countRoads();
  assert.deepEqual(figuresNow(w.buildings, sim.compCount, roads, bridges, town), sim.figures);
  assert.ok(use(town, 'bulldoze', 2, 10));
  assert.equal(sim.operations.get(freight.id)?.income, 25);
  assert.ok(freight.road);
  assert.ok(use(town, 'lower', 26, 15));
  assert.equal(operating(sim.figures), 65);
  assert.ok(town.demolish(freight.id));
  assert.ok(!sim.operations.has(freight.id));
  assert.equal(operating(sim.figures), 40);
  assert.equal(sim.tick, 0);
  assertRules(town, ledger, 'edge route and hillside');
});

test('the Shipyard needs both open water and workers, including after a bridge or landfill', () => {
  const { town, w, sim } = street();
  assert.ok(use(town, 'water', 15, 15, 18, 15));
  const preview = previewIndustry(town, BT.SHIPYARD, 15, 11)!;
  assert.deepEqual([preview.potential, preview.crew, preview.income], [220, 198, 218]);
  const yard = w.addBuilding(BT.SHIPYARD, 15, 11, 0, 0);
  town.afterChange();
  const pay = () => sim.operations.get(yard.id)!.income;
  assert.equal(pay(), 0);
  sim.step();
  assert.equal(pay(), 22);
  for (const tool of ['road', 'grass']) {
    assert.ok(use(town, tool, 16, 15));
    assert.ok(yard.road && yard.occ && w.shipyardSide(15, 11) < 0);
    assert.equal(pay(), 0);
    assert.equal(sim.operations.get(yard.id)?.state, 'closed');
    assert.ok(town.undo());
    assert.equal(pay(), 22);
  }
});

test('a kiln previews its staffed footprint and starts and stops without disturbing Factory smoke', () => {
  const { town, w, sim } = street('sandbox');
  w.buildingAt(4, 7).occ = 0;
  const home = w.addBuilding(BT.HOUSE, 13, 12, 0, 1);
  const edge = w.addBuilding(BT.HOUSE, 17, 12, 0, 0);
  w.addBuilding(BT.HOUSE, 18, 12, 0, 0);
  assert.ok(use(town, 'road', 14, 10, 14, 12));
  const plan = town.plan({ tool: 'cement_works', sx: 10, sy: 11, ex: 10, ey: 11 }, true)!;
  const preview = placementImpact(town, plan)!;
  assert.deepEqual(preview.firstIds, [home.id, edge.id]);
  const kiln = w.addBuilding(BT.CEMENT_WORKS, 10, 11, 0, 0);
  town.afterChange();
  assert.equal(sim.factorsFor(home).poll, 0);
  sim.step();
  assert.equal(kiln.occ, 1);
  assert.equal(sim.operations.get(kiln.id)?.income, 0, 'a working kiln can round down to zero dollars');
  const smoke = sim.factorsFor(home).poll;
  assert.ok(Math.abs(smoke - 5 / 7) < 1e-6);
  assert.ok(Math.abs(home.happy - (60 + (50 - 48 * smoke - 60) * 0.3)) < 1e-6);
  assert.equal(sim.maps!.poll[sim.centre(edge)], Math.fround(1 / 7));
  assert.ok(use(town, 'bulldoze', 10, 10, 12, 10));
  assert.equal(sim.factorsFor(home).poll, 0);
  assert.ok(town.undo());
  const factory = w.addBuilding(BT.FACTORY, 15, 14, 0, 0);
  town.afterChange();
  const both = sim.maps!.poll.slice();
  town.fires.ignite(kiln);
  sim.refresh();
  const alone = sim.maps!.poll.slice();
  assert.ok(alone[sim.centre(home)] > 0 && alone[sim.centre(home)] < both[sim.centre(home)]);
  town.fires.ignite(factory);
  sim.refresh();
  assert.deepEqual(sim.maps!.poll, alone);
  town.fires.extinguishAll();
  sim.refresh();
  assert.deepEqual(sim.maps!.poll, both);
});

test('park destinations and placement reach follow each park definition', () => {
  for (const type of [BT.PARK, BT.TOWN_PLAZA, BT.SPORTS_FIELD, BT.WOODLAND_PARK]) {
    const { town, w, sim } = street('sandbox'), def = BUILDINGS[type];
    const home = w.addBuilding(BT.HOUSE, 15 + def.size, 11 + (def.size >> 1), 0, 1);
    town.afterChange();
    const plan = town.plan({ tool: def.key, sx: 15, sy: 11, ex: 15, ey: 11 }, true)!;
    const preview = placementImpact(town, plan);
    const park = w.addBuilding(type, 15, 11, 0, 0);
    town.afterChange();
    assert.ok(sim.trips.byComp.get(park.comp).fun.includes(park));
    const points = Math.round(POINTS.park * sim.factorsFor(home).park);
    assert.equal(points, effectNumbers(def)?.closest ?? 0);
    const reached = [...w.buildings.values()].filter(b => BUILDINGS[b.type].kind === 'res' &&
      Math.round(POINTS.park * sim.factorsFor(b).park) > 0);
    assert.deepEqual(new Set(preview?.homeIds), new Set(reached.map(b => b.id)));
    assert.equal(preview?.residents, reached.reduce((total, b) => total + b.occ, 0));
  }
});

test('a paused v5 Factory quotes without collecting; the next tick closes exactly once', () => {
  const { town, w } = street();
  const factory = w.addBuilding(BT.FACTORY, 16, 11, 0, 40);
  town.afterChange();
  const { street: blocks, culture, cityHistory, ...old } = town.toSave();
  const saved = { ...old, v: 5, tick: TICKS_PER_MONTH - 1 };
  const copy = new Town(), sim = copy.sim;
  copy.fromSave(saved);
  const before = copy.toSave(), ledger = new Ledger(copy);
  copy.fromSave(saved);
  sim.refresh();
  copy.update(2, 0);
  assert.deepEqual(copy.toSave(), before);
  assert.equal(ledger.events.length, 0);
  assert.equal(operating(sim.figures), 24);
  const unlocated = figuresNow(copy.world.buildings, sim.compCount, sim.stats.roads, sim.stats.bridges);
  assert.equal(unlocated.retailGap, null);
  assert.deepEqual({ ...unlocated, retailGap: { homes: 1, residents: 360 } }, sim.figures);
  sim.step();
  assert.equal(sim.operations.get(factory.id)?.income, 29);
  assert.equal(operating(sim.figures), 29);
  copy.endMonth(999);
  assert.equal(ledger.months.length, 1);
  assert.equal(copy.funds, saved.funds + sim.figures.income - sim.figures.upkeep);
  assertRules(copy, ledger, 'reopened Factory');
});
