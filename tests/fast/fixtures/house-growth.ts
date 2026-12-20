// Shared 3.4 example. Both ends of one street have happy residents, parks and jobs.
// The west Shop is one tile from the west House and nine from the east House, out
// of its six-tile reach. In July a second staffed Shop opens beside the east House.
// Hold the other conditions fixed to isolate that one change.
import { BT } from '../../../src/core/catalog.ts';
import { LABOR_SHARE } from '../../../src/core/economy.ts';
import { NEW_HOUSE, afterHouseMonth, assessHouse, type HouseState, type Nearby } from '../../../src/core/houses.ts';

const west = { id: 1, type: BT.HOUSE, size: 1, x: 4, y: 9, variant: 2, occ: 6, happy: 76, fire: 0, house: NEW_HOUSE };
const east = { ...west, id: 2, x: 14, happy: 68 };
const block = { shop: true, park: true, police: false, fire: false };
const street = { labor: (west.occ + east.occ) * LABOR_SHARE, jobs: 8, jobless: 0 };

// Art: buildingLook(example.building) uses the existing level bits, not variant or farm stage.
// Inspector: example.progress holds the checks, months, capacity and tax at this instant.
function snapshot(b: typeof west, near: Nearby, months: number, jobs = street.jobs) {
  const net = { ...street, jobs };
  let house: HouseState = b.house;
  for (let i = 0; i < months; i++) house = afterHouseMonth(assessHouse({ ...b, house }, near, net));
  const building = { ...b, house };
  return { building, progress: assessHouse(building, near, net) };
}

export const may = snapshot(west, block, 5);
export const june = {
  west: snapshot(may.building, block, 1),
  east: snapshot(east, { ...block, shop: false }, 6),
};
export const july = snapshot(june.east.building, block, 1, 16);
export const december = snapshot(july.building, block, 5, 16);
// With both services and higher happiness, another twelve good months bring level 3.
export const top = snapshot({ ...december.building, happy: 75 }, { ...block, police: true, fire: true }, 12, 56);
