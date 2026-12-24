import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { installProfiler } from '../../bench/profile-page.ts';
import { BT, HEIGHT_STEP, LAND_Z, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, vehicleLook, viewKey } from '../../src/core/look.ts';
import type { Town } from '../../src/core/town.ts';
import type { BuildingAppearance } from '../../src/view/appearance.ts';
import type { BuildingTreatment } from '../../src/view/building-art.ts';
import type { FrameList } from '../../src/view/frame.ts';
import type { Renderer } from '../../src/view/render.js';
import { IMAGES_PER_FRAME } from '../../src/view/sprite-atlas.ts';
import { marketStreet } from '../fast/lib/towns.ts';
import { launch, openGame, SAVE_KEY } from './lib/browser.ts';
import { PICTURE_TOLERANCE } from './lib/characterize.ts';
import { diffPngs, installHarness } from './lib/page-lib.ts';
import { serveGame } from './lib/server.ts';

function noWebGL(): void {
  const w = window as any;
  w.__requests = 0;
  const proto = HTMLCanvasElement.prototype;
  proto.getContext = new Proxy(proto.getContext, {
    apply(get, canvas, args) {
      if (args[0] === 'webgl2') { w.__requests++; return null; }
      return Reflect.apply(get, canvas, args);
    },
  });
}

test('Canvas skips context creation when requested and draws if WebGL2 is unavailable', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    for (const query of ['', '?renderer=webgl2', '?renderer=canvas']) {
      const context = await browser.newContext();
      const { page, errors } = await openGame(context, site.url + query, 2001, [noWebGL]);
      const result = await page.evaluate(() => {
        const w = window as any, r = w.tilebury.renderer;
        r.render(0);
        return { requests: w.__requests, count: r.frameList.count, drawn: r.backend.drawn };
      });
      assert.equal(result.requests, query === '?renderer=canvas' ? 0 : 1);
      assert.ok(result.count > 0);
      assert.equal(result.drawn, result.count);
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});

// Count actual GPU submissions so two Canvas frames can't pass the comparison. The page's clock is
// paused, but a frame's budget for painting pictures is mostly time (sprite-atlas.ts). A test that
// depends on it gives each picture some milliseconds.
function monitorGL(): void {
  const stats = { calls: 0, instances: 0, uploads: 0, tiles: 0, software: false, checkDraw: true, ms: 0 };
  (window as any).__gl = stats;
  const now = performance.now.bind(performance);
  let painting = 0;
  performance.now = () => now() + painting;
  const proto = WebGL2RenderingContext.prototype, draw = proto.drawArraysInstanced;
  let identified = false;
  proto.drawArraysInstanced = function (mode, first, count, n) {
    if (!identified) {
      const ext = this.getExtension('WEBGL_debug_renderer_info');
      stats.software = !!ext && String(this.getParameter(ext.UNMASKED_RENDERER_WEBGL)).includes('SwiftShader');
      identified = true;
    }
    stats.calls++; stats.instances += n;
    draw.call(this, mode, first, count, n);
    if (!stats.checkDraw) return;
    const error = this.getError();
    if (error) throw new Error(`WebGL error ${error}`);
  };
  proto.texSubImage3D = new Proxy(proto.texSubImage3D, {
    apply(send, gl, args) { stats.uploads++; painting += stats.ms; return Reflect.apply(send, gl, args); },
  });
  proto.texSubImage2D = new Proxy(proto.texSubImage2D, {
    apply(send, gl, args) { stats.tiles++; return Reflect.apply(send, gl, args); },
  });
}

// Draw both pictures in one page without advancing the clock.
function compareSprites({ ground, step, offices, light, cars, dark }: {
  ground: number; step: number; offices: number[]; light: number; cars: number[]; dark: number;
}) {
  const w = window as any, g = w.tilebury, r = g.renderer, stats = w.__gl;
  if (!r.webgl) throw new Error('WebGL2 sprites were requested but did not initialize');
  const backend = r.webgl;
  w.__harness.start();
  const { site: [x, y] } = w.__harness.sandboxTown();
  g.setSpeed(0);
  g.particles.clear();
  const stadium = [...g.world.buildings.values()].find((b) => b.size === 4);
  for (const b of g.world.buildings.values()) {
    b.born = g.clock - (b === stadium ? 0.07 : 1);
    b.occ = b.id % 2;  // both lit and unlit variants
  }
  const cx = stadium.x + 2, cy = stadium.y + 2, z = ground + stadium.base * step;
  const car = { kind: 'fire', color: 0, siren: true, dir: 2, x: stadium.x - 0.5, y: stadium.y - 0.5, z, alpha: 0.55 };
  g.cars.list.push(car);
  g.particles.add('smoke', cx, cy, z + 1.8, 0, 0, 0, 0.3, 0, 0.6, 1, stadium);
  g.setTool('house');
  g.setHover({ x: x + 15.5, y: y + 16.5 }, null);

  const copy = document.createElement('canvas');
  const width = copy.width = r.canvas.width, height = copy.height = r.canvas.height;
  const ctx = copy.getContext('2d', { willReadFrequently: true })!;
  const pixels = () => {
    ctx.drawImage(r.canvas, 0, 0);
    return ctx.getImageData(0, 0, width, height).data;
  };
  function render() {
    stats.calls = stats.instances = stats.uploads = stats.tiles = 0;
    r.render(0);
  }
  function compare(expected: Uint8ClampedArray, got: Uint8ClampedArray, blends = 0) {
    // Software Canvas truncates where SwiftShader rounds. Account for at
    // most a byte per additional full-image blend, not for missing pixels.
    const rounding = stats.software ? blends : 0;
    let peak = 0, total = 0, outliers = 0, excess = 0;
    for (let i = 0; i < expected.length; i += 4) {
      const delta = Math.max(Math.abs(got[i] - expected[i]), Math.abs(got[i + 1] - expected[i + 1]), Math.abs(got[i + 2] - expected[i + 2]));
      total += delta;
      peak = Math.max(peak, delta);
      excess += Math.max(0, delta - rounding);
      if (delta > 8) {
        // Software Canvas and WebGL filter differently at a subpixel edge.
        // Estimate its contrast from the reference, not the image under test.
        let contrast = 0;
        for (const step of [-4, 4, -4 * width, 4 * width]) {
          if (i + step < 0 || i + step >= expected.length) continue;
          if ((step === 4 && (i + 4) % (4 * width) === 0) || (step === -4 && i % (4 * width) === 0)) continue;
          for (let c = i; c < i + 3; c++) contrast = Math.max(contrast, Math.abs(expected[c] - expected[c + step]));
        }
        if (delta > 8 + contrast / 8) outliers++;
      }
    }
    return { peak, outliers, mean: total / (width * height), excess: excess / (width * height), rounding };
  }
  const views = [];
  let tileUploads = 0;
  function pair(name: string, night: number) {
    g.nightFactor = () => night;
    // Allow both the ground tiles and the next lighting state to finish.
    let warm = 0, peakUploads = 0, totalUploads = 0, prepaint = 0;
    do {
      render();
      tileUploads += stats.tiles;
      peakUploads = Math.max(peakUploads, stats.uploads);
      totalUploads += stats.uploads;
      if (stats.calls && stats.uploads) prepaint++;
      if (++warm > 64) throw new Error(`${name}: GPU batch never became ready`);
    } while (warm < 8 || !stats.calls || stats.uploads);
    r.webgl = null;
    render();
    const expected = pixels();
    r.webgl = backend;
    render();
    const blends = (Math.sin(Math.PI * night) > 0.02 ? 2 : 0) + Number(!r.hideOverlays && g.overlay !== 'none');
    return { name, calls: stats.calls, instances: stats.instances, uploads: stats.uploads, tiles: stats.tiles,
      peakUploads, totalUploads, prepaint, ...compare(expected, pixels(), blends) };
  }
  for (let rot = 0; rot < 4; rot++) {
    r.rot = rot;
    r.centerOn(x + 17, y + 13);
    r.setZoomNow(27.75);
    views.push(pair(`day ${rot}`, 0), pair(`dusk ${rot}`, 0.5), pair(`night ${rot}`, 1));
  }
  g.settings.grid = true;
  g.setOverlay('crime');
  g.setTool('road');
  g.beginDrag({ x: x + 3, y: y + 2 });
  g.updateDrag({ x: x + 16, y: y + 16 });
  views.push(pair('road, blocked tiles and crime', 0));
  g.setOverlay('fire');
  g.setTool('house');
  g.beginDrag({ x: x + 4, y: y + 4 });
  g.updateDrag({ x: x + 9, y: y + 8 });
  views.push(pair('area preview and fire cover', 1));
  const covered = pixels();
  g.setOverlay('none');
  render();
  const missingOverlay = compare(covered, pixels(), 1);
  views.push(pair('area preview', 1));
  g.setTool('inspect');
  g.settings.grid = false;
  g.selectedId = stadium.id;
  stadium.fire = 1;
  views.push(pair('selected stadium and fire warning', 0.5));
  const tinted = pixels(), layers = backend.batch.layers, tint = layers.tint;
  layers.tint = () => {};
  render();
  const missingTint = compare(tinted, pixels(), 2);
  layers.tint = tint;
  stadium.fire = 0;
  g.selectedId = 0;
  g.setTool('house');
  r.rot = 2;  // face the intersection so the stadium cannot hide the fire engine
  r.centerOn(cx, cy);
  r.setZoomNow(68.5);
  g.particles.add('flame', cx, cy, z + 1.5, 0, 0, 0, 0.32, 0, 0.9, 1, stadium);
  views.push(pair('fire at dusk', 0.4));
  const intact = pixels();
  car.alpha = 0;
  render();
  const missingCar = compare(intact, pixels(), 2);
  car.alpha = 0.55;
  views.push(pair('night cutoff', 0.999));
  r.rot = 3;
  r.setZoomNow(145);
  r.centerOn(x + 18, y + 9);
  views.push(pair('closest bucket', 0.5));

  // At this zoom a page holds three office sprites. Sixteen day images
  // fit; six day/night pairs can recycle slots; 32 force a failed repack.
  g.particles.clear();
  r.hideOverlays = true;
  const mid = g.world.n / 2;
  r.centerOn(mid, mid, 0);
  let count = offices.length, moving = -1;
  r.scene.emit = (_: unknown, __: unknown, list: FrameList) => {
    for (let i = 0; i < count; i++) {
      const dx = (i - count / 2) * 0.22;
      list.sprite(offices[i], light, mid + dx, mid - dx, 0, i, 1, 0.32);
    }
    // Both cars are on the visible diagonal, but only one is on screen.
    if (moving >= 0) {
      list.sprite(cars[moving], dark, mid, mid, 0, count, 1);
      list.sprite(cars[1 - moving], dark, mid + 12, mid - 12, 0, count, 1);
    }
  };
  views.push(pair('packed', 0));
  count = 6;
  const recycled = pair('recycled addresses', 0.5);
  views.push(recycled);
  count = offices.length;
  moving = 0;
  r.webgl = null;
  render();
  const expected = pixels();
  r.webgl = backend;
  render();
  const overBudget = { calls: stats.calls, paints: 0, ...compare(expected, pixels()) };
  const get = r.sprites.get;
  r.sprites.get = function (key: number, bucket: number) {
    if (!this.byBucket.get(bucket)?.map.has(key)) overBudget.paints++;
    return get.call(this, key, bucket);
  };
  for (let i = 0; i < 6; i++) {
    moving = 1 - moving;
    render();
    overBudget.calls += stats.calls;
  }
  r.sprites.get = get;
  moving = -1;
  count = 4;
  views.push(pair('after pressure', 0));
  g.nightFactor = () => 0.5;
  render();
  return { views, tileUploads, missingCar, missingTint, missingOverlay, overBudget, recycled, firstDuskCalls: stats.calls };
}

test('the default WebGL2 draw matches Canvas on the same frames, including dusk and fire', async (t) => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 864, height: 600 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url, 2001, [installHarness, monitorGL]);
    const offices = Array.from({ length: 16 }, (_, i) => viewKey(buildingLook({ type: BT.OFFICE, variant: i % 4 }), i >> 2));
    const cars = [0, 1].map(i => viewKey(vehicleLook('car', i, false, 0), 0));
    const { views, tileUploads, missingCar, missingTint, missingOverlay, overBudget, recycled, firstDuskCalls } = await page.evaluate(compareSprites,
      { ground: LAND_Z, step: HEIGHT_STEP, offices, light: LIGHT_LIT, cars, dark: LIGHT_DARK });
    const matches = (v: typeof missingCar) =>
      v.peak <= PICTURE_TOLERANCE.delta && v.outliers <= PICTURE_TOLERANCE.pixels &&
      v.mean < Math.max(0.5, v.rounding) && v.excess < 0.5;
    t.diagnostic(`${views.length} pairs, peak channel difference ${Math.max(...views.map(v => v.peak))}, ` +
      `worst mean ${Math.max(...views.map(v => v.mean)).toFixed(3)}, most outliers ${Math.max(...views.map(v => v.outliers))}`);
    assert.deepEqual(errors, []);
    for (const v of views) if (!matches(v)) t.diagnostic(JSON.stringify(v));
    assert.ok(!matches(missingCar), `missed a missing fading vehicle: ${JSON.stringify(missingCar)}`);
    assert.ok(!matches(missingTint), `missed the dusk tint: ${JSON.stringify(missingTint)}`);
    assert.ok(!matches(missingOverlay), `missed the data view: ${JSON.stringify(missingOverlay)}`);
    assert.equal(overBudget.calls, 0, 'oversized scene uses Canvas, not a partial batch');
    assert.ok(matches(overBudget), JSON.stringify(overBudget));
    assert.equal(overBudget.paints, 0, 'traffic on a full atlas must not evict cached fallback images');
    assert.ok(recycled.totalUploads > 0 && recycled.totalUploads <= 6, 'only the new night images need uploading');
    assert.equal(firstDuskCalls, 1, 'repacked images are prepainted for the next dusk');
    assert.ok(views[0].prepaint > 1, 'painting the next lighting state spans multiple frames');
    assert.ok(tileUploads > 0, 'ground images were actually uploaded');
    for (const v of views) {
      assert.equal(v.calls, 1, v.name);
      assert.ok(v.instances > 1, v.name);
      assert.ok(v.peakUploads <= IMAGES_PER_FRAME, `${v.name}: exceeded the per-frame upload budget`);
      assert.equal(v.uploads, 0, `${v.name}: static sprites uploaded twice`);
      assert.equal(v.tiles, 0, `${v.name}: unchanged ground re-uploaded`);
      assert.ok(matches(v), JSON.stringify(v));
    }
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('an idle view keeps its paint cache and batches a turn and a zoom reversal', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 864, height: 600 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness, monitorGL]);
    const resume = await page.evaluateHandle(() => {
      const w = window as any, g = w.tilebury, r = g.renderer, stats = w.__gl;
      w.__harness.start();
      const { site: [x, y] } = w.__harness.sandboxTown();
      g.frame = () => {};  // only advance the cache clock
      g.particles.clear();
      g.nightFactor = () => 0;
      for (const b of g.world.buildings.values()) b.born = -1;
      r.setZoomNow(27.75);
      r.centerOn(x + 17, y + 13);
      let paints = 0;
      const get = r.sprites.get;
      r.sprites.get = function (key: number, bucket: number) {
        if (!this.byBucket.get(bucket)?.map.has(key)) paints++;
        return get.call(this, key, bucket);
      };
      function frame() {
        paints = stats.calls = stats.uploads = 0;
        r.render(0);
        return { paints, draws: stats.calls, uploads: stats.uploads };
      }
      function settle() {
        for (let i = 0; i < 64; i++) {
          const f = frame();
          if (f.draws && !f.uploads) return;
        }
        throw new Error('The sprite array did not settle');
      }
      settle();
      const bucket = r.backend.bucket;
      return () => {
        frame();
        const retained = r.sprites.byBucket.has(bucket);
        r.rot = 1;
        r.centerOn(x + 17, y + 13);
        const turn = frame();
        settle();
        // Pictures that take 5 ms each get their usual few milliseconds between them, no more.
        stats.ms = 5;
        r.rot = 3;
        r.centerOn(x + 3, y + 3);
        const slow = frame();
        stats.ms = 0;
        r.rot = 1;
        r.centerOn(x + 17, y + 13);
        settle();
        r.setZoomNow(39);
        const zoom = frame();
        r.setZoomNow(27.75);
        const back = frame();
        r.setZoomNow(39);
        settle();
        r.setZoomNow(27.75);
        const swappedBack = frame();
        settle();
        const sizes = new Set<number>();
        const create = r.newTileSet;
        r.newTileSet = function (...args: unknown[]) {
          const set = create.apply(this, args);
          sizes.add(set.T);
          return set;
        };
        r.zoomBy(1.6, r.w / 2, r.h / 2);
        for (let i = 0; r.zoom !== r.targetZoom && i < 45; i++) r.render(0.016);
        const wheel = [...sizes], destination = r.zoom;
        sizes.clear();
        for (let i = 0; i < 6; i++) {
          r.zoomAtNow(0.96, r.w / 2, r.h / 2);
          frame();
        }
        frame();
        return { retained, turn, slow, zoom, back, swappedBack, wheel, destination,
          pinch: [...sizes], final: r.zoom };
      };
    });

    await page.clock.fastForward(8000);
    const result = await resume.evaluate(run => run());
    assert.ok(result.retained, 'active cache survived the idle interval');
    for (const f of [result.turn, result.zoom, result.back, result.swappedBack]) {
      assert.equal(f.draws, 1, JSON.stringify(result));
      assert.ok(f.paints <= IMAGES_PER_FRAME, JSON.stringify(result));
    }
    assert.ok(result.slow.uploads > 0 && result.slow.uploads <= 4, `a slow picture holds up one frame, not a hundred: ${JSON.stringify(result.slow)}`);
    assert.ok(result.zoom.uploads > 0, 'warming a different size');
    assert.equal(result.back.uploads, 0, 'zoom reversal reused the ready array');
    assert.equal(result.swappedBack.uploads, 0, 'returning after the swap reused the spare array');
    assert.deepEqual(result.wheel, [result.destination], 'only rasterize the destination of an animated zoom');
    assert.deepEqual(result.pinch, [result.final], 'do not rebuild the ground on every pinch input');
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('a lost context never presents a partial frame, then restores the edited town and its textures', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 640, height: 420 } });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness, monitorGL]);
    const resume = await page.evaluateHandle(async () => {
      const w = window as any, g = w.tilebury, r = g.renderer, scene = r.webgl, stats = w.__gl;
      const gl: WebGL2RenderingContext = scene.gl, surface = gl.canvas as HTMLCanvasElement;
      const lose = gl.getExtension('WEBGL_lose_context');
      if (!lose) throw new Error('WEBGL_lose_context is required for the recovery test');
      w.__harness.start();
      const { site: [x, y] } = w.__harness.sandboxTown();
      g.setSpeed(0);
      g.particles.clear();
      g.nightFactor = () => 0.5;
      g.setOverlay('traffic');
      g.setTool('house');
      g.setHover({ x: x + 15.5, y: y + 16.5 }, null);
      r.centerOn(x + 17, y + 13);
      r.setZoomNow(23);
      const ops: string[] = [];
      for (const name of ['drawImage', 'fill', 'fillRect', 'stroke']) {
        const f = r.ctx[name];
        r.ctx[name] = function (...args: unknown[]) {
          ops.push(args[0] === surface ? 'present' : name);
          return f.apply(this, args);
        };
      }
      const once = (name: string) => new Promise<Event>((resolve, reject) => {
        surface.addEventListener(name, resolve, { once: true });
        AbortSignal.timeout(10_000).onabort = () => reject(new Error(`Missing ${name}: ${gl.getError()}`));
      });
      function render() {
        ops.length = 0;
        stats.calls = stats.tiles = stats.uploads = 0;
        r.render(0);
      }
      function warm() {
        let tiles = 0, uploads = 0;
        for (let i = 0; i < 64; i++) {
          render();
          tiles += stats.tiles;
          uploads += stats.uploads;
          if (stats.calls === 1 && !stats.uploads && !stats.tiles) return { tiles, uploads, ops: ops.slice() };
        }
        throw new Error('WebGL did not return to a warm frame');
      }
      const ready = warm();
      const original = gl.drawArraysInstanced;
      const lost = once('webglcontextlost');
      gl.drawArraysInstanced = function (...args) {
        original.apply(this, args);
        lose.loseContext(); // after submission but before presentation
      };
      render();
      gl.drawArraysInstanced = original;
      const fallback = ops.includes('fillRect') && !ops.includes('present') && r.backend.drawn === r.frameList.count;
      const preserved = r.canvas.toDataURL();
      const canceled = (await lost).defaultPrevented;
      r.webgl = null;
      render();
      const matches = preserved === r.canvas.toDataURL();
      r.webgl = scene;
      g.world.addRoad(x + 15, y + 16);
      g.afterChange();
      r.rotate(1);
      r.setZoomNow(32);
      g.setOverlay('crime');
      render();
      const changed = !stats.calls && ops.includes('drawImage') && r.canvas.toDataURL() !== preserved;
      // restoreContext is only legal after the lost event has returned.
      return async () => {
        const restored = once('webglcontextrestored');
        lose.restoreContext();
        await restored;
        return { ready, fallback, canceled, matches, changed, resumed: warm() };
      };
    });
    const outcome = await resume.evaluate(run => run());
    assert.deepEqual(errors, []);
    assert.ok(outcome.canceled && outcome.fallback && outcome.matches && outcome.changed, JSON.stringify(outcome));
    for (const f of [outcome.ready, outcome.resumed]) {
      assert.deepEqual(f.ops, ['present'], 'the only visible Canvas operation should be the completed GL frame');
      assert.ok(f.tiles > 0 && f.uploads > 0, 'both terrain and sprites must be uploaded into the new context');
    }
    const [download, capture] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(() => {
        const w = window as any, g = w.tilebury, r = g.renderer;
        g.settings.grid = true;
        r.render(0);
        const decorated = r.canvas.toDataURL();
        w.__gl.calls = 0;
        g.screenshot();
        const calls = w.__gl.calls, saved = r.canvas.toDataURL();
        r.render(0);
        const returned = r.canvas.toDataURL() === decorated;
        g.settings.grid = false;
        g.setOverlay('none');
        g.setTool('inspect');
        r.drawStatusIcons = () => {};
        r.render(0);
        return { calls, returned, hidden: decorated !== saved && !r.hideOverlays, expected: r.canvas.toDataURL().split(',')[1] };
      }),
    ]);
    assert.equal(capture.calls, 1, 'the screenshot used WebGL');
    assert.ok(capture.returned && capture.hidden, 'grid, overlay, preview and icons only disappear for the screenshot');
    const png: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) png.push(chunk);
    const diff = await page.evaluate(diffPngs, [capture.expected, Buffer.concat(png).toString('base64')] as [string, string]);
    assert.equal(diff.pixels, 0, JSON.stringify(diff));
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

// One sprite on the paused clock. Verify attribution, not real-time performance.
test('frame diagnostics distinguish upload queues, first use and GPU completion without counting their own polls', async () => {
  type GameWindow = typeof window & {
    tilebury: { setSpeed(speed: number): void; nightFactor(): number; renderer: Renderer; world: { n: number } };
    __gl: { checkDraw: boolean; waits: number };
  };
  const site = await serveGame(), browser = await launch();
  try {
    for (const detailed of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 480, height: 320 } });
      const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [monitorGL]);
      await page.evaluate(({ keys, light }) => {
        const g = (window as GameWindow).tilebury, r = g.renderer, mid = g.world.n / 2;
        g.setSpeed(0);
        g.nightFactor = () => 0;
        r.setZoomNow(24);
        r.centerOn(mid, mid);
        r.scene.emit = (_: unknown, __: unknown, list: FrameList) => list.sprite(keys[r.rot], light, mid, mid, 0, 0, 1);
        // Simulate one missed poll. Only the profiler captures this stub.
        const gl = r.webgl!.gl;
        let first = true;
        gl.clientWaitSync = (_, flags, timeout) => {
          if (flags || timeout) throw new Error('blocking fence poll');
          if (first) { first = false; return gl.TIMEOUT_EXPIRED; }
          return gl.CONDITION_SATISFIED;
        };
      }, { keys: [0, 1, 2, 3].map(rot => viewKey(buildingLook({ type: BT.HOUSE, variant: 0 }), rot)), light: LIGHT_LIT });
      const profiler = await page.evaluateHandle(installProfiler, detailed);
      await page.evaluate(() => {
        const w = window as GameWindow, gl = w.tilebury.renderer.webgl!.gl;
        w.__gl.waits = 0;
        gl.clientWaitSync = function (...args) {
          w.__gl.waits++;
          return WebGL2RenderingContext.prototype.clientWaitSync.apply(this, args);
        };
      });
      await profiler.evaluate(p => p.startView());
      await page.clock.runFor(48);
      const view = await profiler.evaluate(p => p.stats());
      assert.equal(view.meanMs, 16);
      assert.ok(view.batched > 0 && view.batched === view.frames);
      assert.ok(view.memory.groundMiB > 0 && view.memory.atlasReservedMiB >= view.memory.atlasImageMiB);
      await profiler.evaluate(p => p.countOn());
      await page.clock.runFor(32);
      assert.equal((await profiler.evaluate(p => p.countOff())).drawImage, 1);

      await page.evaluate(() => {
        const stats = (window as GameWindow).__gl;
        stats.waits = 0;
        stats.checkDraw = false;
      });
      await profiler.evaluate(p => p.trace());
      await profiler.evaluate(p => p.startHitch('zoom-in'));
      await page.clock.runFor(96);
      const zoom = await profiler.evaluate(p => p.finishHitch());
      assert.equal(zoom.worstInterval, 16);
      assert.equal(zoom.maxJs, 0);
      assert.equal(zoom.batched, zoom.frames);
      assert.equal(zoom.calls.clientWaitSync ?? 0, await page.evaluate(() => (window as GameWindow).__gl.waits));
      assert.ok(zoom.calls.texSubImage3D > 0 && zoom.calls.texStorage3D > 0);
      assert.equal(!!zoom.diagnostics, detailed);
      if (zoom.diagnostics) {
        const { timeline, after } = zoom.diagnostics;
        assert.equal(timeline.length, zoom.frames);
        assert.ok(timeline.every(f => f.renderer === 'webgl2' && f.draws === 1));
        assert.equal(timeline[0].completion?.observedAfterFrames, 2);
        assert.equal(timeline[0].completion?.observedAfterMs, 32);
        assert.equal(timeline.at(-1)?.completion?.status, 'pending');
        const events = timeline.flatMap(f => f.events);
        const uploads = events.filter(e => 'sprite' in e);
        const allocations = events.filter(e => 'reservedBytes' in e).filter(e => e.op === 'texStorage3D');
        assert.equal(uploads.length, zoom.calls.texSubImage3D);
        assert.equal(allocations.length, zoom.calls.texStorage3D);
        assert.deepEqual(new Set(uploads.map(u => u.sprite?.queue)), new Set(['required', 'next-light', 'turn']));
        assert.ok(uploads.every(u => u.sprite?.target === 'destination'));
        assert.deepEqual(uploads.map(u => u.firstAfterStorage), uploads.map((_, i) => i === 0));
        assert.ok('textures' in after && after.textures.active && after.textures.spare);
        assert.equal(after.textures.active.bucket, uploads[0].sprite?.bucket);
        assert.equal(allocations[0].reservedBytes, after.textures.active.reservedBytes);
        const reserved = after.textures.active.reservedBytes + after.textures.spare.reservedBytes;
        assert.equal(+(reserved / 1048576).toFixed(1), after.atlasReservedMiB);

        await page.evaluate(() => { (window as GameWindow).tilebury.nightFactor = () => 0.5; });
        await profiler.evaluate(p => p.startHitch('rotate-default'));
        await page.clock.runFor(48);
        const turn = await profiler.evaluate(p => p.finishHitch());
        assert.ok(turn.diagnostics);
        const work = turn.diagnostics.timeline.flatMap(f => f.events);
        const paints = work.filter(e => 'light' in e);
        assert.equal(paints.length, turn.calls.renderTile);
        assert.deepEqual(new Set(paints.filter(p => p.upperPixels).map(p => p.light)), new Set(['day', 'night']));
        assert.ok(work.some(e => 'source' in e && e.source === 'drawGround'));
        assert.ok(work.some(e => 'sprite' in e && e.sprite?.target === 'active' && e.firstAfterStorage === false));
        assert.equal(turn.diagnostics.timeline[0].completion?.observedAfterFrames, 1);
      }
      assert.equal(await page.evaluate(() => (window as GameWindow).tilebury.renderer.webgl!.gl.getError()), 0);
      assert.deepEqual(errors, []);
      await context.close();
    }
    const canvas = await browser.newContext({ viewport: { width: 480, height: 320 } });
    const { page, errors } = await openGame(canvas, site.url + '?renderer=canvas', 2001, [noWebGL]);
    const profiler = await page.evaluateHandle(installProfiler, true);
    await profiler.evaluate(p => { p.trace(); p.startHitch('pan'); });
    await page.clock.runFor(48);
    const pan = await profiler.evaluate(p => p.finishHitch());
    assert.ok(pan.diagnostics && pan.diagnostics.timeline.every(f => f.renderer === 'canvas' && f.completion === null));
    assert.equal(pan.batched, 0);
    assert.equal(await page.evaluate(() => Reflect.get(window, '__requests')), 0);
    assert.deepEqual(errors, []);
    await canvas.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('dusk and placement reuse checked ground storage without synchronizing after tile uploads', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness, monitorGL]);
    const run = await page.evaluateHandle(() => {
      const w = window as any, g = w.tilebury, r = g.renderer, stats = w.__gl;
      w.__harness.start();
      const { site: [x, y] } = w.__harness.sandboxTown();
      g.setSpeed(0);
      g.particles.clear();
      r.setZoomNow(29);
      r.centerOn(x + 8, y + 5);
      g.nightFactor = () => 0;
      stats.ms = 0.4; // Paint as many pictures ahead as a frame has time for, not all of them at once.
      for (let i = 0; i < 48; i++) r.render(0);
      // Don't let the monitor drain the GPU queue between frames. Check
      // for outstanding errors once, after the last edit, instead.
      stats.checkDraw = false;
      const gl: WebGL2RenderingContext = r.webgl.gl;
      const getError = gl.getError, storage = gl.texStorage2D;
      let checks = 0, lateChecks = 0, allocations = 0;
      gl.getError = function () {
        checks++;
        if (stats.tiles) lateChecks++;
        return getError.call(this);
      };
      gl.texStorage2D = function (...args) {
        allocations++;
        return storage.apply(this, args);
      };
      return (step: 'day' | 'dusk' | 'edit') => {
        if (step !== 'dusk') {
          const sx = x + 6, sy = y + (step === 'day' ? 13 : 5);
          if (step === 'day') r.centerOn(sx, sy);
          if (!g.town.commit({ tool: 'house', sx, sy, ex: sx, ey: sy })) throw new Error('house not placed');
        }
        g.nightFactor = () => step === 'day' ? 0 : 0.5;
        stats.calls = stats.tiles = lateChecks = 0;
        r.render(0);
        return { draws: stats.calls, tiles: stats.tiles, checks, lateChecks, allocations,
          error: step === 'edit' ? getError.call(gl) : gl.NO_ERROR };
      };
    });
    const day = await run.evaluate(render => render('day'));
    assert.ok(day.tiles > 0 && day.draws === 1 && !day.lateChecks, JSON.stringify(day));
    let uploads = 0;
    for (let i = 0; i < 20; i++) {
      await setTimeout(16); // A real frame's wait. Without it, the page outruns the GPU.
      const frame = await run.evaluate(render => render('dusk'));
      assert.equal(frame.draws, 1, 'dusk must not fall back to Canvas');
      assert.equal(frame.lateChecks, 0, JSON.stringify(frame));
      uploads += frame.tiles;
    }
    const edit = await run.evaluate(render => render('edit'));
    assert.ok(uploads > 0 && edit.tiles > 0, 'both the light change and the house refreshed visible tiles');
    assert.ok(edit.allocations > day.allocations && edit.checks > day.checks, `no checked growth: ${JSON.stringify(edit)}`);
    assert.equal(edit.draws, 1);
    assert.equal(edit.lateChecks, 0);
    assert.equal(edit.error, 0);
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('road and house edits at dawn and dusk show the settled ground immediately in both renderers', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 580 } });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness, monitorGL]);
    const result = await page.evaluate(() => {
      const w = window as any, g = w.tilebury, r = g.renderer, scene = r.webgl, stats = w.__gl;
      w.__harness.start();
      const edits = [];
      const prefetched = () => [...r.ground.map.values()].filter(tile => tile.used !== r.frameNo && tile.looks.some(Boolean)).length;
      for (const gpu of [false, true]) for (const time of [0.23, 0.76]) {
        r.webgl = gpu ? scene : null;
        const { site: [x, y] } = w.__harness.sandboxTown();
        let roads = 0;
        const mask = g.world.roadMask;
        g.world.roadMask = function (x: number, y: number) {
          roads++;
          return mask.call(this, x, y);
        };
        g.setSpeed(0);
        g.particles.clear();
        g.settings.dayNight = true;
        g.timeOfDay = time;
        if (!(g.nightFactor() > 0 && g.nightFactor() < 1)) throw new Error(`not mixed light at ${time}`);
        r.setZoomNow(29);
        r.centerOn(x + 8, y + 5);
        for (let i = 0; i < 32; i++) r.render(0);
        for (const tool of ['road', 'house']) {
          // Leave the offscreen ring cold, but the visible ground and sprites ready.
          g.settings.grid = !g.settings.grid;
          r.render(0);
          const before = r.canvas.toDataURL(), ring = prefetched();
          const ty = y + (tool === 'road' ? 4 : 5);
          if (!g.town.commit({ tool, sx: x + 6, sy: ty, ex: x + 7, ey: ty })) throw new Error(`could not place ${tool}`);
          stats.calls = roads = 0;
          r.render(0);
          const first = r.canvas.toDataURL(), draws = stats.calls, extra = prefetched() - ring, retraced = roads;
          stats.tiles = 0;
          for (let i = 0; i < 8; i++) r.render(0);
          const lateUploads = stats.tiles, steady = first === r.canvas.toDataURL();
          r.freeTiles(r.ground);
          r.landCache = r.staticCache = null;
          r.render(0);
          edits.push({ tool, time, gpu, draws, extra, lateUploads, retraced,
            changed: first !== before, steady, fresh: first === r.canvas.toDataURL() });
        }
        // Extend the road while the previous zoom is still covering the edges.
        r.setZoomNow(28);
        r.render(0);
        const old = r.groundPrev;
        if (!old) throw new Error('expected scaled ground during zoom');
        const cached = old.map.size;
        if (!g.town.commit({ tool: 'road', sx: x + 8, sy: y + 4, ex: x + 9, ey: y + 4 })) throw new Error('could not extend road');
        r.render(0);
        if (!old.map.size || old.map.size >= cached) throw new Error(`zoom edit kept ${old.map.size}/${cached} old tiles`);
      }
      return { edits };
    });
    for (const edit of result.edits) {
      assert.equal(edit.draws, edit.gpu ? 1 : 0, JSON.stringify(edit));
      assert.ok(edit.changed && edit.steady && edit.fresh, JSON.stringify(edit));
      assert.equal(edit.retraced > 0, edit.tool === 'road', `road outlines: ${JSON.stringify(edit)}`);
      assert.ok(edit.extra <= 0, `unrelated offscreen paint on edit: ${JSON.stringify(edit)}`);
      assert.equal(edit.lateUploads, 0, `unfinished ground on edit: ${JSON.stringify(edit)}`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('a selected House grows under a facade and changes roof without a map edit in both renderers', async () => {
  const { town, west, to } = marketStreet();
  to(5);
  const site = await serveGame(), browser = await launch();
  try {
    for (const query of ['', '?renderer=canvas']) {
      const context = await browser.newContext({ viewport: { width: 900, height: 520 } });
      await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [SAVE_KEY, JSON.stringify(town.toSave())]);
      const { page, errors } = await openGame(context, site.url + query, 351, [monitorGL]);
      const result = await page.evaluate(({ id, step, june, gpu }) => {
        const w = window as typeof window & {
          __gl: { calls: number };
          tilebury: { town: Town; renderer: Renderer; appearance: BuildingAppearance; selectedId: number;
            setSpeed(speed: number): void; update(dt: number): void; select(id: number): void };
        };
        const g = w.tilebury, r = g.renderer, a = g.appearance, t = g.town, b = t.world.buildings.get(id);
        t.settings.fires = false;
        t.settings.dayNight = true;
        t.timeOfDay = 0.76;
        g.setSpeed(0);
        g.select(id);
        r.setZoomNow(44);
        r.centerOn(b.x + 0.5, b.y + 0.5);
        // Each House's style, facing and night windows is a sprite of its own, so the first
        // view uploads a few more images before WebGL2 draws it.
        for (let i = 0; i < 16; i++) r.render(0);
        function read() {
          w.__gl.calls = 0;
          r.render(0);
          if (w.__gl.calls !== Number(gpu)) throw new Error('unexpected rendering path');
          if (!r.backend.day || !r.backend.dark) throw new Error('expected mixed light');
          const outline: number[][] = r.silhouette(b);
          const roof = outline.reduce((a, b) => a[1] <= b[1] ? a : b);
          if (r.pickBuilding(roof[0], roof[1] + 2)?.id !== id || g.selectedId !== id) throw new Error('lost the selected roof');
          return { image: r.canvas.toDataURL(), roof: roof[1], paths: r.staticCache, shadow: a.shadowShapes(b, 0), tool: r.toolVersion };
        }
        const cottage = read();
        const facade: BuildingTreatment = {
          base: b.type,
          paint(p, _look, drawBase) {
            drawBase();
            p.box(0.2, 0.86, 0.08, 0.6, 0.05, 0.25, '#fb387b');
          },
        };
        a.setTreatment(b, facade);
        const painted = read();
        g.setSpeed(1);
        for (let i = t.sim.tick; i < june; i++) g.update(step);
        g.setSpeed(0);
        g.update(0.6);
        t.timeOfDay = 0.76;
        const grown = read(), version = t.world.version;
        a.setTreatment(b, null);
        const restored = read();

        // The taller model needs new shadows and a clickable roof without a town edit.
        const raised: BuildingTreatment = {
          base: b.type, height: () => 2, massing: () => [[0.15, 0.15, 0.7, 0.7, 2]],
          paint(p) { p.box(0.15, 0.15, 0, 0.7, 0.7, 2, '#6ba3d2'); },
        };
        a.setTreatment(b, raised);
        const tall = read();
        r.freeTiles(r.ground);
        r.landCache = r.staticCache = r.toolImage = null;
        const cold = read();
        a.setTreatment(b, null);
        const back = read();

        r.setZoomNow(43);
        r.render(0);
        const old = r.groundPrev;
        if (!old) throw new Error('expected the previous zoom to be covering the new one');
        const n = r.ground.map.size, m = old.map.size;
        a.setTreatment(b, raised);
        r.syncGround();
        return {
          paintOnly: cottage.image !== painted.image && cottage.paths === painted.paths && cottage.tool === painted.tool,
          grew: b.house.level === 2 && grown.roof < painted.roof && grown.shadow !== painted.shadow,
          removed: grown.image !== restored.image && grown.roof === restored.roof && grown.paths === restored.paths,
          reshaped: tall.roof < restored.roof && tall.shadow !== restored.shadow && tall.paths !== restored.paths &&
            (!gpu || tall.tool > restored.tool) && t.world.version === version,
          fresh: tall.image === cold.image && back.image === restored.image,
          zooms: r.ground.map.size < n && old.map.size < m && old.map.size > 0,
        };
      }, { id: west.id, step: SIM_STEP, june: 6 * TICKS_PER_MONTH, gpu: !query });
      assert.deepEqual(result, { paintOnly: true, grew: true, removed: true, reshaped: true, fresh: true, zooms: true }, query || 'WebGL2');
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
});
