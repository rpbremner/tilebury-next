// The saved town (src/core/saves.ts): it keeps every building's state, burning
// buildings and trees, the news log and the building IDs, so a reopened town burns on, with
// engines sent again once; burning trees cleared while paused don't spoil a save; reopening
// rebuilds the crime and cover maps, and with fires off puts the fires out; and a damaged save is
// refused whole, leaving the town as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Town, type Building, type TownEvent } from '../../src/core/town.ts';
import { BUILDINGS } from '../../src/core/catalog.ts';
import { checkSave, SAVE_VERSION, type SavedTown } from '../../src/core/saves.ts';
import { headline, NEWS_LIMIT } from '../../src/core/news.ts';
import { b64ToBytes, bytesToB64 } from '../../src/core/util.js';
import { assertRules, budgetTown, buildTown, findSite, Ledger, run, use } from './lib/towns.ts';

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
    next: 3, readThrough: 1,
    items: [
      { id: 1, month: 0, year: 2026, kind: 'note', text: 'A shop opened its doors.', x: x + 6, y: y + 5 },
      { id: 2, month: 1, year: 2026, kind: 'note', text: 'The town counted its residents.' },
    ],
  };
  return { town, ledger, x, y, tree };
}

const plain = (save: SavedTown): SavedTown => JSON.parse(JSON.stringify(save));

// Frozen on 883f762: alderBend(), a Stadium at 15,10, run to month 56, then town.toSave(). A save
// is checked against today's rooms, jobs and ticket price, so changing one can lock a player out.
test('a city saved before prices and taxes changed still opens whole, and stays in the black', () => {
  const save: SavedTown = JSON.parse(readFileSync(new URL('./fixtures/alder-bend-v7.json', import.meta.url), 'utf8'));
  assert.ok(save.news.items.some(i => i.kind === 'match' && i.receipts > 0));
  // No home held more than 360 people in those days. Bigger ones since don't excuse a damaged file.
  const damaged = structuredClone(save), month = damaged.cityHistory!.months.at(-1)! as { cap: number; homes: number };
  month.cap = month.homes * 361;
  assert.throws(() => checkSave(damaged), { kind: 'damaged' });
  assert.throws(() => checkSave({ ...save, pumps: [] }), { kind: 'damaged' });
  const town = new Town({ settings: { fires: false, dayNight: true } }), ledger = new Ledger(town);
  ledger.expected = save.funds;
  town.fromSave(save);
  assert.deepEqual(plain(town.toSave()), { ...save, v: SAVE_VERSION });
  run(town, ledger, 0.5, 1, () => ledger.months.length === 12);
  assert.ok(ledger.months.every(m => m.net > 0));
});

test('every fire is news even when alarms are throttled; old reports survive the loss of a site', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 2, 1);
  assert.ok(use(town, 'house', x, y, x + 1, y));
  const a = town.world.buildingAt(x, y), b = town.world.buildingAt(x + 1, y);
  town.fires.ignite(a);
  town.fires.ignite(b);
  town.fires.ignite(a);
  town.fires.putOut(b);
  town.fires.destroy(a);
  assert.equal(ledger.events.filter(e => e.type === 'sound' && e.name === 'alarm').length, 1);
  const ruins = town.world.buildingAt(x, y);
  assert.deepEqual(town.news.items.map(i => [i.kind, i.siteId]), [
    ['fire', a.id], ['fire', b.id], ['extinguished', b.id], ['burned', ruins.id],
  ]);
  assert.ok(town.demolish(ruins.id) && use(town, 'shop', x, y));
  const copy = new Town(), saved = plain(town.toSave());
  const def = BUILDINGS[a.type], fireRisk = def.fireRisk;
  try {
    Object.assign(def, { fireRisk: 0 });
    copy.fromSave(saved);
  } finally {
    Object.assign(def, { fireRisk });
  }
  assert.deepEqual(copy.news, town.news);
  assert.equal(headline(copy.news.items.at(-1)!, copy.name), 'House burned down');
  Object.assign(saved.news.items[0], { buildingType: 999 });
  assert.throws(() => copy.fromSave(saved), { kind: 'damaged' });
  assertRules(town, ledger, 'replaced site');
});

test('version 2 news upgrades without guessing site IDs; the recent history keeps counting across reloads', () => {
  const { town } = budgetTown();
  const legacy = { id: 9, year: town.year, month: 0, text: 'Old news', x: 0, y: 0 };
  const { street, culture, ...beforeV6 } = town.toSave();
  const old = { ...beforeV6, v: 2, news: { next: 10, items: [legacy] } };
  town.fromSave(old);
  assert.deepEqual(town.news, { next: 10, readThrough: 0, items: [{ ...legacy, kind: 'note' }] });
  town.news.readThrough = 9;
  const before = town.toSave();
  for (let i = 0; i < NEWS_LIMIT + 1; i++) town.recordNews({ kind: 'note', text: `Report ${i}` }, { x: 0, y: 0 });
  assert.equal(before.news.items.length, 1);
  const copy = new Town();
  copy.fromSave(plain(town.toSave()));
  copy.recordNews({ kind: 'note', text: 'More news' });
  assert.equal(copy.news.readThrough, 9);
  assert.deepEqual(copy.news.items.map(i => i.id), Array.from({ length: NEWS_LIMIT }, (_, i) => i + 12));
  budgetTown(7, copy);
  assert.deepEqual(copy.news, { next: 1, readThrough: 0, items: [] });
  assert.throws(() => town.fromSave({ ...old, news: { ...old.news, readThrough: 9 } }), { kind: 'damaged' });
});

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
    'unrecognized news': (s) => { s.news.items[0].kind = 'unknown'; },
    'missing news facts': (s) => { delete s.news.items[0].text; },
    'news about a future building': (s) => { s.news.items[0].siteId = s.world.nextId; },
    'read past the end': (s) => { s.news.readThrough = s.news.next; },
  };
  for (const [why, change] of Object.entries(damage)) {
    const bad = structuredClone(good), replaced = change(bad);
    assert.throws(() => copy.fromSave(replaced ?? bad), { name: 'SaveError', kind: 'damaged' }, why);
    assert.deepEqual(copy.toSave(), good, `unchanged after ${why}`);
  }
});
