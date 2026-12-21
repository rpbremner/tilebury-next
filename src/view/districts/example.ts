/* A working example of the district art in the game's own pipeline, for the team adding the
   buildings and for previews. It is not imported by the game.

   drawDistrictSheet paints every key: the four views by day, the busy, closed and event stages,
   the night (staffed and not), each variant and the toolbar icon.

   buildDistrictTown builds a small town with the game's own tools, then sets district buildings on
   empty lots beside its roads as stand-in records, each turned to face its road with frontFacing
   (the catalog will place real ones). drawDistrictTown draws a view of it through the real pieces:
   a BuildingAppearance that hands district looks to districtBuildingArt (the one line stockArt
   gains on attach), the real Scene walk, SpriteCache and the Canvas back end. The ground is a plain
   stand-in for the renderer's. Building the town is the only change it makes; drawing reads it.

   In a page: const ex = buildDistrictTown();
              drawDistrictTown(canvas.getContext('2d'), ex, { width: 960, height: 640, rot: 0, night: 0 }); */
import { HEIGHT_STEP, LAND_Z, SIM_STEP, TERRAIN, TICKS_PER_MONTH, ZK } from '../../core/config.js';
import { LIGHT_DARK, LIGHT_LIT } from '../../core/look.ts';
import { footprintRange } from '../../core/terrain.js';
import { Town, type Building } from '../../core/town.ts';
import { clamp, hexRgb, mixRgb, rgbCss, rotRectX, rotRectY, rotX, rotY } from '../../core/util.js';
import { BuildingAppearance } from '../appearance.ts';
import type { BuildingArt } from '../building-art.ts';
import { FarmDriver, type ViewRange } from '../farms/farm-driver.ts';
import { CanvasBackend, FrameList, type Context2D } from '../frame.ts';
import { HouseDriver } from '../houses/house-sprites.ts';
import { Scene } from '../scene.ts';
import { SpriteCache, pickBucket } from '../sprite-cache.ts';
import { NIGHT_MIX, NIGHT_RGB, makeFlameSprite, makeGlowSprite } from '../sprites.js';
import {
  DISTRICT_ART, DISTRICT_KEYS, STAGE, districtBuildingArt, districtIcon, districtSprite, frontFacing, type DistrictBuildingArt,
  type DistrictKey,
} from './index.ts';

// ---- A sheet of every asset ------------------------------------------------------------------

export interface DistrictSheetOptions {
  bucket?: number;                    // sprite size bucket (default 64)
  keys?: readonly DistrictKey[];      // default: all of them
}

// Paints rows onto ctx for each key: a label, the four views by day, then (view 0) the busy, closed
// and event stages, the night staffed and not, the other variants and the toolbar icon. Returns
// the height used, in pixels.
export function drawDistrictSheet(ctx: CanvasRenderingContext2D, o: DistrictSheetOptions = {}): number {
  const B = o.bucket ?? 64;
  let y = 8;
  for (const key of o.keys ?? DISTRICT_KEYS) {
    const art = DISTRICT_ART[key];
    ctx.fillStyle = '#20242c';
    ctx.font = '600 12px "Segoe UI", sans-serif';
    ctx.fillText(`${art.name} (${key}, ${art.size}x${art.size}, ${art.variants} variants): ${art.stages.join(' / ')}`, 8, y + 12);
    y += 18;
    const sprites = [
      ...[0, 1, 2, 3].map((view) => districtSprite(key, B, { view })),
      ...[STAGE.BUSY, STAGE.CLOSED, STAGE.EVENT].map((stage) => districtSprite(key, B, { stage })),
      districtSprite(key, B, { light: LIGHT_LIT }),
      districtSprite(key, B, { light: LIGHT_DARK }),
      ...Array.from({ length: art.variants - 1 }, (_, k) => districtSprite(key, B, { variant: k + 1 })),
    ];
    let x = 8, tallest = 0;
    for (const s of sprites) {
      ctx.drawImage(s.canvas as CanvasImageSource, x, y);
      x += s.canvas.width + 6;
      tallest = Math.max(tallest, s.canvas.height);
    }
    const icon = districtIcon(key, 64);
    ctx.drawImage(icon as CanvasImageSource, x, y);
    y += Math.max(tallest, icon.height) + 10;
  }
  return y;
}

// ---- A town with district buildings ------------------------------------------------------------

// Stand-in type ids until the catalog assigns real ones: anything free under 256 works.
export const EXAMPLE_TYPES = Object.freeze(Object.fromEntries(DISTRICT_KEYS.map((key, i) => [key, 160 + i]))) as Readonly<Record<DistrictKey, number>>;

// The one change the appearance needs: district looks go to districtBuildingArt, as stockArt will
// send them once attached. frameLook and restingLook stand in for the driver that will set stages.
export class DistrictAppearance extends BuildingAppearance {
  readonly districts: DistrictBuildingArt;
  readonly looks = new Map<number, number>();   // stand-in record id: its district look

  constructor(game: ConstructorParameters<typeof BuildingAppearance>[0], districts: DistrictBuildingArt) {
    super(game);
    this.districts = districts;
    const stock = this.artFor;
    Object.defineProperty(this, 'artFor', { value: (look: number): BuildingArt => (districts.owns(look) ? districts : stock(look)) });
  }

  frameLook(b: Building): number { return this.looks.get(b.id) ?? super.frameLook(b); }
  restingLook(b: Building): number { return this.looks.get(b.id) ?? super.restingLook(b); }
  scaleY(b: Building): number { return this.looks.has(b.id) ? 1 : super.scaleY(b); }
}

export interface DistrictSite { readonly key: DistrictKey; readonly record: Building; readonly look: number }

export interface DistrictTown {
  town: Town;
  appearance: DistrictAppearance;
  sites: DistrictSite[];
  // The town as the scene sees it: its buildings and tiles with the stand-ins added.
  world: { buildings: ReadonlyMap<number, Building>; bld: Uint32Array; deco: Uint8Array };
}

// [key, x, y, the side its road is on (0 north, 1 east, 2 south, 3 west), variant, stage]
const SITES: readonly (readonly [DistrictKey, number, number, number, number, number])[] = [
  ['fountain', 14, 18, 2, 0, STAGE.BUSY],
  ['monument', 19, 19, 2, 0, STAGE.OPEN],
  ['library', 22, 20, 2, 0, STAGE.OPEN],
  ['street_sculpture', 22, 18, 0, 0, STAGE.OPEN],
  ['machine_shop', 23, 18, 0, 1, STAGE.OPEN],
  ['amphitheater', 25, 19, 2, 0, STAGE.BUSY],
  ['clinic', 28, 20, 1, 0, STAGE.OPEN],
  ['cannery', 14, 23, 0, 0, STAGE.OPEN],
  ['farmers_market', 16, 23, 0, 0, STAGE.BUSY],
  ['school', 19, 23, 0, 0, STAGE.OPEN],
  ['sculpture_garden', 21, 23, 0, 1, STAGE.OPEN],
  ['bus_depot', 25, 23, 0, 0, STAGE.OPEN],
  ['art_school', 27, 23, 0, 0, STAGE.OPEN],
  ['cement_works', 19, 28, 0, 0, STAGE.OPEN],
  ['sports_field', 22, 28, 0, 0, STAGE.BUSY],
  ['public_pool', 25, 28, 0, 0, STAGE.OPEN],
];

export function buildDistrictTown(): DistrictTown {
  const town = new Town({ settings: { fires: false, dayNight: true } });
  town.newCity({ name: 'District Row', size: 'small', style: 'island', relief: 'flat', mode: 'sandbox', seed: 243, year: 2031 });
  const world = town.world;
  const place = (tool: string, sx: number, sy: number, ex = sx, ey = sy) => {
    if (!town.commit({ tool, sx, sy, ex, ey })) throw new Error(`could not place ${tool} at ${sx},${sy}`);
  };
  for (const [sx, sy, ex, ey] of [[13, 17, 30, 17], [11, 22, 34, 22], [13, 27, 32, 27], [13, 17, 13, 27], [18, 15, 18, 31],
    [24, 17, 24, 27], [30, 17, 30, 30]]) place('road', sx, sy, ex, ey);
  // Clear the trees off the district lots, as placing a building would.
  for (const [key, x0, y0] of SITES) {
    const s = DISTRICT_ART[key].size;
    for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) if (world.deco[world.idx(x, y)]) place('bulldoze', x, y);
  }
  // Ordinary homes round them.
  place('house', 19, 18, 21, 18);
  place('house', 25, 18, 29, 18);
  place('house', 14, 26, 17, 26);
  place('house', 19, 26, 23, 26);
  place('house', 25, 26, 29, 26);
  place('house', 28, 28, 29, 28);
  for (let i = 0; i < TICKS_PER_MONTH; i++) town.update(SIM_STEP, 1);

  const particles = { add() { return null; }, burst() {} };
  const farms = new FarmDriver({ town, particles, nightFactor: () => 0 });
  const houses = new HouseDriver({ get world() { return town.world; }, get clock() { return town.clock; }, particles });
  const districts = districtBuildingArt(EXAMPLE_TYPES);
  const appearance = new DistrictAppearance({ get world() { return town.world; }, get clock() { return town.clock; }, houses, farms }, districts);

  const buildings = new Map(world.buildings), bld = world.bld.slice(), sites: DistrictSite[] = [];
  SITES.forEach(([key, x, y, side, variant, stage], k) => {
    const art = DISTRICT_ART[key], s = art.size, id = 1_000_000 + k;
    for (let ty = y; ty < y + s; ty++) {
      for (let tx = x; tx < x + s; tx++) {
        const i = world.idx(tx, ty);
        if (world.bld[i] || world.hasRoad(tx, ty) || world.terrain[i] === TERRAIN.WATER) throw new Error(`${key} lot at ${tx},${ty} is not free land`);
        bld[i] = id;
      }
    }
    // Staffed buildings report workers, so the scene picks their lit sprite at night.
    const record = {
      id, type: EXAMPLE_TYPES[key], x, y, size: s, variant, occ: art.lit === 'staff' ? 1 : 0, happy: 60, road: true, comp: -1,
      born: -1e9, base: footprintRange(world, x, y, s)[1], fire: 0, burn: 0, crime: 0,
    } satisfies Building;
    const look = districts.look(key, variant, stage, frontFacing(side));
    buildings.set(id, record);
    appearance.looks.set(id, look);
    sites.push({ key, record, look });
  });
  appearance.update(0);
  return { town, appearance, sites, world: { buildings, bld, deco: world.deco } };
}

// ---- Drawing a view --------------------------------------------------------------------------

export interface DistrictViewOptions {
  width: number; height: number;   // CSS pixels
  rot?: number;                    // camera rotation 0-3
  night?: number;                  // 0 day to 1 night
  zoom?: number;                   // tile width in CSS pixels; the game opens at 40
  dpr?: number;
  center?: [number, number];       // world tile the view centers on
}

const GRASS = hexRgb('#7cbf63'), ROAD = hexRgb('#8b8f96'), WATER = hexRgb('#4f9fc9'), SAND = hexRgb('#e2cf9a');
let effectArt: { glow: HTMLCanvasElement; flame: HTMLCanvasElement } | null = null;
const caches = new WeakMap<BuildingAppearance, SpriteCache>();

export function drawDistrictTown(ctx: CanvasRenderingContext2D, ex: DistrictTown, o: DistrictViewOptions): FrameList {
  const { town, appearance } = ex, world = town.world, N = world.n, m = N + 1;
  const rot = o.rot ?? 0, night = clamp(o.night ?? 0, 0, 1), T = o.zoom ?? 40, dpr = o.dpr ?? 1;
  const [cx, cy] = o.center ?? [22, 23];
  const ca = rotX(rot, N, cx, cy), cb = rotY(rot, N, cx, cy);
  const v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox: o.width / 2 - (ca - cb) * T / 2, oy: o.height / 2 - (ca + cb) * T / 4 + LAND_Z * ZK * T };
  const span = Math.ceil(Math.max(o.width, o.height) / T) + 3;
  const r: ViewRange = {
    a0: Math.max(0, Math.floor(ca) - span), a1: Math.min(N - 1, Math.ceil(ca) + span),
    b0: Math.max(0, Math.floor(cb) - span), b1: Math.min(N - 1, Math.ceil(cb) + span),
  };
  const corner = (a: number, b: number) => {
    switch (rot) {
      case 1: return world.h[(N - a) * m + b];
      case 2: return world.h[(N - b) * m + (N - a)];
      case 3: return world.h[a * m + (N - b)];
      default: return world.h[b * m + a];
    }
  };
  const wtile = (a: number, b: number) => {
    switch (rot) {
      case 1: return (N - 1 - a) * N + b;
      case 2: return (N - 1 - b) * N + (N - 1 - a);
      case 3: return a * N + (N - 1 - b);
      default: return b * N + a;
    }
  };

  // Sky and a plain ground: the renderer's own ground cache draws the real one.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = rgbCss(mixRgb(hexRgb('#bfe3f5'), hexRgb('#16203f'), night));
  ctx.fillRect(0, 0, o.width, o.height);
  const tint = (c: number[]) => rgbCss(mixRgb(c, NIGHT_RGB, NIGHT_MIX * night));
  for (let d = r.a0 + r.b0; d <= r.a1 + r.b1; d++) {
    for (let a = Math.max(r.a0, d - r.b1); a <= Math.min(r.a1, d - r.b0); a++) {
      const b = d - a, i = wtile(a, b), x = i % N, y = (i / N) | 0;
      const ter = world.terrain[i], color = world.hasRoad(x, y) ? ROAD : ter === TERRAIN.WATER ? WATER : ter === TERRAIN.SAND ? SAND : GRASS;
      ctx.fillStyle = tint(color);
      ctx.beginPath();
      for (const [da, db] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const z = LAND_Z + corner(a + da, b + db) * HEIGHT_STEP;
        ctx.lineTo(v.ox + (a + da - (b + db)) * v.hw, v.oy + (a + da + b + db) * v.hq - z * v.zk);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  // The real scene walk over the town with the stand-ins, and the real sprite cache and back end.
  appearance.update(0);
  const list = new FrameList();
  const view = {
    game: { world: ex.world, clock: town.clock, cars: { list: [] }, particles: { list: [] }, appearance },
    N, rot, v, wtile, vh: corner,
    onScreen: (a: number, b: number, below: number) => {
      const sx = v.ox + (a - b) * v.hw, sy = v.oy + (a + b) * v.hq;
      return sx > -T && sx < o.width + T && sy > -T - v.zk && sy < o.height + T + below + 3 * v.zk;
    },
    bva: (b: Building) => rotRectX(rot, N, b.x, b.y, b.size),
    bvb: (b: Building) => rotRectY(rot, N, b.x, b.y, b.size),
  };
  new Scene().emit(view, r, list);
  let sprites = caches.get(appearance);
  if (!sprites) caches.set(appearance, sprites = new SpriteCache(appearance.artFor));
  effectArt ??= { glow: makeGlowSprite(), flame: makeFlameSprite() };
  const backend = new CanvasBackend(effectArt.glow, effectArt.flame);
  const bucket = pickBucket(T * dpr);
  backend.begin(ctx as unknown as Context2D, sprites, v, o.width, o.height, bucket, T / bucket, night, dpr);
  backend.flush(list);
  return list;
}
