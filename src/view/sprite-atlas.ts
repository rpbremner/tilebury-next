import { LOOK_BUILDING, lookFamily, lookLevel, spriteKey, spriteLight, spriteLook, viewSprite } from '../core/look.ts';
import type { Sprite } from './frame.ts';
import { spriteBounds, type SpriteCache } from './sprite-cache.ts';

// Pack the tallest images first on shelves across layers of one texture array.
// Packing order never determines drawing order.
interface Slot { x: number; y: number; layer: number }
interface Shelf extends Slot { h: number }
interface Image extends Slot {
  key: number; w: number; h: number; ready: boolean; queued: boolean;
  used: number;     // the last frame it was on the screen
  wanted: number;   // the last frame something on the screen would need it next
  refused: number;  // the last frame it lost its place or didn't get one, or 0
}

// Per size, room for the pictures a screen this big can need. A large, varied city shows about ten
// bytes of them for every pixel of the screen. At dusk, when each building has its day and night
// pictures up together, that's twenty, and the views to either side and the next frame of every
// loop want room too. At the least, that's six 2048 x 2048 RGBA pages at the closest zoom.
const BYTES_PER_PIXEL = 40, MIN_BYTES = 96 * 1024 * 1024, MAX_BYTES = 256 * 1024 * 1024;
const MAX_LAYERS = 256; // every WebGL2 device has these
export function atlasBytes(pixels: number): number {
  return Math.min(MAX_BYTES, Math.max(MIN_BYTES, BYTES_PER_PIXEL * pixels));
}
// Shelves never pack perfectly. Beyond this share of the texture, one more car would mean starting over.
const FULL = 0.86;
export const IMAGES_PER_FRAME = 128;
const PIXELS_PER_FRAME = 2 * 1024 * 1024;
// Milliseconds a frame may spend painting what it needs, and what it doesn't need yet. A slow
// picture of the second kind uses up the next few frames' share.
const MS_PER_FRAME = 12, SPARE_MS = 3;
// Frames before a picture that found no room tries again, and how many can fail to in one frame.
const RETRY = 120, TRIES = 32;
// The parts of a look that change while a building stands there: its loop's picture and its stage.
const MOVING = (3 << 4) | (3 << 2);

function tallestFirst(a: Image, b: Image): number { return b.h - a.h; }
function tallestLast(a: Image, b: Image): number { return a.h - b.h; }

export class SpriteAtlas {
  readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  readonly bucket: number;
  readonly side: number;
  readonly bytes: number;
  readonly room: number;  // what it was asked to hold, which many layers of a small size may not add up to
  imageBytes = 0;
  private readonly heights: Int32Array;
  private readonly shelves: Shelf[] = [];
  private readonly images = new Map<number, Image>();
  private readonly bounds = new Map<number, Sprite>();
  private readonly shown = new Map<number, Image>();  // the last ready picture of each animated building, by light and view
  private readonly late: Image[] = [];                // pictures a building should be showing already
  private readonly ahead: Image[] = [];
  private readonly turns: Image[] = [];
  private readonly missing: Image[] = [];
  private readonly sprites: SpriteCache;
  private frame = 0;
  private spare = 0;
  private visiblePixels = 0;
  private failedAt = 0;

  constructor(gl: WebGL2RenderingContext, texture: WebGLTexture, bucket: number, sprites: SpriteCache, room = MIN_BYTES) {
    this.gl = gl;
    this.texture = texture;
    this.bucket = bucket;
    this.sprites = sprites;
    this.room = room;
    const side = this.side = Math.max(256, 8 * bucket);
    const layers = Math.min(MAX_LAYERS, Math.floor(room / (4 * side * side)));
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
      image = { key, w: width, h: height, x: 0, y: 0, layer: -1, used: 0, wanted: 0, refused: 0, ready: false, queued: false };
      this.images.set(key, image);
    }
    return image;
  }

  // Views to either side only ever get room that's left over. What this view needs next can try again.
  private queue(key: number, queue: Image[]): void {
    const s = this.image(key);
    if (queue !== this.turns) s.wanted = this.frame;
    if (!s.ready && !s.queued && s.used !== this.frame && !(queue === this.turns ? s.refused : this.barred(s))) {
      s.queued = true;
      queue.push(s);
    }
  }

  private barred(s: Image): boolean { return s.refused > 0 && this.frame - s.refused < RETRY; }

  // Mark each visible image once, even if many buildings or slices use it. A blinking sign or a
  // change of shift can wait: the building keeps its last picture until the new one is painted.
  get(key: number, nextLight?: number): Slot | null {
    let image = this.image(key);
    const look = spriteLook(key), art = lookFamily(look) === LOOK_BUILDING ? this.sprites.artFor(look) : null;
    if (art?.next) {
      const still = viewSprite(look & ~MOVING, spriteLight(key)), last = this.shown.get(still);
      if (image.ready) this.shown.set(still, image);
      // One that found no room can't wait its turn, or the old picture would stay for good.
      else if (last?.ready && !this.barred(image)) {
        this.queue(key, this.late);
        image = last;
      }
      // One picture is enough to start the next light with. The rest of its loop can follow.
      const start = nextLight === undefined ? undefined : this.shown.get(viewSprite(look & ~MOVING, spriteLight(nextLight)));
      if (start?.ready) {
        start.wanted = this.frame;
        nextLight = undefined;
      }
    }
    if (image.used !== this.frame) {
      image.used = this.frame;
      this.visiblePixels += image.w * image.h;
      if (!image.ready) this.missing.push(image);
      const next = art?.next?.(look);
      // Paint the next picture of a loop before it's needed. Turned views can wait for the first
      // picture alone, or every sign that blinks would cost three times as many.
      if (next) this.queue(spriteKey(next, 0, spriteLight(key)), this.ahead);
      if (art && (!next || lookLevel(look) === 1)) {
        this.queue(spriteKey(look, 1, spriteLight(key)), this.turns);
        this.queue(spriteKey(look, 3, spriteLight(key)), this.turns);
      }
    }
    if (nextLight !== undefined) this.queue(nextLight, this.ahead);
    return image.ready ? image : null;
  }

  get needsImages(): boolean { return this.missing.length > 0; }
  get behind(): boolean { return this.missing.length > 0 || this.late.length > 0; }
  get hasWork(): boolean { return this.behind || this.ahead.length > 0 || this.turns.length > 0; }
  get full(): boolean { return this.failedAt > 0; }

  // If turning or panning has filled the array with old looks, repack just
  // the visible set. Never overwrite a slot and submit its old address.
  fill(): boolean {
    // A different passing car doesn't make more room. Stay on Canvas until the visible images
    // require clearly less space than at the last failed attempt.
    if (this.full && this.visiblePixels >= 0.9 * this.failedAt) return false;
    // A failed packing left partial reservations. Start fresh even if the
    // smaller view happens to use only those already reserved addresses.
    if (this.full || !this.pack()) {
      this.heights.fill(0);
      this.shelves.length = this.missing.length = this.late.length = this.ahead.length = this.turns.length = 0;
      this.imageBytes = 0;
      for (const s of this.images.values()) {
        s.layer = -1;
        s.ready = s.queued = false;
        s.refused = 0;
        if (s.used === this.frame) this.missing.push(s);
      }
      if (4 * this.visiblePixels > FULL * this.bytes || !this.pack()) {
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
    const start = performance.now();
    for (const s of this.missing) {
      if (!left || (left < IMAGES_PER_FRAME && (pixels < s.w * s.h || performance.now() - start > MS_PER_FRAME))) return false;
      this.upload(s);
      pixels -= s.w * s.h;
      left--;
    }
    // Late pictures take priority, then the next light, then the adjacent camera views. None can
    // evict visible images or use more than the spare painting budget. The next light can take the
    // place of a view to one side, but not of another picture that this view is about to need.
    this.spare = Math.min(SPARE_MS, this.spare + SPARE_MS);
    if (this.ahead.length > 1) this.ahead.sort(tallestLast);
    let tries = TRIES;
    while (left && tries && this.spare > 0 && (this.late.length || this.ahead.length || this.turns.length)) {
      const queue = this.late.length ? this.late : this.ahead.length ? this.ahead : this.turns;
      const s = queue[queue.length - 1];
      if (pixels < s.w * s.h && left < IMAGES_PER_FRAME) break;
      queue.pop();
      s.queued = false;
      if (s.ready) continue;
      // Leave layers free of what isn't needed yet. Live traffic can need new directions or colors
      // even with a still camera.
      const layers = Math.floor(this.heights.length * (queue === this.turns ? 0.75 : queue === this.ahead ? 0.9 : 1));
      if (!this.place(s, layers) && (queue === this.turns || !this.reuse(s, queue === this.ahead))) {
        s.refused = this.frame;
        tries--;
        continue;
      }
      const began = performance.now();
      this.upload(s);
      this.spare -= performance.now() - began;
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
    for (const s of this.missing) while (!this.place(s, this.heights.length) && !this.reuse(s)) if (!this.clear()) return false;
    return true;
  }

  // Empty the layer that's been out of use longest, if nothing on the screen is on it. That's much
  // less work than uploading the entire view again.
  private clear(): boolean {
    const last = new Float64Array(this.heights.length);
    for (const s of this.images.values()) {
      if (s.layer >= 0) last[s.layer] = Math.max(last[s.layer], s.used === this.frame ? Infinity : Math.max(s.used, s.wanted));
    }
    const layer = last.indexOf(Math.min(...last));
    if (last[layer] === Infinity) return false;
    for (const s of this.images.values()) {
      if (s.layer !== layer) continue;
      if (s.ready) this.imageBytes -= 4 * s.w * s.h;
      s.layer = -1;
      s.ready = false;
      s.refused = this.frame;
    }
    this.heights[layer] = 0;
    for (let i = this.shelves.length - 1; i >= 0; i--) if (this.shelves[i].layer === layer) this.shelves.splice(i, 1);
    return true;
  }

  // All visible images have already been marked. A new car can take the
  // slot of one that left the view without re-uploading the entire town.
  private reuse(s: Image, ahead = false): boolean {
    let oldest: Image | undefined, since = this.frame + 1;
    for (const other of this.images.values()) {
      if (!other.ready || other.used === this.frame || other.w !== s.w || other.h !== s.h || ahead && other.wanted === this.frame) continue;
      const last = Math.max(other.used, other.wanted);
      if (last < since) { oldest = other; since = last; }
    }
    if (!oldest) return false;
    s.x = oldest.x;
    s.y = oldest.y;
    s.layer = oldest.layer;
    oldest.layer = -1;
    oldest.ready = false;
    oldest.refused = this.frame;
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
