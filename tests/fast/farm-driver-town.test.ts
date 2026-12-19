import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BT, SIM_STEP, TICKS_PER_MONTH } from '../../src/core/config.js';
import { lookFamily, lookStage, lookType, lookVariant } from '../../src/core/look.ts';
import { TRADE_ITEMS } from '../../src/core/trade-items.ts';
import { FrameList, SPRITE } from '../../src/view/frame.ts';
import { FarmDriver } from '../../src/view/farms/farm-driver.ts';
import { itemArtFor } from '../../src/view/farms/items.ts';
import { ART, LOOK_ANIMAL, STAGE } from '../../src/view/farms/model.ts';
import { meadowbank } from './lib/towns.ts';

test('every trade item has its own art', () => {
  const arts = TRADE_ITEMS.map((item) => itemArtFor(item.id));
  assert.ok(arts.every((art) => art > 0), 'no item without art');
  assert.equal(new Set(arts).size, TRADE_ITEMS.length, 'no two items share art');
});

// The seeded Meadowbank towns that end in each change of use (see farms.test.ts).
const CASES = [
  [16, BT.WOOL_MILL_3, ART.WOOL_MILL, 3], [1, BT.PETTING_FARM_3, ART.PETTING_FARM, 5], [7, BT.CASINO_3, ART.CASINO, 5],
  [10, BT.STUDIO_3, ART.STUDIO, 6], [26, BT.SPACE_CENTER_3, ART.SPACE_CENTER, 3], [118, BT.LAB_3, ART.LAB, 5],
] as const;

test('the farm driver shows the flock trading, the change of use and launches in the seeded towns', () => {
  for (const [seed, type, art, trades] of CASES) {
    const { town, plot } = meadowbank(seed);
    const driver = new FarmDriver({ town, particles: { add() { return null; } }, nightFactor: () => 1 });
    const n = town.world.n, list = new FrameList();
    let cues = 0, away = 0, carried = false, flock = 0, kept = false, became = false, runners = 0, launches = 0, padEmpty = false;
    town.on((e) => {
      if (e.type === 'launch') launches++;
      if (e.type !== 'flock') return;
      cues++;
      const look = driver.look(plot());
      if (plot().type === type) kept = lookType(look) === ART.SHEEP_FARM && lookStage(look) === STAGE.GROWN;
      else if (lookStage(look) === STAGE.FLOCK_AWAY) away++;
    });
    const end = (2 + 2 * trades + (art === ART.SPACE_CENTER ? 8 : 2)) * TICKS_PER_MONTH;
    while (town.sim.tick < end) {
      town.update(SIM_STEP / 2, 1);
      driver.update(SIM_STEP / 2);
      list.clear();
      driver.prepare(n, 0, { a0: 0, a1: n - 1, b0: 0, b1: n - 1 });
      for (let d = 0; d <= 2 * n - 2; d++) driver.emit(list, d);
      let sheep = 0;
      for (let i = 0; i < list.count; i++) {
        if (list.kind[i] !== SPRITE || lookFamily(list.key[i]) !== LOOK_ANIMAL) continue;
        sheep++;
        if (lookVariant(list.key[i])) carried = true;
        assert.ok(list.z[i] > 0 && list.z[i] < 2, `seed ${seed}: a sheep at height ${list.z[i]}`);
      }
      if (plot().type !== type) flock = Math.max(flock, sheep);
      else {
        const look = driver.look(plot());
        if (lookType(look) === art) { became = true; runners = Math.max(runners, sheep); }
        if (lookStage(look) === 1 && art === ART.SPACE_CENTER) padEmpty = true;
      }
    }
    assert.equal(cues, trades, `seed ${seed}: a flock cue for every trade`);
    assert.ok(away > 0 && flock >= 6 && carried, `seed ${seed}: the flock went out and brought an item home`);
    assert.ok(kept && became && runners > 0, `seed ${seed}: the farm held until the dust, then changed with its sheep scattering`);
    if (art === ART.SPACE_CENTER) assert.ok(launches > 0 && padEmpty, 'a launch emptied the pad');
  }
});
