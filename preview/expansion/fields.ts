import assert from 'node:assert/strict';
import { LAND_Z, ZK } from '../../src/core/config.js';
import { Town } from '../../src/core/town.ts';
import { assertRules, findSite, Ledger, use } from '../../tests/fast/lib/towns.ts';

// No preset residents, farm progress, grants or stories. Let the first shift
// staff the shop, leaving the far end of the street without a store.
export function farmCountry() {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Farm Country', size: 'vast', style: 'river', relief: 'flat', seed: 243, year: 2031, mode: 'budget' });
  const { x, y } = findSite(town, 27, 16), ledger = new Ledger(town);
  function build(tool: string, left: number, top: number, right = left, bottom = top) {
    assert.ok(use(town, tool, x + left, y + top, x + right, y + bottom), `${tool} at ${left},${top}`);
  }
  build('road', 1, 5, 25, 5);
  build('road', 1, 10, 25, 10);
  for (const col of [1, 12, 25]) build('road', col, 6, col, 9);
  build('office', 13, 3);
  build('shop', 7, 6);
  build('park', 8, 6, 10, 7);
  build('park', 19, 6, 20, 7);
  build('apartment', 5, 6, 6, 6);
  build('apartment', 21, 6, 22, 6);
  build('house', 3, 9, 10, 9);
  build('house', 14, 9, 23, 9);
  build('house', 15, 6, 18, 6);
  build('house', 15, 4, 21, 4);
  build('crop_farm_4', 2, 1);
  build('livestock_farm_3', 6, 2);
  build('crop_farm_3', 9, 2);
  build('livestock_farm_2', 23, 3);
  build('livestock_farm_4', 4, 11);
  build('crop_farm_3', 8, 11);
  build('livestock_farm_3', 13, 11);
  build('crop_farm_4', 16, 11);
  build('livestock_farm_2', 21, 11);
  assertRules(town, ledger, 'Farm Country');
  ledger.stop();
  const camera = { u: (x + 13 - y - 8) / 2, v: (x + 13 + y + 8) / 4 - LAND_Z * ZK, rot: 0, zoom: 50 };
  return { id: 'farm-country', label: town.name, save: { ...town.toSave(), camera }, compact: { zoom: 26 } };
}
