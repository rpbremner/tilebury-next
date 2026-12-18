// The town in Node, without a browser. A Budget town built with the town's own tools runs across
// December and pays each month in once; nothing touches the browser's storage; a save round trip
// keeps the town as it was; and the tools report what they do, in order. The rules that must
// always hold, the balance of the funds among them, are checked after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town } from '../../src/core/town.ts';
import { TICKS_PER_MONTH } from '../../src/core/config.js';
import { START_YEAR, assertRules, budgetTown, buildTown, findSite, run, seedRandom, use, type Ledger } from './lib/towns.ts';

// Builds a Budget town and runs it from January until it is a few ticks into the next year.
function crossDecember(): { town: Town; ledger: Ledger } {
  seedRandom(1);
  const { town, ledger } = budgetTown();
  assertRules(town, ledger, 'new city');
  buildTown(town, ledger);
  run(town, ledger, 0.1, 4, () => town.sim.tick >= 12 * TICKS_PER_MONTH + 4);
  return { town, ledger };
}

// Replaces the browser's storage with objects that throw on any use. Returns a function that puts
// back what was there.
function blockStorage(): () => void {
  const names = ['localStorage', 'sessionStorage'];
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  for (const name of names) {
    const fail = (): never => { throw new Error(`${name} was used`); };
    const trap = new Proxy({}, {
      get: fail, set: fail, has: fail, deleteProperty: fail, ownKeys: fail, defineProperty: fail,
      getOwnPropertyDescriptor: fail, getPrototypeOf: fail, setPrototypeOf: fail, isExtensible: fail, preventExtensions: fail,
    });
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: trap });
  }
  return () => names.forEach((name, i) => {
    const d = before[i];
    if (d) Object.defineProperty(globalThis, name, d);
    else delete (globalThis as Record<string, unknown>)[name];
  });
}

test('a Budget town crosses December, and each month close is paid in once', () => {
  const { town, ledger } = crossDecember();
  // A close every TICKS_PER_MONTH ticks, each moving the calendar on a month: February to
  // December, then January of the next year.
  const expected = [];
  for (let i = 1; i <= 12; i++) expected.push({ month: i % 12, year: i < 12 ? START_YEAR : START_YEAR + 1, tick: i * TICKS_PER_MONTH });
  assert.deepEqual(ledger.months.map(({ month, year, tick }) => ({ month, year, tick })), expected);
  assert.equal(town.month, 0);
  assert.equal(town.year, START_YEAR + 1);
  // The funds balanced after every step, so each close was paid in once. December's close moved
  // money, so paying it twice, or not at all, would have shown.
  assert.notEqual(ledger.months[11].net, 0);
  assert.ok(town.sim.stats.pop > 0, 'people moved in');
});

test('the town never touches the browser\'s storage', () => {
  const restore = blockStorage();
  try {
    assert.throws(() => localStorage.getItem('any'), /localStorage was used/);
    const { town } = crossDecember();
    const copy = new Town();
    assert.ok(copy.fromSave(JSON.parse(JSON.stringify(town.toSave()))));
    copy.update(0.5, 1);
  } finally {
    restore();
  }
});

test('a save round trip keeps the map, the buildings and the money', () => {
  const { town } = crossDecember();
  const saved = town.toSave();
  const copy = new Town();
  assert.equal(copy.fromSave(JSON.parse(JSON.stringify(saved))), true);
  assert.deepEqual(copy.toSave(), saved);
  for (const k of ['terrain', 'deco', 'road', 'h', 'waterDist', 'shade'] as const) assert.deepEqual(copy.world[k], town.world[k], k);
  const buildings = (t: Town) => [...t.world.buildings.values()].map((b) => [b.type, b.x, b.y, b.size, b.variant, b.occ, b.base]);
  assert.deepEqual(buildings(copy), buildings(town));
  for (const k of ['name', 'mode', 'funds', 'month', 'year', 'timeOfDay', 'milestone'] as const) assert.equal(copy[k], town[k], k);
  // Loading carries on where the town was saved: no time passes.
  assert.equal(copy.sim.tick, town.sim.tick);
  assertRules(copy, undefined, 'reopened');
  // A save in another format is not loaded.
  assert.equal(new Town().fromSave({ ...saved, v: 2 }), false);
});

test('tools report what they do as events, in the order it happens', () => {
  seedRandom(2);
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 6, 2);
  use(town, 'level', x, y, x + 5, y + 1);
  const heard = () => ledger.events.splice(0).map((e) => e.type === 'sound' ? `sound ${e.name}` : e.type);
  heard();
  assert.ok(use(town, 'road', x, y + 1, x + 5, y + 1));
  assert.deepEqual(heard(), ['sound road', 'commit', 'changed']);
  assert.ok(use(town, 'house', x + 1, y, x + 3, y));
  assert.deepEqual(heard(), ['burst', 'burst', 'burst', 'sound place', 'commit', 'changed']);
  assert.equal(use(town, 'house', x + 1, y, x + 3, y), false);
  assert.deepEqual(heard(), ['toast', 'sound error']);
  // Two houses and the two road tiles in front of them.
  assert.ok(use(town, 'bulldoze', x + 1, y, x + 2, y + 1));
  assert.deepEqual(heard(), ['burst', 'burst', 'burstTile', 'burstTile', 'sound bulldoze', 'commit', 'changed']);
  assert.ok(town.undo());
  assert.deepEqual(heard(), ['undo', 'changed', 'sound click']);
  assert.ok(town.demolish(town.world.bld[y * town.world.n + x + 1]));
  assert.deepEqual(heard(), ['burst', 'sound bulldoze', 'commit', 'changed']);
  assertRules(town, ledger, 'after the tools');
});

test('Bulldoze is free, so it works in debt', () => {
  seedRandom(3);
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 6, 3), n = town.world.n;
  use(town, 'level', x, y, x + 5, y + 2);
  assert.ok(use(town, 'road', x, y + 1, x + 5, y + 1));
  assert.ok(use(town, 'trees', x, y + 2, x + 5, y + 2));
  town.funds = ledger.expected = -500;
  assertRules(town, ledger, 'in debt');
  // Paid tools wait for money.
  assert.match(town.plan({ tool: 'house', sx: x, sy: y, ex: x, ey: y })?.label ?? '', /not enough money/);
  assert.equal(use(town, 'house', x, y), false);
  // Bulldoze clears a road tile and a tree tile, and charges nothing.
  for (const [tx, ty] of [[x + 2, y + 1], [x + 3, y + 2]]) {
    const p = town.plan({ tool: 'bulldoze', sx: tx, sy: ty, ex: tx, ey: ty });
    assert.ok(p && p.count === 1 && p.cost === 0 && !p.bad, `plan at ${tx},${ty}: ${p?.label}`);
    assert.ok(use(town, 'bulldoze', tx, ty), `bulldoze at ${tx},${ty}`);
    assert.equal(town.world.road[ty * n + tx] + town.world.deco[ty * n + tx], 0, `cleared ${tx},${ty}`);
    assertRules(town, ledger, `bulldozed ${tx},${ty}`);
  }
  assert.equal(town.funds, -500);
});
