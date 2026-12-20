import assert from 'node:assert/strict';
import test from 'node:test';
import { buildingLook, lookLevel, lookVariant } from '../../src/core/look.ts';
import { december, july, june, may, top } from './fixtures/house-growth.ts';

test('two Houses on one street: the east House needs a nearer working Shop', () => {
  const unmet = (sample: typeof may) => sample.progress.next?.checks.filter(c => !c.met).map(c => c.key);
  assert.equal(may.progress.goodMonths, 5);
  assert.deepEqual(unmet(may), []);
  assert.deepEqual(unmet(june.west), ['police', 'fire']);
  assert.deepEqual(unmet(june.east), ['shop']);
  assert.equal(june.east.progress.goodMonths, 0);
  assert.deepEqual(unmet(july), []);
  assert.equal(july.progress.goodMonths, 1);
  assert.equal(december.progress.level, 2);
  assert.equal(top.progress.next, null);
  for (const [sample, level, capacity, rate] of [
    [june.west, 2, 9, 2.5], [june.east, 1, 6, 2], [top, 3, 12, 3],
  ] as const) {
    const look = buildingLook(sample.building);
    assert.equal(lookVariant(look), sample.building.variant);
    assert.deepEqual([lookLevel(look), sample.progress.level, sample.progress.capacity, sample.progress.taxPerResident],
      [level, level, capacity, rate]);
  }
});
