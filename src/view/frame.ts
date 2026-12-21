/* The frame list: what the scene walk draws in a frame, as records in drawing order (back to
   front). Canvas and the optional WebGL2 sprite batch share the same projection, clipping
   and lighting rules below. The records are kept in typed arrays, which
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
     scaleY   vertical scale about the anchor as a building grows into place
   A slice also has an inclusive range of half-tile screen columns and two outside-edge flags.
   Effects have a position, depth, alpha and a radius in tiles instead of a sprite. Street lights
   go under the whole scene at depth -1. No record points back to a building, car or particle.

   A wash follows the sprite or slice it covers and has the same fields, plus a tint: a data
   view's color (an index into Silhouettes.colors) laid over that sprite's own shape at the wash's
   alpha, so that it sorts and clips with what it covers. The happiness view washes each home. */
import { LIGHT_DAY, LOOK_BUILDING, lookFamily, viewSprite } from '../core/look.ts';
import { clamp, mixRgb, rgbCss } from '../core/util.js';
import { NIGHT_RGB, makeCanvas } from './sprites.js';

export const SPRITE = 1, SLICE = 2, GLOW = 3, FLAME = 4, DUST = 5, SOOT = 6, SMOKE = 7, WASH = 8;
export const LEFT_EDGE = 1, RIGHT_EDGE = 2;
const SLICED = 4;   // on a wash: the record it covers is a slice
// How strongly a data view's wash colors what it covers: enough to read its color over any art,
// while the art shows through.
export const WASH_ALPHA = 0.7;
type Effect = typeof GLOW | typeof FLAME | typeof DUST | typeof SOOT | typeof SMOKE;

// Placement, farm reveals and House promotions share the same pop-in.
export function growth(age: number): number {
  if (age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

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
  scaleY = new Float64Array(0);
  c0 = new Int32Array(0);
  c1 = new Int32Array(0);
  edges = new Uint8Array(0);
  radius = new Float64Array(0);
  tint = new Uint8Array(0);

  constructor(capacity = 1024) { this.reserve(capacity); }

  // Starts a new frame: the records go, their storage stays.
  clear(): void { this.count = 0; }

  private add(kind: number, a: number, b: number, z: number, depth: number, alpha: number): number {
    const i = this.count;
    if (i === this.kind.length) this.reserve(Math.max(64, 2 * i));
    this.kind[i] = kind;
    this.depth[i] = depth;
    this.a[i] = a;
    this.b[i] = b;
    this.z[i] = z;
    this.alpha[i] = alpha;
    this.count = i + 1;
    return i;
  }

  sprite(key: number, light: number, a: number, b: number, z: number, depth: number, alpha: number, scaleY = 1): void {
    const i = this.add(SPRITE, a, b, z, depth, alpha);
    this.key[i] = key;
    this.light[i] = light;
    this.scaleY[i] = scaleY;
  }

  slice(key: number, light: number, a: number, b: number, z: number, depth: number, scaleY: number,
        c0: number, c1: number, edges: number): void {
    const i = this.add(SLICE, a, b, z, depth, 1);
    this.key[i] = key;
    this.light[i] = light;
    this.scaleY[i] = scaleY;
    this.c0[i] = c0;
    this.c1[i] = c1;
    this.edges[i] = edges;
  }

  effect(kind: Effect, a: number, b: number, z: number, depth: number, alpha: number, radius: number): void {
    const i = this.add(kind, a, b, z, depth, alpha);
    this.radius[i] = radius;
  }

  // A wash of color `tint` at `alpha` over the sprite or slice just added.
  wash(tint: number, alpha: number): void {
    const j = this.count - 1, under = j >= 0 ? this.kind[j] : 0;
    if (under !== SPRITE && under !== SLICE) throw new Error('a wash must follow a sprite or slice');
    const i = this.add(WASH, this.a[j], this.b[j], this.z[j], this.depth[j], alpha);
    this.key[i] = this.key[j];
    this.light[i] = this.light[j];
    this.scaleY[i] = this.scaleY[j];
    this.c0[i] = this.c0[j];
    this.c1[i] = this.c1[j];
    this.edges[i] = under === SLICE ? this.edges[j] | SLICED : 0;
    this.tint[i] = tint;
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
    this.scaleY = copied(this.scaleY, new Float64Array(n));
    this.c0 = copied(this.c0, new Int32Array(n));
    this.c1 = copied(this.c1, new Int32Array(n));
    this.edges = copied(this.edges, new Uint8Array(n));
    this.radius = copied(this.radius, new Float64Array(n));
    this.tint = copied(this.tint, new Uint8Array(n));
  }
}

function copied<T extends { set(from: ArrayLike<number>): void }>(from: T & ArrayLike<number>, to: T): T {
  to.set(from);
  return to;
}

// Whether record i is drawn as a slice of its sprite: a slice, or a wash over one.
function sliced(list: FrameList, i: number): boolean {
  const kind = list.kind[i];
  return kind === SLICE || (kind === WASH && (list.edges[i] & SLICED) !== 0);
}

// Dimensions in source pixels, including the padding around the artwork.
export interface SpriteImage { readonly width: number; readonly height: number }
export interface Sprite { readonly canvas: SpriteImage; readonly ax: number; readonly ay: number }
export interface SpriteSource { get(key: number, bucket: number): Sprite }
export interface Context2D {
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperation;
  fillStyle: string | CanvasGradient | CanvasPattern;
  beginPath(): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  fill(): void;
  drawImage(image: SpriteImage, dx: number, dy: number, dw: number, dh: number): void;
  drawImage(image: SpriteImage, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}
// The camera for a frame, as the renderer keeps it: the screen origin (ox, oy), and how far half a
// tile across (hw), a quarter of a tile down (hq) and one unit of height (zk) are on screen, in
// CSS pixels.
export interface View { readonly ox: number; readonly oy: number; readonly hw: number; readonly hq: number; readonly zk: number }

// Sprites' shapes filled with one color each, for washes: colors[tint] is [r, g, b] (0-255).
export interface Silhouettes {
  readonly colors: readonly (readonly number[])[];
  get(image: SpriteImage, tint: number): SpriteImage;
}

// Silhouettes painted the first time Canvas needs them and kept with the sprite's own image, so
// that they go when the sprite cache lets go of it.
export class PaintedSilhouettes implements Silhouettes {
  readonly colors: readonly (readonly number[])[];
  private readonly painted = new WeakMap<SpriteImage, SpriteImage[]>();

  constructor(colors: readonly (readonly number[])[]) { this.colors = colors; }

  get(image: SpriteImage, tint: number): SpriteImage {
    let row = this.painted.get(image);
    if (!row) this.painted.set(image, row = []);
    return row[tint] ??= this.paint(image, tint);
  }

  private paint(image: SpriteImage, tint: number): SpriteImage {
    const canvas = makeCanvas(image.width, image.height), g = canvas.getContext('2d')!;
    g.drawImage(image as unknown as CanvasImageSource, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = rgbCss(this.colors[tint]);
    g.fillRect(0, 0, image.width, image.height);
    return canvas;
  }
}

export class CanvasBackend {
  ctx: Context2D | null = null;
  sprites: SpriteSource | null = null;
  view: View | null = null;
  w = 0;
  h = 0;
  bucket = 0;
  k = 1;
  dpr = 1;
  day = true;
  dark = false;
  nightA = 0;
  drawn = 0;
  private readonly glow: SpriteImage;
  private readonly flame: SpriteImage;
  // Washes are drawn only with silhouettes to draw them with.
  readonly silhouettes: Silhouettes | null;
  private readonly box = { x: 0, y: 0, w: 0, h: 0, sx: 0, sw: 0 };
  private readonly puff = { x: 0, y: 0, r: 0 };
  private mix = -1;
  private readonly colors: number[][] = [];
  private readonly styles: string[] = [];

  constructor(glow: SpriteImage, flame: SpriteImage, silhouettes: Silhouettes | null = null) {
    this.glow = glow;
    this.flame = flame;
    this.silhouettes = silhouettes;
  }

  // Starts a frame, drawn on ctx with view on a w × h (CSS pixels) screen. Sprites come from the
  // cache at size bucket, and are drawn k times that size. night is 0 by day and 1 at night.
  begin(ctx: Context2D, sprites: SpriteSource, view: View, w: number, h: number, bucket: number, k: number, night: number, dpr = 1): void {
    this.ctx = ctx;
    this.sprites = sprites;
    this.view = view;
    this.w = w;
    this.h = h;
    this.bucket = bucket;
    this.k = k;
    this.dpr = dpr;
    this.day = night < 0.999;
    this.dark = night > 0.001;
    this.nightA = Math.min(1, night);
    this.drawn = 0;
    const mix = night * 0.6;
    if (mix !== this.mix) {
      this.mix = mix;
      this.colors[DUST] = mixRgb([196, 172, 130], NIGHT_RGB, mix);
      this.colors[SOOT] = mixRgb([70, 66, 64], NIGHT_RGB, mix);
      this.colors[SMOKE] = mixRgb([236, 236, 232], NIGHT_RGB, mix);
      for (const kind of [DUST, SOOT, SMOKE]) this.styles[kind] = rgbCss(this.colors[kind]);
    }
  }

  // Buildings go fully opaque when their day pass stops at 0.999. Cars and trees keep fading.
  darkAlpha(key: number, alpha: number): number {
    return !this.day && lookFamily(key) === LOOK_BUILDING ? alpha : alpha * this.nightA;
  }

  glowRect(list: FrameList, i: number) {
    const v = this.view!, a = list.a[i], b = list.b[i], w = 2 * list.radius[i] * (2 * v.hw);
    const box = this.box;
    box.x = v.ox + (a - b) * v.hw - w / 2;
    box.y = v.oy + (a + b) * v.hq - list.z[i] * v.zk - w / 4;
    box.w = w; box.h = w / 2;
    return box;
  }

  // Draws the records added since the frame began or since the last flush.
  flush(list: FrameList): void {
    const sprites = this.sprites!, bucket = this.bucket;
    for (let i = this.drawn; i < list.count; i++) {
      const kind = list.kind[i];
      if (kind === GLOW) {
        i = this.drawGlows(list, i) - 1;
        continue;
      }
      if (kind === WASH) {
        this.drawWash(list, i);
        continue;
      }
      if (kind !== SPRITE && kind !== SLICE) {
        this.drawParticle(list, i);
        continue;
      }
      const key = list.key[i], a = list.a[i], b = list.b[i], z = list.z[i], alpha = list.alpha[i];
      if (this.day) this.blit(sprites.get(viewSprite(key, LIGHT_DAY), bucket), a, b, z, alpha, list, i);
      if (this.dark) this.blit(sprites.get(viewSprite(key, list.light[i]), bucket), a, b, z, this.darkAlpha(key, alpha), list, i);
    }
    this.drawn = list.count;
  }

  // Shared scratch rectangle: destination in CSS pixels, horizontal crop in source pixels.
  project(s: Sprite, a: number, b: number, z: number, list?: FrameList, i = 0) {
    const v = this.view!, k = this.k, scaleY = list ? list.scaleY[i] : 1;
    const px = v.ox + (a - b) * v.hw, py = v.oy + (a + b) * v.hq - z * v.zk;
    const dw = s.canvas.width * k, dh = s.canvas.height * k * scaleY;
    const dx = px - s.ax * k, dy = py - s.ay * k * scaleY;
    if (dx > this.w || dy > this.h || dx + dw < 0 || dy + dh < 0) return null;
    const box = this.box;
    box.y = dy; box.h = dh;
    if (list && sliced(list, i)) {
      // Only shared edges snap to device pixels. The outside edges keep the art's padding.
      const d = this.dpr;
      const left = list.edges[i] & LEFT_EDGE ? -Infinity : Math.round((v.ox + list.c0[i] * v.hw) * d) / d;
      const right = list.edges[i] & RIGHT_EDGE ? Infinity : Math.round((v.ox + (list.c1[i] + 1) * v.hw) * d) / d;
      const x = Math.max(left, dx, 0), end = Math.min(right, dx + dw, this.w);
      if (end - x < 0.01) return null;
      const sx = (x - dx) / k, sw = Math.min((end - x) / k, s.canvas.width - sx);
      if (sw <= 0) return null;
      box.x = x; box.w = sw * k; box.sx = sx; box.sw = sw;
    } else {
      box.x = dx; box.w = dw; box.sx = 0; box.sw = s.canvas.width;
    }
    return box;
  }

  blit(s: Sprite, a: number, b: number, z: number, alpha: number, list?: FrameList, i = 0): void {
    const ctx = this.ctx!, r = this.project(s, a, b, z, list, i);
    if (!r) return;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (list && list.kind[i] === SLICE) ctx.drawImage(s.canvas, r.sx, 0, r.sw, s.canvas.height, r.x, r.y, r.w, r.h);
    else ctx.drawImage(s.canvas, r.x, r.y, r.w, r.h);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // A wash in the shape of the sprite drawn under it: the day sprite's, or the dark one's at night.
  private drawWash(list: FrameList, i: number): void {
    if (!this.silhouettes) return;
    const s = this.sprites!.get(viewSprite(list.key[i], this.day ? LIGHT_DAY : list.light[i]), this.bucket);
    const ctx = this.ctx!, r = this.project(s, list.a[i], list.b[i], list.z[i], list, i);
    if (!r) return;
    const shape = this.silhouettes.get(s.canvas, list.tint[i]);
    ctx.globalAlpha = list.alpha[i];
    if (list.edges[i] & SLICED) ctx.drawImage(shape, r.sx, 0, r.sw, shape.height, r.x, r.y, r.w, r.h);
    else ctx.drawImage(shape, r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 1;
  }

  // Keep consecutive street lights in one additive pass.
  private drawGlows(list: FrameList, i: number): number {
    const ctx = this.ctx!;
    ctx.globalCompositeOperation = 'lighter';
    let alpha = 1;
    for (; i < list.count && list.kind[i] === GLOW; i++) {
      const box = this.glowRect(list, i);
      if (alpha !== list.alpha[i]) ctx.globalAlpha = alpha = list.alpha[i];
      ctx.drawImage(this.glow, box.x, box.y, box.w, box.h);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return i;
  }

  particleColor(kind: number): readonly number[] {
    if (!this.colors[kind]) throw new Error(`unknown frame record kind ${kind}`);
    return this.colors[kind];
  }

  particle(list: FrameList, i: number) {
    const v = this.view!, a = list.a[i], b = list.b[i];
    const x = v.ox + (a - b) * v.hw, y = v.oy + (a + b) * v.hq - list.z[i] * v.zk;
    const rad = list.radius[i] * (2 * v.hw) * 0.7;
    if (x + rad * 2 < 0 || x - rad * 2 > this.w || y + rad * 3 < 0 || y - rad * 3 > this.h) return null;
    this.puff.x = x; this.puff.y = y; this.puff.r = rad;
    return this.puff;
  }

  private drawParticle(list: FrameList, i: number): void {
    const p = this.particle(list, i);
    if (!p) return;
    const ctx = this.ctx!, kind = list.kind[i], { x, y, r: rad } = p;
    if (kind === FLAME) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = list.alpha[i];
      const w = rad * 2.2, h = rad * 3;
      ctx.drawImage(this.flame, x - w / 2, y - h * 0.85, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      if (kind !== DUST && kind !== SOOT && kind !== SMOKE) throw new Error(`unknown frame record kind ${kind}`);
      ctx.globalAlpha = list.alpha[i];
      ctx.fillStyle = this.styles[kind];
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
