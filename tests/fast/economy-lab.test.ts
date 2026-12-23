// The Economy Lab (bench/economy) and the balance it guards. The bands leave room for a small shift
// in play. They catch a price or tax that makes money meaningless or a new town crawl.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { DEFAULTS, playGame } from '../../bench/economy/game.ts';
import { measure } from '../../bench/economy/measures.ts';
import type { StyleId } from '../../bench/economy/mayor.ts';
import { prepare } from '../../bench/economy/pool.ts';
import { variantOf } from '../../bench/economy/tuning.ts';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';

const play = (style: StyleId, months: number) => measure(playGame({ ...DEFAULTS, style, seed: 7001, months }));

test('on the way to Town money runs short often enough to matter, but never out and never for long', () => {
  for (const [style, months, earliest, latest] of [['steady', 60, 24, 45], ['dense', 36, 12, 25]] as const) {
    const m = play(style, months), village = m.phases[1]!;
    assert.ok(village.waiting > 0.4, `${style}: something to save for in ${Math.round(100 * village.waiting)}% of months`);
    assert.ok(m.longest <= 9, `${style}: ${m.longest} months in a row with nothing built`);
    assert.ok(m.lowest >= 0 && m.red === 0, `${style}: ${m.red} losing months, lowest ${m.lowest}`);
    assert.ok(m.reached[1]! >= earliest && m.reached[1]! <= latest, `${style}: a Town in month ${m.reached[1]}`);
  }
});

test('trying other numbers changes a temporary copy of the game, and a change that misses is an error', async () => {
  const office = BUILDINGS[BT.OFFICE].cost + 1;
  const { root, done } = prepare(variantOf({ name: 'Offices', cost: { office }, residentTax: [3, 4, 5], config: { TAX_PER_WORKER: 9 } }));
  try {
    const source = (file: string) => import(pathToFileURL(join(root, 'src/core', file)).href);
    const catalog = await source('catalog.ts'), config = await source('config.js');
    assert.deepEqual([catalog.BUILDINGS[BT.OFFICE].cost, catalog.HOUSE_LEVELS[3].taxPerResident, config.TAX_PER_WORKER], [office, 5, 9]);
    assert.equal(catalog.BUILDINGS[BT.MALL].cost, BUILDINGS[BT.MALL].cost);
    assert.ok(!readFileSync(new URL('../../src/core/catalog.ts', import.meta.url), 'utf8').includes(`cost: ${office},`));
  } finally {
    done();
  }
  assert.ok(!existsSync(root));
  assert.throws(() => variantOf({ name: 'Typo', cost: { offices: 1 } }), /no catalog entry/);
  assert.throws(() => variantOf({ name: 'Homes', jobs: { house: 1 } }), /has no jobs/);
  assert.throws(() => prepare({ name: 'Stale', set: [{ file: 'config.js', from: 'TAX_PER_NOBODY', to: '' }] }), /exactly once/);
  assert.ok(!readdirSync(tmpdir()).some(name => name.startsWith(`tilebury-economy-${process.pid}-`)), 'a failed change left its copy behind');
});
