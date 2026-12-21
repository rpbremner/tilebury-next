import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LAND_Z } from '../../src/core/config.js';
import { LOOK_VEHICLE, lookFamily, lookType } from '../../src/core/look.ts';
import { Town } from '../../src/core/town.ts';
import { rotX, rotY } from '../../src/core/util.js';
import { DIRS } from '../../src/core/world.js';
import { BridgeRails, RAIL_BACK, RAIL_FRONT, addBridgeTile, ownsBridgeLook, railKey } from '../../src/view/bridges.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { spriteBounds } from '../../src/view/sprite-cache.ts';
import { findSite, use } from './lib/towns.ts';

// A road across a three-tile canal, dug and paved with the town's own tools.
function canal() {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Canal', size: 'small', style: 'river', relief: 'flat', mode: 'sandbox', seed: 31, year: 2026 });
  const { x, y } = findSite(town, 8, 6);
  assert.ok(use(town, 'water', x + 2, y, x + 4, y + 5));
  assert.ok(use(town, 'road', x, y + 2, x + 7, y + 2));
  return { town, x: x + 3, y: y + 2 };
}

test('cars on a bridge drive between its back and front railings in every rotation', () => {
  const { town, x, y } = canal(), world = town.world, n = world.n;
  const car = { x: x + 0.5, y: y + 0.62, z: LAND_Z, alpha: 1, kind: 'car', color: 1, dir: 1 };
  for (let rot = 0; rot < 4; rot++) {
    const frame = { rot, N: n, game: { world } };
    const wtile = (a: number, b: number) => Renderer.prototype.wtile.call(frame, a, b);
    const rails = new BridgeRails();
    rails.sync(world, rot, wtile, DIRS);
    const view = {
      game: { world, clock: 0, cars: { list: [car] }, particles: { list: [] } },
      N: n, rot, v: { T: 40, zk: 24.5 }, wtile,
      vh: (a: number, b: number) => Renderer.prototype.vh.call(frame, a, b),
      onScreen: () => true, bva: () => 0, bvb: () => 0, bridges: rails,
    };
    const list = new FrameList();
    new Scene().emit(view, { a0: 0, a1: n - 1, b0: 0, b1: n - 1 }, list);
    const d = Math.floor(rotX(rot, n, car.x, car.y)) + Math.floor(rotY(rot, n, car.x, car.y));
    const at = (want: (key: number) => boolean) => {
      for (let i = 0; i < list.count; i++) if (list.kind[i] === SPRITE && list.depth[i] === d && want(list.key[i])) return i;
      return -1;
    };
    const back = at(k => ownsBridgeLook(k) && lookType(k) === RAIL_BACK), front = at(k => ownsBridgeLook(k) && lookType(k) === RAIL_FRONT);
    const drawn = at(k => lookFamily(k) === LOOK_VEHICLE);
    assert.ok(back >= 0 && drawn > back && front > drawn, `rotation ${rot}: back ${back}, car ${drawn}, front ${front}`);
  }
});

test('railing sprites have bounds for the WebGL2 atlas', () => {
  for (const front of [false, true]) {
    const s = spriteBounds(railKey(front, 10, 8), 64);
    assert.ok(s.canvas.width > 64 && s.canvas.height > 32 && s.ay > 0);
  }
});

test('piers stand under joints between bridge tiles, not under a single span between banks', () => {
  const shapes = (m: number, land: number) => {
    const used = new Set<string>();
    const path = (name: string) => {
      const record = () => { used.add(name); };
      return { rect: record, moveTo: record, lineTo: record, closePath() {} } as unknown as Path2D;
    };
    addBridgeTile(path, 4, 4, m, land);
    return used;
  };
  const single = shapes(10, 10), first = shapes(10, 8);
  assert.ok(!single.has('pierLeft') && single.has('abutmentLeft') && single.has('abutmentTop'));
  assert.ok(first.has('pierLeft') && first.has('pierRight') && first.has('abutmentLeft'));
  assert.ok(!shapes(10, 0).has('abutmentLeft'));
});
