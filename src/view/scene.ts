// Visit the visible town back to front, without looking up images or drawing on a canvas.
import { BT, HEIGHT_STEP, LAND_Z } from '../core/config.js';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, decoLook, vehicleLook, viewKey } from '../core/look.ts';
import type { Building } from '../core/town.ts';
import { rotRectX, rotRectY, rotX, rotY } from '../core/util.js';
import type { BuildingAppearance } from './appearance.ts';
import { MAX_BUILDING_HEIGHT } from './building-geometry.ts';
import { DUST, FLAME, LEFT_EDGE, RIGHT_EDGE, SMOKE, SOOT, WASH_ALPHA, growth, type FrameList } from './frame.ts';
import type { StreetArt } from './street/street-art.ts';

const PARTICLES = { dust: DUST, soot: SOOT, smoke: SMOKE, flame: FLAME } as const;
interface Car {
  x: number; y: number; z: number; alpha: number;
  kind?: string; color: number; dir: number; siren?: boolean;
}
interface Particle {
  kind: keyof typeof PARTICLES;
  x: number; y: number; z: number; a: number; r: number;
  bx: number; by: number; bs: number;
}
interface SceneView {
  game: {
    world: { buildings: ReadonlyMap<number, Building>; bld: ArrayLike<number>; deco: ArrayLike<number> };
    clock: number;
    cars: { list: readonly Car[] };
    particles: { list: readonly Particle[] };
    appearance?: BuildingAppearance;
    street?: Pick<StreetArt, 'prepare' | 'emit'> & Partial<Pick<StreetArt, 'has' | 'emitUntil'>> & { covers?(x: number, y: number): boolean };
  };
  N: number;
  rot: number;
  v: { T: number; zk: number };
  wtile(a: number, b: number): number;
  vh(a: number, b: number): number;
  onScreen(a: number, b: number, below: number): boolean;
  bva(b: Building): number;
  bvb(b: Building): number;
  bridges?: Railings;
  // A data view's wash over building b: its tint (Silhouettes.colors in frame.ts), or -1 for none.
  washOf?(b: Building): number;
}
interface Range { a0: number; a1: number; b0: number; b1: number }
// Bridge railings (bridges.ts): a tile's back railings before the cars on its diagonal, its
// front railings after them.
interface Railings {
  prepare(view: SceneView, r: Range): void;
  emit(list: FrameList, d: number, front: boolean): void;
}

// Reuse the storage even when the next town is smaller, without keeping old objects alive.
class Diagonal {
  ids: number[] = [];
  cars: number[] = [];
  particles: number[] = [];
  nBuildings = 0;
  nCars = 0;
  nParticles = 0;
}

// A tint of 0 or more washes each of the building's records in that color.
function building(
  list: FrameList, bl: Building, a: number, b: number, d: number,
  rot: number, clock: number, appearance?: BuildingAppearance, tint = -1,
): void {
  const key = viewKey(appearance?.frameLook(bl) ?? buildingLook(bl), rot);
  const light = appearance ? appearance.frameLight(bl) : bl.occ > 0 ? LIGHT_LIT : LIGHT_DARK;
  const z = LAND_Z + bl.base * HEIGHT_STEP;
  const scaleY = appearance?.scaleY(bl) ?? growth(clock - bl.born);
  if (bl.size === 1) {
    list.sprite(key, light, a, b, z, d, 1, scaleY);
    if (tint >= 0) list.wash(tint, WASH_ALPHA);
    return;
  }
  // The two center columns meet at the front corner. Each step back adds one half-tile
  // column on either side, at the depth of the frontmost tile under that column.
  const center = a - b, back = a + b + 2 * (bl.size - 1) - d;
  if (back === 0) {
    list.slice(key, light, a, b, z, d, scaleY, center - 1, center, 0);
    if (tint >= 0) list.wash(tint, WASH_ALPHA);
  } else {
    const left = center - 1 - back, right = center + back, outer = back === bl.size - 1;
    list.slice(key, light, a, b, z, d, scaleY, left, left, outer ? LEFT_EDGE : 0);
    if (tint >= 0) list.wash(tint, WASH_ALPHA);
    list.slice(key, light, a, b, z, d, scaleY, right, right, outer ? RIGHT_EDGE : 0);
    if (tint >= 0) list.wash(tint, WASH_ALPHA);
  }
}

function vehicle(list: FrameList, c: Car, a: number, b: number, d: number, rot: number, blink: boolean): void {
  const look = vehicleLook(c.kind || 'car', c.color, !!c.siren && blink, c.dir);
  list.sprite(viewKey(look, rot), LIGHT_DARK, a - 0.5, b - 0.5, c.z, d, c.alpha);
}

// A diagonal's cars back to front (a + b), keeping the list's order for ties.
function sortCars(row: Diagonal, cars: readonly Car[], rot: number, N: number): void {
  const ids = row.cars;
  for (let i = 1; i < row.nCars; i++) {
    const id = ids[i], c = cars[id], key = rotX(rot, N, c.x, c.y) + rotY(rot, N, c.x, c.y);
    let j = i - 1;
    for (; j >= 0; j--) {
      const o = cars[ids[j]];
      if (rotX(rot, N, o.x, o.y) + rotY(rot, N, o.x, o.y) <= key) break;
      ids[j + 1] = ids[j];
    }
    ids[j + 1] = id;
  }
}

export class Scene {
  private rows: Diagonal[] = [];

  emit(view: SceneView, r: Range, list: FrameList): void {
    const { game, N, v, rot } = view, { world, clock, appearance } = game;
    const cars = game.cars.list, parts = game.particles.list, rows = this.rows;
    while (rows.length < 2 * N - 1) rows.push(new Diagonal());
    for (const row of rows) row.nBuildings = row.nCars = row.nParticles = 0;
    appearance?.prepare(N, rot, r);
    game.street?.prepare(N, rot, r);
    const rails = view.bridges;
    rails?.prepare(view, r);

    let dMin = r.a0 + r.b0, dMax = r.a1 + r.b1;
    for (const bl of world.buildings.values()) {
      const s = bl.size;
      if (s < 2) continue;
      const a = view.bva(bl), b = view.bvb(bl);
      if (a + s <= r.a0 || a > r.a1 || b + s <= r.b0 || b > r.b1) continue;
      // Include the entire building even if only the back of its footprint is in range.
      const first = a + b + s - 1, front = a + b + 2 * (s - 1);
      dMin = Math.min(dMin, first);
      dMax = Math.max(dMax, front);
      for (let d = first; d <= front; d++) {
        const row = rows[d];
        row.ids[row.nBuildings++] = bl.id;
      }
    }
    for (let j = 0; j < cars.length; j++) {
      const c = cars[j];
      const d = Math.floor(rotX(rot, N, c.x, c.y)) + Math.floor(rotY(rot, N, c.x, c.y));
      if (d >= dMin && d <= dMax) rows[d].cars[rows[d].nCars++] = j;
    }
    for (let j = 0; j < parts.length; j++) {
      const p = parts[j];
      // The drifting plume replaces this stack's stock puff, not particles from
      // fires, farms or other factories. Leave the particle system untouched.
      if (p.kind === 'smoke' && p.bs && game.street?.covers?.(p.bx, p.by)) continue;
      // Smoke and fire belonging to a building stay in front of it even as they drift.
      const d = p.bs
        ? rotRectX(rot, N, p.bx, p.by, p.bs) + rotRectY(rot, N, p.bx, p.by, p.bs) + 2 * (p.bs - 1)
        : Math.floor(rotX(rot, N, p.x, p.y)) + Math.floor(rotY(rot, N, p.x, p.y));
      if (d >= dMin && d <= dMax) rows[d].particles[rows[d].nParticles++] = j;
    }

    const blink = Math.floor(clock * 4) % 2 === 0;
    for (let d = dMin; d <= dMax; d++) {
      const aLo = Math.max(r.a0, d - r.b1), aHi = Math.min(r.a1, d - r.b0);
      for (let a = aLo; a <= aHi; a++) {
        const b = d - a, i = view.wtile(a, b), id = world.bld[i];
        // A building hides what was on its lot, except the wild trees a Park keeps: they stand
        // on its lawn, which leaves them room (sprites.js modelPark), on top of its foundation
        // where the ground slopes.
        let open = !id, lawn = -1;
        if (id) {
          const bl = world.buildings.get(id)!;
          if (bl.size === 1 && view.onScreen(a, b, MAX_BUILDING_HEIGHT * v.zk + v.T)) {
            building(list, bl, a, b, d, rot, clock, appearance, view.washOf?.(bl) ?? -1);
          }
          open = bl.type === BT.PARK;
          lawn = bl.base;
        }
        const dv = world.deco[i];
        if (dv && open && view.onScreen(a, b, v.T)) {
          const z = LAND_Z + HEIGHT_STEP * (lawn >= 0 ? lawn : (view.vh(a, b) + view.vh(a + 1, b) + view.vh(a + 1, b + 1) + view.vh(a, b + 1)) / 4);
          list.sprite(viewKey(decoLook(dv), 0), LIGHT_DARK, a, b, z, d, 1);
        }
      }
      const row = rows[d];
      for (let j = 0; j < row.nBuildings; j++) {
        const bl = world.buildings.get(row.ids[j])!;
        building(list, bl, view.bva(bl), view.bvb(bl), d, rot, clock, appearance, view.washOf?.(bl) ?? -1);
      }
      rails?.emit(list, d, false);
      appearance?.emit(list, d);
      const street = game.street;
      if (row.nCars && street?.has?.(d) && street.emitUntil) {
        // Fans, squirrels and rioters share the road with the cars: one painter's order for both.
        sortCars(row, cars, rot, N);
        for (let j = 0; j < row.nCars; j++) {
          const c = cars[row.cars[j]], a = rotX(rot, N, c.x, c.y), b = rotY(rot, N, c.x, c.y);
          street.emitUntil(list, d, a + b);
          vehicle(list, c, a, b, d, rot, blink);
        }
        street.emit(list, d);
      } else {
        street?.emit(list, d);
        for (let j = 0; j < row.nCars; j++) {
          const c = cars[row.cars[j]];
          vehicle(list, c, rotX(rot, N, c.x, c.y), rotY(rot, N, c.x, c.y), d, rot, blink);
        }
      }
      rails?.emit(list, d, true);
      for (let j = 0; j < row.nParticles; j++) {
        const p = parts[row.particles[j]];
        list.effect(PARTICLES[p.kind], rotX(rot, N, p.x, p.y), rotY(rot, N, p.x, p.y), p.z, d, p.a, p.r);
      }
    }
  }
}
