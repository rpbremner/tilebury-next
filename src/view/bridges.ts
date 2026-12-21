/* Bridges (3.8): a road over water drawn as a bridge, from the map alone. Nothing here is saved,
   and routing, costs, picking, shadows of buildings and Undo work on the map as before.

   Water corners are at height 0, so every road tile on water is a deck at LAND_Z over the water
   at WATER_Z. In view coordinates a tile's deck is a square across its middle (DECK_LO to
   DECK_HI) with an arm to each side its road joins: the road's view mask m, bit d for DIRS[d]
   (0 -b, 1 +a, 2 +b, 3 -a). Arms that reach land (`land`) end on a stone abutment in the bank.

   - The cached ground (render.js) takes what lies under the road: the deck's shadow on the water,
     the shade under its edges, a pier with a rim of foam under each joint between two bridge
     tiles, the abutments and the deck's two visible side faces, all before the land (a bank in
     front covers them), then the deck itself under the kerbs and asphalt.
   - Railings with posts, and stone end pillars with lamps at the banks, are sprites in the scene:
     a tile's back railings go before the cars on its diagonal and its front railings after them,
     so cars drive between the two in every rotation.

   The railing sprites are props (LOOK_PROP) of types 248 and 249; farm props use 0-63. Their
   variant holds m and the low two bits of land, their stage the high two, and their facing is
   always the view, 0: a sprite is drawn for the view mask, not turned with the camera. */
import { LAND_Z, TERRAIN, WATER_Z, ZK } from '../core/config.js';
import {
  LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, LOOK_PROP, lookFamily, lookStage, lookType, lookVariant, makeLook,
  spriteLight, spriteLook,
} from '../core/look.ts';
import type { FrameList } from './frame.ts';
import { renderSprite } from './sprites.js';

type Painter = Parameters<Parameters<typeof renderSprite>[3]>[0];
type Paths = (name: string) => Path2D;

const K2 = 2 * ZK;
const DECK_LO = 0.05, DECK_HI = 0.95;          // the deck's edges across a tile; kerbs are at 0.08 and 0.92
const UNDER = LAND_Z - 0.045;                  // underside of the deck slab
const RAIL_LO = 0.068, RAIL_HI = 0.932;        // railing lines, just outside the kerbs
const PIER = 0.055;    // half a pier's thickness along the bridge
const NOSE = 0.04;     // how far a pier reaches past the deck's edges
const WING = 0.06;     // how far an abutment reaches past them
const ABUT = 0.1;      // how far an abutment reaches into the water tile
const SHADOW_A = 0.14, SHADOW_B = -0.1;        // the deck's shadow on the water, in view units

export const DECK = '#bcb6ab';
export const FASCIA = '#d6d0c4';
export const PIER_STONE = '#bfb6a6';
export const ABUTMENT = '#b3a794';
export const SHADE = 'rgba(12,30,44,0.6)';

// ---- The cached ground ------------------------------------------------------------------

// Adds a tile's deck at height z, moved by (oa, ob): the middle square and an arm to each
// joined side. Arms over water overlap the next deck a little, so the fill has no seams; arms
// that reach land stop at the bank.
function deck(p: Path2D, a: number, b: number, m: number, land: number, z: number, oa = 0, ob = 0): void {
  const s = K2 * z, x = a - s + oa, y = b - s + ob, w = DECK_HI - DECK_LO;
  const reach = (d: number) => (land & d ? 0 : 0.01);
  p.rect(x + DECK_LO, y + DECK_LO, w, w);
  if (m & 1) p.rect(x + DECK_LO, y - reach(1), w, DECK_LO + 0.01 + reach(1));
  if (m & 2) p.rect(x + DECK_HI - 0.01, y + DECK_LO, 1.01 - DECK_HI + reach(2), w);
  if (m & 4) p.rect(x + DECK_LO, y + DECK_HI - 0.01, w, 1.01 - DECK_HI + reach(4));
  if (m & 8) p.rect(x - reach(8), y + DECK_LO, DECK_LO + 0.01 + reach(8), w);
}

// A vertical face on the line b = y from a0 to a1 (facing +b, the left of the screen), or on the
// line a = x from b0 to b1 (facing +a, the right), from height z0 to z1.
function faceB(p: Path2D, a0: number, a1: number, y: number, z0: number, z1: number): void {
  const s0 = K2 * z0, s1 = K2 * z1;
  p.moveTo(a0 - s0, y - s0); p.lineTo(a1 - s0, y - s0); p.lineTo(a1 - s1, y - s1); p.lineTo(a0 - s1, y - s1);
  p.closePath();
}
function faceA(p: Path2D, x: number, b0: number, b1: number, z0: number, z1: number): void {
  const s0 = K2 * z0, s1 = K2 * z1;
  p.moveTo(x - s0, b0 - s0); p.lineTo(x - s1, b0 - s1); p.lineTo(x - s1, b1 - s1); p.lineTo(x - s0, b1 - s0);
  p.closePath();
}

// A box's two visible sides and its top, into the outlines `${name}Left`, `Right` and `Top`.
function block(paths: Paths, name: string, a0: number, b0: number, a1: number, b1: number, z0: number, z1: number): void {
  faceB(paths(`${name}Left`), a0, a1, b1, z0, z1);
  faceA(paths(`${name}Right`), a1, b0, b1, z0, z1);
  const s = K2 * z1;
  paths(`${name}Top`).rect(a0 - s, b0 - s, a1 - a0, b1 - b0);
}

// A pier, with a rim of foam where it stands in the water.
function pier(paths: Paths, a0: number, b0: number, a1: number, b1: number): void {
  const s = K2 * WATER_Z, f = 0.018;
  paths('pierFoam').rect(a0 - f - s, b0 - f - s, a1 - a0 + 2 * f, b1 - b0 + 2 * f);
  block(paths, 'pier', a0, b0, a1, b1, WATER_Z - 0.01, UNDER);
}

// The runs of an outer edge of a deck along one line: [0, lo] when the arm before it is there,
// [lo, hi] when the arm through it isn't, [hi, 1] when the arm after it is. Calls edge(s, e) per run.
function runs(before: number, across: number, after: number, lo: number, hi: number, edge: (s: number, e: number) => void): void {
  let s = -1;
  const ends = [0, lo, hi, 1], on = [before !== 0, across === 0, after !== 0];
  for (let k = 0; k < 3; k++) {
    if (on[k] && s < 0) s = ends[k];
    if (!on[k] && s >= 0) { edge(s, ends[k]); s = -1; }
  }
  if (s >= 0) edge(s, 1);
}

// Adds view tile (a, b) of a bridge to a block of ground outlines. m: the view directions its road
// joins; land: those of them that reach land. The pier under the joint toward +a or +b belongs to
// this tile, so each joint has one.
export function addBridgeTile(paths: Paths, a: number, b: number, m: number, land: number): void {
  deck(paths('deckShadow'), a, b, m, land, WATER_Z, SHADOW_A, SHADOW_B);
  deck(paths('bridgeShade'), a, b, m, land, WATER_Z);
  if ((m & 2) && !(land & 2)) pier(paths, a + 1 - PIER, b + DECK_LO - NOSE, a + 1 + PIER, b + DECK_HI + NOSE);
  if ((m & 4) && !(land & 4)) pier(paths, a + DECK_LO - NOSE, b + 1 - PIER, a + DECK_HI + NOSE, b + 1 + PIER);
  runs(m & 8, m & 4, m & 2, DECK_LO, DECK_HI, (s, e) => faceB(paths('fasciaLeft'), a + s, a + e, b + DECK_HI, UNDER, LAND_Z));
  runs(m & 1, m & 2, m & 4, DECK_LO, DECK_HI, (s, e) => faceA(paths('fasciaRight'), a + DECK_HI, b + s, b + e, UNDER, LAND_Z));
  const lo = DECK_LO - WING, hi = DECK_HI + WING, z0 = WATER_Z - 0.01;
  if (land & 1) block(paths, 'abutment', a + lo, b, a + hi, b + ABUT, z0, LAND_Z);
  if (land & 2) block(paths, 'abutment', a + 1 - ABUT, b + lo, a + 1, b + hi, z0, LAND_Z);
  if (land & 4) block(paths, 'abutment', a + lo, b + 1 - ABUT, a + hi, b + 1, z0, LAND_Z);
  if (land & 8) block(paths, 'abutment', a, b + lo, a + ABUT, b + hi, z0, LAND_Z);
  deck(paths('deck'), a, b, m, land, LAND_Z);
}

// The view mask of the road at view tile (a, b) and the arms of it that reach land: [m, land].
export function bridgeArms(
  world: { n: number; terrain: ArrayLike<number>; roadMask(x: number, y: number): number },
  rot: number, n: number, a: number, b: number, wtile: (a: number, b: number) => number,
  dirs: readonly (readonly number[])[],
): [number, number] {
  const i = wtile(a, b), mask = world.roadMask(i % n, (i / n) | 0);
  let m = 0, land = 0;
  for (let d = 0; d < 4; d++) {
    if (!(mask & (1 << d))) continue;
    const vd = (d + rot) & 3, na = a + dirs[vd][0], nb = b + dirs[vd][1];
    m |= 1 << vd;
    if (na >= 0 && nb >= 0 && na < n && nb < n && world.terrain[wtile(na, nb)] !== TERRAIN.WATER) land |= 1 << vd;
  }
  return [m, land];
}

// ---- Railing sprites ------------------------------------------------------------------------

export const RAIL_BACK = 248, RAIL_FRONT = 249;
export const BRIDGE_SPRITE_HEIGHT = 0.22;
const RAIL = '#f1ece2', POST = '#e4ddd0', PLINTH = '#cbc4b7', PILLAR = '#c4b8a5', CAP = '#e0d7c7';

export function ownsBridgeLook(look: number): boolean {
  const type = lookType(look);
  return lookFamily(look) === LOOK_PROP && (type === RAIL_BACK || type === RAIL_FRONT);
}

// The view key of a tile's back or front railings, or 0 when that side has none.
export function railKey(front: boolean, m: number, land: number): number {
  if (!railParts(front, m, land)) return 0;
  return makeLook(LOOK_PROP, front ? RAIL_FRONT : RAIL_BACK, m | ((land & 3) << 4), 1, 1, land >> 2, 0);
}

// The light a railing sprite needs at night: lit when it has a lamp, at a bank.
function railLight(land: number): number {
  return land ? LIGHT_LIT : LIGHT_DARK;
}

interface Run { along: 'a' | 'b'; at: number; s: number; e: number }

// The railings of one side of a tile: runs along the line b = at ('a', the runs go along a) or
// a = at ('b'), and the pillars at the ends that reach the bank. Counts them when out is absent.
function railParts(front: boolean, m: number, land: number, out?: { runs: Run[]; pillars: number[][] }): number {
  let n = 0;
  const lineA = front ? RAIL_HI : RAIL_LO;
  const add = (along: 'a' | 'b', at: number) => (s: number, e: number) => {
    n++;
    out?.runs.push({ along, at, s, e });
  };
  // Along a, on the line b = lineA: the -a arm, the middle unless the arm across is there, the +a arm.
  runs(m & 8, m & (front ? 4 : 1), m & 2, RAIL_LO, RAIL_HI, add('a', lineA));
  runs(m & 1, m & (front ? 2 : 8), m & 4, RAIL_LO, RAIL_HI, add('b', lineA));
  const pillar = (x: number, y: number) => { n++; out?.pillars.push([x, y]); };
  if (land & 8) pillar(0.035, lineA);
  if (land & 2) pillar(0.965, lineA);
  if (land & 1) pillar(lineA, 0.035);
  if (land & 4) pillar(lineA, 0.965);
  return n;
}

function paintRails(p: Painter, front: boolean, m: number, land: number): void {
  const parts = { runs: [] as Run[], pillars: [] as number[][] };
  railParts(front, m, land, parts);
  const near = (x: number, y: number) => parts.pillars.some(([px, py]) => Math.abs(px - x) < 0.05 && Math.abs(py - y) < 0.05);
  // Runs along b, then along a: the two lines of a side only meet at a corner post.
  parts.runs.sort((r, q) => (r.along === q.along ? r.s - q.s : r.along === 'b' ? -1 : 1));
  for (const r of parts.runs) {
    // A run stops at a pillar, if it reaches one.
    const s = near(r.along === 'a' ? r.s + 0.035 : r.at, r.along === 'a' ? r.at : r.s + 0.035) ? r.s + 0.06 : r.s;
    const e = near(r.along === 'a' ? r.e - 0.035 : r.at, r.along === 'a' ? r.at : r.e - 0.035) ? r.e - 0.06 : r.e;
    if (e <= s) continue;
    const box = (u0: number, u1: number, half: number, z: number, h: number, hex: string) => {
      if (r.along === 'a') p.box(u0, r.at - half, z, u1 - u0, 2 * half, h, hex);
      else p.box(r.at - half, u0, z, 2 * half, u1 - u0, h, hex);
    };
    box(s, e, 0.013, 0, 0.022, PLINTH);
    for (let k = 0; k < 5; k++) {
      const u = 0.1 + 0.2 * k;
      if (u > s + 0.01 && u < e - 0.01) box(u - 0.009, u + 0.009, 0.009, 0.022, 0.062, POST);
    }
    if (s > 0.001) box(s, s + 0.018, 0.009, 0.022, 0.062, POST);
    if (e < 0.999) box(e - 0.018, e, 0.009, 0.022, 0.062, POST);
    box(s, e, 0.011, 0.084, 0.016, RAIL);
  }
  for (const [x, y] of parts.pillars) {
    p.box(x - 0.032, y - 0.032, 0, 0.064, 0.064, 0.125, PILLAR);
    p.box(x - 0.038, y - 0.038, 0.125, 0.076, 0.076, 0.014, CAP);
    const lit = !!p.night && !!p.lights;
    p.box(x - 0.014, y - 0.014, 0.139, 0.028, 0.028, 0.034, lit ? '#ffe7a3' : '#e9e2cf', lit ? { glow: true } : undefined);
    p.box(x - 0.018, y - 0.018, 0.173, 0.036, 0.036, 0.008, '#5f5a52');
    if (lit) p.disc(x, y, 0.156, 0.07, 'rgba(255,214,130,0.3)');
  }
}

// The sprite of a railing key, as sprite-cache.ts paints the others.
export function paintBridgeSprite(key: number, B: number): ReturnType<typeof renderSprite> {
  const look = spriteLook(key), light = spriteLight(key), vc = lookVariant(look);
  const m = vc & 15, land = ((vc >> 4) & 3) | (lookStage(look) << 2);
  return renderSprite(B, 1, BRIDGE_SPRITE_HEIGHT, (p) => paintRails(p, lookType(look) === RAIL_FRONT, m, land),
    light !== LIGHT_DAY, light === LIGHT_LIT, 0, 0);
}

// ---- The scene's railings ---------------------------------------------------------------------

interface RailView {
  readonly v: { readonly T: number };
  onScreen(a: number, b: number, below: number): boolean;
}
interface Range { a0: number; a1: number; b0: number; b1: number }
interface BridgeMap {
  readonly n: number;
  readonly version: number;
  readonly terrain: ArrayLike<number>;
  readonly road: ArrayLike<number>;
  roadMask(x: number, y: number): number;
}

// The bridge tiles of the map as the camera sees it, by view diagonal, rebuilt only when the map
// or the view rotation changes, so that a frame allocates nothing.
export class BridgeRails {
  private world: BridgeMap | null = null;
  private version = -1;
  private rot = -1;
  private count = 0;
  private at = new Int32Array(0);       // a, b per tile
  private keys = new Int32Array(0);     // back key, front key per tile
  private lights = new Uint8Array(0);   // back light, front light per tile
  private rows = new Int32Array(0);     // first tile of each diagonal, and the end
  private view: RailView | null = null;
  private range: Range | null = null;

  sync(world: BridgeMap, rot: number, wtile: (a: number, b: number) => number, dirs: readonly (readonly number[])[]): void {
    if (world === this.world && world.version === this.version && rot === this.rot) return;
    this.world = world;
    this.version = world.version;
    this.rot = rot;
    const n = world.n;
    if (this.rows.length < 2 * n + 1) this.rows = new Int32Array(2 * n + 1);
    const rows = this.rows;
    rows.fill(0);
    let count = 0;
    for (let i = 0; i < n * n; i++) if (world.road[i] && world.terrain[i] === TERRAIN.WATER) count++;
    if (this.at.length < 2 * count) {
      this.at = new Int32Array(2 * count);
      this.keys = new Int32Array(2 * count);
      this.lights = new Uint8Array(2 * count);
    }
    this.count = count;
    if (!count) return;
    // Count the tiles on each diagonal, then place them in order.
    for (let b = 0; b < n; b++) {
      for (let a = 0; a < n; a++) {
        const i = wtile(a, b);
        if (world.road[i] && world.terrain[i] === TERRAIN.WATER) rows[a + b + 1]++;
      }
    }
    for (let d = 1; d <= 2 * n; d++) rows[d] += rows[d - 1];
    const next = rows.slice(0, 2 * n);
    for (let b = 0; b < n; b++) {
      for (let a = 0; a < n; a++) {
        const i = wtile(a, b);
        if (!world.road[i] || world.terrain[i] !== TERRAIN.WATER) continue;
        const k = next[a + b]++, [m, land] = bridgeArms(world, rot, n, a, b, wtile, dirs);
        this.at[2 * k] = a; this.at[2 * k + 1] = b;
        this.keys[2 * k] = railKey(false, m, land); this.keys[2 * k + 1] = railKey(true, m, land);
        this.lights[2 * k] = this.lights[2 * k + 1] = railLight(land);
      }
    }
  }

  prepare(view: RailView, range: Range): void {
    this.view = view;
    this.range = range;
  }

  // The back (front = false) or front railings of the bridge tiles on view diagonal d.
  emit(list: FrameList, d: number, front: boolean): void {
    if (!this.count || d < 0 || d + 1 >= this.rows.length) return;
    const view = this.view!, r = this.range!, side = front ? 1 : 0;
    for (let k = this.rows[d], end = this.rows[d + 1]; k < end; k++) {
      const key = this.keys[2 * k + side];
      if (!key) continue;
      const a = this.at[2 * k], b = this.at[2 * k + 1];
      if (a < r.a0 || a > r.a1 || b < r.b0 || b > r.b1 || !view.onScreen(a, b, view.v.T)) continue;
      list.sprite(key, this.lights[2 * k + side], a, b, LAND_Z, d, 1);
    }
  }
}
