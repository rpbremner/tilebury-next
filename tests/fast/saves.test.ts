// The saved town, version 2 (src/core/saves.ts): it keeps every building's state, burning
// buildings and trees, the news log and the building IDs, so a reopened town burns on, with
// engines sent again once; burning trees cleared while paused don't spoil a save; reopening
// rebuilds the crime and cover maps, and with fires off puts the fires out; and a damaged save is
// refused whole, leaving the town as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town, type Building, type TownEvent } from '../../src/core/town.ts';
import type { SavedTown } from '../../src/core/saves.ts';
import { b64ToBytes, bytesToB64 } from '../../src/core/util.js';
import { assertRules, budgetTown, buildTown, run, use } from './lib/towns.ts';

// A Budget town with a burning house, a burning tree, a gap in its building IDs and two news items.
function burningTown() {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  assert.ok(use(town, 'trees', x + 2, y + 3, x + 9, y + 3));
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 20);
  const house = town.world.buildingAt(x + 2, y + 2), n = town.world.n, tree = (y + 3) * n + x + 9;
  town.fires.ignite(house);
  town.fires.igniteTree(tree);
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 24);
  assert.ok(house.fire > 0 && house.burn > 0 && town.fires.trees.has(tree), 'burning');
  assert.ok(town.demolish(town.world.buildingAt(x + 6, y + 5).id));
  town.news = {
    next: 3,
    items: [
      { id: 1, month: 0, year: 2026, text: 'A shop opened its doors.', x: x + 6, y: y + 5 },
      { id: 2, month: 1, year: 2026, text: 'The town counted its residents.' },
    ],
  };
  return { town, ledger, x, y, tree };
}

const plain = (save: SavedTown): SavedTown => JSON.parse(JSON.stringify(save));

test('a save keeps every building, fires, the news and building IDs, and the town burns on as before', () => {
  const { town } = burningTown();
  const saved = plain(town.toSave()), copy = new Town();
  copy.fromSave(saved);
  assert.deepEqual(copy.toSave(), saved);
  assertRules(copy, undefined, 'reopened');
  const state = (t: Town) => ({
    buildings: [...t.world.buildings.values()].map((b) => [b.id, b.type, b.x, b.y, b.variant, b.occ, b.happy, b.crime, b.fire, b.burn]),
    burning: t.fires.burning.map((b) => b.id), trees: [...t.fires.trees], acc: t.fires.acc, news: t.news,
  });
  assert.deepEqual(state(copy), state(town));

  // With no fire station to send engines, the next fire tick goes the same way in both: the same
  // damage, spread and random draws.
  town.fires.update(0.5);
  copy.fires.update(0.5);
  assert.deepEqual(state(copy), state(town));
  assert.deepEqual(copy.rng.toSave(), town.rng.toSave());

  // A building placed after reopening gets a new ID, never one given out before.
  const next = town.world.nextId, before = new Set(copy.world.buildings.keys());
  const free = [...copy.world.buildings.values()].find((b) => b.type === 1)!;
  assert.ok(copy.demolish(free.id) && use(copy, 'house', free.x, free.y));
  const added = [...copy.world.buildings.keys()].filter((id) => !before.has(id));
  assert.deepEqual(added, [next]);
});

test('reopening with fires off puts out the saved fires', () => {
  const { town } = burningTown();
  const copy = new Town({ settings: { fires: false, dayNight: true } });
  copy.fromSave(plain(town.toSave()));
  assert.ok([...copy.world.buildings.values()].every((b) => b.fire === 0 && b.burn === 0));
  assert.deepEqual([copy.fires.trees.size, copy.fires.burning.length], [0, 0]);
  assertRules(copy, undefined, 'fires off');
});

test('clearing a burning tree while paused is final and leaves a save that reopens', () => {
  const clear: Record<string, (t: Town, x: number, y: number) => unknown> = {
    bulldozed: (t, x, y) => assert.ok(use(t, 'bulldoze', x + 9, y + 3)),
    'built over': (t, x, y) => assert.ok(use(t, 'house', x + 9, y + 3)),
    paved: (t, x, y) => assert.ok(use(t, 'road', x + 9, y + 3)),
  };
  for (const [how, act] of Object.entries(clear)) {
    const { town, x, y, tree } = burningTown(), tick = town.sim.tick;
    act(town, x, y);
    assert.equal(town.fires.trees.has(tree), false, how);
    assert.equal(town.undo(), false, how);
    assert.equal(town.redo(), false, how);
    const copy = new Town();
    copy.fromSave(plain(town.toSave()));
    assert.deepEqual([...copy.fires.trees], [...town.fires.trees], how);
    assert.equal(copy.sim.tick, tick);
    assertRules(copy, undefined, how);
  }
});

test('Undo can restore the shop but cannot remove a tree that caught fire before the demolition', () => {
  const { town, tree } = burningTown();
  const fires = town.fires.toSave();
  assert.ok(town.undo());
  assert.equal(town.undo(), false);
  const copy = new Town();
  copy.fromSave(plain(town.toSave()));
  assert.ok(copy.fires.trees.has(tree));
  assert.deepEqual(copy.fires.toSave(), fires);
});

test('reopening a burning town sends engines again at the next fire tick, once, with no alarm', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  assert.ok(use(town, 'fire', x + 12, y + 2));
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 32);
  const station = town.world.buildingAt(x + 12, y + 2), house = town.world.buildingAt(x + 2, y + 2);
  // Staffed enough for two engines, so only the guard against a second crew holds one back.
  assert.ok(Math.round(2 * station.occ / 20) >= 2, 'staffed');
  town.fires.ignite(house);
  assert.equal(town.cars.enginesFor(house.id, false), 1, 'an engine on its way');
  const copy = new Town(), heard: TownEvent[] = [];
  copy.on((e) => heard.push(e));
  copy.fromSave(plain(town.toSave()));
  // Vehicles aren't saved, and reopening sounds no alarm.
  assert.deepEqual([heard, copy.cars.list.length, copy.fires.burning.map((b) => b.id)], [[], 0, [house.id]]);
  copy.fires.update(0.5);
  assert.equal(copy.cars.enginesFor(house.id, false), 1, 'an engine sent again');
  // The fire calls again two seconds later, while that engine is still on its way: no second crew.
  for (let i = 0; i < 5; i++) copy.fires.update(0.5);
  assert.equal(copy.cars.enginesFor(house.id, false), 1, 'and no second crew');
  assert.deepEqual(heard, []);
});

test('reopening rebuilds the crime map, and with fires off a station that was burning covers its area again', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  assert.ok(use(town, 'police', x + 12, y + 2));
  run(town, ledger, 0.5, 1, () => town.sim.tick >= 34);
  const station: Building = town.world.buildingAt(x + 12, y + 2);
  const maps = (t: Town) => t.sim.maps!, police = (t: Town) => (t.sim.stations.police as Building[]).map((b) => b.id);
  town.sim.computeCrimeMap();
  assert.ok(station.occ > 0 && maps(town).crime.some((v) => v > 0), 'staffed, with some crime');
  town.fires.ignite(station);
  town.sim.computeCover();
  assert.deepEqual(police(town), [], 'a burning station covers nothing');
  const saved = plain(town.toSave());
  const burning = new Town(), quiet = new Town({ settings: { fires: false, dayNight: true } });
  burning.fromSave(saved);
  quiet.fromSave(saved);
  assert.deepEqual(maps(burning).crime, maps(town).crime);
  assert.deepEqual(police(burning), []);
  assert.deepEqual(police(quiet), [station.id]);
  assert.ok(maps(quiet).police[(y + 3) * town.world.n + x + 13] > 0);
});

test('a damaged save is refused whole, and the town is left as it was', () => {
  const { town } = burningTown();
  const good = plain(town.toSave()), copy = new Town();
  copy.fromSave(good);
  const n = good.world.n, burning = good.world.buildings.findIndex((b) => b.fire !== undefined);
  const road = b64ToBytes(good.world.road).indexOf(1);
  const withBytes = (s: SavedTown, key: 'terrain' | 'road', i: number, v: number) => {
    const b = b64ToBytes(s.world[key]);
    b[i] = v;
    s.world[key] = bytesToB64(b);
  };
  const damage: Record<string, (s: any) => unknown> = {
    'not an object': () => 'a city',
    'no version': (s) => { delete s.v; },
    'an unknown field': (s) => { s.score = 5; },
    'a month that does not match the tick': (s) => { s.month = (s.month + 1) % 12; },
    'money in Sandbox mode': (s) => { s.mode = 'sandbox'; },
    'missing random streams': (s) => { delete s.rng; },
    'truncated terrain': (s) => { s.world.terrain = bytesToB64(b64ToBytes(s.world.terrain).subarray(0, n * n - 8)); },
    'unreadable roads': (s) => { s.world.road = '***'; },
    'unknown terrain': (s) => withBytes(s, 'terrain', 0, 7),
    'a building on a road': (s) => withBytes(s, 'road', s.world.buildings[0].y * n + s.world.buildings[0].x, 1),
    'overlapping buildings': (s) => { s.world.buildings[1].x = s.world.buildings[0].x; s.world.buildings[1].y = s.world.buildings[0].y; },
    'a repeated building ID': (s) => { s.world.buildings[1].id = s.world.buildings[0].id; },
    'a building ID not below the next': (s) => { s.world.buildings[0].id = s.world.nextId; },
    'an unknown building type': (s) => { s.world.buildings[0].type = 99; },
    'too many occupants': (s) => { s.world.buildings[0].occ = 1000; },
    'an unknown building field': (s) => { s.world.buildings[0].level = 2; },
    'a fire without its damage': (s) => { delete s.world.buildings[burning].burn; },
    'a burning tree on a road': (s) => { s.fires.trees[0][0] = road; },
    'a fire clock of a whole fire tick': (s) => { s.fires.acc = 0.5; },
    'building IDs beyond the tile grid': (s) => { s.world.nextId = 2 ** 32; },
    'news out of order': (s) => { s.news.items.reverse(); },
    'news placed off the map': (s) => { s.news.items[0].x = n; },
  };
  for (const [why, change] of Object.entries(damage)) {
    const bad = structuredClone(good), replaced = change(bad);
    assert.throws(() => copy.fromSave(replaced ?? bad), { name: 'SaveError', kind: 'damaged' }, why);
    assert.deepEqual(copy.toSave(), good, `unchanged after ${why}`);
  }
});
