// Opt in with ?renderer=webgl2. Only the ordered object pass moves off the main
// canvas. Composite it back before the status icons, preview, selection and tint.
import { LIGHT_DAY, viewSprite } from '../core/look.ts';
import { FLAME, SLICE, SPRITE, type CanvasBackend, type FrameList } from './frame.ts';
import { SpriteAtlas } from './sprite-atlas.ts';
import type { SpriteCache } from './sprite-cache.ts';

// Four vec4s per instance: destination, crop, base image, dusk image.
const STRIDE = 16;
const BACKDROP = -1, PUFF = -2, FIRE = -3;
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
uniform sampler2D flame, ground;
uniform float texel;
in vec2 uv;
flat in vec4 crop, base, dark;
out vec4 color;
void main() {
  if (crop.z == ${BACKDROP}.0) {
    color = texture(ground, uv);
  } else if (crop.z == ${FIRE}.0) {
    // Zero source alpha makes ONE, ONE_MINUS_SRC_ALPHA additive on the opaque backdrop.
    color = vec4(texture(flame, uv).rgb * base.a, 0.);
  } else if (crop.z == ${PUFF}.0) {
    float a = base.a * clamp(crop.w * (1. - length(uv * 2. - 1.)), 0., 1.);
    color = vec4(base.rgb * a, a);
  } else {
    // Clamp to texel centers of the whole image, not the slice. Adjacent
    // images in the array must never bleed into one another under filtering.
    vec2 p = clamp(vec2(crop.x + uv.x * crop.y, uv.y * crop.w), vec2(.5), crop.zw - .5);
    color = texture(atlas, vec3((base.xy + p) * texel, base.z)) * base.a;
    if (dark.a > 0.) {
      // Canvas draws night OVER day, not a linear mix. Both are premultiplied.
      vec4 top = texture(atlas, vec3((dark.xy + p) * texel, dark.z)) * dark.a;
      color = top + color * (1. - top.a);
    }
  }
}`;

type GL = WebGL2RenderingContext;
class GLFailure extends Error {}

function required<T>(value: T | null): T {
  if (value === null) throw new GLFailure('Could not allocate a WebGL sprite resource');
  return value;
}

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

function check(gl: GL): void {
  const error = gl.getError();
  if (error !== gl.NO_ERROR) throw new GLFailure(`WebGL sprite error ${error}`);
}

export class WebGLSprites {
  private readonly gl: GL;
  private readonly sprites: SpriteCache;
  private readonly screen: WebGLUniformLocation;
  private readonly texel: WebGLUniformLocation;
  private atlas: SpriteAtlas | null = null;
  private data = new Float32Array(0);
  private failed = false;
  private lastReady = 0;
  private fire = false;

  static create(sprites: SpriteCache, flame: HTMLCanvasElement): WebGLSprites | null {
    const gl = document.createElement('canvas').getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    });
    if (!gl) {
      console.info('WebGL2 unavailable; using Canvas sprites');
      return null;
    }
    try {
      return new WebGLSprites(gl, sprites, flame);
    } catch (error) {
      if (!(error instanceof GLFailure)) throw error;
      console.warn('Using Canvas sprites:', error);
      return null;
    }
  }

  private constructor(gl: GL, sprites: SpriteCache, flame: HTMLCanvasElement) {
    this.gl = gl;
    this.sprites = sprites;
    const p = program(gl);
    gl.useProgram(p);
    this.screen = required(gl.getUniformLocation(p, 'screen'));
    this.texel = required(gl.getUniformLocation(p, 'texel'));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.uniform1i(gl.getUniformLocation(p, 'atlas'), 0);
    gl.uniform1i(gl.getUniformLocation(p, 'flame'), 1);
    gl.uniform1i(gl.getUniformLocation(p, 'ground'), 2);
    for (const unit of [1, 2]) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, required(gl.createTexture()));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit === 1 ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, unit === 1 ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (unit === 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flame);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.activeTexture(gl.TEXTURE0);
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

  // False leaves the whole unconsumed list for Canvas, including on cold frames.
  draw(list: FrameList, frame: CanvasBackend, ctx: CanvasRenderingContext2D): boolean {
    if (this.failed || this.gl.isContextLost()) return false;
    try {
      const ready = this.batch(list, frame, ctx);
      if (ready) this.lastReady = frame.bucket;
      else if (!this.atlas?.full && this.lastReady && this.lastReady !== frame.bucket && this.sprites.byBucket.has(this.lastReady)) {
        // Like the ground tiles, use the previous size at the current zoom
        // while the target bucket is painted. Never present a partial batch.
        frame.k *= frame.bucket / this.lastReady;
        frame.bucket = this.lastReady;
      }
      return ready;
    } catch (error) {
      if (!(error instanceof GLFailure)) throw error;
      this.failed = true;
      console.warn('Using Canvas sprites:', error);
      return false;
    }
  }

  private batch(list: FrameList, frame: CanvasBackend, ctx: CanvasRenderingContext2D): boolean {
    const gl = this.gl, c = gl.canvas, { width, height } = ctx.canvas, d = frame.dpr;
    if (c.width !== width || c.height !== height) {
      c.width = width; c.height = height;
      if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) {
        throw new GLFailure('WebGL drawing buffer smaller than the view');
      }
      gl.viewport(0, 0, width, height);
    }
    if (this.atlas?.bucket !== frame.bucket) {
      if (this.atlas) gl.deleteTexture(this.atlas.texture);
      this.atlas = new SpriteAtlas(gl, required(gl.createTexture()), frame.bucket, this.sprites);
      gl.uniform1f(this.texel, 1 / this.atlas.side);
      check(gl);
    }
    const atlas = this.atlas;
    atlas.begin();
    if ((list.count + 1) * STRIDE > this.data.length) {
      this.data = new Float32Array((list.kind.length + 1) * STRIDE);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
      check(gl);
    }

    let end = this.instances(list, frame, atlas);
    if (atlas.hasWork) {
      const missing = atlas.needsImages;
      const ready = atlas.fill();
      if (!atlas.full) check(gl);
      if (!ready) return false;
      // The last uploads (or a repack) supplied addresses we didn't have.
      if (missing) end = this.instances(list, frame, atlas);
    }
    if (end > STRIDE) this.submit(ctx, d, end);
    frame.drawn = list.count;
    return true;
  }

  private instances(list: FrameList, frame: CanvasBackend, atlas: SpriteAtlas): number {
    // Reserve the first quad for the opaque background on frames with additive fire.
    const a = this.data, d = frame.dpr;
    let end = STRIDE;
    this.fire = false;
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
      } else {
        // Puffs and flames can be between two building slices. A final Canvas
        // overlay would put them in front of every building.
        const p = frame.particle(list, i);
        if (!p) continue;
        if (kind === FLAME) {
          const w = p.r * 2.2, h = p.r * 3;
          a[end] = p.x - w / 2; a[end + 1] = p.y - h * 0.85; a[end + 2] = w; a[end + 3] = h;
          a[end + 6] = FIRE;
          this.fire = true;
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

  private submit(ctx: CanvasRenderingContext2D, d: number, end: number): void {
    const gl = this.gl, c = gl.canvas, { width, height } = ctx.canvas, a = this.data;
    if (this.fire) {
      // Lighter needs the actual destination to saturate correctly before the
      // next sprite. Avoid copying the ground into GL on ordinary frames.
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.activeTexture(gl.TEXTURE0);
      a[2] = width / d; a[3] = height / d; a[6] = BACKDROP;
    }
    const start = this.fire ? 0 : STRIDE;
    gl.uniform2f(this.screen, 2 * d / width, -2 * d / height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, a, start, end - start);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, (end - start) / STRIDE);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(c, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
}
