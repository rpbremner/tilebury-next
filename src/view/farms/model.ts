/* Shared pieces of the farm art (3.3): the model and part ordering the art is painted with, and
   the provisional numbers of its looks.

   Integration notes for the coordinator (nothing here is wired into the game yet):
   - FarmModel and orderParts copy SpriteModel and orderParts from ../sprites.js, which doesn't
     export them. When it does, use those and delete the copies here.
   - The look numbers are provisional. ART holds model IDs for the `type` field of a building
     look (BT ids 1-13 are taken); they should become the catalog's `art` values. LOOK_ANIMAL is
     one of look.ts's free families (4-7) and belongs in look.ts with the other families.
   - A farm's growth look is the look's `stage` field: 0, 1 and 2 as it grows, and 3 for a grown
     sheep farm while its flock is out trading. A sheep's `stage` is its trot frame (0-3), its
     `facing` its direction of travel, and its `variant` the item it carries (0 for none). */
import { rotX, rotY } from '../../core/util.js';
import type { renderSprite } from '../sprites.js';

// The painter that renderSprite hands to a paint function (SpritePainter in sprites.js).
export type Painter = Parameters<Parameters<typeof renderSprite>[3]>[0];

export const ART = {
  CROP_FARM: 14, LIVESTOCK_FARM: 15, SHEEP_FARM: 16,
  WOOL_MILL: 17, PETTING_FARM: 18, CASINO: 19, STUDIO: 20, SPACE_CENTER: 21, LAB: 22,
} as const;

export const STAGE = { NEW: 0, GROWING: 1, GROWN: 2, FLOCK_AWAY: 3 } as const;

export const LOOK_ANIMAL = 4;
export const ANIMAL = { SHEEP: 0 } as const;

export interface Part {
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  draw(p: Painter): void;
}

// The art of one kind of farm building, for every size it comes in. farm-sprites.ts keeps the
// list of them; the sheep farm (sheep-farm.ts) is the worked example.
export interface FarmArt {
  readonly art: number;                  // one of ART: the look's type
  readonly name: string;                 // the building's name in the game
  readonly looks: readonly string[];     // a name for each stage it draws, in order
  height(size: number): number;          // sprite height in world units for its tallest look
  paint(p: Painter, vc: number, size: number, stage: number): void;
  massing(size: number, stage: number): number[][];   // boxes [x, y, w, d, h] for shadows and picking
}

export class FarmModel {
  readonly parts: Part[] = [];
  add(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, draw: (p: Painter) => void): void {
    this.parts.push({ x0, y0, z0, x1, y1, z1, draw });
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, hex: string, opt?: object): void {
    this.add(x, y, z, x + w, y + d, z + h, (p) => p.box(x, y, z, w, d, h, hex, opt));
  }
}

// Back-to-front order of a model's parts in one view, as in sprites.js: a part goes after another
// when it lies beyond it along a view axis (or above it); parts whose boxes intersect keep the
// order they were added in.
export function orderParts(parts: readonly Part[], rot: number, size: number): Part[] {
  const n = parts.length, E = 1e-6;
  const v = parts.map((p) => {
    const a0 = rotX(rot, size, p.x0, p.y0), a1 = rotX(rot, size, p.x1, p.y1);
    const b0 = rotY(rot, size, p.x0, p.y0), b1 = rotY(rot, size, p.x1, p.y1);
    return { a0: Math.min(a0, a1), a1: Math.max(a0, a1), b0: Math.min(b0, b1), b1: Math.max(b0, b1), z0: p.z0, z1: p.z1 };
  });
  type Box = (typeof v)[number];
  const before = (A: Box, B: Box) => B.a0 >= A.a1 - E || B.b0 >= A.b1 - E || B.z0 >= A.z1 - E;
  const indeg = new Array<number>(n).fill(0), adj = Array.from({ length: n }, () => [] as number[]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const ij = before(v[i], v[j]), ji = before(v[j], v[i]);
      if (ij && ji) continue;
      if (ji && !ij) { adj[j].push(i); indeg[i]++; } else { adj[i].push(j); indeg[j]++; }
    }
  }
  const out: Part[] = [], done = new Uint8Array(n);
  while (out.length < n) {
    let pick = -1;
    for (let k = 0; k < n; k++) if (!done[k] && indeg[k] <= 0) { pick = k; break; }
    if (pick < 0) for (let k = 0; k < n; k++) if (!done[k]) { pick = k; break; }
    done[pick] = 1;
    out.push(parts[pick]);
    for (const j of adj[pick]) indeg[j]--;
  }
  return out;
}

export function paintParts(p: Painter, m: FarmModel, size: number): void {
  for (const part of orderParts(m.parts, p.rot, size)) part.draw(p);
}
