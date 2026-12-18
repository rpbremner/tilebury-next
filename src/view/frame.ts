/* The frame list: what the scene walk draws in a frame, as records in drawing order (back to
   front), and the canvas back end that draws them as the renderer always has. A WebGL2 back end
   will draw the same records in batches (round G2). The records are kept in typed arrays, which
   grow when a frame needs more and are reused every frame, so that a frame allocates nothing.

   A sprite record holds:
     key      the view key of the object's look (src/core/look.ts): what it is, turned to the camera
     light    its light in the dark: LIGHT_DARK, or LIGHT_LIT with its lights on. It is drawn in
              LIGHT_DAY by day and in this light at night; at dusk the dark sprite goes over the
              day one, more opaque as the night deepens.
     a, b, z  view position of the sprite's anchor: view tile coordinates, and height in world units
     depth    the view diagonal (a + b) of the tile it is drawn with, which goes up as records go
              from back to front
     alpha    an opacity of its own, as a car's while it fades in or out; 1 for most
   So far only trees and rocks are drawn through the list. The renderer still draws buildings,
   vehicles and particles itself, so before each of those it has the back end draw the records
   added so far (CanvasBackend.flush), which keeps the drawing order. Round G1 moves the rest to the
   list, with effects (flames, puffs of smoke and dust, glows) as records of other kinds. */
import { LIGHT_DAY, viewSprite } from '../core/look.ts';

// Record kinds.
export const SPRITE = 1;

export class FrameList {
  count = 0;
  kind = new Uint8Array(0);
  key = new Int32Array(0);
  light = new Uint8Array(0);
  depth = new Int32Array(0);
  a = new Float64Array(0);
  b = new Float64Array(0);
  z = new Float64Array(0);
  alpha = new Float64Array(0);

  constructor(capacity = 1024) { this.reserve(capacity); }

  // Starts a new frame: the records go, their storage stays.
  clear(): void { this.count = 0; }

  sprite(key: number, light: number, a: number, b: number, z: number, depth: number, alpha: number): void {
    const i = this.count;
    if (i === this.kind.length) this.reserve(Math.max(64, 2 * i));
    this.kind[i] = SPRITE;
    this.key[i] = key;
    this.light[i] = light;
    this.depth[i] = depth;
    this.a[i] = a;
    this.b[i] = b;
    this.z[i] = z;
    this.alpha[i] = alpha;
    this.count = i + 1;
  }

  // Makes room for n records, keeping those already added.
  reserve(n: number): void {
    if (n <= this.kind.length) return;
    this.kind = copied(this.kind, new Uint8Array(n));
    this.key = copied(this.key, new Int32Array(n));
    this.light = copied(this.light, new Uint8Array(n));
    this.depth = copied(this.depth, new Int32Array(n));
    this.a = copied(this.a, new Float64Array(n));
    this.b = copied(this.b, new Float64Array(n));
    this.z = copied(this.z, new Float64Array(n));
    this.alpha = copied(this.alpha, new Float64Array(n));
  }
}

function copied<T extends { set(from: ArrayLike<number>): void }>(from: T & ArrayLike<number>, to: T): T {
  to.set(from);
  return to;
}

// What the canvas back end uses of a sprite (as the sprite cache paints them), of the cache and of
// a 2D context.
export interface SpriteImage { readonly width: number; readonly height: number }
export interface Sprite { readonly canvas: SpriteImage; readonly ax: number; readonly ay: number }
export interface SpriteSource { get(key: number, bucket: number): Sprite }
export interface Context2D {
  globalAlpha: number;
  drawImage(image: SpriteImage, dx: number, dy: number, dw: number, dh: number): void;
}
// The camera for a frame, as the renderer keeps it: the screen origin (ox, oy), and how far half a
// tile across (hw), a quarter of a tile down (hq) and one unit of height (zk) are on screen, in
// CSS pixels.
export interface View { readonly ox: number; readonly oy: number; readonly hw: number; readonly hq: number; readonly zk: number }

export class CanvasBackend {
  ctx: Context2D | null = null;
  sprites: SpriteSource | null = null;
  view: View | null = null;
  w = 0;
  h = 0;
  bucket = 0;
  k = 1;
  day = true;
  dark = false;
  nightA = 0;
  drawn = 0;

  // Starts a frame, drawn on ctx with view on a w × h (CSS pixels) screen. Sprites come from the
  // cache at size bucket, and are drawn k times that size. night is 0 by day and 1 at night.
  begin(ctx: Context2D, sprites: SpriteSource, view: View, w: number, h: number, bucket: number, k: number, night: number): void {
    this.ctx = ctx;
    this.sprites = sprites;
    this.view = view;
    this.w = w;
    this.h = h;
    this.bucket = bucket;
    this.k = k;
    this.day = night < 0.999;
    this.dark = night > 0.001;
    this.nightA = Math.min(1, night);
    this.drawn = 0;
  }

  // Draws the records added since the frame began or since the last flush.
  flush(list: FrameList): void {
    const sprites = this.sprites!, bucket = this.bucket;
    for (let i = this.drawn; i < list.count; i++) {
      if (list.kind[i] !== SPRITE) throw new Error(`the canvas back end has no way to draw a record of kind ${list.kind[i]}`);
      const key = list.key[i], a = list.a[i], b = list.b[i], z = list.z[i], alpha = list.alpha[i];
      if (this.day) this.blit(sprites.get(viewSprite(key, LIGHT_DAY), bucket), a, b, z, alpha);
      if (this.dark) this.blit(sprites.get(viewSprite(key, list.light[i]), bucket), a, b, z, alpha * this.nightA);
    }
    this.drawn = list.count;
  }

  // Draws sprite s with its anchor at view position (a, b, z), unless it is off the screen.
  blit(s: Sprite, a: number, b: number, z: number, alpha: number): void {
    const v = this.view!, ctx = this.ctx!, k = this.k;
    const px = v.ox + (a - b) * v.hw, py = v.oy + (a + b) * v.hq - z * v.zk;
    const dw = s.canvas.width * k, dh = s.canvas.height * k;
    const dx = px - s.ax * k, dy = py - s.ay * k;
    if (dx > this.w || dy > this.h || dx + dw < 0 || dy + dh < 0) return;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(s.canvas, dx, dy, dw, dh);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }
}
