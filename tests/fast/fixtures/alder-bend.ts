import assert from 'node:assert/strict';
import { SIM_STEP, TICKS_PER_MONTH } from '../../../src/core/config.js';
import { Town } from '../../../src/core/town.ts';
import { Ledger, assertRules, use } from '../lib/towns.ts';

// A Budget town grown in stages, from more opening money than a new game. The first center goes up
// at once, and the later stages keep their dates, sooner than the town's own income would allow. The
// first bridge brings produce to market; the second connects the new neighborhood to the industrial
// road out of town.
export function alderBend() {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'Alder Bend', size: 'small', style: 'river', relief: 'flat', mode: 'budget', seed: 432, year: 2031 });
  town.funds = 60_000;
  const ledger = new Ledger(town);
  function build(tool: string, ...strokes: [number, number, number?, number?][]) {
    for (const tiles of strokes) assert.ok(use(town, tool, ...tiles), `${tool} at ${tiles} with ${town.funds} left`);
  }
  function to(month: number) {
    while (town.sim.tick < month * TICKS_PER_MONTH) town.update(SIM_STEP, 1);
    assertRules(town, ledger, `Alder Bend, month ${month}`);
  }

  // Shopfronts on the square, taller buildings behind it.
  build('road', [7, 16, 24, 16], [7, 21, 24, 21], [7, 16, 7, 21], [13, 16, 13, 21],
    [18, 14, 18, 21], [24, 16, 24, 21]);
  build('tower', [14, 17]);
  build('office', [21, 14], [19, 17]);
  build('townhall', [19, 19]);
  build('town_plaza', [21, 19]);
  build('police', [16, 14]);
  build('fire', [11, 14]);
  build('apartment', [17, 17, 17, 18], [14, 15, 15, 15], [9, 15], [12, 17]);
  build('shop', [23, 20], [17, 19], [19, 15], [12, 18], [13, 22]);
  build('park', [21, 17, 22, 18], [16, 22, 17, 22]);
  build('house', [14, 20, 17, 20], [23, 17, 23, 18], [8, 17, 8, 20], [9, 20, 12, 20], [12, 19]);
  to(7);

  // Across the bend. For now there's just one way to market.
  build('road', [18, 21, 18, 31], [12, 31, 22, 31]);
  build('crop_farm_3', [19, 28]);
  build('cannery', [19, 32]);
  build('farmers_market', [22, 22]);
  build('machine_shop', [21, 32], [22, 32]);
  build('park', [19, 26], [16, 30], [8, 22, 9, 22]);
  build('shop', [15, 30], [21, 22]);
  build('house', [12, 30, 14, 30], [17, 30], [17, 26], [10, 22, 12, 22], [14, 22, 15, 22]);
  to(22);

  // A second center and a quieter street beside the woods.
  build('road', [24, 16, 31, 16], [24, 21, 31, 21], [24, 21, 24, 24], [24, 24, 31, 24],
    [31, 16, 31, 31], [22, 31, 31, 31]);
  build('mall', [28, 25]);
  build('tower', [26, 13]);
  build('apartment', [28, 17, 30, 17], [30, 15], [32, 23], [32, 28, 32, 29]);
  build('shop', [25, 15], [25, 22, 26, 22], [32, 22], [30, 28]);
  build('house', [30, 18, 30, 20], [32, 24, 32, 26], [30, 29, 30, 30]);
  to(30);

  build('sports_field', [9, 17]);
  build('clinic', [25, 17]);
  build('public_pool', [27, 18]);
  build('bus_depot', [25, 19]);
  build('woodland_park', [32, 18]);
  build('school', [28, 22]);
  build('library', [25, 25]);
  to(36);

  // Trucks leave by the south road. Raise the bank behind the kiln, not the pad.
  build('road', [18, 31, 18, 47], [18, 35, 24, 35]);
  build('raise', [19, 40, 22, 40]);
  build('trees', [19, 40, 22, 41], [23, 39, 23, 40]);
  build('cement_works', [19, 36]);
  build('freight_yard', [15, 32]);
  build('wrecking_yard', [15, 36]);
  build('fire', [23, 32]);
  build('livestock_farm_3', [15, 27]);
  to(40);
  ledger.stop();

  const operation = (x: number, y: number) => town.sim.operations.get(town.world.buildingAt(x, y).id);
  assert.ok(operation(19, 32)?.bonus && operation(22, 22)?.served, 'farm link and market');
  assert.ok(operation(19, 36)?.bonus && operation(15, 32)?.bonus, 'quarry rise and freight route');
  assert.ok(operation(9, 17)?.bonus && operation(32, 18)?.bonus, 'two teams and preserved woodland');
  return town;
}
