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
     scaleY   vertical scale about the anchor as a building grows into place
   A slice also has an inclusive range of half-tile screen columns and two outside-edge flags.
   Effects have a position, depth, alpha and a radius in tiles instead of a sprite. Street lights
   go under the whole scene at depth -1. No record points back to a building, car or particle. */
import { LIGHT_DAY, LOOK_BUILDING, lookFamily, viewSprite } from '../core/look.ts';
import { mixRgb, rgbCss } from '../core/util.js';
import { NIGHT_RGB } from './sprites.js';

export const SPRITE = 1, SLICE = 2, GLOW = 3, FLAME = 4, DUST = 5, SOOT = 6, SMOKE = 7;
export const LEFT_EDGE = 1, RIGHT_EDGE = 2;
type Effect = typeof GLOW | typeof FLAME | typeof DUST | typeof SOOT | typeof SMOKE;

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
  private mix = -1;
  private dust = '';
  private soot = '';
  private smoke = '';

  constructor(glow: SpriteImage, flame: SpriteImage) {
    this.glow = glow;
    this.flame = flame;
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
      this.dust = rgbCss(mixRgb([196, 172, 130], NIGHT_RGB, mix));
      this.soot = rgbCss(mixRgb([70, 66, 64], NIGHT_RGB, mix));
      this.smoke = rgbCss(mixRgb([236, 236, 232], NIGHT_RGB, mix));
    }
  }

  // Draws the records added since the frame began or since the last flush.
  flush(list: FrameList): void {
    const sprites = this.sprites!, bucket = this.bucket, v = this.view!, dpr = this.dpr;
    for (let i = this.drawn; i < list.count; i++) {
      const kind = list.kind[i];
      if (kind === GLOW) {
        i = this.drawGlows(list, i) - 1;
        continue;
      }
      if (kind !== SPRITE && kind !== SLICE) {
        this.drawParticle(list, i);
        continue;
      }
      const key = list.key[i], a = list.a[i], b = list.b[i], z = list.z[i], alpha = list.alpha[i];
      let left = -Infinity, right = Infinity;
      if (kind === SLICE) {
        // Shared edges snap to the same device pixel. The two outer edges include the sprite padding.
        if (!(list.edges[i] & LEFT_EDGE)) left = Math.round((v.ox + list.c0[i] * v.hw) * dpr) / dpr;
        if (!(list.edges[i] & RIGHT_EDGE)) right = Math.round((v.ox + (list.c1[i] + 1) * v.hw) * dpr) / dpr;
      }
      if (this.day) this.blit(sprites.get(viewSprite(key, LIGHT_DAY), bucket), a, b, z, alpha, list.scaleY[i], left, right);
      if (this.dark) {
        // Buildings go fully opaque when their day pass stops at 0.999. Cars and trees keep fading.
        const opacity = !this.day && lookFamily(key) === LOOK_BUILDING ? alpha : alpha * this.nightA;
        this.blit(sprites.get(viewSprite(key, list.light[i]), bucket), a, b, z, opacity, list.scaleY[i], left, right);
      }
    }
    this.drawn = list.count;
  }

  // Draws sprite s with its anchor at view position (a, b, z), unless it is off the screen.
  blit(s: Sprite, a: number, b: number, z: number, alpha: number, scaleY = 1, left = -Infinity, right = Infinity): void {
    const v = this.view!, ctx = this.ctx!, k = this.k;
    const px = v.ox + (a - b) * v.hw, py = v.oy + (a + b) * v.hq - z * v.zk;
    const dw = s.canvas.width * k, dh = s.canvas.height * k * scaleY;
    const dx = px - s.ax * k, dy = py - s.ay * k * scaleY;
    if (dx > this.w || dy > this.h || dx + dw < 0 || dy + dh < 0) return;
    if (left === -Infinity && right === Infinity) {
      if (alpha !== 1) ctx.globalAlpha = alpha;
      ctx.drawImage(s.canvas, dx, dy, dw, dh);
    } else {
      const x0 = Math.max(left, dx, 0), x1 = Math.min(right, dx + dw, this.w);
      if (x1 - x0 < 0.01) return;
      const sx = (x0 - dx) / k, sw = Math.min((x1 - x0) / k, s.canvas.width - sx);
      if (sw <= 0) return;
      if (alpha !== 1) ctx.globalAlpha = alpha;
      ctx.drawImage(s.canvas, sx, 0, sw, s.canvas.height, x0, dy, sw * k, dh);
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // Keep consecutive street lights in one additive pass.
  private drawGlows(list: FrameList, i: number): number {
    const ctx = this.ctx!, v = this.view!;
    ctx.globalCompositeOperation = 'lighter';
    let alpha = 1;
    for (; i < list.count && list.kind[i] === GLOW; i++) {
      const a = list.a[i], b = list.b[i], w = 2 * list.radius[i] * (2 * v.hw);
      const x = v.ox + (a - b) * v.hw, y = v.oy + (a + b) * v.hq - list.z[i] * v.zk;
      if (alpha !== list.alpha[i]) ctx.globalAlpha = alpha = list.alpha[i];
      ctx.drawImage(this.glow, x - w / 2, y - w / 4, w, w / 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return i;
  }

  private drawParticle(list: FrameList, i: number): void {
    const ctx = this.ctx!, v = this.view!, a = list.a[i], b = list.b[i];
    const x = v.ox + (a - b) * v.hw, y = v.oy + (a + b) * v.hq - list.z[i] * v.zk;
    const rad = list.radius[i] * (2 * v.hw) * 0.7;
    if (x + rad * 2 < 0 || x - rad * 2 > this.w || y + rad * 3 < 0 || y - rad * 3 > this.h) return;
    const kind = list.kind[i];
    if (kind === FLAME) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = list.alpha[i];
      const w = rad * 2.2, h = rad * 3;
      ctx.drawImage(this.flame, x - w / 2, y - h * 0.85, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      if (kind !== DUST && kind !== SOOT && kind !== SMOKE) throw new Error(`unknown frame record kind ${kind}`);
      ctx.globalAlpha = list.alpha[i];
      ctx.fillStyle = kind === DUST ? this.dust : (kind === SOOT ? this.soot : this.smoke);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
