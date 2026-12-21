import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { buildingLook, lookFamily, lookLevel, lookType, lookVariant, LOOK_STREET } from '../../src/core/look.ts';
import { COMPLAINT_MONTHS, STACK_X, STACK_Y } from '../../src/core/street.ts';
import type { Building, Town } from '../../src/core/town.ts';
import { BuildingAppearance } from '../../src/view/appearance.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { HouseDriver } from '../../src/view/houses/house-sprites.ts';
import { FACTORY_SMOKE } from '../../src/view/sprites.js';
import { StreetDriver } from '../../src/view/street/driver.ts';
import { COUNTER_DOOR, FURNACE_DOOR, doorPoint, headingFacing, RIOT_ROLES, ROLE, THING, type StreetItem } from '../../src/view/street/index.ts';
import { factoryRow, millStreet } from './fixtures/factory-row.ts';
import { use } from './lib/towns.ts';

function streetView(town: Town) {
  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => 0 });
  const host = { get world() { return town.world; }, get clock() { return town.clock; }, particles };
  const houses = new HouseDriver(host);
  const appearance = new BuildingAppearance({ ...host, get world() { return town.world; }, farms, houses });
  const street = new StreetDriver({ town, appearance, nightFactor: () => 0 });
  const draw = (rot = 0) => {
    const n = town.world.n, list = new FrameList();
    appearance.update(0);
    street.prepare(n, rot, { a0: 0, b0: 0, a1: n - 1, b1: n - 1 });
    for (let d = 0; d <= 2 * n - 2; d++) street.emit(list, d);
    const looks: number[] = [];
    for (let i = 0; i < list.count; i++) {
      if (list.kind[i] === SPRITE && lookFamily(list.key[i]) === LOOK_STREET) looks.push(list.key[i]);
    }
    const items: StreetItem[] = [];
    street.sample({
      time: street.time, night: 0,
      add: item => items.push({ ...item }),
      addAll: (pool, count) => items.push(...pool.slice(0, count).map(item => ({ ...item }))),
      plume: () => {},
    });
    return { looks, items, types: looks.map(lookType) };
  };
  return { appearance, draw, street };
}

test('the real queue posts forms at the painted window, loads, tips into the furnace, stains and returns the sheet', () => {
  const { town, office, factory, to } = factoryRow(), { appearance, draw } = streetView(town);
  assert.deepEqual([STACK_X, STACK_Y], FACTORY_SMOKE.slice(0, 2));
  assert.equal(draw().looks.length, 0);
  to(14);
  assert.deepEqual(new Set(draw().types), new Set([THING.BILLOW]));
  to(15);
  const [wx, wy] = doorPoint(office, COUNTER_DOOR, 'e', 0.1);
  const [tx, ty] = doorPoint(factory, FURNACE_DOOR, 's', 0.64);
  let queue = false, posted = false, loaded = false, tipped = false, mustard = false, stained = false, sheet = false;
  for (let i = 0; i < COMPLAINT_MONTHS * TICKS_PER_MONTH; i++) {
    const { items, looks, types } = draw();
    queue ||= types.filter(t => t === ROLE.FORM).length >= 4;
    for (const item of items) {
      if (item.kind === 'form' && item.raise > 0.8) {
        assert.ok(Math.hypot(item.x - wx, item.y - wy) < 0.05);
        assert.equal(headingFacing(item.heading), 3);
        posted = true;
      }
      if (item.kind === 'truck') {
        assert.ok(town.world.hasRoad(Math.floor(item.x), Math.floor(item.y)));
        if (!loaded && posted && item.load === 1) {
          loaded = true;
          const frozen = draw();
          town.update(75, 0);
          assert.deepEqual(draw(), frozen);
          town.fromSave(town.toSave());
          assert.deepEqual(draw(), frozen);
        }
        if (loaded && item.tilt! > 0.8 && item.load! > 0 && item.load! < 1) {
          assert.ok(types.includes(THING.PAPER));
          assert.ok(Math.hypot(item.x - tx, item.y - ty) < 0.05);
          tipped = true;
        }
      }
      if (item.kind === 'line' && item.stain === 1 && mustard) stained = true;
      if (item.kind === 'sheet' && stained && types.includes(ROLE.SHEET)) sheet = true;
    }
    mustard ||= tipped && looks.some(l => lookType(l) === THING.BILLOW && (lookVariant(l) & 32) !== 0);
    town.update(SIM_STEP, 1);
  }
  assert.deepEqual({ queue, posted, loaded, tipped, mustard, stained, sheet },
    { queue: true, posted: true, loaded: true, tipped: true, mustard: true, stained: true, sheet: true });
  assert.deepEqual(new Set(draw().types), new Set([THING.BILLOW]));
  for (const b of [office, factory]) {
    const current = town.world.buildings.get(b.id);
    assert.equal(appearance.frameLook(current), buildingLook(current));
  }
});

test('a change of occupancy does not restart a delivery or move the queue', () => {
  const { town, to, factory } = factoryRow(), { draw } = streetView(town);
  to(16);
  const before = draw();
  assert.ok(before.types.includes(THING.TRUCK));
  const home: Building | undefined = town.street.blocks[0].homes.map(h => town.world.buildings.get(h.homeId))
    .find(b => b?.type === BT.HOUSE && b.occ && b.comp === factory.comp);
  assert.ok(home);
  home.occ = 0;
  assert.deepEqual(draw(1).items, before.items);
});

test('a street follows the actual records through Undo, route loss, House growth, reload and a new city', () => {
  const { town, office, factory, to } = factoryRow(), { draw, appearance, street } = streetView(town);
  to(16);
  const during = draw();
  assert.ok(during.types.includes(THING.TRUCK));
  assert.notEqual(appearance.frameLook(office), buildingLook(office));
  assert.ok(town.demolish(office.id));
  assert.ok(!draw().types.includes(THING.TRUCK));
  assert.equal(appearance.frameLook(factory), buildingLook(factory));
  assert.ok(town.undo());
  assert.deepEqual(draw(), during);
  assert.notEqual(town.world.buildings.get(office.id), office);
  assert.ok(town.redo() && town.undo());
  assert.equal(town.news.items.filter(i => i.kind === 'complaints').length, 1);
  to(36);
  town.update(SIM_STEP, 1);
  assert.ok(draw().types.includes(ROLE.ARTIST));
  const house: Building = town.world.buildings.get(town.street.blocks[0].homes.find(h =>
    h.moved && town.world.buildings.get(h.homeId).type === BT.HOUSE)!.homeId);
  const treated = appearance.frameLook(house);
  assert.notEqual(treated, buildingLook(house));
  assert.equal(lookLevel(treated), house.house!.level);
  assert.equal(appearance.restingLook(house), buildingLook(house));
  const earned = town.culture;
  assert.ok(use(town, 'bulldoze', 21, 27, 22, 27));
  // The town's own squirrel visit by the park on the west street carries on; nothing else does.
  const left = draw();
  assert.ok(town.squirrels && left.types.length > 0);
  assert.equal(street.count, left.types.filter(t => t === THING.SQUIRREL).length);
  assert.equal(appearance.frameLook(house), buildingLook(house));
  assert.ok(town.undo());
  draw();
  assert.equal(appearance.frameLook(house), treated);
  assert.ok(town.demolish(house.id));
  draw();
  assert.ok(town.undo());
  const replacement = town.world.buildings.get(house.id);
  assert.notEqual(house, replacement);
  draw(2);
  assert.equal(appearance.frameLook(replacement), treated);
  assert.equal(town.culture, earned);
  town.fromSave(town.toSave());
  draw(3);
  assert.equal(appearance.frameLook(town.world.buildings.get(house.id)), treated);
  town.newCity({ name: 'Next', mode: 'sandbox', size: 'small', seed: 243, style: 'island', relief: 'flat' });
  draw();
  assert.equal(street.count + town.culture, 0);
});

test('rioters are drawn on the street, not in buildings, and disperse on recovery without a real fire', () => {
  const town = millStreet(), { draw } = streetView(town);
  for (let i = 0; i < 18; i++) town.update(SIM_STEP, 1);
  const saved = town.toSave();
  for (let r = 0; r < 4; r++) {
    const { items, types } = draw(r);
    assert.ok(RIOT_ROLES.some(role => types.includes(role)) && types.includes(THING.TRASH_FIRE));
    for (const p of items.filter(p => p.kind === 'rioter')) {
      assert.ok(town.world.hasRoad(Math.floor(p.x), Math.floor(p.y)));
    }
  }
  assert.deepEqual(town.toSave(), saved);
  assert.equal(town.fires.burning.length, 0);
  assert.ok(town.demolish(town.world.buildingAt(21, 26).id));
  assert.ok(use(town, 'park', 21, 26, 22, 26));
  for (let i = 0; i < 12; i++) town.update(SIM_STEP, 1);
  assert.deepEqual(draw().types, []);
});
