// The frame list (src/view/frame.ts): it keeps the records the scene walk adds and reuses its
// storage from frame to frame, and the canvas back end draws the records in order, each with its
// day and dark sprites as the renderer always has, with the sprite's anchor at the record's place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, decoLook, makeLook, viewKey, viewSprite } from '../../src/core/look.ts';
import { CanvasBackend, FrameList, SPRITE, type Context2D, type Sprite, type SpriteImage, type View } from '../../src/view/frame.ts';

// Sprites that know their key, all 40 by 50 pixels with the anchor at (20, 35).
interface FakeImage extends SpriteImage { readonly key: number }
const sprites = { get(key: number): Sprite { const canvas: FakeImage = { key, width: 40, height: 50 }; return { canvas, ax: 20, ay: 35 }; } };

// A 2D context that writes down what is drawn, with the opacity it is drawn at.
class Recorder implements Context2D {
  globalAlpha = 1;
  drawn: Array<{ key: number; dx: number; dy: number; dw: number; dh: number; alpha: number }> = [];
  drawImage(image: SpriteImage, dx: number, dy: number, dw: number, dh: number): void {
    this.drawn.push({ key: (image as FakeImage).key, dx, dy, dw, dh, alpha: this.globalAlpha });
  }
}

const VIEW: View = { ox: 400, oy: 100, hw: 20, hq: 10, zk: 24.5 };
const TREE = viewKey(decoLook(5), 0), HOUSE = viewKey(makeLook(LOOK_BUILDING, BT.HOUSE, 2, 1, 1, 0, 0), 3);

test('a frame list keeps its records, and its storage from frame to frame', () => {
  const list = new FrameList(0), n = 100;
  const record = (i: number) => [SPRITE, i % 2 ? HOUSE : TREE, i % 2 ? LIGHT_LIT : LIGHT_DARK, i + 0.25, 2 * i, i / 4, 3 * i, 1 - i / 200];
  let storage: unknown[] = [];
  for (let frame = 0; frame < 3; frame++) {
    list.clear();
    for (let i = 0; i < n; i++) {
      const [, key, light, a, b, z, depth, alpha] = record(i);
      list.sprite(key, light, a, b, z, depth, alpha);
    }
    assert.equal(list.count, n);
    for (let i = 0; i < n; i++) {
      assert.deepEqual([list.kind[i], list.key[i], list.light[i], list.a[i], list.b[i], list.z[i], list.depth[i], list.alpha[i]], record(i));
    }
    // It grew to hold the first frame, from no room at all and keeping the records it had, and
    // later frames use the same arrays.
    const arrays = [list.kind, list.key, list.light, list.depth, list.a, list.b, list.z, list.alpha];
    if (frame > 0) arrays.forEach((arr, k) => assert.equal(arr, storage[k], `array ${k} kept`));
    storage = arrays;
  }
});

test('the canvas back end draws records in order: by day, at dusk and at night', () => {
  const list = new FrameList(), ctx = new Recorder(), out = new CanvasBackend(), k = 0.75;
  list.sprite(TREE, LIGHT_DARK, 3, 1, 0.12, 4, 1);
  list.sprite(HOUSE, LIGHT_LIT, 4, 1, 0.42, 5, 0.5);
  list.sprite(TREE, LIGHT_DARK, 40, 1, 0.12, 41, 1);   // off the right of the screen
  // Where a sprite goes: its anchor lands on the record's place on screen, and it is k times its size.
  const place = (i: number) => {
    const x = VIEW.ox + (list.a[i] - list.b[i]) * VIEW.hw, y = VIEW.oy + (list.a[i] + list.b[i]) * VIEW.hq - list.z[i] * VIEW.zk;
    return { dx: x - 20 * k, dy: y - 35 * k, dw: 40 * k, dh: 50 * k };
  };
  const draws = (night: number) => {
    ctx.drawn.length = 0;
    out.begin(ctx, sprites, VIEW, 800, 600, 32, k, night);
    out.flush(list);
    assert.equal(ctx.globalAlpha, 1, 'opacity put back');
    return ctx.drawn;
  };
  assert.deepEqual(draws(0), [
    { key: viewSprite(TREE, LIGHT_DAY), ...place(0), alpha: 1 },
    { key: viewSprite(HOUSE, LIGHT_DAY), ...place(1), alpha: 0.5 },
  ]);
  // At dusk each record's dark sprite goes over its day sprite before the next record is drawn.
  assert.deepEqual(draws(0.4), [
    { key: viewSprite(TREE, LIGHT_DAY), ...place(0), alpha: 1 },
    { key: viewSprite(TREE, LIGHT_DARK), ...place(0), alpha: 0.4 },
    { key: viewSprite(HOUSE, LIGHT_DAY), ...place(1), alpha: 0.5 },
    { key: viewSprite(HOUSE, LIGHT_LIT), ...place(1), alpha: 0.2 },
  ]);
  assert.deepEqual(draws(1), [
    { key: viewSprite(TREE, LIGHT_DARK), ...place(0), alpha: 1 },
    { key: viewSprite(HOUSE, LIGHT_LIT), ...place(1), alpha: 0.5 },
  ]);
});

test('the canvas back end draws only the records added since the last flush', () => {
  const list = new FrameList(), ctx = new Recorder(), out = new CanvasBackend();
  const keys = () => ctx.drawn.splice(0).map((d) => d.key);
  out.begin(ctx, sprites, VIEW, 800, 600, 32, 1, 0);
  list.sprite(TREE, LIGHT_DARK, 3, 1, 0, 4, 1);
  list.sprite(HOUSE, LIGHT_LIT, 4, 1, 0, 5, 1);
  out.flush(list);
  assert.deepEqual(keys(), [viewSprite(TREE, LIGHT_DAY), viewSprite(HOUSE, LIGHT_DAY)]);
  // The renderer draws something itself here; then more records come.
  list.sprite(TREE, LIGHT_DARK, 5, 1, 0, 6, 1);
  out.flush(list);
  out.flush(list);
  assert.deepEqual(keys(), [viewSprite(TREE, LIGHT_DAY)]);
  // A new frame starts from the first record.
  list.clear();
  out.begin(ctx, sprites, VIEW, 800, 600, 32, 1, 0);
  list.sprite(HOUSE, LIGHT_LIT, 4, 1, 0, 5, 1);
  out.flush(list);
  assert.deepEqual(keys(), [viewSprite(HOUSE, LIGHT_DAY)]);
});
