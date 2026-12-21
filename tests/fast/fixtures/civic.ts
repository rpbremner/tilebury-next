import { stadiumUse } from '../../../src/core/matches.ts';
import { Town, type Building, type Mode } from '../../../src/core/town.ts';
import { Ledger, assertRules, use } from '../lib/towns.ts';

// Two approaches to the same Stadium. No planted population, tickets or
// extra money. Pass the saved town to a preview; keep the live city's locks.
export function civicTown(mode: Mode = 'budget') {
  const town = new Town({ settings: { fires: false, dayNight: true, allBuildingsUnlocked: false } });
  town.newCity({ name: 'Park Street', size: 'small', style: 'island', relief: 'flat', mode, seed: 243, year: 2031 });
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

if (import.meta.main) {
  const { town, to, hall, stadium, shop, park } = civicTown();
  console.log({ hall: hall.id, stadium: stadium.id, shop: shop.id, park: park.id });
  for (const tick of [16, 32, 48, 64]) {
    const use = to(tick);
    console.log(tick, use, town.sim.operations.get(shop.id), town.funds);
  }
}
