// How many sprites each way of drawing can put on screen per frame, with the game's own sprites:
// a whole m x m map in view, one sprite per tile, drawn back to front. Compares the current way
// (a 2D canvas, a separate image per sprite) with one shared image (an atlas), ImageBitmaps, and
// WebGL2 drawing every sprite in one instanced call.
//   node bench/sprites.ts [sides=48,64,96,128,192,256] [ways=c2d-separate,c2d-atlas,c2d-bitmap,webgl2]
import { serve } from '../tests/browser/lib/server.ts';
import { siteRoot } from '../tests/browser/lib/browser.ts';
import { openBench, VIEW } from './lib.ts';

const SIDES = (process.argv[2] || '48,64,96,128,192,256').split(',').map(Number);
const WAYS = (process.argv[3] || 'c2d-separate,c2d-atlas,c2d-bitmap,webgl2').split(',');
const BUCKETS = [64, 48, 32, 24, 16];

const site = await serve(siteRoot());
const { browser, page, errors } = await openBench(site.url, 'medium');

// Collect the game's 1x1 sprites (buildings, trees, vehicles) at each sprite size, in all four
// views, by drawing the city at the zoom that uses that size. Each size is collected straight
// away: the game lets go of a size that has been unused for 5 seconds.
await page.evaluate(() => { (window as any).__sprites = {}; });
for (const B of BUCKETS) {
  for (let rot = 0; rot < 4; rot++) {
    await page.evaluate((B) => {
      const g = (window as any).tilebury, r = g.renderer;
      r.setZoomNow((B / devicePixelRatio) * 0.95);
      r.centerOn(g.world.n / 2, g.world.n / 2);
      g.rotate(1);
    }, B);
    await page.waitForTimeout(400);
  }
  await page.evaluate((B) => {
    const r = (window as any).tilebury.renderer, pad = Math.ceil(B * 0.14) + 2, width = B + pad * 2;
    const e = r.sprites.byBucket.get(B);
    (window as any).__sprites[B] = e ? [...e.map.values()].filter((s: any) => s.canvas.width === width) : [];
  }, B);
}
const counts = await page.evaluate((buckets) => {
  const g = (window as any).tilebury, out: Record<number, number> = {};
  g.frame = () => {};  // stop the game
  document.body.replaceChildren();
  document.body.style.cssText = 'margin:0;overflow:hidden';
  for (const B of buckets) out[B] = (window as any).__sprites[B].length;
  return out;
}, BUCKETS);
console.log(`1x1 sprites collected by size: ${JSON.stringify(counts)}`);

await page.evaluate(() => {
  const built: Record<number, any> = {};
  const pickBucket = (px: number) => [16, 24, 32, 48, 64, 96, 128, 192, 256].find((b) => b >= px) ?? 256;
  // Packs a size's sprites into one atlas, and makes ImageBitmaps of them.
  const setFor = async (B: number) => {
    if (built[B]) return built[B];
    const list = (window as any).__sprites[B];
    if (!list?.length) throw new Error(`no sprites of size ${B}`);
    const AW = 2048, gap = 2, rects = new Array(list.length);
    const order = list.map((_: unknown, i: number) => i).sort((i: number, j: number) => list[j].canvas.height - list[i].canvas.height);
    let x = 0, y = 0, rowH = 0;
    for (const i of order) {
      const w = list[i].canvas.width, h = list[i].canvas.height;
      if (x + w > AW) { x = 0; y += rowH + gap; rowH = 0; }
      rects[i] = { x, y, w, h };
      x += w + gap; rowH = Math.max(rowH, h);
    }
    const atlas = document.createElement('canvas');
    atlas.width = AW; atlas.height = y + rowH;
    const actx = atlas.getContext('2d')!;
    list.forEach((s: any, i: number) => actx.drawImage(s.canvas, rects[i].x, rects[i].y));
    const bitmaps = await Promise.all(list.map((s: any) => createImageBitmap(s.canvas)));
    return (built[B] = { list, rects, atlas, bitmaps });
  };

  (window as any).__run = async (way: string, m: number, secs: number) => {
    const Wd = Math.round(innerWidth * devicePixelRatio), Hd = Math.round(innerHeight * devicePixelRatio);
    const T = (Wd / m) * 0.95, B = pickBucket(T), k = T / B, ox = Wd / 2, oy = (Hd - (m * T) / 2) / 2;
    const set = await setFor(B), L = set.list, R = set.rects;
    const N = m * m, idx = new Int32Array(N), dx = new Float32Array(N), dy = new Float32Array(N), dw = new Float32Array(N), dh = new Float32Array(N);
    let n = 0;
    for (let d = 0; d <= 2 * m - 2; d++) {
      for (let a = Math.max(0, d - m + 1); a <= Math.min(m - 1, d); a++) {
        const b = d - a, s = (Math.imul((a * 73856093) ^ (b * 19349663), 2654435761) >>> 0) % L.length, sp = L[s];
        const px = ox + ((a - b) * T) / 2, py = oy + ((a + b) * T) / 4;
        idx[n] = s; dx[n] = px - sp.ax * k; dy[n] = py - sp.ay * k; dw[n] = sp.canvas.width * k; dh[n] = sp.canvas.height * k; n++;
      }
    }
    const cv = document.createElement('canvas');
    cv.width = Wd; cv.height = Hd;
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh';
    document.body.appendChild(cv);
    let draw: (f: number) => void, gpuMs = () => null as number | null, cleanup = () => {};
    if (way.startsWith('c2d')) {
      const ctx = cv.getContext('2d', { alpha: false })!;
      draw = (f) => {
        const off = (f & 1) * 0.5;
        ctx.fillStyle = '#7fae5a';
        ctx.fillRect(0, 0, Wd, Hd);
        if (way === 'c2d-separate') for (let i = 0; i < N; i++) ctx.drawImage(L[idx[i]].canvas, dx[i] + off, dy[i], dw[i], dh[i]);
        else if (way === 'c2d-bitmap') for (let i = 0; i < N; i++) ctx.drawImage(set.bitmaps[idx[i]], dx[i] + off, dy[i], dw[i], dh[i]);
        else for (let i = 0; i < N; i++) { const r = R[idx[i]]; ctx.drawImage(set.atlas, r.x, r.y, r.w, r.h, dx[i] + off, dy[i], dw[i], dh[i]); }
      };
    } else {
      const gl = cv.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true })!;
      const shader = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(String(gl.getShaderInfoLog(s)));
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, `#version 300 es
        layout(location=0) in vec2 corner;
        layout(location=1) in vec4 dst;
        layout(location=2) in vec4 uv;
        uniform vec2 screen;
        out vec2 vuv;
        void main() {
          vec2 p = dst.xy + corner * dst.zw;
          gl_Position = vec4(p.x / screen.x * 2.0 - 1.0, 1.0 - p.y / screen.y * 2.0, 0.0, 1.0);
          vuv = mix(uv.xy, uv.zw, corner);
        }`));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision mediump float;
        in vec2 vuv;
        uniform sampler2D tex;
        out vec4 o;
        void main() { o = texture(tex, vuv); }`));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      gl.uniform2f(gl.getUniformLocation(prog, 'screen'), Wd, Hd);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, set.atlas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindVertexArray(gl.createVertexArray());
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const data = new Float32Array(N * 8);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.viewport(0, 0, Wd, Hd);
      const AW = set.atlas.width, AH = set.atlas.height;
      const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'), pending: WebGLQuery[] = [], gpu: number[] = [];
      draw = (f) => {
        const off = (f & 1) * 0.5;
        // Rebuilt every frame, as a renderer would after culling and sorting.
        for (let i = 0, o = 0; i < N; i++, o += 8) {
          const r = R[idx[i]];
          data[o] = dx[i] + off; data[o + 1] = dy[i]; data[o + 2] = dw[i]; data[o + 3] = dh[i];
          data[o + 4] = r.x / AW; data[o + 5] = r.y / AH; data[o + 6] = (r.x + r.w) / AW; data[o + 7] = (r.y + r.h) / AH;
        }
        let q: WebGLQuery | null = null;
        if (tq) { q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q!); }
        gl.clearColor(0.5, 0.68, 0.35, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
        if (tq && q) { gl.endQuery(tq.TIME_ELAPSED_EXT); pending.push(q); }
        while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
          const p = pending.shift()!;
          if (!gl.getParameter(tq!.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(p, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(p);
        }
      };
      gpuMs = () => (gpu.length ? +(gpu.reduce((s, v) => s + v, 0) / gpu.length).toFixed(2) : null);
      cleanup = () => { gl.getExtension('WEBGL_lose_context')?.loseContext(); };
    }
    const t: number[] = [], js: number[] = [];
    let f = 0;
    await new Promise<void>((done) => {
      const end = performance.now() + secs * 1000, warm = performance.now() + 1000;
      const step = (now: number) => {
        const t0 = performance.now();
        draw(f++);
        const t1 = performance.now();
        if (now > warm) { t.push(now); js.push(t1 - t0); }
        if (now < end) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    cleanup();
    cv.remove();
    const iv: number[] = [];
    for (let i = 1; i < t.length; i++) iv.push(t[i] - t[i - 1]);
    const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    return { N, B, tilePx: +T.toFixed(1), fps: +(1000 / avg(iv)).toFixed(1), frameMs: +avg(iv).toFixed(1), jsMs: +avg(js).toFixed(2), gpuMs: gpuMs() };
  };
});

console.log(`viewport ${VIEW.width}x${VIEW.height} at ${VIEW.dpr}x; a whole m x m map in view, one sprite per tile, back to front`);
for (const m of SIDES) {
  for (const way of WAYS) {
    const r: any = await page.evaluate(([way, m]) => (window as any).__run(way, m, 4), [way, m] as [string, number]);
    console.log(`${`${m}x${m}`.padEnd(8)} ${way.padEnd(13)} ${String(r.N).padStart(6)} sprites, size ${String(r.B).padStart(3)}, tile ${String(r.tilePx).padStart(5)} px:  ${String(r.fps).padStart(5)} fps  frame ${String(r.frameMs).padStart(6)} ms  script ${String(r.jsMs).padStart(6)} ms${r.gpuMs !== null ? `  GPU ${r.gpuMs} ms` : ''}`);
  }
}
console.log(`errors: ${errors.length ? errors.join(' | ') : 'none'}`);
await browser.close();
await site.close();
