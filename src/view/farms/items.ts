/* Trade items: what a sheep carries home, and the picture on the trade pop-up and in the barn.
   Only the Secondhand Fiddle (the plan's first trade, from a Shop) is drawn so far.

   ITEM_ART numbers are provisional art IDs (a sheep look's variant, 1-63). The item records and
   their text stay in data (sheep-trading-content.md); each record would name its art. */
import { makeCanvas } from '../sprites.js';
import type { Painter } from './model.ts';

export const ITEM_ART = { NONE: 0, SECONDHAND_FIDDLE: 1 } as const;

// An item lying on a sheep's back at local (x, y, z), lengthwise along angle.
export function drawCarried(p: Painter, item: number, x: number, y: number, z: number, angle: number, k = 1): void {
  if (item === ITEM_ART.SECONDHAND_FIDDLE) drawFiddleFlat(p, x, y, z, angle, k);
}

// A fiddle lying flat, scroll forward: two bouts, the fingerboard and the scroll, and at close
// zoom the strings and the pawn shop's tag on the scroll.
function drawFiddleFlat(p: Painter, x: number, y: number, z: number, angle: number, k: number): void {
  const fx = Math.cos(angle), fy = Math.sin(angle), sx = -fy, sy = fx;
  const at = (u: number, v: number): [number, number] => [x + (fx * u + sx * v) * k, y + (fy * u + sy * v) * k];
  const g = p.g as CanvasRenderingContext2D;
  const [lx, ly] = at(-0.03, 0), [ux, uy] = at(0.012, 0);
  p.disc(lx, ly, z, 0.034 * k, p.col('#6e3314'));
  p.disc(ux, uy, z, 0.027 * k, p.col('#6e3314'));
  p.disc(lx, ly, z + 0.004, 0.03 * k, p.col('#b0602b'));
  p.disc(ux, uy, z + 0.004, 0.023 * k, p.col('#b8692f'));
  const [hx, hy] = at(-0.01, 0.006);
  p.disc(hx, hy, z + 0.005, 0.013 * k, p.rgba('#ffd9a0', 0.45));
  const [n0x, n0y] = at(-0.012, 0), [n1x, n1y] = at(0.078, 0);
  g.lineCap = 'round';
  p.line(n0x, n0y, z + 0.006, n1x, n1y, z + 0.006, p.col('#1d1512'), Math.max(1, p.B * 0.014 * k));
  const [scx, scy] = at(0.086, 0);
  p.disc(scx, scy, z + 0.006, 0.011 * k, p.col('#7a3d1f'));
  if (p.B * k >= 96) {
    for (const v of [-0.004, 0.004]) {
      const [s0x, s0y] = at(-0.05, v), [s1x, s1y] = at(0.07, v);
      p.line(s0x, s0y, z + 0.008, s1x, s1y, z + 0.008, p.rgba('#efe4c8', 0.8), Math.max(0.5, p.B * 0.0025 * k));
    }
    const [t0x, t0y] = at(0.09, 0.012), [t1x, t1y] = at(0.096, 0.04);
    p.line(t0x, t0y, z + 0.007, t1x, t1y, z + 0.007, p.rgba('#d9d2c0', 0.9), Math.max(0.5, p.B * 0.003 * k));
    const [tgx, tgy] = at(0.1, 0.05);
    p.disc(tgx, tgy, z + 0.007, 0.012 * k, p.col('#f3ecd9'));
  }
  g.lineCap = 'butt';
}

// The picture on the trade pop-up and in the barn list: the fiddle at an angle with its bow, and
// the pawn tag tied to the scroll.
export function itemIcon(item: number, px: number): HTMLCanvasElement {
  const c = makeCanvas(px, px), g = c.getContext('2d')!;
  if (item === ITEM_ART.SECONDHAND_FIDDLE) paintFiddleIcon(g, px);
  return c;
}

function paintFiddleIcon(g: CanvasRenderingContext2D, px: number): void {
  const s = px / 100;
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // Bow, behind the fiddle.
  g.save();
  g.translate(50, 52);
  g.rotate(0.62);
  g.fillStyle = '#5a3418';
  g.fillRect(-44, -1.6, 86, 3.2);
  g.fillStyle = '#efe6cf';
  g.fillRect(-40, 2.2, 78, 1.6);
  g.fillStyle = '#1f1a17';
  g.fillRect(-46, -3, 8, 8);
  g.restore();

  g.save();
  g.translate(50, 55);
  g.rotate(-0.5);
  g.scale(0.82, 0.82);
  // Shadow.
  g.fillStyle = 'rgba(30,20,10,0.18)';
  g.beginPath();
  g.ellipse(3, 24, 17, 8, 0, 0, Math.PI * 2);
  g.fill();
  // Body: upper bout, waist and lower bout.
  const body = new Path2D();
  body.moveTo(0, -30);
  body.bezierCurveTo(10, -30, 13, -24, 12, -16);
  body.bezierCurveTo(11, -11, 7, -9, 7, -4);
  body.bezierCurveTo(7, 1, 16, 4, 16, 15);
  body.bezierCurveTo(16, 27, 8, 32, 0, 32);
  body.bezierCurveTo(-8, 32, -16, 27, -16, 15);
  body.bezierCurveTo(-16, 4, -7, 1, -7, -4);
  body.bezierCurveTo(-7, -9, -11, -11, -12, -16);
  body.bezierCurveTo(-13, -24, -10, -30, 0, -30);
  body.closePath();
  const grad = g.createRadialGradient(-5, 4, 2, 0, 4, 30);
  grad.addColorStop(0, '#e39a4c');
  grad.addColorStop(0.55, '#b9622a');
  grad.addColorStop(1, '#6f3113');
  g.fillStyle = grad;
  g.fill(body);
  g.strokeStyle = '#4a200c';
  g.lineWidth = 1.6;
  g.stroke(body);
  // A worn patch where the bride's chin rested.
  g.fillStyle = 'rgba(255,228,180,0.28)';
  g.beginPath();
  g.ellipse(-7, 21, 5, 3.4, -0.3, 0, Math.PI * 2);
  g.fill();
  // F-holes.
  g.strokeStyle = '#2a1408';
  g.lineWidth = 1.3;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 6, 2);
    g.bezierCurveTo(side * 8, 7, side * 4, 11, side * 6, 16);
    g.stroke();
  }
  // Tailpiece, bridge, fingerboard and strings.
  g.fillStyle = '#1d1512';
  g.beginPath();
  g.moveTo(-3.2, 30); g.lineTo(3.2, 30); g.lineTo(2.2, 20); g.lineTo(-2.2, 20); g.closePath();
  g.fill();
  g.fillStyle = '#f1dfb8';
  g.fillRect(-6, 9, 12, 2);
  g.fillStyle = '#1d1512';
  g.beginPath();
  g.moveTo(-3, 4); g.lineTo(3, 4); g.lineTo(2.2, -44); g.lineTo(-2.2, -44); g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(240,232,210,0.85)';
  g.lineWidth = 0.45;
  for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    g.beginPath(); g.moveTo(x * 1.2, 21); g.lineTo(x * 0.8, -44); g.stroke();
  }
  // Pegbox and scroll.
  g.fillStyle = '#7a3d1f';
  g.fillRect(-2.6, -52, 5.2, 9);
  g.beginPath();
  g.arc(0, -55, 4.4, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3e1a08';
  g.lineWidth = 1.1;
  g.beginPath();
  g.arc(0.4, -55, 2.2, 0, Math.PI * 1.6);
  g.stroke();
  g.fillStyle = '#1d1512';
  for (const y of [-50, -46]) { g.fillRect(-6, y - 0.9, 3.4, 1.8); g.fillRect(2.6, y + 1, 3.4, 1.8); }
  // The pawn tag on its string.
  g.strokeStyle = '#d4cbb5';
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(1, -52);
  g.quadraticCurveTo(12, -50, 16, -40);
  g.stroke();
  g.translate(19, -38);
  g.rotate(1.1);
  g.scale(1.25, 1.25);
  g.fillStyle = 'rgba(30,20,10,0.15)';
  g.fillRect(-5.5, 1.5, 15, 10);
  g.fillStyle = '#f6efdc';
  g.strokeStyle = '#a89c80';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-6, 0); g.lineTo(-2, -4); g.lineTo(8, -4); g.lineTo(8, 8); g.lineTo(-2, 8); g.lineTo(-6, 4); g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#a89c80';
  g.beginPath(); g.arc(-3, 2, 1, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8f8060';
  g.lineWidth = 0.6;
  for (const y of [-1, 2, 5]) { g.beginPath(); g.moveTo(0, y); g.lineTo(6 - (y & 3), y); g.stroke(); }
  g.restore();
  g.restore();
}
