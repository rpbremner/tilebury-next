// Records a new characterization baseline: the digests in tests/browser/golden/digests.json
// (committed) and the pictures in .golden/screens (local, not committed). Run it on the commit a
// change starts from, then run the browser tests after the change.
//   node tests/browser/update-golden.ts [--digests-only]
import { serve } from './lib/server.ts';
import { siteRoot } from './lib/browser.ts';
import { characterize, writeGolden, writeScreens, GOLDEN_FILE, SCREENS_DIR } from './lib/characterize.ts';

const digestsOnly = process.argv.includes('--digests-only');
const site = await serve(siteRoot());
try {
  const t0 = Date.now();
  const run = await characterize(site.url, { screens: !digestsOnly });
  if (run.errors.length || run.problems.length) {
    console.error('Not recorded: the run had errors or broke a rule.');
    for (const e of [...run.errors, ...run.problems]) console.error(`  ${e}`);
    process.exitCode = 1;
  } else {
    await writeGolden(run.digests);
    console.log(`Digests written to ${GOLDEN_FILE}`);
    if (!digestsOnly) {
      await writeScreens(run.screens);
      console.log(`${run.screens.size} pictures written to ${SCREENS_DIR}`);
    }
    for (const [scenario, points] of Object.entries(run.digests)) {
      for (const [name, d] of Object.entries(points)) console.log(`  ${scenario}/${name}: ${JSON.stringify(d.info)}`);
    }
    console.log(`Took ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
} finally {
  await site.close();
}
