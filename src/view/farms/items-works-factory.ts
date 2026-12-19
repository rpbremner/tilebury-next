/* The Factory's trade items: the Break-Room Turntable, the Union Dues Jar, the Rejected Satellite
   Panel and the Sealed Loading Dock Barrel. The style follows the Secondhand Fiddle
   (items-fiddle.ts); the shared shapes are in item-model.ts and items-works-kit.ts. */
import { ITEM_ART, INK, flatQuad, iconShadow, onBack, scribble, textLines, type ItemArt } from './item-model.ts';
import {
  circle, dot, facing, frontArc, frontPatch, inked, linear, polygon, pw, radial, rrect, thin, uBox, uCard, uLine, uPoly,
} from './items-works-kit.ts';

// ---- Break-Room Turntable ----------------------------------------------------------------------

export const TURNTABLE: ItemArt = {
  art: ITEM_ART.BREAK_ROOM_TURNTABLE,

  // Lying flat: the wooden plinth, the black record with its red label, the tonearm down on it,
  // and the cream cord hanging loose down the sheep's near side.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), { fv } = facing(angle), px = p.B * k, g = p.g as CanvasRenderingContext2D;
    const h = 0.018 * k, zt = z + h;
    uBox(p, at, -0.064, -0.054, 0.064, 0.054, z, h, '#c08a50', '#e0b278');
    const [cx, cy] = at(-0.014, 0.002);
    p.disc(cx, cy, zt, 0.046 * k, p.col('#c9ccd0'));
    p.disc(cx, cy, zt + 0.001 * k, 0.043 * k, p.col('#1d1917'));
    if (px >= 240) {
      p.disc(cx, cy, zt + 0.0012 * k, 0.033 * k, p.col('#36302c'));
      p.disc(cx, cy, zt + 0.0014 * k, 0.027 * k, p.col('#1d1917'));
    }
    p.disc(cx, cy, zt + 0.002 * k, 0.015 * k, p.col('#d8352b'));
    g.lineCap = 'round';
    uLine(p, at, 0.048, -0.04, zt + 0.007 * k, 0.012, 0.018, zt + 0.003 * k, p.col('#eef0f2'), pw(p, k, 0.007));
    const [qx, qy] = at(0.048, -0.04);
    p.disc(qx, qy, zt + 0.004 * k, dot(p, k, 0.01), p.col('#8d9196'));
    const cord = [-0.03, 0.054, zt - 0.006 * k, -0.046, 0.07, z - 0.018 * k, -0.034, 0.078, z - 0.042 * k, -0.014, 0.074, z - 0.05 * k];
    for (let i = 0; i + 3 < cord.length; i += 3) {
      uLine(p, at, cord[i], cord[i + 1] * fv, cord[i + 2], cord[i + 3], cord[i + 4] * fv, cord[i + 5], p.col('#efe6cf'), pw(p, k, 0.005));
    }
    uLine(p, at, -0.016, 0.074 * fv, z - 0.05 * k, 0.0, 0.072 * fv, z - 0.05 * k, p.col('#e2d6b8'), pw(p, k, 0.013));
    g.lineCap = 'butt';
  },

  // A blond-wood record player from above, the record still under the needle, and its cord
  // trailing off to a plug that isn't in anything.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 84, 40, 8);
    g.translate(50, 49);
    g.rotate(-0.1);
    // The cord, behind the plinth, out to its plug.
    const cord = new Path2D();
    cord.moveTo(30, -14);
    cord.bezierCurveTo(52, -14, 50, 12, 42, 24);
    cord.bezierCurveTo(36, 34, 28, 39, 18, 38);
    g.strokeStyle = INK;
    g.lineWidth = 4.2;
    g.stroke(cord);
    g.strokeStyle = '#efe6cf';
    g.lineWidth = 2.4;
    g.stroke(cord);
    // Plinth: its front edge, then its top.
    inked(g, rrect(-41, -27, 82, 56, 6), '#7e5328');
    inked(g, rrect(-41, -33, 82, 56, 6), linear(g, -41, -33, 41, 23, [[0, '#f3d6a0'], [0.5, '#d9a865'], [1, '#a9713a']]));
    g.strokeStyle = 'rgba(120,72,30,0.22)';
    g.lineWidth = thin(px, 0.8);
    for (const y of [-25, -11, 5, 17]) {
      g.beginPath();
      g.moveTo(-37, y);
      g.bezierCurveTo(-12, y - 2.5, 10, y + 2.5, 37, y - 1);
      g.stroke();
    }
    // Platter and record.
    const cx = -9, cy = -6;
    inked(g, circle(cx, cy, 25.5), linear(g, cx - 25, cy - 25, cx + 25, cy + 25, [[0, '#f2f3f4'], [1, '#8d9399']]), 1.4);
    inked(g, circle(cx, cy, 23), radial(g, cx - 8, cy - 9, 2, cx, cy, 24, [[0, '#4a423d'], [0.6, '#1d1816'], [1, '#0d0a09']]), 1.2, '#000');
    if (px >= 56) {
      g.strokeStyle = 'rgba(255,255,255,0.09)';
      g.lineWidth = 0.7;
      for (const r of [20.5, 17.5, 14.5, 11.5]) g.stroke(circle(cx, cy, r));
    }
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(cx, cy, 17, Math.PI * 1.08, Math.PI * 1.42);
    g.stroke();
    inked(g, circle(cx, cy, 8.5), radial(g, cx - 3, cy - 3, 1, cx, cy, 9, [[0, '#f0675a'], [1, '#a8241c']]), 0.9, '#4a120c');
    g.fillStyle = '#e6e6e6';
    g.fill(circle(cx, cy, 1.4));
    // Speed knobs.
    for (const [kx, ky] of [[31, 13], [22, 16]]) inked(g, circle(kx, ky, 3.2), linear(g, kx - 3, ky - 3, kx + 3, ky + 3, [[0, '#ffffff'], [1, '#8f969c']]), 1.1);
    // Tonearm: counterweight, pivot, arm and headshell, needle down near the label.
    inked(g, rrect(25, -33, 7, 7, 1.5), linear(g, 25, -33, 32, -26, [[0, '#e9ebed'], [1, '#7d848a']]), 1.1);
    g.strokeStyle = INK;
    g.lineWidth = 4.6;
    g.beginPath(); g.moveTo(28.5, -22); g.lineTo(24, 2); g.lineTo(7, 7); g.stroke();
    g.strokeStyle = '#eef0f2';
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(28.5, -22); g.lineTo(24, 2); g.lineTo(7, 7); g.stroke();
    inked(g, circle(28.5, -22, 5.5), radial(g, 26.5, -24, 1, 28.5, -22, 6, [[0, '#ffffff'], [1, '#868c92']]), 1.2);
    inked(g, polygon([9, 3, 9, 11, 1, 12, 1, 5]), '#2b2b2b', 1.1);
    // The plug, lying loose.
    inked(g, rrect(8, 34, 11, 8, 2), linear(g, 8, 34, 19, 42, [[0, '#fbf6e8'], [1, '#c9bc9c']]), 1.2);
    g.fillStyle = '#d7b25a';
    g.fillRect(3, 35.4, 5, 1.8);
    g.fillRect(3, 38.8, 5, 1.8);
    g.restore();
  },
};

// ---- Union Dues Jar --------------------------------------------------------------------------------

export const DUES_JAR: ItemArt = {
  art: ITEM_ART.UNION_DUES_JAR,

  // Upright: the glass with a few coins in the bottom and the receipt standing in it, the
  // paper label round the front and the gold lid.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, g = p.g as CanvasRenderingContext2D;
    const [cx, cy] = at(-0.008, 0), r = 0.037 * k, h = 0.072 * k, zl = z + h;
    const sx = p.X(cx, cy), yb = p.Y(cx, cy, z), yt = p.Y(cx, cy, zl), rx = r * p.S, ry = rx / 2;
    const glass = () => {
      g.beginPath();
      g.moveTo(sx - rx, yt);
      g.lineTo(sx - rx, yb);
      g.ellipse(sx, yb, rx, ry, 0, Math.PI, 0, true);
      g.lineTo(sx + rx, yt);
      g.ellipse(sx, yt, rx, ry, 0, 0, Math.PI, true);
      g.closePath();
    };
    glass();
    g.fillStyle = p.rgba('#a9d4de', 0.55);
    g.fill();
    p.cylinder(cx, cy, z + 0.002 * k, z + 0.014 * k, r * 0.86, '#d9a92e');
    const slip = [-0.016, 0, z + 0.012 * k, 0.01, 0, z + 0.012 * k, 0.016, 0, z + 0.066 * k, -0.01, 0, z + 0.068 * k];
    uPoly(p, at, slip, p.col('#ffffff'));
    if (px >= 200) {
      const edge: number[] = [];
      for (let i = 0; i < slip.length; i += 3) { const [ex, ey] = at(slip[i], 0); edge.push(ex, ey, slip[i + 2]); }
      p.strokePoly(edge, p.col('#8a9aa0'), 1, true);
    }
    if (px >= 170) {
      const [bx, by] = at(0.002, 0);
      p.disc(bx, by, z + 0.054 * k, 0.006 * k, p.col('#2d5d9b'));
    }
    frontPatch(p, cx, cy, z + 0.026 * k, z + 0.046 * k, r * 1.02, 0.22 * Math.PI, 0.86 * Math.PI, p.col('#ecd9a8'));
    if (px >= 280) frontPatch(p, cx, cy, z + 0.033 * k, z + 0.039 * k, r * 1.03, 0.36 * Math.PI, 0.68 * Math.PI, p.col('#2a2a2a'));
    glass();
    g.strokeStyle = p.rgba('#eefbff', 0.85);
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = p.rgba('#ffffff', 0.7);
    g.fillRect(sx - rx * 0.74, yt + ry * 0.6, Math.max(1, rx * 0.2), (yb - yt) * 0.8);
    p.cylinder(cx, cy, zl, zl + 0.013 * k, r * 1.04, '#d2a63c');
  },

  // A glass jar with a gold lid and a masking-tape label: a few coins, one bill, and a receipt
  // with a little sailboat on it.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 88, 28, 6);
    g.translate(50, 52);
    g.rotate(0.05);
    const jar = rrect(-26, -28, 52, 64, 13);
    // The glass behind the contents.
    g.fillStyle = 'rgba(175,220,230,0.22)';
    g.fill(jar);
    g.fillStyle = 'rgba(40,70,80,0.25)';
    g.fill(rrect(4, -26, 20, 60, 11));
    // The receipt, standing in the jar.
    g.save();
    g.translate(7, -2);
    g.rotate(0.16);
    const slip = new Path2D();
    slip.moveTo(-9, 24); slip.lineTo(-9, -22);
    for (let i = 0; i < 6; i++) slip.lineTo(-9 + i * 3 + 1.5, i % 2 ? -22 : -24.5);
    slip.lineTo(9, -22); slip.lineTo(9, 24); slip.closePath();
    inked(g, slip, '#fdfbf3', 1);
    g.fillStyle = '#2d5d9b';
    g.beginPath(); g.moveTo(-5, -10); g.lineTo(5, -10); g.lineTo(3, -7); g.lineTo(-3, -7); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-0.5, -11); g.lineTo(-0.5, -20); g.lineTo(-5, -11.5); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0.8, -11); g.lineTo(0.8, -18); g.lineTo(4.4, -11.5); g.closePath(); g.fill();
    if (px >= 56) textLines(g, -6, -3, 12, 3, 3.2, 'rgba(70,60,50,0.5)', 1, 3);
    g.restore();
    // Coins and a folded bill on the bottom.
    inked(g, polygon([-21, 26, -3, 22, 0, 28, -18, 32]), '#84b86c', 1);
    for (const [ox, oy, c] of [[-13, 31, '#e8bb44'], [-1, 32, '#cfd4d8'], [11, 31, '#e8bb44'], [17, 27, '#d9ab3a'], [5, 27, '#e8bb44']] as const) {
      g.fillStyle = '#9a7420';
      g.beginPath(); g.ellipse(ox, oy + 1.2, 7, 2.6, 0, 0, Math.PI * 2); g.fill();
      inked(g, (() => { const e = new Path2D(); e.ellipse(ox, oy, 7, 2.6, 0, 0, Math.PI * 2); return e; })(), c, 0.8);
    }
    // The masking-tape label.
    const tape = polygon([-26, 2, -14, 1, 0, 2.6, 14, 1, 26, 2, 25, 15, 12, 16, 0, 14.6, -14, 16, -25, 15]);
    inked(g, tape, linear(g, 0, 1, 0, 16, [[0, '#f5e7c2'], [1, '#d9c393']]), 1);
    scribble(g, -15, 9, 28, '#26221f', 1.6, 2.6);
    // The glass in front: highlights, rim and lid.
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.fill(rrect(-21, -20, 5, 48, 2.5));
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fill(rrect(16, -16, 3, 36, 1.5));
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.stroke(jar);
    g.strokeStyle = 'rgba(225,245,250,0.6)';
    g.lineWidth = 1;
    g.stroke(rrect(-24.5, -26.5, 49, 61, 12));
    inked(g, rrect(-20, -32, 40, 6, 2), 'rgba(190,225,232,0.5)', 1.2);
    inked(g, rrect(-22, -43, 44, 12, 3), linear(g, -22, -43, 22, -31, [[0, '#f8dc86'], [0.5, '#d8ac44'], [1, '#9a7222']]));
    g.strokeStyle = 'rgba(90,60,10,0.45)';
    g.lineWidth = thin(px, 0.9);
    for (let i = -18; i <= 18; i += 4) { g.beginPath(); g.moveTo(i, -41); g.lineTo(i, -33); g.stroke(); }
    g.restore();
  },
};

// ---- Rejected Satellite Panel ------------------------------------------------------------------

export const SATELLITE_PANEL: ItemArt = {
  art: ITEM_ART.REJECTED_SATELLITE_PANEL,

  // Lying flat and wider than the sheep: dark blue cells in a silver frame, the gold arm that
  // should have joined it to a satellite out behind, and a red stamp under a green one.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k;
    const u0 = -0.08, u1 = 0.072, v0 = -0.06, v1 = 0.06, h = 0.007 * k, zt = z + h;
    uBox(p, at, u0 - 0.03, -0.008, u0, 0.008, z + 0.001 * k, 0.005 * k, '#c8962e', '#e8bc4c');
    uBox(p, at, u0 - 0.042, -0.032, u0 - 0.03, 0.032, z, 0.008 * k, '#c8962e', '#e8bc4c');
    uBox(p, at, u0, v0, u1, v1, z, h, '#a3aab1', '#d9dde1');
    flatQuad(p, at, zt, u0 + 0.006, v0 + 0.006, u1 - 0.006, v1 - 0.006, p.col('#22337a'));
    if (px >= 95) {
      const line = p.col('#8796c4'), w = pw(p, k, 0.0025);
      for (const u of [-0.042, -0.004, 0.034]) uLine(p, at, u, v0 + 0.006, zt, u, v1 - 0.006, zt, line, w);
      uLine(p, at, u0 + 0.006, 0, zt, u1 - 0.006, 0, zt, line, w);
    }
    uCard(p, at, -0.032, -0.02, zt + 0.0008 * k, 0.022, 0.015, 0.3, p.col('#e5473a'));
    if (px >= 180) uCard(p, at, -0.032, -0.02, zt + 0.0009 * k, 0.015, 0.009, 0.3, p.col('#22337a'));
    uCard(p, at, -0.006, 0.012, zt + 0.0012 * k, 0.022, 0.015, -0.18, p.col('#3fc66b'));
    if (px >= 180) uCard(p, at, -0.006, 0.012, zt + 0.0013 * k, 0.015, 0.009, -0.18, p.col('#22337a'));
    if (px >= 200) {
      const g = p.g as CanvasRenderingContext2D;
      g.lineCap = 'round';
      const c = p.col('#f4f1e6'), w = pw(p, k, 0.003);
      uLine(p, at, 0.03, 0.026, zt + 0.0015 * k, 0.04, 0.034, zt + 0.0015 * k, c, w);
      uLine(p, at, 0.04, 0.034, zt + 0.0015 * k, 0.026, 0.04, zt + 0.0015 * k, c, w);
      uLine(p, at, 0.026, 0.04, zt + 0.0015 * k, 0.038, 0.048, zt + 0.0015 * k, c, w);
      g.lineCap = 'butt';
    }
  },

  // The panel at an angle, its gold mounting arm off one end, stamped red, then green over it,
  // then initialed in white grease pencil.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 82, 40, 7);
    g.translate(49, 50);
    g.rotate(-0.32);
    const gold = linear(g, 34, -12, 50, 12, [[0, '#fbe08a'], [0.5, '#d9a63a'], [1, '#8f6418']]);
    inked(g, rrect(33, -3.5, 12, 7, 1.5), gold, 1.3);
    inked(g, rrect(43, -13, 6.5, 26, 1.5), gold, 1.3);
    inked(g, rrect(-40, -21, 76, 42, 2.5), linear(g, -40, -21, 36, 21, [[0, '#f5f7f8'], [0.5, '#b9c0c6'], [1, '#7b838b']]), 1.6);
    const cells = linear(g, -37, -18, 33, 18, [[0, '#3a54b0'], [0.5, '#22367e'], [1, '#141f52']]);
    const cw = 70 / 4, chh = 36 / 2;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        const x = -37 + i * cw + 0.6, y = -18 + j * chh + 0.6;
        g.fillStyle = cells;
        g.fillRect(x, y, cw - 1.2, chh - 1.2);
        if (px >= 56) {
          g.fillStyle = 'rgba(170,190,240,0.35)';
          g.fillRect(x + cw * 0.33, y, 0.7, chh - 1.2);
          g.fillRect(x + cw * 0.66, y, 0.7, chh - 1.2);
        }
      }
    }
    g.fillStyle = linear(g, -37, -18, 10, 18, [[0, 'rgba(255,255,255,0.28)'], [0.5, 'rgba(255,255,255,0.04)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(-37, -18, 70, 36);
    // REJECT in red, APPROVED in green over it, then the initials.
    const box = (cx: number, cy: number, w: number, h: number, a: number, c: string) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(a);
      g.strokeStyle = c;
      g.lineWidth = 2.4;
      g.strokeRect(-w / 2, -h / 2, w, h);
      g.fillStyle = c;
      g.fillRect(-w * 0.34, -1.6, w * 0.68, 3.2);
      g.restore();
    };
    box(-15, -4, 28, 15, -0.22, 'rgba(240,70,55,0.95)');
    box(3, 4, 30, 15, 0.14, 'rgba(80,225,120,0.95)');
    scribble(g, 13, 13, 17, '#f6f2e4', 1.5, 3);
    g.restore();
  },
};

// ---- Sealed Loading Dock Barrel -------------------------------------------------------------------

export const SEALED_BARREL: ItemArt = {
  art: ITEM_ART.SEALED_LOADING_DOCK_BARREL,
  height: 0.125,

  // Standing upright, bigger than the sheep: the blue drum, its two hoops, the white stencil
  // high on the front and the newer paper label stuck on crooked below it, under a lid that
  // bulges.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k;
    const [cx, cy] = at(-0.01, 0), r = 0.043 * k, H = 0.1 * k, zt = z + H;
    p.cylinder(cx, cy, z, zt, r, '#2f63c8', false);
    frontPatch(p, cx, cy, z + 0.74 * H, z + 0.9 * H, r * 1.005, 0.3 * Math.PI, 0.74 * Math.PI, p.rgba('#f4f1e6', 0.92));
    if (px >= 300) frontPatch(p, cx, cy, z + 0.8 * H, z + 0.84 * H, r * 1.01, 0.3 * Math.PI, 0.74 * Math.PI, p.col('#2f63c8'));
    frontPatch(p, cx, cy, z + 0.38 * H, z + 0.6 * H, r * 1.01, 0.34 * Math.PI, 0.8 * Math.PI, p.col('#f7f0d8'), 0.18);
    if (px >= 120) frontPatch(p, cx, cy, z + 0.48 * H, z + 0.6 * H, r * 1.015, 0.34 * Math.PI, 0.8 * Math.PI, p.col('#d8402e'), 0.18);
    const hoop = p.col('#1b3d86'), w = pw(p, k, 0.005);
    frontArc(p, cx, cy, z + 0.33 * H, r, hoop, w);
    frontArc(p, cx, cy, z + 0.67 * H, r, hoop, w);
    p.disc(cx, cy, zt, r, p.col('#4677d0'));
    p.disc(cx, cy, zt + 0.004 * k, r * 0.8, p.col('#5c8ade'));
    p.disc(cx, cy, zt + 0.008 * k, r * 0.5, p.col('#7ea6ec'));
    const [bx, by] = at(0.012, -0.014);
    p.disc(bx, by, zt + 0.009 * k, dot(p, k, 0.007), p.col('#1b3d86'));
  },

  // The blue steel drum, its lid bulging, NOT SOUP stenciled on top and a newer label slapped
  // on crooked below it.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 89, 30, 6);
    g.translate(50, 50);
    g.rotate(0.03);
    const body = new Path2D();
    body.moveTo(-26, -30);
    body.lineTo(-26, 32);
    body.ellipse(0, 32, 26, 7, 0, Math.PI, 0, true);
    body.lineTo(26, -30);
    body.ellipse(0, -30, 26, 7, 0, 0, Math.PI, false);
    body.closePath();
    inked(g, body, linear(g, -26, 0, 26, 0, [[0, '#5d92ea'], [0.3, '#3b70d2'], [0.75, '#244e9e'], [1, '#163170']]));
    g.strokeStyle = 'rgba(190,215,255,0.55)';
    g.lineWidth = thin(px, 1.2);
    g.beginPath(); g.moveTo(-24, -26); g.lineTo(-24, 33); g.stroke();
    // The stencil, high on the front.
    g.fillStyle = 'rgba(246,243,232,0.94)';
    for (const [x0, x1] of [[-17, -3], [2, 18]]) {
      for (let x = x0; x < x1; x += 4.6) g.fillRect(x, -18.5, Math.min(3.8, x1 - x), 7.5);
    }
    // Rolling hoops.
    for (const yy of [-7, 15]) {
      g.strokeStyle = '#153170';
      g.lineWidth = 3;
      g.beginPath(); g.ellipse(0, yy, 26, 7, 0, 0.05, Math.PI - 0.05); g.stroke();
      g.strokeStyle = 'rgba(150,190,255,0.7)';
      g.lineWidth = 1.1;
      g.beginPath(); g.ellipse(0, yy - 2, 26, 7, 0, 0.25, Math.PI - 0.25); g.stroke();
    }
    // The newer label, slapped on crooked.
    g.save();
    g.translate(1, 9);
    g.rotate(-0.1);
    inked(g, rrect(-17, -7, 34, 17, 1), '#f8f2dc', 1.2);
    g.fillStyle = '#d8402e';
    g.fillRect(-17, -7, 34, 4.5);
    g.fillStyle = '#2a2622';
    g.fillRect(-12, 0, 9, 3.4);
    g.fillRect(-1, 0, 6, 3.4);
    g.fillRect(7, 0, 6, 3.4);
    if (px >= 56) {
      g.fillStyle = 'rgba(230,230,220,0.7)';
      g.fillRect(-20, -9, 7, 4);
      g.fillRect(13, 7, 7, 4);
    }
    g.restore();
    // The lid, bulging.
    inked(g, (() => { const e = new Path2D(); e.ellipse(0, -30, 26, 7, 0, 0, Math.PI * 2); return e; })(), '#3f6fcc', 1.5);
    const bulge = new Path2D();
    bulge.moveTo(-21, -30);
    bulge.bezierCurveTo(-18, -41, 18, -41, 21, -30);
    bulge.ellipse(0, -30, 21, 5, 0, 0, Math.PI, false);
    bulge.closePath();
    inked(g, bulge, radial(g, -8, -38, 1, 0, -31, 24, [[0, '#bcd6fb'], [0.5, '#6f9be6'], [1, '#3a66c0']]), 1.2);
    inked(g, (() => { const e = new Path2D(); e.ellipse(9, -34, 3.6, 1.6, 0, 0, Math.PI * 2); return e; })(), '#2a52a6', 1);
    inked(g, (() => { const e = new Path2D(); e.ellipse(-10, -35, 2.4, 1.1, 0, 0, Math.PI * 2); return e; })(), '#2a52a6', 0.9);
    g.restore();
  },
};

export const FACTORY_ITEMS: readonly ItemArt[] = [TURNTABLE, DUES_JAR, SATELLITE_PANEL, SEALED_BARREL];
