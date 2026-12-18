import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { BT, HEIGHT_STEP, LAND_Z } from '../../src/core/config.js';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, vehicleLook, viewKey } from '../../src/core/look.ts';
import type { FrameList } from '../../src/view/frame.ts';
import { launch, openGame } from './lib/browser.ts';
import { PICTURE_TOLERANCE } from './lib/characterize.ts';
import { installHarness } from './lib/page-lib.ts';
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

test('Canvas requires no WebGL context and still draws if the opt-in context is unavailable', async () => {
  const site = await serveGame();
  const browser = await launch();
  try {
    for (const query of ['', '?renderer=webgl2']) {
      const context = await browser.newContext();
      const { page, errors } = await openGame(context, site.url + query, 2001, [noWebGL]);
      const result = await page.evaluate(() => {
        const w = window as any, r = w.tilebury.renderer;
        r.render(0);
        return { requests: w.__requests, count: r.frameList.count, drawn: r.backend.drawn };
      });
      assert.equal(result.requests, query ? 1 : 0);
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

// Count actual GPU submissions so two Canvas frames can't pass the comparison.
function monitorGL(): void {
  const stats = { calls: 0, instances: 0, uploads: 0, software: false };
  (window as any).__gl = stats;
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
    const error = this.getError();
    if (error) throw new Error(`WebGL error ${error}`);
  };
  proto.texSubImage3D = new Proxy(proto.texSubImage3D, {
    apply(send, gl, args) { stats.uploads++; return Reflect.apply(send, gl, args); },
  });
}

function checkMessages(t: TestContext, errors: string[], software: boolean): void {
  // SwiftShader must read the GL layer back to composite it on software
  // Canvas. Report that performance diagnostic, but never excuse a GL error.
  const unexpected = errors.filter(e => !(software && e.startsWith('console warning: [.WebGL-') &&
    e.includes('GL Driver Message (OpenGL, Performance,') && e.includes('GPU stall due to ReadPixels')));
  if (unexpected.length < errors.length) t.diagnostic(`SwiftShader: ${errors.length - unexpected.length} ReadPixels stalls`);
  assert.deepEqual(unexpected, []);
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
    stats.calls = stats.instances = stats.uploads = 0;
    r.render(0);
  }
  function compare(expected: Uint8ClampedArray, got: Uint8ClampedArray) {
    let peak = 0, total = 0, outliers = 0;
    for (let i = 0; i < expected.length; i += 4) {
      const delta = Math.max(Math.abs(got[i] - expected[i]), Math.abs(got[i + 1] - expected[i + 1]), Math.abs(got[i + 2] - expected[i + 2]));
      total += delta;
      peak = Math.max(peak, delta);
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
    return { peak, outliers, mean: total / (width * height) };
  }
  const views = [];
  function pair(name: string, night: number) {
    g.nightFactor = () => night;
    // Allow both the ground tiles and the next lighting state to finish.
    let warm = 0, peakUploads = 0, totalUploads = 0, prepaint = 0;
    do {
      render();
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
    return { name, calls: stats.calls, instances: stats.instances, uploads: stats.uploads, peakUploads, totalUploads, prepaint, ...compare(expected, pixels()) };
  }
  for (let rot = 0; rot < 4; rot++) {
    r.rot = rot;
    r.centerOn(x + 17, y + 13);
    r.setZoomNow(27.75);
    views.push(pair(`day ${rot}`, 0), pair(`dusk ${rot}`, 0.5), pair(`night ${rot}`, 1));
  }
  r.rot = 2;  // face the intersection so the stadium cannot hide the fire engine
  r.centerOn(cx, cy);
  r.setZoomNow(68.5);
  g.particles.add('flame', cx, cy, z + 1.5, 0, 0, 0, 0.32, 0, 0.9, 1, stadium);
  views.push(pair('fire at dusk', 0.4));
  const intact = pixels();
  car.alpha = 0;
  render();
  const missingCar = compare(intact, pixels());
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
  return { views, missingCar, overBudget, recycled, firstDuskCalls: stats.calls, software: stats.software };
}

test('one instanced draw matches Canvas on the same frames, including dusk and fire', async (t) => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 864, height: 600 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness, monitorGL]);
    const offices = Array.from({ length: 16 }, (_, i) => viewKey(buildingLook({ type: BT.OFFICE, variant: i % 4 }), i >> 2));
    const cars = [0, 1].map(i => viewKey(vehicleLook('car', i, false, 0), 0));
    const { views, missingCar, overBudget, recycled, firstDuskCalls, software } = await page.evaluate(compareSprites,
      { ground: LAND_Z, step: HEIGHT_STEP, offices, light: LIGHT_LIT, cars, dark: LIGHT_DARK });
    const matches = (v: typeof missingCar) =>
      v.peak <= PICTURE_TOLERANCE.delta && v.outliers <= PICTURE_TOLERANCE.pixels && v.mean < 0.5;
    t.diagnostic(`${views.length} pairs, peak channel difference ${Math.max(...views.map(v => v.peak))}, ` +
      `worst mean ${Math.max(...views.map(v => v.mean)).toFixed(3)}, most outliers ${Math.max(...views.map(v => v.outliers))}`);
    checkMessages(t, errors, software);
    assert.ok(!matches(missingCar), `missed a missing fading vehicle: ${JSON.stringify(missingCar)}`);
    assert.equal(overBudget.calls, 0, 'oversized scene uses Canvas, not a partial batch');
    assert.ok(matches(overBudget), JSON.stringify(overBudget));
    assert.equal(overBudget.paints, 0, 'traffic on a full atlas must not evict cached fallback images');
    assert.ok(recycled.totalUploads > 0 && recycled.totalUploads <= 6, 'only the new night images need uploading');
    assert.equal(firstDuskCalls, 1, 'repacked images are prepainted for the next dusk');
    assert.ok(views[0].prepaint > 1, 'painting the next lighting state spans multiple frames');
    for (const v of views) {
      assert.equal(v.calls, 1, v.name);
      assert.ok(v.instances > 1, v.name);
      assert.ok(v.peakUploads <= 8, `${v.name}: exceeded the per-frame upload budget`);
      assert.equal(v.uploads, 0, `${v.name}: static sprites uploaded twice`);
      assert.ok(matches(v), JSON.stringify(v));
    }
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});

test('an idle view keeps its paint cache and batches a turn and a zoom reversal', async (t) => {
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
        r.setZoomNow(39);
        const zoom = frame();
        r.setZoomNow(27.75);
        const back = frame();
        r.setZoomNow(39);
        settle();
        r.setZoomNow(27.75);
        return { retained, turn, zoom, back, swappedBack: frame(), software: stats.software };
      };
    });
    await page.clock.fastForward(8000);
    const result = await resume.evaluate(run => run());
    assert.ok(result.retained, 'active cache survived the idle interval');
    for (const f of [result.turn, result.zoom, result.back, result.swappedBack]) {
      assert.equal(f.draws, 1, JSON.stringify(result));
      assert.ok(f.paints <= 8, JSON.stringify(result));
    }
    assert.ok(result.zoom.uploads > 0, 'warming a different size');
    assert.equal(result.back.uploads, 0, 'zoom reversal reused the ready array');
    assert.equal(result.swappedBack.uploads, 0, 'returning after the swap reused the spare array');
    checkMessages(t, errors, result.software);
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});
