// Visit the visible town back to front, without looking up images or drawing on a canvas.
import { HEIGHT_STEP, LAND_Z } from '../core/config.js';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, decoLook, vehicleLook, viewKey } from '../core/look.ts';
import type { Building } from '../core/town.ts';
import { clamp, rotRectX, rotRectY, rotX, rotY } from '../core/util.js';
import { DUST, FLAME, LEFT_EDGE, RIGHT_EDGE, SMOKE, SOOT, type FrameList } from './frame.ts';
import type { FarmDriver } from './farms/farm-driver.ts';
import type { HouseDriver } from './houses/house-sprites.ts';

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
    farms?: FarmDriver;
    houses?: HouseDriver;
  };
  N: number;
  rot: number;
  v: { T: number; zk: number };
  wtile(a: number, b: number): number;
  vh(a: number, b: number): number;
  onScreen(a: number, b: number, below: number): boolean;
  bva(b: Building): number;
  bvb(b: Building): number;
}
interface Range { a0: number; a1: number; b0: number; b1: number }

// Reuse the storage even when the next town is smaller, without keeping old objects alive.
class Diagonal {
  ids: number[] = [];
  cars: number[] = [];
  particles: number[] = [];
  nBuildings = 0;
  nCars = 0;
  nParticles = 0;
}

function growth(age: number): number {
  if (age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

function building(
  list: FrameList, bl: Building, a: number, b: number, d: number,
  rot: number, clock: number, farms?: FarmDriver, houses?: HouseDriver,
): void {
  const farm = farms ? farms.look(bl) : 0;
  const house = !farm && houses ? houses.look(bl, clock) : 0;
  const key = viewKey(farm || house || buildingLook(bl), rot), light = bl.occ > 0 ? LIGHT_LIT : LIGHT_DARK;
  const pop = house && houses ? houses.scaleY(bl, clock) : 1;
  const z = LAND_Z + bl.base * HEIGHT_STEP;
  const scaleY = farm && farms ? farms.scaleY(bl) : pop !== 1 ? pop : growth(clock - bl.born);
  if (bl.size === 1) {
    list.sprite(key, light, a, b, z, d, 1, scaleY);
    return;
  }
  // The two center columns meet at the front corner. Each step back adds one half-tile
  // column on either side, at the depth of the frontmost tile under that column.
  const center = a - b, back = a + b + 2 * (bl.size - 1) - d;
  if (back === 0) {
    list.slice(key, light, a, b, z, d, scaleY, center - 1, center, 0);
  } else {
    const left = center - 1 - back, right = center + back, outer = back === bl.size - 1;
    list.slice(key, light, a, b, z, d, scaleY, left, left, outer ? LEFT_EDGE : 0);
    list.slice(key, light, a, b, z, d, scaleY, right, right, outer ? RIGHT_EDGE : 0);
  }
}

export class Scene {
  private rows: Diagonal[] = [];

  emit(view: SceneView, r: Range, list: FrameList): void {
    const { game, N, v, rot } = view, { world, clock, farms, houses } = game;
    const cars = game.cars.list, parts = game.particles.list, rows = this.rows;
    while (rows.length < 2 * N - 1) rows.push(new Diagonal());
    for (const row of rows) row.nBuildings = row.nCars = row.nParticles = 0;
    farms?.prepare(N, rot, r);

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
        if (id) {
          const bl = world.buildings.get(id)!;
          if (bl.size === 1 && view.onScreen(a, b, 7 * v.zk + v.T)) building(list, bl, a, b, d, rot, clock, farms, houses);
        }
        const dv = world.deco[i];
        if (dv && view.onScreen(a, b, v.T)) {
          const z = LAND_Z + HEIGHT_STEP * (view.vh(a, b) + view.vh(a + 1, b) + view.vh(a + 1, b + 1) + view.vh(a, b + 1)) / 4;
          list.sprite(viewKey(decoLook(dv), 0), LIGHT_DARK, a, b, z, d, 1);
        }
      }
      const row = rows[d];
      for (let j = 0; j < row.nBuildings; j++) {
        const bl = world.buildings.get(row.ids[j])!;
        building(list, bl, view.bva(bl), view.bvb(bl), d, rot, clock, farms, houses);
      }
      farms?.emit(list, d);
      for (let j = 0; j < row.nCars; j++) {
        const c = cars[row.cars[j]], a = rotX(rot, N, c.x, c.y), b = rotY(rot, N, c.x, c.y);
        const look = vehicleLook(c.kind || 'car', c.color, !!c.siren && blink, c.dir);
        list.sprite(viewKey(look, rot), LIGHT_DARK, a - 0.5, b - 0.5, c.z, d, c.alpha);
      }
      for (let j = 0; j < row.nParticles; j++) {
        const p = parts[row.particles[j]];
        list.effect(PARTICLES[p.kind], rotX(rot, N, p.x, p.y), rotY(rot, N, p.x, p.y), p.z, d, p.a, p.r);
      }
    }
  }
}
