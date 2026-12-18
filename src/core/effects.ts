import { BT, type BuildingDef } from './catalog.ts';

// Factors are fractions of these point values. The tests compare both the
// distances and the resulting points with real homes in Sim.step.
export const BASE_HAPPINESS = 50;
export const POINTS = {
  park: 20, shop: 12, civic: 14, nature: 10, police: 5, fire: 4,
  poll: -48, crime: -24, traffic: -12, jobless: -25, noRoad: -35, onFire: -40,
} as const;
export const VIEW_REACH = 2;

export function effectNumbers(def: BuildingDef) {
  if (def.kind === 'service') {
    const cap = def.art === BT.POLICE ? POINTS.police : POINTS.fire;
    return { reach: def.radius, fullReach: Math.round(def.radius * (1 - 1 / 1.6)), cap, closest: cap };
  }
  if (!def.effects) return null;
  const { map, radius, strength } = def.effects;
  const cap = Math.abs(POINTS[map]);
  // Nearest side-adjacent House center. Even footprints have a half-tile offset along the side.
  const distance = Math.hypot((def.size + 1) / 2, def.size % 2 ? 0 : 0.5);
  const closest = Math.round(cap * Math.min(1, strength * (1 - distance / (radius + 1))));
  return { reach: radius, closest, cap };
}
