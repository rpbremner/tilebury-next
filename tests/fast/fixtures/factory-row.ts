import { SIM_STEP, TICKS_PER_MONTH } from '../../../src/core/config.js';
import { Town, type Building, type Mode } from '../../../src/core/town.ts';
import { Ledger, assertRules, use } from '../lib/towns.ts';

// The street from the playtest, now paid for with ordinary Budget tools. It all goes up before the
// clock starts, so this town opens with more money than a new game. Neither the town nor the
// renderer knows the layout. No planted residents or outcomes.
export function factoryRow(mode: Mode = 'budget', seed = 243) {
  const town = new Town({ settings: { dayNight: true, fires: false, allBuildingsUnlocked: false } });
  town.newCity({ name: 'Factory Row', size: 'small', style: 'island', relief: 'flat', mode, seed, year: 2031 });
  if (mode === 'budget') town.funds = 40_000;
  const ledger = new Ledger(town);
  const place = (tool: string, x: number, y: number, endX = x, endY = y) => {
    if (!use(town, tool, x, y, endX, endY)) throw new Error(`Cannot build ${tool} at ${x},${y}`);
  };
  for (const [x, y, a, b] of [[13, 17, 30, 17], [11, 22, 34, 22], [13, 27, 32, 27], [13, 17, 13, 27],
    [18, 15, 18, 31], [24, 17, 24, 27], [30, 17, 30, 30], [18, 31, 23, 31], [13, 27, 13, 30]]) {
    place('road', x, y, a, b);
  }
  for (const [x, y] of [[19, 23], [19, 24], [19, 25], [19, 26], [20, 25], [20, 28], [21, 28], [22, 28], [23, 25], [23, 26]]) {
    if (town.world.deco[town.world.idx(x, y)]) place('bulldoze', x, y);
  }
  place('office', 16, 25);
  place('factory', 21, 25);
  place('apartment', 23, 24);
  place('house', 23, 23);
  place('house', 25, 23, 29, 23);
  place('apartment', 25, 21);
  place('house', 26, 21, 29, 21);
  place('house', 25, 24);
  place('park', 23, 21);
  place('park', 20, 26);
  for (const [x, y] of [[14, 20], [19, 21], [20, 21], [21, 21]]) place('shop', x, y);
  place('townhall', 16, 20);
  place('police', 14, 25);
  place('fire', 14, 28);
  place('park', 16, 23, 17, 23);
  place('park', 14, 21);
  place('house', 14, 18, 17, 18);
  place('house', 14, 23);
  place('apartment', 12, 20, 12, 21);
  place('house', 12, 23, 12, 25);
  place('house', 12, 28, 12, 30);
  place('house', 17, 31);
  place('shop', 21, 30);
  place('park', 22, 30);
  place('apartment', 20, 16);
  place('house', 21, 16, 24, 16);
  place('house', 25, 18, 28, 18);
  place('park', 29, 18);
  place('shop', 29, 19, 29, 20);
  place('apartment', 31, 20);
  place('house', 31, 21, 33, 21);
  place('house', 31, 23, 31, 26);
  place('shop', 29, 25);
  place('park', 29, 26);
  place('house', 29, 28, 29, 30);
  const at = (x: number, y: number): Building => town.world.buildingAt(x, y);
  const to = (month: number) => {
    while (town.sim.tick < month * TICKS_PER_MONTH) town.update(SIM_STEP, 1);
    assertRules(town, ledger, `Factory Row, month ${month}`);
  };
  return { town, ledger, to, at, factory: at(21, 25), office: at(16, 25) };
}

// A second small Budget opening where an occupied block really drops below
// 10%. Bulldoze the factory to see the town recover.
export function millStreet() {
  const town = new Town({ settings: { dayNight: true, fires: false } });
  town.newCity({ name: 'Mill Street', size: 'small', style: 'island', relief: 'flat', mode: 'budget', seed: 243, year: 2031 });
  if (!use(town, 'road', 19, 25, 27, 25) || !use(town, 'factory', 21, 26) ||
    !use(town, 'apartment', 21, 24, 22, 24)) throw new Error('Cannot build Mill Street');
  return town;
}

if (import.meta.main) {
  const { town, to } = factoryRow();
  const mill = millStreet();
  for (const t of [town, mill]) t.on(e => {
    if (e.type === 'news') console.log(t.name, t.sim.tick, e.item);
  });
  for (let i = 1; i <= 42; i++) {
    to(i);
    if (i <= 2) for (let j = 0; j < TICKS_PER_MONTH; j++) mill.update(SIM_STEP, 1);
  }
  console.log('Factory Row:', town.street.blocks[0], 'Culture:', town.culture);
  console.log('Mill Street:', mill.sim.stats.pop, mill.sim.stats.happy);
}
