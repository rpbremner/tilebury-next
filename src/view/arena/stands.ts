/* The Stadium's match day in its own sprites (sprites.js modelStadium): fans in the stands, the
   two teams on the pitch and the floodlit bowl. Pictures only, painted once per look and size.

   A Stadium's look (src/core/look.ts) carries the match in two fields an ordinary Stadium leaves
   at their defaults: its stage is how full the stands are (STANDS) and its level what is happening
   on the pitch (PLAY). Stage 0 and level 1 paint the Stadium exactly as it has always looked by
   day. At night the bowl is floodlit only in its LIGHT_LIT sprite; arena/stadium.ts asks for that
   light only while a match is being played. */
import { hash01, hashInt } from '../../core/util.js';
import type { Painter } from '../farms/model.ts';

export const STANDS = { EMPTY: 0, SPARSE: 1, HALF: 2, FULL: 3 } as const;
export const PLAY = { NONE: 1, MATCH: 2, GOAL: 3 } as const;

// The share of seats taken at each stage of STANDS.
const SHARE = [0, 0.3, 0.62, 0.94];
// The home club plays in red and white, the visitors in sky blue (as street/palette.ts).
const HOME = '#c8473f', WHITE = '#f4f1ea', AWAY = '#6fb3e0';
const SHIRTS = [HOME, HOME, HOME, HOME, HOME, WHITE, WHITE, '#2f4b7c', '#e8b23a', '#5d6168', '#3f6b47', HOME];
const SKINS = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'];
const HAIR = ['#3a2a1e', '#6b4423', '#d9b96b', '#2b2018', '#9a9a9a'];

type G = CanvasRenderingContext2D;

// A color for the bowl's inside: under the floodlights it keeps most of its day color.
export function floodlit(p: Painter, hex: string, f: number, lit: boolean): string {
  return lit ? p.lit(hex, f * 0.82) : p.col(hex, f);
}

// One fan in a seat at world (x, y, z) of the Stadium's lot, k for the shirt and face. Standing
// fans hold a scarf up over their heads.
function fan(p: Painter, x: number, y: number, z: number, k: number, up: boolean, lit: boolean): void {
  const g = p.g as G, X = p.X(x, y), Y = p.Y(x, y, z), r = Math.max(0.75, p.B * 0.0125);
  const shirt = floodlit(p, SHIRTS[hashInt(k, 5, 17) % SHIRTS.length], 1, lit);
  const body = up ? 3.1 * r : 2.2 * r;
  g.fillStyle = shirt;
  g.fillRect(X - 1.15 * r, Y - body, 2.3 * r, body);
  const hy = Y - body - 0.85 * r;
  g.fillStyle = floodlit(p, SKINS[hashInt(k, 7, 3) % SKINS.length], 1, lit);
  g.beginPath(); g.arc(X, hy, r, 0, Math.PI * 2); g.fill();
  if (hashInt(k, 9, 5) % 3 === 0) {
    g.fillStyle = floodlit(p, HAIR[hashInt(k, 11, 7) % HAIR.length], 1, lit);
    g.beginPath(); g.arc(X, hy - 0.2 * r, r, Math.PI, 2 * Math.PI); g.fill();
  }
  if (!up) return;
  // Arms up and the scarf stretched between the hands: red, white, red.
  g.fillStyle = shirt;
  g.fillRect(X - 1.6 * r, hy - 2.4 * r, 0.7 * r, 2.2 * r);
  g.fillRect(X + 0.9 * r, hy - 2.4 * r, 0.7 * r, 2.2 * r);
  for (let s = 0; s < 3; s++) {
    g.fillStyle = floodlit(p, s === 1 ? WHITE : HOME, 1, lit);
    g.fillRect(X - 2.2 * r + s * 1.47 * r, hy - 3.2 * r, 1.5 * r, 0.95 * r);
  }
}

// Fans on one segment of one tier: the quad from outer edge (a0, a1) at height za to inner edge
// (b0, b1) at height zb, as [x, y] points of the Stadium's lot. Two rows, a seat every 0.1 tile,
// and SHARE[stands] of them taken, by seed; with `up` they are on their feet.
export function seatedFans(p: Painter, a0: readonly number[], a1: readonly number[], za: number,
  b0: readonly number[], b1: readonly number[], zb: number, stands: number, up: boolean, lit: boolean, seed: number): void {
  const share = SHARE[stands] ?? 0;
  if (share <= 0) return;
  const len = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), cols = Math.max(1, Math.round(len / 0.1));
  for (const t of [0.3, 0.74]) {
    for (let c = 0; c < cols; c++) {
      const k = seed * 131 + c * 7 + (t < 0.5 ? 0 : 3);
      if (hash01(k, 1, 0x53454154) >= share) continue;
      const s = (c + 0.5) / cols;
      const ox = a0[0] + (a1[0] - a0[0]) * s, oy = a0[1] + (a1[1] - a0[1]) * s;
      const ix = b0[0] + (b1[0] - b0[0]) * s, iy = b0[1] + (b1[1] - b0[1]) * s;
      fan(p, ox + (ix - ox) * t, oy + (iy - oy) * t, za + (zb - za) * t, k, up && hash01(k, 2, 0x55505550) < 0.85, lit);
    }
  }
}

// [x, y, team] of the players on the pitch (x 1.05 to 2.95 along the touchlines, y 1.3 to 2.7) in
// open play, and after a home goal: the scorers piled up by the visitors' goal, the visitors
// trudging back to the middle. Team 0 is home, 1 away, 2 the referee.
const PLAY_SPOTS = [
  [1.25, 2.0, 0], [1.6, 1.6, 0], [1.62, 2.42, 0], [2.05, 1.85, 0], [2.32, 2.3, 0],
  [2.75, 2.0, 1], [2.4, 1.55, 1], [2.38, 2.45, 1], [1.95, 2.2, 1], [1.75, 1.95, 1], [2.15, 1.45, 2],
] as const;
const GOAL_SPOTS = [
  [1.25, 2.0, 0], [2.62, 1.88, 0], [2.7, 2.06, 0], [2.56, 2.12, 0], [2.68, 1.72, 0],
  [2.88, 2.0, 1], [2.1, 1.7, 1], [2.2, 2.4, 1], [1.95, 2.0, 1], [2.3, 1.95, 1], [2.45, 1.5, 2],
] as const;

// The teams on the pitch at height z, while a match is played (PLAY.MATCH) or just after a home
// goal (PLAY.GOAL). Back to front for the painter's view.
export function pitchPlayers(p: Painter, z: number, play: number, lit: boolean): void {
  if (play !== PLAY.MATCH && play !== PLAY.GOAL) return;
  const g = p.g as G, spots = play === PLAY.GOAL ? GOAL_SPOTS : PLAY_SPOTS, r = Math.max(0.8, p.B * 0.0135);
  const depth = (i: number) => p.A(spots[i][0], spots[i][1]) + p.Bv(spots[i][0], spots[i][1]);
  const order = spots.map((_, i) => i).sort((i, j) => depth(i) - depth(j));
  for (const i of order) {
    const [x, y, team] = spots[i], X = p.X(x, y), Y = p.Y(x, y, z);
    const cheer = play === PLAY.GOAL && team === 0 && i > 0;
    g.fillStyle = 'rgba(18,28,39,0.25)';
    g.beginPath(); g.ellipse(X + r * 0.6, Y, r * 1.4, r * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = floodlit(p, team === 2 ? '#22262b' : WHITE, 1, lit);
    g.fillRect(X - r, Y - 2.2 * r, 2 * r, 2.2 * r);
    g.fillStyle = floodlit(p, team === 0 ? HOME : team === 1 ? AWAY : '#22262b', 1, lit);
    g.fillRect(X - 1.1 * r, Y - 4.4 * r, 2.2 * r, 2.3 * r);
    if (cheer) {
      g.fillRect(X - 1.8 * r, Y - 6.6 * r, 0.7 * r, 2.4 * r);
      g.fillRect(X + 1.1 * r, Y - 6.6 * r, 0.7 * r, 2.4 * r);
    }
    g.fillStyle = floodlit(p, SKINS[(i * 5 + 1) % SKINS.length], 1, lit);
    g.beginPath(); g.arc(X, Y - 5.3 * r, r * 0.95, 0, Math.PI * 2); g.fill();
  }
  if (play === PLAY.MATCH) {
    // The ball at a forward's feet.
    g.fillStyle = floodlit(p, '#ffffff', 1, lit);
    g.beginPath(); g.arc(p.X(2.18, 1.92), p.Y(2.18, 1.92, z) - r * 0.5, r * 0.6, 0, Math.PI * 2); g.fill();
  }
}

// A soft pool of floodlight round a lamp head at (x, y, z) of the lot, drawn into the lit sprite.
export function lampHalo(p: Painter, x: number, y: number, z: number): void {
  const g = p.g as G, X = p.X(x, y), Y = p.Y(x, y, z), R = 0.34 * p.S;
  const grad = g.createRadialGradient(X, Y, 0, X, Y, R);
  grad.addColorStop(0, 'rgba(255,250,225,0.75)');
  grad.addColorStop(0.4, 'rgba(255,244,205,0.28)');
  grad.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(X, Y, R, 0, Math.PI * 2); g.fill();
}
