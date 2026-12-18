// node bench/balance.ts --help
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { buildSync } from 'esbuild';
import { BT, BUILDINGS } from '../src/core/catalog.ts';
import { START_FUNDS } from '../src/core/config.js';
import { SAVE_VERSION } from '../src/core/saves.ts';
import { AGES, CLOCK, DISTRICTS, SECONDS_PER_MONTH, decision, type Decision, type District } from './balance/replay.ts';
import { CITY_AGE, EXPANDED_SITES, SITES, projectName, type Site } from './balance/sites.ts';
import { CHECKS, FORECAST, LIMITS, PLAYER_MONTHS, POLICIES, fixedSummary, pathways, type FixedRun, type Pathway } from './balance/mayors.ts';
import { COLUMNS, type Opening } from './balance/siting.ts';
import { score, type Differences } from './balance/choices.ts';
import { pacing, roles, tradeoffs } from './balance/diagnostics.ts';

const { values } = parseArgs({ options: {
  help: { type: 'boolean' },
  smoke: { type: 'boolean' },
  archive: { type: 'string' },
  coordinated: { type: 'boolean' },
  opening: { type: 'string' },
  expanded: { type: 'boolean', default: false },
  fixed: { type: 'string' },
  seeds: { type: 'string' },
  months: { type: 'string' },
  fires: { type: 'boolean', default: false },
  label: { type: 'string' },
} });
if (values.help) {
  console.log(`Tilebury Balance Lab
  node bench/balance.ts --smoke                 Short compatibility fixture only
  node bench/balance.ts --archive B3.json       Review an existing B3 recording without playing it
  node bench/balance.ts --coordinated           Original scenarios, 72 months
  node bench/balance.ts --coordinated --expanded
    Four B3 sites plus a separate 4 by 4 catalog comparison and six 24-month builder scripts.
    --opening stress|starter   Original cash-constrained opening (default) or smaller opening
    --fixed FILE               Fixed-order control from the same engine and settings only
  --seeds 11,29 --months 12 --fires             Change the run, not the game. Months apply to sites.
  --label NAME                                 New output name under bench/results. Never overwrites.
Reserve heavy runs with Tilebury Coordination first. --coordinated acknowledges a scheduled
window; it does not reserve one. The optional long tests are in bench/balance/replays.test.ts.
The purpose and pacing screens are diagnostics. Ask what players wanted to build or watch next.`);
  process.exit(0);
}
const expanded = values.expanded;
const { smoke, archive } = values;
if (smoke || archive !== undefined) {
  assert.ok(!(smoke && archive !== undefined) && !expanded && !values.fixed && !values.seeds && !values.months &&
    !values.fires && !values.opening, 'Use --smoke or --archive separately from simulation settings');
} else {
  assert.ok(values.coordinated, 'Schedule the simulation with Tilebury Coordination first. See --help for lightweight checks.');
}
const requestedOpening = values.opening ?? 'stress';
assert.ok(requestedOpening === 'stress' || requestedOpening === 'starter', 'Unknown builder opening');
const opening: Opening = requestedOpening;
assert.ok(expanded || (!values.opening && !values.fixed), 'Use --opening and --fixed with --expanded');
const label = values.label ?? (smoke ? 'balance-smoke' : archive !== undefined ? 'balance-review' : expanded ? 'balance-spatial' : 'balance');
const seeds = (values.seeds ?? (expanded ? '149,167,191,211,233,257' : '11,29,47,71,97,131')).split(',').map(s => {
  if (!/^\d+$/.test(s) || Number(s) > 0xffffffff) throw new Error(`Expected an unsigned 32-bit seed, not "${s}"`);
  return Number(s);
});
if (new Set(seeds).size !== seeds.length) throw new Error('Use distinct seeds');
const months = Number(values.months ?? (expanded ? 24 : 72));
if (!Number.isSafeInteger(months) || months < 1) throw new Error('Use a positive integer for --months');
if (!/^[a-zA-Z0-9_-]+$/.test(label)) throw new Error('Use letters, digits, _ or - for --label');

const git = (...args: string[]) => execFileSync('git', ['--no-pager', ...args], { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
const changed = (...paths: string[]) => !!git('status', '--porcelain', '--untracked-files=all', '--', ...paths);
const dirty = { core: changed('../src/core'), lab: changed('balance', 'balance.ts'), helpers: changed('../tests/fast/lib') };
const build = git('rev-parse', '--short', 'HEAD') + (Object.values(dirty).some(Boolean) ? ' (local changes)' : '');
const core = git('log', '--first-parent', '-1', '--format=%h', '--', '../src/core');
const minimum: Differences = {
  residents: BUILDINGS[BT.HOUSE].residents, workers: BUILDINGS[BT.SHOP].jobs,
  happiness: 5, cash: BUILDINGS[BT.APARTMENT].cost,
};
const sites: Site[] = expanded ? EXPANDED_SITES : smoke ? ['streets'] : ['original'];
const settings = { build, core, dirty, seeds: smoke ? [4242] : seeds, months: smoke ? 3 : months, sites, siteLabels: SITES,
  ages: expanded ? [...AGES, CITY_AGE] : smoke ? [1] : AGES, opening, startingFunds: START_FUNDS,
  clock: CLOCK, saveVersion: SAVE_VERSION, dayNight: true, style: 'river', relief: 'flat', size: expanded || smoke ? 'large' : 'small',
  policies: POLICIES, checkMonths: CHECKS, playerMonths: PLAYER_MONTHS, plotLimits: LIMITS, forecast: FORECAST,
  districts: DISTRICTS, fires: values.fires, columns: COLUMNS,
  secondsPerMonth: SECONDS_PER_MONTH, minimum };

const dir = join(import.meta.dirname, 'results');
const output = join(dir, label);
mkdirSync(dir, { recursive: true });
assert.ok(!['.html', '.json'].some(ext => existsSync(output + ext)), `Results named "${label}" exist. Choose a new --label.`);
function loadFixed(path: string) {
  assert.ok(expanded && path && !Object.values(dirty).some(Boolean), 'Use --fixed on a clean lab revision');
  const prior: { settings: typeof settings; decisions: Decision[]; players: FixedRun[] } = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(prior.settings.core, core, 'Different game revisions cannot be paired. Use --archive with the earlier B3 recording instead.');
  for (const k of ['dirty', 'saveVersion', 'clock', 'opening', 'size', 'style', 'relief', 'dayNight', 'startingFunds',
    'seeds', 'months', 'sites', 'ages', 'fires', 'checkMonths', 'plotLimits', 'forecast', 'playerMonths', 'secondsPerMonth'] as const) {
    assert.deepEqual(prior.settings[k], settings[k], `Unmatched control: ${k}`);
  }
  assert.equal(prior.players.length, seeds.length * LIMITS.length * Object.keys(POLICIES).length);
  assert.equal(prior.decisions.length, seeds.length * sites.length * (3 * AGES.length + 1));
  for (const seed of seeds) for (const site of sites) {
    const group = prior.decisions.filter(d => d.seed === seed && d.site === site);
    for (const district of Object.keys(DISTRICTS)) {
      const ages = group.filter(d => d.district === district).map(d => d.age);
      assert.deepEqual(ages, district === 'city' ? [CITY_AGE] : AGES, 'Incomplete fixed-site archive');
    }
  }
  return prior;
}
const fixed = values.fixed === undefined ? undefined : loadFixed(values.fixed);
const decisions: Decision[] = fixed?.decisions ?? [];
const catalogCases: Decision[] = [];
const players: Pathway[] = [];
const controls: ReturnType<typeof fixedSummary>[] = [];

function simulate() {
  const cpu = process.cpuUsage();
  const start = performance.now();
  for (const seed of settings.seeds) {
    for (const district of Object.keys(DISTRICTS) as District[]) {
      if ((district === 'city' && !expanded) || (smoke && district !== 'starter')) continue;
      for (const age of district === 'city' ? [CITY_AGE] : settings.ages.filter(m => m !== CITY_AGE)) {
        if (expanded || smoke) catalogCases.push(decision(seed, district, age, settings.months, values.fires, 'catalog'));
        if (fixed) continue;
        let central: Decision | undefined;
        for (const site of sites) {
          const d = decision(seed, district, age, settings.months, values.fires, site, site === 'edge' ? central : undefined);
          if (site === 'streets') central = d;
          decisions.push(d);
        }
      }
    }
    if (expanded) for (const run of pathways(seed, values.fires, undefined, PLAYER_MONTHS, opening)) {
      players.push(run);
      if (fixed) {
        const old = fixed.players.find(p => p.seed === seed && p.policy === run.policy && p.limit === run.limit);
        assert.ok(old, `Missing fixed control for ${run.policy}, ${seed}, ${run.limit}`);
        controls.push(fixedSummary(old, run, values.fires));
      }
    }
    console.log(`Seed ${seed}. Fixed-site decisions: ${decisions.length}. Catalog cases: ${catalogCases.length}. Builder runs: ${players.length}.`);
  }
  const elapsed = process.cpuUsage(cpu);
  return { cpu: (elapsed.user + elapsed.system) / 1e6, wall: (performance.now() - start) / 1000 };
}

type Recording = { settings: typeof settings; decisions: Decision[]; players: Pathway[]; catalogCases: Decision[];
  controls: typeof controls; controlBuild?: string; scores: ReturnType<typeof score>[] };

function recording(): Recording {
  if (archive === undefined) {
    const seconds = simulate();
    console.log(`${seconds.cpu.toFixed(2)} CPU seconds, ${seconds.wall.toFixed(2)} elapsed seconds.`);
    const horizons = [...new Set([3, 12, 24, settings.months].filter(m => m <= settings.months))];
    return { settings, decisions, catalogCases, players, controls, controlBuild: fixed?.settings.build,
      scores: horizons.map(m => score(decisions, m, minimum)) };
  }
  // An archive is evidence on its own build. Never splice it into a current run or rewrite it.
  const data: Recording = JSON.parse(readFileSync(archive, 'utf8'));
  assert.ok(data.settings?.core && data.decisions?.length && data.scores?.length &&
    Array.isArray(data.players) && Array.isArray(data.controls), 'Expected a B3 JSON recording');
  data.catalogCases ??= [];
  // The archived project ID stays intact on disk. Only the new viewer uses the US term.
  const currentId = (id: string) => id === 'flats' ? 'apartments' : id;
  for (const d of [...data.decisions, ...data.catalogCases]) {
    for (const p of d.paths) {
      assert.equal(p.months.length, data.settings.months);
      p.id = currentId(p.id);
      p.name = projectName(p.id);
    }
  }
  for (const run of data.players) for (const t of run.turns) {
    t.target = currentId(t.target);
    t.intended = currentId(t.intended);
    for (const opt of t.check ?? []) opt.id = currentId(opt.id);
  }
  for (const c of data.controls) for (const plot of c.plots) plot.target = currentId(plot.target);
  for (const entry of data.scores) assert.deepEqual(score(data.decisions, entry.months, data.settings.minimum), entry);
  return data;
}

const run = recording();
const data = {
  ...run, viewer: build, source: archive !== undefined ? 'archive' : smoke ? 'smoke' : 'simulation',
  diagnostics: run.scores.map(({ months }) => ({
    months,
    roles: roles([...run.decisions, ...run.catalogCases], months, 'budget', run.settings.minimum),
    tradeoffs: tradeoffs(run.decisions, months, 'budget', run.settings.minimum),
  })),
  pacing: run.players.map(p => ({ seed: p.seed, policy: p.policy, limit: p.limit, ...pacing(p, run.settings.secondsPerMonth) })),
};
export type Report = typeof data;
const json = JSON.stringify(data);
const view = buildSync({
  entryPoints: [join(import.meta.dirname, 'balance', 'view.ts')], bundle: true,
  write: false, format: 'iife', target: 'es2022', minify: true,
}).outputFiles[0].text;
const page = readFileSync(join(import.meta.dirname, 'balance', 'lab.html'), 'utf8');
const html = page.replace('/*VIEW*/', () => view).replace('/*DATA*/', () => json.replaceAll('<', '\\u003c'));
if (archive === undefined) writeFileSync(output + '.json', json + '\n', { flag: 'wx' });
writeFileSync(output + '.html', html, { flag: 'wx' });
console.log(`${data.source}: game ${run.settings.core}, recorded by ${run.settings.build}. Map seeds: ${run.settings.seeds.join(', ')}.`);
console.table(data.diagnostics.map(d => ({ months: d.months, testedTypes: d.roles.filter(r => r.comparable).length,
  possibleRoles: d.roles.filter(r => r.competitive).length, ...d.tradeoffs })));
console.log(`Open ${output}.html`);
