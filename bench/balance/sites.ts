import { BT, BUILDINGS, type BuildingDef } from '../../src/core/catalog.ts';
import type { Drag } from '../../src/core/town.ts';
import { ON_SHORE } from '../../src/core/world.js';

// Old catalog recordings include Sheep purchases. Keep their names, not their tools.
export const PROJECT_TYPES = Object.values(BT).map((id): BuildingDef => BUILDINGS[id])
  .filter(d => d.group !== null || d.kind === 'farm');
export const BUILDABLE = PROJECT_TYPES.filter(d => d.group !== null);

export const DISTRICTS = {
  starter: 'Starter streets',
  offices: 'Office district',
  apartments: 'Apartment district',
  city: 'Established city',
};
export type District = keyof typeof DISTRICTS;
export const AGES = [1, 6];
export const CITY_AGE = 48;
export const SITES = {
  original: { name: 'Original', detail: 'The original 3 by 3 block between linked streets.' },
  streets: { name: 'Two streets', detail: 'A 3 by 3 block with streets along both the top and bottom. Six apartments can face the streets and leave the middle row for parks.' },
  pocket: { name: 'One street', detail: 'Three homes occupy the rear frontage, served by a street behind them. Six apartments need a three-tile access road inside the block. Four plus parks need a two-tile road.' },
  narrow: { name: 'Narrow lot', detail: `A cross street leaves a 2 by 3 lot. The ${BUILDINGS[BT.TOWER].name} does not fit. This is not a loss.` },
  edge: { name: 'Town edge', detail: 'The same opening and roads as Two streets. The project moves to the far end of the roads, beyond factory pollution range of the existing homes.' },
  catalog: { name: 'Full catalog', detail: 'One of each buildable type, each tried separately on the same 4 by 4 parcel. Unused space stays empty.' },
};
export type Site = keyof typeof SITES;
export const EXPANDED_SITES: Site[] = ['streets', 'pocket', 'narrow', 'edge'];
export interface Project {
  id: string;
  name: string;
  actions: Drag[];
}

export function projectName(id: string) {
  const apartments = BUILDINGS[BT.APARTMENT].name;
  const names: Record<string, string> = {
    wait: 'Build nothing', apartments: `6 ${apartments}`, four: `4 ${apartments}`,
    court: `6 ${apartments} + 3 Parks`, smallCourt: `4 ${apartments} + 2 Parks`,
    lane: `6 ${apartments} + road`, garden: `4 ${apartments} + road + 3 Parks`, parks: '3 Parks',
  };
  const name = PROJECT_TYPES.find(def => def.key === id)?.name ?? names[id];
  if (!name) throw new Error(`Unknown balance project: ${id}`);
  return name;
}

export function at(x: number, y: number) {
  return (tool: string, sx: number, sy: number, ex = sx, ey = sy): Drag =>
    ({ tool, sx: x + sx, sy: y + sy, ex: x + ex, ey: y + ey });
}

export function projectsAt(x: number, y: number, site: Site): Project[] {
  const drag = at(x, y);
  const projects: Project[] = [];
  const add = (id: string, ...actions: Drag[]) => projects.push({ id, name: projectName(id), actions });
  add('wait');
  if (site === 'catalog') {
    for (const def of BUILDABLE) {
      const offset = Math.floor((4 - def.size) / 2);
      // The parcel's water is along its far side.
      add(def.key, drag(def.key, offset, ON_SHORE.has(BT[def.key.toUpperCase() as keyof typeof BT]) ? 4 - def.size : 0));
    }
    return projects;
  }
  if (site !== 'narrow') add('tower', drag('tower', 0, 0));
  if (site === 'pocket') {
    const lane = (last: number) => [
      drag('road', 1, 0, 1, last), drag('apartment', 0, 0, 0, last), drag('apartment', 2, 0, 2, last),
    ];
    add('lane', ...lane(2));
    add('garden', ...lane(1), drag('park', 0, 2, 2, 2));
  } else {
    const end = site === 'narrow' ? 1 : 2;
    const apartments = [drag('apartment', 0, 0, end, 0), drag('apartment', 0, 2, end, 2)];
    add(end === 1 ? 'four' : 'apartments', ...apartments);
    add(end === 1 ? 'smallCourt' : 'court', ...apartments, drag('park', 0, 1, end, 1));
  }
  add('office', drag('office', 0, 0));
  add('factory', drag('factory', 0, 0));
  add('parks', site === 'narrow' ? drag('park', 0, 0, 0, 2) : drag('park', 0, 0, 2, 0));
  add('police', drag('police', 0, 0));
  return projects;
}

export function block(district: District, x: number, y: number, site: Site = 'original') {
  const drag = at(x, y);
  const pocket = site === 'pocket';
  const back = pocket || site === 'catalog' ? 7 : 6;
  const opening = [
    drag('road', 0, 2, 15, 2), drag('road', 0, back, 15, back),
    drag('road', 0, 3, 0, back - 1), drag('road', 15, 3, 15, back - 1),
  ];
  if (site !== 'original') opening.push(drag('road', 16, 2, 25, 2), drag('road', 16, 6, 25, 6));
  if (site === 'narrow') opening.push(drag('road', 8, 3, 8, 5));
  if (district === 'starter') {
    const row = pocket ? 6 : back + 1;
    opening.push(drag('house', 4, 1, 11, 1), drag('apartment', 6, row, 8, row),
      drag('shop', 9, back + 1, 12, back + 1), drag('factory', 1, 3));
  } else {
    opening.push(drag('mall', 1, 3), drag('fire', 11, 3), drag('office', 13, 3), drag('apartment', 1, 1, 14, 1));
    if (pocket) opening.push(drag('apartment', 6, 6, 8, 6), drag('apartment', 10, 8));
    else opening.push(drag('apartment', 7, back + 1, 10, back + 1));
    if (district === 'apartments') {
      opening.push(drag('apartment', 1, back + 1, 6, back + 1), drag('apartment', 11, back + 1, 14, back + 1));
    } else {
      for (const i of [1, 3, 5]) opening.push(drag('office', i, back + 1));
    }
  }
  // Grow the office district with tax receipts. Streets, homes, parks and services are all paid for.
  const phases = district === 'city' ? [11, 15, 19, 23].map((row, i) => [
    drag('road', 0, i === 0 ? back + 1 : row - 3, 0, row), drag('road', 1, row, 15, row),
    drag('apartment', 1, row - 1, 14, row - 1),
    ...[1, 3, 5, 7].map(col => drag('office', col, row + 1)),
    drag('police', 9, row + 1), drag('apartment', 11, row + 1, 14, row + 1),
    drag('park', 11, row + 2, 13, row + 2),
  ]) : [];
  // Always follow the inner homes, including in the paired town-edge comparison.
  const frontage = [6, 7, 8].flatMap(i => [1, pocket ? 6 : back + 1].map(j => ({ x: x + i, y: y + j })));
  return { opening, phases, frontage, projects: projectsAt(x + (site === 'edge' ? 23 : 6), y + 3, site) };
}
