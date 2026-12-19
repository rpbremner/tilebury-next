/* Shared pieces of the farm art (3.3): the model and part ordering the art is painted with, and
   the provisional numbers of its looks.

   Integration notes for the coordinator (nothing here is wired into the game yet): farm-driver.ts
   runs the farms in the game, and game-wiring.patch wires it in (tested on the merge with the
   sheep logic and interface); preview/farms/main.ts is the art preview's own stand-in.
   - FarmModel and orderParts copy SpriteModel and orderParts from ../sprites.js, which doesn't
     export them. When it does, use those and delete the copies here.
   - ART holds the model IDs for the `type` field of a building look. They equal the medium
     (3x3) BT ids in the catalog, so every size of a kind takes that kind's medium id as its
     `art`, and its `height` from FarmArt.height(size). LOOK_ANIMAL and LOOK_PROP are two of
     look.ts's free families (4-7) and belong in look.ts with the other families.
   - A farm's growth look is the look's `stage` field: 0, 1 and 2 as it grows, and 3 for a grown
     sheep farm while its flock is out trading. A sheep's `stage` is its trot frame (0-3), its
     `facing` its direction of travel, and its `variant` the item it carries (0 for none).
   - Animation (the specials) never changes a building's sprite every frame. A building's fx()
     returns effects drawn over it each frame: the game's own smoke, dust, flame and glow
     records, and props, small sprites in family LOOK_PROP = 5 (another free family) that move,
     fade and change frame. Draw them after the building, on its frontmost diagonal, as the game
     draws a building's smoke and flames. A repeating event (a rocket launch) may change the
     building's look once when it starts and once when it ends (eventStage), never in between.
   - Drawn that way, effects meant to sit behind part of the building show through it (a ground
     glow seen from behind, fog behind the lab, the departing rocket where the gantry stands in
     front from the north-west). The art keeps such effects out of the way; for the game, sort
     each item by its own position, or give FxItem a layer.
   - squash() scales the whole sprite about its anchor, plot included, so the studio keeps its
     beat to 2%. Scaling only the building would allow a stronger thump.
   - Parts sort by their boxes, and boxes that overlap can form loops the sort can't settle (see
     orderParts). Fences build their pieces with runPiece (farm-parts.ts), and animals and trees
     sort by a box round their middle; tests/fast/farm-order.test.ts checks every look. */
import { makeLook } from '../../core/look.ts';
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

// Props: small animated sprites drawn over a building. Each special owns a range of prop types:
// Casino 0-15, Music Production Studio 16-31, Space Center 32-47, Evil Research Lab 48-63.
export const LOOK_PROP = 5;
export const PROP_RANGE = { CASINO: 0, STUDIO: 16, SPACE_CENTER: 32, LAB: 48 } as const;

// A prop's look: type, a variant (0-63, such as an angle or a color), a canvas size in tiles
// (1-7), a frame (0-3) and a facing in the building's own coordinates (0-3).
export function propLook(type: number, variant: number, size: number, frame: number, facing: number): number {
  return makeLook(LOOK_PROP, type, variant, size, 1, frame & 3, facing & 3);
}

export interface Part {
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number;
  draw(p: Painter): void;
}

// One effect drawn over a building in one frame. x and y are in the building's own coordinates
// at facing 0 (0 to size; outside the plot is allowed), z is the height above its base.
export interface FxItem {
  kind: 'prop' | 'smoke' | 'dust' | 'soot' | 'flame' | 'glow';
  x: number; y: number; z: number;
  alpha: number;            // 0-1
  radius: number;           // puffs, flames and glows: in tiles (the game's particles use 0.05-0.3)
  look: number;             // props: from propLook (its facing is in the building's coordinates)
  scaleY: number;           // props: vertical scale about the anchor, 1 for most
}

// What a building's fx() gets each frame.
export interface FxFrame {
  readonly size: number;
  readonly t: number;       // seconds on a running clock, any start (the town's real-time clock
                            // keeps effects moving while paused, as fires flicker)
  readonly since: number;   // seconds since its event last began, or Infinity
  readonly night: number;   // 0 by day, 1 at night
  readonly lights: boolean; // staffed, day and night; unstaffed, a special stays dark and may go still
}

// A prop's art: painted in its own coordinates (0 to size), centered at (size / 2, size / 2), for
// the view the painter is turned to, as buildings are.
export interface PropArt {
  readonly type: number;
  readonly size: number;    // canvas footprint in tiles
  readonly height: number;  // canvas height in world units
  paint(p: Painter, variant: number, frame: number): void;
}

// The art of one kind of farm building, for every size it comes in. farm-sprites.ts keeps the
// list of them; the sheep farm (sheep-farm.ts) is the worked example, and the specials add the
// optional animation members.
export interface FarmArt {
  readonly art: number;                  // one of ART: the look's type
  readonly name: string;                 // the building's name in the game
  readonly looks: readonly string[];     // a name for each stage it draws, in order
  height(size: number): number;          // sprite height in world units for its tallest look
  paint(p: Painter, vc: number, size: number, stage: number): void;
  massing(size: number, stage: number): number[][];   // boxes [x, y, w, d, h] for shadows and picking

  // Effects over the building this frame, written into out (reuse its objects); returns how many.
  fx?(f: FxFrame, out: FxItem[]): number;
  readonly props?: readonly PropArt[];
  // A repeating event, such as a launch: what the preview's button says, how often it comes
  // (seconds) and how long it lasts. eventStage gives the look during and after it.
  readonly event?: { readonly label: string; readonly every: number; readonly length: number };
  eventStage?(size: number, since: number): number;
  // A vertical scale for the whole building this frame (a beat), 1 for none.
  squash?(t: number, size: number): number;
  // A multiplier for the town's street lights at (dx, dy) tiles from the building's middle.
  streetLights?(t: number, dx: number, dy: number, night: number): number;
}

// An FxItem slot from out, made once and reused.
export function fxSlot(out: FxItem[], k: number): FxItem {
  return out[k] || (out[k] = { kind: 'prop', x: 0, y: 0, z: 0, alpha: 1, radius: 0.1, look: 0, scaleY: 1 });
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
// when it lies beyond it along a view axis (or above it); parts whose boxes intersect keep the order
// they were added in. Boxes that overlap in a chain can form a loop the sort can't settle; it then
// takes the earliest part added and draws others out of order. stats counts those loops
// (tests/fast/farm-order.test.ts keeps them at none).
export function orderParts(parts: readonly Part[], rot: number, size: number, stats?: { loops: number }): Part[] {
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
    if (pick < 0) {
      if (stats) stats.loops++;
      for (let k = 0; k < n; k++) if (!done[k]) { pick = k; break; }
    }
    done[pick] = 1;
    out.push(parts[pick]);
    for (const j of adj[pick]) indeg[j]--;
  }
  return out;
}

export function paintParts(p: Painter, m: FarmModel, size: number): void {
  for (const part of orderParts(m.parts, p.rot, size)) part.draw(p);
}
