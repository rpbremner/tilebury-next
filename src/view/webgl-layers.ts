// The ground painter returns a new look (array of layers) on every repaint.
// Key by that, not the canvases: the painter recycles their backing stores.
import { makeCanvas } from './sprites.js';

type Look = readonly (HTMLCanvasElement | null)[];
interface Rect { x: number; y: number; w: number; h: number }
interface Slot { index: number; used: number; owner: (Slot | null)[]; layer: number; free: boolean }
type GL = WebGL2RenderingContext;

export class GLFailure extends Error {}

export function required<T>(value: T | null): T {
  if (value === null) throw new GLFailure('Could not allocate a WebGL resource');
  return value;
}

export function check(gl: GL): void {
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new GLFailure(`WebGL error ${error}`);
}

function bindImage(gl: GL, unit: number, image?: HTMLCanvasElement): WebGLTexture {
  const tex = required(gl.createTexture());
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return tex;
}

// WebGL2 guarantees 16 fragment texture units. The sprite array, four
// effects and the tool artwork use the first six. Grow the rest on demand.
export const GROUND_TILE = 512;
const SIDE = 4, PAGE = SIDE * GROUND_TILE, PER_PAGE = SIDE * SIDE;
const TOOL_UNIT = 5, FIRST_PAGE = TOOL_UNIT + 1, PAGES = 16 - FIRST_PAGE;
const UNITS = Int32Array.from({ length: PAGES }, (_, i) => FIRST_PAGE + i);

// Same four vec4s as the sprite batch. Negative source widths identify
// the other kinds of quad. The shader always outputs premultiplied color.
export const STRIDE = 16;
export const PUFF = -1, FIRE = -2, GLOW = -3;
const TILE = -4, SKY = -5, STROKE = -6, NO_ROAD = -7, BURNING = -8, TOOLS = -9, TINT = -10;

export const LAYERS = `
uniform sampler2D flame, glow, noRoadIcon, fireIcon, tools;
uniform sampler2D pages[${PAGES}];

// Sampler array subscripts must be constant in GLSL ES 3.00.
vec4 tile(int page, vec2 p) {
  switch (page) {
    ${Array.from(UNITS, (_, i) => `case ${i}: return textureLod(pages[${i}], p, 0.);`).join('\n    ')}
  }
  return vec4(0.);
}

// Undo the isometric transform. A round cap is an ellipse on screen.
float coverage(vec2 p, vec2 v) {
  p = vec2(p.x + 2. * p.y, 2. * p.y - p.x);
  vec2 q = p - v * clamp(dot(p, v) / max(dot(v, v), 1.e-8), 0., 1.);
  float d = length(q);
  vec2 n = q / max(d, 1.e-5);
  float pixel = length(vec2(n.x - n.y, 2. * (n.x + n.y)));
  return clamp(.5 + 2. * (crop.w - d) / max(pixel, 1.e-5), 0., 1.);
}

vec4 mask(vec2 p, vec2 v) {
  return vec4(coverage(p + vec2(.25, .25), v), coverage(p + vec2(.25, -.25), v),
              coverage(p + vec2(-.25, .25), v), coverage(p + vec2(-.25, -.25), v));
}

vec4 layer() {
  if (crop.z == ${TILE}.0) {
    vec2 p = clamp(dark.xy + uv * dark.zw, vec2(.5), vec2(${GROUND_TILE}.0 - .5));
    return tile(int(base.z), (base.xy + p) / ${PAGE}.0) * base.a;
  }
  if (crop.z == ${SKY}.0) return vec4(mix(base.rgb, dark.rgb, uv.y), 1.);
  if (crop.z == ${TINT}.0) return vec4(base.rgb * base.a, base.a);
  if (crop.z == ${STROKE}.0) {
    vec2 p = uv * crop.xy;
    vec4 a = mask(p - dark.xy, dark.zw);
    // Canvas strokes the two ripples as one path. Only contribute the
    // part of this one not already covered by the other.
    if (base.z >= 0.) {
      vec4 prev = mask(p - base.xy, vec2(base.z, -.25 * base.z));
      a = max(vec4(0.), a - prev) / (1. - dot(prev, vec4(.25)) * base.a);
    }
    return vec4(dot(a, vec4(.25)) * base.a);
  }
  if (crop.z == ${TOOLS}.0) return texture(tools, uv);
  if (crop.z == ${BURNING}.0 || crop.z == ${NO_ROAD}.0) {
    // An icon's red rim reaches the outermost texel. Cover half a pixel
    // at a half-pixel edge instead of including or dropping the entire rim.
    vec2 p = uv * (crop.xy + 1.) - .5;
    vec2 edge = clamp(min(p, crop.xy - p) + .5, 0., 1.);
    vec2 st = p / crop.xy;
    vec4 ink = crop.z == ${BURNING}.0 ? texture(fireIcon, st) : texture(noRoadIcon, st);
    return ink * (base.a * edge.x * edge.y);
  }
  // Alpha zero makes ONE, ONE_MINUS_SRC_ALPHA additive on the opaque scene.
  if (crop.z == ${GLOW}.0) return vec4(texture(glow, uv).rgb * base.a, 0.);
  if (crop.z == ${FIRE}.0) return vec4(texture(flame, uv).rgb * base.a, 0.);
  float a = base.a * clamp(crop.w * (1. - length(uv * 2. - 1.)), 0., 1.);
  return vec4(base.rgb * a, a);
}`;

export interface Art {
  flame: HTMLCanvasElement; glow: HTMLCanvasElement;
  noRoadIcon: HTMLCanvasElement; fireIcon: HTMLCanvasElement;
}

export class WebGLLayers {
  private readonly gl: GL;
  private readonly pages: WebGLTexture[] = [];
  private readonly empty: WebGLTexture;
  private readonly slots: Slot[] = [];
  private readonly images = new WeakMap<Look, (Slot | null)[]>();
  private stars: Look | null = null;
  private starWidth = 0;
  private starHeight = 0;
  private toolVersion = -1;
  private toolWidth = 1;
  private toolHeight = 1;
  private frame = 0;
  private dpr = 1;
  private used = 0;
  private warming: WebGLSync | null = null;
  private allocated = false;
  full = false;
  data = new Float32Array(STRIDE * 512);
  end = 0;
  objects = 0;

  constructor(gl: GL, program: WebGLProgram, art: Art) {
    this.gl = gl;
    let unit = 1;
    for (const name of ['flame', 'glow', 'noRoadIcon', 'fireIcon'] as const) {
      gl.uniform1i(required(gl.getUniformLocation(program, name)), unit);
      bindImage(gl, unit++, art[name]);
    }
    gl.uniform1i(required(gl.getUniformLocation(program, 'tools')), TOOL_UNIT);
    bindImage(gl, TOOL_UNIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.uniform1iv(required(gl.getUniformLocation(program, 'pages[0]')), UNITS);
    this.empty = bindImage(gl, FIRST_PAGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const index of UNITS) {
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, this.empty);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  get bytes(): number { return this.pages.length * PAGE * PAGE * 4; }

  private addPage(): void {
    const gl = this.gl;
    this.pages.push(bindImage(gl, FIRST_PAGE + this.pages.length));
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, PAGE, PAGE);
  }

  // Leave up to one page of headroom for the next light or a moving view.
  private targetPages(): number {
    return Math.min(PAGES, Math.ceil((this.used + Math.min(this.used, PER_PAGE)) / PER_PAGE));
  }

  // Queue storage after presentation, not between uploads. The fence covers
  // the preceding copies too, so checking the page needn't drain that queue.
  warmPage(): void {
    if (this.warming || this.pages.length >= this.targetPages()) return;
    const gl = this.gl;
    this.addPage();
    gl.activeTexture(gl.TEXTURE0);
    this.warming = required(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
  }

  pollPage(): void {
    if (!this.warming) return;
    const gl = this.gl, status = gl.clientWaitSync(this.warming, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return;
    if (status === gl.WAIT_FAILED) throw new GLFailure('Could not check ground storage');
    this.checkPage();
  }

  private checkPage(): void {
    const gl = this.gl;
    gl.deleteSync(this.warming);
    this.warming = null;
    check(gl);
  }

  begin(dpr: number): void {
    this.frame++;
    if (dpr !== this.dpr) this.stars = null;
    this.dpr = dpr;
    this.end = this.objects = this.used = 0;
    this.allocated = this.full = false;
  }

  finish(): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    if (this.allocated) check(gl);
  }

  // On a turn the old projection is gone. Reuse those pages immediately
  // instead of allocating a second screenful, but not within the same draw.
  release(look: Look): void {
    const owner = this.images.get(look);
    if (!owner) return;
    for (const slot of owner) if (slot) slot.free = true;
    this.images.delete(look);
  }

  evict(): void {
    if (this.warming) return;
    const gl = this.gl, keep = this.targetPages();
    while (this.pages.length > keep) {
      const page = this.pages.length - 1, first = page * PER_PAGE;
      for (let i = first; i < this.slots.length; i++) {
        const s = this.slots[i];
        if (!s.free && this.frame - s.used <= 120) return;
      }
      for (let i = first; i < this.slots.length; i++) {
        const s = this.slots[i];
        s.owner[s.layer] = null;
      }
      this.slots.length = Math.min(this.slots.length, first);
      gl.deleteTexture(this.pages.pop()!);
      gl.activeTexture(gl.TEXTURE0 + FIRST_PAGE + page);
      gl.bindTexture(gl.TEXTURE_2D, this.empty);
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  private quad(x: number, y: number, w: number, h: number, kind: number, alpha: number): number {
    const j = this.end;
    if (j === this.data.length) {
      const next = new Float32Array(j * 2);
      next.set(this.data);
      this.data = next;
    }
    const a = this.data;
    a[j] = x; a[j + 1] = y; a[j + 2] = w; a[j + 3] = h;
    a[j + 6] = kind; a[j + 11] = alpha;
    this.end += STRIDE;
    return j;
  }

  private slot(look: Look, layer: number): number {
    let owner = this.images.get(look);
    if (!owner) { owner = []; this.images.set(look, owner); }
    let s = owner[layer];
    if (s) {
      if (s.used !== this.frame) this.used++;
      s.used = this.frame;
      return s.index;
    }
    // Never overwrite an address already emitted for this frame. Prefer
    // slots not used last frame, including those from an old zoom or map.
    let oldest: Slot | null = null;
    for (const candidate of this.slots) {
      if (candidate.used === this.frame) continue;
      if (candidate.free) { oldest = candidate; break; }
      if (!oldest || candidate.used < oldest.used) oldest = candidate;
    }
    const index = this.slots.length;
    if (oldest && (oldest.free || oldest.used < this.frame - 1 || index >= PAGES * PER_PAGE)) {
      s = oldest;
      s.owner[s.layer] = null;
      s.owner = owner; s.layer = layer; s.used = this.frame; s.free = false;
    } else {
      if (index >= PAGES * PER_PAGE) { this.full = true; return -1; }
      s = { index, owner, layer, used: this.frame, free: false };
      this.slots.push(s);
    }
    const gl = this.gl, page = Math.floor(s.index / PER_PAGE);
    // A sudden jump can outrun warming. Never use unchecked storage.
    if (this.warming && page === this.pages.length - 1) this.checkPage();
    if (!this.pages[page]) {
      this.addPage();
      this.allocated = true;
    } else gl.activeTexture(gl.TEXTURE0 + FIRST_PAGE + page);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (s.index % SIDE) * GROUND_TILE, (Math.floor(s.index / SIDE) % SIDE) * GROUND_TILE,
      gl.RGBA, gl.UNSIGNED_BYTE, look[layer]!);
    owner[layer] = s;
    this.used++;
    return s.index;
  }

  tile(look: Look, layer: number, q: Rect, alpha: number, clip?: Rect): void {
    const x = clip ? Math.max(q.x, clip.x) : q.x, y = clip ? Math.max(q.y, clip.y) : q.y;
    const w = clip ? Math.min(q.x + q.w, clip.x + clip.w) - x : q.w;
    const h = clip ? Math.min(q.y + q.h, clip.y + clip.h) - y : q.h;
    if (w <= 0 || h <= 0 || this.full) return;
    const slot = this.slot(look, layer);
    if (slot < 0) return;
    this.image(slot, x, y, w, h, alpha, (x - q.x) * GROUND_TILE / q.w, (y - q.y) * GROUND_TILE / q.h,
      w * GROUND_TILE / q.w, h * GROUND_TILE / q.h);
  }

  private image(slot: number, x: number, y: number, w: number, h: number, alpha: number,
                sx: number, sy: number, sw: number, sh: number): void {
    const d = this.dpr, j = this.quad(x / d, y / d, w / d, h / d, TILE, alpha), a = this.data;
    a[j + 8] = (slot % SIDE) * GROUND_TILE;
    a[j + 9] = (Math.floor(slot / SIDE) % SIDE) * GROUND_TILE;
    a[j + 10] = Math.floor(slot / PER_PAGE);
    a[j + 12] = sx; a[j + 13] = sy;
    a[j + 14] = sw; a[j + 15] = sh;
  }

  sky(w: number, h: number, top: number[], bottom: number[]): void {
    const j = this.quad(0, 0, w, h, SKY, 1);
    for (let i = 0; i < 3; i++) {
      this.data[j + 8 + i] = Math.round(top[i]) / 255;
      this.data[j + 12 + i] = Math.round(bottom[i]) / 255;
    }
  }

  // Small rects have different corner coverage in software and hardware
  // Canvas. Cache those shapes at screen resolution; only brightness moves.
  starlight(stars: number[][], w: number, h: number, time: number, alpha: number): void {
    const d = this.dpr, pitch = 8, cols = GROUND_TILE / pitch;
    if (!this.stars || this.starWidth !== w * d || this.starHeight !== h * d) {
      this.starWidth = w * d;
      this.starHeight = h * d;
      const mask = makeCanvas(GROUND_TILE, GROUND_TILE), ctx = mask.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i], size = s[3] * 1.3 * d;
        ctx.fillRect((i % cols) * pitch + (s[0] * w * d) % 1, Math.floor(i / cols) * pitch + (s[1] * h * d) % 1, size, size);
      }
      this.stars = [mask];
    }
    const slot = this.slot(this.stars, 0);
    if (slot < 0) return;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i], a = alpha * (0.45 + 0.35 * Math.sin(time * 1.7 + s[2]));
      this.image(slot, Math.floor(s[0] * w * d), Math.floor(s[1] * h * d), pitch, pitch, a,
        (i % cols) * pitch, Math.floor(i / cols) * pitch, pitch, pitch);
    }
  }

  stroke(x: number, y: number, T: number, da: number, db: number, width: number, alpha: number, second: boolean): void {
    const d = this.dpr, dx = (da - db) * T / 2, dy = (da + db) * T / 4;
    const r = width * T / 2, pad = r + 1 / d;
    const left = x + Math.min(0, dx) - pad, top = y + Math.min(0, dy) - pad;
    const w = Math.abs(dx) + 2 * pad, h = Math.abs(dy) + 2 * pad;
    const j = this.quad(left, top, w, h, STROKE, alpha), a = this.data;
    a[j + 4] = w * d; a[j + 5] = h * d; a[j + 7] = r * d;
    if (second) {
      const i = j - STRIDE;
      a[j + 8] = (a[i] - left) * d + a[i + 12];
      a[j + 9] = (a[i + 1] - top) * d + a[i + 13];
      a[j + 10] = a[i + 14];
    } else a[j + 10] = -1;
    a[j + 12] = (x - left) * d; a[j + 13] = (y - top) * d;
    a[j + 14] = da * T * d; a[j + 15] = db * T * d;
  }

  icon(burning: boolean, x: number, y: number, size: number, alpha: number): void {
    const pad = 0.5 / this.dpr;
    const j = this.quad(x - pad, y - pad, size + 2 * pad, size + 2 * pad, burning ? BURNING : NO_ROAD, alpha);
    this.data[j + 4] = this.data[j + 5] = size * this.dpr;
  }

  tools(canvas: HTMLCanvasElement, x: number, y: number, version: number): void {
    if (version !== this.toolVersion) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + TOOL_UNIT);
      if (canvas.width !== this.toolWidth || canvas.height !== this.toolHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        this.allocated = true;
        this.toolWidth = canvas.width;
        this.toolHeight = canvas.height;
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      this.toolVersion = version;
    }
    const d = this.dpr;
    this.quad(x / d, y / d, canvas.width / d, canvas.height / d, TOOLS, 1);
  }

  tint(w: number, h: number, alpha: number): void {
    // CSS stores rgba() alpha as a byte before premultiplying the color.
    const j = this.quad(0, 0, w, h, TINT, Math.round(alpha * 255) / 255);
    this.data[j + 8] = 1; this.data[j + 9] = 140 / 255; this.data[j + 10] = 70 / 255;
  }
}
