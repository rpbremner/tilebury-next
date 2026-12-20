import { BUILDINGS, isTreeDeco } from '../core/config.js';
import {
  LIGHT_DAY, LIGHT_LIT, LOOK_BUILDING, LOOK_DECO, LOOK_VEHICLE, VEHICLE_KINDS, lookFacing,
  lookFamily, lookSize, lookStage, lookType, lookVariant, spriteLight, spriteLook,
} from '../core/look.ts';
import type { Sprite, SpriteSource } from './frame.ts';
import { drawRocks, drawTreeCluster, drawVehicle, paintModel, renderSprite, spriteLayout } from './sprites.js';
import { farmHeight, ownsLook, paintFarmSprite } from './farms/farm-sprites.ts';
import { houseHeight, ownsHouseLook, paintHouseSprite } from './houses/house-sprites.ts';

const SPRITE_BUCKETS = [16, 24, 32, 48, 64, 96, 128, 192, 256];
type PaintedSprite = ReturnType<typeof renderSprite>;
interface Bucket { used: number; map: Map<number, PaintedSprite> }

export function pickBucket(devicePx: number): number {
  for (const b of SPRITE_BUCKETS) if (b >= devicePx) return b;
  return SPRITE_BUCKETS[SPRITE_BUCKETS.length - 1];
}

// Sprites by numeric key and size, painted only on a cache miss.
export class SpriteCache implements SpriteSource {
  readonly byBucket = new Map<number, Bucket>();

  get(key: number, bucket: number): PaintedSprite {
    let entry = this.byBucket.get(bucket);
    if (!entry) { entry = { used: 0, map: new Map() }; this.byBucket.set(bucket, entry); }
    entry.used = performance.now();
    let s = entry.map.get(key);
    if (!s) {
      s = paintSprite(key, bucket);
      entry.map.set(key, s);
    }
    return s;
  }

  evict(now: number, active = 0, spare = 0): void {
    for (const [b, e] of this.byBucket) if (b !== active && b !== spare && now - e.used > 5000) this.byBucket.delete(b);
  }

  clear(): void { this.byBucket.clear(); }
}

function spriteHeight(look: number): number {
  if (ownsLook(look)) return farmHeight(look);
  if (ownsHouseLook(look)) return houseHeight(look);
  switch (lookFamily(look)) {
    case LOOK_BUILDING: return BUILDINGS[lookType(look)].height;
    case LOOK_DECO: return 1.05;
    case LOOK_VEHICLE: return 0.4;
    default: throw new RangeError(`no sprite has the look ${look}`);
  }
}

// Measure without painting. Both lights share the same bounds and anchor.
export function spriteBounds(look: number, bucket: number): Sprite {
  const layout = spriteLayout(bucket, lookSize(look), spriteHeight(look));
  return { canvas: layout, ax: layout.ax, ay: layout.ay };
}

// The key determines the art, camera direction and lighting independently of the live town.
export function paintSprite(key: number, B: number): PaintedSprite {
  if (ownsLook(spriteLook(key))) return paintFarmSprite(key, B);
  if (ownsHouseLook(spriteLook(key))) return paintHouseSprite(key, B);
  const look = spriteLook(key), light = spriteLight(key), night = light !== LIGHT_DAY;
  const type = lookType(look), vc = lookVariant(look), size = lookSize(look), view = lookFacing(look);
  const height = spriteHeight(look);
  switch (lookFamily(look)) {
    case LOOK_BUILDING:
      return renderSprite(B, size, height, (p) => paintModel(p, type, vc, size), night, light === LIGHT_LIT, type * 97 + vc, view);
    case LOOK_DECO:
      return renderSprite(B, size, height, isTreeDeco(type) ? (p) => drawTreeCluster(p, type) : (p) => drawRocks(p, type), night, false, type, 0);
    case LOOK_VEHICLE: {
      const flash = lookStage(look) === 1;
      return renderSprite(B, size, height, (p) => drawVehicle(p, VEHICLE_KINDS[type], vc, view, flash), night, false, vc, 0);
    }
  }
  throw new RangeError(`no sprite has the key ${key}`);
}
