// Checks that the harness repeats exactly: runs the sandbox town several times and compares them
// frame by frame (random numbers drawn, simulation tick, cars, particles, residents, game clock).
// On a difference it shows the first frame where the runs part, which points to the cause.
//   node tests/browser/repeat.ts [runs=3] [seconds=90]
import { serveGame } from './lib/server.ts';
import { launch, openGame } from './lib/browser.ts';
import { installHarness } from './lib/page-lib.ts';

const RUNS = +(process.argv[2] || 3), SECONDS = +(process.argv[3] || 90);

// Runs in the page after the seeded Math.random is in place: counts the numbers drawn, and
// records a row per frame.
function tracer(): void {
  const w = window as any, draw = Math.random;
  let drawn = 0;
  Math.random = function () { drawn++; return draw(); };
  w.__trace = [];
  w.__traceFrames = () => {
    const g = w.tilebury, frame = g.frame;
    g.frame = function (now: number) {
      frame.call(this, now);
      w.__trace.push([w.__trace.length + 1, now, drawn, g.sim.tick, g.cars.list.length, g.particles.list.length, g.sim.stats.pop, +g.clock.toFixed(6)]);
    };
  };
}

const site = await serveGame();
const browser = await launch();
const runs: Array<{ trace: number[][]; info: unknown }> = [];
try {
  for (let r = 0; r < RUNS; r++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const { page } = await openGame(context, site.url + '?renderer=canvas', 2001, [installHarness, tracer]);
    await page.evaluate(() => (window as any).__traceFrames());
    await page.evaluate(() => (window as any).__harness.start());
    await page.evaluate(() => (window as any).__harness.sandboxTown());
    await page.evaluate(() => (window as any).tilebury.setSpeed(3));
    await page.clock.runFor(SECONDS * 1000);
    runs.push(await page.evaluate(() => ({ trace: (window as any).__trace, info: (window as any).__harness.digest().info })));
    console.log(`run ${r}: ${runs[r].trace.length} frames, ${JSON.stringify(runs[r].info)}`);
    await context.close();
  }
} finally {
  await browser.close();
  await site.close();
}

const COLUMNS = 'frame, time, numbers drawn, tick, cars, particles, residents, game clock';
let same = true;
for (let r = 1; r < runs.length; r++) {
  const a = runs[0].trace, b = runs[r].trace;
  const first = a.findIndex((row, i) => JSON.stringify(row) !== JSON.stringify(b[i]));
  if (first < 0 && a.length === b.length) { console.log(`run ${r} matches run 0 in every frame`); continue; }
  same = false;
  const at = first < 0 ? Math.min(a.length, b.length) : first;
  console.log(`run ${r} parts from run 0 at frame ${at + 1} (${COLUMNS}):`);
  for (let i = Math.max(0, at - 1); i <= Math.min(at + 1, Math.max(a.length, b.length) - 1); i++) {
    console.log(`  run 0: ${JSON.stringify(a[i])}\n  run ${r}: ${JSON.stringify(b[i])}`);
  }
}
process.exitCode = same ? 0 : 1;
