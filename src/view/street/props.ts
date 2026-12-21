/* Small street props, each painted round the middle of a one-tile canvas: a flying complaint form,
   the clothesline with the bedsheet that turns mustard, the billows of the drifting smoke and of
   the mustard cloud (the playtest's billows from scripts/factory-row/smoke.js at bdefad7), and a
   riot's burning trash can and thrown tomato. */
import { hexRgb, mixRgb, rgbCss } from '../../core/util.js';
import type { Painter } from '../farms/model.ts';
import { NIGHT_MIX, NIGHT_RGB } from '../sprites.js';
import { BILLOW_LIFT, NIGHT_TINTS } from './looks.ts';
import { CLEAN_SHEET, FLAME, PAPER, PAPER_EDGE, STAINED, TOMATO } from './palette.ts';

type G = CanvasRenderingContext2D;
type Rgb = number[];

function shade(p: Painter, c: Rgb): string {
  return rgbCss(p.night ? mixRgb(c, NIGHT_RGB, NIGHT_MIX) : c);
}

export function drawPaper(p: Painter, angle: number): void {
  const g = p.g as G, w = Math.max(3.2, 0.11 * p.B);
  g.save();
  g.translate(p.X(0.5, 0.5), p.Y(0.5, 0.5, 0));
  g.rotate(angle);
  g.fillStyle = p.col(PAPER); g.fillRect(-w / 2, -w / 2, w, w * 1.2);
  g.strokeStyle = p.col(PAPER_EDGE); g.lineWidth = Math.max(0.6, p.B / 110); g.strokeRect(-w / 2, -w / 2, w, w * 1.2);
  g.restore();
}

const CLEAN = hexRgb(CLEAN_SHEET), DIRTY = hexRgb(STAINED);
export const LINE_HEIGHT = 0.6;

// A clothesline in a front yard, running along the house front. view is the way the front faces
// on screen (0 up-right, 1 down-right, 2 down-left, 3 up-left); stain 0 clean to 1 mustard; when
// taken the sheet is gone and only the small piece hangs; sway 0-3 swings the washing.
export function drawLaundry(p: Painter, view: number, stain: number, taken: boolean, sway: number): void {
  const g = p.g as G, angle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][view & 3];
  const lx = -Math.sin(angle), ly = Math.cos(angle);
  const at = (t: number, z: number): [number, number] => {
    const x = 0.5 + lx * t, y = 0.5 + ly * t;
    return [p.X(x, y), p.Y(x, y, z)];
  };
  const [ax, ay] = at(-0.5, 0), [bx, by] = at(0.5, 0), [ux, uy] = at(-0.5, LINE_HEIGHT), [vx, vy] = at(0.5, LINE_HEIGHT);
  g.lineCap = 'round';
  g.strokeStyle = p.col('#564536');
  g.lineWidth = Math.max(1, p.B * 0.025);
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(ux, uy); g.lineTo(vx, vy); g.lineTo(bx, by); g.stroke();
  const swing = [0, 1, 0, -1][sway & 3] * 0.038 * p.B;
  g.fillStyle = shade(p, mixRgb(CLEAN, DIRTY, stain));
  g.strokeStyle = p.col(stain > 0.6 ? '#907a26' : '#bdc9cc');
  g.lineWidth = Math.max(0.55, p.B * 0.01);
  for (let i = 0; i < (taken ? 1 : 2); i++) {
    const a = i ? -0.15 : -0.46, b = i ? 0.45 : -0.24, drop = (i ? 0.72 : 0.49) * LINE_HEIGHT;
    const [x0, y0] = at(a, LINE_HEIGHT), [x1, y1] = at(b, LINE_HEIGHT);
    const [x2, y2] = at(b, LINE_HEIGHT - drop), [x3, y3] = at(a, LINE_HEIGHT - drop);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
    g.lineTo(x2 + swing, y2); g.lineTo(x3 + swing, y3);
    g.closePath(); g.fill(); g.stroke();
  }
}

// The playtest's billow: four shaded puffs. Day ash, night ash and the mustard cloud.
const PUFFS = [[40, 46, 34], [65, 44, 29], [27, 39, 27], [52, 30, 30]] as const;
type Stops = readonly [string, string, string];
const ASH_DAY: Stops = ['#e6e4dc', '#95969af6', '#43485791'];
const ASH_NIGHT: Stops = ['#a4acbe', '#858699cb', '#45475a64'];
const MUSTARD: Stops = ['#f6df55', '#ceae20f5', '#89720979'];

function rgba(hex: string): [number, number, number, number] {
  const c = hexRgb(hex.slice(0, 7));
  return [c[0], c[1], c[2], hex.length > 7 ? parseInt(hex.slice(7, 9), 16) / 255 : 1];
}

function mixStop(a: string, b: string, t: number): string {
  const x = rgba(a), y = rgba(b), m = (k: number) => x[k] + (y[k] - x[k]) * t;
  return `rgba(${Math.round(m(0))},${Math.round(m(1))},${Math.round(m(2))},${m(3).toFixed(3)})`;
}

// A billow of radius `radius` tile widths around local (0.5, 0.5, BILLOW_LIFT). Its night tint
// (0 day to NIGHT_TINTS - 1 night) comes from its look, not from the sprite's light, so the
// renderer's day and night passes show the same picture. The mustard cloud keeps its color.
export function drawBillow(p: Painter, radius: number, mustard: boolean, tint: number): void {
  const g = p.g as G, t = mustard ? 0 : tint / (NIGHT_TINTS - 1);
  const stops = [0, 1, 2].map((k) => (mustard ? MUSTARD[k] : mixStop(ASH_DAY[k], ASH_NIGHT[k], t)));
  const R = radius * p.B, cx = p.X(0.5, 0.5), cy = p.Y(0.5, 0.5, BILLOW_LIFT);
  g.save();
  g.translate(cx - R, cy - 0.71 * R);
  g.scale(2 * R / 96, 1.42 * R / 80);
  for (const [x, y, r] of PUFFS) {
    const color = g.createRadialGradient(x - 4, y - r * 0.36, 1, x, y, r);
    color.addColorStop(0, stops[0]);
    color.addColorStop(0.48, stops[1]);
    color.addColorStop(0.72, stops[2]);
    color.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = color;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.restore();
}

// A dented trash can on fire. frame 0-3 flickers the flames; the renderer adds the game's own
// flame and smoke effects over it, so this sprite only has to hold the fire's shape.
export function drawTrashFire(p: Painter, frame: number): void {
  const g = p.g as G, x = 0.5, y = 0.5, glow = !!p.night && !!p.lights;
  const flame = (hex: string) => (glow || !p.night ? p.lit(hex) : p.col(hex));
  if (glow) p.disc(x, y, 0.004, 0.42, 'rgba(255,170,80,0.22)');
  p.disc(x + 0.03, y - 0.05, 0.002, 0.15, 'rgba(18,28,39,0.25)');
  p.cylinder(x, y, 0, 0.27, 0.1, '#6f767d', false);
  for (const z of [0.07, 0.18]) p.cylinder(x, y, z, z + 0.016, 0.102, '#585e65', false);
  p.disc(x, y, 0.27, 0.1, p.col('#2b2622'));
  const sx = p.X(x, y), sy = p.Y(x, y, 0.27), u = p.B / 100;
  const lick = [[0, 1, 0.6], [1, 0.75, 1], [0.4, 1.1, 0.8], [0.8, 0.85, 0.65]][frame & 3];
  for (let k = 0; k < 3; k++) {
    const off = (k - 1) * 4.2 * u, h = (17 + 7 * lick[k]) * u, w = (5.2 - k * 0.6) * u;
    g.fillStyle = flame(FLAME[k === 1 ? 2 : 3]);
    g.beginPath(); g.moveTo(sx + off - w, sy); g.quadraticCurveTo(sx + off - w, sy - h * 0.6, sx + off + lick[k] * u, sy - h);
    g.quadraticCurveTo(sx + off + w, sy - h * 0.5, sx + off + w, sy); g.closePath(); g.fill();
  }
  g.fillStyle = flame(FLAME[1]);
  g.beginPath(); g.ellipse(sx, sy - 6 * u, 6.5 * u, 6 * u, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = flame(FLAME[0]);
  g.beginPath(); g.ellipse(sx, sy - 3.5 * u, 3.6 * u, 3 * u, 0, 0, Math.PI * 2); g.fill();
}

export function drawTomato(p: Painter, angle: number): void {
  const g = p.g as G, r = Math.max(1.6, 0.036 * p.B);
  g.save();
  g.translate(p.X(0.5, 0.5), p.Y(0.5, 0.5, 0));
  g.rotate(angle);
  g.fillStyle = p.col(TOMATO);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = p.col('#3f8f3a');
  g.fillRect(-r * 0.35, -r * 1.15, r * 0.7, r * 0.45);
  g.restore();
}
