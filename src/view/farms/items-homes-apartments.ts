/* Trade items from the Apartments: Hallway Practice Pad, Landlord's Rent Ledger and Tenant
   Handbook. */
import { ITEM_ART, INK, iconShadow, onBack, scribble, textLines, type ItemArt } from './item-model.ts';
import { backBox, backLine, backPoly, backPoly3, drumstick, fillStroke, linear, roundRectPath, stickyNote } from './items-homes-kit.ts';

// A cloven hoofprint scuffed into rubber: two small halves.
function hoofScuff(g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = color;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(side * 1.6, 0, 1.3, 2.4, side * 0.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export const HALLWAY_PRACTICE_PAD: ItemArt = {
  art: ITEM_ART.HALLWAY_PRACTICE_PAD,

  // Lying flat: the gray base with its light rim, the black rubber, two drumsticks crossed over it
  // and the super's yellow note; at close zoom, hoof scuffs on the rubber.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const g = p.g as CanvasRenderingContext2D;
    const [cx, cy] = at(0, 0), h = 0.012 * k;
    p.cylinder(cx, cy, z, z + h, 0.05 * k, '#9aa1ab');
    p.disc(cx, cy, z + h + 0.0005, 0.04 * k, p.col('#1e2025'));
    if (p.B * k >= 96) {
      for (const [u, v] of [[-0.018, -0.012], [-0.02, 0.012]]) {
        const [hx, hy] = at(u, v);
        p.disc(hx, hy, z + h + 0.001, 0.0055 * k, p.rgba('#b8bcc6', 0.5));
      }
    }
    const w = Math.max(1, p.B * 0.0065 * k), zs = z + h + 0.004 * k;
    g.lineCap = 'round';
    for (const [u0, v0, u1, v1] of [[-0.024, -0.042, 0.066, 0.032], [-0.024, 0.042, 0.066, -0.032]]) {
      backLine(p, at, u0, v0, zs, u1, v1, zs, p.col('#6e4a22'), w + Math.max(0.8, w * 0.35));
      backLine(p, at, u0, v0, zs, u1, v1, zs, p.col('#dcb274'), w);
    }
    g.lineCap = 'butt';
    backPoly(p, at, z + h + 0.002 * k, [-0.044, 0.018, -0.026, 0.018, -0.026, 0.036, -0.044, 0.036], p.col('#f4d64a'));
  },

  // A round practice pad: black rubber on a gray base with a light rim, hoof scuffs on the
  // rubber, two drumsticks crossed over it and the super's sticky note.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 51, 84, 42, 8);
    const cx = 50, cy = 50, rx = 41, ry = 27, h = 9;
    const band = new Path2D();
    band.moveTo(cx - rx, cy);
    band.lineTo(cx - rx, cy + h);
    band.ellipse(cx, cy + h, rx, ry, 0, Math.PI, 0, true);
    band.lineTo(cx + rx, cy);
    band.ellipse(cx, cy, rx, ry, 0, 0, Math.PI, false);
    band.closePath();
    fillStroke(g, band, linear(g, cx - rx, 0, cx + rx, 0, [[0, '#a9b0ba'], [0.4, '#878f9a'], [1, '#4b525c']]), 1.5);
    const top = new Path2D();
    top.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    fillStroke(g, top, linear(g, cx - rx, cy - ry, cx + rx, cy + ry, [[0, '#e4e8ed'], [1, '#9aa2ad']]), 1.5);
    const rubber = new Path2D();
    rubber.ellipse(cx, cy - 0.6, rx * 0.8, ry * 0.78, 0, 0, Math.PI * 2);
    fillStroke(g, rubber, linear(g, cx - rx, cy - ry, cx + rx, cy + ry, [[0, '#4a4e57'], [0.45, '#25272d'], [1, '#121317']]), 1.1, '#5e636c');
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(cx, cy - 0.6, rx * 0.72, ry * 0.68, 0, Math.PI * 1.05, Math.PI * 1.55);
    g.stroke();
    if (px >= 60) {
      hoofScuff(g, 32, 43, -0.5, 'rgba(196,202,212,0.5)');
      hoofScuff(g, 47, 34, 0.2, 'rgba(196,202,212,0.46)');
      hoofScuff(g, 46, 50, 0.6, 'rgba(196,202,212,0.42)');
    }
    drumstick(g, 20, 86, 90, 44, 4.2);
    drumstick(g, 36, 42, 92, 84, 4.2);
    stickyNote(g, 80, 27, 18, 0.22, px);
    g.restore();
  },
};

export const LANDLORDS_RENT_LEDGER: ItemArt = {
  art: ITEM_ART.LANDLORDS_RENT_LEDGER,

  // Lying open along the back: the deep-red covers with tan leather corners, two tall pale-green
  // pages rising from the gutter, and at close zoom the ruled columns and the red margin note.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const z1 = z + 0.005 * k, zg = z1 + 0.002 * k, zo = z1 + 0.006 * k;
    backBox(p, at, -0.054, -0.045, 0.054, 0.045, z, z1, '#8e1f24', '#a5262c');
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const cu = u * 0.054, cv = v * 0.045;
      backPoly(p, at, z1 + 0.0003, [cu, cv, cu - u * 0.016, cv, cu, cv - v * 0.016], p.col('#c99a5a'));
    }
    backPoly3(p, at, [-0.047, -0.039, zo, 0.047, -0.039, zo, 0.047, 0, zg, -0.047, 0, zg], p.col('#d6e8cf', 1.02));
    backPoly3(p, at, [-0.047, 0, zg, 0.047, 0, zg, 0.047, 0.039, zo, -0.047, 0.039, zo], p.col('#d6e8cf', 0.9));
    if (p.B * k >= 72) {
      const w = Math.max(0.6, p.B * 0.0025 * k);
      for (const v of [-0.03, -0.012, 0.012, 0.03]) {
        const zl = zg + (zo - zg) * Math.abs(v) / 0.039 + 0.0004;
        backLine(p, at, -0.044, v, zl, 0.044, v, zl, p.rgba(Math.abs(v) > 0.02 ? '#c0393b' : '#5a86b8', 0.85), w);
      }
      backLine(p, at, 0.01, 0.034, zo, 0.034, 0.036, zo, p.col('#c0393b'), Math.max(0.8, p.B * 0.004 * k));
    }
    backLine(p, at, -0.047, 0, zg + 0.0004, 0.047, 0, zg + 0.0004, p.rgba('#5a3a2a', 0.6), Math.max(0.6, p.B * 0.003 * k));
  },

  // A tall deep-red ledger lying open: tan leather corners, pale-green pages ruled in columns,
  // a row of three small sheep, and the landlord's red margin note with an arrow pointing up.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 88, 44, 7);
    g.translate(50, 50);
    g.rotate(-0.05);
    g.translate(-50, -50);
    // Covers, with their thickness along the bottom.
    fillStroke(g, roundRectPath(5, 17, 90, 70, 3), '#5e1216', 1.5);
    fillStroke(g, roundRectPath(5, 14, 90, 70, 3), linear(g, 5, 14, 95, 84, [[0, '#c23a3f'], [0.5, '#951f25'], [1, '#6a1418']]), 1.5);
    for (const [x, y, sx, sy] of [[5, 14, 1, 1], [95, 14, -1, 1], [95, 84, -1, -1], [5, 84, 1, -1]]) {
      const c = new Path2D();
      c.moveTo(x, y); c.lineTo(x + sx * 15, y); c.lineTo(x, y + sy * 15); c.closePath();
      fillStroke(g, c, '#c99a5a', 1.1);
      if (px >= 60) {
        g.strokeStyle = 'rgba(110,70,30,0.7)';
        g.lineWidth = 0.6;
        g.setLineDash([1.2, 1.2]);
        g.beginPath(); g.moveTo(x + sx * 12, y + sy * 1.6); g.lineTo(x + sx * 1.6, y + sy * 12); g.stroke();
        g.setLineDash([]);
      }
    }
    // Pages, rising from the gutter.
    const left = new Path2D();
    left.moveTo(10, 20); left.quadraticCurveTo(30, 15, 49, 19.5); left.lineTo(49, 80); left.quadraticCurveTo(30, 77, 10, 80); left.closePath();
    const right = new Path2D();
    right.moveTo(90, 20); right.quadraticCurveTo(70, 15, 51, 19.5); right.lineTo(51, 80); right.quadraticCurveTo(70, 77, 90, 80); right.closePath();
    fillStroke(g, left, linear(g, 10, 18, 49, 80, [[0, '#eef7e9'], [1, '#cfe2c6']]), 0.9, '#7f8f74');
    fillStroke(g, right, linear(g, 51, 18, 90, 80, [[0, '#e4f0de'], [1, '#bfd6b5']]), 0.9, '#7f8f74');
    // Ruling: rows, then the money columns and margins.
    for (const [page, x0, x1] of [[left, 10, 49], [right, 51, 90]] as const) {
      g.save();
      g.clip(page);
      if (px >= 60) {
        g.strokeStyle = 'rgba(90,134,184,0.45)';
        g.lineWidth = 0.55;
        for (let ry = 27; ry < 80; ry += 4.4) { g.beginPath(); g.moveTo(x0, ry); g.lineTo(x1, ry); g.stroke(); }
      }
      g.strokeStyle = 'rgba(192,57,59,0.8)';
      g.lineWidth = px >= 60 ? 0.8 : 1.4;
      for (const cx of [x0 + 6, x1 - 13, x1 - 7]) { g.beginPath(); g.moveTo(cx, 16); g.lineTo(cx, 82); g.stroke(); }
      if (px >= 60) {
        for (let r = 0; r < 10; r++) {
          if (page === right && r === 3) continue;
          const ry = 26 + r * 4.4;
          g.fillStyle = 'rgba(60,70,60,0.55)';
          g.fillRect(x0 + 8, ry - 1.6, 12 + ((r * 7) % 9), 1);
          g.fillRect(x1 - 12, ry - 1.6, 4, 1);
        }
      }
      g.restore();
    }
    // Unit 4B's row: three small sheep.
    if (px >= 60) {
      for (let i = 0; i < 3; i++) {
        const sx = 61 + i * 6.5, sy = 38.5;
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(sx, sy, 2.6, 1.9, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(60,60,60,0.6)'; g.lineWidth = 0.5; g.stroke();
        g.fillStyle = '#2f2723';
        g.beginPath(); g.arc(sx + 2.4, sy - 0.6, 1.1, 0, Math.PI * 2); g.fill();
      }
    }
    // The margin note: a red scribble and an arrow pointing up.
    scribble(g, 56, 61, 22, '#c0262c', 1.3, 2.4);
    g.strokeStyle = '#c0262c';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(84, 66); g.lineTo(84, 50); g.moveTo(80.5, 54); g.lineTo(84, 49.5); g.lineTo(87.5, 54); g.stroke();
    // The gutter's shadow.
    g.fillStyle = linear(g, 45, 0, 55, 0, [[0, 'rgba(60,50,30,0)'], [0.5, 'rgba(60,50,30,0.35)'], [1, 'rgba(60,50,30,0)']]);
    g.fillRect(45, 18, 10, 63);
    g.restore();
  },
};

export const TENANT_HANDBOOK: ItemArt = {
  art: ITEM_ART.TENANT_HANDBOOK,

  // Lying flat: a thin pale-blue booklet with the clock on its cover and the candle stub standing
  // on it, its flame bright at night.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const z1 = z + 0.004 * k;
    backBox(p, at, -0.046, -0.034, 0.046, 0.034, z, z1, '#9cc3ea', '#b5d5f5');
    backPoly(p, at, z1 + 0.0003, [-0.046, -0.034, 0.046, -0.034, 0.046, -0.028, -0.046, -0.028], p.col('#87b0da'));
    const [kx, ky] = at(-0.014, -0.004);
    p.disc(kx, ky, z1 + 0.0005, 0.016 * k, p.col('#2f4f86'));
    p.disc(kx, ky, z1 + 0.0008, 0.013 * k, p.col('#fbfbf7'));
    if (p.B * k >= 96) {
      const w = Math.max(0.6, p.B * 0.003 * k);
      backLine(p, at, -0.014, -0.004, z1 + 0.001, -0.014, 0.006, z1 + 0.001, p.col('#2f4f86'), w);
      backLine(p, at, -0.014, -0.004, z1 + 0.001, -0.022, -0.004, z1 + 0.001, p.col('#2f4f86'), w);
    }
    const [cx, cy] = at(0.022, 0.012);
    p.disc(cx, cy, z1 + 0.0006, 0.015 * k, p.col('#efe4c6'));
    p.cylinder(cx, cy, z1, z1 + 0.026 * k, 0.0105 * k, '#f3ead2');
    const ft = z1 + 0.026 * k;
    if (p.night) p.disc(cx, cy, ft + 0.008 * k, 0.016 * k, 'rgba(255,196,96,0.35)');
    const g = p.g as CanvasRenderingContext2D;
    const fx = p.X(cx, cy), fy = p.Y(cx, cy, ft + 0.002 * k), fr = Math.max(1, 0.0055 * k * p.S);
    g.fillStyle = p.lit('#ffae2e');
    g.beginPath();
    g.moveTo(fx, fy - fr * 3.2);
    g.quadraticCurveTo(fx + fr * 1.3, fy - fr * 0.6, fx, fy + fr * 0.4);
    g.quadraticCurveTo(fx - fr * 1.3, fy - fr * 0.6, fx, fy - fr * 3.2);
    g.fill();
    if (fr >= 1.5) {
      g.fillStyle = p.lit('#fff1a8');
      g.beginPath(); g.ellipse(fx, fy - fr * 0.7, fr * 0.45, fr * 0.8, 0, 0, Math.PI * 2); g.fill();
    }
  },

  // A thin pale-blue stapled booklet with a clock on its cover, and a dripping candle stub
  // resting on it, still lit.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 48, 89, 36, 7);
    g.translate(46, 50);
    g.rotate(0.08);
    g.translate(-46, -50);
    // Pages' edges, then the cover.
    fillStroke(g, roundRectPath(20.5, 15.5, 54, 72, 1.5), '#e9e4d6', 1.2);
    const cover = roundRectPath(18, 12, 54, 72, 1.5);
    fillStroke(g, cover, linear(g, 18, 12, 72, 84, [[0, '#dcedfc'], [0.55, '#a9cdf0'], [1, '#7ea9d6']]), 1.5);
    g.fillStyle = 'rgba(70,110,160,0.22)';
    g.fillRect(18.8, 12.8, 4.5, 70.4);
    // Staples.
    for (const sy of [24, 70]) {
      g.fillStyle = '#e8ecf2';
      g.fillRect(20, sy, 1.8, 7);
      g.fillStyle = '#7d8796';
      g.fillRect(21.4, sy, 0.6, 7);
    }
    // Title bars.
    g.fillStyle = '#2f4f86';
    g.fillRect(30, 20, 30, 3.4);
    if (px >= 60) textLines(g, 30, 28, 24, 1, 3, 'rgba(47,79,134,0.65)', 1.4, 2);
    // The clock at 6:15.
    const kx = 45, ky = 48, kr = 12;
    g.beginPath(); g.arc(kx, ky, kr, 0, Math.PI * 2);
    g.fillStyle = '#fbfbf7'; g.fill();
    g.strokeStyle = '#2f4f86'; g.lineWidth = 2.4; g.stroke();
    g.fillStyle = '#2f4f86';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      g.beginPath(); g.arc(kx + Math.sin(a) * kr * 0.74, ky - Math.cos(a) * kr * 0.74, 1, 0, Math.PI * 2); g.fill();
    }
    g.lineWidth = 2;
    const hour = 6.25 / 12 * Math.PI * 2;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + Math.sin(hour) * kr * 0.5, ky - Math.cos(hour) * kr * 0.5); g.stroke();
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + kr * 0.78, ky); g.stroke();
    // The candle stub, its drips and the puddle of wax on the cover.
    const sx = 62, base = 80, top = 63, rr = 7;
    g.fillStyle = '#f1e6c8';
    g.beginPath(); g.ellipse(sx + 1, base, 11, 3.6, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#b9a77e'; g.lineWidth = 0.7; g.stroke();
    const stub = new Path2D();
    stub.moveTo(sx - rr, top);
    stub.lineTo(sx - rr, base);
    stub.ellipse(sx, base, rr, 2.6, 0, Math.PI, 0, true);
    stub.lineTo(sx + rr, top);
    stub.ellipse(sx, top, rr, 2.6, 0, 0, Math.PI, true);
    stub.closePath();
    fillStroke(g, stub, linear(g, sx - rr, 0, sx + rr, 0, [[0, '#fffaf0'], [0.45, '#f3e8cc'], [1, '#c9b689']]), 1.2);
    g.fillStyle = '#fff8e8';
    for (const [dx, len] of [[-4.5, 7], [1.5, 10], [4.8, 5]]) {
      g.beginPath();
      g.moveTo(sx + dx - 1.3, top + 1);
      g.lineTo(sx + dx - 1.3, top + len);
      g.arc(sx + dx, top + len, 1.3, Math.PI, 0, true);
      g.lineTo(sx + dx + 1.3, top + 1);
      g.fill();
    }
    g.fillStyle = '#e7dbb9';
    g.beginPath(); g.ellipse(sx, top, rr, 2.6, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
    g.strokeStyle = '#2a2018'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(sx, top); g.lineTo(sx + 0.4, top - 3); g.stroke();
    const glow = g.createRadialGradient(sx, top - 8, 1, sx, top - 8, 13);
    glow.addColorStop(0, 'rgba(255,214,120,0.55)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(sx, top - 8, 13, 0, Math.PI * 2); g.fill();
    const flame = new Path2D();
    flame.moveTo(sx + 0.6, top - 15);
    flame.quadraticCurveTo(sx + 4.2, top - 6, sx + 0.4, top - 2.5);
    flame.quadraticCurveTo(sx - 3.6, top - 6, sx + 0.6, top - 15);
    fillStroke(g, flame, linear(g, 0, top - 15, 0, top - 2, [[0, '#ff8a1e'], [1, '#ffc23c']]), 0.8, '#b0521a');
    g.fillStyle = '#fff4b0';
    g.beginPath(); g.ellipse(sx + 0.4, top - 5.5, 1.3, 2.6, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  },
};
