import assert from 'node:assert/strict';
import { BT, BUILDINGS } from '../../src/core/catalog.ts';
import type { Building, Drag, Town } from '../../src/core/town.ts';
import { findSite, Ledger } from '../../tests/fast/lib/towns.ts';
import { city, month, place, projectLock, quote } from './replay.ts';
import { at, projectsAt, type Project } from './sites.ts';

export const COLUMNS = 6;
export type Opening = 'stress' | 'starter';
export interface Action extends Project {
  cost: number;
  lot: number | null;
}

// Read the actual influence fields from an isolated town instead of maintaining a second
// copy of the game's radii and falloff curves. Each building uses a different field.
function measureFields() {
  const town = city(4242, 'sandbox', false, 'large');
  const { x, y } = findSite(town, 24, 6);
  const drag = at(x, y);
  const ledger = new Ledger(town);
  place(town, ledger, [
    drag('road', 0, 2, 23, 2), drag('apartment', 9, 1, 22, 1),
    drag('factory', 0, 3), drag('office', 9, 3), drag('police', 12, 3), drag('park', 16, 3, 18, 3),
  ]);
  month(town, ledger);
  month(town, ledger);
  assert.equal(town.world.buildingAt(x + 12, y + 3).occ, BUILDINGS[BT.POLICE].jobs);
  const maps = town.sim.ensureMaps();
  const n = town.world.n;
  const sample = (field: Float32Array, col: number) => {
    for (let i = 0; i < n; i++) {
      assert.ok(!(field[i] || field[(n - 1) * n + i] || field[i * n] || field[i * n + n - 1]), 'Clipped influence field');
    }
    return (cx: number, cy: number, px: number, py: number) => {
      const a = x + col + px - cx, b = y + 3 + py - cy;
      return a >= 0 && b >= 0 && a < n && b < n ? field[b * n + a] : 0;
    };
  };
  return { factory: sample(maps[BUILDINGS[BT.FACTORY].effects.map], 0),
    office: sample(maps[BUILDINGS[BT.OFFICE].effects.map], 9),
    police: sample(maps[BUILDINGS[BT.POLICE].cover], 12), parks: sample(maps[BUILDINGS[BT.PARK].effects.map], 16) };
}
let fields: ReturnType<typeof measureFields> | undefined;

export function board(x: number, y: number, limit: number, openingType: Opening = 'stress') {
  const drag = at(x, y);
  const buildings = openingType === 'starter' ? [
    drag('office', 5, 0), drag('shop', 7, 1), drag('apartment', 4, 3, 9, 3),
  ] : [
    ...[1, 3, 5, 7, 9, 11].map(col => drag('office', col, 0)),
    drag('townhall', 13, 0), drag('police', 15, 0), drag('fire', 17, 0),
    drag('apartment', 1, 3, 12, 3),
  ];
  const opening = [
    ...[2, 4, 8].map(row => drag('road', 0, row, 19, row)),
    ...[0, 19].flatMap(col => [drag('road', col, 3), drag('road', col, 5, col, 7)]),
    ...buildings,
  ];
  const roads: Drag[] = [];
  const lots = Array.from({ length: limit }, (_, id) => {
    const top = 5 + Math.floor(id / COLUMNS) * 4;
    if (id > 0 && id % COLUMNS === 0) roads.push(
      drag('road', 0, top, 0, top + 2), drag('road', 19, top, 19, top + 2), drag('road', 0, top + 3, 19, top + 3),
    );
    const sx = x + 1 + 3 * (id % COLUMNS), sy = y + top;
    // A distant site needs every intervening street pair, not just the last row.
    return { id, x: sx, y: sy, roads: roads.slice(), projects: projectsAt(sx, sy, 'streets') };
  });
  return { opening, lots };
}
type Lot = ReturnType<typeof board>['lots'][number];

export function openingBudget(seed: number, opening: Opening) {
  const town = city(seed, 'budget', false, 'large');
  const { x, y } = findSite(town, 26, 26);
  const price = quote(town, board(x, y, 0, opening).opening);
  assert.ok(price <= town.funds, `Cannot fund the ${opening} opening`);
  return { opening, treasury: town.funds, construction: price, beforeFirstPayment: town.funds - price };
}

function residences(town: Town): Building[] {
  return [...town.world.buildings.values()].filter(b => BUILDINGS[b.type].kind === 'res');
}

export function exposedHomes(town: Town) {
  return residences(town).filter(b => town.sim.factorsFor(b).poll > 0).length;
}

// Check the whole footprint, even for an empty home. The game's happiness calculation
// samples only its center, but a builder should not knowingly put a smokestack at its wall.
function touches(x: number, y: number, size: number, test: (x: number, y: number) => boolean) {
  for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) if (test(i, j)) return true;
  return false;
}

// Offer one real, priced location per project. The builder still chooses the project.
// Looking at sites never advances a live town, spends money or consumes its randomness.
export function siteMenu(town: Town, lots: Lot[], used: Set<number>, reserve = 0): Action[] {
  const influence = fields ??= measureFields();
  const maps = town.sim.ensureMaps();
  const n = town.world.n;
  const polluted = (x: number, y: number) => maps.poll[y * n + x] > 0;
  const homes = residences(town);
  const stations: Building[] = [...town.world.buildings.values()].filter(b => b.type === BT.POLICE);
  const targets = homes.filter(b => b.occ > 0).map(b => {
    const x = b.x + (b.size >> 1), y = b.y + (b.size >> 1);
    const f = town.sim.factorsFor(b);
    // Do not duplicate a station just because staffing is temporarily low.
    const police = Math.max(f.police, ...stations.map(s => influence.police(s.x, s.y, x, y)));
    return { x, y, people: b.occ, unhappy: 1 - b.happy / 100, crime: b.crime, police, park: f.park, shop: f.shop };
  });
  const free = lots.filter(l => !used.has(l.id));
  const clean = free.filter(l => !touches(l.x, l.y, 3, polluted));
  const best = new Map<string, { action: Action; rank: number }>();
  function better(price: number, rank: number, prev: { action: Action; rank: number }) {
    const fits = price + reserve <= town.funds;
    const oldFits = prev.action.cost + reserve <= town.funds;
    if (fits !== oldFits) return fits;
    if (!fits && price !== prev.action.cost) return price < prev.action.cost;
    return rank > prev.rank || (rank === prev.rank && price < prev.action.cost);
  }
  for (const lot of free) {
    const roads = lot.roads.filter(d => !town.world.hasRoad(d.sx, d.sy));
    const connection = quote(town, roads);
    for (const p of lot.projects) {
      if (p.id === 'wait' || projectLock(town, p)) continue;
      const price = quote(town, p.actions);
      const cost = price + connection;
      const consider = (rank: number, actions: Drag[]) => {
        const prev = best.get(p.id);
        if (prev && !better(cost, rank, prev)) return;
        best.set(p.id, { rank, action: { ...p, cost, lot: lot.id, actions: [...roads, ...actions] } });
      };
      if (p.id === 'tower' || p.id === 'apartments' || p.id === 'court') {
        if (!clean.includes(lot)) continue;
        let quality = 0, parkGain = 0;
        const tower = p.id === 'tower';
        for (const row of tower ? [0] : [0, 2]) for (let i = 0; i < (tower ? 1 : 3); i++) {
          const x = lot.x + i, y = lot.y + row;
          const f = town.sim.factorsFor({ x, y, size: BUILDINGS[tower ? BT.TOWER : BT.APARTMENT].size });
          const extra = p.id === 'court' ? Math.min(1 - f.park, influence.parks(lot.x, lot.y + 1, x, y)) : 0;
          parkGain += extra;
          quality += f.park + extra + f.shop + f.civic + f.police + f.fire + f.nature - f.crime;
        }
        if (p.id === 'court' && !parkGain && !targets.some(h =>
          h.park < 1 && influence.parks(lot.x, lot.y + 1, h.x, h.y) > 0)) continue;
        consider(quality * price / cost, p.actions);
        continue;
      }
      // Small buildings can face either street and occupy either corner.
      for (const dy of p.id === 'parks' ? [0, 2] : [0, 1]) for (const dx of p.id === 'parks' ? [0] : [0, 1]) {
        const x = lot.x + dx, y = lot.y + dy;
        const d = at(x, y)(p.actions[0].tool, 0, 0, p.id === 'parks' ? 2 : 0, 0);
        if (p.id === 'factory') {
          const hit = (a: number, b: number) => influence.factory(x, y, a, b) > 0;
          if (homes.some(h => touches(h.x, h.y, h.size, hit))) continue;
          const lost = clean.filter(l => l === lot || touches(l.x, l.y, 3, hit)).length;
          // Cluster industry along the edge that leaves the most room for the next homes.
          const clearance = Math.min(...homes.map(h => Math.hypot(x + 1 - h.x - h.size / 2, y + 1 - h.y - h.size / 2)));
          consider(-lost + clearance / n, [d]);
        } else {
          let gain = 0;
          for (const h of targets) {
            if (p.id === 'parks') gain += h.people * h.unhappy * Math.min(1 - h.park, influence.parks(x, y, h.x, h.y));
            else if (p.id === 'police') gain += h.people * h.crime * Math.max(0, influence.police(x, y, h.x, h.y) - h.police);
            else gain += h.people * Math.min(1 - h.shop, influence.office(x, y, h.x, h.y));
          }
          if (gain > 0 || p.id === 'office') consider(gain * price / cost, [d]);
        }
      }
    }
  }
  return [{ id: 'wait', name: 'Build nothing', cost: 0, lot: null, actions: [] }, ...Array.from(best.values(), b => b.action)];
}
