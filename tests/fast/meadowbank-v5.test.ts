import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BT, SIM_STEP } from '../../src/core/config.js';
import type { FarmState } from '../../src/core/farms.ts';
import { Town, type Building } from '../../src/core/town.ts';
import { apartment, farm, newsEvent, savedFarm } from './fixtures/sheep-trade.ts';
import { Ledger, assertRules } from './lib/towns.ts';

// Frozen on d51f5f8: meadowbank(), to(95), town.update(SIM_STEP / 2, 1), then town.toSave().
// This city must still open when the tools for placing farms change.
test('v5 Meadowbank keeps the April receipt and settles its pending June trade exactly once', () => {
  const save = JSON.parse(readFileSync(new URL('./fixtures/meadowbank-v5.json', import.meta.url), 'utf8'));
  assert.equal(save.v, 5);
  const town = new Town({ settings: { fires: false, dayNight: true } });
  const ledger = new Ledger(town), plot = (): Building => town.world.buildings.get(farm.id);
  ledger.expected = save.funds;
  town.fromSave(save);
  assert.equal(plot().type, BT.SHEEP_FARM_3);
  assert.deepEqual(plot().farm, { ...savedFarm, tradeIn: 1 });
  assert.deepEqual(town.news.items, [newsEvent.item]);
  assert.deepEqual(town.rng.toSave(), save.rng);
  assert.deepEqual([town.month, town.sim.tick, town.simAcc], [5, 95, SIM_STEP / 2]);
  assertRules(town, ledger, 'reopened in June');

  town.update(SIM_STEP / 4, 1);
  assert.equal(town.sim.tick, 95);
  assert.equal(ledger.events.length, 0);
  town.update(SIM_STEP / 4, 1);
  const june = {
    farmTile: 339, tradeNumber: 2, month: 5, year: 2026,
    partnerId: apartment.id, partnerType: BT.APARTMENT, partnerTile: 533, itemId: 'practice-pad', lean: 'music',
  } as const;
  const barn: FarmState = { stage: 2, tradeIn: 2, receipts: [...savedFarm.receipts, june] };
  assert.deepEqual([town.month, town.sim.tick, town.simAcc], [6, 96, 0]);
  assert.deepEqual(plot().farm, barn);
  assert.deepEqual(town.news.items, [newsEvent.item, { ...newsEvent.item, id: 2, month: 5, receipt: june }]);
  assert.deepEqual(ledger.months.map(m => m.tick), [96]);
  assert.equal(ledger.events.filter(e => e.type === 'news' && e.item.kind === 'trade').length, 1);
  assert.deepEqual(ledger.events.filter(e => e.type === 'flock').map(e => e.trip.tradeNumber), [2]);

  const settled = town.toSave(), count = ledger.events.length;
  town.fromSave(JSON.parse(JSON.stringify(settled)));
  town.endMonth(999);
  assert.deepEqual(town.toSave(), settled);
  town.update(SIM_STEP, 1);
  assert.deepEqual(plot().farm, barn);
  assert.equal(ledger.events.length, count, 'no replay');
  assertRules(town, ledger, 'reopened after settlement');
});
