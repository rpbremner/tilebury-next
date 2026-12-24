import { isTreeDeco } from '../core/config.js';
import {
  LIGHT_DAY, LOOK_ANIMAL, LOOK_BUILDING, LOOK_DECO, LOOK_PROP, LOOK_STREET, LOOK_VEHICLE, VEHICLE_KINDS, lookFacing,
  lookFamily, lookSize, lookStage, lookType, lookVariant, spriteLight, spriteLook,
} from '../core/look.ts';
import { stockArt } from './appearance.ts';
import { paintBuildingSprite } from './building-art.ts';
import { BRIDGE_SPRITE_HEIGHT, ownsBridgeLook, paintBridgeSprite } from './bridges.ts';
import type { Sprite, SpriteSource } from './frame.ts';
import { drawClusterTree, drawRocks, drawTreeCluster, drawVehicle, paintForTexture, renderSprite, spriteLayout } from './sprites.js';
import { farmHeight, paintFarmSprite } from './farms/farm-sprites.ts';
import { paintStreetSprite, streetSpriteHeight } from './street/street-sprites.ts';
import { drawFleetVehicle, isFleetKind } from './vehicles.ts';

const SPRITE_BUCKETS = [16, 24, 32, 48, 64, 96, 128, 192, 256];
// The most to keep of one size, beyond what was drawn in the last second. A texture has copies of its own.
const MAX_BYTES = 96 * 1024 * 1024;
type PaintedSprite = ReturnType<typeof renderSprite>;
type Kept = PaintedSprite & { used: number };
interface Bucket { used: number; map: Map<number, Kept> }

export function pickBucket(devicePx: number): number {
  for (const b of SPRITE_BUCKETS) if (b >= devicePx) return b;
  return SPRITE_BUCKETS[SPRITE_BUCKETS.length - 1];
}

// Sprites by numeric key and size, painted only on a cache miss.
export class SpriteCache implements SpriteSource {
  readonly byBucket = new Map<number, Bucket>();
  readonly artFor: typeof stockArt;
  forTexture = false;  // whether a texture takes copies of them (paintForTexture)

  constructor(artFor = stockArt) { this.artFor = artFor; }

  get(key: number, bucket: number): PaintedSprite {
    let entry = this.byBucket.get(bucket);
    if (!entry) { entry = { used: 0, map: new Map() }; this.byBucket.set(bucket, entry); }
    entry.used = performance.now();
    let s = entry.map.get(key);
    if (!s) {
      paintForTexture(this.forTexture);
      s = { ...paintSprite(key, bucket, this.artFor), used: 0 };
      paintForTexture(false);
      entry.map.set(key, s);
    }
    s.used = entry.used;
    return s;
  }

  evict(now: number, active = 0, spare = 0): void {
    for (const [b, e] of this.byBucket) {
      if (b !== active && b !== spare && now - e.used > 5000) this.byBucket.delete(b);
      else trim(e.map, now);
    }
  }

  clear(): void { this.byBucket.clear(); }
}

const bytes = ({ canvas }: PaintedSprite) => 4 * canvas.width * canvas.height;

function trim(map: Map<number, Kept>, now: number): void {
  let left = -MAX_BYTES;
  for (const s of map.values()) left += bytes(s);
  if (left <= 0) return;
  for (const [key, s] of [...map].sort((a, b) => a[1].used - b[1].used)) {
    if (left <= 0 || now - s.used < 1000) return;
    map.delete(key);
    left -= bytes(s);
  }
}

function spriteHeight(look: number, artFor: typeof stockArt): number {
  switch (lookFamily(look)) {
    case LOOK_BUILDING: return artFor(look).height(look);
    case LOOK_STREET: return streetSpriteHeight(look);
    case LOOK_ANIMAL: return farmHeight(look);
    case LOOK_PROP: return ownsBridgeLook(look) ? BRIDGE_SPRITE_HEIGHT : farmHeight(look);
    case LOOK_DECO: return 1.05;
    case LOOK_VEHICLE: return 0.4;
    default: throw new RangeError(`no sprite has the look ${look}`);
  }
}

// Measure without painting. Both lights share the same bounds and anchor.
export function spriteBounds(look: number, bucket: number, artFor = stockArt): Sprite {
  const layout = spriteLayout(bucket, lookSize(look), spriteHeight(look, artFor));
  return { canvas: layout, ax: layout.ax, ay: layout.ay };
}

// The key determines the art, camera direction and lighting independently of the live town.
export function paintSprite(key: number, B: number, artFor = stockArt): PaintedSprite {
  const look = spriteLook(key), light = spriteLight(key), night = light !== LIGHT_DAY;
  const type = lookType(look), vc = lookVariant(look), size = lookSize(look), view = lookFacing(look);
  switch (lookFamily(look)) {
    case LOOK_BUILDING: return paintBuildingSprite(key, B, artFor(look));
    case LOOK_STREET: return paintStreetSprite(key, B);
    case LOOK_ANIMAL: return paintFarmSprite(key, B);
    case LOOK_PROP: return ownsBridgeLook(look) ? paintBridgeSprite(key, B) : paintFarmSprite(key, B);
    case LOOK_DECO:
      // A tree deco's variant v > 0 is tree v - 1 of its cluster on its own (districts/groves.ts).
      return renderSprite(B, size, spriteHeight(look, artFor), !isTreeDeco(type) ? (p) => drawRocks(p, type)
        : vc ? (p) => drawClusterTree(p, type, vc - 1) : (p) => drawTreeCluster(p, type), night, false, type, 0);
    case LOOK_VEHICLE: {
      const flash = lookStage(look) === 1, kind = VEHICLE_KINDS[type];
      // A bus is lit inside at night.
      if (isFleetKind(kind)) return renderSprite(B, size, spriteHeight(look, artFor), (p) => drawFleetVehicle(p, kind, vc, view, flash), night, night, vc, 0);
      return renderSprite(B, size, spriteHeight(look, artFor), (p) => drawVehicle(p, kind, vc, view, flash), night, false, vc, 0);
    }
  }
  throw new RangeError(`no sprite has the key ${key}`);
}
