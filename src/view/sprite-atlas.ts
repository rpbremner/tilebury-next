import type { Sprite } from './frame.ts';
import type { SpriteCache } from './sprite-cache.ts';

// A page is one layer of the current zoom bucket's texture array. Pack images of
// similar heights side by side. Recycle whole pages, never one used by this batch.
interface Shelf { x: number; y: number; h: number }
class Page {
  y = 0;
  used = -1;
  shelves: Shelf[] = [];
  keys: number[] = [];
}
interface Slot extends Sprite { x: number; y: number; layer: number }

const MAX_BYTES = 96 * 1024 * 1024;
const IMAGES_PER_FRAME = 8;

export class SpriteAtlas {
  readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  readonly bucket: number;
  readonly side: number;
  private readonly pages: Page[];
  private readonly images = new Map<number, Slot>();
  private readonly sprites: SpriteCache;
  private frame = 0;
  private left = 0;
  full = false;

  constructor(gl: WebGL2RenderingContext, texture: WebGLTexture, bucket: number, sprites: SpriteCache) {
    this.gl = gl;
    this.texture = texture;
    this.bucket = bucket;
    this.sprites = sprites;
    const side = this.side = Math.max(256, 8 * bucket);
    const layers = Math.min(48, Math.floor(MAX_BYTES / (4 * side * side)));
    this.pages = Array.from({ length: layers }, () => new Page());
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, side, side, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  begin(): void {
    this.frame++;
    this.left = IMAGES_PER_FRAME;
    this.full = false;
  }

  // A miss uses the same painter and cache as Canvas. Keep only the dimensions
  // and address here, not a reference to the source canvas after cache eviction.
  get(key: number): Slot | null {
    const hit = this.images.get(key);
    if (hit) {
      this.pages[hit.layer].used = this.frame;
      return hit;
    }
    if (!this.left) return null;
    this.left--;
    const { canvas, ax, ay } = this.sprites.get(key, this.bucket);
    const { width, height } = canvas;
    const layer = this.reserve(width, height);
    if (layer < 0) { this.full = true; return null; }
    const page = this.pages[layer], shelf = this.shelf!;
    const slot = { x: shelf.x, y: shelf.y, layer, canvas: { width, height }, ax, ay };
    shelf.x += width;
    page.used = this.frame;
    page.keys.push(key);
    const gl = this.gl;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, slot.x, slot.y, layer, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    this.images.set(key, slot);
    return slot;
  }

  private shelf: Shelf | null = null;

  private reserve(w: number, h: number): number {
    if (w > this.side || h > this.side) return -1;
    let best = -1, free = -1, oldest = -1;
    for (let i = 0; i < this.pages.length; i++) {
      const p = this.pages[i];
      for (const s of p.shelves) {
        if (s.x + w <= this.side && s.h >= h && (best < 0 || s.h < this.shelf!.h)) {
          best = i;
          this.shelf = s;
          if (s.h === h) return i;
        }
      }
      if (free < 0 && p.y + h <= this.side) free = i;
      if (p.used < this.frame && (oldest < 0 || p.used < this.pages[oldest].used)) oldest = i;
    }
    if (best >= 0) return best;
    if (free < 0) {
      if (oldest < 0) return -1;
      const page = this.pages[oldest];
      for (const key of page.keys) this.images.delete(key);
      page.keys.length = page.shelves.length = page.y = 0;
      free = oldest;
    }
    const p = this.pages[free];
    this.shelf = { x: 0, y: p.y, h };
    p.shelves.push(this.shelf);
    p.y += h;
    return free;
  }
}
