// The ground painter returns a new look (array of layers) on every repaint.
// Key by that, not the canvases: the painter recycles their backing stores.
type Look = readonly (HTMLCanvasElement | null)[];
interface Rect { x: number; y: number; w: number; h: number }
interface Slot { index: number; used: number; owner: (Slot | null)[]; layer: number }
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

export function bindImage(gl: GL, unit: number, image?: HTMLCanvasElement): WebGLTexture {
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
const TILE = -4, SKY = -5, STAR = -6, STROKE = -7, NO_ROAD = -8, BURNING = -9, TOOLS = -10, TINT = -11;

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
  return clamp(.5 + (crop.w - d) / max(pixel, 1.e-5), 0., 1.);
}

vec4 layer() {
  if (crop.z == ${TILE}.0) {
    vec2 p = clamp(dark.xy + uv * dark.zw, vec2(.5), vec2(${GROUND_TILE}.0 - .5));
    return tile(int(base.z), (base.xy + p) / ${PAGE}.0) * base.a;
  }
  if (crop.z == ${SKY}.0) return vec4(mix(base.rgb, dark.rgb, uv.y), 1.);
  if (crop.z == ${TINT}.0) return vec4(base.rgb * base.a, base.a);
  if (crop.z == ${STAR}.0) {
    vec2 p = uv * crop.xy;
    vec2 overlap = max(vec2(0.), min(p + .5, dark.zw) - max(p - .5, dark.xy));
    return vec4(overlap.x * overlap.y * base.a);
  }
  if (crop.z == ${STROKE}.0) {
    vec2 p = uv * crop.xy;
    float a = coverage(p - dark.xy, dark.zw) * base.a;
    // Canvas strokes the two ripples as one path. Only contribute the
    // part of this one not already covered by the other.
    if (base.z >= 0.) {
      float prev = coverage(p - base.xy, vec2(base.z, -.25 * base.z)) * base.a;
      a = max(0., a - prev) / (1. - prev);
    }
    return vec4(a);
  }
  if (crop.z == ${TOOLS}.0) return texture(tools, uv);
  if (crop.z == ${BURNING}.0) return texture(fireIcon, uv) * base.a;
  if (crop.z == ${NO_ROAD}.0) return texture(noRoadIcon, uv) * base.a;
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
  private toolVersion = -1;
  private frame = 0;
  private dpr = 1;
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

  begin(dpr: number): void {
    this.frame++;
    this.dpr = dpr;
    this.end = this.objects = 0;
    this.allocated = this.full = false;
  }

  finish(): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    if (this.allocated) check(gl);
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
    if (s) { s.used = this.frame; return s.index; }
    // Never overwrite an address already emitted for this frame. Prefer
    // slots not used last frame, including those from an old zoom or map.
    let oldest: Slot | null = null;
    for (const candidate of this.slots) {
      if (candidate.used < this.frame && (!oldest || candidate.used < oldest.used)) oldest = candidate;
    }
    const index = this.slots.length;
    if (oldest && (oldest.used < this.frame - 1 || index >= PAGES * PER_PAGE)) {
      s = oldest;
      s.owner[s.layer] = null;
      s.owner = owner; s.layer = layer; s.used = this.frame;
    } else {
      if (index >= PAGES * PER_PAGE) { this.full = true; return -1; }
      s = { index, owner, layer, used: this.frame };
      this.slots.push(s);
    }
    const gl = this.gl, page = Math.floor(s.index / PER_PAGE);
    if (!this.pages[page]) {
      this.pages.push(bindImage(gl, FIRST_PAGE + page));
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, PAGE, PAGE);
      this.allocated = true;
    } else gl.activeTexture(gl.TEXTURE0 + FIRST_PAGE + page);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (s.index % SIDE) * GROUND_TILE, (Math.floor(s.index / SIDE) % SIDE) * GROUND_TILE,
      gl.RGBA, gl.UNSIGNED_BYTE, look[layer]!);
    owner[layer] = s;
    return s.index;
  }

  tile(look: Look, layer: number, q: Rect, alpha: number, clip?: Rect): void {
    const x = clip ? Math.max(q.x, clip.x) : q.x, y = clip ? Math.max(q.y, clip.y) : q.y;
    const w = clip ? Math.min(q.x + q.w, clip.x + clip.w) - x : q.w;
    const h = clip ? Math.min(q.y + q.h, clip.y + clip.h) - y : q.h;
    if (w <= 0 || h <= 0 || this.full) return;
    const slot = this.slot(look, layer);
    if (slot < 0) return;
    const d = this.dpr, j = this.quad(x / d, y / d, w / d, h / d, TILE, alpha), a = this.data;
    a[j + 8] = (slot % SIDE) * GROUND_TILE;
    a[j + 9] = (Math.floor(slot / SIDE) % SIDE) * GROUND_TILE;
    a[j + 10] = Math.floor(slot / PER_PAGE);
    a[j + 12] = (x - q.x) * GROUND_TILE / q.w; a[j + 13] = (y - q.y) * GROUND_TILE / q.h;
    a[j + 14] = w * GROUND_TILE / q.w; a[j + 15] = h * GROUND_TILE / q.h;
  }

  sky(w: number, h: number, top: number[], bottom: number[]): void {
    const j = this.quad(0, 0, w, h, SKY, 1);
    for (let i = 0; i < 3; i++) {
      this.data[j + 8 + i] = Math.round(top[i]) / 255;
      this.data[j + 12 + i] = Math.round(bottom[i]) / 255;
    }
  }

  star(x: number, y: number, size: number, alpha: number): void {
    const d = this.dpr, left = Math.floor(x * d), top = Math.floor(y * d);
    const w = Math.ceil((x + size) * d) - left, h = Math.ceil((y + size) * d) - top;
    const j = this.quad(left / d, top / d, w / d, h / d, STAR, alpha), a = this.data;
    a[j + 4] = w; a[j + 5] = h;
    a[j + 12] = x * d - left; a[j + 13] = y * d - top;
    a[j + 14] = (x + size) * d - left; a[j + 15] = (y + size) * d - top;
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
    this.quad(x, y, size, size, burning ? BURNING : NO_ROAD, alpha);
  }

  tools(canvas: HTMLCanvasElement, x: number, y: number, version: number): void {
    if (version !== this.toolVersion) {
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0 + TOOL_UNIT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      this.allocated = true;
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
