import assert from 'node:assert/strict';
import { TICKS_PER_MONTH } from '../../../src/core/config.js';
import { use } from '../lib/towns.ts';
import { civicTown } from './civic.ts';

// Three dates on the same Budget street, with its own calendar, ticket sales and ledger.
export function parkStreet() {
  const { town, hall, park, to } = civicTown();
  to(80);
  assert.ok(town.sim.figures.tax && hall.occ);
  const townHall = town.toSave();

  const arrival = to(312);
  assert.ok(arrival.stage === 'arrivals' && arrival.attendance > 0 && arrival.attendance < arrival.target);
  const stadium = town.toSave();

  // The old lawn is hidden under a stand of pines. Clear it and buy a joined
  // lawn at the same curb before the calendar brings the squirrels.
  to(46 * TICKS_PER_MONTH);
  assert.ok(town.demolish(park.id));
  assert.ok(use(town, 'bulldoze', 21, 21, 23, 22));
  assert.ok(use(town, 'park', 22, 21, 22, 22));
  to(47 * TICKS_PER_MONTH);
  assert.equal(town.squirrels?.parkId, town.world.buildingAt(22, 21).id);
  return { townHall, stadium, visit: town.toSave() };
}
