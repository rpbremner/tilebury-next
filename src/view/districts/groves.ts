/* Woodland Park on wooded land. A park keeps the wild trees on its lot (world.js addBuilding keeps
   a park's tree clusters, and they are there again if the park is cleared), so the woods show
   them where they stood, in place of the trees the art would plant on those tiles; the art's own
   trees beside them make room. A kept tree that would stand on the trail, in the pond, under the
   shelter, at the trailhead or among the rocks stays on the map but out of the picture, and the
   art's trees fill its tile as before.

   No woodland gets sprites of its own: every Woodland on wooded land is drawn from sprites they all
   share, a bounded set whatever the trees.
   - Its floor, the building's look with variant FLOOR + v: the woods' ground, trail and pond, with
     the shadows and night light of what stands on them.
   - Its pieces, looks one tile across with variant PIECES + k at the site's stage and facing: each
     sign, lamp, bench, shelter, pier, reed, rock and person of the woods (parks.ts woodlandPark
     without its trees), drawn where it stands in the woods.
   - Its trees, tree decos' looks with variant i + 1 (sprite-cache.ts): tree i of a map tree
     cluster alone, one tile across. The kept wild trees are their own clusters' trees, where they
     stood; each of the art's own trees is the cluster tree of its kind and color nearest its size.
   The district driver draws the pieces and trees over the floor column by column, as the scene
   draws the building's slices, in the woods' painter's order (orderParts): they cover one another
   as the art's parts do, and the town in front covers them. Picking, the selection outline and
   the shadows are the woodland's. */
import { BT, DECO_TREE_MAX, DECO_TREE_MIN, ZK, isTreeDeco } from '../../core/config.js';
import { LOOK_BUILDING, LOOK_DECO, lookFamily, lookStage, lookType, lookVariant, makeLook, viewKey } from '../../core/look.ts';
import { clamp, hashInt, rotRectX, rotRectY, rotX, rotY, unrotX, unrotY } from '../../core/util.js';
import type { BuildingArt } from '../building-art.ts';
import { buildingGeometry } from '../building-geometry.ts';
import { orderParts, type Part, type Painter } from '../farms/model.ts';
import { cellPainter, treeCluster } from '../sprites.js';
import { STAGE, stageOf } from './art.ts';
import { DistrictModel } from './kit.ts';
import { WOODLAND_PARK, woodlandPark, woodlandRoom, woodlandTrees } from './parks.ts';

const SIZE = WOODLAND_PARK.size;
// Woodland look variants past the art's own: FLOOR + v is the floor of variant v, PIECES + k the
// woods' piece k.
export const FLOOR = 2;
export const PIECES = 4;
// A woodland's look with its floor in place of the whole art.
export const FLOOR_LOOK = FLOOR << 9;

// The woods without their trees at a stage, for variant v: its ground and its pieces.
interface Bare { readonly ground: readonly Part[]; readonly pieces: readonly Part[] }
const bare: (Bare | undefined)[] = [];

function bareWoods(v: number, stage: number): Bare {
  const key = (v & 1) * 4 + (stage & 3);
  let w = bare[key];
  if (!w) {
    const m = new DistrictModel(SIZE);
    woodlandPark(m, v & 1, stageOf(stage), false);
    w = bare[key] = { ground: m.parts.filter(q => q.z1 <= 1e-6), pieces: m.parts.filter(q => q.z1 > 1e-6) };
  }
  return w;
}

// The pieces of the woods at a stage (the same for both variants: only the ground and the trees
// differ), as parts in the woods' coordinates at facing 0.
export function woodsPieces(stage: number): readonly Part[] { return bareWoods(0, stage).pieces; }

// The view-local corner of the one-tile cell a piece is drawn in, centered on its box.
function cellA(q: Part, view: number): number { return rotRectX(view, SIZE, (q.x0 + q.x1) / 2 - 0.5, (q.y0 + q.y1) / 2 - 0.5, 1); }
function cellB(q: Part, view: number): number { return rotRectY(view, SIZE, (q.x0 + q.x1) / 2 - 0.5, (q.y0 + q.y1) / 2 - 0.5, 1); }

export function ownsWoodsLook(look: number): boolean {
  return lookFamily(look) === LOOK_BUILDING && lookType(look) === BT.WOODLAND_PARK && lookVariant(look) >= FLOOR;
}

// The look of piece k at a stage, turned to `facing` with the woods.
export function pieceLook(k: number, stage: number, facing: number): number {
  return makeLook(LOOK_BUILDING, BT.WOODLAND_PARK, PIECES + k, 1, 1, stage & 3, facing & 3);
}

// The look of tree i (treeCluster's order) of a tree cluster, alone.
export function clusterTreeLook(deco: number, i: number): number {
  return makeLook(LOOK_DECO, deco, i + 1, 1, 1, 0, 0);
}

const floorGeometry = buildingGeometry(look => WOODLAND_PARK.massing(lookVariant(look) - FLOOR, lookStage(look)));
const pieceGeometry = buildingGeometry(() => []);
const geometryOf = (look: number) => (lookVariant(look) < PIECES ? floorGeometry : pieceGeometry);

// The art of a woodland's floor and pieces (appearance.ts stockArt).
export const woodsArt: BuildingArt = {
  height: () => WOODLAND_PARK.height,
  seed: look => BT.WOODLAND_PARK * 97 + (lookVariant(look) < PIECES ? lookVariant(look) - FLOOR : 0),
  paint(p: Painter, look: number) {
    const variant = lookVariant(look), stage = lookStage(look);
    if (variant < PIECES) {
      for (const q of bareWoods(variant - FLOOR, stage).ground) q.draw(p);
      return;
    }
    const q = woodsPieces(stage)[variant - PIECES];
    if (q) q.draw(cellPainter(p, SIZE, cellA(q, p.rot), cellB(q, p.rot)));
  },
  geometry: {
    viewBoxes: (look, rot) => geometryOf(look).viewBoxes(look, rot),
    shadowShapes: (look, rot) => geometryOf(look).shadowShapes(look, rot),
    top: look => geometryOf(look).top(look),
  },
};

// p.tree's color for a tree of `kind` and salt: one of three greens or autumn colors.
function shade(kind: number, salt: number): number {
  return kind === 2 ? hashInt(salt, 3, 9) % 3 : kind === 1 ? hashInt(salt, 5, 9) % 3 : 0;
}

// The trees of every map tree cluster, [deco, i, kind, scale, shade], made on first use.
let clusterTrees: (readonly number[])[] | null = null;

// The cluster tree that stands in for one of the art's own trees: [deco, i, scale].
function standIn(kind: number, s: number, salt: number): [number, number, number] {
  if (!clusterTrees) {
    clusterTrees = [];
    for (let deco = DECO_TREE_MIN; deco <= DECO_TREE_MAX; deco++) {
      treeCluster(deco).forEach((t: number[], i: number) => clusterTrees!.push([deco, i, t[2], t[3], shade(t[2], t[4])]));
    }
  }
  const want = shade(kind, salt);
  let best: readonly number[] | null = null, score = Infinity;
  for (const t of clusterTrees) {
    if (t[2] !== kind) continue;
    const d = Math.abs(t[3] - s) + (t[4] === want ? 0 : 10);
    if (d < score) { best = t; score = d; }
  }
  return best ? [best[0], best[1], best[3]] : [1, 0, s];
}

// A tree of the woods: where it stands in the woods' coordinates at facing 0, its scale, its
// sprite's view key and whether it is a kept wild tree.
interface WoodsTree { readonly x: number; readonly y: number; readonly s: number; readonly key: number; readonly wild: boolean }

// What the driver draws over one woodland's floor in one view at one stage. Item i is a piece or
// a tree: its sprite's view key, its kind (PIECE, TREE or WILD), and the view-local corner (a, b)
// of the one-tile cell its sprite covers, from the woods' view-local corner. Half-tile screen
// column c (-SIZE to SIZE - 1, from the woods' middle) shows items order[start[c + SIZE]] to
// order[start[c + SIZE + 1] - 1], back to front.
export const PIECE = 0, TREE = 1, WILD = 2;
export interface GrovePlan {
  readonly n: number;
  readonly keys: Int32Array;
  readonly kinds: Uint8Array;
  readonly a: Float64Array;
  readonly b: Float64Array;
  readonly start: Int32Array;
  readonly order: Int32Array;
}

interface Item extends Part { readonly piece: number; readonly tree: WoodsTree | null }
const noDraw = () => {};

// How far each side of a tree's trunk its sprite paints, in half-tile columns per unit of scale:
// its crown to the left, its shadow to the right (sprites.js tree and shadowDisc).
const CROWN = 0.32, SHADOW = 0.6, EDGE = 0.04;
// And round a piece's box: lamp glows, shadows and outlines.
const PAD = 0.35;

export class Grove {
  readonly facing: number;
  readonly variant: number;
  // The tree decos on the lot by tile (row by row from its corner on the map), 0 where none.
  private readonly decos: Uint8Array;
  // The kept wild trees in the woods' coordinates at facing 0: x, y, deco, i and scale.
  private readonly wild: (readonly number[])[] = [];
  private readonly forests: (WoodsTree[] | undefined)[] = [];
  private readonly plans: (GrovePlan | undefined)[] = [];

  // The woods of variant `variant` turned to `facing` on the lot at (x, y) of a map n tiles across.
  constructor(deco: ArrayLike<number>, n: number, x: number, y: number, facing: number, variant: number) {
    this.facing = facing & 3;
    this.variant = variant & 1;
    this.decos = new Uint8Array(SIZE * SIZE);
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const d = deco[(y + j) * n + x + i];
        if (!isTreeDeco(d)) continue;
        this.decos[j * SIZE + i] = d;
        treeCluster(d).forEach((t: number[], k: number) => {
          this.wild.push([unrotX(this.facing, SIZE, i + t[0], j + t[1]), unrotY(this.facing, SIZE, i + t[0], j + t[1]), d, k, t[3]]);
        });
      }
    }
  }

  // Whether these are still the woods on the lot at (x, y), turned to `facing`, of `variant`.
  stillOn(deco: ArrayLike<number>, n: number, x: number, y: number, facing: number, variant: number): boolean {
    if (facing !== this.facing || variant !== this.variant) return false;
    for (let j = 0; j < SIZE; j++) {
      for (let i = 0; i < SIZE; i++) {
        const d = deco[(y + j) * n + x + i];
        if ((isTreeDeco(d) ? d : 0) !== this.decos[j * SIZE + i]) return false;
      }
    }
    return true;
  }

  // The woods' trees, with the gardener clipping the topiary or not: the kept wild trees with room,
  // and the art's own trees clear of them.
  trees(gardener: boolean): readonly WoodsTree[] {
    const k = gardener ? 1 : 0;
    let trees = this.forests[k];
    if (trees) return trees;
    trees = [];
    for (const [x, y, deco, i, s] of this.wild) {
      if (woodlandRoom(x, y, gardener)) trees.push({ x, y, s, key: viewKey(clusterTreeLook(deco, i), 0), wild: true });
    }
    const kept = trees.slice(), tiles = new Set(kept.map(t => Math.floor(t.x) + Math.floor(t.y) * SIZE));
    for (const [x, y, kind, s] of woodlandTrees(this.variant, gardener)) {
      if (tiles.has(Math.floor(x) + Math.floor(y) * SIZE) || kept.some(t => Math.hypot(t.x - x, t.y - y) < 0.24)) continue;
      const [deco, i, scale] = standIn(kind, s, Math.round(x * 100 + y * 7));
      trees.push({ x, y, s: scale, key: viewKey(clusterTreeLook(deco, i), 0), wild: false });
    }
    return this.forests[k] = trees;
  }

  // What to draw over the floor in view `view` (the woods' facing plus the camera's rotation) at
  // `stage`, worked out once.
  plan(view: number, stage: number): GrovePlan {
    const k = (view & 3) * 4 + (stage & 3);
    return this.plans[k] ??= this.makePlan(view & 3, stage & 3);
  }

  private makePlan(view: number, stage: number): GrovePlan {
    const trees = this.trees(stage === STAGE.EVENT), pieces = woodsPieces(stage), items: Item[] = [];
    pieces.forEach((q, piece) => {
      // A person who would stand in a tree stays home (as kit.ts clearOf keeps the art's people).
      const person = q.x1 - q.x0 <= 0.06 && q.y1 - q.y0 <= 0.06, cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2;
      if (person && trees.some(t => Math.abs(t.x - cx) < 0.085 && Math.abs(t.y - cy) < 0.085)) return;
      items.push({ x0: q.x0, y0: q.y0, z0: q.z0, x1: q.x1, y1: q.y1, z1: q.z1, draw: noDraw, piece, tree: null });
    });
    for (const t of trees) {
      items.push({ x0: t.x - 0.05, y0: t.y - 0.05, z0: 0, x1: t.x + 0.05, y1: t.y + 0.05, z1: 0.78 * t.s, draw: noDraw, piece: -1, tree: t });
    }
    const sorted = orderParts(items, view, SIZE) as Item[], n = sorted.length, rot = (view - this.facing) & 3;
    const keys = new Int32Array(n), kinds = new Uint8Array(n), a = new Float64Array(n), b = new Float64Array(n);
    const columns: number[][] = Array.from({ length: 2 * SIZE }, () => []);
    sorted.forEach((it, i) => {
      let lo: number, hi: number;
      if (it.tree) {
        const t = it.tree, ta = rotX(view, SIZE, t.x, t.y), tb = rotY(view, SIZE, t.x, t.y);
        keys[i] = t.key;
        kinds[i] = t.wild ? WILD : TREE;
        a[i] = ta - 0.5;
        b[i] = tb - 0.5;
        lo = ta - tb - CROWN * t.s - EDGE;
        hi = ta - tb + SHADOW * t.s + EDGE;
      } else {
        keys[i] = viewKey(pieceLook(it.piece, stage, this.facing), rot);
        kinds[i] = PIECE;
        a[i] = cellA(it, view);
        b[i] = cellB(it, view);
        lo = Infinity; hi = -Infinity;
        for (const [x, y] of [[it.x0, it.y0], [it.x1, it.y0], [it.x0, it.y1], [it.x1, it.y1]]) {
          const c = rotX(view, SIZE, x, y) - rotY(view, SIZE, x, y);
          lo = Math.min(lo, c);
          hi = Math.max(hi, c);
        }
        lo -= PAD;
        hi += PAD;
      }
      const c0 = clamp(Math.floor(lo), -SIZE, SIZE - 1), c1 = clamp(Math.floor(hi), -SIZE, SIZE - 1);
      for (let c = c0; c <= c1; c++) columns[c + SIZE].push(i);
    });
    const start = new Int32Array(2 * SIZE + 1), order = new Int32Array(columns.reduce((sum, c) => sum + c.length, 0));
    columns.forEach((c, k) => {
      start[k + 1] = start[k] + c.length;
      order.set(c, start[k]);
    });
    return { n, keys, kinds, a, b, start, order };
  }
}

// The woods on the lot at (x, y) for a woodland look turned to `facing` with art variant `variant`:
// `prior` if they are still the same, otherwise new.
export function groveFor(deco: ArrayLike<number>, n: number, x: number, y: number, facing: number, variant: number, prior: Grove | null): Grove {
  return prior?.stillOn(deco, n, x, y, facing, variant) ? prior : new Grove(deco, n, x, y, facing, variant);
}

// How far up to draw a sprite whose cell's corner is (a, b) from the woods' view-local corner so
// that, scaled by `grow` about its own corner, it stays where the floor scaled about the woods'
// corner puts it as the woods grow into place.
export function growLift(a: number, b: number, grow: number): number { return (1 - grow) * (a + b) / (4 * ZK); }
