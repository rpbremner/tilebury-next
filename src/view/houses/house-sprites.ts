/* House level artwork (3.4), shared by the game and the standalone art preview.

   - Uses the shared 26-bit look and 28-bit sprite key from src/core/look.ts:
       family  = LOOK_BUILDING (1)
       type    = BT.HOUSE (1)
       variant = saved variant % 12 in the game (HOUSE_ROLLOUT_3_7); % 6 under HOUSE_ROLLOUT_3_4
       size    = 1
       level   = 1..3 (Cottage, Family Home, Townhouses)
       stage   = 0..3 per-tile night-window constellation when varyWindows is enabled, else 0
       facing  = 0..3 street-facing quarter turns when faceRoads is enabled, else 0
   - Styles 0-5 are the classic lineages and keep their art; a saved variant's classic style is
     always its style % 6. The window stage changes only which windows light at night: by day
     every stage paints the style's own glass. */

import { BT, HOUSE_LEVELS, type HouseLevel } from '../../core/catalog.ts';
import {
  LIGHT_DAY, LOOK_BUILDING, lookFamily, lookLevel, lookShape, lookStage, lookType, lookVariant, makeLook, viewSprite,
} from '../../core/look.ts';
import { DIRS } from '../../core/world.js';
import { buildingSeed, paintBuildingSprite, type BuildingArt } from '../building-art.ts';
import { buildingGeometry } from '../building-geometry.ts';
import { growth } from '../frame.ts';
import type { renderSprite } from '../sprites.js';
import { buildHouseLevel1 } from './house-level1.ts';
import { buildHouseLevel2 } from './house-level2.ts';
import { buildHouseLevel3 } from './house-level3.ts';
import { CLASSIC_HOUSE_VARIANTS, HOUSE_PALETTES, HOUSE_VARIANTS, housePalette } from './house-palettes.ts';
import { HouseModel, paintHouseParts, type MassBox, type Painter } from './house-parts.ts';

export { CLASSIC_HOUSE_VARIANTS, HOUSE_PALETTES, HOUSE_VARIANTS, housePalette };

export type HouseArtLevel = HouseLevel;

export const HOUSE_LEVEL_INFO: Readonly<Record<HouseArtLevel, {
  readonly level: HouseArtLevel;
  readonly name: string;
  readonly capacity: number;
  readonly taxPerResident: number;
  readonly summary: string;
}>> = {
  1: { level: 1, name: 'Cottage', ...HOUSE_LEVELS[1], summary: 'Single-story starter home on an open lawn.' },
  2: { level: 2, name: 'Family Home', ...HOUSE_LEVELS[2], summary: 'Two-story home with porch, wing or garage and garden.' },
  3: { level: 3, name: 'Townhouses', ...HOUSE_LEVELS[3], summary: 'Paired 2.5-3 story townhouses filling the streetfront.' },
};

// Sprite canvas heights in world units per level: Level 1 stays 1.0 (matching 05e5c5b);
// Levels 2 and 3 expand tightly to save WebGL2 atlas space while keeping full roof headroom.
export const HOUSE_SPRITE_HEIGHTS: Readonly<Record<HouseArtLevel, number>> = {
  1: 1.0,
  2: 1.08,
  3: 1.38,
};
export const MAX_HOUSE_SPRITE_HEIGHT = HOUSE_SPRITE_HEIGHTS[3];

function clampHouseLevel(level: number): HouseArtLevel {
  return level <= 1 ? 1 : level === 2 ? 2 : 3;
}

// Facing that puts the house's front (+y at facing 0) toward a road on side d (0 N, 1 E, 2 S, 3 W).
export function houseFacingToward(d: number): number {
  return (d + 2) & 3;
}

// The order the street's doors try the sides (south, east, north, west), and the order sim.js
// looks for a building's roads (north, south, west, east).
const DOOR_ORDER: readonly number[] = [2, 1, 0, 3];
const NET_ORDER: readonly number[] = [0, 2, 3, 1];

// Chooses road-facing orientation for a 1x1 house at (x, y), preferring south and east (the two
// sides facing the default camera), then north and west, the order the street's doors use (so
// artists leave a loft by its front door), and 0 when roadless.
export function houseRoadFacing(x: number, y: number, isRoad: (tx: number, ty: number) => boolean): number {
  for (let k = 0; k < 4; k++) {
    const d = DOOR_ORDER[k];
    if (isRoad(x + DIRS[d][0], y + DIRS[d][1])) return houseFacingToward(d);
  }
  return 0;
}

// The road networks as the simulation labels them (Sim.comp per tile, Sim.compSize per network).
export interface RoadNetworks {
  readonly comp: ArrayLike<number> | null;
  readonly compSize?: ArrayLike<number>;
}

// The network the simulation assigns a 1x1 lot at (x, y): the largest beside it, ties to the first
// in sim.js's order. -1 without a road beside it or without the networks.
export function houseNetwork(x: number, y: number, n: number, isRoad: (tx: number, ty: number) => boolean, nets: RoadNetworks): number {
  const comp = nets.comp, sizes = nets.compSize;
  if (!comp || !sizes) return -1;
  let best = -1;
  for (let k = 0; k < 4; k++) {
    const d = NET_ORDER[k], tx = x + DIRS[d][0], ty = y + DIRS[d][1];
    if (!isRoad(tx, ty)) continue;
    const net = comp[ty * n + tx];
    if (net >= 0 && (best < 0 || sizes[net] > sizes[best])) best = net;
  }
  return best;
}

// The front of a House on network `net`: toward a street of that network when it has one (a
// disconnected stub beside it is not where its people come and go), in the order the street's
// doors use; otherwise toward any street, then 0.
export function houseNetworkFacing(x: number, y: number, n: number, net: number, isRoad: (tx: number, ty: number) => boolean,
  nets: RoadNetworks | null): number {
  const comp = nets?.comp;
  if (comp && net >= 0) {
    for (let k = 0; k < 4; k++) {
      const d = DOOR_ORDER[k], tx = x + DIRS[d][0], ty = y + DIRS[d][1];
      if (isRoad(tx, ty) && comp[ty * n + tx] === net) return houseFacingToward(d);
    }
  }
  return houseRoadFacing(x, y, isRoad);
}

export function houseLook(variant: number, level: HouseArtLevel = 1, facing = 0, stage = 0): number {
  const vc = ((variant % HOUSE_VARIANTS) + HOUSE_VARIANTS) % HOUSE_VARIANTS;
  return makeLook(LOOK_BUILDING, BT.HOUSE, vc, 1, clampHouseLevel(level), stage & 3, facing & 3);
}

// A placement ghost has no saved House state and starts at level 1.
export function houseLookFor(
  b: { variant: number; house?: { readonly level: number } },
  opt?: { facing?: number; stage?: number; variantCount?: number },
): number {
  const count = opt?.variantCount ?? CLASSIC_HOUSE_VARIANTS;
  const vc = ((b.variant % count) + count) % count;
  const level = clampHouseLevel(b.house?.level ?? 1);
  return makeLook(LOOK_BUILDING, BT.HOUSE, vc, 1, level, (opt?.stage ?? 0) & 3, (opt?.facing ?? 0) & 3);
}

export function ownsHouseLook(look: number): boolean {
  return lookFamily(look) === LOOK_BUILDING && lookType(look) === BT.HOUSE;
}

export function houseHeight(look: number): number {
  return HOUSE_SPRITE_HEIGHTS[clampHouseLevel(lookLevel(look))];
}

export function buildHouseModel(m: HouseModel, variant: number, level: number): MassBox[] {
  const lv = clampHouseLevel(level);
  if (lv === 1) return buildHouseLevel1(m, variant);
  if (lv === 2) return buildHouseLevel2(m, variant);
  return buildHouseLevel3(m, variant);
}

export function paintHouseModel(p: Painter, variant: number, level: number): void {
  const m = new HouseModel();
  buildHouseModel(m, variant, level);
  paintHouseParts(p, m, 1);
}

export function paintHouseSprite(key: number, B: number): ReturnType<typeof renderSprite> {
  return paintBuildingSprite(key, B, houseArt);
}

const massingCache = new Map<number, MassBox[]>();
export function houseMassing(look: number): MassBox[] {
  const key = lookShape(look);
  let boxes = massingCache.get(key);
  if (!boxes) {
    boxes = buildHouseModel(new HouseModel(), lookVariant(look), lookLevel(look));
    massingCache.set(key, boxes);
  }
  return boxes;
}

function houseSeed(look: number, stage: number): number {
  return buildingSeed(look) + (clampHouseLevel(lookLevel(look)) - 1) * 389 + stage * 131;
}

export const houseArt: BuildingArt = {
  height: houseHeight,
  seed: look => houseSeed(look, lookStage(look)),
  // The stage picks the lit windows. Daylight glass stays the style's own, as at stage 0.
  paint: (p, look) => {
    if (!p.night) p.seed = houseSeed(look, 0);
    paintHouseModel(p, lookVariant(look), lookLevel(look));
  },
  geometry: buildingGeometry(houseMassing, 0.56),
};
export const { viewBoxes: houseViewBoxes, shadowShapes: houseShadowShapes, top: houseTop } = houseArt.geometry;

// Inspector and preview thumbnail at a fixed pixel size, matching sprites.js buildingIcon.
export function houseIcon(px: number, level: HouseArtLevel = 1, variant = 0): ReturnType<typeof renderSprite>['canvas'] {
  const look = houseLook(variant, level, 0, 0);
  const scale = level === 3 ? 0.82 : level === 2 ? 0.9 : 0.95;
  return paintHouseSprite(viewSprite(look, LIGHT_DAY), Math.round(px * scale)).canvas;
}

// ---- View-side House tracker (mirrors FarmDriver's shadow/picking/reshape surface) ----

export interface HouseSite {
  readonly id: number;
  readonly type: number;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly variant: number;
  readonly comp?: number;   // its road network (Building.comp), when the simulation has assigned one
  readonly house?: { readonly level: number };
}

export interface HouseWorldView {
  readonly version: number;
  readonly n?: number;
  readonly buildings: ReadonlyMap<number, HouseSite>;
  hasRoad(x: number, y: number): boolean;
}

export interface HouseDriverOptions {
  variantCount?: 6 | 12;   // defaults to 6 (Step 1: 3.4 classic styles); 12 enables Step 2 (3.7 expanded styles)
  faceRoads?: boolean;     // defaults to false (south-facing, matching 05e5c5b); true faces adjacent street
  varyWindows?: boolean;   // defaults to false (stage 0); true hashes tile into stage 0..3 for varied night windows
}

// Approved two-step rollout presets (3.4 progression slice first, 3.7 variety follow-up second).
export const HOUSE_ROLLOUT_3_4: Readonly<Required<HouseDriverOptions>> = Object.freeze({
  variantCount: 6,
  faceRoads: false,
  varyWindows: false,
});

export const HOUSE_ROLLOUT_3_7: Readonly<Required<HouseDriverOptions>> = Object.freeze({
  variantCount: 12,
  faceRoads: true,
  varyWindows: true,
});

export interface HouseGameHost {
  readonly world: HouseWorldView;
  readonly clock?: number;
  readonly particles?: { burst(b: HouseSite, count: number): void };
  // The simulation's road networks (the game's sim). Without them a House faces any street.
  readonly sim?: RoadNetworks;
}

interface TrackedHouse {
  record: HouseSite;
  look: number;
  shapeKey: number;     // settled look ignoring stage, used to detect shadow/massing changes
  level: HouseArtLevel;
  reshapedAt: number;
  leveledAt: number;
  popStart: number;
}

// Tracks settled House looks, placement ghosts, level-up pop/dust animations and ground shadow
// invalidation. The game passes HOUSE_ROLLOUT_3_7 (12 styles, street facing, varied night
// windows); the default HOUSE_ROLLOUT_3_4 (6 classic variants, facing 0, stage 0) matches the
// core's buildingLook and stays for the examples and tests built on it.
export class HouseDriver {
  private readonly worldProvider: () => HouseWorldView;
  private readonly host: HouseGameHost | null;
  private variantCount: 6 | 12;
  private faceRoads: boolean;
  private varyWindows: boolean;
  private syncedBuildings: ReadonlyMap<number, HouseSite> | null = null;
  private syncedVersion = -1;
  private reshaped = -1;
  private leveled = -1;
  private lastClock = 0;
  private readonly sites = new Map<number, TrackedHouse>();
  private readonly promotions: TrackedHouse[] = [];

  constructor(source: HouseGameHost | (() => HouseWorldView), opt: HouseDriverOptions = HOUSE_ROLLOUT_3_4) {
    if (typeof source === 'function') {
      this.host = null;
      this.worldProvider = source;
    } else {
      this.host = source;
      this.worldProvider = () => source.world;
    }
    this.variantCount = opt.variantCount ?? HOUSE_ROLLOUT_3_4.variantCount;
    this.faceRoads = opt.faceRoads ?? HOUSE_ROLLOUT_3_4.faceRoads;
    this.varyWindows = opt.varyWindows ?? HOUSE_ROLLOUT_3_4.varyWindows;
  }

  configure(opt: HouseDriverOptions): void {
    const nextVar = opt.variantCount ?? this.variantCount;
    const nextFace = opt.faceRoads ?? this.faceRoads;
    const nextWin = opt.varyWindows ?? this.varyWindows;
    if (nextVar === this.variantCount && nextFace === this.faceRoads && nextWin === this.varyWindows) return;
    this.variantCount = nextVar;
    this.faceRoads = nextFace;
    this.varyWindows = nextWin;
    this.syncedVersion = -1;
  }

  private nowClock(clock?: number): number {
    return clock ?? this.host?.clock ?? this.lastClock;
  }

  // Toward the street the town assigns the House (Building.comp), or for a ghost, the one it
  // would assign, so the placed House, its ghost and its artists' front door agree.
  private facing(world: HouseWorldView, x: number, y: number, comp: number | undefined,
    isRoad: (tx: number, ty: number) => boolean): number {
    const nets = this.host?.sim ?? null, n = world.n;
    if (!nets?.comp || n === undefined) return houseRoadFacing(x, y, isRoad);
    const net = comp ?? houseNetwork(x, y, n, isRoad, nets);
    return houseNetworkFacing(x, y, n, net, isRoad, nets);
  }

  private sync(clock?: number): void {
    const c = this.nowClock(clock);
    this.lastClock = c;
    const world = this.worldProvider();
    if (world.buildings !== this.syncedBuildings) {
      this.syncedBuildings = world.buildings;
      this.syncedVersion = -1;
      this.reshaped = -1;
      this.leveled = -1;
      this.sites.clear();
      this.promotions.length = 0;
    }
    if (this.syncedVersion === world.version) return;
    const initial = this.syncedVersion < 0;
    this.syncedVersion = world.version;

    for (const id of this.sites.keys()) {
      const cur = world.buildings.get(id);
      if (!cur || cur.type !== BT.HOUSE) this.sites.delete(id);
    }

    const isRoad = (x: number, y: number) => world.hasRoad(x, y);
    for (const b of world.buildings.values()) {
      if (b.type !== BT.HOUSE) continue;
      const facing = this.faceRoads ? this.facing(world, b.x, b.y, b.comp, isRoad) : 0;
      const stage = this.varyWindows ? ((b.x * 73 + b.y * 31) & 3) : 0;
      const level = clampHouseLevel(b.house?.level ?? 1);
      const look = houseLookFor(b, { facing, stage, variantCount: this.variantCount });
      const shapeKey = stage === 0 ? look : houseLookFor(b, { facing, stage: 0, variantCount: this.variantCount });
      const prev = this.sites.get(b.id);
      if (!prev) {
        this.sites.set(b.id, {
          record: b, look, shapeKey, level,
          reshapedAt: -1, leveledAt: -1, popStart: -10,
        });
      } else {
        const oldLevel = prev.level;
        prev.record = b;
        prev.look = look;
        if (oldLevel !== level) {
          prev.level = level;
          if (!initial) {
            prev.leveledAt = world.version;
            prev.popStart = c;
            this.leveled = world.version;
            if (level > oldLevel && this.host?.particles) this.promotions.push(prev);
          }
        }
        if (prev.shapeKey !== shapeKey) {
          prev.shapeKey = shapeKey;
          if (!initial) {
            prev.reshapedAt = world.version;
            this.reshaped = world.version;
          }
        }
      }
    }
  }

  // Called once after town.update() so newly leveled-up Houses emit a small dust burst.
  update(clock?: number): void {
    this.sync(clock);
    const particles = this.host?.particles;
    if (!particles || !this.promotions.length) return;
    for (const s of this.promotions) {
      if (this.sites.get(s.record.id) === s) particles.burst(s.record, s.level === 3 ? 7 : 5);
    }
    this.promotions.length = 0;
  }

  look(bl: HouseSite, clock?: number): number {
    if (bl.type !== BT.HOUSE) return 0;
    this.sync(clock);
    return this.sites.get(bl.id)?.look ?? houseLookFor(bl, { variantCount: this.variantCount });
  }

  // Window patterns can change the sprite without changing the roof or its shadow.
  restingLook(bl: HouseSite): number {
    if (bl.type !== BT.HOUSE) return 0;
    this.sync();
    return this.sites.get(bl.id)?.shapeKey ?? houseLookFor(bl, { variantCount: this.variantCount });
  }

  // Placement ghost look matching the configured variant pool and road-facing rule (0 for non-houses).
  ghostLook(type: number, x: number, y: number, variant: number): number {
    if (type !== BT.HOUSE) return 0;
    const world = this.worldProvider();
    const facing = this.faceRoads ? this.facing(world, x, y, undefined, (tx, ty) => world.hasRoad(tx, ty)) : 0;
    return houseLookFor({ variant }, { facing, stage: 0, variantCount: this.variantCount });
  }

  // Vertical pop-in scale when a House changes level at month close without resetting bl.born.
  scaleY(bl: HouseSite, clock?: number): number {
    if (bl.type !== BT.HOUSE) return 1;
    const c = this.nowClock(clock);
    this.sync(c);
    const s = this.sites.get(bl.id);
    return s && s.popStart >= 0 && c >= s.popStart ? growth(c - s.popStart) : 1;
  }

  reshapedSince(version: number, visit?: (site: HouseSite) => void): boolean {
    this.sync();
    if (this.reshaped <= version) return false;
    if (visit) {
      for (const s of this.sites.values()) if (s.reshapedAt > version) visit(s.record);
    }
    return true;
  }

  levelChangedSince(version: number, visit?: (site: HouseSite, level: HouseArtLevel) => void): boolean {
    this.sync();
    if (this.leveled <= version) return false;
    if (visit) {
      for (const s of this.sites.values()) if (s.leveledAt > version) visit(s.record, s.level);
    }
    return true;
  }

  shadowShapes(bl: HouseSite, rot: number): number[][][] | null {
    const l = this.restingLook(bl);
    return l ? houseShadowShapes(l, rot) : null;
  }

  viewBoxes(bl: HouseSite, rot: number): number[][] | null {
    const l = this.restingLook(bl);
    return l ? houseViewBoxes(l, rot) : null;
  }

  top(bl: HouseSite): number | null {
    const l = this.restingLook(bl);
    return l ? houseTop(l) : null;
  }
}
