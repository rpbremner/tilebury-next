import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIM_STEP } from '../../src/core/config.js';
import { LOOK_STREET, LOOK_VEHICLE, lookFamily, lookType } from '../../src/core/look.ts';
import { World } from '../../src/core/world.js';
import { FrameList } from '../../src/view/frame.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { ItemPool, SQUIRRELS, SQUIRREL_POSE, StreetArt, THING, type StreetItem } from '../../src/view/street/index.ts';
import { squirrelTrial } from './fixtures/civic.ts';
import { use } from './lib/towns.ts';
import { townView as matchView } from './lib/town-view.ts';

const squirrelsOf = (items: StreetItem[]) => items.filter(it => it.kind === 'squirrel');

test('a file of squirrels comes out of the park, holds the road among the creeping cars and goes home', t => {
  const { town, park } = squirrelTrial(), v = matchView(town), visit = town.squirrels!, n = town.world.n;
  const tiles = visit.tiles.map(t => [t % n + 0.5, Math.floor(t / n) + 0.5]);
  const onVisit = (it: StreetItem, pad: number) => tiles.some(([x, y]) => Math.abs(it.x - x) <= 0.5 + pad && Math.abs(it.y - y) <= 0.5 + pad);
  const inPark = (it: StreetItem) => it.x >= park.x && it.x <= park.x + park.size && it.y >= park.y && it.y <= park.y + park.size;
  const first = squirrelsOf(v.frame().items);
  assert.ok(first.length >= 1 && first.length < SQUIRRELS && first.every(inPark), 'the first ones leave the park in file');
  let full = 0, lookout = 0, close = Infinity, sitting = 0;
  v.play(visit.ends - 1, ({ items }) => {
    const group = squirrelsOf(items);
    if (group.length < SQUIRRELS) return;
    full++;
    for (const it of group) {
      assert.ok(onVisit(it, 0.35), `on the visit's road: ${it.x.toFixed(2)}, ${it.y.toFixed(2)}`);
      if (it.pose === SQUIRREL_POSE.ALERT || it.pose === SQUIRREL_POSE.NIBBLE) sitting++;
    }
    const [cx, cy] = tiles[0];
    if (group.some(it => Math.hypot(it.x - cx, it.y - cy) < 0.13)) lookout++;
    // They hop out of a lane before a car reaches them, to the crown of the road or past the car.
    for (const c of town.cars.list) {
      if (c.alpha < 0.5) continue;
      for (const it of group) close = Math.min(close, Math.hypot(it.x - c.x, it.y - c.y));
    }
  });
  assert.ok(full > 20 && lookout === full && sitting > full * 3, JSON.stringify({ full, lookout, sitting }));
  assert.ok(close > 0.1 && Number.isFinite(close), `the nearest squirrel to a car came within ${close.toFixed(3)} tiles`);
  t.diagnostic(JSON.stringify({ frames: full, sitting, nearestCar: +close.toFixed(3) }));
  // The visit ends with the month; they go back the way they came, one after another.
  v.play(visit.ends + 1);
  assert.equal(town.squirrels, null);
  const counts: number[] = [];
  for (let i = 0; i < 24; i++) {
    town.update(SIM_STEP / 2, 1);
    const group = squirrelsOf(v.frame().items);
    counts.push(group.length);
    for (const it of group) assert.ok(onVisit(it, 0.4) || inPark(it));
  }
  assert.ok(counts[0] >= SQUIRRELS - 3 && counts.at(-1) === 0, counts.join());
  for (let i = 1; i < counts.length; i++) assert.ok(counts[i] <= counts[i - 1], 'none come back out');
});

test('the squirrels stop with the clock, turn with the map and come back to the same places after a reload', () => {
  const { town } = squirrelTrial(), v = matchView(town);
  v.play(town.sim.tick + 6);
  town.cars.clear();
  const at = squirrelsOf(v.frame().items);
  assert.equal(at.length, SQUIRRELS);
  town.update(2, 0);
  assert.deepEqual(squirrelsOf(v.frame().items), at, 'paused');
  for (let rot = 1; rot < 4; rot++) assert.deepEqual(squirrelsOf(v.frame(rot).items), at, 'the same squirrels from every side');
  const looks = (rot: number) => {
    const { list } = v.frame(rot), out: number[] = [];
    for (let i = 0; i < list.count; i++) if (lookFamily(list.key[i]) === LOOK_STREET && lookType(list.key[i]) === THING.SQUIRREL) out.push(list.depth[i]);
    return out.length;
  };
  for (let rot = 0; rot < 4; rot++) assert.equal(looks(rot), SQUIRRELS);
  town.fromSave(town.toSave());
  assert.deepEqual(squirrelsOf(v.frame().items), at, 'reopened mid-visit');
});

test('cutting the road or the park, or switching odd events off, scatters them at once, even while paused', () => {
  for (const cause of ['street', 'park', 'off']) {
    const { town, park } = squirrelTrial(), v = matchView(town), visit = town.squirrels!, n = town.world.n;
    v.play(town.sim.tick + 6);
    const before = squirrelsOf(v.frame().items);
    assert.equal(before.length, SQUIRRELS);
    if (cause === 'street') assert.ok(use(town, 'bulldoze', visit.tiles[0] % n, Math.floor(visit.tiles[0] / n)));
    if (cause === 'park') assert.ok(town.demolish(park.id));
    if (cause === 'off') town.setOddEvents(false);
    assert.equal(town.squirrels, null);
    assert.equal(squirrelsOf(v.frame().items).length, SQUIRRELS, `${cause}: they scatter from where they were`);
    town.update(0.2, 0);
    const fading = squirrelsOf(v.frame().items);
    assert.equal(fading.length, SQUIRRELS, cause);
    assert.ok(fading.every(it => (it.alpha ?? 1) < 1), cause);
    town.update(0.6, 0);
    assert.deepEqual(squirrelsOf(v.frame().items), [], `${cause}: gone while paused`);
    if (cause !== 'off') assert.ok(town.undo());
    town.update(1, 1);
    assert.deepEqual(squirrelsOf(v.frame().items), [], `${cause}: Undo brings the road back, not the visit`);
  }
});

test('a paused walk home clears if the park disappears after the visit has ended', () => {
  const { town, park } = squirrelTrial(), view = matchView(town);
  view.play(town.squirrels!.ends + 1);
  assert.equal(town.squirrels, null);
  assert.ok(squirrelsOf(view.frame().items).length);
  assert.ok(town.demolish(park.id));
  view.frame();
  town.update(1, 0);
  assert.equal(squirrelsOf(view.frame().items).length, 0);
});

test('a squirrel in front of a car on the same diagonal is drawn over it, one behind under it', () => {
  const world = new World(8, 17, 'flat');
  const pool = new ItemPool();
  for (const [x, y] of [[3.5, 3.2], [3.5, 3.8]]) {
    const it = pool.add('squirrel', x, y);
    it.pose = SQUIRREL_POSE.ALERT;
  }
  const street = new StreetArt({ time: 0, nightFactor: () => 0, groundAt: () => 0, sample: frame => frame.addAll(pool.items, pool.count) });
  const car = { kind: 'car', color: 1, dir: 1, x: 3.5, y: 3.5, z: 0.12, alpha: 1 };
  const { wtile, vh, bva, bvb } = Renderer.prototype;
  const view = {
    game: { world, street, clock: 1, cars: { list: [car] }, particles: { list: [] } },
    N: world.n, rot: 0, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
  };
  const scene = new Scene(), list = new FrameList();
  for (view.rot = 0; view.rot < 4; view.rot++) {
    list.clear();
    scene.emit(view, { a0: 0, b0: 0, a1: 7, b1: 7 }, list);
    const drawn: { kind: string; order: number; depth: number }[] = [];
    for (let i = 0; i < list.count; i++) {
      const f = lookFamily(list.key[i]);
      if (f === LOOK_STREET) assert.equal(lookType(list.key[i]), THING.SQUIRREL);
      if (f === LOOK_VEHICLE || f === LOOK_STREET) drawn.push({ kind: f === LOOK_VEHICLE ? 'car' : 'squirrel', order: list.a[i] + list.b[i], depth: list.depth[i] });
    }
    assert.deepEqual(drawn.map(r => r.kind), ['squirrel', 'car', 'squirrel'], `rot ${view.rot}`);
    assert.equal(new Set(drawn.map(r => r.depth)).size, 1, 'all on one diagonal');
    assert.ok(drawn[0].order < drawn[1].order && drawn[1].order < drawn[2].order, `rot ${view.rot}: back to front`);
  }
});
