/* A squirrel for the street art, painted round the middle of a one-tile canvas like the people
   (figures.ts), in profile: a fox squirrel's rusty coat or a gray one, a bushy tail with a pale
   fringe, and four poses: two frames of a bounding run, sitting up on watch, and hunched over an
   acorn. Drawn far larger than life beside the people, so a group reads at the default zoom.

   Units are the figures' (feet at (0, 0), +x forward, up is -y), at SQUIRREL_RATIO of a tile's
   width per 48 units. Views 1 and 2 come toward the camera, 0 and 3 go away from it and show the
   tail over the back; 2 and 3 face left. Every color goes through the painter, so the night
   sprite darkens with the town; the lit night sprite, which the street art draws them in, keeps
   their coats as a street lamp would show them on the asphalt. */
import { ZK } from '../../core/config.js';
import { hexRgb, mixRgb, rgbCss } from '../../core/util.js';
import type { Painter } from '../farms/model.ts';
import { NIGHT_RGB } from '../sprites.js';
import { SQUIRREL_POSE } from './looks.ts';
import { ACORN, ACORN_CAP, SQUIRREL_COATS } from './palette.ts';

export const SQUIRREL_RATIO = 0.4;
const UNITS = 48;
const TOP = 42;   // units from the feet to the top of a sitting squirrel's tail, fringe included
const LAMPLIT = 0.36;

type G = CanvasRenderingContext2D;
type Coat = (typeof SQUIRREL_COATS)[number];

// A coat color by day, at night, or under a street lamp in the lit night sprite.
function tone(p: Painter, hex: string): string {
  return p.night && p.lights ? rgbCss(mixRgb(hexRgb(hex), NIGHT_RGB, LAMPLIT)) : p.col(hex);
}

function oval(g: G, fill: string, x: number, y: number, rx: number, ry: number, rot = 0): void {
  g.fillStyle = fill;
  g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill();
}

// The tail: a plume along the curve from its base (x0, y0) by (x1, y1) to its tip (x2, y2), thin
// at the root and fullest past its middle, first in the pale fringe and then in the coat.
function tail(g: G, p: Painter, c: Coat, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, full: number): void {
  for (let pass = 0; pass < 2; pass++) {
    g.fillStyle = tone(p, pass ? c.tail : c.fringe);
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, s = 1 - t;
      const x = s * s * x0 + 2 * s * t * x1 + t * t * x2, y = s * s * y0 + 2 * s * t * y1 + t * t * y2;
      const r = full * (0.32 + 0.68 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12))) + (pass ? 0 : 1.6);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }
  // A darker stripe down the middle of the plume.
  g.strokeStyle = tone(p, c.back);
  g.lineWidth = full * 0.45;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0 + (x1 - x0) * 0.3, y0 + (y1 - y0) * 0.3); g.quadraticCurveTo(x1, y1, x2 + (x1 - x2) * 0.25, y2 + (y1 - y2) * 0.25); g.stroke();
}

function head(g: G, p: Painter, c: Coat, x: number, y: number, rot: number, away: boolean): void {
  // The ear tuft first, then the head and a pointed snout.
  g.fillStyle = tone(p, c.back);
  g.beginPath(); g.moveTo(x - 3.2, y - 2.4); g.lineTo(x - 2, y - 8.6); g.lineTo(x + 0.4, y - 3); g.closePath(); g.fill();
  oval(g, tone(p, c.body), x, y, 5.2, 4.6, rot);
  oval(g, tone(p, c.body), x + 4.4, y + 1, 2.8, 2.3, rot);
  if (away) return;
  oval(g, tone(p, c.belly), x + 2.4, y + 2.6, 3, 1.5, rot);
  oval(g, tone(p, c.dark), x + 2.2, y - 0.8, 1.35, 1.35);
  oval(g, tone(p, c.dark), x + 7, y + 0.7, 1, 1);
}

function run(g: G, p: Painter, c: Coat, bound: boolean, away: boolean): void {
  const plume = () => (bound ? tail(g, p, c, -6, -9, -20, -24, -7, -32, 5.2) : tail(g, p, c, -9, -8, -27, -12, -22, -27, 5.2));
  if (!away) plume();
  g.strokeStyle = tone(p, c.back); g.lineWidth = 2.6; g.lineCap = 'round';
  if (bound) {
    oval(g, tone(p, c.back), -2.5, -5, 5.4, 3.6, 0.5);
    g.beginPath(); g.moveTo(1, -3); g.lineTo(4.5, -0.6); g.stroke();
    oval(g, tone(p, c.body), 0.5, -9, 9, 6.6, -0.35);
    oval(g, tone(p, c.belly), 3, -6.4, 4.8, 2.4, -0.35);
    g.strokeStyle = tone(p, c.body);
    g.beginPath(); g.moveTo(6.5, -6); g.lineTo(9, -0.6); g.stroke();
    if (away) plume();
    head(g, p, c, 10, -14, -0.4, away);
  } else {
    oval(g, tone(p, c.back), -8, -3.6, 5, 3, 0.5);
    g.beginPath(); g.moveTo(-10, -2); g.lineTo(-14.5, -0.5); g.stroke();
    oval(g, tone(p, c.body), 0, -8, 11.5, 5.8, -0.12);
    oval(g, tone(p, c.belly), 1.5, -5.3, 7.2, 2.5, -0.12);
    g.strokeStyle = tone(p, c.body);
    g.beginPath(); g.moveTo(8, -6); g.lineTo(14, -0.8); g.stroke();
    if (away) plume();
    head(g, p, c, 12, -11, -0.2, away);
  }
}

function sit(g: G, p: Painter, c: Coat, nibble: boolean, away: boolean): void {
  const plume = () => (nibble ? tail(g, p, c, -5, -3, -15, -16, -6, -33, 5.6) : tail(g, p, c, -4, -3, -14, -13, -9, -34, 5.6));
  if (!away) plume();
  oval(g, tone(p, c.back), -1, -4.2, 6.8, 4.6);
  oval(g, tone(p, c.dark), 4, -0.8, 4.4, 1.5);
  if (nibble) {
    oval(g, tone(p, c.body), 2, -10.5, 6.4, 8.2, 0.35);
    oval(g, tone(p, c.belly), 4.4, -10.2, 3.2, 6, 0.35);
    if (away) plume();
    head(g, p, c, 6.2, -19.2, 0.25, away);
    // Both paws round an acorn at the mouth.
    oval(g, tone(p, ACORN), 10.6, -16.2, 2.5, 2.8);
    g.fillStyle = tone(p, ACORN_CAP);
    g.beginPath(); g.arc(10.6, -17.3, 2.7, Math.PI, 2 * Math.PI); g.fill();
    oval(g, tone(p, c.body), 8.4, -15.2, 1.8, 1.8);
  } else {
    oval(g, tone(p, c.body), 1.5, -12, 6.2, 9.6, 0.1);
    oval(g, tone(p, c.belly), 3.8, -11.4, 3.1, 7, 0.1);
    oval(g, tone(p, c.body), 6.6, -15.4, 1.9, 1.9);
    if (away) plume();
    head(g, p, c, 3.4, -24.4, 0, away);
  }
}

// A squirrel at local (0.5, 0.5) of the painter's own coordinates, in view `view` (0 up-right,
// 1 down-right, 2 down-left, 3 up-left on screen), in a pose (SQUIRREL_POSE) and coat (0 or 1).
export function drawSquirrel(p: Painter, view: number, pose: number, coat: number): void {
  const g = p.g as G, c = SQUIRREL_COATS[coat & 1], u = SQUIRREL_RATIO * p.B / UNITS;
  const flip = view === 2 || view === 3 ? -1 : 1, away = view === 0 || view === 3;
  g.save();
  g.translate(p.X(0.5, 0.5), p.Y(0.5, 0.5, 0));
  g.scale(u * flip, u);
  g.fillStyle = 'rgba(18,28,39,0.24)';
  g.beginPath(); g.ellipse(1.5, 0.4, 13, 4, 0, 0, Math.PI * 2); g.fill();
  if (pose === SQUIRREL_POSE.RUN || pose === SQUIRREL_POSE.BOUND) run(g, p, c, pose === SQUIRREL_POSE.BOUND, away);
  else sit(g, p, c, pose === SQUIRREL_POSE.NIBBLE, away);
  g.restore();
}

// The top of a squirrel's sprite above its feet, in world height units.
export const SQUIRREL_HEADROOM = TOP * SQUIRREL_RATIO / UNITS / ZK;
