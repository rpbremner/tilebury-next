// node bench/economy.ts --help
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { BUILDINGS } from '../src/core/catalog.ts';
import { LANDSCAPES, MAP_SIZES, RELIEF } from '../src/core/config.js';
import { DEFAULTS, type Game } from './economy/game.ts';
import { STYLES, type StyleId } from './economy/mayor.ts';
import { runAll, type Job, type Variant } from './economy/pool.ts';
import { gameRows, taxRows, trialRows } from './economy/report.ts';
import type { Outcome, TaxTrial } from './economy/trials.ts';
import { variantOf, type Tuning } from './economy/tuning.ts';

const { values } = parseArgs({ options: {
  help: { type: 'boolean' },
  trials: { type: 'boolean' },
  taxes: { type: 'boolean' },
  against: { type: 'string' },
  tuning: { type: 'string' },
  styles: { type: 'string' },
  seeds: { type: 'string', default: '101,303,505' },
  months: { type: 'string', default: String(DEFAULTS.months) },
  pace: { type: 'string', default: String(DEFAULTS.pace) },
  size: { type: 'string', default: DEFAULTS.size },
  landscape: { type: 'string', default: DEFAULTS.landscape },
  relief: { type: 'string', default: DEFAULTS.relief },
  residents: { type: 'string', default: '450,1500,3500,6000' },
  only: { type: 'string' },
  by: { type: 'boolean' },
  label: { type: 'string' },
} });
if (values.help) {
  console.log(`Tilebury Economy Lab
  node bench/economy.ts             Seven simulated mayors play whole Budget games (about half a minute)
  node bench/economy.ts --trials    What each building does when it's the only thing added to a town
  node bench/economy.ts --taxes     Three years at each tax rate in the same towns
  --against COMMIT                  Also play that version of the game, with the same mayors and maps
                                    (from December 23, 2026 on: earlier ones have their own copy)
  --tuning FILE.json                Also try other numbers without editing the game, for example
                                    { "name": "Cheaper offices", "cost": { "office": 3000 } }
                                    bench/economy/tuning.ts lists what a file can change.
  --by                              A row for each mayor instead of one for all of them
  --seeds 11,29 --months 60 --pace 4 --size medium --landscape coast --relief hilly
                                    --pace is commands a month. A month lasts 8 seconds at normal speed,
                                    so one command every 4 seconds is 2, or 0.5 at the fastest speed.
  --styles ${Object.keys(STYLES).join(',')}
  --residents 450,1500              Town sizes for --trials and --taxes
  --only library,school             Some of the buildings for --trials
  --label NAME                      Keep every month or trial in bench/results/economy-NAME.json. Never overwrites.
These runs use most processor cores, so check with the coordinator first. A mayor that understands
the previews is not a person: use this to find prices that can't work, then ask players. Mayors never
rebuild, so once a map runs out of sites their treasuries overstate what a player would have.`);
  process.exit(0);
}

const list = (text: string) => text.split(',').map(s => s.trim()).filter(Boolean);
const numbers = (name: string, text: string) => list(text).map(s => {
  assert.ok(/^\d+$/.test(s), `Expected whole numbers for --${name}, not "${s}"`);
  return Number(s);
});
const choice = (name: string, value: string, of: object) => {
  assert.ok(Object.hasOwn(of, value), `--${name} is one of ${Object.keys(of).join(', ')}`);
  return value;
};
assert.ok(!(values.trials && values.taxes), 'Run --trials and --taxes separately');
const mode = values.trials ? 'trial' : values.taxes ? 'taxes' : 'game';
const styles = list(values.styles ?? (mode === 'game' ? Object.keys(STYLES).join(',') : 'steady,cozy,dense')) as StyleId[];
for (const style of styles) choice('styles', style, STYLES);
const seeds = numbers('seeds', values.seeds), [months] = numbers('months', values.months), pace = Number(values.pace);
assert.ok(months > 0 && pace > 0, 'Use positive numbers for --months and --pace');
assert.ok(values.label === undefined || /^[\w-]+$/.test(values.label), 'Use letters, digits, _ or - for --label');
const output = values.label && join(import.meta.dirname, 'results', `economy-${values.label}.json`);
assert.ok(!output || !existsSync(output), `Results named "${values.label}" exist. Choose a new --label.`);
const map = { size: choice('size', values.size, MAP_SIZES), landscape: choice('landscape', values.landscape, LANDSCAPES), relief: choice('relief', values.relief, RELIEF) };

const only = values.only && list(values.only);
if (only) for (const key of only) assert.ok(Object.values(BUILDINGS).some(d => d.key === key), `No building is called "${key}"`);
const jobs: Job[] = mode === 'game'
  ? styles.flatMap(style => seeds.map(seed => ({ kind: mode, args: { ...DEFAULTS, ...map, style, seed, months, pace } })))
  : numbers('residents', values.residents).toSorted((a, b) => b - a) // the longest first, so that no core waits at the end
    .flatMap(residents => styles.flatMap(style => seeds.map(seed => ({ kind: mode, args: { style, seed, residents, only } }))));

const git = (...args: string[]) => execFileSync('git', ['--no-pager', ...args], { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
const build = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', '../src/core', 'economy', 'economy.ts') ? ' (local changes)' : '');
interface Version { readonly name: string; readonly commit?: string; readonly variant?: Variant }
const versions: Version[] = [{ name: 'now' }];
if (values.against) versions.unshift({ name: values.against, commit: git('rev-parse', '--verify', `${values.against}^{commit}`) });
if (values.tuning) {
  const tuning: Tuning = JSON.parse(readFileSync(values.tuning, 'utf8'));
  versions.push({ name: tuning.name, variant: variantOf(tuning) });
}

const results: Record<string, unknown[]> = {}, tables: Record<string, Record<string, unknown>> = {};
const start = performance.now();
for (const { name, commit, variant } of versions) {
  const found = await runAll<unknown>(jobs, variant, commit);
  results[name] = found;
  const rows = mode === 'game' ? gameRows(found as Game[], !!values.by)
    : mode === 'trial' ? trialRows((found as Outcome[][]).flat()) : taxRows(found as TaxTrial[]);
  // Trials have a row for each building, so each version gets a table of its own.
  if (mode === 'trial' && versions.length > 1) { console.log(name); console.table(rows); }
  else for (const [row, cells] of Object.entries(rows)) tables[versions.length === 1 ? row : row === 'all' ? name : `${name}: ${row}`] = cells;
}
if (Object.keys(tables).length) console.table(tables);
console.log(`Game ${build}, ${jobs.length} runs each, maps ${seeds.join(', ')}, ${((performance.now() - start) / 1000).toFixed(0)} seconds.`);
if (output) {
  mkdirSync(join(import.meta.dirname, 'results'), { recursive: true });
  writeFileSync(output, `${JSON.stringify({ build, versions, jobs, results })}\n`, { flag: 'wx' });
  console.log(`Saved bench/results/economy-${values.label}.json`);
}
