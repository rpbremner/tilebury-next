import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, decoLook, vehicleLook, viewKey } from '../../src/core/look.ts';
import { World } from '../../src/core/world.js';
import { FrameList, SLICE, SPRITE, FLAME, LEFT_EDGE, RIGHT_EDGE } from '../../src/view/frame.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';

// Use the game's map and camera math, with no screen or sprite cache.
function camera(world: World, rot: number): Parameters<Scene['emit']>[0] {
  const { wtile, vh, bva, bvb } = Renderer.prototype;
  return {
    game: { world, clock: 1, cars: { list: [] }, particles: { list: [] } },
    N: world.n, rot, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
  };
}

test('each building column appears once at its picking depth, even with only a corner in view', () => {
  const scene = new Scene(), list = new FrameList(1);
  for (const type of [BT.OFFICE, BT.TOWER, BT.STADIUM]) {
    const world = new World(12, 17, 'flat');
    const bl = world.addBuilding(type, 1, 6, 0, 0);
    for (let rot = 0; rot < 4; rot++) {
      const view = camera(world, rot), a = view.bva(bl), b = view.bvb(bl);
      list.clear();
      scene.emit(view, { a0: a, b0: b, a1: a, b1: b }, list);
      const columns: number[] = [];
      for (let i = 0; i < list.count; i++) {
        assert.equal(list.kind[i], SLICE);
        assert.equal(list.key[i], viewKey(buildingLook(bl), rot));
        if (i) assert.ok(list.depth[i - 1] <= list.depth[i]);
        for (let c = list.c0[i]; c <= list.c1[i]; c++) {
          columns.push(c);
          assert.equal(list.depth[i], Renderer.prototype.depthAt.call(view, bl, c + 0.5));
        }
        const first = list.c0[i] === a - b - bl.size, last = list.c1[i] === a - b + bl.size - 1;
        assert.equal(list.edges[i], (first ? LEFT_EDGE : 0) | (last ? RIGHT_EDGE : 0));
      }
      assert.deepEqual(columns.sort((x, y) => x - y), Array.from({ length: 2 * bl.size }, (_, k) => a - b - bl.size + k));
    }
  }
});

test('a diagonal keeps tile, car and anchored fire order without retaining live objects', () => {
  const world = new World(8, 17, 'flat'), view = camera(world, 0);
  const bl = world.addBuilding(BT.HOUSE, 0, 2, 1, 3);
  bl.born = view.game.clock;
  world.deco[world.idx(2, 0)] = 5;
  view.game.cars.list = [{ kind: 'police', x: 1.2, y: 1.5, z: 0, dir: 2, color: 0, siren: true, alpha: 0.6 }];
  view.game.particles.list = [{ kind: 'flame', x: 4, y: 5, z: 1, a: 0.3, r: 0.2, bx: 0, by: 2, bs: 1 }];
  const scene = new Scene(), list = new FrameList(), range = { a0: 0, b0: 0, a1: 7, b1: 7 };
  scene.emit(view, range, list);
  view.game.cars.list = [];
  view.game.particles.list = [];
  bl.occ = 0;
  assert.deepEqual([...list.kind.slice(0, list.count)], [SPRITE, SPRITE, SPRITE, FLAME]);
  assert.deepEqual([...list.depth.slice(0, list.count)], [2, 2, 2, 2]);
  assert.deepEqual([...list.key.slice(0, 3)], [
    viewKey(buildingLook(bl), 0), viewKey(decoLook(5), 0), viewKey(vehicleLook('police', 0, true, 2), 0),
  ]);
  assert.equal(list.scaleY[0], 0.05);
  assert.equal(list.light[0], LIGHT_LIT);
  assert.equal(list.alpha[2], 0.6);
  list.clear();
  view.game.clock++;
  scene.emit(view, range, list);
  assert.equal(list.count, 2);
  assert.equal(list.scaleY[0], 1);
  assert.equal(list.light[0], LIGHT_DARK);
});
