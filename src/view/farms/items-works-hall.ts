/* The Town Hall's trade items: the Unmarked Zoning Envelope, the Civic Fanfare Score, the Launch
   Corridor Easement and the Redacted Council Minutes. The style follows the Secondhand Fiddle
   (items-fiddle.ts); the shared shapes are in item-model.ts and items-works-kit.ts. */
import { ITEM_ART, INK, flatQuad, iconShadow, onBack, scribble, stamp, type ItemArt } from './item-model.ts';
import { circle, dot, facing, inked, linear, polygon, pw, radial, rrect, thin, uBox, uCard, uLine, uPoly } from './items-works-kit.ts';

// ---- Unmarked Zoning Envelope -------------------------------------------------------------------

export const ZONING_ENVELOPE: ItemArt = {
  art: ITEM_ART.UNMARKED_ZONING_ENVELOPE,

  // Lying flat and as thick as a brick: the manila envelope bulging on top, tied both ways with
  // string, with the red RECEIVED stamp.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), { fu, fv } = facing(angle), h = 0.022 * k, zt = z + h;
    uBox(p, at, -0.066, -0.047, 0.066, 0.047, z, h, '#b98b4b', '#d6af6c');
    flatQuad(p, at, zt + 0.003 * k, -0.054, -0.036, 0.054, 0.036, p.col('#e2bf80'));
    flatQuad(p, at, zt + 0.005 * k, -0.036, -0.022, 0.036, 0.022, p.col('#ecd096'));
    uCard(p, at, -0.03, -0.024, zt + 0.0055 * k, 0.017, 0.011, 0.25, p.col('#cc3329'));
    const g = p.g as CanvasRenderingContext2D, twine = p.col('#f3ead2'), w = pw(p, k, 0.004);
    g.lineCap = 'round';
    uLine(p, at, -0.066, 0.004, zt + 0.002 * k, 0.066, 0.004, zt + 0.002 * k, twine, w);
    uLine(p, at, 0.008, -0.047, zt + 0.002 * k, 0.008, 0.047, zt + 0.002 * k, twine, w);
    uLine(p, at, 0.066 * fu, 0.004, zt, 0.066 * fu, 0.004, z, twine, w);
    uLine(p, at, 0.008, 0.047 * fv, zt, 0.008, 0.047 * fv, z, twine, w);
    const [kx, ky] = at(0.008, 0.004);
    p.disc(kx, ky, zt + 0.006 * k, dot(p, k, 0.006), twine);
    g.lineCap = 'butt';
  },

  // A manila envelope stuffed until it bulges to the thickness of a brick, tied up with string,
  // no address, a red stamp, and the corner of something green showing under the flap.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 85, 42, 7);
    g.translate(49, 48);
    g.rotate(-0.2);
    g.scale(0.92, 0.92);
    const body = new Path2D();
    body.moveTo(-41, -25);
    body.quadraticCurveTo(0, -30, 41, -25);
    body.quadraticCurveTo(46, 0, 41, 26);
    body.quadraticCurveTo(0, 31, -41, 26);
    body.quadraticCurveTo(-46, 0, -41, -25);
    body.closePath();
    // Its thickness, then its face.
    g.save();
    g.translate(2.5, 9);
    inked(g, body, linear(g, 0, 0, 0, 30, [[0, '#c0904c'], [1, '#8a602c']]), 1.7);
    g.restore();
    inked(g, body, radial(g, -12, -6, 4, 0, 0, 52, [[0, '#f8e0ae'], [0.55, '#dcb26a'], [1, '#a77a38']]), 1.7);
    // Creases from the corners where it's stuffed.
    g.strokeStyle = 'rgba(120,82,30,0.38)';
    g.lineWidth = thin(px, 1.1);
    for (const [x0, y0, x1, y1] of [[-39, 23, -27, 13], [39, 23, 28, 12], [-38, -22, -28, -15], [-6, 27, -2, 18], [20, 27, 17, 19]]) {
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 2, (y0 + y1) / 2 - 2, x1, y1); g.stroke();
    }
    // Something green under the flap.
    g.save();
    g.translate(30, -12);
    g.rotate(-0.25);
    inked(g, rrect(-8, -4, 17, 8, 0.5), '#86bb6e', 1);
    g.fillStyle = 'rgba(40,90,40,0.6)';
    g.fillRect(-5, -1, 6, 1.6);
    g.restore();
    // The flap.
    const flap = polygon([-41, -25, 41, -25, 31, -8, -31, -8]);
    inked(g, flap, linear(g, 0, -27, 0, -8, [[0, '#f0d39a'], [1, '#cfa35c']]), 1.2);
    // The string round it both ways, and the knot.
    const twine = (pts: number[]) => {
      g.strokeStyle = INK;
      g.lineWidth = 3.6;
      g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke();
      g.strokeStyle = '#f3e8cc';
      g.lineWidth = 2;
      g.stroke();
    };
    twine([-44, 5, 44, 2, 46.5, 10]);
    twine([5, -28, 3, 30, 5, 38.5]);
    twine([4, 3, -3, -4, -6, 3, 4, 3, 12, -3, 13, 5, 4, 3]);
    twine([4, 3, -1, 12]);
    twine([4, 3, 10, 11]);
    stamp(g, -21, 15, 24, 12, -0.2, 'rgba(200,35,30,0.85)');
    g.restore();
  },
};

// ---- Civic Fanfare Score -------------------------------------------------------------------------

export const FANFARE_SCORE: ItemArt = {
  art: ITEM_ART.CIVIC_FANFARE_SCORE,
  height: 0.13,

  // Standing up like a little flag: the card of music clamped in the brass lyre on its stem.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, g = p.g as CanvasRenderingContext2D;
    const brass = p.col('#d4a23a'), w = pw(p, k, 0.0075);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    uLine(p, at, 0, 0, z, 0, 0, z + 0.036 * k, p.col('#a8792a'), w);
    const card = [-0.056, 0, z + 0.038 * k, 0.056, 0, z + 0.038 * k, 0.056, 0, z + 0.11 * k, -0.056, 0, z + 0.11 * k];
    uPoly(p, at, card, p.col('#fdf8e8'));
    const edge: number[] = [];
    for (let i = 0; i < card.length; i += 3) { const [ex, ey] = at(card[i], 0); edge.push(ex, ey, card[i + 2]); }
    p.strokePoly(edge, p.col('#7a6a52'), 1, true);
    if (px >= 100) {
      const staff = p.col('#9a9184'), sw = pw(p, k, 0.0022);
      for (const zz of px >= 150 ? [0.096, 0.074, 0.052] : [0.074]) uLine(p, at, -0.044, 0, z + zz * k, 0.044, 0, z + zz * k, staff, sw);
    }
    if (px >= 240) {
      for (const [nu, nz] of [[-0.03, 0.098], [-0.012, 0.094], [0.008, 0.077], [0.026, 0.072], [-0.022, 0.055]]) {
        const [nx, ny] = at(nu, 0);
        p.blob(nx, ny, z + nz * k, 0.0035 * k, '#2c2621');
      }
    }
    for (const s of [-1, 1]) {
      const pts = [0, z + 0.036 * k, 0.034 * s, z + 0.044 * k, 0.058 * s, z + 0.076 * k, 0.052 * s, z + 0.116 * k];
      for (let i = 0; i + 2 < pts.length; i += 2) uLine(p, at, pts[i], 0, pts[i + 1], pts[i + 2], 0, pts[i + 3], brass, w);
      const [tx, ty] = at(0.05 * s, 0);
      p.blob(tx, ty, z + 0.119 * k, dot(p, k, 0.007), '#e6b84c');
    }
    uLine(p, at, -0.009, 0, z + 0.11 * k, 0.009, 0, z + 0.11 * k, brass, pw(p, k, 0.01));
    g.lineCap = 'butt';
  },

  // A card of music in a brass marching lyre: three staves, the conductor's pencil note in the
  // margin, and the bottom staff crossed out.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 92, 24, 5);
    g.translate(50, 48);
    g.rotate(-0.1);
    const brass = linear(g, -34, -40, 34, 30, [[0, '#fde28c'], [0.5, '#d4a23a'], [1, '#8f6214']]);
    // Stem and thumbscrew.
    g.strokeStyle = INK;
    g.lineWidth = 6.2;
    g.beginPath(); g.moveTo(0, 18); g.lineTo(0, 44); g.stroke();
    g.strokeStyle = brass;
    g.lineWidth = 3.8;
    g.stroke();
    inked(g, circle(4.5, 36, 3.2), brass, 1.1);
    // The card and its music.
    inked(g, rrect(-31, -30, 62, 44, 1.5), linear(g, -31, -30, 31, 14, [[0, '#fffdf4'], [1, '#ebe3c9']]), 1.5);
    const staves = [-23, -10, 3];
    for (const top of staves) {
      g.fillStyle = px >= 56 ? 'rgba(70,62,52,0.6)' : 'rgba(70,62,52,0.45)';
      if (px >= 56) for (let i = 0; i < 5; i++) g.fillRect(-26, top + i * 1.6, 52, 0.55);
      else g.fillRect(-26, top, 52, 6.4);
    }
    if (px >= 56) {
      g.fillStyle = '#2c2621';
      const notes = [[-20, -20.6], [-13, -19], [-6, -21.4], [2, -18.2], [10, -20.6], [18, -22.2], [-18, -6.4], [-9, -8], [0, -5.6], [9, -7.2], [-16, 6.6], [-6, 5], [5, 7.4], [14, 5.8]];
      for (const [nx, ny] of notes) {
        g.beginPath(); g.ellipse(nx, ny, 1.6, 1.15, -0.4, 0, Math.PI * 2); g.fill();
        g.fillRect(nx + 1.1, ny - 5.2, 0.6, 5.2);
      }
    }
    // The conductor's pencil: a note in the margin, and the brass part crossed out.
    scribble(g, 6, -26.5, 22, '#6d6d6d', 1.1, 1.6);
    g.strokeStyle = 'rgba(95,95,95,0.9)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-27, 9.5);
    for (let i = 0; i < 9; i++) g.lineTo(-24 + i * 6.2, i % 2 ? 1.5 : 9.5);
    g.stroke();
    // The lyre's arms, in front of the card's sides, and the clip at the top.
    for (const s of [-1, 1]) {
      const arm = new Path2D();
      arm.moveTo(0, 20);
      arm.bezierCurveTo(22 * s, 20, 38 * s, 6, 33 * s, -18);
      arm.bezierCurveTo(31 * s, -28, 27 * s, -34, 31 * s, -38);
      g.strokeStyle = INK;
      g.lineWidth = 6.4;
      g.stroke(arm);
      g.strokeStyle = brass;
      g.lineWidth = 4;
      g.stroke(arm);
      inked(g, circle(32.5 * s, -39, 3.4), brass, 1.2);
    }
    inked(g, rrect(-5, -34, 10, 8, 1.5), brass, 1.2);
    g.restore();
  },
};

// ---- Launch Corridor Easement --------------------------------------------------------------------

export const CORRIDOR_EASEMENT: ItemArt = {
  art: ITEM_ART.LAUNCH_CORRIDOR_EASEMENT,

  // Lying flat, half rolled: the blue survey sheet with its blocks in white, a few shaded in
  // pencil, and the pale roll across the front.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, g = p.g as CanvasRenderingContext2D;
    const zt = z + 0.003 * k;
    uBox(p, at, -0.078, -0.055, 0.05, 0.055, z, 0.003 * k, '#24599e', '#3878c4');
    if (px >= 130) {
      const line = p.rgba('#e8f1ff', 0.75), w = pw(p, k, 0.0025);
      for (const v of [-0.028, 0, 0.028]) uLine(p, at, -0.072, v, zt, 0.048, v, zt, line, w);
      for (const u of [-0.048, -0.018, 0.012]) uLine(p, at, u, -0.05, zt, u, 0.05, zt, line, w);
    }
    if (px >= 80) {
      const shade = p.rgba('#d9dee6', 0.6);
      flatQuad(p, at, zt + 0.0003 * k, -0.046, 0.002, -0.02, 0.026, shade);
      flatQuad(p, at, zt + 0.0003 * k, -0.016, -0.026, 0.01, -0.002, shade);
    }
    const [r0x, r0y] = at(0.058, -0.056), [r1x, r1y] = at(0.058, 0.056), R = 0.013 * k;
    g.lineCap = 'butt';
    p.line(r0x, r0y, z + R, r1x, r1y, z + R, p.col('#7f9cc0'), Math.max(2, 2 * R * 0.62 * p.B));
    p.line(r0x, r0y, z + R * 1.25, r1x, r1y, z + R * 1.25, p.col('#dce8f4'), Math.max(1, 1.3 * R * 0.62 * p.B));
    p.line(r0x, r0y, z + R * 1.6, r1x, r1y, z + R * 1.6, p.col('#f6f9fd'), Math.max(1, 0.45 * R * 0.62 * p.B));
  },

  // A blueprint survey of the town's blocks, half rolled: a dashed flight path arcs across it
  // to a tiny rocket, and the blocks under it are shaded in pencil.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 87, 42, 6);
    g.translate(48, 50);
    g.rotate(-0.08);
    inked(g, rrect(-39, -33, 66, 68, 1), linear(g, -39, -33, 27, 35, [[0, '#4a90de'], [0.5, '#2f6dbb'], [1, '#1f4f92']]), 1.6);
    if (px >= 56) {
      g.strokeStyle = 'rgba(220,235,255,0.18)';
      g.lineWidth = 0.6;
      for (let gx = -35; gx < 27; gx += 5) { g.beginPath(); g.moveTo(gx, -31); g.lineTo(gx, 33); g.stroke(); }
      for (let gy = -29; gy < 35; gy += 5) { g.beginPath(); g.moveTo(-37, gy); g.lineTo(25, gy); g.stroke(); }
    }
    // The blocks, and the ones under the corridor shaded in pencil.
    const shaded = new Set(['0,3', '1,2', '1,3', '2,1', '2,2', '3,0', '3,1']);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const bx = -34 + i * 14.5, by = -28 + j * 15.5;
        if (shaded.has(`${i},${j}`)) {
          g.fillStyle = 'rgba(215,222,232,0.62)';
          g.fillRect(bx, by, 11, 12);
          if (px >= 56) {
            g.strokeStyle = 'rgba(90,96,110,0.55)';
            g.lineWidth = 0.7;
            for (let d = 2; d < 22; d += 3) {
              g.beginPath(); g.moveTo(bx + Math.max(0, d - 12), by + Math.min(12, d)); g.lineTo(bx + Math.min(11, d), by + Math.max(0, d - 11)); g.stroke();
            }
          }
        }
        g.strokeStyle = 'rgba(240,247,255,0.9)';
        g.lineWidth = thin(px, 1.1);
        g.strokeRect(bx, by, 11, 12);
      }
    }
    // The corridor: a dashed arc out to a tiny rocket.
    g.setLineDash([3.5, 3]);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(-36, 31); g.quadraticCurveTo(-27, -14, 5, -25); g.stroke();
    g.setLineDash([]);
    g.save();
    g.translate(10, -26.5);
    g.rotate(-0.32);
    inked(g, polygon([-6, -2.4, 3, -2.4, 7.5, 0, 3, 2.4, -6, 2.4]), '#f8f8f4', 1);
    inked(g, polygon([3, -2.4, 7.5, 0, 3, 2.4]), '#e0453a', 0.8);
    inked(g, polygon([-6, -2.4, -9, -5, -4, -2.4]), '#e0453a', 0.8);
    inked(g, polygon([-6, 2.4, -9, 5, -4, 2.4]), '#e0453a', 0.8);
    g.restore();
    // The roll, the paper's pale back outward.
    inked(g, rrect(25, -36, 15, 73, 7), linear(g, 25, 0, 40, 0, [[0, '#9fbbdc'], [0.35, '#eef4fb'], [1, '#7d9cc4']]), 1.6);
    inked(g, (() => { const e = new Path2D(); e.ellipse(32.5, -32, 7, 3, 0, 0, Math.PI * 2); return e; })(), '#dbe7f4', 1.2);
    g.strokeStyle = 'rgba(40,80,140,0.7)';
    g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(32.5, -32, 3.6, 1.5, 0, 0.3, Math.PI * 1.7); g.stroke();
    g.restore();
  },
};

// ---- Redacted Council Minutes --------------------------------------------------------------------

export const REDACTED_MINUTES: ItemArt = {
  art: ITEM_ART.REDACTED_COUNCIL_MINUTES,

  // Lying flat: a stapled stack of white pages striped with black bars, one short line left
  // clear, and a coffee ring at close zoom.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), px = p.B * k, h = 0.01 * k, zt = z + h;
    uBox(p, at, -0.064, -0.048, 0.064, 0.048, z, h, '#cfccc2', '#fcfbf7');
    const bar = p.col('#141414'), zb = zt + 0.0004 * k;
    const rows: readonly (readonly [number, number])[] = [[0.044, 0.036], [0.02, 0.03], [-0.004, 0.038], [-0.052, 0.024]];
    for (const [u, v1] of rows) flatQuad(p, at, zb, u - 0.0065, -0.038, u + 0.0065, v1, bar);
    uLine(p, at, -0.028, -0.038, zb, -0.028, -0.014, zb, p.col('#8a867c'), pw(p, k, 0.003));
    if (px >= 100) {
      const g = p.g as CanvasRenderingContext2D, [cx, cy] = at(-0.03, 0.028), r = 0.016 * k * p.S;
      g.beginPath();
      g.ellipse(p.X(cx, cy), p.Y(cx, cy, zb), r, r / 2, 0, 0.4, Math.PI * 2 - 0.2);
      g.strokeStyle = p.rgba('#7a4a22', 0.6);
      g.lineWidth = pw(p, k, 0.003);
      g.stroke();
    }
  },

  // A stapled page of minutes, every line under a thick black bar except one short one, and a
  // coffee ring.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 92, 30, 5);
    g.translate(49, 49);
    g.rotate(0.06);
    inked(g, rrect(-26, -39, 56, 82, 1), '#d8d4c8', 1.2);
    inked(g, rrect(-30, -43, 56, 82, 1), linear(g, -30, -43, 26, 39, [[0, '#ffffff'], [1, '#e9e6dc']]), 1.6);
    // The heading, left alone.
    g.fillStyle = 'rgba(70,62,52,0.6)';
    g.fillRect(-12, -35, 24, 2.4);
    g.fillRect(-7, -30.5, 14, 1.6);
    // The bars, and the one line nobody redacted.
    const rows: readonly (readonly [number, number])[] = [[-24, 46], [-16.5, 41], [-9, 46], [-1.5, 30], [6, 46], [21, 44], [28.5, 22]];
    g.fillStyle = '#141414';
    for (const [yy, w] of rows) g.fillRect(-25, yy, w, 5.2);
    g.fillStyle = 'rgba(70,62,52,0.72)';
    g.fillRect(-25, 14.6, 8, 1.8);
    g.fillRect(-15, 14.6, 6, 1.8);
    g.fillRect(-7, 14.6, 12, 1.8);
    // Staple.
    g.strokeStyle = '#8d949a';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-26, -36); g.lineTo(-19, -40); g.stroke();
    // The coffee ring.
    g.strokeStyle = 'rgba(125,75,30,0.5)';
    g.lineWidth = 2.6;
    g.beginPath(); g.arc(14, 25, 10.5, 0.5, Math.PI * 2 - 0.1); g.stroke();
    g.strokeStyle = 'rgba(125,75,30,0.22)';
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(14.5, 25.5, 8, 0, Math.PI * 2); g.stroke();
    g.restore();
  },
};

export const HALL_ITEMS: readonly ItemArt[] = [ZONING_ENVELOPE, FANFARE_SCORE, CORRIDOR_EASEMENT, REDACTED_MINUTES];
