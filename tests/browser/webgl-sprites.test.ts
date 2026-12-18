import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEIGHT_STEP, LAND_Z } from '../../src/core/config.js';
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

// Run in one page without advancing the clock. Count actual GPU submissions so
// a failed shader or two Canvas frames cannot pass the picture comparison.
function compareSprites({ ground, step }: { ground: number; step: number }) {
  const w = window as any, g = w.tilebury, r = g.renderer;
  if (!r.webgl) throw new Error('WebGL2 sprites were requested but did not initialize');
  const backend = r.webgl, proto = WebGL2RenderingContext.prototype;
  let calls = 0, instances = 0, uploads = 0;
  const draw = proto.drawArraysInstanced;
  proto.drawArraysInstanced = function (mode, first, count, n) {
    calls++; instances += n;
    draw.call(this, mode, first, count, n);
    const error = this.getError();
    if (error) throw new Error(`WebGL error ${error}`);
  };
  proto.texSubImage3D = new Proxy(proto.texSubImage3D, {
    apply(send, gl, args) { uploads++; return Reflect.apply(send, gl, args); },
  });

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
    calls = instances = uploads = 0;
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
    let warm = 0, peakUploads = 0, prepaint = 0;
    do {
      render();
      peakUploads = Math.max(peakUploads, uploads);
      if (calls && uploads) prepaint++;
      if (++warm > 64) throw new Error(`${name}: GPU batch never became ready`);
    } while (warm < 8 || !calls || uploads);
    r.webgl = null;
    render();
    const expected = pixels();
    r.webgl = backend;
    render();
    return { name, calls, instances, uploads, peakUploads, prepaint, ...compare(expected, pixels()) };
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
  return { views, missingCar };
}

test('one instanced draw matches Canvas on the same frames, including dusk and fire', async (t) => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 864, height: 600 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url + '?renderer=webgl2', 2001, [installHarness]);
    const { views, missingCar } = await page.evaluate(compareSprites, { ground: LAND_Z, step: HEIGHT_STEP });
    const matches = (v: typeof missingCar) =>
      v.peak <= PICTURE_TOLERANCE.delta && v.outliers <= PICTURE_TOLERANCE.pixels && v.mean < 0.5;
    t.diagnostic(`${views.length} pairs, peak channel difference ${Math.max(...views.map(v => v.peak))}, ` +
      `worst mean ${Math.max(...views.map(v => v.mean)).toFixed(3)}, most outliers ${Math.max(...views.map(v => v.outliers))}`);
    assert.deepEqual(errors, []);
    assert.ok(!matches(missingCar), `missed a missing fading vehicle: ${JSON.stringify(missingCar)}`);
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
