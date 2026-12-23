import { stadiumUse } from '../../../src/core/matches.ts';
import { planVisit } from '../../../src/core/squirrels.ts';
import { Town, type Building, type Mode } from '../../../src/core/town.ts';
import { Ledger, assertRules, use } from '../lib/towns.ts';

// Two approaches to the same Stadium. No planted population or tickets, only the opening money
// for a Stadium on day one. Pass the saved town to a preview; keep the live city's locks.
export function civicTown(mode: Mode = 'budget') {
  const town = new Town({ settings: { fires: false, dayNight: true, allBuildingsUnlocked: false } });
  town.newCity({ name: 'Park Street', size: 'small', style: 'island', relief: 'flat', mode, seed: 243, year: 2031 });
  if (mode === 'budget') town.funds = 40_000;
  const ledger = new Ledger(town);
  function place(tool: string, x: number, y: number, right = x, bottom = y) {
    if (!use(town, tool, x, y, right, bottom)) throw new Error(`Cannot build ${tool} at ${x},${y}`);
    return town.world.buildingAt(x, y) as Building;
  }
  place('road', 17, 20, 30, 20);
  place('road', 17, 25, 30, 25);
  place('road', 18, 20, 18, 25);
  place('road', 29, 20, 29, 25);
  const hall = place('townhall', 19, 21);
  const park = place('park', 22, 21);
  const shop = place('shop', 23, 24);
  place('shop', 28, 21);
  for (const x of [19, 21, 22]) {
    place('apartment', x, 19);
    place('apartment', x, 26);
  }
  const stadium = place('stadium', 24, 21);
  function to(tick: number) {
    while (town.sim.tick < tick) town.update(0.125, 1);
    assertRules(town, ledger, `Park Street, tick ${tick}`);
    return stadiumUse(town, stadium.id)!;
  }
  return { town, ledger, hall, stadium, park, shop, to };
}

// Preview only. Same park selection, affected roads, notices, effects and
// end time as a calendar visit. No forced action on the production Town.
export function releaseSquirrels(town: Town) {
  const apply = planVisit(town, town.world.buildings.values());
  if (!apply) return false;
  apply(town);
  return !!town.squirrels;
}

export function squirrelTrial() {
  const street = civicTown();
  street.to(80);
  if (!releaseSquirrels(street.town)) throw new Error('No park on the road');
  return street;
}

if (import.meta.main) {
  const { town, to, hall, stadium, shop, park } = civicTown();
  console.log({ hall: hall.id, stadium: stadium.id, shop: shop.id, park: park.id });
  for (const tick of [16, 32, 48, 64, 240]) {
    const use = to(tick);
    console.log(tick, use, town.sim.operations.get(shop.id), town.funds, town.timeOfDay);
  }
  console.log('Park Street trial:', squirrelTrial().town.squirrels);
}
