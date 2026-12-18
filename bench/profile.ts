// Frame rate, where the frame time goes, and the hitches that remain, in a developed city on the
// real GPU. Writes a JSON result to bench/results/ for bench/compare.ts.
//   node bench/profile.ts [--size large|medium] [--label name] [--renderer canvas|webgl2]
// Use the same profiler for both builds in a reserved A/B, B/A window. For
// TILEBURY_SITE, serve a fresh dist from the checkout being measured.
import { execSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { serveGame } from '../tests/browser/lib/server.ts';
import { REPO, SAVE_KEY } from '../tests/browser/lib/browser.ts';
import { openBench, setView, VIEW } from './lib.ts';

const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const SIZE = arg('size', 'large'), LABEL = arg('label', 'run');
const RENDERER = arg('renderer', 'canvas');
if (RENDERER !== 'canvas' && RENDERER !== 'webgl2') throw new Error('Expected --renderer canvas or webgl2');

const started = new Date().toISOString();
const checkout = process.env.TILEBURY_SITE || REPO;
let commit = 'unknown';
try { commit = execSync('git rev-parse --short HEAD', { cwd: checkout }).toString().trim(); } catch { /* not a checkout */ }
const site = await serveGame();
const { browser, page, errors, city } = await openBench(site.url + (RENDERER === 'webgl2' ? '?renderer=webgl2' : ''), SIZE);
if (RENDERER === 'webgl2' && !await page.evaluate(() => Boolean((window as any).tilebury.renderer.webgl))) {
  await browser.close();
  await site.close();
  throw new Error('Requested WebGL2 did not start; not profiling the Canvas fallback');
}
console.log(`${SIZE} map ${city.n}x${city.n}: ${city.buildings} buildings, ${city.roads} road tiles, ${city.trees} tree tiles; viewport ${VIEW.width}x${VIEW.height} at ${VIEW.dpr}x`);

// Times each named part of the frame, and the frame intervals.
await page.evaluate(() => {
  const g = (window as any).tilebury, r = g.renderer;
  const P: any = (window as any).__p = { cur: {}, frames: [], on: false, count: false, calls: {}, countFrames: 0, pan: 0 };
  const wrap = (obj: any, name: string, label: string, count = false) => {
    const f = obj[name];
    obj[name] = function (...a: unknown[]) {
      if (count && P.on) P.calls[label] = (P.calls[label] || 0) + 1;
      const t0 = performance.now();
      try { return f.apply(this, a); } finally { P.cur[label] = (P.cur[label] || 0) + performance.now() - t0; }
    };
  };
  for (const n of ['drawSky', 'drawGround', 'drawOverlay', 'drawStreetLights', 'drawObjects', 'drawStatusIcons']) wrap(r, n, n);
  if (r.syncGround) wrap(r, 'syncGround', 'syncGround');
  wrap(r, 'renderTile', 'renderTile', true);
  wrap(g.sim, 'step', 'sim.step');
  wrap(g.sim, 'recompute', 'sim.recompute');
  wrap(g.cars, 'update', 'cars.update');
  wrap(g.particles, 'update', 'particles.update');
  wrap(g.ui, 'update', 'ui.update');
  if (r.webgl) {
    const compose = r.webgl.draw;
    r.webgl.draw = function (...args: unknown[]) {
      const t = performance.now();
      P.presented = compose.apply(this, args);
      P.cur['webgl.draw'] = performance.now() - t;
      return P.presented;
    };
    const proto = WebGL2RenderingContext.prototype, draw = proto.drawArraysInstanced;
    proto.drawArraysInstanced = function (mode, first, count, instances) {
      P.batches++;
      draw.call(this, mode, first, count, instances);
    };
  }
  const orig = g.frame;
  g.frame = function (now: number) {
    if (P.pan) r.pan(P.pan, 0);
    P.cur = {};
    P.batches = 0;
    P.presented = false;
    const t0 = performance.now();
    orig.call(this, now);
    const js = performance.now() - t0;
    if (P.on) P.frames.push({ now, js, parts: P.cur, batches: P.presented ? P.batches : 0 });
    if (P.count) P.countFrames++;
  };
  const METHODS = ['drawImage', 'fill', 'fillRect', 'stroke'];
  (window as any).__stats = () => {
    const F = P.frames, iv: number[] = [];
    for (let i = 1; i < F.length; i++) iv.push(F[i].now - F[i - 1].now);
    const js = F.slice(1).map((f: any) => f.js);
    const q = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(1) : 0; };
    const avg = (a: number[]) => a.length ? +(a.reduce((s, v) => s + v, 0) / a.length).toFixed(2) : 0;
    const parts: Record<string, number> = {};
    for (const f of F.slice(1)) for (const k in f.parts) parts[k] = (parts[k] || 0) + f.parts[k];
    for (const k in parts) parts[k] = +(parts[k] / Math.max(1, F.length - 1)).toFixed(2);
    // Image memory held by the ground tiles and the sprite cache.
    const seen = new Set(), MiB = 1 / 1048576;
    let ground = 0, sprite = 0, sprites = 0;
    for (const set of [r.ground, r.groundPrev, r.overlayTiles]) {
      if (!set) continue;
      for (const t of set.map.values()) for (const look of t.looks) if (look) for (const c of look) if (c && !seen.has(c)) { seen.add(c); ground += c.width * c.height * 4; }
    }
    for (const e of r.sprites?.byBucket?.values() ?? []) for (const s of e.map.values()) { sprites++; sprite += s.canvas.width * s.canvas.height * 4; }
    return {
      fps: +(iv.length / (iv.reduce((s, v) => s + v, 0) / 1000 || 1)).toFixed(1), meanMs: avg(iv), p95: q(iv, 0.95), worst: q(iv, 1),
      over33: iv.filter((v) => v > 33).length, jsMean: avg(js), jsP95: q(js, 0.95), parts,
      cars: g.cars.list.length, particles: g.particles.list.length, zoom: +r.zoom.toFixed(1), pop: g.sim.stats.pop,
      frames: F.length, batched: F.filter((f: { batches: number }) => f.batches === 1).length,
      memory: { groundMiB: +(ground * MiB).toFixed(1), spriteMiB: +(sprite * MiB).toFixed(1), sprites,
        tileTextureMiB: +((r.webgl?.tileBytes ?? 0) * MiB).toFixed(1),
        atlasReservedMiB: +((r.webgl?.reservedBytes ?? 0) * MiB).toFixed(1),
        atlasImageMiB: +((r.webgl?.imageBytes ?? 0) * MiB).toFixed(1) },
    };
  };
  (window as any).__countOn = () => {
    P.calls = {}; P.countFrames = 0;
    for (const m of METHODS) {
      const f = (CanvasRenderingContext2D.prototype as any)[m];
      r.ctx[m] = function (...a: unknown[]) { P.calls[m] = (P.calls[m] || 0) + 1; return f.apply(this, a); };
    }
    P.count = true;
  };
  (window as any).__countOff = () => {
    for (const m of METHODS) delete r.ctx[m];
    P.count = false;
    const out: Record<string, number> = {};
    for (const k in P.calls) out[k] = Math.round(P.calls[k] / Math.max(1, P.countFrames));
    return out;
  };
  // Split stalls at the API boundary from time spent painting tiles. These
  // are nested script times, not GPU timings. Only trace the action runs.
  P.trace = () => {
    if (!r.webgl) return;
    for (const method of ['texImage2D', 'texStorage2D', 'texSubImage2D', 'texStorage3D', 'texSubImage3D', 'clientWaitSync', 'getError']) {
      wrap(WebGL2RenderingContext.prototype, method, method, true);
    }
    // G2 copies the sprite layer after drawing the ground; G3 copies the
    // completed frame. Never count individual Canvas fallback sprites here.
    const draw = r.ctx.drawImage;
    r.ctx.drawImage = function (source: CanvasImageSource, ...args: number[]) {
      if (!P.on || source !== r.webgl.gl.canvas) return draw.call(this, source, ...args);
      const t = performance.now();
      draw.call(this, source, ...args);
      P.cur.present = (P.cur.present || 0) + performance.now() - t;
      P.calls.present = (P.calls.present || 0) + 1;
    };
  };
});

console.log('warming up for 20 s at top speed so that traffic builds...');
await page.waitForTimeout(20_000);

const views: Record<string, unknown> = {};
const measure = async (key: string, label: string, o: { zoom: string | number; night: number; overlay?: string }) => {
  await setView(page, o);
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const P = (window as any).__p; P.frames.length = 0; P.on = true; });
  await page.waitForTimeout(4000);
  const s: any = await page.evaluate(() => { (window as any).__p.on = false; return (window as any).__stats(); });
  await page.evaluate(() => (window as any).__countOn());
  await page.waitForTimeout(1000);
  s.calls = await page.evaluate(() => (window as any).__countOff());
  views[key] = s;
  if (RENDERER === 'webgl2' && (!s.frames || s.batched !== s.frames)) {
    errors.push(`${key}: only ${s.batched}/${s.frames} frames had one WebGL2 batch`);
  }
  const batches = RENDERER === 'webgl2' ? `  atlas ${s.memory.atlasImageMiB}/${s.memory.atlasReservedMiB} MiB reserved  batched ${s.batched}/${s.frames}` : '';
  console.log(`${label.padEnd(34)} ${String(s.fps).padStart(5)} fps  mean ${String(s.meanMs).padStart(6)} ms  p95 ${String(s.p95).padStart(6)}  script ${String(s.jsMean).padStart(6)} ms  drawImage ${s.calls.drawImage ?? 0}/frame  images ${s.memory.groundMiB}+${s.memory.spriteMiB} MiB${batches}`);
};
await measure('default-day', 'default zoom, day', { zoom: 'default', night: 0 });
await measure('default-dusk', 'default zoom, dusk', { zoom: 'default', night: 0.5 });
await measure('default-night', 'default zoom, night', { zoom: 'default', night: 1 });
await measure('default-traffic', 'default zoom, traffic data view', { zoom: 'default', night: 0, overlay: 'traffic' });
await measure('close-day', 'zoomed in (tile 100 px), day', { zoom: 100, night: 0 });
await measure('close-dusk', 'zoomed in (tile 100 px), dusk', { zoom: 100, night: 0.5 });
await measure('whole-day', 'whole map, day', { zoom: 'fit', night: 0 });
await measure('whole-dusk', 'whole map, dusk', { zoom: 'fit', night: 0.5 });
await measure('whole-night', 'whole map, night', { zoom: 'fit', night: 1 });

// Hitches: the frames just after an action.
await page.evaluate(() => (window as any).__p.trace());
const hitches: Record<string, unknown> = {};
const hitch = async (key: string, label: string, o: { zoom: string | number; night: number }, action: () => unknown, settle = 2500) => {
  await setView(page, o);
  await page.waitForTimeout(settle);
  await page.evaluate(() => { const P = (window as any).__p; P.frames.length = 0; P.calls = {}; P.on = true; });
  await page.evaluate(action);
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => {
    const P = (window as any).__p; P.on = false; P.pan = 0;
    const F = P.frames, iv: number[] = [];
    if (F.length < 2) throw new Error('Not enough frames to measure an action');
    for (let i = 1; i < F.length; i++) iv.push(+(F[i].now - F[i - 1].now).toFixed(1));
    const js = F.map((f: any) => +f.js.toFixed(1));
    const slow = F.reduce((m: any, f: any) => (f.js > m.js ? f : m), F[0]);
    const parts: Record<string, number> = {};
    for (const k in slow.parts) parts[k] = +slow.parts[k].toFixed(1);
    return { worstInterval: Math.max(...iv), over33: iv.filter((v) => v > 33).length, frames: F.length, calls: P.calls,
      batched: F.filter((f: { batches: number }) => f.batches === 1).length, maxJs: Math.max(...js), slowestParts: parts };
  });
  hitches[key] = s;
  const batches = RENDERER === 'webgl2' ? ` batched ${s.batched}/${s.frames}` : '';
  console.log(`hitch: ${label.padEnd(27)} worst frame ${String(s.worstInterval).padStart(6)} ms, ${s.over33} of ${s.frames} frames over 33 ms, longest script ${s.maxJs} ms${batches} ${JSON.stringify(s.slowestParts)}`);
};
await hitch('rotate-default', 'turn after cache expiry', { zoom: 'default', night: 0 }, () => { (window as any).tilebury.rotate(1); }, 8000);
await hitch('rotate-whole', 'turn the view, whole map', { zoom: 'fit', night: 0 }, () => { (window as any).tilebury.rotate(1); });
await hitch('place-house', 'place a house', { zoom: 'default', night: 0 }, () => {
  const g = (window as any).tilebury, w = g.world, n = w.n;
  for (let y = n >> 2; y < n; y++) for (let x = n >> 2; x < n; x++) {
    if (w.canPlace(1, x, y, 1) === null && w.hasRoadAccess({ x, y, size: 1 })) {
      g.renderer.centerOn(x, y);
      if (!g.town.commit({ tool: 'house', sx: x, sy: y, ex: x, ey: y })) throw new Error('House placement failed');
      return;
    }
  }
  throw new Error('No accessible house site in the benchmark city');
});
await hitch('zoom-in', 'zoom in 1.6x (animated)', { zoom: 'default', night: 0 }, () => { const r = (window as any).tilebury.renderer; r.zoomBy(1.6, r.w / 2, r.h / 2); });
await hitch('zoom-out', 'zoom out to the whole map', { zoom: 'default', night: 0 }, () => {
  const r = (window as any).tilebury.renderer;
  r.zoomBy(r.fitZoom() / r.zoom, r.w / 2, r.h / 2);
});
await hitch('dusk', 'dusk starts at top speed', { zoom: 'default', night: 0 }, () => {
  const g = (window as any).tilebury;
  g.timeOfDay = 0.72;
  delete g.nightFactor;  // remove setView's override and use the game's clock
});
await hitch('pan', 'pan 8 px a frame', { zoom: 'default', night: 0 }, () => { (window as any).__p.pan = 8; });

// Simulation and save costs, timed directly.
const costs = await page.evaluate((saveKey) => {
  const g = (window as any).tilebury;
  let t0 = performance.now();
  for (let i = 0; i < 100; i++) g.sim.step();
  const step = (performance.now() - t0) / 100;
  t0 = performance.now();
  for (let i = 0; i < 20; i++) g.sim.recompute();
  const recompute = (performance.now() - t0) / 20;
  t0 = performance.now();
  g.saveGame();
  const save = performance.now() - t0;
  const saveChars = (localStorage.getItem(saveKey) || '').length;
  t0 = performance.now();
  if (!g.town.undo()) throw new Error('No house to undo');
  const undo = performance.now() - t0;
  return {
    simStepMs: +step.toFixed(3), recomputeMs: +recompute.toFixed(3), saveMs: +save.toFixed(2), saveKB: +(saveChars / 1024).toFixed(0),
    undoMs: +undo.toFixed(2), heapMB: (performance as any).memory ? +((performance as any).memory.usedJSHeapSize / 1e6).toFixed(0) : -1,
  };
}, SAVE_KEY);
console.log('costs', JSON.stringify(costs));

const gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return gl ? String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'none';
});
const result = {
  label: LABEL, started, date: new Date().toISOString(), commit, size: SIZE, city, renderer: RENDERER,
  machine: { cpu: cpus()[0]?.model ?? 'unknown', gpu, browser: browser.version(), viewport: VIEW },
  views, hitches, costs, errors,
};
await mkdir(join(REPO, 'bench', 'results'), { recursive: true });
const file = join(REPO, 'bench', 'results', `${result.date.slice(0, 19).replace(/[:T]/g, '-')}-${SIZE}-${LABEL}.json`);
await writeFile(file, JSON.stringify(result, null, 2) + '\n');
console.log(`errors: ${errors.length ? errors.join(' | ') : 'none'}`);
if (errors.length) process.exitCode = 1;
console.log(`written to ${file}`);
await browser.close();
await site.close();
