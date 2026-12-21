import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import { POP_MILESTONES } from '../../src/core/config.js';
import { sampleMarket } from '../../src/core/economy.ts';
import { previewService, quoteServices, serviceUse } from '../../src/core/services.ts';
import { TRAFFIC_HEAVY } from '../../src/core/sim.js';
import type { Building, Town } from '../../src/core/town.ts';
import { World, treeDecoValue } from '../../src/core/world.js';
import { canning } from './fixtures/operations.ts';
import { assertRules, budgetTown, use } from './lib/towns.ts';

function street(start = 2, end = 32) {
  const { town, ledger } = budgetTown();
  const w = town.world = new World(48, 1, 'river');
  assert.ok(use(town, 'road', start, 12, end, 12));
  const place = (type: number, x: number, y: number, occ = BUILDINGS[type].jobs ?? 0): Building => {
    assert.equal(w.canPlace(type, x, y), null);
    return w.addBuilding(type, x, y, 0, occ);
  };
  const fill = () => sampleMarket(w.buildings.values(), town.sim.compCount).fill;
  const quote = (labor = fill()) => quoteServices(town, labor, town.sim.operations);
  const at = (b: Building) => serviceUse(town, b.id)!;
  return { town, ledger, w, place, fill, quote, at };
}

function roadTrip(town: Town, path: number[]) {
  const { road, n } = town.world;
  assert.ok(path.length > 1);
  assert.ok(path.every(t => road[t]));
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    assert.equal(Math.abs(a % n - b % n) + Math.abs(Math.floor(a / n) - Math.floor(b / n)), 1);
  }
}

test('one gross service quote uses current workers and visitors, never pays or replaces another business', () => {
  const { town, ledger, place, fill, quote, at } = street();
  place(BT.TOWER, 10, 9, 360);
  const pool = place(BT.PUBLIC_POOL, 7, 13), museum = place(BT.CITY_MUSEUM, 10, 13);
  const show = place(BT.AMPHITHEATER, 13, 13), shop = place(BT.SHOP, 16, 13);
  const art = place(BT.ART_SCHOOL, 8, 10), library = place(BT.LIBRARY, 6, 10), school = place(BT.SCHOOL, 13, 10);
  const cannery = place(BT.CANNERY, 22, 10);
  place(BT.CASINO_2, 2, 10);
  place(BT.TOWNHALL, 24, 10);
  place(BT.STADIUM, 27, 8);
  town.afterChange();
  const { sim } = town;
  sim.operations.clear();
  sim.operations.set(cannery.id, canning.connected);
  const before = town.toSave(), total = quote();
  const fees = [pool, museum, show].map(b => at(b).income);
  assert.ok(fees.every(n => Number.isInteger(n) && n > 0));
  assert.equal(total, fees.reduce((sum, n) => sum + n));
  assert.equal(quote(), total);
  assert.equal(sim.operations.get(cannery.id), canning.connected);
  assert.equal(sim.operations.size, 7);
  assert.ok(at(show).bonus);
  for (const b of [art, library, school]) {
    assert.equal(at(b).income, 0);
    assert.ok(at(b).served > 0 && at(b).served <= at(b).capacity);
  }
  assert.deepEqual(town.toSave(), before);
  assert.equal(town.cars.list.length, 0);
  assertRules(town, ledger, 'quoted twice');

  const full = at(pool).potential, students = at(school).served;
  assert.ok(at(pool).income < full, 'current labor cannot fill all the shifts');
  shop.fire = 0.5;
  sim.maps!.traffic[town.world.idx(13, 12)] = TRAFFIC_HEAVY;
  pool.occ = 4;
  quote();
  assert.ok(!at(show).bonus);
  assert.ok(at(school).served < students);
  assert.ok(at(pool).income > 0 && at(pool).income < full);
  assert.equal(at(pool).potential, full);
  pool.fire = 0.5;
  quote();
  assert.equal(at(pool).income, 0);
  pool.fire = 0;
  assert.equal(quote(fill().fill(0)), 0, 'departing staff cannot keep the doors open');
  assert.equal(at(pool).state, 'closed');
});

test('preview and operation agree on a bridge shortcut, not just membership of the same network', () => {
  const { town, place, quote, at } = street();
  town.milestone = POP_MILESTONES.indexOf(250) + 1;
  assert.ok(use(town, 'road', 2, 16, 32, 16));
  assert.ok(use(town, 'road', 32, 12, 32, 16));
  assert.ok(use(town, 'water', 2, 14, 31, 14));
  place(BT.TOWER, 9, 17, 300);
  town.afterChange();
  const drag = { tool: 'public_pool', sx: 9, sy: 9, ex: 9, ey: 9 };
  const preview = () => previewService(town, town.plan(drag, true)!)!;
  assert.equal(preview().reachable, 0);
  assert.ok(use(town, 'road', 10, 12, 10, 16));
  const before = town.toSave(), result = preview();
  assert.equal(result.reachable, 300);
  assert.deepEqual(town.toSave(), before);
  const pool = place(BT.PUBLIC_POOL, 9, 9);
  town.afterChange();
  assert.equal(town.sim.figures.operatingIncome, result.income);
  assert.equal(quote(), result.income);
  assert.deepEqual(at(pool), result);
  assert.equal(preview(), null);
  assert.ok(use(town, 'bulldoze', 10, 14));
  assert.equal(town.sim.figures.operatingIncome, 0);
  assert.equal(quote(), 0);
  assert.ok(town.undo());
  assert.equal(town.sim.figures.operatingIncome, result.income);
  assert.equal(quote(), result.income);
});

test('roadless recreation responds to working shops, two sides of a field and trees actually kept', () => {
  const { town, w, place, quote, at } = street();
  const plaza = place(BT.TOWN_PLAZA, 3, 9), shop = place(BT.SHOP, 5, 11);
  const field = place(BT.SPORTS_FIELD, 10, 8);
  place(BT.APARTMENT, 7, 11, 40);
  const east = place(BT.APARTMENT, 15, 11, 40);
  w.deco[w.idx(19, 9)] = treeDecoValue(3, 1, 0);
  w.deco[w.idx(21, 8)] = treeDecoValue(2, 0, 1);
  const woods = place(BT.WOODLAND_PARK, 18, 7);
  town.afterChange();
  assert.equal(quote(), 0);
  for (const b of [plaza, field, woods]) assert.ok(!b.road && at(b).bonus && at(b).served);
  assert.equal(at(woods).trees, 5);
  const games = at(field).served;
  east.occ = shop.occ = 0;
  quote();
  assert.ok(!at(plaza).bonus && !at(field).bonus && at(field).served < games);
  assert.equal(at(woods).served, 0);
});

test('a park can be the only recreation trip on a street, including after Undo', () => {
  const { town, w, place, quote, at } = street();
  place(BT.APARTMENT, 4, 11, 60);
  const plaza = place(BT.TOWN_PLAZA, 8, 10);
  town.afterChange();
  assert.ok(town.demolish(plaza.id));
  assert.equal(quote(), 0);
  assert.equal(at(plaza), undefined);
  assert.ok(town.undo());
  assert.notEqual(w.buildings.get(plaza.id), plaza);
  quote();
  town.cars.update(0.5);
  const car = town.cars.list.find(c => c.kind === 'car');
  assert.ok(car && car.path.includes(w.idx(4, 12)) && car.path.includes(w.idx(8, 12)));
  roadTrip(town, car.path);
});

test('market rent and real deliveries require a linked working farm, independent of food', () => {
  const { town, w, place, quote, at } = street();
  const market = place(BT.FARMERS_MARKET, 7, 10), farm = place(BT.CROP_FARM_2, 18, 10);
  place(BT.APARTMENT, 9, 11, 60);
  place(BT.APARTMENT, 21, 11, 30);
  farm.farm = { stage: 2, grownMonths: 8, tradeIn: 0, receipts: [] };
  town.afterChange();
  const food = town.sim.figures.food;
  assert.ok(quote() > 0);
  assert.equal(town.sim.figures.food, food);
  assert.equal(at(market).partnerId, farm.id);
  town.cars.update(0.1);
  const truck = town.cars.list.find(c => c.kind === 'freight');
  assert.ok(truck && truck.dest === market.id && !truck.emergency && truck.cell >= 0);
  roadTrip(town, truck.path);
  assert.ok(truck.path[0] === w.idx(18, 12) || truck.path[0] === w.idx(19, 12));
  assert.ok(use(town, 'bulldoze', 15, 12));
  assert.equal(quote(), 0);
  assert.equal(at(market).partnerId, undefined);
  assert.equal(truck.cell, -1);
  assert.deepEqual(town.sim.figures.food, food);
  assert.ok(town.undo());
  assert.ok(quote() > 0);
  farm.fire = 0.25;
  assert.equal(quote(), 0);
});

test('one ambulance takes a real priority trip to the busy block, stops and returns', () => {
  const { town, place, quote, at } = street();
  const clinic = place(BT.CLINIC, 4, 10);
  place(BT.HOUSE, 6, 11, 3);
  const block = place(BT.APARTMENT, 13, 11, 55);
  town.afterChange();
  quote();
  const { cars } = town;
  assert.equal(at(clinic).partnerId, block.id);
  cars.update(0);
  assert.equal(cars.outFrom(clinic.id), 0);
  cars.update(0.1);
  const van = cars.list.find(c => c.kind === 'ambulance');
  assert.ok(van && van.siren && van.emergency && van.cell === -1 && van.dest === block.id);
  roadTrip(town, van.path);
  quote();
  assert.equal(at(clinic).state, 'busy');
  for (let i = 0; i < 80 && van.state !== 'hold'; i++) cars.update(0.1);
  assert.equal(van.state, 'hold');
  assert.equal(cars.outFrom(clinic.id), 1);
  assert.ok(!van.siren);
  for (let i = 0; i < 25 && van.state === 'hold'; i++) cars.update(0.1);
  assert.ok(van.task.back && van.dest === clinic.id);
  roadTrip(town, van.path);
  clinic.fire = 0.25;
  cars.update(0.1);
  assert.equal(cars.outFrom(clinic.id), 0);
});

test('a depot bundles real commute requests on one lane-using bus and releases riders on demolition', () => {
  const { town, place, quote, at } = street();
  const home = place(BT.TOWER, 4, 9, 340), depot = place(BT.BUS_DEPOT, 11, 10), office = place(BT.OFFICE, 18, 10);
  town.afterChange();
  quote();
  const { cars } = town;
  for (let i = 0; i < 50 && cars.riders < 2; i++) cars.update(0.1);
  const bus = cars.buses.get(depot.id);
  assert.ok(bus && bus.kind === 'bus' && bus.cell >= 0 && !bus.emergency);
  assert.ok(bus.task.home === home.id && bus.task.job === office.id);
  roadTrip(town, bus.path);
  quote();
  assert.ok(at(depot).served >= 2 && at(depot).served === cars.riders);
  assert.equal(cars.civilians, cars.list.filter(c => c.kind === 'car').length);
  const saved = town.toSave();
  assert.ok(town.demolish(depot.id));
  assert.equal(bus.cell, -1);
  assert.equal(cars.riders, 0);
  assert.equal(cars.buses.size, 0);
  cars.update(0.5);
  assert.equal(cars.riders, 0);
  town.fromSave(saved);
  quoteServices(town, sampleMarket(town.world.buildings.values(), town.sim.compCount).fill, town.sim.operations);
  assert.equal(at(depot).served, 0);
  assert.ok(at(depot).capacity > 0);
  assert.deepEqual(town.toSave(), saved);
});

test('freight uses an actual edge road, survives unrelated edits and drops a severed route', () => {
  const { town, w, place, quote } = street(0);
  const yard = place(BT.FREIGHT_YARD, 13, 9);
  place(BT.TOWER, 4, 9, 220);
  town.afterChange();
  assert.equal(quote(), 0);
  const { cars } = town;
  cars.update(0.1);
  const truck = cars.list.find(c => c.kind === 'freight');
  assert.ok(truck && truck.task.station === yard.id && !truck.emergency && truck.cell >= 0);
  roadTrip(town, truck.path);
  assert.equal(truck.path.at(-1), w.idx(0, 12));
  assert.ok(use(town, 'trees', 30, 25));
  assert.equal(truck.state, 'drive');
  assert.ok(use(town, 'bulldoze', 0, 12));
  assert.equal(truck.cell, -1);
  for (let i = 0; i < 25; i++) cars.update(0.1);
  assert.equal(cars.outFrom(yard.id), 0);
  assert.ok(!cars.cells.includes(truck));
});

test('no new sites: no quote, no dispatch and the same shared curb for police and fire', () => {
  const { town, place, quote } = street();
  const police = place(BT.POLICE, 7, 13), fire = place(BT.FIRE, 9, 13);
  const home = place(BT.TOWER, 8, 9, 240);
  town.afterChange();
  const before = town.rng.toSave();
  assert.equal(quote(), 0);
  town.cars.spawnServices(1);
  assert.deepEqual(town.rng.toSave(), before);
  assert.equal(town.cars.launch('car', police, home, false), null);
  const patrol = town.cars.launch('police', police, home, true);
  const engine = town.cars.sendEngine(fire, home);
  for (const c of [patrol, engine]) assert.ok(c && c.emergency && c.cell === -1 && c.path.length === 1);
});

test('a queued bus leaves space for the back of a truck two lane cells ahead', () => {
  const { town, w } = street();
  const cars = town.cars, path = Array.from({ length: 7 }, (_, i) => w.idx(10 + i, 12));
  const truck = cars.make('freight', path, { id: 1 });
  const bus = cars.make('bus', path, { id: 2 });
  truck.pulling = bus.pulling = false;
  truck.k = 1;
  truck.t = 0.5;
  bus.t = 0.8;
  cars.place(truck);
  cars.place(bus);
  assert.ok(cars.claim(truck, 1, 1) && cars.claim(bus, 0, 1));
  assert.ok(cars.step(bus, 0.15, null));
  assert.ok(bus.t > 0.8 && truck.x - bus.x >= 0.62);
});
