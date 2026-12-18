// The game behaves and looks as it did in the golden run: same state at every checkpoint, no
// broken rules, no errors, and (where a local baseline exists) the same pictures. Reopening a save
// in the page shows what loading it in Node shows, with no time passing and nothing paid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Town } from '../../src/core/town.ts';
import { serveGame } from './lib/server.ts';
import { characterize, compareDigests, compareScreens, readGolden, type Run } from './lib/characterize.ts';

test('characterization', async (t) => {
  const site = await serveGame();
  let run: Run;
  try {
    run = await characterize(site.url, { screens: !process.env.CI });
  } finally {
    await site.close();
  }

  await t.test('no errors or warnings in the page', () => {
    assert.deepEqual(run.errors, []);
  });

  await t.test('the rules that must always hold', () => {
    assert.deepEqual(run.problems, []);
  });

  await t.test('same state as the golden run at every checkpoint', async () => {
    const diffs = compareDigests(await readGolden(), run.digests);
    assert.deepEqual(diffs, [], 'Behavior changed. If that was intended, record a new baseline with `npm run golden` and say why in the commit.');
  });

  await t.test('reopening a save shows what loading it in Node shows, and pays nothing', () => {
    const { save, shown } = run.reopened!;
    assert.ok(save, 'the page kept its save');
    const saved = JSON.parse(save), town = new Town();
    assert.ok(town.fromSave(saved));
    const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
    assert.deepEqual(plain(shown), plain({
      figures: town.sim.figures, stats: town.sim.stats, funds: town.funds, month: town.month, year: town.year, tick: town.sim.tick,
    }));
    assert.deepEqual([shown.funds, shown.tick], [saved.funds, saved.tick]);
  });

  await t.test('same pictures as the local baseline', async (st) => {
    if (process.env.CI) { st.skip('pictures are compared locally, on a real GPU'); return; }
    const diffs = await compareScreens(run.screens);
    if (diffs === null) { st.skip('no baseline in .golden/screens: run `npm run golden` on the commit to compare against'); return; }
    for (const d of diffs) st.diagnostic(d.line);
    assert.deepEqual(diffs.filter((d) => d.fail).map((d) => d.line), []);
  });
});
