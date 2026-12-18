import { spriteLook } from '../core/look.ts';
import type { Sprite } from './frame.ts';
import { spriteBounds, type SpriteCache } from './sprite-cache.ts';

// Pack the tallest images first on shelves across layers of one texture array.
// Packing order never determines drawing order.
interface Slot { x: number; y: number; layer: number }
interface Shelf extends Slot { h: number }
interface Image extends Slot {
  key: number; w: number; h: number; used: number; ready: boolean;
}

// Only the current size is resident. Leave room for the ground and the browser
// even at the largest zoom (six 2048 x 2048 RGBA pages).
const MAX_BYTES = 96 * 1024 * 1024;
const IMAGES_PER_FRAME = 8;

function tallestFirst(a: Image, b: Image): number { return b.h - a.h; }

export class SpriteAtlas {
  readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  readonly bucket: number;
  readonly side: number;
  readonly bytes: number;
  private readonly heights: Int32Array;
  private readonly shelves: Shelf[] = [];
  private readonly images = new Map<number, Image>();
  private readonly bounds = new Map<number, Sprite>();
  private readonly ahead: Image[] = [];
  private readonly missing: Image[] = [];
  private readonly sprites: SpriteCache;
  private frame = 0;
  private visible = 0;
  private previous = 0;
  private changed = false;
  full = false;

  constructor(gl: WebGL2RenderingContext, texture: WebGLTexture, bucket: number, sprites: SpriteCache) {
    this.gl = gl;
    this.texture = texture;
    this.bucket = bucket;
    this.sprites = sprites;
    const side = this.side = Math.max(256, 8 * bucket);
    const layers = Math.min(48, Math.floor(MAX_BYTES / (4 * side * side)));
    this.bytes = layers * 4 * side * side;
    this.heights = new Int32Array(layers);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, side, side, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  begin(): void {
    this.frame++;
    this.previous = this.visible;
    this.visible = 0;
    this.changed = false;
    this.missing.length = 0;
  }

  measure(look: number): Sprite {
    let s = this.bounds.get(look);
    if (!s) {
      s = spriteBounds(look, this.bucket);
      this.bounds.set(look, s);
    }
    return s;
  }

  private image(key: number): Image {
    let image = this.images.get(key);
    if (!image) {
      const { width, height } = this.measure(spriteLook(key)).canvas;
      image = { key, w: width, h: height, x: 0, y: 0, layer: -1, used: 0, ready: false };
      this.images.set(key, image);
    }
    return image;
  }

  // Mark each visible image once, even if many buildings or slices use it.
  get(key: number, nextLight?: number): Slot | null {
    const image = this.image(key);
    if (image.used !== this.frame) {
      if (image.used !== this.frame - 1) this.changed = true;
      image.used = this.frame;
      this.visible++;
      if (!image.ready) this.missing.push(image);
    }
    if (nextLight !== undefined && !this.images.has(nextLight)) this.ahead.push(this.image(nextLight));
    return image.ready ? image : null;
  }

  get needsImages(): boolean { return this.missing.length > 0; }
  get hasWork(): boolean { return this.needsImages || this.ahead.length > 0; }

  // If turning or panning has filled the array with old looks, repack just
  // the visible set. Never overwrite a slot and submit its old address.
  fill(): boolean {
    if (this.full && !this.changed && this.visible === this.previous) return false;
    this.full = false;
    if (!this.pack()) {
      this.heights.fill(0);
      this.shelves.length = this.missing.length = this.ahead.length = 0;
      for (const s of this.images.values()) {
        s.layer = -1;
        s.ready = false;
        if (s.used === this.frame) this.missing.push(s);
      }
      if (!this.pack()) {
        this.full = true;
        console.info('Visible sprites exceed the texture budget; using Canvas for this view');
        return false;
      }
    }
    let left = IMAGES_PER_FRAME;
    for (const s of this.missing) {
      if (!left) return false;
      this.upload(s);
      left--;
    }
    // Spend spare budget painting the opposite light ahead of dusk or dawn.
    // Speculative work may never displace visible images.
    while (left && this.ahead.length) {
      const s = this.ahead.pop()!;
      if (s.ready || !this.place(s)) continue;
      this.upload(s);
      left--;
    }
    return true;
  }

  private upload(s: Image): void {
    const gl = this.gl, { canvas } = this.sprites.get(s.key, this.bucket);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, s.x, s.y, s.layer, s.w, s.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    s.ready = true;
  }

  private pack(): boolean {
    this.missing.sort(tallestFirst);
    for (const s of this.missing) if (!this.place(s)) return false;
    return true;
  }

  private place(s: Image): boolean {
    if (s.layer >= 0) return true;
    if (s.w > this.side || s.h > this.side) return false;
    let best: Shelf | null = null;
    for (const row of this.shelves) {
      if (row.x + s.w <= this.side && row.h >= s.h && (!best || row.h < best.h)) {
        best = row;
        if (row.h === s.h) break;
      }
    }
    if (!best) {
      let layer = 0;
      while (layer < this.heights.length && this.heights[layer] + s.h > this.side) layer++;
      if (layer === this.heights.length) return false;
      best = { x: 0, y: this.heights[layer], layer, h: s.h };
      this.shelves.push(best);
      this.heights[layer] += s.h;
    }
    s.layer = best.layer;
    s.x = best.x;
    s.y = best.y;
    best.x += s.w;
    return true;
  }
}
