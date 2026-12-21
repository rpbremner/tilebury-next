/* Traffic vehicles beyond the car, police car and fire engine (sprites.js drawVehicle): the city
   bus, the ambulance and the freight truck, for car records of kind 'bus', 'ambulance' and
   'freight' (look.ts VEHICLE_KINDS). Each is the district art's own vehicle (districts/kit.ts
   vehicle), so a bus leaving the Bus Depot, the Clinic's ambulance and a truck from the Freight
   Yard look the same on the road as in the yard.

   Drawn like drawVehicle: centered at (0.5, 0.5) of a one-tile sprite, toward direction `dir`
   (0 north, 1 east, 2 south, 3 west). Headlights, tail lights and the bus's destination sign
   show at night, the bus's windows light when the sprite is painted with lights, and the
   ambulance's light bar flashes with `flash`. The variant (the car record's color) picks a
   livery. Half lengths for traffic spacing: VEHICLE_HALF_LENGTH. */
import { convexHull } from '../core/util.js';
import { FLEET_HALF_LENGTH } from '../core/config.js';
import { SHADOW_DX, SHADOW_DY } from './building-geometry.ts';
import { CAR_PAINT, DistrictModel, vehicle, type VehicleLook } from './districts/kit.ts';
import { orderParts, type Painter } from './farms/model.ts';

export const FLEET_KINDS: readonly string[] = ['bus', 'ambulance', 'freight'];
// Half of each vehicle's length in tiles, as traffic.js HALF_LENGTH keeps them for the others.
export const VEHICLE_HALF_LENGTH: Readonly<Record<string, number>> = FLEET_HALF_LENGTH;

const BUS_LIVERIES = ['#2f6fbf', '#2f8f6f'] as const;     // the Bus Depot's two fleets
const TRAILERS = ['#eceae4', '#dfe3e6', '#f2efe6', '#d9dcd5'] as const;
const STRIPES = ['#d64545', '#2f6fbf', '#3f8a4c', '#e8833a', '#2e3238'] as const;

export function fleetLook(kind: string, color: number, flash: boolean): VehicleLook {
  const k = Math.max(0, Math.trunc(color));
  switch (kind) {
    case 'bus':
      return { L: 2 * FLEET_HALF_LENGTH.bus, W: 0.2, H: 0.22, body: BUS_LIVERIES[k % BUS_LIVERIES.length], roof: '#f4f4f0', band: [0.12, 0.21],
        stripe: [0.05, 0.075, '#f4c542'], sign: '#ffb84d' };
    case 'ambulance':
      return { L: 2 * FLEET_HALF_LENGTH.ambulance, W: 0.17, H: 0.2, body: '#f6f5f1', stripe: [0.11, 0.14, '#e8833a'], cab: { L: 0.13, H: 0.15 },
        bar: ['#ff3b30', '#3b7bff', '#ff3b30'], flash };
    case 'freight':
      return { L: 2 * FLEET_HALF_LENGTH.freight, W: 0.19, H: 0.24, body: TRAILERS[k % TRAILERS.length], roof: '#f4f2ec',
        stripe: [0.2, 0.235, STRIPES[k % STRIPES.length]], cab: { L: 0.155, H: 0.2, body: CAR_PAINT[(k * 3 + 1) % CAR_PAINT.length] } };
  }
  throw new RangeError(`no fleet vehicle ${kind}`);
}

export function isFleetKind(kind: string): boolean { return FLEET_KINDS.includes(kind); }

export function drawFleetVehicle(p: Painter, kind: string, color: number, dir: number, flash: boolean): void {
  const v = fleetLook(kind, color, flash), alongX = (dir & 1) === 1, fwd = dir === 1 || dir === 2 ? 1 : -1;
  const w = alongX ? v.L : v.W, d = alongX ? v.W : v.L, x = 0.5 - w / 2, y = 0.5 - d / 2;
  if (p.night) {
    const hx = alongX ? 0.5 + fwd * (v.L / 2 + 0.24) : 0.5, hy = alongX ? 0.5 : 0.5 + fwd * (v.L / 2 + 0.24);
    p.disc(hx, hy, 0.003, 0.17, 'rgba(255,236,170,0.28)');
  }
  const h = 0.03 + v.H, sx = SHADOW_DX * h * 0.5, sy = SHADOW_DY * h * 0.5;
  const hull = convexHull([[x, y], [x + w, y], [x + w, y + d], [x, y + d], [x + sx, y + sy], [x + w + sx, y + sy], [x + w + sx, y + d + sy], [x + sx, y + d + sy]]);
  const pts: number[] = [];
  for (const [a, b] of hull) pts.push(a, b, 0.002);
  p.vpoly(pts, 'rgba(0,0,0,0.18)');
  const m = new DistrictModel(1);
  vehicle(m, 0.5, 0.5, dir, v);
  for (const q of orderParts(m.parts, p.rot, 1)) q.draw(p);
}
