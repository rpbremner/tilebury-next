// The frame list (src/view/frame.ts): it keeps the records the scene walk adds and reuses its
// storage from frame to frame, and the canvas back end draws the records in order, each with its
// day and dark sprites as the renderer always has, with the sprite's anchor at the record's place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, decoLook, makeLook, viewKey, viewSprite } from '../../src/core/look.ts';
import {
  CanvasBackend, FrameList, SPRITE, LEFT_EDGE, RIGHT_EDGE, GLOW, FLAME, DUST, SOOT, SMOKE,
  type Context2D, type Sprite, type SpriteImage, type View,
} from '../../src/view/frame.ts';

// Sprites that know their key, all 40 by 50 pixels with the anchor at (20, 35).
interface FakeImage extends SpriteImage { readonly key: number }
const sprites = { get(key: number): Sprite { const canvas: FakeImage = { key, width: 40, height: 50 }; return { canvas, ax: 20, ay: 35 }; } };
const glow: FakeImage = { key: -1, width: 64, height: 64 }, flame: FakeImage = { key: -2, width: 48, height: 64 };

// A 2D context that writes down what is drawn, with the opacity it is drawn at.
class Recorder implements Context2D {
  globalAlpha = 1;
  globalCompositeOperation: GlobalCompositeOperation = 'source-over';
  fillStyle = '';
  operations: Array<[number | string, number, string]> = [];
  crops: number[][] = [];
  circles: number[][] = [];
  drawn: Array<{ key: number; dx: number; dy: number; dw: number; dh: number; alpha: number }> = [];
  drawImage(image: SpriteImage, ...args: number[]): void {
    const key = (image as FakeImage).key, [dx, dy, dw, dh] = args.slice(-4);
    if (args.length === 8) this.crops.push(args.slice(0, 4));
    this.drawn.push({ key, dx, dy, dw, dh, alpha: this.globalAlpha });
    this.operations.push([key, this.globalAlpha, this.globalCompositeOperation]);
  }
  beginPath(): void {}
  arc(x: number, y: number, r: number): void { this.circles.push([x, y, r]); }
  fill(): void { this.operations.push([this.fillStyle, this.globalAlpha, this.globalCompositeOperation]); }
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
    const arrays = [list.kind, list.key, list.light, list.depth, list.a, list.b, list.z, list.alpha,
      list.scaleY, list.c0, list.c1, list.edges, list.radius];
    if (frame > 0) arrays.forEach((arr, k) => assert.equal(arr, storage[k], `array ${k} kept`));
    storage = arrays;
  }
});

test('the canvas back end draws records in order: by day, at dusk and at night', () => {
  const list = new FrameList(), ctx = new Recorder(), out = new CanvasBackend(glow, flame), k = 0.75;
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
  const list = new FrameList(), ctx = new Recorder(), out = new CanvasBackend(glow, flame);
  const keys = () => ctx.drawn.splice(0).map((d) => d.key);
  out.begin(ctx, sprites, VIEW, 800, 600, 32, 1, 0);
  list.sprite(TREE, LIGHT_DARK, 3, 1, 0, 4, 1);
  list.sprite(HOUSE, LIGHT_LIT, 4, 1, 0, 5, 1);
  out.flush(list);
  assert.deepEqual(keys(), [viewSprite(TREE, LIGHT_DAY), viewSprite(HOUSE, LIGHT_DAY)]);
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

test('building slices meet at device pixels, grow about their anchor and turn opaque at the night cutoff', () => {
  const list = new FrameList(1), ctx = new Recorder(), out = new CanvasBackend(glow, flame);
  list.slice(HOUSE, LIGHT_LIT, 0, 0, 0, 1, 0.5, -2, -2, LEFT_EDGE);
  list.slice(HOUSE, LIGHT_LIT, 0, 0, 0, 1, 0.5, 1, 1, RIGHT_EDGE);
  list.slice(HOUSE, LIGHT_LIT, 0, 0, 0, 2, 0.5, -1, 0, 0);
  list.sprite(TREE, LIGHT_DARK, 1, 1, 0, 2, 1);
  out.begin(ctx, sprites, { ...VIEW, hw: 8.25 }, 800, 600, 32, 1, 0.999, 1.5);
  out.flush(list);
  // At 1.5 device pixels per CSS pixel, 391.75 snaps to 392 and 408.25 to 408.
  assert.deepEqual(ctx.crops, [[0, 0, 12, 50], [28, 0, 12, 50], [12, 0, 16, 50]]);
  assert.deepEqual(ctx.drawn.slice(0, 3), [[380, 12], [408, 12], [392, 16]].map(([dx, dw]) =>
    ({ key: viewSprite(HOUSE, LIGHT_LIT), dx, dw, dy: 82.5, dh: 25, alpha: 1 })));
  assert.equal(ctx.drawn[3].alpha, 0.999);
});

test('glows and flames blend additively without tinting the sprites or puffs after them', () => {
  const list = new FrameList(1), ctx = new Recorder(), out = new CanvasBackend(glow, flame);
  list.effect(GLOW, 0, 0, 0, -1, 0.55, 0.475);
  list.sprite(HOUSE, LIGHT_LIT, 0, 0, 0, 0, 1);
  list.effect(DUST, 0, 0, 0, 0, 0.4, 0.25);
  list.effect(FLAME, 0, 0, 0, 0, 0.8, 0.2);
  list.effect(SOOT, 0, 0, 0, 0, 0.3, 0.25);
  list.effect(SMOKE, 0, 0, 0, 0, 0.5, 0.25);
  list.effect(FLAME, 100, 0, 0, 100, 0.8, 0.2);  // off screen
  out.begin(ctx, sprites, VIEW, 800, 600, 32, 1, 0);
  out.flush(list);
  assert.deepEqual(ctx.operations, [
    [glow.key, 0.55, 'lighter'], [viewSprite(HOUSE, LIGHT_DAY), 1, 'source-over'],
    ['rgb(196,172,130)', 0.4, 'source-over'], [flame.key, 0.8, 'lighter'],
    ['rgb(70,66,64)', 0.3, 'source-over'], ['rgb(236,236,232)', 0.5, 'source-over'],
  ]);
  assert.deepEqual(ctx.circles, [[400, 100, 7], [400, 100, 7], [400, 100, 7]]);
  assert.equal(ctx.drawn[0].dw, 38);
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
});
