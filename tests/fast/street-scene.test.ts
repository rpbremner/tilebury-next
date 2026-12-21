import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BT } from '../../src/core/catalog.ts';
import { LOOK_STREET, lookFamily } from '../../src/core/look.ts';
import { World } from '../../src/core/world.js';
import { FrameList } from '../../src/view/frame.ts';
import { Renderer } from '../../src/view/render.js';
import { Scene } from '../../src/view/scene.ts';
import { spriteBounds } from '../../src/view/sprite-cache.ts';
import { spriteLayout } from '../../src/view/sprites.js';
import { ItemPool, StreetArt, streetSpriteHeight } from '../../src/view/street/index.ts';

test('street walkers pass behind a House, turn with the map, and have atlas bounds', () => {
  const world = new World(8, 17, 'flat');
  world.addBuilding(BT.HOUSE, 3, 3, 1, 3);
  const pool = new ItemPool();
  pool.add('form', 3.5, 2.5);
  const street = new StreetArt({
    time: 0, nightFactor: () => 0, groundAt: () => 0,
    sample: frame => frame.addAll(pool.items, pool.count),
  });
  const { wtile, vh, bva, bvb } = Renderer.prototype;
  const view = {
    game: { world, street, clock: 1, cars: { list: [] }, particles: { list: [] } },
    N: world.n, rot: 0, v: { T: 40, zk: 24.5 }, wtile, vh, bva, bvb, onScreen: () => true,
  };
  const scene = new Scene(), list = new FrameList();
  for (view.rot = 0; view.rot < 4; view.rot++) {
    list.clear();
    scene.emit(view, { a0: 0, b0: 0, a1: 7, b1: 7 }, list);
    assert.equal(list.count, 2);
    assert.ok(list.depth[0] < list.depth[1]);
    const look = list.key[view.rot === 0 || view.rot === 3 ? 0 : 1];
    assert.equal(lookFamily(look), LOOK_STREET);
    assert.deepEqual(spriteBounds(look, 48).canvas, spriteLayout(48, 1, streetSpriteHeight(look)));
  }
});
