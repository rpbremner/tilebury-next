// The town in Node, without a browser. A Budget town built with the town's own tools runs across
// December and pays each month in once; nothing touches the browser's storage; a save round trip
// keeps the town as it was; and the tools report what they do, in order. The rules that must
// always hold, the balance of the funds among them, are checked after every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town, type TownEvent } from '../../src/core/town.ts';
import type { RandomState } from '../../src/core/rng.ts';
import { figuresNow } from '../../src/core/economy.ts';
import { BT, MAP_SIZES, TICKS_PER_MONTH } from '../../src/core/config.js';
import { Ledger, START_YEAR, assertRules, budgetTown, buildTown, findSite, run, use } from './lib/towns.ts';

test('larger river maps keep room for working farms past the old edge, including after reload', () => {
  for (const size of ['wide', 'vast'] as const) {
    const town = new Town({ settings: { fires: false, dayNight: false } });
    town.newCity({ name: 'Low Bank', size, seed: 243, style: 'river', relief: 'flat', mode: 'budget', year: START_YEAR });
    const w = town.world, n = w.n, ledger = new Ledger(town);
    assert.equal(n, MAP_SIZES[size]);
    assert.ok(n > MAP_SIZES.large && 2 * n * n <= 65536);
    const y = n - 6;
    let x = n - 4;
    while (x > 0 && (w.canPlace(BT.CROP_FARM_4, x, y) || w.isWater(x, y + 4) || w.isWater(x, y + 5))) x--;
    assert.ok(x > 0 && use(town, 'road', x, y + 4));
    assert.ok(use(town, 'crop_farm_4', x, y));
    assert.ok(use(town, 'apartment', x, y + 5));
    for (let tick = 0; tick < 12 * TICKS_PER_MONTH; tick++) town.update(0.5, 1);
    assert.equal(town.sim.figures.food.local, 320);
    assertRules(town, ledger, size);
    const copy = new Town({ settings: town.settings }), saved = town.toSave();
    copy.fromSave(JSON.parse(JSON.stringify(saved)));
    assert.equal(copy.world.buildingAt(x + 3, y + 3).id, w.buildingAt(x, y).id);
    assert.deepEqual(copy.toSave(), saved);
    assert.equal(copy.sim.figures.food.local, 320);
  }
});

// Builds a Budget town and runs it from January until it is a few ticks into the next year.
function crossDecember(): { town: Town; ledger: Ledger } {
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

test('due rules share the closing sample, then apply once in order, even across December and reload', () => {
  const { town } = budgetTown();
  const { x, y } = findSite(town, 2, 1);
  for (const tx of [x + 1, x]) assert.ok(use(town, 'apartment', tx, y));
  const saved = town.toSave();
  saved.tick = 12 * TICKS_PER_MONTH - 1;
  saved.month = 11;
  for (const b of saved.world.buildings) b.occ = 60;
  const order: string[] = [];
  town.schedule.every(2, close => {
    order.push('plan A');
    assert.deepEqual([close.number, close.month, close.year, close.figures.pop, close.reached], [12, 11, START_YEAR, 120, 100]);
    assert.deepEqual(close.sites.map(b => b.x), [x, x + 1]);
    const site = close.sites[0];
    return t => {
      order.push('apply A');
      assert.equal(t.funds, saved.funds + close.net);
      t.recordNews({ kind: 'note', text: 'Delivery' }, site, close);
    };
  });
  town.schedule.every(3, close => {
    order.push('plan B');
    assert.equal(close.funds, saved.funds);
    return () => { order.push('apply B'); };
  });
  town.schedule.every(5, () => assert.fail('not due'));
  town.fromSave(saved);
  const ledger = new Ledger(town);
  town.on(e => { if (e.type === 'month') town.endMonth(e.net); });
  town.update(10, 0);
  town.sim.refresh();
  town.endMonth(100);
  assert.deepEqual(town.toSave(), saved);
  town.update(0.125, 4);
  assert.deepEqual(order, ['plan A', 'plan B', 'apply A', 'apply B']);
  assert.equal(ledger.months.length, 1);
  assert.deepEqual([town.month, town.year], [0, START_YEAR + 1]);
  assert.deepEqual(town.news.items.map(i => [i.kind, i.month, i.year]), [['note', 11, START_YEAR], ['milestone', 11, START_YEAR]]);
  assertRules(town, ledger, 'scheduled close');
  const settled = town.toSave();
  town.fromSave(settled);
  town.endMonth(100);
  assert.deepEqual(town.toSave(), settled);
  town.update(0.5, 1);
  assert.equal(order.length, 4);
});

test('the treasury warns once on crossing into debt and uses the month that incurred the bill', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = findSite(town, 1, 1);
  assert.ok(use(town, 'park', x, y));
  town.funds = ledger.expected = 1;
  run(town, ledger, 0.5, 4, () => ledger.months.length === 2);
  assert.ok(town.funds < 0);
  assert.deepEqual(town.news.items, [{ id: 1, kind: 'debt', month: 0, year: START_YEAR }]);
  assert.equal(ledger.events.filter(e => e.type === 'toast' && e.kind === 'bad').length, 1);
});

test('the town never touches the browser\'s storage', () => {
  const restore = blockStorage();
  try {
    assert.throws(() => localStorage.getItem('any'), /localStorage was used/);
    const { town } = crossDecember();
    const copy = new Town();
    copy.fromSave(JSON.parse(JSON.stringify(town.toSave())));
    copy.update(0.5, 1);
  } finally {
    restore();
  }
});

test('a save round trip keeps the map, every building and the money', () => {
  const { town } = crossDecember();
  const saved = town.toSave();
  const copy = new Town();
  copy.fromSave(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(copy.toSave(), saved);
  for (const k of ['terrain', 'deco', 'road', 'h', 'waterDist', 'shade'] as const) assert.deepEqual(copy.world[k], town.world[k], k);
  const buildings = (t: Town) => [...t.world.buildings.values()]
    .map((b) => [b.id, b.type, b.x, b.y, b.size, b.variant, b.occ, b.happy, b.crime, b.fire, b.burn, b.base]);
  assert.deepEqual(buildings(copy), buildings(town));
  assert.equal(copy.world.nextId, town.world.nextId);
  for (const k of ['name', 'mode', 'funds', 'month', 'year', 'timeOfDay', 'milestone', 'simAcc', 'variantSalt'] as const) assert.equal(copy[k], town[k], k);
  // Loading carries on where the town was saved: no time passes.
  assert.equal(copy.sim.tick, town.sim.tick);
  assertRules(copy, undefined, 'reopened');
  // A save from another version is refused.
  assert.throws(() => new Town().fromSave({ ...saved, v: 1 }), { name: 'SaveError', kind: 'older' });
  assert.throws(() => new Town().fromSave({ ...saved, v: saved.v + 1 }), { name: 'SaveError', kind: 'newer' });
});

test('a town saved a tick before December closes reopens as it was, and the next tick closes December once', () => {
  for (const mode of ['budget', 'sandbox']) {
    const town = new Town({ settings: { fires: false, dayNight: true } });
    town.newCity({ name: 'December', size: 'small', style: 'river', relief: 'rolling', mode, seed: 4242, year: START_YEAR });
    const ledger = new Ledger(town);
    buildTown(town, ledger);
    run(town, ledger, 0.5, 1, () => town.sim.tick >= 12 * TICKS_PER_MONTH - 1);
    assert.equal(town.month, 11, mode);
    const saved = JSON.parse(JSON.stringify(town.toSave()));
    const shown = figuresNow(town.world.buildings, town.sim.compCount, town.sim.stats.roads, town.sim.stats.bridges, town);

    // Reopening, twice, then refreshing again: no tick, payment, event or random draw, and the
    // figures for the town as it was saved.
    const copy = new Town({ settings: { fires: false, dayNight: true } }), heard: TownEvent[] = [];
    copy.on((e) => heard.push(e));
    copy.fromSave(saved);
    copy.fromSave(structuredClone(saved));
    copy.sim.refresh();
    assert.deepEqual(heard, [], mode);
    assert.deepEqual(copy.toSave(), saved, mode);
    assert.deepEqual(copy.sim.figures, shown, mode);
    assertRules(copy, undefined, `${mode}, reopened`);

    // The next tick closes December once, enters January, and pays the same net as the town that
    // was never closed, in Budget mode only.
    const after = new Ledger(copy);
    copy.update(0.5, 1);
    town.update(0.5, 1);
    const net = ledger.months.at(-1)!.net;
    assert.deepEqual(after.months, [{ month: 0, year: START_YEAR + 1, net, tick: 12 * TICKS_PER_MONTH }], mode);
    assert.equal(copy.funds, mode === 'budget' ? saved.funds + net : 0, mode);
    assertRules(copy, after, `${mode}, January`);
  }
});

test('a seeded town replays exactly, even after New City, without drawing from Math.random', (t) => {
  t.mock.method(Math, 'random', () => { throw new Error('unseeded draw'); });
  function replay(town: Town) {
    const { ledger } = budgetTown(4242, town);
    const { x, y } = buildTown(town, ledger);
    assert.ok(use(town, 'trees', x + 2, y + 3, x + 9, y + 3));
    town.fires.ignite(town.world.buildingAt(x + 2, y + 2));
    run(town, ledger, 0.1, 4, () => town.sim.tick >= 32);
    ledger.stop();
    assert.ok(town.sim.stats.pop && town.cars.list.length && town.fires.burning.length);
    return structuredClone({
      saved: town.toSave(), stats: town.sim.stats, buildings: town.world.buildings,
      cars: town.cars.list, trees: town.fires.trees, events: ledger.events,
    });
  }
  const town = new Town(), first = replay(town);
  assert.deepEqual(replay(town), first);
  assert.deepEqual(replay(new Town()), first);
});

test('planting, occupancy, traffic and fires advance only their own random streams', () => {
  const { town, ledger } = budgetTown();
  const { x, y } = buildTown(town, ledger);
  function only(name: keyof RandomState, act: () => void) {
    const before = town.rng.toSave();
    act();
    const after = town.rng.toSave();
    assert.notEqual(after[name], before[name], name);
    assert.deepEqual({ ...after, [name]: before[name] }, before);
    assertRules(town, ledger, name);
  }
  only('trees', () => assert.ok(use(town, 'trees', x + 2, y + 3, x + 9, y + 3)));
  only('occupancy', () => town.sim.step());
  only('traffic', () => town.cars.update(0.5));
  only('fire', () => town.fires.update(0.5));
});

test('reopening resumes each random stream, and a save without them is refused', () => {
  const { town } = budgetTown(0);
  const draw = (t: Town) => [t.rng.occupancy(), t.rng.traffic(), t.rng.fire(), t.rng.events(), t.rng.trees()];
  const first = draw(town);
  assert.equal(new Set(first).size, first.length);
  town.rng.traffic();
  const saved = town.toSave(), copy = new Town();
  copy.fromSave(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(draw(copy), draw(town));
  assert.throws(() => copy.fromSave({ ...saved, rng: undefined }), { name: 'SaveError', kind: 'damaged' });
  assert.throws(() => copy.fromSave({ ...saved, rng: { ...saved.rng, traffic: -1 } }), { name: 'SaveError', kind: 'damaged' });
});

test('a sheep trade repeats by map seed, tile and trade number, regardless of order or reload', () => {
  const { town } = budgetTown();
  const trade = (t: Town, tile: number, tradeNumber: number) => {
    const next = t.rng.sheepTrade(tile, tradeNumber);
    return [next(), next(), next()];
  };
  const saved = town.toSave(), result = trade(town, 123, 3);
  assert.notDeepEqual(trade(town, 124, 3), result);
  assert.notDeepEqual(trade(town, 123, 4), result);
  assert.notDeepEqual(trade(budgetTown(7).town, 123, 3), result);
  assert.deepEqual(town.toSave(), saved);
  town.rng.traffic();
  town.rng.events();
  assert.deepEqual(trade(town, 123, 3), result);
  const copy = new Town();
  copy.fromSave(town.toSave());
  assert.deepEqual(trade(copy, 123, 3), result);
});

test('tools report what they do as events, in the order it happens', () => {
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
