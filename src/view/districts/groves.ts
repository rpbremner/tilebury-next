/* Woodland Park on wooded land. A park keeps the wild trees on its lot (world.js addBuilding keeps
   a park's tree clusters, and they are there again if the park is cleared), so the woods show
   them where they stood, in place of the trees the art would plant on those tiles; the art's own
   trees beside them make room. A kept tree that would stand on the trail, in the pond, under the
   shelter, at the trailhead or among the rocks stays on the map but out of the picture, and the
   art's trees fill its tile as before.

   A grove is a model of its own: an art type from the free slots above the catalog (as G5.3
   treatments take them), made once for each pattern of kept trees and facing and never given to
   another, so a sprite cached under it never changes. Its picking, selection outline and shadows
   are the woodland's. */
import { BT } from '../../core/config.js';
import { lookStage, lookVariant } from '../../core/look.ts';
import { unrotX, unrotY } from '../../core/util.js';
import { withArt, type BuildingArt } from '../building-art.ts';
import { orderParts, type Painter, type Part } from '../farms/model.ts';
import { treeCluster } from '../sprites.js';
import { STAGE } from './art.ts';
import type { DistrictBuildingArt } from './index.ts';
import { tree } from './kit.ts';
import { WOODLAND_PARK, woodlandRoom } from './parks.ts';

// The sprite headroom a grove needs for a kept cluster's tallest pine at the back of the lot.
export const GROVE_HEIGHT = 1.15;

export interface GroveTree { readonly x: number; readonly y: number; readonly kind: number; readonly s: number; readonly salt: number }
export interface Grove {
  readonly trees: readonly GroveTree[];   // in the art's own coordinates (facing 0)
}

// The kept trees of a woodland turned to `facing`, from [dx, dy, deco] for each wooded tile of its
// lot (dx and dy from its corner on the map).
export function makeGrove(wooded: readonly (readonly [number, number, number])[], facing: number, size: number): Grove {
  const trees: GroveTree[] = [];
  for (const [dx, dy, deco] of wooded) {
    for (const [tx, ty, kind, s, salt] of treeCluster(deco)) {
      trees.push({ x: unrotX(facing, size, dx + tx, dy + ty), y: unrotY(facing, size, dx + tx, dy + ty), kind, s, salt });
    }
  }
  return { trees };
}

// The woodland's parts for this variant and stage, with the grove's trees in place of its own on
// the tiles where they stand.
export function groveParts(grove: Grove, variant: number, stage: number): Part[] {
  const m = WOODLAND_PARK.model(variant, stage), size = m.size, gardener = (stage & 3) === STAGE.EVENT;
  const kept = grove.trees.filter((t) => woodlandRoom(t.x, t.y, gardener));
  const tiles = new Set(kept.map((t) => Math.floor(t.x) + Math.floor(t.y) * size));
  const drop = new Set<number>(), shade = new Set<number>();
  for (let k = 0; k < m.trees.length; k += 4) {
    const x = m.trees[k], y = m.trees[k + 1];
    if (tiles.has(Math.floor(x) + Math.floor(y) * size) || kept.some((t) => Math.hypot(t.x - x, t.y - y) < 0.24)) {
      drop.add(m.trees[k + 2]);
      shade.add(m.trees[k + 3]);
    }
  }
  for (let i = m.soft.length - 1; i >= 0; i--) if (shade.has(i)) m.soft.splice(i, 1);
  const parts = m.parts.filter((_, i) => !drop.has(i)), start = m.parts.length;
  for (const t of kept) tree(m, t.x, t.y, t.kind, t.s, t.salt);
  for (let i = start; i < m.parts.length; i++) parts.push(m.parts[i]);
  return parts;
}

// The G5.3 art of a grove, over the woodland's district art.
export function groveArt(grove: Grove, woods: DistrictBuildingArt): BuildingArt {
  const original = (look: number) => withArt(look, BT.WOODLAND_PARK);
  return {
    height: (look) => Math.max(woods.height(original(look)), GROVE_HEIGHT),
    seed: (look) => woods.seed(original(look)),
    paint: (p: Painter, look) => {
      for (const q of orderParts(groveParts(grove, lookVariant(look), lookStage(look)), p.rot, WOODLAND_PARK.size)) q.draw(p);
    },
    geometry: {
      viewBoxes: (look, rot) => woods.geometry.viewBoxes(original(look), rot),
      shadowShapes: (look, rot) => woods.geometry.shadowShapes(original(look), rot),
      top: (look) => woods.geometry.top(original(look)),
    },
  };
}
