/* Sheep: one painter for a sheep anywhere in a model (grazing, standing or lying in a pasture, or
   trotting), and the sprites of a trotting sheep for a flock on the roads.

   A trotting sheep is a sprite like a car's: a one-tile canvas painted for one of the four view
   directions (0 up-right, 1 down-right, 2 down-left, 3 up-left on screen), centered on the tile.
   Its look (model.ts) holds the trot frame in `stage` and the item it carries in `variant`.
   Frames 1 and 3 are the moments of suspension: the renderer lifts the sprite by trotBob(frame)
   to make the trot bounce, so no extra sprites are needed for it. */
import { LIGHT_DAY, lookFacing, lookStage, lookVariant, makeLook, spriteLight, spriteLook } from '../../core/look.ts';
import { renderSprite } from '../sprites.js';
import { drawCarried, itemHeight } from './items.ts';
import { ANIMAL, LOOK_ANIMAL, type Painter } from './model.ts';

export const SHEEP_HEIGHT = 0.4;   // sprite height in world units, as a vehicle's
export const BACK_Z = 0.152;       // the top of a standing sheep's back at full scale

// The view-space shadow offset per unit of height in sprites.js (not exported there).
const SHADOW_DX = 0.3, SHADOW_DY = -0.45;
const WOOL = '#f4f1e8', FACE = '#2f2723', LEG = '#3b312b';

export type Pose = 'trot' | 'stand' | 'graze' | 'lie';
export interface SheepStyle {
  pose: Pose;
  frame?: number;    // trot frame, 0-3
  carry?: number;    // item art (items.ts), 0 for none
  wool?: string;
  scale?: number;
}

// Wool puffs [u along the body, v across it, z, radius] for a standing sheep.
const PUFFS: readonly (readonly [number, number, number, number])[] = [
  [-0.048, 0, 0.083, 0.047], [-0.004, 0, 0.088, 0.052], [0.04, 0, 0.085, 0.046],
  [-0.022, -0.026, 0.08, 0.04], [-0.022, 0.026, 0.08, 0.04],
  [0.024, -0.024, 0.083, 0.038], [0.024, 0.024, 0.083, 0.038],
  [-0.03, 0, 0.116, 0.036], [0.014, 0, 0.12, 0.036],
  [-0.088, 0, 0.098, 0.017],
];
// Hips and shoulders [u, v]. Pairs that trot together: front-left with back-right (A), and
// front-right with back-left (B).
const LEGS: readonly (readonly [number, number, 0 | 1])[] = [
  [0.046, -0.026, 0], [-0.044, 0.026, 0], [0.046, 0.026, 1], [-0.044, -0.026, 1],
];
const STRIDE = 0.026;
// Foot offset along the body and lift for pair A then pair B, per trot frame. Frames 1 and 3
// have the feet together under the body: lifted by trotBob they are the trot's moment in the
// air, and unlifted they are a sheep standing still.
const GAIT: readonly (readonly [number, number, number, number])[] = [
  [STRIDE, 0, -STRIDE, 0.012],
  [0, 0, 0, 0],
  [-STRIDE, 0.012, STRIDE, 0],
  [0, 0, 0, 0],
];

// The flock's sheep, and the sheep farm's own, are drawn at 1.5 times the scale of the other farms'
// animals, so that the flock and what it carries read at the game's normal zoom.
export const FLOCK_SCALE = 1.5;

// How far the renderer lifts a trotting sheep's sprite in each frame, in world units.
export function trotBob(frame: number): number { return (frame & 1) ? 0.016 * FLOCK_SCALE : 0; }

// Direction of travel of a view direction, as an angle in the painter's local x, y plane.
export function dirAngle(dir: number): number { return [-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir & 3]; }

interface Piece { key: number; draw(): void }

// A sheep standing at local (x, y), its feet at height z0, facing angle (radians, local axes).
export function drawSheep(p: Painter, x: number, y: number, z0: number, angle: number, style: SheepStyle): void {
  const k = style.scale || 1, pose = style.pose, frame = (style.frame || 0) & 3;
  const fx = Math.cos(angle), fy = Math.sin(angle), sx = -fy, sy = fx;
  const wx = (u: number, v: number) => x + (fx * u + sx * v) * k;
  const wy = (u: number, v: number) => y + (fy * u + sy * v) * k;
  const depth = (u: number, v: number) => { const X = wx(u, v), Y = wy(u, v); return p.A(X, Y) + p.Bv(X, Y); };
  const lie = pose === 'lie', drop = lie ? 0.034 : 0;
  const wool = style.wool || WOOL;
  const g = p.g as CanvasRenderingContext2D;

  // Shadow, cast up and to the right of the screen like the buildings' shadows.
  const ox = SHADOW_DX * 0.12 * 0.6 * k, oy = SHADOW_DY * 0.12 * 0.6 * k, ring: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 12 * Math.PI * 2, X = wx(Math.cos(t) * 0.1, Math.sin(t) * 0.062), Y = wy(Math.cos(t) * 0.1, Math.sin(t) * 0.062);
    ring.push(p.A(X, Y) + ox, p.Bv(X, Y) + oy, z0 + 0.002);
  }
  p.vpoly(ring, 'rgba(20,35,25,0.24)');

  const pieces: Piece[] = [];
  if (!lie) {
    const gait = pose === 'trot' ? GAIT[frame] : [0, 0, 0, 0];
    const width = Math.max(1, p.B * 0.027 * k);
    for (const [u, v, pair] of LEGS) {
      const foot = gait[pair * 2], lift = gait[pair * 2 + 1];
      pieces.push({
        key: depth(u, v) - 0.2,
        draw: () => {
          g.lineCap = 'round';
          p.line(wx(u, v), wy(u, v), z0 + 0.054 * k, wx(u + foot, v), wy(u + foot, v), z0 + lift * k, p.col(LEG), width);
          g.lineCap = 'butt';
        },
      });
    }
  }
  for (const [u, v, z, r] of PUFFS) {
    pieces.push({ key: depth(u, v) + z * 0.5, draw: () => p.blob(wx(u, v), wy(u, v), z0 + (z - drop) * k, r * k, wool) });
  }
  const head = pose === 'graze' ? [0.1, 0.034, 0.118, 0.02] : lie ? [0.086, 0.076, 0.108, 0.066] : [0.088, 0.1, 0.112, 0.088];
  const [hu, hz, mu, mz] = head;
  pieces.push({
    key: depth(hu, 0) + hz * 0.5,
    draw: () => {
      for (const v of [-0.034, 0.034]) {
        const near = depth(hu - 0.01, v) > depth(hu - 0.01, -v);
        if (!near) p.blob(wx(hu - 0.012, v), wy(hu - 0.012, v), z0 + (hz + 0.008) * k, 0.013 * k, FACE);
      }
      p.blob(wx(hu, 0), wy(hu, 0), z0 + hz * k, 0.031 * k, FACE);
      p.blob(wx(mu, 0), wy(mu, 0), z0 + mz * k, 0.021 * k, FACE);
      for (const v of [-0.034, 0.034]) {
        const near = depth(hu - 0.01, v) > depth(hu - 0.01, -v);
        if (near) p.blob(wx(hu - 0.012, v), wy(hu - 0.012, v), z0 + (hz + 0.008) * k, 0.013 * k, FACE);
      }
      p.blob(wx(hu - 0.012, 0), wy(hu - 0.012, 0), z0 + (hz + 0.03) * k, 0.018 * k, wool);
      // Eyes only where they are bigger than a pixel.
      if (p.B * k >= 90) {
        for (const v of [-0.017, 0.017]) {
          if (depth(hu + 0.012, v) < depth(hu, 0)) continue;
          const X = wx(hu + 0.014, v), Y = wy(hu + 0.014, v);
          g.beginPath();
          g.arc(p.X(X, Y), p.Y(X, Y, z0 + (hz + 0.008) * k), Math.max(0.6, p.B * 0.0045 * k), 0, Math.PI * 2);
          g.fillStyle = p.night ? 'rgba(220,226,240,0.55)' : '#f6f2e6';
          g.fill();
        }
      }
    },
  });
  if (style.carry) {
    const item = style.carry;
    pieces.push({ key: depth(-0.01, 0) + 0.155, draw: () => drawCarried(p, item, wx(-0.008, 0), wy(-0.008, 0), z0 + (BACK_Z - drop) * k, angle, k) });
  }
  pieces.sort((a, b) => a.key - b.key);
  for (const piece of pieces) piece.draw();
}

// ---- The flock's sprites -------------------------------------------------------

export function sheepLook(dir: number, frame: number, carry: number): number {
  return makeLook(LOOK_ANIMAL, ANIMAL.SHEEP, carry, 1, 1, frame & 3, dir & 3);
}

// A trotting sheep centered on a one-tile canvas, for view direction dir, at the flock's size.
export function paintTrottingSheep(p: Painter, dir: number, frame: number, carry: number): void {
  drawSheep(p, 0.5, 0.5, 0, dirAngle(dir), { pose: 'trot', frame, carry, scale: FLOCK_SCALE });
}

// The height in world units of a trotting sheep's sprite: a tall item (a balloon on a string) makes
// the lead sheep's sprite taller to fit it.
export function trottingSheepHeight(carry: number): number {
  return FLOCK_SCALE * (carry ? Math.max(SHEEP_HEIGHT, BACK_Z + itemHeight(carry) + 0.03) : SHEEP_HEIGHT);
}

// The sprite of an animal sprite key (LOOK_ANIMAL), as sprite-cache.ts paints the others.
export function paintAnimalSprite(key: number, B: number): ReturnType<typeof renderSprite> {
  const look = spriteLook(key), night = spriteLight(key) !== LIGHT_DAY;
  const view = lookFacing(look), frame = lookStage(look), carry = lookVariant(look);
  return renderSprite(B, 1, trottingSheepHeight(carry), (p) => paintTrottingSheep(p, view, frame, carry), night, false, carry, 0);
}
