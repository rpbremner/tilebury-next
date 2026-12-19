// Frame rate, where the frame time goes, and the hitches that remain, in a developed city on the
// real GPU. Writes a JSON result to bench/results/ for bench/compare.ts.
//   node bench/profile.ts [--size large|medium] [--label name] [--renderer canvas|webgl2] [--diagnostics]
// --diagnostics adds hitches.<action>.diagnostics.timeline and retained memory breakdowns.
// Events are nested script times, not additive GPU times. startMs is relative to the action,
// atMs to the frame. intervalMs looks back to the preceding animation frame, not forward.
// Completion is when a later frame first observed the fence, or pending at the cutoff.
// Canvas bytes are logical RGBA sizes. Atlas image bytes are part of the reserved bytes.
// Use the same profiler for both builds in a reserved A/B, B/A window. For
// TILEBURY_SITE, serve a fresh dist from the checkout being measured.
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { serveGame } from '../tests/browser/lib/server.ts';
import { REPO, SAVE_KEY } from '../tests/browser/lib/browser.ts';
import { openBench, setView, VIEW } from './lib.ts';
import { installProfiler, type Action } from './profile-page.ts';

const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const SIZE = arg('size', 'large'), LABEL = arg('label', 'run');
const RENDERER = arg('renderer', 'webgl2');
const DIAGNOSTICS = process.argv.includes('--diagnostics');
if (RENDERER !== 'canvas' && RENDERER !== 'webgl2') throw new Error('Expected --renderer canvas or webgl2');

function revision(cwd: string): string {
  const git = spawnSync('git', ['--no-pager', 'rev-parse', '--short', 'HEAD'], { cwd, encoding: 'utf8' });
  if (git.error) throw git.error;
  if (git.status === 0) return git.stdout.trim();
  console.warn(`Unknown revision: ${git.stderr.trim()}`);
  return 'unknown';
}
const started = new Date().toISOString();
const profilerCommit = revision(REPO);
const commit = process.env.TILEBURY_SITE ? revision(process.env.TILEBURY_SITE) : profilerCommit;
const site = await serveGame();
const { browser, page, errors, city } = await openBench(`${site.url}?renderer=${RENDERER}`, SIZE);
const actual = await page.evaluate(() => (window as any).tilebury.renderer.webgl ? 'webgl2' : 'canvas');
if (RENDERER !== actual) {
  await browser.close();
  await site.close();
  throw new Error(`Requested ${RENDERER}, got ${actual}; not profiling the wrong renderer`);
}
console.log(`${SIZE} map ${city.n}x${city.n}: ${city.buildings} buildings, ${city.roads} road tiles, ${city.trees} tree tiles; viewport ${VIEW.width}x${VIEW.height} at ${VIEW.dpr}x`);

const profiler = await page.evaluateHandle(installProfiler, DIAGNOSTICS);

console.log('warming up for 20 s at top speed so that traffic builds...');
await page.waitForTimeout(20_000);

const views: Record<string, unknown> = {};
const measure = async (key: string, label: string, o: { zoom: string | number; night: number; overlay?: string }) => {
  await setView(page, o);
  await page.waitForTimeout(2500);
  await profiler.evaluate(p => p.startView());
  await page.waitForTimeout(4000);
  const s = await profiler.evaluate(p => p.stats());
  await profiler.evaluate(p => p.countOn());
  await page.waitForTimeout(1000);
  const calls = await profiler.evaluate(p => p.countOff());
  views[key] = { ...s, calls };
  if (RENDERER === 'webgl2' && (!s.frames || s.batched !== s.frames)) {
    errors.push(`${key}: only ${s.batched}/${s.frames} frames had one WebGL2 batch`);
  }
  const batches = RENDERER === 'webgl2' ? `  atlas ${s.memory.atlasImageMiB}/${s.memory.atlasReservedMiB} MiB reserved  batched ${s.batched}/${s.frames}` : '';
  console.log(`${label.padEnd(34)} ${String(s.fps).padStart(5)} fps  mean ${String(s.meanMs).padStart(6)} ms  p95 ${String(s.p95).padStart(6)}  script ${String(s.jsMean).padStart(6)} ms  drawImage ${calls.drawImage ?? 0}/frame  images ${s.memory.groundMiB}+${s.memory.spriteMiB} MiB${batches}`);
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
await profiler.evaluate(p => p.trace());
const hitches: Record<string, unknown> = {};
const hitch = async (key: Action, label: string, o: { zoom: string | number; night: number }, settle = 2500) => {
  await setView(page, o);
  await page.waitForTimeout(settle);
  await profiler.evaluate((p, action) => p.startHitch(action), key);
  await page.waitForTimeout(1500);
  const s = await profiler.evaluate(p => p.finishHitch());
  hitches[key] = s;
  const batches = RENDERER === 'webgl2' ? ` batched ${s.batched}/${s.frames}` : '';
  console.log(`hitch: ${label.padEnd(27)} worst frame ${String(s.worstInterval).padStart(6)} ms, ${s.over33} of ${s.frames} frames over 33 ms, longest script ${s.maxJs} ms${batches} ${JSON.stringify(s.slowestParts)}`);
};
await hitch('rotate-default', 'turn after cache expiry', { zoom: 'default', night: 0 }, 8000);
await hitch('rotate-whole', 'turn the view, whole map', { zoom: 'fit', night: 0 });
await hitch('place-house', 'place a house', { zoom: 'default', night: 0 });
await hitch('zoom-in', 'zoom in 1.6x (animated)', { zoom: 'default', night: 0 });
await hitch('zoom-out', 'zoom out to the whole map', { zoom: 'default', night: 0 });
await hitch('dusk', 'dusk starts at top speed', { zoom: 'default', night: 0 });
await hitch('pan', 'pan 8 px a frame', { zoom: 'default', night: 0 });
await profiler.dispose();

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
  label: LABEL, started, date: new Date().toISOString(), commit, profilerCommit, size: SIZE, city, renderer: RENDERER, diagnostics: DIAGNOSTICS,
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
