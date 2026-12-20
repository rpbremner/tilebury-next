import { LOOK_BUILDING, lookFamily, spriteKey, spriteLight, spriteLook } from '../core/look.ts';
import type { Sprite } from './frame.ts';
import { spriteBounds, type SpriteCache } from './sprite-cache.ts';

// Pack the tallest images first on shelves across layers of one texture array.
// Packing order never determines drawing order.
interface Slot { x: number; y: number; layer: number }
interface Shelf extends Slot { h: number }
interface Image extends Slot {
  key: number; w: number; h: number; used: number; ready: boolean;
  queued: boolean; noRoom: boolean;
}

// Per size, up to six 2048 x 2048 RGBA pages at the closest zoom.
const MAX_BYTES = 96 * 1024 * 1024;
const IMAGES_PER_FRAME = 8;
const PIXELS_PER_FRAME = 1024 * 1024;

function tallestFirst(a: Image, b: Image): number { return b.h - a.h; }
function tallestLast(a: Image, b: Image): number { return a.h - b.h; }

export class SpriteAtlas {
  readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  readonly bucket: number;
  readonly side: number;
  readonly bytes: number;
  imageBytes = 0;
  private readonly heights: Int32Array;
  private readonly shelves: Shelf[] = [];
  private readonly images = new Map<number, Image>();
  private readonly bounds = new Map<number, Sprite>();
  private readonly ahead: Image[] = [];
  private readonly turns: Image[] = [];
  private readonly missing: Image[] = [];
  private readonly sprites: SpriteCache;
  private frame = 0;
  private visiblePixels = 0;
  private failedAt = 0;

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
    this.visiblePixels = 0;
    this.missing.length = 0;
  }

  measure(look: number): Sprite {
    let s = this.bounds.get(look);
    if (!s) {
      s = spriteBounds(look, this.bucket, this.sprites.artFor);
      this.bounds.set(look, s);
    }
    return s;
  }

  private image(key: number): Image {
    let image = this.images.get(key);
    if (!image) {
      const { width, height } = this.measure(spriteLook(key)).canvas;
      image = { key, w: width, h: height, x: 0, y: 0, layer: -1, used: 0, ready: false, queued: false, noRoom: false };
      this.images.set(key, image);
    }
    return image;
  }

  private queue(key: number, queue: Image[]): void {
    const s = this.image(key);
    if (!s.ready && !s.queued && !s.noRoom && s.used !== this.frame) {
      s.queued = true;
      queue.push(s);
    }
  }

  // Mark each visible image once, even if many buildings or slices use it.
  get(key: number, nextLight?: number): Slot | null {
    const image = this.image(key);
    if (image.used !== this.frame) {
      image.used = this.frame;
      this.visiblePixels += image.w * image.h;
      if (!image.ready) this.missing.push(image);
      const look = spriteLook(key);
      if (lookFamily(look) === LOOK_BUILDING) {
        this.queue(spriteKey(look, 1, spriteLight(key)), this.turns);
        this.queue(spriteKey(look, 3, spriteLight(key)), this.turns);
      }
    }
    if (nextLight !== undefined) this.queue(nextLight, this.ahead);
    return image.ready ? image : null;
  }

  get needsImages(): boolean { return this.missing.length > 0; }
  get hasWork(): boolean { return this.needsImages || this.ahead.length > 0 || this.turns.length > 0; }
  get full(): boolean { return this.failedAt > 0; }

  // If turning or panning has filled the array with old looks, repack just
  // the visible set. Never overwrite a slot and submit its old address.
  fill(): boolean {
    // A different passing car doesn't make more room. Stay on Canvas until
    // the visible images require less space than at the last failed attempt.
    if (this.full && this.visiblePixels >= this.failedAt) return false;
    // A failed packing left partial reservations. Start fresh even if the
    // smaller view happens to use only those already reserved addresses.
    if (this.full || !this.pack()) {
      this.heights.fill(0);
      this.shelves.length = this.missing.length = this.ahead.length = this.turns.length = 0;
      this.imageBytes = 0;
      for (const s of this.images.values()) {
        s.layer = -1;
        s.ready = s.queued = s.noRoom = false;
        if (s.used === this.frame) this.missing.push(s);
      }
      if (!this.pack()) {
        if (!this.full) console.info('Visible sprites exceed the texture budget; using Canvas for this view');
        this.failedAt = this.visiblePixels;
        return false;
      }
      this.failedAt = 0;
      // A failed repack still needs every cached image for the fallback.
      const cached = this.sprites.byBucket.get(this.bucket);
      if (cached) {
        for (const s of this.images.values()) if (s.used !== this.frame) cached.map.delete(s.key);
      }
    }
    let left = IMAGES_PER_FRAME, pixels = PIXELS_PER_FRAME;
    for (const s of this.missing) {
      if (!left || (pixels < s.w * s.h && left < IMAGES_PER_FRAME)) return false;
      this.upload(s);
      pixels -= s.w * s.h;
      left--;
    }
    // The next light takes priority over the adjacent camera views. Neither
    // can evict visible images or use more than the spare painting budget.
    if (this.ahead.length > 1) this.ahead.sort(tallestLast);
    while (left && (this.ahead.length || this.turns.length)) {
      const queue = this.ahead.length ? this.ahead : this.turns;
      const s = queue[queue.length - 1];
      if (pixels < s.w * s.h && left < IMAGES_PER_FRAME) break;
      queue.pop();
      s.queued = false;
      if (s.ready) continue;
      // Leave a quarter of the layers free of speculative turns. Live
      // traffic can need new directions or colors even with a still camera.
      const layers = queue === this.turns ? Math.floor(this.heights.length * 0.75) : this.heights.length;
      if (!this.place(s, layers)) { s.noRoom = true; continue; }
      this.upload(s);
      pixels -= s.w * s.h;
      left--;
    }
    return true;
  }

  private upload(s: Image): void {
    const gl = this.gl, { canvas } = this.sprites.get(s.key, this.bucket);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, s.x, s.y, s.layer, s.w, s.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    s.ready = true;
    this.imageBytes += 4 * s.w * s.h;
  }

  private pack(): boolean {
    this.missing.sort(tallestFirst);
    for (const s of this.missing) if (!this.place(s, this.heights.length) && !this.reuse(s)) return false;
    return true;
  }

  // All visible images have already been marked. A new car can take the
  // slot of one that left the view without re-uploading the entire town.
  private reuse(s: Image): boolean {
    let oldest: Image | undefined;
    for (const other of this.images.values()) {
      if (other.ready && other.used !== this.frame && other.w === s.w && other.h === s.h &&
          (!oldest || other.used < oldest.used)) oldest = other;
    }
    if (!oldest) return false;
    s.x = oldest.x;
    s.y = oldest.y;
    s.layer = oldest.layer;
    oldest.layer = -1;
    oldest.ready = false;
    oldest.noRoom = true;
    this.imageBytes -= 4 * s.w * s.h;
    return true;
  }

  private place(s: Image, layers: number): boolean {
    if (s.layer >= 0) return true;
    if (s.w > this.side || s.h > this.side) return false;
    let best: Shelf | null = null;
    for (const row of this.shelves) {
      if (row.layer < layers && row.x + s.w <= this.side && row.h >= s.h && (!best || row.h < best.h)) {
        best = row;
        if (row.h === s.h) break;
      }
    }
    if (!best) {
      let layer = 0;
      while (layer < layers && this.heights[layer] + s.h > this.side) layer++;
      if (layer === layers) return false;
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
