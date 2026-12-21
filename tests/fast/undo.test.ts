import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, TERRAIN, TICKS_PER_MONTH } from '../../src/core/config.js';
import { figuresNow } from '../../src/core/economy.ts';
import { Town, type Building, type Mode } from '../../src/core/town.ts';
import { Ledger, START_YEAR, assertRules, budgetTown, buildTown, findSite, run, twoNetworkTown, use } from './lib/towns.ts';

function block(mode: Mode = 'budget') {
  const town = new Town();
  town.newCity({ name: 'Undo', size: 'small', style: 'river', relief: 'flat', mode, seed: 4242, year: START_YEAR });
  const ledger = new Ledger(town), { x, y } = findSite(town, 12, 8);
  use(town, 'bulldoze', x, y, x + 11, y + 7);
  return { town, ledger, x, y };
}

test('undoing a road after two months and redoing it a month later moves only its price', () => {
  const { town, ledger, home, shop } = twoNetworkTown();
  const w = town.world, { x, y } = home, first = town.toSave(), start = ledger.months.length;
  assert.ok(use(town, 'road', x + 11, y + 1, x + 11, y + 5));
  const price = first.funds - town.funds;
  assert.ok(price > 0 && home.comp === shop.comp);
  run(town, ledger, 0.5, 1, () => ledger.months.length === start + 2);
  town.update(0.125, 1);
  town.recordNews({ kind: 'note', text: 'Two months later.' });
  const joined = town.toSave(), clock = town.clock, version = w.version;
  const earned = ledger.months.slice(start).reduce((sum, m) => sum + m.net, 0);
  assert.ok(earned > 0);
  assert.ok(town.undo());
  assert.deepEqual(town.toSave(), {
    ...joined, funds: first.funds + earned, world: { ...first.world, buildings: joined.world.buildings },
  });
  assert.equal(town.clock, clock);
  assert.ok(w.version > version && home.comp !== shop.comp);
  assert.equal(w.buildings.get(home.id), home);
  assert.deepEqual(town.sim.figures, figuresNow(w.buildings, town.sim.compCount, w.countRoads().roads, w.countRoads().bridges, town));
  for (const c of town.cars.list) assert.ok(w.road[c.path[c.k]]);
  run(town, ledger, 0.5, 1, () => ledger.months.length === start + 3);
  const apart = town.toSave();
  assert.ok(town.redo());
  assert.deepEqual(town.toSave(), {
    ...apart, funds: apart.funds - price, world: { ...joined.world, buildings: apart.world.buildings },
  });
  assert.equal(home.comp, shop.comp);
  assert.deepEqual(ledger.events.filter(e => e.type === 'undo' || e.type === 'redo'),
    [{ type: 'undo', change: price }, { type: 'redo', change: -price }]);
  assertRules(town, ledger, 'reconnected');
});

test('a row of apartments keeps its latest occupants and IDs but earns nothing while absent', () => {
  const { town, ledger, x, y } = block(), w = town.world;
  assert.ok(use(town, 'road', x, y + 1, x + 6, y + 1));
  assert.ok(use(town, 'trees', x, y, x + 3, y));
  const trees = w.deco.slice();
  assert.ok(use(town, 'apartment', x, y, x + 3, y));
  run(town, ledger, 0.5, 1, () => town.sim.tick === TICKS_PER_MONTH);
  const built = town.toSave().world, first: Building = w.buildingAt(x, y);
  assert.ok(first.occ > 0 && first.crime > 0);
  assert.ok(town.undo());
  assert.deepEqual(w.deco, trees);
  assert.deepEqual([w.buildings.size, town.sim.trips.total, town.sim.stats.income], [0, 0, 0]);
  first.occ = 0; // A reference from a past event must not alias the stored row.
  run(town, ledger, 0.5, 1, () => town.sim.tick === 2 * TICKS_PER_MONTH);
  assert.ok(ledger.months[1].net < 0);
  const rng = town.rng.toSave();
  assert.ok(town.redo());
  assert.deepEqual(town.toSave().world, built);
  assert.deepEqual(town.rng.toSave(), rng);
  assert.equal(town.sim.trips.homes[0], w.buildingAt(x, y));
  assert.ok(town.undo() && use(town, 'sand', x, y) && use(town, 'house', x, y));
  assert.equal(w.buildingAt(x, y).id, built.nextId);
  assert.equal(town.redo(), false);
  assertRules(town, ledger, 'replacement');
});

test('a bulldozer drag restores whole buildings in simulation order and recaptures them on Redo', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger), w = town.world;
  const factory: Building = w.buildingAt(x + 10, y + 2), neighbor = w.buildingAt(x + 8, y + 2);
  const initial = town.toSave();
  // A house, half of the factory, a shop and two road tiles.
  assert.ok(use(town, 'bulldoze', x + 9, y + 2, x + 10, y + 6));
  assert.equal(w.buildingAt(x + 11, y + 3), null);
  assert.ok(town.undo());
  assert.deepEqual(town.toSave(), initial);
  run(town, ledger, 0.5, 1, () => town.sim.tick === 2 * TICKS_PER_MONTH);
  const staffed = town.toSave();
  assert.ok(w.buildings.get(factory.id).occ > 0);
  assert.ok(town.redo() && town.undo());
  assert.deepEqual(town.toSave(), staffed);
  assert.equal(w.buildings.get(neighbor.id), neighbor);
  assertRules(town, ledger, 'whole drag');
});

test('a refused Redo stays available, and a free demolition works both ways in debt', () => {
  const { town, ledger, home } = twoNetworkTown();
  const x = home.x + 2, y = home.y + 3;
  assert.ok(use(town, 'house', x, y) && town.undo());
  town.funds = ledger.expected = -1;
  const before = town.toSave();
  assert.equal(town.redo(), false);
  assert.equal(use(town, 'house', x, y), false);
  assert.equal(town.demolish(-1), false);
  assert.deepEqual(town.toSave(), before);
  const next = ledger.months.length + 1;
  run(town, ledger, 0.5, 1, () => ledger.months.length === next);
  assert.equal(town.redo(), false, 'one month no longer covers the house');
  run(town, ledger, 0.5, 1, () => ledger.months.length === next + 1);
  assert.ok(town.redo());
  town.funds = ledger.expected = -1;
  assert.ok(town.demolish(home.id) && town.undo() && town.redo());
  assert.equal(town.funds, -1);
  assertRules(town, ledger, 'in debt');
});

test('Sandbox replays exact trees, propagated slopes and a graded bridge without rerolling', () => {
  const { town, ledger, x, y } = block('sandbox'), w = town.world;
  const replay = (tool: string, sx: number, sy: number, ex = sx, ey = sy) => {
    const before = w.serialize(), dist = w.waterDist.slice();
    assert.ok(use(town, tool, sx, sy, ex, ey), tool);
    const after = town.toSave();
    assert.ok(town.undo());
    assert.deepEqual(w.serialize(), before);
    assert.deepEqual(w.waterDist, dist);
    assertRules(town, ledger, `undo ${tool}`);
    assert.ok(town.redo());
    assert.deepEqual(town.toSave(), after);
    assertRules(town, ledger, `redo ${tool}`);
  };
  replay('raise', x + 3, y + 2);
  replay('raise', x + 3, y + 2);
  assert.equal(w.h[(y + 1) * (w.n + 1) + x + 3], 1, 'outside the drag');
  replay('water', x + 8, y + 3, x + 9, y + 3);
  replay('trees', x, y + 3, x + 7, y + 3);
  const h = w.h.slice();
  replay('road', x, y + 3, x + 11, y + 3);
  assert.notDeepEqual(w.h, h);
  assert.equal(town.sim.stats.bridges, 2);
  for (const e of ledger.events) if (e.type === 'undo' || e.type === 'redo') assert.equal(e.change, 0);
});

test('a stale footprint or changed form expires the boundary without partial work or a refund', () => {
  for (const undo of [true, false]) {
    const { town, ledger, x, y } = block(), w = town.world;
    assert.ok(use(town, 'road', x, y + 1) && use(town, 'house', x, y, x + 3, y));
    if (undo) w.buildingAt(x + 3, y).variant ^= 1;
    else {
      assert.ok(town.undo());
      w.addRoad(x + 3, y);
      town.afterChange();
    }
    const before = town.toSave(), version = w.version;
    const attempt = () => undo ? town.undo() : town.redo();
    ledger.events.length = 0;
    assert.equal(attempt(), false);
    assert.ok(ledger.events.some(e => e.type === 'toast' && e.text.includes(undo ? 'undo' : 'redo')));
    assert.equal(attempt(), false);
    assert.equal(w.version, version);
    assert.deepEqual(town.toSave(), before);
    assertRules(town, ledger, 'conflict');
  }
});

test('a stale grade cannot move a building, flood a raised tile or partly refund the work', () => {
  for (const conflict of ['corner', 'building', 'water']) {
    const { town, ledger, x, y } = block(), w = town.world;
    const k = (y + 4) * (w.n + 1) + x + 4;
    if (conflict === 'water') {
      assert.ok(use(town, 'water', x + 4, y + 4) && use(town, 'grass', x + 4, y + 4));
      w.h[k] = 1;
    } else {
      assert.ok(use(town, 'raise', x + 2, y + 2, x + 3, y + 3));
      if (conflict === 'corner') w.h[k] = 0;
      else w.addBuilding(BT.HOUSE, x + 3, y + 3, 0, 0);
    }
    w.version++;
    town.afterChange();
    const before = town.toSave();
    assert.equal(town.undo(), false, conflict);
    assert.deepEqual(town.toSave(), before, conflict);
    assertRules(town, ledger, conflict);
  }
});

test('ignition seals both stacks through the affected edit, leaving independent work above it', () => {
  const { town, ledger, x, y } = block(), w = town.world;
  assert.ok(use(town, 'factory', x, y));
  const id = w.buildingAt(x, y).id;
  assert.ok(use(town, 'park', x + 3, y));
  assert.ok(use(town, 'road', x, y + 2, x + 6, y + 2));
  assert.ok(town.demolish(id) && use(town, 'house', x + 4, y));
  assert.ok(town.undo() && town.undo() && town.undo());
  // Next Undo: park, then purchase. Next Redo: road, then demolition, then house.
  const b: Building = w.buildings.get(id);
  town.fires.ignite(b);
  assert.ok(town.undo());
  assert.equal(town.undo(), false);
  assert.ok(town.redo() && town.redo());
  assert.equal(town.redo(), false);
  assert.equal(w.buildings.get(id), b);
  assert.ok(b.fire > 0);
  b.burn = town.fires.ruinAt(b);
  town.fires.update(0.5);
  const ruins = w.buildingAt(x, y);
  assert.equal(ruins.type, BT.RUINS);
  assert.ok(town.undo() && town.demolish(ruins.id) && town.undo());
  assert.equal(w.buildingAt(x + 1, y + 1).id, ruins.id);
  assert.equal(w.buildings.has(id), false);
  assertRules(town, ledger, 'ruins');
});

test('clearing an active fire ends its response immediately, even while paused', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  assert.ok(use(town, 'fire', x + 12, y + 2));
  run(town, ledger, 0.5, 1, () => town.sim.tick === 32);
  const b = town.world.buildingAt(x + 2, y + 2);
  town.fires.ignite(b);
  town.fires.update(0.5);
  assert.ok(town.cars.enginesFor(b.id, false) && town.fires.burning.length);
  assert.ok(town.demolish(b.id));
  assert.equal(town.cars.enginesFor(b.id, false), 0);
  assert.equal(town.fires.burning.length, 0);
  assert.equal(town.undo(), false);
  assertRules(town, ledger, 'fire removed');
});

test('undoing the station does not undo the work of an engine already fighting a fire', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  assert.ok(use(town, 'fire', x + 12, y + 2));
  run(town, ledger, 0.5, 1, () => town.sim.tick === 32);
  const b = town.world.buildingAt(x + 2, y + 2);
  town.fires.ignite(b);
  run(town, ledger, 0.1, 1, () => town.cars.enginesFor(b.id, true) > 0 || town.sim.tick >= 64);
  assert.equal(town.cars.enginesFor(b.id, true), 1);
  assert.ok(town.undo());
  assert.equal(town.world.buildingAt(x + 12, y + 2), null);
  assert.equal(town.cars.enginesFor(b.id, true), 1);
  run(town, ledger, 0.1, 1, () => b.fire === 0 || town.sim.tick >= 96);
  assert.equal(b.fire, 0);
  assert.equal(town.world.buildings.get(b.id), b);
});

test('tree ignition seals a pending clearance, and burnout protects the changed tile again', () => {
  const { town, ledger, x, y } = block(), w = town.world;
  const i = w.idx(x + 4, y + 4);
  use(town, 'sand', x + 4, y + 4);
  assert.ok(use(town, 'trees', x + 4, y + 4));
  assert.ok(use(town, 'bulldoze', x + 4, y + 4) && town.undo());
  town.fires.igniteTree(i);
  assert.equal(town.redo() || town.undo(), false);
  // Grass leaves the burning tree in place. Once it burns out, only the later road can go.
  assert.ok(use(town, 'grass', x + 4, y + 4) && use(town, 'road', x, y));
  town.fires.update(town.fires.trees.get(i));
  assert.equal(w.deco[i], 0);
  assert.ok(town.undo());
  assert.equal(town.undo(), false);
  assert.equal(w.terrain[i], TERRAIN.GRASS);
  assertRules(town, ledger, 'burned tree');
});

test('history is bounded and belongs only to the open city', () => {
  const { town, x, y } = block();
  for (let i = 0; i < 61; i++) {
    const sand = town.world.terrain[town.world.idx(x, y)] === TERRAIN.SAND;
    assert.ok(use(town, sand ? 'grass' : 'sand', x, y));
  }
  for (let i = 0; i < 60; i++) assert.ok(town.undo());
  assert.equal(town.undo(), false);
  assert.ok(town.redo());
  town.fromSave(town.toSave());
  assert.equal(town.undo() || town.redo(), false);
  assert.ok(use(town, 'house', x, y) && use(town, 'park', x + 1, y) && town.undo());
  budgetTown(77, town);
  assert.equal(town.undo() || town.redo(), false);
});
