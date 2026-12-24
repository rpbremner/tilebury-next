// Present an entire opaque frame at once. The visible canvas stays available
// for screenshots and complete fallback frames.
import { LIGHT_DAY, viewSprite } from '../core/look.ts';
import { FLAME, GLOW as STREET_LIGHT, SLICE, SPRITE, WASH, type CanvasBackend, type FrameList } from './frame.ts';
import { SpriteAtlas, atlasBytes } from './sprite-atlas.ts';
import type { SpriteCache } from './sprite-cache.ts';
import { FIRE, GLFailure, GLOW, LAYERS, PUFF, STRIDE, WebGLLayers, check, required, type Art } from './webgl-layers.ts';

// Four vec4s per instance: destination, crop, base image, dusk image.
const VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 dst;
layout(location=2) in vec4 source;
layout(location=3) in vec4 first;
layout(location=4) in vec4 second;
uniform vec2 screen;
out vec2 uv;
flat out vec4 crop, base, dark;
void main() {
  vec2 p = dst.xy + corner * dst.zw;
  gl_Position = vec4(p * screen + vec2(-1., 1.), 0., 1.);
  uv = corner;
  crop = source;
  base = first;
  dark = second;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2DArray atlas;
uniform float texel;
in vec2 uv;
flat in vec4 crop, base, dark;
out vec4 color;
${LAYERS}
void main() {
  if (crop.z < 0.) {
    color = layer();
  } else {
    // Clamp to texel centers of the whole image, not the slice. Adjacent
    // images in the array must never bleed into one another under filtering.
    vec2 p = clamp(vec2(crop.x + uv.x * crop.y, uv.y * crop.w), vec2(.5), crop.zw - .5);
    color = texture(atlas, vec3((base.xy + p) * texel, base.z)) * base.a;
    if (dark.a > 0.) {
      // Canvas draws night OVER day, not a linear mix. Both are premultiplied.
      vec4 top = texture(atlas, vec3((dark.xy + p) * texel, dark.z)) * dark.a;
      color = top + color * (1. - top.a);
    } else if (dark.a < 0.) {
      // A wash: the sprite's own shape in one color.
      color = vec4(dark.rgb, 1.) * color.a;
    }
  }
}`;

type GL = WebGL2RenderingContext;
type Compose = (layers: WebGLLayers) => void;

function program(gl: GL): WebGLProgram {
  const p = required(gl.createProgram());
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = required(gl.createShader(type));
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new GLFailure(String(gl.getShaderInfoLog(s)));
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new GLFailure(String(gl.getProgramInfoLog(p)));
  return p;
}

export class WebGLScene {
  readonly gl: GL;
  private readonly sprites: SpriteCache;
  private readonly art: Art;
  private batch: Batch | null = null;

  static create(sprites: SpriteCache, art: Art): WebGLScene | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    });
    if (!gl) {
      console.info('WebGL2 unavailable; using Canvas');
      return null;
    }
    const scene = new WebGLScene(gl, sprites, art);
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault(); // allow the browser to restore this context
      scene.batch = null;
      console.info('WebGL2 context lost; using Canvas');
    });
    canvas.addEventListener('webglcontextrestored', () => scene.initialize());
    scene.initialize();
    return scene;
  }

  private constructor(gl: GL, sprites: SpriteCache, art: Art) {
    this.gl = gl;
    this.sprites = sprites;
    this.art = art;
  }

  private initialize(): void {
    try {
      this.batch = new Batch(this.gl, this.sprites, this.art);
    } catch (error) {
      this.fallback(error);
    }
  }

  private fallback(error: unknown): void {
    if (!this.gl.isContextLost()) {
      if (!(error instanceof GLFailure)) throw error;
      console.warn('Using Canvas:', error);
    }
    this.batch = null;
  }

  get reservedBytes(): number { return this.batch?.reservedBytes ?? 0; }
  get imageBytes(): number { return this.batch?.imageBytes ?? 0; }
  get tileBytes(): number { return this.batch?.layers.bytes ?? 0; }

  release(look: readonly (HTMLCanvasElement | null)[]): void {
    this.batch?.layers.release(look);
  }

  evict(now: number): void {
    if (this.batch) this.batch.evict(now);
    else this.sprites.evict(now);
  }

  draw(list: FrameList, frame: CanvasBackend, ctx: CanvasRenderingContext2D, compose: Compose): boolean {
    if (!this.batch || this.gl.isContextLost()) return false;
    try {
      return this.batch.draw(list, frame, ctx, compose);
    } catch (error) {
      this.fallback(error);
      return false;
    }
  }
}

// Everything tied to a particular context generation, including the addresses
// of uploaded images. Restoration must not reuse even a single old address.
class Batch {
  private readonly gl: GL;
  private readonly sprites: SpriteCache;
  private readonly screen: WebGLUniformLocation;
  private readonly texel: WebGLUniformLocation;
  readonly layers: WebGLLayers;
  private active: SpriteAtlas | null = null;
  private spare: SpriteAtlas | null = null;
  private spareUsed = 0;
  private data = new Float32Array(0);
  private capacity = 0;
  private width = 0;
  private height = 0;
  private overflow = false;

  constructor(gl: GL, sprites: SpriteCache, art: Art) {
    this.gl = gl;
    this.sprites = sprites;
    const p = program(gl);
    gl.useProgram(p);
    this.screen = required(gl.getUniformLocation(p, 'screen'));
    this.texel = required(gl.getUniformLocation(p, 'texel'));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.uniform1i(required(gl.getUniformLocation(p, 'atlas')), 0);
    this.layers = new WebGLLayers(gl, p, art);
    gl.bindBuffer(gl.ARRAY_BUFFER, required(gl.createBuffer()));
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, required(gl.createBuffer()));
    for (let i = 1; i <= 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, (i - 1) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.disable(gl.DITHER);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    check(gl);
  }

  get reservedBytes(): number { return (this.active?.bytes ?? 0) + (this.spare?.bytes ?? 0); }
  get imageBytes(): number { return (this.active?.imageBytes ?? 0) + (this.spare?.imageBytes ?? 0); }

  // An idle GPU view still needs its matching Canvas images if the next
  // frame falls back. Retire the previous zoom size once the gesture settles.
  evict(now: number): void {
    this.layers.evict();
    if (this.spare && now - this.spareUsed > 5000) {
      this.gl.deleteTexture(this.spare.texture);
      this.spare = null;
    }
    this.sprites.evict(now, this.active?.bucket, this.spare?.bucket);
  }

  // A window that has grown a lot needs a bigger one of the same size too.
  private target(bucket: number): SpriteAtlas {
    const room = atlasBytes(this.width * this.height);
    const fits = (atlas: SpriteAtlas | null) => atlas?.bucket === bucket && atlas.room > 0.7 * room ? atlas : null;
    const active = fits(this.active);
    if (active) return active;
    const gl = this.gl;
    this.spareUsed = performance.now();
    let spare = fits(this.spare);
    if (!spare) {
      if (this.spare) gl.deleteTexture(this.spare.texture);
      spare = this.spare = new SpriteAtlas(gl, required(gl.createTexture()), bucket, this.sprites, room);
      check(gl);
    }
    return spare;
  }

  draw(list: FrameList, frame: CanvasBackend, ctx: CanvasRenderingContext2D, compose: Compose): boolean {
    const gl = this.gl, c = gl.canvas, { width, height } = ctx.canvas, d = frame.dpr;
    this.layers.pollPage();
    if (this.width !== width || this.height !== height) {
      c.width = width; c.height = height;
      if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) {
        throw new GLFailure('WebGL drawing buffer smaller than the view');
      }
      gl.viewport(0, 0, width, height);
      this.width = width; this.height = height;
    }
    const atlas = this.target(frame.bucket);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas.texture);
    atlas.begin();
    if (list.count * STRIDE > this.data.length) this.data = new Float32Array(list.kind.length * STRIDE);

    let end = this.instances(list, frame, atlas);
    if (atlas.hasWork) {
      const behind = atlas.behind;
      const ready = atlas.fill();
      if (!ready) {
        if (atlas.full || !this.active || atlas === this.active) return false;
        // Keep drawing the previous size at the live camera transform until
        // every image in the new size is ready. Don't spend a second budget.
        const prev = this.active, k = frame.k;
        frame.k = k * frame.bucket / prev.bucket;
        prev.begin();
        end = this.instances(list, frame, prev);
        frame.k = k;
        if (prev.needsImages) return false;
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, prev.texture);
        return this.submit(ctx, d, end, prev, compose);
      }
      // The last uploads (or a repack) supplied addresses we didn't have.
      if (behind) end = this.instances(list, frame, atlas);
    }
    if (atlas !== this.active) {
      this.spare = this.active;
      this.active = atlas;
    }
    return this.submit(ctx, d, end, atlas, compose);
  }

  private instances(list: FrameList, frame: CanvasBackend, atlas: SpriteAtlas): number {
    const a = this.data, d = frame.dpr;
    let end = 0;
    for (let i = frame.drawn; i < list.count; i++) {
      const kind = list.kind[i], alpha = list.alpha[i];
      if (kind === SPRITE || kind === SLICE) {
        const key = list.key[i], light = list.light[i];
        const shape = atlas.measure(key);
        const box = frame.project(shape, list.a[i], list.b[i], list.z[i], list, i);
        if (!box) continue;
        const dayKey = viewSprite(key, LIGHT_DAY), nightKey = viewSprite(key, light);
        const dusk = frame.day && frame.dark;
        const base = atlas.get(frame.day ? dayKey : nightKey, dusk ? undefined : (frame.day ? nightKey : dayKey));
        const dark = dusk ? atlas.get(nightKey) : null;
        if (!base || (dusk && !dark)) continue;
        a[end] = box.x; a[end + 1] = box.y; a[end + 2] = box.w; a[end + 3] = box.h;
        a[end + 4] = box.sx; a[end + 5] = box.sw; a[end + 6] = shape.canvas.width; a[end + 7] = shape.canvas.height;
        a[end + 8] = base.x; a[end + 9] = base.y; a[end + 10] = base.layer;
        a[end + 11] = frame.day ? alpha : frame.darkAlpha(key, alpha);
        if (dark) {
          a[end + 12] = dark.x; a[end + 13] = dark.y; a[end + 14] = dark.layer;
          a[end + 15] = frame.darkAlpha(key, alpha);
        } else a[end + 15] = 0;
      } else if (kind === WASH) {
        // The image the sprite under it shows first: day, or dark at night (as Canvas does).
        const key = list.key[i], shape = atlas.measure(key), colors = frame.silhouettes?.colors;
        if (!colors) continue;
        const box = frame.project(shape, list.a[i], list.b[i], list.z[i], list, i);
        if (!box) continue;
        const image = atlas.get(viewSprite(key, frame.day ? LIGHT_DAY : list.light[i]));
        if (!image) continue;
        const color = colors[list.tint[i]];
        a[end] = box.x; a[end + 1] = box.y; a[end + 2] = box.w; a[end + 3] = box.h;
        a[end + 4] = box.sx; a[end + 5] = box.sw; a[end + 6] = shape.canvas.width; a[end + 7] = shape.canvas.height;
        a[end + 8] = image.x; a[end + 9] = image.y; a[end + 10] = image.layer; a[end + 11] = alpha;
        a[end + 12] = color[0] / 255; a[end + 13] = color[1] / 255; a[end + 14] = color[2] / 255; a[end + 15] = -1;
      } else if (kind === STREET_LIGHT) {
        const box = frame.glowRect(list, i);
        a[end] = box.x; a[end + 1] = box.y; a[end + 2] = box.w; a[end + 3] = box.h;
        a[end + 6] = GLOW; a[end + 11] = alpha;
      } else {
        // Puffs and flames can be between two building slices. A final Canvas
        // overlay would put them in front of every building.
        const p = frame.particle(list, i);
        if (!p) continue;
        if (kind === FLAME) {
          const w = p.r * 2.2, h = p.r * 3;
          a[end] = p.x - w / 2; a[end + 1] = p.y - h * 0.85; a[end + 2] = w; a[end + 3] = h;
          a[end + 6] = FIRE;
        } else {
          const r = p.r + 0.5 / d, color = frame.particleColor(kind);
          a[end] = p.x - r; a[end + 1] = p.y - r; a[end + 2] = a[end + 3] = 2 * r;
          a[end + 6] = PUFF; a[end + 7] = r * d;
          a[end + 8] = Math.round(color[0]) / 255;
          a[end + 9] = Math.round(color[1]) / 255;
          a[end + 10] = Math.round(color[2]) / 255;
        }
        a[end + 11] = alpha;
      }
      end += STRIDE;
    }
    return end;
  }

  private submit(ctx: CanvasRenderingContext2D, d: number, end: number, atlas: SpriteAtlas, compose: Compose): boolean {
    const gl = this.gl, c = gl.canvas, { width, height } = ctx.canvas, layers = this.layers;
    layers.begin(d);
    compose(layers);
    layers.finish();
    if (layers.full) {
      if (!this.overflow) console.info('Visible tiles exceed the texture budget; using Canvas for this view');
      this.overflow = true;
      return false;
    }
    this.overflow = false;
    const count = end + layers.end;
    if (count > this.capacity) {
      this.capacity = this.data.length + layers.data.length;
      gl.bufferData(gl.ARRAY_BUFFER, this.capacity * 4, gl.DYNAMIC_DRAW);
      check(gl);
    }
    gl.uniform1f(this.texel, 1 / atlas.side);
    gl.uniform2f(this.screen, 2 * d / width, -2 * d / height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const back = layers.objects;
    if (back) gl.bufferSubData(gl.ARRAY_BUFFER, 0, layers.data, 0, back);
    if (end) gl.bufferSubData(gl.ARRAY_BUFFER, back * 4, this.data, 0, end);
    if (back < layers.end) gl.bufferSubData(gl.ARRAY_BUFFER, (back + end) * 4, layers.data, back, layers.end - back);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count / STRIDE);
    if (gl.isContextLost()) return false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(c, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (gl.isContextLost()) return false;
    layers.warmPage();
    return true;
  }
}
