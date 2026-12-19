/* Trade items from the Police Station: the Evidence Cash Bag, the Sheep Witness Statement, the
   Filed Lights Complaint and the Interrogation Room Cassette. */
import { INK, ITEM_ART, flatQuad, iconShadow, onBack, scribble, stamp, type ItemArt } from './item-model.ts';
import { FINE, FLAT, backDot, bars, glow, inked, polygon, ramp, rounded, sheen, sketch, star } from './items-services-kit.ts';

// A big clear evidence bag, its red seal strip and custody panel, and at the bottom the whole of
// the "large amount": one raffle ticket and one mint.
export const EVIDENCE_CASH_BAG: ItemArt = {
  art: ITEM_ART.EVIDENCE_CASH_BAG,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * FLAT, at = onBack(x, y, angle, k), dz = 0.003 * k;
    flatQuad(p, at, z, -0.054, -0.038, 0.052, 0.038, p.col('#5d7484'));
    flatQuad(p, at, z + dz, -0.051, -0.035, 0.049, 0.035, p.col('#c3d6e2'));
    flatQuad(p, at, z + dz * 1.5, -0.046, -0.03, 0.02, -0.018, p.rgba('#ffffff', 0.6));
    flatQuad(p, at, z + dz * 2, 0.034, -0.035, 0.049, 0.035, p.col('#c42f2b'));
    flatQuad(p, at, z + dz * 2, -0.006, -0.024, 0.027, 0.024, p.col('#f6f4ee'));
    flatQuad(p, at, z + dz * 2.5, 0.019, -0.024, 0.027, 0.024, p.col('#cf4a44'));
    if (p.B * k >= FINE) {
      for (const u of [0.002, 0.011]) flatQuad(p, at, z + dz * 2.5, u, -0.02, u + 0.004, 0.018, p.col('#d98680'));
    }
    flatQuad(p, at, z + dz * 2.5, -0.045, -0.024, -0.029, -0.008, p.col('#d8353a'));
    backDot(p, at, -0.036, 0.014, z + dz * 2.5, 0.0085, k, p.col('#ffffff'));
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 90, 27, 6);
    g.translate(50, 49);
    g.rotate(-0.1);
    const bag = new Path2D();
    bag.moveTo(-26, -37);
    bag.lineTo(26, -37);
    bag.bezierCurveTo(27, -10, 29, 20, 26, 34);
    bag.quadraticCurveTo(24, 40, 14, 39);
    bag.lineTo(-15, 40);
    bag.quadraticCurveTo(-27, 40, -27, 31);
    bag.bezierCurveTo(-29, 14, -27, -12, -26, -37);
    bag.closePath();
    g.fillStyle = ramp(g, -26, -37, 26, 40, 'rgba(228,242,253,0.78)', 'rgba(186,216,240,0.66)', 'rgba(132,174,210,0.74)');
    g.fill(bag);
    g.strokeStyle = INK;
    g.lineWidth = 1.6;
    g.stroke(bag);
    g.save();
    g.clip(bag);
    g.strokeStyle = 'rgba(238,246,252,0.85)';
    g.lineWidth = 2.6;
    g.stroke(bag);
    g.restore();
    // Creases in the plastic, and its shine.
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(-21, 9); g.quadraticCurveTo(-9, 15, -19, 26); g.stroke();
    g.beginPath(); g.moveTo(19, -2); g.quadraticCurveTo(11, 11, 22, 23); g.stroke();
    sheen(g, bag, -34, -30, 26, 26, 0.32);
    // The red seal strip, its ridges, and the tear line under it.
    const strip = rounded(-26, -37, 52, 10, 1);
    g.fillStyle = ramp(g, 0, -37, 0, -27, '#e64c42', '#b4211c');
    g.fill(strip);
    if (px >= 56) {
      g.fillStyle = 'rgba(255,215,205,0.45)';
      for (let x = -23; x < 24; x += 4) g.fillRect(x, -35.5, 1.2, 7);
    }
    g.strokeStyle = INK;
    g.lineWidth = 1.2;
    g.stroke(strip);
    g.setLineDash([2, 2]);
    g.strokeStyle = 'rgba(160,30,30,0.7)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-25, -24); g.lineTo(25, -24); g.stroke();
    g.setLineDash([]);
    // The custody panel, printed in red, the officer's entry in blue.
    const panel = rounded(-19, -20, 38, 25, 1.5);
    g.fillStyle = 'rgba(250,249,244,0.96)';
    g.fill(panel);
    g.fillStyle = 'rgba(178,38,38,0.88)';
    g.fillRect(-19, -20, 38, 5);
    g.fillStyle = 'rgba(178,38,38,0.7)';
    for (const y of [-9, -2.5, 3]) { g.fillRect(-16, y - 0.7, 7, 1.4); g.fillRect(-7, y + 0.8, 23, 0.7); }
    g.strokeStyle = 'rgba(178,38,38,0.85)';
    g.lineWidth = 1;
    g.stroke(panel);
    if (px >= 56) {
      scribble(g, -6, -9.5, 19, '#2d3b6b', 1.1, 2);
      scribble(g, -6, -3, 13, '#2d3b6b', 1.1, 2);
    }
    // The contents: a raffle ticket and a breath mint.
    g.save();
    g.translate(-10, 31);
    g.rotate(-0.3);
    const ticket = polygon([-9, -4.5, 9, -4.5, 9, -1.5, 7.5, 0, 9, 1.5, 9, 4.5, -9, 4.5, -9, 1.5, -7.5, 0, -9, -1.5]);
    inked(g, ticket, ramp(g, -9, -4, 9, 4, '#f4604f', '#c4282b'), 1.1);
    g.fillStyle = 'rgba(255,232,222,0.75)';
    g.fillRect(-5.5, -1.6, 6, 3.2);
    g.setLineDash([1.2, 1.2]);
    g.strokeStyle = 'rgba(255,230,220,0.85)';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(3.5, -4); g.lineTo(3.5, 4); g.stroke();
    g.setLineDash([]);
    g.restore();
    const mint = new Path2D();
    mint.arc(9, 33, 4.8, 0, Math.PI * 2);
    const mg = g.createRadialGradient(7.4, 31.4, 0.5, 9, 33, 5);
    mg.addColorStop(0, '#ffffff');
    mg.addColorStop(1, '#d6dce0');
    inked(g, mint, mg, 1);
    g.restore();
  },
};

// A gray-blue statement form in a clear sleeve: the badge on its header, a transcript box left
// blank, the officer's two words, CLOSED, and a hoofprint on the signature line.
export const SHEEP_WITNESS_STATEMENT: ItemArt = {
  art: ITEM_ART.SHEEP_WITNESS_STATEMENT,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * FLAT, at = onBack(x, y, angle, k), dz = 0.003 * k;
    flatQuad(p, at, z, -0.053, -0.039, 0.053, 0.039, p.col('#e4edf4'));
    flatQuad(p, at, z + dz, -0.049, -0.032, 0.049, 0.035, p.col('#9fb4c7'));
    flatQuad(p, at, z + dz * 2, 0.031, -0.032, 0.049, 0.035, p.col('#2b3f74'));
    flatQuad(p, at, z + dz * 2, -0.026, -0.025, 0.022, 0.028, p.col('#f6f9fc'));
    if (p.B * k >= FINE) {
      backDot(p, at, 0.04, -0.021, z + dz * 3, 0.007, k, p.col('#e7c15a'));
      backDot(p, at, -0.038, -0.017, z + dz * 3, 0.0052, k, p.col('#5a3f2b'));
      backDot(p, at, -0.038, -0.006, z + dz * 3, 0.0052, k, p.col('#5a3f2b'));
      flatQuad(p, at, z + dz * 3, -0.043, 0.008, -0.033, 0.026, p.col('#cf4a45'));
      flatQuad(p, at, z + dz * 3, -0.049, -0.039, -0.04, 0.039, p.rgba('#ffffff', 0.45));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 91, 30, 5);
    g.translate(50, 48);
    g.rotate(0.08);
    const sleeve = rounded(-31, -42, 62, 84, 2);
    g.fillStyle = 'rgba(214,226,236,0.35)';
    g.fill(sleeve);
    const page = rounded(-25, -39, 53, 78, 1);
    g.fillStyle = ramp(g, -25, -39, 28, 39, '#e1e9f0', '#bccbd9', '#9cb0c3');
    g.fill(page);
    // Header: the badge and the department's name in bars.
    g.fillStyle = ramp(g, 0, -39, 0, -26, '#3b5490', '#23356a');
    g.fillRect(-25, -39, 53, 13);
    inked(g, star(-15.5, -32.5, 5.4, 2.6, 6), ramp(g, -20, -38, -11, -27, '#ffe08a', '#c9961e'), 0.8, '#6b4c12');
    bars(g, -6, -35, 30, 2, 4.6, 'rgba(236,241,250,0.85)', 1.7);
    // The questions, then the transcript box, left blank.
    g.fillStyle = 'rgba(45,62,92,0.62)';
    for (const y of [-20, -14]) { g.fillRect(-21, y - 0.8, 8, 1.6); g.fillRect(-11, y + 0.6, 35, 0.7); }
    const box = rounded(-21, -8, 46, 28, 1);
    g.fillStyle = '#f8fafc';
    g.fill(box);
    g.strokeStyle = 'rgba(58,78,108,0.75)';
    g.lineWidth = 0.9;
    g.stroke(box);
    if (px >= 56) {
      g.fillStyle = 'rgba(110,135,165,0.22)';
      for (const y of [-1, 5, 11]) g.fillRect(-18, y, 40, 0.7);
    }
    // "Credible, cooperative," closed, and signed with a hoof.
    if (px >= 56) scribble(g, -20, 25.5, 24, '#2d3b6b', 1.1, 2.2);
    stamp(g, 14, 27, 19, 8.5, -0.22, 'rgba(196,40,40,0.82)');
    g.fillStyle = 'rgba(58,78,108,0.6)';
    g.fillRect(-21, 35.5, 22, 0.8);
    g.fillStyle = 'rgba(86,60,40,0.88)';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(-11 + side * 2.5, 31.5, 2.1, 3.6, side * 0.18, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(70,85,105,0.6)';
    g.lineWidth = 0.8;
    g.stroke(page);
    // The sleeve over it: shine, rim and the punched strip.
    sheen(g, sleeve, -46, -46, 22, 22, 0.3);
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.stroke(sleeve);
    g.save();
    g.clip(sleeve);
    g.strokeStyle = 'rgba(235,244,252,0.8)';
    g.lineWidth = 2.2;
    g.stroke(sleeve);
    g.restore();
    g.fillStyle = 'rgba(232,240,248,0.5)';
    g.fillRect(-31, -42, 5, 84);
    for (const y of [-26, 0, 26]) {
      g.beginPath();
      g.arc(-28.5, y, 1.8, 0, Math.PI * 2);
      g.fillStyle = '#1d2633';
      g.fill();
      g.strokeStyle = 'rgba(235,244,252,0.8)';
      g.lineWidth = 0.7;
      g.stroke();
    }
    g.restore();
  },
};

// A pink carbon copy on its yellow and white copies: a pencil sketch of a roof with three lights
// above it, the altitude box, and the dispatcher's stamp.
export const FILED_LIGHTS_COMPLAINT: ItemArt = {
  art: ITEM_ART.FILED_LIGHTS_COMPLAINT,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * FLAT, at = onBack(x, y, angle, k), dz = 0.003 * k;
    flatQuad(p, at, z, -0.054, -0.04, 0.038, 0.03, p.col('#ebe6da'));
    flatQuad(p, at, z + dz, -0.051, -0.037, 0.041, 0.033, p.col('#f0d258'));
    flatQuad(p, at, z + dz * 2, -0.048, -0.034, 0.044, 0.036, p.col('#ee9bbd'));
    flatQuad(p, at, z + dz * 3, -0.04, -0.028, 0.016, 0.012, p.col('#fbe4ee'));
    if (p.B * k >= 96) {
      const [r0x, r0y] = at(-0.032, -0.02), [r1x, r1y] = at(-0.018, -0.008), [r2x, r2y] = at(-0.032, 0.004);
      p.strokePoly([r0x, r0y, z + dz * 3.5, r1x, r1y, z + dz * 3.5, r2x, r2y, z + dz * 3.5], p.col('#6a6470'), Math.max(1, p.B * 0.003 * k), false);
      flatQuad(p, at, z + dz * 3.5, 0.024, -0.026, 0.038, 0.004, p.col('#8f2e5a'));
    }
    for (const [u, v] of [[-0.002, -0.02], [0.004, -0.008], [-0.002, 0.004]] as const) {
      if (p.night) backDot(p, at, u, v, z + dz * 3.5, 0.017, k, 'rgba(255,229,138,0.4)');
      backDot(p, at, u, v, z + dz * 4, 0.0055, k, p.night ? p.lit('#fff3b0') : p.col('#f2c230'));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 84, 36, 6);
    g.translate(47, 49);
    g.rotate(-0.12);
    for (const [o, c0, c1] of [[7, '#f3f0e8', '#cdc7b8'], [3.5, '#f9e47c', '#d9bb42']] as const) {
      inked(g, rounded(-36 + o, -27 + o, 72, 54, 1.5), ramp(g, -36, -27, 36, 27, c0, c1), 1.2);
    }
    inked(g, rounded(-36, -27, 72, 54, 1.5), ramp(g, -36, -27, 36, 27, '#fcc8db', '#ef9fbf', '#d97aa3'), 1.5);
    const ink = 'rgba(128,30,70,0.72)';
    bars(g, -32, -22, 34, 1, 5, ink, 2.3);
    g.setLineDash([1.6, 1.6]);
    g.strokeStyle = ink;
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(-36, -17.5); g.lineTo(36, -17.5); g.stroke();
    g.setLineDash([]);
    // The sketch: a roof in pencil, three lights above it.
    const box = rounded(-32, -13, 36, 35, 1);
    g.fillStyle = 'rgba(255,241,247,0.92)';
    g.fill(box);
    g.strokeStyle = ink;
    g.lineWidth = 0.9;
    g.stroke(box);
    const pencil = '#5f5a66';
    sketch(g, [-28, 19, -28, 9, -14, 0, 0, 9, 0, 19], pencil, 1.3);
    sketch(g, [-27.5, 9.6, -14.2, 0.8, -0.6, 9.8], 'rgba(95,90,102,0.45)', 0.8);
    sketch(g, [-6, 4.5, -6, -0.5, -3.2, -0.5, -3.2, 6.2], pencil, 1.1);
    if (px >= 56) sketch(g, [-17.5, 19, -17.5, 12, -11.5, 12, -11.5, 19], pencil, 0.9);
    for (const [lx, ly] of [[-24, -6.5], [-14, -9], [-4.5, -6]] as const) glow(g, lx, ly, 5.2, '#fff6b8', 'rgba(255,212,84,0.5)');
    // The other boxes: altitude (a pencil line), and the dispatcher's code stamp.
    g.fillStyle = ink;
    for (const y of [-11, -4.5]) { g.fillRect(8, y, 10, 1.5); g.fillRect(19.5, y + 1, 12, 0.7); }
    g.strokeStyle = ink;
    g.lineWidth = 0.9;
    g.strokeRect(8, 2, 24, 9);
    if (px >= 56) scribble(g, 10.5, 7.5, 18, '#4f4a5a', 1, 1.6);
    stamp(g, 20, 19, 22, 9, 0.2, 'rgba(72,60,176,0.78)');
    g.restore();
  },
};

// A black cassette with a light rim: the label's bars, the reels in the window, and a tartan
// sticker on the corner.
export const INTERROGATION_ROOM_CASSETTE: ItemArt = {
  art: ITEM_ART.INTERROGATION_ROOM_CASSETTE,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * FLAT, at = onBack(x, y, angle, k), dz = 0.003 * k;
    flatQuad(p, at, z, -0.05, -0.033, 0.05, 0.033, p.col('#a4acb7'));
    flatQuad(p, at, z + dz, -0.047, -0.03, 0.047, 0.03, p.col('#26262c'));
    flatQuad(p, at, z + dz * 2, -0.038, -0.024, 0.038, 0.01, p.col('#efe8d6'));
    flatQuad(p, at, z + dz * 2.5, -0.024, -0.013, 0.024, 0.003, p.col('#19181c'));
    backDot(p, at, -0.012, -0.005, z + dz * 3, 0.006, k, p.col('#f4f1ea'));
    backDot(p, at, 0.012, -0.005, z + dz * 3, 0.006, k, p.col('#f4f1ea'));
    if (p.B * k >= FINE) {
      flatQuad(p, at, z + dz * 3, 0.026, 0.0, 0.038, 0.014, p.col('#b8322e'));
      flatQuad(p, at, z + dz * 3.5, 0.0298, 0.0, 0.0342, 0.014, p.col('#2f6a3c'));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 80, 36, 6);
    g.translate(50, 50);
    g.rotate(-0.16);
    const body = rounded(-38, -25, 76, 50, 4);
    inked(g, body, ramp(g, -38, -25, 38, 25, '#4a4b53', '#26272c', '#131316'), 1.6);
    g.strokeStyle = 'rgba(176,184,196,0.8)';
    g.lineWidth = 1.2;
    g.stroke(rounded(-36.6, -23.6, 73.2, 47.2, 3));
    // The label: a colored band, a line of bars, and the window with its two reels.
    inked(g, rounded(-32, -20, 64, 30, 2), ramp(g, -32, -20, 32, 10, '#f6f2e6', '#d9d1bf'), 0.9);
    g.fillStyle = '#8fb8cf';
    g.fillRect(-32, -20, 64, 5);
    bars(g, -27, -10.5, 40, 1, 4, 'rgba(60,50,45,0.6)', 1.6);
    const win = rounded(-21, -6, 42, 13, 3);
    g.fillStyle = '#1b1a1f';
    g.fill(win);
    g.save();
    g.clip(win);
    g.fillStyle = '#5a3a24';
    g.beginPath(); g.arc(-11, 0.5, 8.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(11, 0.5, 5.2, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(176,184,196,0.7)';
    g.lineWidth = 0.8;
    g.stroke(win);
    for (const cx of [-11, 11]) {
      g.beginPath();
      g.arc(cx, 0.5, 4, 0, Math.PI * 2);
      g.fillStyle = '#f1eee6';
      g.fill();
      g.fillStyle = '#1b1a1f';
      g.beginPath();
      g.arc(cx, 0.5, 2.2, 0, Math.PI * 2);
      g.fill();
      if (px >= 56) {
        g.fillStyle = '#f1eee6';
        for (let i = 0; i < 6; i++) {
          const t = (i * Math.PI) / 3;
          g.fillRect(cx + Math.cos(t) * 1.6 - 0.45, 0.5 + Math.sin(t) * 1.6 - 0.45, 0.9, 0.9);
        }
      }
    }
    // The lower edge, its tape openings and the screws.
    const lip = polygon([-23, 25, -19, 14, 19, 14, 23, 25]);
    g.fillStyle = '#2e2f35';
    g.fill(lip);
    g.strokeStyle = 'rgba(176,184,196,0.65)';
    g.lineWidth = 0.9;
    g.stroke(lip);
    g.fillStyle = '#0e0e10';
    for (const cx of [-10, 10]) { g.beginPath(); g.arc(cx, 19.5, 2.1, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#8d939d';
    for (const [sx, sy] of [[-34, -21.5], [34, -21.5], [-34, 21.5], [34, 21.5], [0, 22.5]] as const) {
      g.beginPath(); g.arc(sx, sy, 1.4, 0, Math.PI * 2); g.fill();
    }
    // The tartan sticker.
    g.save();
    g.translate(25, 11);
    g.rotate(0.32);
    const tag = rounded(-7, -7, 14, 14, 1.5);
    g.fillStyle = '#b8302c';
    g.fill(tag);
    g.save();
    g.clip(tag);
    g.fillStyle = 'rgba(28,78,48,0.78)';
    for (const o of [-4, 2]) { g.fillRect(o, -7, 3, 14); g.fillRect(-7, o, 14, 3); }
    if (px >= 56) {
      g.fillStyle = 'rgba(250,214,90,0.85)';
      g.fillRect(-0.4, -7, 0.8, 14);
      g.fillRect(-7, -0.4, 14, 0.8);
    }
    g.restore();
    g.strokeStyle = '#f3ead8';
    g.lineWidth = 1;
    g.stroke(tag);
    g.restore();
    g.restore();
  },
};
