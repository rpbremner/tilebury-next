// The happiness view washes each home in the legend's color for its happiness now. WebGL2 and
// Canvas add the same tint by day, at dusk and at night, in every rotation, from the farthest
// zoom to close up. Selection and status icons stay on top, a home built with the clock stopped
// shows its first reading, and nothing is added with the view off or in a screenshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIM_STEP } from '../../src/core/config.js';
import { launch, openGame } from './lib/browser.ts';
import { PICTURE_TOLERANCE } from './lib/characterize.ts';
import { installHarness } from './lib/page-lib.ts';
import { serveGame } from './lib/server.ts';

// Count GPU submissions and texture uploads, so a frame is compared only once it is complete.
function countGL(): void {
  const stats = { calls: 0, uploads: 0 };
  (window as any).__gl = stats;
  const proto = WebGL2RenderingContext.prototype as any, draw = proto.drawArraysInstanced;
  proto.drawArraysInstanced = function (...args: unknown[]) { stats.calls++; return draw.apply(this, args); };
  for (const name of ['texSubImage2D', 'texSubImage3D']) {
    proto[name] = new Proxy(proto[name], { apply(send, gl, args) { stats.uploads++; return Reflect.apply(send, gl, args); } });
  }
}

function happinessView({ step, tolerance }: { step: number; tolerance: { pixels: number; delta: number } }) {
  const w = window as any, g = w.tilebury, r = g.renderer, gpu = r.webgl, stats = w.__gl;
  if (!gpu) throw new Error('WebGL2 did not initialize');
  const glx = gpu.gl, info = glx.getExtension('WEBGL_debug_renderer_info');
  const software = !!info && String(glx.getParameter(info.UNMASKED_RENDERER_WEBGL)).includes('SwiftShader');
  w.__harness.start();
  const { site: [x, y] } = w.__harness.sandboxTown();
  g.setSpeed(0);
  // Real readings: the town runs until its homes no longer all show their first value.
  for (let i = 0; i < 240; i++) g.town.update(step, 1);
  g.particles.clear();

  const WASH = 8, homes = () => [...g.world.buildings.values()].filter((b: any) => g.sim.overlayValue('happy', g.sim.centre(b)) >= 0);
  // The ground tile's color under a home: the legend's six colors.
  const expected = (b: any) => Math.min(5, Math.floor(g.sim.overlayValue('happy', g.sim.centre(b)) * 6));
  const copy = document.createElement('canvas');
  const width = copy.width = r.canvas.width, height = copy.height = r.canvas.height;
  const ctx = copy.getContext('2d', { willReadFrequently: true })!;
  const pixels = () => { ctx.drawImage(r.canvas, 0, 0); return ctx.getImageData(0, 0, width, height).data; };
  function compare(want: Uint8ClampedArray | Int16Array, got: Uint8ClampedArray | Int16Array, blends: number) {
    // As webgl-sprites.test.ts: software Canvas truncates where SwiftShader rounds, and the two
    // filter a subpixel edge differently, so outliers are judged against the local contrast.
    const rounding = software ? blends : 0;
    let peak = 0, total = 0, outliers = 0, excess = 0, differ = 0;
    for (let i = 0; i < want.length; i += 4) {
      const delta = Math.max(Math.abs(got[i] - want[i]), Math.abs(got[i + 1] - want[i + 1]), Math.abs(got[i + 2] - want[i + 2]));
      total += delta;
      peak = Math.max(peak, delta);
      excess += Math.max(0, delta - rounding);
      if (delta) differ++;
      if (delta > 8) {
        let contrast = 0;
        for (const s of [-4, 4, -4 * width, 4 * width]) {
          if (i + s < 0 || i + s >= want.length) continue;
          if ((s === 4 && (i + 4) % (4 * width) === 0) || (s === -4 && i % (4 * width) === 0)) continue;
          for (let c = i; c < i + 3; c++) contrast = Math.max(contrast, Math.abs(want[c] - want[c + s]));
        }
        if (delta > 8 + contrast / 8) outliers++;
      }
    }
    const mean = total / (width * height);
    const bounded = peak <= tolerance.delta && mean < Math.max(0.5, rounding) && excess / (width * height) < 0.5;
    return { peak, outliers, mean, differ, bounded, matches: bounded && outliers <= tolerance.pixels };
  }
  function ready() {
    let frames = 0;
    do { stats.calls = stats.uploads = 0; r.render(0); } while ((++frames < 8 || !stats.calls || stats.uploads) && frames < 96);
    if (!stats.calls || stats.uploads) throw new Error('the GPU batch never became ready');
  }
  // The washes in this frame's list: each home record (a sprite or slice at the home's place) is
  // followed by one wash in the home's ground color.
  function washes() {
    const list = r.frameList, at = new Map<string, any>();
    for (const b of homes()) at.set(`${r.bva(b)},${r.bvb(b)}`, b);
    let count = 0, records = 0, wrong = 0;
    const colors = new Set<number>();
    for (let i = 0; i < list.count; i++) {
      if (list.kind[i] === WASH) count++;
      if (list.kind[i] !== 1 && list.kind[i] !== 2) continue;
      const home = at.get(`${list.a[i]},${list.b[i]}`);
      if (!home || ((list.key[i] >>> 23) & 7) !== 1) continue;
      records++;
      if (list.kind[i + 1] !== WASH || list.tint[i + 1] !== expected(home)) wrong++;
      colors.add(list.tint[i + 1]);
    }
    return { count, records, wrong, colors: colors.size };
  }
  const views: any[] = [];
  function pair(name: string, night: number) {
    g.nightFactor = () => night;
    ready();
    r.webgl = null;
    r.render(0);
    const want = pixels();
    r.webgl = gpu;
    stats.calls = 0;
    r.render(0);
    const blends = (Math.sin(Math.PI * night) > 0.02 ? 2 : 0) + Number(g.overlay !== 'none') + 1;
    const got = pixels(), calls = stats.calls, records = washes();
    const full = compare(want, got, blends);
    // Compare what toggling the wash actually changes on the same frozen
    // view. SwiftShader and software Canvas already differ at dusk on
    // unwashed sprites. Keep signed differences so even a reversed tint fails.
    const original = r.washOf;
    r.washOf = () => -1;
    r.webgl = null;
    r.render(0);
    const ground = pixels();
    r.webgl = gpu;
    r.render(0);
    const gpuGround = pixels();
    r.washOf = original;
    const cv = Int16Array.from(want, (value, i) => value - ground[i]);
    const gl = Int16Array.from(got, (value, i) => value - gpuGround[i]);
    const background = compare(ground, gpuGround, blends - 1);
    const view = { name, calls, ...records, ...compare(cv, gl, 1), full, background };
    r.render(0);
    views.push(view);
    return view;
  }
  function look(rot: number, zoom: number, cx: number, cy: number) {
    r.rot = rot;
    r.setZoomNow(zoom);
    r.centerOn(cx, cy);
  }

  // With the view off, the same picture before and after showing it.
  look(0, 27.75, x + 17, y + 13);
  g.nightFactor = () => 0;
  g.setOverlay('none');
  ready();
  const before = pixels(), offList = r.frameList.count;
  g.setOverlay('happy');
  pair('day', 0);
  look(1, 27.75, x + 17, y + 13);
  pair('dusk, turned once', 0.5);
  look(2, 27.75, x + 17, y + 13);
  pair('night, turned twice', 1);
  look(3, 10, g.world.n / 2, g.world.n / 2);
  pair('farthest zoom, turned three times', 0);
  const tower = [...g.world.buildings.values()].find((b: any) => b.size === 3 && homes().includes(b)) ?? homes()[0];
  look(0, 110, tower.x + tower.size / 2, tower.y + tower.size / 2);
  pair('close to the High-Rise', 0);
  // The wash is what makes homes visible in this view.
  const washed = pixels(), washOf = r.washOf;
  r.washOf = () => -1;
  r.render(0);
  const unwashed = compare(washed, pixels(), 0);
  r.washOf = washOf;
  // Other data views and the screenshot have no washes; Off is exactly as before.
  g.setOverlay('crime');
  r.render(0);
  const crime = washes().count;
  r.hideOverlays = true;
  g.setOverlay('happy');
  r.render(0);
  const screenshot = washes().count;
  r.hideOverlays = false;
  look(0, 27.75, x + 17, y + 13);
  g.setOverlay('none');
  ready();
  const off = { ...compare(before, pixels(), 0), count: washes().count, list: r.frameList.count === offList };

  // A House built with the clock stopped and away from any road: washed at once in its first
  // reading, with its status icon and a selected home's outline still on top.
  g.setOverlay('happy');
  let fresh: any = null;
  for (let fy = y - 4; fy >= 1 && !fresh; fy--) {
    for (let fx = x + 2; fx < x + 30 && !fresh; fx++) {
      if (w.__harness.use('house', fx, fy)) fresh = g.world.buildingAt(fx, fy);
    }
  }
  if (!fresh) throw new Error('no room for a new House');
  g.setTool('inspect');
  g.selectedId = homes().find((b: any) => b !== fresh && Math.abs(b.x - fresh.x) + Math.abs(b.y - fresh.y) < 12)?.id ?? 0;
  look(0, 40, fresh.x + 0.5, fresh.y + 2.5);
  const built = pair('a House built while paused, with a selection', 0.3);
  const freshTint = { got: g.renderer.washOf(fresh), want: expected(fresh), road: fresh.road };
  const withIcons = pixels(), icons = r.drawStatusIcons;
  r.drawStatusIcons = () => {};
  r.render(0);
  const noIcon = compare(withIcons, pixels(), 0);
  r.drawStatusIcons = icons;
  return { views, unwashed, crime, screenshot, off, built, freshTint, noIcon, selected: g.selectedId };
}

test('the happiness view washes homes in their happiness color, the same in WebGL2 and Canvas', async (t) => {
  const site = await serveGame();
  const browser = await launch();
  try {
    const context = await browser.newContext({ viewport: { width: 864, height: 600 }, deviceScaleFactor: 1.5 });
    const { page, errors } = await openGame(context, site.url, 2001, [installHarness, countGL]);
    const result = await page.evaluate(happinessView, { step: SIM_STEP, tolerance: PICTURE_TOLERANCE });
    for (const v of result.views) t.diagnostic(JSON.stringify(v));
    assert.deepEqual(errors, []);
    for (const v of result.views) {
      assert.equal(v.calls, 1, `${v.name}: drawn by WebGL2`);
      assert.ok(v.matches, `${v.name}: WebGL2 matches the Canvas wash ${JSON.stringify(v)}`);
      assert.ok(v.full.bounded, `${v.name}: full-frame peak and mean errors`);
      if (v.background.matches) assert.ok(v.full.matches, `${v.name}: the wash must not break full-frame parity`);
      assert.ok(v.records > 0 && v.count === v.records && v.wrong === 0, `${v.name}: every home washed in its color ${JSON.stringify(v)}`);
    }
    assert.ok(result.views[0].colors >= 3, `the homes show ${result.views[0].colors} colors`);
    assert.ok(!result.unwashed.matches && result.unwashed.differ > 2000, `the washes are visible ${JSON.stringify(result.unwashed)}`);
    assert.equal(result.crime, 0, 'other data views have no washes');
    assert.equal(result.screenshot, 0, 'screenshots have no washes');
    assert.ok(result.off.differ === 0 && result.off.count === 0 && result.off.list, `the view off adds nothing ${JSON.stringify(result.off)}`);
    assert.equal(result.freshTint.got, result.freshTint.want);
    assert.equal(result.freshTint.road, false);
    assert.ok(result.selected > 0, 'a home is selected');
    assert.ok(!result.noIcon.matches, 'the new House\'s status icon shows over its wash');
    await context.close();
  } finally {
    await browser.close();
    await site.close();
  }
});
