/* The Park's trade items: the Busker's Guitar Case, the Unlisted Donor Plaque and the Drained Pond
   Inventory. The style follows the Secondhand Fiddle (items-fiddle.ts); the shared shapes are in
   item-model.ts and items-works-kit.ts. */
import { ITEM_ART, INK, flatQuad, iconShadow, onBack, scribble, type ItemArt } from './item-model.ts';
import type { Painter } from './model.ts';
import { type At, circle, dot, inked, linear, polygon, pw, radial, rrect, thin, uBox, uCard, uLine, uPoly } from './items-works-kit.ts';

// ---- Busker's Guitar Case ----------------------------------------------------------------------

// The case's half-width at x along its length (-46 at the bottom end to 46 at the head end), in
// the icon's units: the two bouts, the neck and the head.
function caseWidth(x: number): number {
  const bout = (c: number, a: number, b: number) => (Math.abs(x - c) < a ? b * Math.sqrt(1 - ((x - c) / a) ** 2) : 0);
  const neck = x >= 6 && x <= 36 ? 6.5 : 0;
  const head = x >= 34 && x <= 46 ? 9 * Math.sqrt(1 - Math.max(0, (x - 41) / 5) ** 2) : 0;
  return Math.max(bout(-24, 22, 22), bout(5, 15, 16.5), neck, head);
}

const BASE = 0.55;   // the share of its width the open case's base shows, seen from the front

// The case's outline in the icon (x along its length, y across), seen from the front and above:
// the base, flattened to BASE of its width, or with lid > 0 the open lid standing up behind it at
// lid of its width; dy moves it down.
function casePath(scale: number, inset: number, lid = 0, dy = 0): Path2D {
  const path = new Path2D(), x0 = -46 + inset, x1 = 46 - inset, n = 92;
  const edge = (x: number, side: number) => {
    const w = caseWidth(x), wi = Math.max(0, w * scale - inset);
    return (lid ? -w * BASE - w * lid + side * wi * lid : side * wi * BASE) + dy;
  };
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n;
    if (i) path.lineTo(x, edge(x, -1)); else path.moveTo(x, edge(x, -1));
  }
  for (let i = n; i >= 0; i--) {
    const x = x0 + (x1 - x0) * i / n;
    path.lineTo(x, edge(x, 1));
  }
  path.closePath();
  return path;
}

// The case's outline on the back at height z: icon units times s, scaled in v by sv, inset.
function caseOnBack(p: Painter, at: At, z: number, s: number, sv: number, inset: number, fill: string): void {
  const pts: number[] = [], n = 26, x0 = -46 + inset, x1 = 46 - inset;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n;
    pts.push(x * s, -Math.max(0, caseWidth(x) * sv - inset) * s, z);
  }
  for (let i = n; i >= 0; i--) {
    const x = x0 + (x1 - x0) * i / n;
    pts.push(x * s, Math.max(0, caseWidth(x) * sv - inset) * s, z);
  }
  uPoly(p, at, pts, fill);
}

export const GUITAR_CASE: ItemArt = {
  art: ITEM_ART.BUSKERS_GUITAR_CASE,

  // Lying open along the back, longer than the sheep, head forward: the black shell, the red
  // velvet inside, and in the bout the takings: half a sandwich, the orange ticket, a button.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, s = 0.0023, t = 0.012 * k;
    caseOnBack(p, at, z, s, 1, 0, p.col('#141110'));
    caseOnBack(p, at, z + t * 0.5, s, 1, 0, p.col('#1c1816'));
    caseOnBack(p, at, z + t, s, 1, 0, p.col('#3a3532'));
    caseOnBack(p, at, z + t + 0.0004 * k, s, 0.84, 1.2, p.col('#c42a3c'));
    if (px >= 70) caseOnBack(p, at, z + t + 0.0006 * k, s, 0.5, 4, p.col('#d8455a'));
    const zc = z + t + 0.001 * k;
    uPoly(p, at, [-0.074, -0.02, zc, -0.05, -0.024, zc, -0.06, 0.0, zc], p.col('#e9c47e'));
    uCard(p, at, -0.04, 0.02, zc + 0.0002 * k, 0.014, 0.01, 0.5, p.col('#f08a24'));
    const [bx, by] = at(-0.03, -0.012);
    p.disc(bx, by, zc + 0.0004 * k, dot(p, k, 0.0055), p.col('#3b8fd6'));
    if (px >= 90) {
      uCard(p, at, 0.012, 0.0, zc + 0.0004 * k, 0.016, 0.011, -0.2, p.col('#c9a26a'));
    }
    if (px >= 200) {
      const g = p.g as CanvasRenderingContext2D;
      g.lineCap = 'round';
      uLine(p, at, 0.008, -0.006, zc + 0.0006 * k, 0.016, 0.006, zc + 0.0006 * k, p.col('#2a2320'), pw(p, k, 0.003));
      g.lineCap = 'butt';
    }
  },

  // The case open, seen from the front: its lid standing up behind, lined in red velvet with the
  // cardboard sign propped against it, and in the base the day's takings: half a sandwich, an
  // orange parking ticket and a button.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 80, 42, 8);
    g.translate(54, 63);
    g.rotate(-0.3);
    g.scale(0.86, 0.86);
    const black = linear(g, -40, -45, 40, 16, [[0, '#57504b'], [0.4, '#2a2523'], [1, '#141211']]);
    const rim = 'rgba(205,195,185,0.6)', LID = 0.78;
    // The lid.
    inked(g, casePath(1, 0, LID), black, 1.8);
    g.strokeStyle = rim;
    g.lineWidth = thin(px, 1.1);
    g.stroke(casePath(1, 1.6, LID));
    const lining = casePath(1, 4.5, LID);
    inked(g, lining, linear(g, -30, -45, 30, -12, [[0, '#b52a3e'], [1, '#6a0f20']]), 1, '#2a060c');
    if (px >= 56) {
      g.save();
      g.clip(lining);
      g.fillStyle = 'rgba(255,170,180,0.35)';
      for (let ty = -46, row = 0; ty < -10; ty += 6, row++) {
        for (let tx = -44 + (row % 2) * 3.5; tx < 44; tx += 7) g.fill(circle(tx, ty, 0.9));
      }
      g.restore();
    }
    // The cardboard sign, propped against the lid.
    g.save();
    g.translate(9, -25);
    g.rotate(-0.06);
    inked(g, rrect(-14, -8.5, 28, 16, 1), linear(g, -14, -8.5, 14, 7.5, [[0, '#e6c48c'], [1, '#b58b52']]), 1.2);
    scribble(g, -10, -1, 19, '#1f1a17', 1.8, 2.8);
    g.restore();
    // The base: its front wall, its rim, then the velvet.
    inked(g, casePath(1, 0, 0, 5), '#1b1817', 1.8);
    g.strokeStyle = rim;
    g.lineWidth = thin(px, 1);
    g.stroke(casePath(0.98, 0.6, 0, 5.4));
    inked(g, casePath(1, 0), black, 1.6);
    g.strokeStyle = rim;
    g.lineWidth = thin(px, 1.1);
    g.stroke(casePath(1, 1.4));
    inked(g, casePath(1, 4.5), radial(g, -30, -3, 2, -18, 0, 50, [[0, '#ef6070'], [0.45, '#c42a3c'], [1, '#7c1020']]), 1.1, '#3a0a10');
    // The neck's accessory pocket, shut.
    inked(g, rrect(12, -3.6, 13, 7.2, 1.5), linear(g, 12, -3.6, 25, 3.6, [[0, '#4a4442'], [1, '#191615']]), 1.1);
    g.fillStyle = 'rgba(205,195,185,0.7)';
    g.fillRect(12.5, -3.2, 1.2, 6.4);
    // The takings, lying in the base.
    g.save();
    g.scale(1, 0.72);
    // Half a sandwich: crust, bread, then the filling along the cut.
    g.save();
    g.translate(-30, 0);
    g.rotate(0.3);
    inked(g, polygon([-9, 8, 9, 8, -9, -10]), '#d9a35a', 1.2);
    g.fillStyle = '#f4ddaa';
    g.beginPath(); g.moveTo(-7, 6.4); g.lineTo(4.5, 6.4); g.lineTo(-7, -5.5); g.closePath(); g.fill();
    g.strokeStyle = '#6cae3e';
    g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-8.5, -9); g.lineTo(8.5, 8.5); g.stroke();
    g.strokeStyle = '#ef9aa0';
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-7, -9.5); g.lineTo(9.5, 7); g.stroke();
    g.restore();
    // The parking ticket.
    g.save();
    g.translate(-13, 3);
    g.rotate(0.45);
    inked(g, rrect(-5.5, -8, 11, 16, 1), '#f08a24', 1.1);
    g.fillStyle = 'rgba(255,245,225,0.9)';
    g.fillRect(-3.8, -6, 7.6, 2.4);
    if (px >= 56) {
      g.fillStyle = 'rgba(60,30,10,0.55)';
      for (let i = 0; i < 3; i++) g.fillRect(-3.8, -1.5 + i * 2.6, 7.6 - i * 1.6, 1.1);
    }
    g.restore();
    // A button.
    inked(g, circle(-2, -5, 4), radial(g, -3.5, -6.5, 0.5, -2, -5, 4.5, [[0, '#8fc6f2'], [1, '#2d78c0']]), 1);
    if (px >= 56) {
      g.fillStyle = '#183a5e';
      for (const [dx, dy] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.fill(circle(-2 + dx, -5 + dy, 0.7));
    }
    g.restore();
    // The latches and the handle on the front wall.
    g.fillStyle = '#d9dde0';
    for (const [lx, ly] of [[-28, 14.4], [2, 11.4], [24, 6.2]]) g.fillRect(lx - 2, ly - 1.4, 4, 2.8);
    g.strokeStyle = INK;
    g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(-15, 13.5); g.bezierCurveTo(-15, 20, -4, 20, -4, 12.5); g.stroke();
    g.strokeStyle = '#4a4542';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  },
};

// ---- Unlisted Donor Plaque ----------------------------------------------------------------------

export const DONOR_PLAQUE: ItemArt = {
  art: ITEM_ART.UNLISTED_DONOR_PLAQUE,

  // Lying flat: the brass plate, its raised face and engraved lines, and the clerk's sticky note
  // on one corner.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, h = 0.008 * k, zt = z + h;
    uBox(p, at, -0.07, -0.048, 0.07, 0.048, z, h, '#b07f2a', '#e6bb52');
    flatQuad(p, at, zt + 0.0004 * k, -0.058, -0.036, 0.058, 0.036, p.col('#f6d576'));
    if (px >= 90) {
      const c = p.col('#8a5e1c'), w = pw(p, k, 0.004);
      uLine(p, at, -0.046, 0, zt + 0.0008 * k, 0.046, 0, zt + 0.0008 * k, c, w);
      if (px >= 180) {
        uLine(p, at, -0.04, -0.02, zt + 0.0008 * k, 0.04, -0.02, zt + 0.0008 * k, c, w);
        uLine(p, at, -0.026, 0.02, zt + 0.0008 * k, 0.026, 0.02, zt + 0.0008 * k, c, w);
      }
    }
    if (px >= 200) {
      for (const [u, v] of [[-0.063, -0.041], [0.063, -0.041], [-0.063, 0.041]]) {
        const [sx, sy] = at(u, v);
        p.disc(sx, sy, zt + 0.0008 * k, dot(p, k, 0.004), p.col('#d9dde0'));
      }
    }
    uCard(p, at, 0.044, 0.028, zt + 0.0016 * k, 0.021, 0.02, 0.35, p.col('#fff06a'));
    if (px >= 200) uLine(p, at, 0.036, 0.022, zt + 0.002 * k, 0.05, 0.03, zt + 0.002 * k, p.col('#2d3b6b'), pw(p, k, 0.003));
  },

  // A beveled brass bench plaque with engraved lines and a polished face, pried off (one screw
  // hole is empty), and a sticky note from the parks clerk.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 80, 42, 7);
    g.translate(50, 50);
    g.rotate(0.08);
    inked(g, rrect(-42, -27, 84, 54, 3), linear(g, -42, -27, 42, 27, [[0, '#fdeaa6'], [0.45, '#d5a547'], [1, '#875c1a']]), 1.7);
    // The bevel: light top and left, dark bottom and right.
    const ix0 = -34, iy0 = -19, ix1 = 34, iy1 = 19;
    g.fillStyle = 'rgba(255,246,200,0.55)';
    g.fill(polygon([-42, -27, 42, -27, ix1, iy0, ix0, iy0]));
    g.fill(polygon([-42, -27, ix0, iy0, ix0, iy1, -42, 27]));
    g.fillStyle = 'rgba(95,60,12,0.45)';
    g.fill(polygon([-42, 27, ix0, iy1, ix1, iy1, 42, 27]));
    g.fill(polygon([42, -27, 42, 27, ix1, iy1, ix1, iy0]));
    inked(g, rrect(ix0, iy0, ix1 - ix0, iy1 - iy0, 1), linear(g, ix0, iy0, ix1, iy1, [[0, '#f7d98a'], [1, '#c69638']]), 1);
    // The polish: a bright streak across the face.
    g.save();
    g.clip(rrect(ix0, iy0, ix1 - ix0, iy1 - iy0, 1));
    g.fillStyle = 'rgba(255,252,230,0.5)';
    g.fill(polygon([-14, -20, 2, -20, -22, 20, -38, 20]));
    g.fillStyle = 'rgba(255,252,230,0.25)';
    g.fill(polygon([6, -20, 11, -20, -13, 20, -18, 20]));
    g.restore();
    // Engraving: a border and three lines of a donor nobody can find.
    g.strokeStyle = 'rgba(110,72,16,0.55)';
    g.lineWidth = thin(px, 0.8);
    g.strokeRect(ix0 + 3.5, iy0 + 3.5, ix1 - ix0 - 7, iy1 - iy0 - 7);
    for (const [yy, w] of [[-8, 40], [0.5, 50], [9, 28]]) {
      g.fillStyle = 'rgba(95,60,12,0.8)';
      g.fillRect(-w / 2, yy - 1.6, w, 3.2);
      g.fillStyle = 'rgba(255,244,200,0.7)';
      g.fillRect(-w / 2, yy + 1.6, w, 0.9);
    }
    // Screws, and the hole where the fourth one was.
    for (const [sx, sy] of [[-38, -23], [38, -23], [-38, 23]]) {
      inked(g, circle(sx, sy, 2.7), radial(g, sx - 1, sy - 1, 0.3, sx, sy, 3, [[0, '#ffffff'], [1, '#9aa1a8']]), 0.9);
      g.strokeStyle = '#4b4f54';
      g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(sx - 1.8, sy + 0.6); g.lineTo(sx + 1.8, sy - 0.6); g.stroke();
    }
    g.fillStyle = '#2c1d08';
    g.fill(circle(38, 23, 1.9));
    // The clerk's sticky note.
    g.save();
    g.translate(27, -18);
    g.rotate(0.2);
    g.fillStyle = 'rgba(40,25,5,0.3)';
    g.fillRect(-11, -9, 25, 24);
    const note = polygon([-13, -12, 12, -12, 12, 6, 6, 11, -13, 11]);
    inked(g, note, linear(g, 0, -12, 0, 11, [[0, '#fff7a0'], [1, '#f4de4c']]), 1.2);
    inked(g, polygon([12, 6, 6, 11, 7.5, 5]), '#d8bf34', 0.9);
    scribble(g, -9, -5, 17, '#2d3b6b', 1.4, 2.4);
    scribble(g, -9, 2, 12, '#2d3b6b', 1.4, 2.4);
    g.restore();
    g.restore();
  },
};

// ---- Drained Pond Inventory ---------------------------------------------------------------------

export const POND_INVENTORY: ItemArt = {
  art: ITEM_ART.DRAINED_POND_INVENTORY,

  // Lying flat: the brown clipboard, the clip forward, the page with its water stain behind and,
  // closer up, its ticked lines.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, h = 0.006 * k, zt = z + h;
    uBox(p, at, -0.074, -0.054, 0.074, 0.054, z, h, '#7f532c', '#ad7743');
    flatQuad(p, at, zt + 0.0004 * k, -0.064, -0.046, 0.056, 0.046, p.col('#f6f1e2'));
    flatQuad(p, at, zt + 0.0006 * k, -0.064, -0.046, -0.026, 0.046, p.rgba('#8f9a6a', 0.5));
    const ink = p.col('#2d3b6b'), tick = p.col('#c63b2b'), w = pw(p, k, 0.004);
    if (px >= 180) {
      for (const u of [0.034, 0.014, -0.006, -0.026]) {
        const [dx, dy] = at(u, -0.032);
        p.disc(dx, dy, zt + 0.0008 * k, dot(p, k, 0.0055), ink);
        uLine(p, at, u, -0.02, zt + 0.0008 * k, u, 0.018, zt + 0.0008 * k, p.col('#9a958a'), w);
        uLine(p, at, u - 0.004, 0.028, zt + 0.0008 * k, u + 0.005, 0.036, zt + 0.0008 * k, tick, w);
      }
    } else if (px >= 100) {
      for (const u of [0.03, -0.006]) {
        uLine(p, at, u, -0.034, zt + 0.0008 * k, u, 0.018, zt + 0.0008 * k, p.col('#8a857a'), w);
        uLine(p, at, u, 0.026, zt + 0.0008 * k, u, 0.036, zt + 0.0008 * k, tick, w);
      }
    }
    uBox(p, at, 0.046, -0.026, 0.072, 0.026, zt, 0.007 * k, '#9aa1a8', '#e1e5e8');
  },

  // A clipboard with a water-stained, rippled page: four pictograms (a shopping cart, a safe, a
  // sedan and a ballot box), each ticked off, and a strand of pond weed still on the board.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 51, 90, 31, 6);
    g.translate(50, 51);
    g.rotate(0.07);
    g.scale(0.93, 0.93);
    inked(g, rrect(-31, -42, 62, 86, 5), linear(g, -31, -42, 31, 44, [[0, '#c9925a'], [0.5, '#a06c3a'], [1, '#6d4321']]), 1.7);
    // The page, its bottom rippled where it got wet.
    const page = new Path2D();
    page.moveTo(-25, -33);
    page.lineTo(25, -33);
    page.lineTo(25, 36);
    page.bezierCurveTo(18, 40, 12, 34, 5, 38);
    page.bezierCurveTo(-3, 42, -10, 35, -17, 39);
    page.bezierCurveTo(-20, 40.5, -23, 39, -25, 37.5);
    page.closePath();
    inked(g, page, '#f8f4e8', 1.1);
    g.save();
    g.clip(page);
    const stain = new Path2D();
    stain.moveTo(-26, 21);
    stain.bezierCurveTo(-14, 17, -6, 25, 4, 20);
    stain.bezierCurveTo(12, 16, 18, 23, 26, 19);
    stain.lineTo(26, 44);
    stain.lineTo(-26, 44);
    stain.closePath();
    g.fillStyle = 'rgba(140,150,100,0.3)';
    g.fill(stain);
    g.strokeStyle = 'rgba(115,100,60,0.55)';
    g.lineWidth = thin(px, 1);
    g.stroke(stain);
    g.restore();
    // The heading, then the four lines: pictogram, a line of writing and a red tick.
    g.fillStyle = 'rgba(45,59,107,0.8)';
    g.fillRect(-12, -26.5, 24, 2.6);
    const ink = '#2d3b6b';
    g.fillStyle = ink;
    g.strokeStyle = ink;
    // Shopping cart.
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-24, -19.5); g.lineTo(-21.5, -19.5); g.stroke();
    g.fill(polygon([-21.5, -19, -12, -19, -13.5, -13, -20, -13]));
    g.fill(circle(-19, -10.8, 1.4));
    g.fill(circle(-14.5, -10.8, 1.4));
    // Safe.
    g.fillRect(-22, -6, 10, 10);
    g.fillStyle = '#f8f4e8';
    g.fill(circle(-17, -1, 2.6));
    g.fillStyle = ink;
    g.fill(circle(-17, -1, 1));
    // Sedan.
    g.fill(polygon([-20, 9, -14.5, 9, -12.5, 11.5, -10.5, 12, -10.5, 15, -24, 15, -24, 12, -22, 11.5]));
    g.fillStyle = '#f8f4e8';
    g.fill(circle(-20.5, 15.3, 1.5));
    g.fill(circle(-13.5, 15.3, 1.5));
    g.fillStyle = ink;
    g.fill(circle(-20.5, 15.3, 1));
    g.fill(circle(-13.5, 15.3, 1));
    // Ballot box, a ballot going in.
    g.fillRect(-22, 24, 10, 8);
    g.fillStyle = '#f8f4e8';
    g.fillRect(-19.5, 21, 5, 4.2);
    g.strokeStyle = ink;
    g.lineWidth = 0.7;
    g.strokeRect(-19.5, 21, 5, 4.2);
    const rows = [-15.5, -1, 12, 28];
    g.fillStyle = 'rgba(70,60,50,0.5)';
    for (let i = 0; i < 4; i++) g.fillRect(-7, rows[i] - 1, [17, 13, 15, 11][i], 2);
    g.strokeStyle = '#c63b2b';
    g.lineWidth = 1.8;
    for (const ry of rows) { g.beginPath(); g.moveTo(13, ry - 0.5); g.lineTo(15.5, ry + 2.2); g.lineTo(21, ry - 4); g.stroke(); }
    // Pond weed caught on the board.
    g.strokeStyle = '#4f8a32';
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(-28, 36); g.bezierCurveTo(-33, 40, -29, 45, -34, 50); g.stroke();
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-29, 41); g.quadraticCurveTo(-25, 45, -27, 49); g.stroke();
    // The clip.
    inked(g, polygon([-16, -45, 16, -45, 13, -31, -13, -31]), linear(g, -16, -45, 16, -31, [[0, '#f4f6f7'], [0.5, '#b8bfc5'], [1, '#7a8289']]), 1.4);
    g.strokeStyle = INK;
    g.lineWidth = 3.4;
    g.beginPath(); g.moveTo(-9, -44); g.bezierCurveTo(-9, -52, 9, -52, 9, -44); g.stroke();
    g.strokeStyle = '#dfe3e6';
    g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(-9, -44); g.bezierCurveTo(-9, -52, 9, -52, 9, -44); g.stroke();
    g.fillStyle = '#6f777e';
    g.fill(circle(-9, -37, 1.4));
    g.fill(circle(9, -37, 1.4));
    g.restore();
  },
};

export const PARK_ITEMS: readonly ItemArt[] = [GUITAR_CASE, DONOR_PLAQUE, POND_INVENTORY];
