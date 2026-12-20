import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_BUILDING, lookFacing, lookFamily, lookStage, lookType, lookVariant } from '../../src/core/look.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { FarmDriver, type FarmSite, type TownCue } from '../../src/view/farms/farm-driver.ts';
import { facingToward } from '../../src/view/farms/flock.ts';
import { ITEM_ART } from '../../src/view/farms/items.ts';
import { ART, LOOK_ANIMAL, LOOK_PROP, STAGE } from '../../src/view/farms/model.ts';
import { CHANGE, changeDust } from '../../src/view/farms/transform.ts';

// A small town with stand-in building types: what the catalog's farm and outcome types map to.
const N = 24, SHEEP = 200, SHOP = 201, MILL = 202, SPACE = 203, LAB = 204;
const ARTS: Readonly<Record<number, number>> = {
  [SHEEP]: ART.SHEEP_FARM, [MILL]: ART.WOOL_MILL, [SPACE]: ART.SPACE_CENTER, [LAB]: ART.LAB,
};
interface Bld { id: number; type: number; x: number; y: number; size: number; base: number; occ: number; born: number; farm?: { stage: number } }

class World {
  n = N;
  version = 0;
  road = new Uint8Array(N * N);
  buildings = new Map<number, Bld>();
  hasRoad(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < N && y < N && this.road[y * N + x] === 1; }
  add(type: number, x: number, y: number, size: number, farm = true): Bld {
    const b: Bld = { id: this.buildings.size + 1, type, x, y, size, base: 0, occ: 1, born: -1e9 };
    if (farm && type === SHEEP) b.farm = { stage: 2 };
    this.buildings.set(b.id, b);
    this.version++;
    return b;
  }
  roadRow(y: number, x0 = 0, x1 = N - 1): void { for (let x = x0; x <= x1; x++) this.road[y * N + x] = 1; this.version++; }
}

function setup() {
  const world = new World(), listeners: ((e: TownCue) => void)[] = [];
  const town = { world, clock: 0, on(f: (e: TownCue) => void) { listeners.push(f); } };
  const particles = { puffs: 0, add() { this.puffs++; } };
  const driver = new FarmDriver({ town, particles, nightFactor: () => 1 }, { artOf: (t) => ARTS[t] ?? 0, groundAt: () => 0.2 });
  world.roadRow(10);
  const farm = world.add(SHEEP, 3, 7, 3), shop = world.add(SHOP, 12, 11, 1);
  const say = (e: TownCue) => { for (const f of listeners) f(e); };
  // Runs the town for some seconds of real time at a game speed, as Game.update does.
  const run = (seconds: number, speed = 1, each?: () => void) => {
    for (let t = 0; t < seconds - 1e-9; t += 0.05) { town.clock += 0.05; driver.update(0.05 * speed); each?.(); }
  };
  return { world, town, particles, driver, farm, shop, say, run };
}

// What the driver draws this frame: the sheep (look variant = the item carried) and everything else.
function frame(driver: FarmDriver, rot = 0) {
  const list = new FrameList();
  driver.prepare(N, rot, { a0: 0, a1: N - 1, b0: 0, b1: N - 1 });
  for (let d = 0; d <= 2 * N - 2; d++) driver.emit(list, d);
  const sheep: number[] = [];
  let other = 0;
  for (let i = 0; i < list.count; i++) {
    if (list.kind[i] === SPRITE && lookFamily(list.key[i]) === LOOK_ANIMAL) sheep.push(lookVariant(list.key[i]));
    else other++;
  }
  return { sheep, other };
}

const fiddle = (farm: FarmSite, partner: FarmSite): TownCue =>
  ({ type: 'flock', trip: { farmId: farm.id, partnerId: partner.id, itemId: 'secondhand-fiddle' } });

test('a flock cue sends the flock to the partner and home, the lead sheep carrying the item after the deal', () => {
  const { driver, farm, shop, say, run, particles } = setup();
  const look = driver.look(farm);
  assert.equal(lookFamily(look), LOOK_BUILDING);
  assert.equal(lookType(look), ART.SHEEP_FARM);
  assert.equal(lookStage(look), STAGE.GROWN);
  assert.equal(lookFacing(look), facingToward(2), 'the gate faces the road to the south');
  say(fiddle(farm, shop));
  assert.equal(lookStage(driver.look(farm)), STAGE.FLOCK_AWAY);
  run(3);
  const early = frame(driver).sheep;
  assert.ok(early.length > 0 && early.every((c) => c === 0), 'sheep on the road, carrying nothing yet');
  let carried = false, home = -1, t = 3;
  run(60, 1, () => {
    t += 0.05;
    if (frame(driver).sheep.includes(ITEM_ART.SECONDHAND_FIDDLE)) carried = true;
    if (home < 0 && lookStage(driver.look(farm)) === STAGE.GROWN) home = t;
  });
  assert.ok(carried, 'the lead sheep brings the fiddle home');
  assert.equal(particles.puffs, 10, 'a puff of dust at the door at the deal');
  assert.ok(home > 10 && home < 16, `home before the next trade, after ${home.toFixed(1)} s`);
  assert.equal(frame(driver).sheep.length, 0);
});

test('trips run on game time, skip cues while out or without a way, and end when the road is cut', () => {
  const { world, driver, farm, shop, say, run } = setup();
  say({ type: 'flock', trip: { farmId: farm.id, partnerId: 999, itemId: 'secondhand-fiddle' } });
  assert.equal(lookStage(driver.look(farm)), STAGE.GROWN, 'no partner, no trip');
  say(fiddle(farm, shop));
  run(30, 0);
  assert.equal(frame(driver).sheep.length, 0, 'paused: nobody has left the yard');
  run(4);
  const out = frame(driver).sheep.length;
  assert.ok(out > 0);
  say(fiddle(farm, shop));
  assert.equal(frame(driver).sheep.length, out, 'a second cue while out is skipped');
  world.road[10 * N + 9] = 0;
  world.version++;
  run(0.05);
  assert.equal(lookStage(driver.look(farm)), STAGE.GROWN, 'the cut road ends the trip');
  assert.equal(frame(driver).sheep.length, 0);
  say(fiddle(farm, shop));
  assert.equal(lookStage(driver.look(farm)), STAGE.GROWN, 'and no new trip without a route');
});

test('a farm that becomes something else shows the farm, then dust, scattering sheep and the new building', () => {
  const { world, town, driver, farm, shop, say, run, particles } = setup();
  say(fiddle(farm, shop));
  run(2);
  // As the town changes it: the same record, a new type, no farm state, born again.
  farm.type = MILL;
  delete farm.farm;
  farm.born = town.clock;
  world.version++;
  say(fiddle(farm, shop));
  run(0.1);
  assert.equal(particles.puffs, changeDust(3));
  assert.equal(lookType(driver.look(farm)), ART.SHEEP_FARM, 'the farm stays until the dust is thick');
  assert.equal(lookStage(driver.look(farm)), STAGE.GROWN, 'with its flock back, not away');
  assert.equal(driver.scaleY(farm), 1);
  run(CHANGE.SWAP);
  assert.equal(lookType(driver.look(farm)), ART.WOOL_MILL);
  assert.ok(driver.scaleY(farm) < 1, 'the mill grows in');
  const runners = frame(driver).sheep;
  assert.ok(runners.length > 0 && runners.every((c) => c === 0), 'the sheep scatter, carrying nothing');
  run(CHANGE.END);
  assert.equal(frame(driver).sheep.length, 0);
  assert.equal(driver.scaleY(farm), 1);
  assert.equal(lookType(driver.restingLook(farm)), ART.WOOL_MILL);
});

test('launch cues run a launch, one at a time, and the resting look keeps the rocket', () => {
  const { world, driver, say, run } = setup();
  const site = world.add(SPACE, 15, 6, 3);
  assert.equal(lookStage(driver.look(site)), 0, 'rocket ready');
  say({ type: 'launch', siteId: site.id });
  run(2);
  assert.equal(lookStage(driver.look(site)), 1, 'the pad empties as the rocket goes');
  assert.equal(lookStage(driver.restingLook(site)), 0);
  assert.ok(frame(driver).other > 0, 'the launch draws its effects');
  run(10);
  say({ type: 'launch', siteId: site.id });
  run(10);
  assert.equal(lookStage(driver.look(site)), 0, 'a cue during a launch is skipped');
  say({ type: 'launch', siteId: site.id });
  run(1);
  assert.equal(lookStage(driver.look(site)), 1);
});

test('a staffed lab makes nearby street lights stutter, and its effects turn with its facing', () => {
  const { world, driver, run } = setup();
  const lab = world.add(LAB, 15, 11, 3);
  let low = 1, far = 1;
  run(60, 1, () => {
    low = Math.min(low, driver.streetLight(14.5, 10.5, 0, N));
    far = Math.min(far, driver.streetLight(1.5, 1.5, 0, N));
  });
  assert.ok(low < 0.6, `a light beside the lab dips to ${low.toFixed(2)}`);
  assert.equal(far, 1, 'lights far away are untouched');
  assert.equal(lookFacing(driver.look(lab)), facingToward(0), 'its front faces the road to the north');
  const props = (rot: number) => {
    const list = new FrameList();
    driver.prepare(N, rot, { a0: 0, a1: N - 1, b0: 0, b1: N - 1 });
    for (let d = 0; d <= 2 * N - 2; d++) driver.emit(list, d);
    let k = 0;
    for (let i = 0; i < list.count; i++) if (list.kind[i] === SPRITE && lookFamily(list.key[i]) === LOOK_PROP) k++;
    return k;
  };
  assert.ok(props(0) > 0 && props(1) > 0, 'its props draw from any side');
  lab.occ = 0;
  let dark = 1;
  run(30, 1, () => { dark = Math.min(dark, driver.streetLight(14.5, 10.5, 0, N)); });
  assert.equal(dark, 1, 'an unstaffed lab leaves the lights alone');
});

test('a farm faces the network it trades on, not a dead-end stub in front of its gate', () => {
  const { world, driver, say, run } = setup();
  // A plot with a lone road tile at its south gate and a separate street down its east side.
  const farm = world.add(SHEEP, 9, 14, 3), shop = world.add(SHOP, 13, 20, 1);
  world.road[17 * N + 10] = 1;
  for (let y = 12; y < N; y++) world.road[y * N + 12] = 1;
  world.version++;
  assert.equal(lookFacing(driver.look(farm)), facingToward(1), 'the gate turns to the street');
  say(fiddle(farm, shop));
  assert.equal(lookStage(driver.look(farm)), STAGE.FLOCK_AWAY);
  run(3);
  assert.ok(frame(driver).sheep.length > 0, 'and the flock gets out');
});

test('the renderer hears when a farm grows or changes, but not when other things are built', () => {
  const { world, town, driver, farm, run } = setup();
  run(0.05);
  const before = world.version;
  world.add(SHOP, 20, 3, 1);
  run(0.05);
  assert.equal(driver.reshapedSince(before), false, 'a new shop elsewhere');
  const grown = world.version;
  farm.farm = { stage: 1 };
  world.version++;
  run(0.05);
  const changed: number[] = [];
  assert.equal(driver.reshapedSince(grown, b => changed.push(b.id)), true, 'the farm went back a stage');
  assert.deepEqual(changed, [farm.id], 'invalidate the changed farm, not the distant shop');
  assert.equal(driver.reshapedSince(world.version), false);
  farm.type = MILL;
  delete farm.farm;
  farm.born = town.clock;
  world.version++;
  assert.equal(driver.reshapedSince(world.version - 1), true, 'and it changed into a mill');
});

test('a farm whose gate misses the road still faces it and sends its flock; a new town starts clean', () => {
  const { world, town, driver, say, run } = setup();
  // A road down the east side touching only the corner tile below the farm's south-east corner.
  const farm = world.add(SHEEP, 3, 14, 3), shop = world.add(SHOP, 8, 20, 1);
  for (let y = 17; y < N; y++) world.road[y * N + 5] = 1;
  for (let x = 5; x < 9; x++) world.road[19 * N + x] = 1;
  world.version++;
  assert.equal(lookFacing(driver.look(farm)), facingToward(2));
  const ghost = driver.ghostLook(SHEEP, 15, 11, 3);
  assert.equal(lookStage(ghost), STAGE.NEW, 'a plot about to be placed is new');
  assert.equal(lookFacing(ghost), facingToward(0), 'and already faces the road beside it');
  assert.equal(driver.ghostLook(SHOP, 15, 11, 1), 0);
  say(fiddle(farm, shop));
  assert.equal(lookStage(driver.look(farm)), STAGE.FLOCK_AWAY);
  run(3);
  assert.ok(frame(driver).sheep.length > 0);
  town.world = new World();
  assert.equal(driver.look(farm), 0, 'the old farm is not in the new town');
  assert.equal(frame(driver).sheep.length, 0);
});
