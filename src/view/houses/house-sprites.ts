/* Isolated House level artwork interface (3.4, report 04), mirroring src/view/farms/farm-sprites.ts.

   - Uses the shared 26-bit look and 28-bit sprite key from src/core/look.ts:
       family  = LOOK_BUILDING (1)
       type    = BT.HOUSE (1)
       variant = 0..5 (classic starter lineages, default in HouseDriver) or 0..11 (expanded)
       size    = 1
       level   = 1..3 (Cottage, Family Home, Townhouses)
       stage   = 0 (default) or 0..3 per-tile night-window constellation when varyWindows is enabled
       facing  = 0 (default) or 0..3 street-facing quarter turns when faceRoads is enabled

   - Renderer wiring checklist for Tilebury Coordination (left untouched here):
     1. sprite-cache.ts: in BOTH spriteHeight(look) and paintSprite(key, B), route ownsHouseLook
        to houseHeight(look) and paintHouseSprite(key, B) so WebGL2 spriteBounds and Canvas agree.
     2. scene.ts: consult houses.look(bl) before buildingLook(bl), and houses.scaleY(bl, clock)
        for level-up pop-in (since core 4a6f2de changes level without resetting bl.born).
     3. render.js: consult houses.reshapedSince in diffGround, houses.shadowShapes in
        addBuildingPaths, houses.viewBoxes in silhouette, houses.top in drawStatusIcons and
        toolTexture, and houses.ghostLook in drawGhost.
     4. particles.js: consult houses.top in fireEffects, and emit a small dust burst on
        houses.levelChangedSince in main.js if level-up dust is desired. */

import { BT } from '../../core/catalog.ts';
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING,
  lookFacing, lookFamily, lookLevel, lookShape, lookSize, lookStage, lookType, lookVariant,
  makeLook, spriteLight, spriteLook, viewKey,
} from '../../core/look.ts';
import { clamp, convexHull, rotX, rotY } from '../../core/util.js';
import { DIRS } from '../../core/world.js';
import { renderSprite } from '../sprites.js';
import { buildHouseLevel1 } from './house-level1.ts';
import { buildHouseLevel2 } from './house-level2.ts';
import { buildHouseLevel3 } from './house-level3.ts';
import { CLASSIC_HOUSE_VARIANTS, HOUSE_PALETTES, HOUSE_VARIANTS, housePalette } from './house-palettes.ts';
import { HouseModel, paintHouseParts, type MassBox, type Painter } from './house-parts.ts';

export { CLASSIC_HOUSE_VARIANTS, HOUSE_PALETTES, HOUSE_VARIANTS, housePalette };

export type HouseArtLevel = 1 | 2 | 3;

export const HOUSE_LEVEL_INFO: Readonly<Record<HouseArtLevel, {
  readonly level: HouseArtLevel;
  readonly name: string;
  readonly capacity: number;
  readonly taxPerResident: number;
  readonly summary: string;
}>> = {
  1: { level: 1, name: 'Cottage', capacity: 6, taxPerResident: 2, summary: 'Single-story starter home on an open lawn.' },
  2: { level: 2, name: 'Family Home', capacity: 9, taxPerResident: 2.5, summary: 'Two-story home with porch, wing or garage and garden.' },
  3: { level: 3, name: 'Townhouses', capacity: 12, taxPerResident: 3, summary: 'Paired 2.5-3 story townhouses filling the streetfront.' },
};

// Sprite canvas heights in world units per level: Level 1 stays 1.0 (matching 05e5c5b);
// Levels 2 and 3 expand tightly to save WebGL2 atlas space while keeping full roof headroom.
export const HOUSE_SPRITE_HEIGHTS: Readonly<Record<HouseArtLevel, number>> = {
  1: 1.0,
  2: 1.08,
  3: 1.38,
};
export const MAX_HOUSE_SPRITE_HEIGHT = HOUSE_SPRITE_HEIGHTS[3];

const SHADOW_DX = 0.3, SHADOW_DY = -0.45;

function clampHouseLevel(level: number): HouseArtLevel {
  return level <= 1 ? 1 : level === 2 ? 2 : 3;
}

// Facing that puts the house's front (+y at facing 0) toward a road on side d (0 N, 1 E, 2 S, 3 W).
export function houseFacingToward(d: number): number {
  return (d + 2) & 3;
}

// Chooses road-facing orientation for a 1x1 house at (x, y), preferring south and east (the two
// sides facing the default camera), then west and north, and 0 when roadless.
export function houseRoadFacing(x: number, y: number, isRoad: (tx: number, ty: number) => boolean): number {
  for (const d of [2, 1, 3, 0]) {
    if (isRoad(x + DIRS[d][0], y + DIRS[d][1])) return houseFacingToward(d);
  }
  return 0;
}

export function houseLook(variant: number, level: HouseArtLevel = 1, facing = 0, stage = 0): number {
  const vc = ((variant % HOUSE_VARIANTS) + HOUSE_VARIANTS) % HOUSE_VARIANTS;
  return makeLook(LOOK_BUILDING, BT.HOUSE, vc, 1, clampHouseLevel(level), stage & 3, facing & 3);
}

// Builds a house look from a building record (compatible with both 05e5c5b records and
// scout/house-example records carrying `house: { level }`).
export function houseLookFor(
  b: { variant: number; house?: { readonly level: number }; level?: number },
  opt?: { facing?: number; stage?: number; variantCount?: number },
): number {
  const count = opt?.variantCount ?? HOUSE_VARIANTS;
  const vc = ((b.variant % count) + count) % count;
  const level = clampHouseLevel(b.house?.level ?? b.level ?? 1);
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
  const look = spriteLook(key), light = spriteLight(key);
  const vc = lookVariant(look), level = clampHouseLevel(lookLevel(look));
  const stage = lookStage(look), view = lookFacing(look);
  // Keep Level 1 stage-0 classic variants on the exact seed formula of sprites.js (`type * 97 + vc`).
  const seed = BT.HOUSE * 97 + vc + (level - 1) * 389 + stage * 131;
  return renderSprite(
    B,
    lookSize(look),
    houseHeight(look),
    (p) => paintHouseModel(p, vc, level),
    light !== LIGHT_DAY,
    light === LIGHT_LIT,
    seed,
    view,
  );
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

const viewBoxCache = new Map<number, number[][]>();
// Massing boxes in view-local coordinates [a0, b0, a1, b1, h], matching buildingViewBoxes in sprites.js.
export function houseViewBoxes(look: number, rot: number): number[][] {
  const key = viewKey(look, rot);
  let boxes = viewBoxCache.get(key);
  if (!boxes) {
    const size = lookSize(look), view = lookFacing(key);
    boxes = houseMassing(look).map(([x, y, w, d, h]) => {
      const a0 = rotX(view, size, x, y), a1 = rotX(view, size, x + w, y + d);
      const b0 = rotY(view, size, x, y), b1 = rotY(view, size, x + w, y + d);
      return [Math.min(a0, a1), Math.min(b0, b1), Math.max(a0, a1), Math.max(b0, b1), h];
    });
    viewBoxCache.set(key, boxes);
  }
  return boxes;
}

const shadowCache = new Map<number, number[][][]>();
// Shadow polygons in view-local coordinates, matching buildingShadowShapes in sprites.js.
export function houseShadowShapes(look: number, rot: number): number[][][] {
  const key = viewKey(look, rot);
  let shapes = shadowCache.get(key);
  if (!shapes) {
    shapes = houseViewBoxes(look, rot).map(([a0, b0, a1, b1, h]) => {
      const sx = SHADOW_DX * h, sy = SHADOW_DY * h;
      return convexHull([
        [a0, b0], [a1, b0], [a1, b1], [a0, b1],
        [a0 + sx, b0 + sy], [a1 + sx, b0 + sy], [a1 + sx, b1 + sy], [a0 + sx, b1 + sy],
      ]) as number[][];
    });
    shadowCache.set(key, shapes);
  }
  return shapes;
}

const topCache = new Map<number, number>();
export function houseTop(look: number): number {
  const key = lookShape(look);
  let top = topCache.get(key);
  if (top === undefined) {
    const boxes = houseMassing(look);
    top = boxes.length ? Math.max(...boxes.map((b) => b[4])) : 0.56;
    topCache.set(key, top);
  }
  return top;
}

// Inspector and preview thumbnail at a fixed pixel size, matching sprites.js buildingIcon.
export function houseIcon(px: number, level: HouseArtLevel = 1, variant = 0): ReturnType<typeof renderSprite>['canvas'] {
  const look = houseLook(variant, level, 0, 0);
  const scale = level === 3 ? 0.82 : level === 2 ? 0.9 : 0.95;
  return renderSprite(
    Math.round(px * scale),
    1,
    houseHeight(look),
    (p) => paintHouseModel(p, lookVariant(look), level),
    false,
    false,
    BT.HOUSE * 97 + lookVariant(look) + (level - 1) * 389,
    0,
  ).canvas;
}

// ---- View-side House tracker (mirrors FarmDriver's shadow/picking/reshape surface) ----

export interface HouseSite {
  readonly id: number;
  readonly type: number;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly variant: number;
  readonly house?: { readonly level: number };
}

export interface HouseWorldView {
  readonly version: number;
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
}

interface TrackedHouse {
  record: HouseSite;
  look: number;
  shapeKey: number;     // settled look ignoring stage, used to detect shadow/massing changes
  level: HouseArtLevel;
  reshapedAt: number;
  leveledAt: number;
  dustBurstVersion: number;
  popStart: number;
}

function levelPop(age: number): number {
  if (age < 0 || age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

// Tracks settled House looks, placement ghosts, level-up pop/dust animations and ground shadow
// invalidation. Defaults to HOUSE_ROLLOUT_3_4 (6 classic variants, facing 0, stage 0) so existing
// towns remain pixel-identical until Houses level up; switch to HOUSE_ROLLOUT_3_7 for the 12-style
// + street-facing + window-variety follow-up.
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
      const facing = this.faceRoads ? houseRoadFacing(b.x, b.y, isRoad) : 0;
      const stage = this.varyWindows ? ((b.x * 73 + b.y * 31) & 3) : 0;
      const level = clampHouseLevel(b.house?.level ?? 1);
      const look = houseLookFor(b, { facing, stage, variantCount: this.variantCount });
      const shapeKey = houseLookFor(b, { facing, stage: 0, variantCount: this.variantCount });
      const prev = this.sites.get(b.id);
      if (!prev) {
        this.sites.set(b.id, {
          record: b, look, shapeKey, level,
          reshapedAt: -1, leveledAt: -1, dustBurstVersion: -1, popStart: -10,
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
            if (level > oldLevel) prev.dustBurstVersion = world.version;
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
    if (!particles) return;
    for (const s of this.sites.values()) {
      if (s.dustBurstVersion === this.syncedVersion) {
        s.dustBurstVersion = -1;
        particles.burst(s.record, s.level === 3 ? 7 : 5);
      }
    }
  }

  look(bl: HouseSite, clock?: number): number {
    if (bl.type !== BT.HOUSE) return 0;
    this.sync(clock);
    return this.sites.get(bl.id)?.look ?? houseLookFor(bl, { variantCount: this.variantCount });
  }

  // Placement ghost look matching the configured variant pool and road-facing rule (0 for non-houses).
  ghostLook(type: number, x: number, y: number, variant: number): number {
    if (type !== BT.HOUSE) return 0;
    const world = this.worldProvider();
    const facing = this.faceRoads ? houseRoadFacing(x, y, (tx, ty) => world.hasRoad(tx, ty)) : 0;
    return houseLookFor({ variant, level: 1 }, { facing, stage: 0, variantCount: this.variantCount });
  }

  // Vertical pop-in scale when a House changes level at month close without resetting bl.born.
  scaleY(bl: HouseSite, clock?: number): number {
    if (bl.type !== BT.HOUSE) return 1;
    const c = this.nowClock(clock);
    this.sync(c);
    const s = this.sites.get(bl.id);
    return s && s.popStart >= 0 ? levelPop(c - s.popStart) : 1;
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
    const l = this.look(bl);
    return l ? houseShadowShapes(l, rot) : null;
  }

  viewBoxes(bl: HouseSite, rot: number): number[][] | null {
    const l = this.look(bl);
    return l ? houseViewBoxes(l, rot) : null;
  }

  top(bl: HouseSite): number | null {
    const l = this.look(bl);
    return l ? houseTop(l) : null;
  }
}
