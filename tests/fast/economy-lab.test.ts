// The Economy Lab (bench/economy), which plays whole Budget games.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { prepare } from '../../bench/economy/pool.ts';
import { variantOf } from '../../bench/economy/tuning.ts';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';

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
