/* Trade items from the House: Half a Duet Songbook, Emptied Rent Envelope, Backyard Telescope
   and HOA Covenant Binder. */
import { ITEM_ART, INK, iconShadow, onBack, scribble, stamp, textLines, type ItemArt } from './item-model.ts';
import {
  backBox, backLine, backPoly, backPoly3, backRod, fillStroke, linear, nearer, roundRectPath, tapeStrip, uprightShade,
} from './items-homes-kit.ts';

// The cut down the spine: a ragged line from (x, y0) to (x, y1), deterministic.
const RAGGED = [0, 2.2, -1.1, 2.8, 0.4, -1.4, 2.4, -0.6, 1.8, -1.2, 2.6, 0.2, -0.9, 2];
function raggedEdge(path: Path2D, x: number, y0: number, y1: number, down: boolean): void {
  const n = RAGGED.length - 1;
  for (let i = 0; i <= n; i++) {
    const j = down ? i : n - i;
    path.lineTo(x + RAGGED[j], y0 + (y1 - y0) * j / n);
  }
}

export const HALF_A_DUET_SONGBOOK: ItemArt = {
  art: ITEM_ART.HALF_A_DUET_SONGBOOK,

  // Lying flat: the navy board, the half page with its staves, the sawn edge along one side and
  // at close zoom the clerk's red stamp.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const z1 = z + 0.006 * k, z2 = z + 0.012 * k;
    backBox(p, at, -0.05, -0.038, 0.05, 0.034, z, z1, '#2f4a8c', '#3a58a0');
    backBox(p, at, -0.045, -0.033, 0.045, 0.034, z1, z2, '#e9dfc4', '#f7f0dc');
    // The raw sawn edge along the spine side.
    const rag: number[] = [-0.05, 0.026];
    for (let i = 0; i <= 10; i++) rag.push(-0.05 + i * 0.01, i % 2 ? 0.038 : 0.031);
    rag.push(0.05, 0.026);
    backPoly(p, at, z2 + 0.0005, rag, p.col('#cdb88e'));
    if (p.B * k >= 72) {
      for (const u of [-0.03, -0.008, 0.014]) backPoly(p, at, z2 + 0.0008, [u, -0.029, u + 0.011, -0.029, u + 0.011, 0.027, u, 0.027], p.rgba('#3c3f5c', 0.4));
    }
    backPoly(p, at, z2 + 0.001, [0.022, -0.026, 0.042, -0.026, 0.042, 0.002, 0.022, 0.002], p.rgba('#c42428', 0.85));
    if (p.B * k >= 96) backPoly(p, at, z2 + 0.0012, [0.026, -0.022, 0.038, -0.022, 0.038, -0.002, 0.026, -0.002], p.col('#f7f0dc'));
  },

  // The right-hand half of an open songbook: a navy board, a page of staves sliced off at the
  // sawn spine, sawdust below the cut and the clerk's red stamp.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 54, 89, 36, 7);
    g.translate(52, 50);
    g.rotate(-0.1);
    g.translate(-52, -50);
    // The board's thickness, then the board.
    const side = new Path2D();
    side.moveTo(80, 10); side.lineTo(82.5, 13); side.lineTo(82.5, 89); side.lineTo(29.5, 89); side.lineTo(27, 86); side.lineTo(80, 86);
    side.closePath();
    fillStroke(g, side, '#17234a', 1.2);
    const board = new Path2D();
    board.moveTo(26, 10);
    board.lineTo(78, 10);
    board.quadraticCurveTo(80, 10, 80, 12);
    board.lineTo(80, 84);
    board.quadraticCurveTo(80, 86, 78, 86);
    board.lineTo(27, 86);
    raggedEdge(board, 25, 10, 86, false);
    board.closePath();
    fillStroke(g, board, linear(g, 26, 10, 80, 86, [[0, '#4a6bb5'], [0.5, '#2f4a8c'], [1, '#1d2d5e']]), 1.5);
    g.strokeStyle = 'rgba(160,190,240,0.55)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(30, 11.6); g.lineTo(77, 11.6); g.moveTo(78.4, 13); g.lineTo(78.4, 40); g.stroke();
    // Page block edges, then the top page.
    g.fillStyle = '#d8ccae';
    g.fillRect(30, 79, 46, 3.2);
    g.fillRect(73.4, 16, 2.8, 65);
    const page = new Path2D();
    page.moveTo(29, 14);
    page.lineTo(73, 14);
    page.lineTo(73, 79);
    page.lineTo(29, 79);
    raggedEdge(page, 28.5, 14, 79, false);
    page.closePath();
    fillStroke(g, page, linear(g, 30, 14, 74, 80, [[0, '#fffaf0'], [1, '#e8dcc0']]), 0.9, '#8f8266');
    // The sawn edge: raw board and paper fibers.
    g.strokeStyle = '#d9c49a';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(25 + RAGGED[0], 10);
    raggedEdgeStroke(g, 25.6, 10, 86);
    g.stroke();
    // Staves cut off at the spine, with notes.
    g.save();
    g.clip(page);
    for (let s = 0; s < 4; s++) {
      const y0 = 22 + s * 14.5;
      if (px >= 60) {
        g.strokeStyle = 'rgba(52,52,72,0.75)';
        g.lineWidth = 0.75;
        for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(24, y0 + l * 1.9); g.lineTo(71, y0 + l * 1.9); g.stroke(); }
        g.fillStyle = '#26243a';
        for (let n = 0; n < 4; n++) {
          const nx = 36 + n * 9 + (s % 2) * 3, ny = y0 + ((n * 3 + s * 2) % 5) * 1.9 - 0.4;
          g.beginPath(); g.ellipse(nx, ny, 1.9, 1.35, -0.4, 0, Math.PI * 2); g.fill();
          g.fillRect(nx + 1.4, ny - 7.5, 0.8, 7.5);
        }
      } else {
        g.fillStyle = 'rgba(52,52,80,0.4)';
        g.fillRect(24, y0 - 0.4, 47, 8.4);
      }
    }
    g.restore();
    stamp(g, 55, 69, 30, 12.5, -0.22, 'rgba(198,34,40,0.88)');
    // Threads from the binding, and sawdust below the cut.
    if (px >= 60) {
      g.strokeStyle = '#f3ead2';
      g.lineWidth = 0.8;
      for (const [ty, dy] of [[26, -3], [48, 2.5], [70, -2]]) {
        g.beginPath(); g.moveTo(26, ty); g.quadraticCurveTo(21, ty + dy, 19, ty + dy * 0.3); g.stroke();
      }
    }
    g.restore();
    g.fillStyle = '#d6bd8a';
    for (const [sx, sy, r] of [[20, 88, 1.6], [25, 91, 1.2], [16, 92, 1], [29, 93, 1.3], [12, 90, 0.8], [22, 94, 0.9]]) {
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
    }
  },
};

function raggedEdgeStroke(g: CanvasRenderingContext2D, x: number, y0: number, y1: number): void {
  const n = RAGGED.length - 1;
  for (let i = 0; i <= n; i++) g.lineTo(x + RAGGED[i], y0 + (y1 - y0) * i / n);
}

export const EMPTIED_RENT_ENVELOPE: ItemArt = {
  art: ITEM_ART.EMPTIED_RENT_ENVELOPE,

  // Standing up in the wool, torn open along the top: at close zoom the dark slit of its empty
  // mouth and the landlord's blue handwriting.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const z0 = z - 0.006 * k, top = z + 0.042 * k;
    const shade = uprightShade(p, at, 0, 0, 0, 1);
    const outline: number[] = [-0.052, 0, z0, 0.052, 0, z0];
    for (let i = 0; i <= 10; i++) outline.push(0.052 - i * 0.0104, 0, top + (i % 2 ? 0.003 : -0.001) * k);
    backPoly3(p, at, outline, p.col('#9aa3b2'));
    const face: number[] = [-0.049, 0, z0 + 0.002 * k, 0.049, 0, z0 + 0.002 * k];
    for (let i = 0; i <= 10; i++) face.push(0.049 - i * 0.0098, 0, top - 0.002 * k + (i % 2 ? 0.003 : -0.001) * k);
    backPoly3(p, at, face, p.col('#fbfaf6', shade + 0.08));
    if (p.B * k >= 72) {
      backLine(p, at, -0.045, 0, top - 0.004 * k, 0.045, 0, top - 0.004 * k, p.col('#4a5466'), Math.max(1, p.B * 0.005 * k));
      const g = p.g as CanvasRenderingContext2D;
      g.lineCap = 'round';
      const w = Math.max(0.8, p.B * 0.004 * k);
      for (let i = 0; i < 6; i++) {
        const u0 = -0.03 + i * 0.009, u1 = u0 + 0.009;
        backLine(p, at, u0, 0, z + (0.016 + (i % 2) * 0.006) * k, u1, 0, z + (0.016 + ((i + 1) % 2) * 0.006) * k, p.col('#2d55b8'), w);
      }
      g.lineCap = 'butt';
    }
  },

  // A white business envelope torn open along the top, gaping and empty, the torn strip curling
  // off beside it, and the landlord's handwriting across the front.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 82, 40, 7);
    g.translate(50, 56);
    g.rotate(-0.12);
    // The back panel, seen above the front where the mouth gapes.
    const back = new Path2D();
    back.moveTo(-39, -14);
    for (let i = 0; i <= 12; i++) back.lineTo(-39 + i * 6.5, -16.5 + (i % 2 ? -1.6 : 0.8));
    back.lineTo(39, 19); back.lineTo(-39, 19); back.closePath();
    fillStroke(g, back, linear(g, 0, -18, 0, 19, [[0, '#e8ecf2'], [1, '#c5ccd8']]), 1.3);
    // The empty inside.
    g.fillStyle = linear(g, 0, -16, 0, -6, [[0, '#46505f'], [1, '#6d7889']]);
    g.beginPath();
    g.moveTo(-37.5, -13.5); g.lineTo(37.5, -15.5); g.lineTo(37.5, -8); g.lineTo(-37.5, -8); g.closePath();
    g.fill();
    // The front, torn along its top.
    const front = new Path2D();
    front.moveTo(-40, 20);
    front.lineTo(40, 20);
    front.lineTo(40, -10);
    for (let i = 0; i <= 12; i++) front.lineTo(40 - i * (80 / 12), -10.5 + (i % 2 ? 1.8 : -0.6) + (i % 3 === 0 ? 0.9 : 0));
    front.closePath();
    fillStroke(g, front, linear(g, -40, -10, 40, 20, [[0, '#ffffff'], [0.6, '#f1f3f6'], [1, '#d9dee6']]), 1.5);
    // A shadow inside the lip.
    g.strokeStyle = 'rgba(120,130,150,0.5)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-38, -7.5); g.lineTo(38, -8.5); g.stroke();
    // The landlord's handwriting.
    scribble(g, -27, 1, 46, '#2d55b8', 1.9, 3.4);
    scribble(g, -27, 10.5, 28, '#2d55b8', 1.9, 3.4);
    if (px >= 60) {
      g.strokeStyle = '#2d55b8';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-28, 15.5); g.quadraticCurveTo(0, 13.5, 24, 15); g.stroke();
    }
    // The torn strip, curling away above the right end.
    const strip = new Path2D();
    strip.moveTo(6, -21);
    strip.bezierCurveTo(18, -25, 30, -24, 38, -29);
    strip.bezierCurveTo(44, -33, 42, -40, 36, -38);
    strip.bezierCurveTo(39, -36, 38, -32, 34, -31.5);
    strip.bezierCurveTo(27, -28.5, 17, -29, 6.5, -24.5);
    strip.closePath();
    fillStroke(g, strip, linear(g, 6, -38, 40, -21, [[0, '#ffffff'], [1, '#d3d9e2']]), 1.1);
    g.restore();
  },
};

export const BACKYARD_TELESCOPE: ItemArt = {
  art: ITEM_ART.BACKYARD_TELESCOPE,

  // Lying along the back, longer than the sheep, its tripod folded beside it: a white tube with a
  // navy dew shield forward and the focuser behind, and at close zoom the taped letter.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const r = 0.016 * k, zc = z + r + 0.004 * k;
    const legsNear = nearer(p, at, 0, 0.024, 0, 0);
    const legs = () => {
      backRod(p, at, -0.06, 0.024, 0.055, 0.024, z + 0.006 * k, 0.0055 * k, '#4c5260');
      backRod(p, at, -0.055, 0.03, 0.05, 0.03, z + 0.004 * k, 0.0045 * k, '#5a606e');
    };
    const tube = [
      () => backRod(p, at, -0.088, 0, -0.07, 0, zc, 0.009 * k, '#22325f', 0.5),
      () => backRod(p, at, -0.068, 0, 0.05, 0, zc, r, '#f4f6f9', 0.62),
      () => backRod(p, at, 0.052, 0, 0.088, 0, zc, 0.0195 * k, '#2e4a8e', 0.5),
    ];
    if (!nearer(p, at, 0.07, 0, 0, 0)) tube.reverse();
    if (!legsNear) legs();
    for (const part of tube) part();
    if (p.B * k >= 72) {
      backPoly(p, at, zc + r * 0.95, [-0.034, -0.011, -0.006, -0.011, -0.006, 0.011, -0.034, 0.011], p.col('#f6efdc'));
      backPoly(p, at, zc + r * 0.96, [-0.032, -0.008, -0.024, -0.008, -0.024, 0.008, -0.032, 0.008], p.rgba('#c43a32', 0.8));
    }
    if (legsNear) legs();
  },

  // A white refractor on its tripod, level with a neighbor's window rather than the sky, the
  // homeowners' association's warning letter taped to the barrel.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 91, 32, 6);
    // Tripod legs, the far one first.
    const leg = (x1: number, y1: number, w: number, c: string) => {
      g.strokeStyle = INK; g.lineWidth = w + 2; g.beginPath(); g.moveTo(52, 52); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(52, 52); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = 'rgba(200,210,228,0.7)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(51, 54); g.lineTo(x1 - 1, y1 - 1); g.stroke();
    };
    leg(54, 92, 3.2, '#3d424e');
    leg(28, 90, 3.6, '#555b69');
    leg(78, 88, 3.6, '#4b515e');
    // The spreader tray between the legs.
    g.strokeStyle = '#6b7280'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(40, 71); g.lineTo(53, 74); g.lineTo(65, 70); g.stroke();
    // Mount head.
    fillStroke(g, roundRectPath(45, 45, 14, 10, 2), linear(g, 45, 45, 59, 55, [[0, '#6c7382'], [1, '#2f333d']]), 1.2);
    g.translate(52, 37);
    g.rotate(0.07);
    // Finder scope on its brackets.
    g.fillStyle = '#2a3250';
    g.fillRect(-11, -11, 2, 4); g.fillRect(-1, -11, 2, 4);
    fillStroke(g, roundRectPath(-16, -15.5, 21, 5.5, 2.5), linear(g, 0, -15.5, 0, -10, [[0, '#ffffff'], [1, '#b8c1cf']]), 1.1);
    // Focuser and eyepiece.
    fillStroke(g, roundRectPath(-46, -3.5, 9, 7, 1.5), '#1f2533', 1.1);
    fillStroke(g, roundRectPath(-39, -5, 9, 10, 1.5), linear(g, 0, -5, 0, 5, [[0, '#4f6db5'], [1, '#1d2b5a']]), 1.2);
    // The tube.
    fillStroke(g, roundRectPath(-31, -7, 56, 14, 2), linear(g, 0, -7, 0, 7, [[0, '#ffffff'], [0.45, '#eef1f5'], [1, '#a9b3c3']]), 1.5);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(-28, -5.4, 50, 1.4);
    // Tube rings over the mount.
    g.fillStyle = '#2a3a70';
    g.fillRect(-9, -7.5, 3, 15); g.fillRect(5, -7.5, 3, 15);
    // Dew shield and lens.
    fillStroke(g, roundRectPath(24, -9, 16, 18, 2), linear(g, 0, -9, 0, 9, [[0, '#5a7cc8'], [0.5, '#2e4a8e'], [1, '#1a2850']]), 1.5);
    g.strokeStyle = 'rgba(170,195,245,0.8)';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(26, -7.4); g.lineTo(38, -7.4); g.stroke();
    g.fillStyle = linear(g, 0, -8, 0, 8, [[0, '#7fa6d8'], [1, '#14203f']]);
    g.beginPath(); g.ellipse(40, 0, 2.6, 8, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
    // The warning letter and its tape.
    g.save();
    g.translate(-17, 1);
    g.rotate(-0.12);
    g.fillStyle = 'rgba(30,20,10,0.2)';
    g.fillRect(-9, -9, 20, 21);
    fillStroke(g, roundRectPath(-10, -11, 20, 21, 0.6), linear(g, -10, -11, 10, 10, [[0, '#fffaf0'], [1, '#e6dac0']]), 0.9, '#8f8266');
    g.fillStyle = '#c43a32';
    g.fillRect(-7.5, -8.5, 9, 2.6);
    if (px >= 60) textLines(g, -7.5, -2.5, 15, 4, 3, 'rgba(70,60,50,0.6)', 1, 3);
    tapeStrip(g, -9.5, -1, 4.2, 13, 0.05);
    tapeStrip(g, 9.5, -1, 4.2, 13, -0.05);
    g.restore();
    g.restore();
  },
};

const TABS = ['#e5493a', '#f39c1f', '#f4d03f', '#5cc46a', '#3d9be0', '#9b5fc0', '#ff78ad', '#26c2a5', '#e8772a', '#6fb7ef', '#d33d50', '#c6e05a'];

export const HOA_COVENANT_BINDER: ItemArt = {
  art: ITEM_ART.HOA_COVENANT_BINDER,

  // Lying flat, fat as a brick: forest-green covers around a deep block of pages, and a fringe of
  // colored tabs along the open side.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const h = 0.032 * k;
    const tabsNear = nearer(p, at, 0, 0.04, 0, 0);
    const tabs = () => {
      for (let i = 0; i < 8; i++) {
        const u = -0.042 + i * 0.011, zt = z + (0.007 + (i % 4) * 0.005) * k;
        backBox(p, at, u, 0.03, u + 0.008, 0.043 + (i % 3) * 0.002, zt, zt + 0.0025 * k, TABS[i]);
      }
    };
    if (!tabsNear) tabs();
    backBox(p, at, -0.05, -0.036, 0.05, 0.036, z, z + 0.004 * k, '#2c6b38');
    backBox(p, at, -0.046, -0.031, 0.046, 0.033, z + 0.004 * k, z + h - 0.004 * k, '#efe7d0', '#f7f1e0');
    backBox(p, at, -0.05, -0.036, 0.05, -0.029, z, z + h, '#357a42');
    backBox(p, at, -0.05, -0.036, 0.05, 0.036, z + h - 0.004 * k, z + h, '#2f7340', '#3a8a4b');
    if (p.B * k >= 72) backPoly(p, at, z + h + 0.0005 * k, [-0.022, -0.016, 0.022, -0.016, 0.022, 0.016, -0.022, 0.016], p.col('#e9efe4'));
    if (tabsNear) tabs();
  },

  // A fat forest-green three-ring binder, too full to close flat, with a fan of colored tabs.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 90, 36, 7);
    g.translate(50, 50);
    g.rotate(-0.06);
    g.translate(-50, -50);
    // Tabs, fanned out from behind the front cover.
    for (let i = 0; i < 12; i++) {
      const ty = 27 + i * 4.9, a = -0.32 + i * 0.058, len = 9 + (i % 3) * 2.2;
      g.save();
      g.translate(76, ty);
      g.rotate(a);
      fillStroke(g, roundRectPath(0, -2.2, len, 4.4, 1.2), TABS[i], 0.8);
      g.restore();
    }
    // Spine, lit from the left.
    const spine = new Path2D();
    spine.moveTo(18, 16); spine.lineTo(33, 25); spine.lineTo(33, 89); spine.lineTo(18, 80); spine.closePath();
    fillStroke(g, spine, linear(g, 18, 0, 33, 0, [[0, '#5aa865'], [1, '#2f7a3d']]), 1.5);
    g.fillStyle = '#e8eedf';
    g.beginPath(); g.moveTo(21, 34); g.lineTo(30, 39.5); g.lineTo(30, 57); g.lineTo(21, 51.5); g.closePath(); g.fill();
    g.strokeStyle = '#1d4a26'; g.lineWidth = 1.2;
    g.beginPath(); g.ellipse(25.5, 72, 3, 4, 0.5, 0, Math.PI * 2); g.stroke();
    // Top: the back cover's edge, the pages and the rings.
    const topFace = new Path2D();
    topFace.moveTo(18, 16); topFace.lineTo(64, 16); topFace.lineTo(79, 25); topFace.lineTo(33, 25); topFace.closePath();
    fillStroke(g, topFace, '#3f8b4b', 1.3);
    const pages = new Path2D();
    pages.moveTo(22, 17.6); pages.lineTo(63, 17.6); pages.lineTo(75, 24.2); pages.lineTo(34, 24.2); pages.closePath();
    fillStroke(g, pages, '#f5eedb', 0.6, '#a99c7e');
    if (px >= 60) {
      g.strokeStyle = 'rgba(140,128,100,0.55)';
      g.lineWidth = 0.5;
      for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(22 + i * 3, 17.6 + i * 1.65); g.lineTo(63 + i * 3, 17.6 + i * 1.65); g.stroke(); }
      g.strokeStyle = '#c9ced6';
      g.lineWidth = 1.3;
      for (const [rx, ry] of [[27, 18.6], [29.5, 20.2], [32, 21.8]]) { g.beginPath(); g.arc(rx, ry, 2.6, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
    }
    // Front cover, bowed by the pages.
    const front = new Path2D();
    front.moveTo(33, 25); front.lineTo(79, 25); front.quadraticCurveTo(81.5, 57, 79, 89); front.lineTo(33, 89); front.closePath();
    fillStroke(g, front, linear(g, 33, 25, 80, 89, [[0, '#44934f'], [0.55, '#2c6b38'], [1, '#1b4a24']]), 1.6);
    g.strokeStyle = 'rgba(190,235,190,0.5)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(35, 26.8); g.lineTo(77.5, 26.8); g.stroke();
    // Cover insert: a house pictogram above a title bar.
    fillStroke(g, roundRectPath(42, 36, 29, 27, 1.5), '#eef2e8', 1, '#1d4a26');
    g.fillStyle = '#2c6b38';
    g.beginPath(); g.moveTo(56.5, 40); g.lineTo(64, 47); g.lineTo(62, 47); g.lineTo(62, 55); g.lineTo(51, 55); g.lineTo(51, 47); g.lineTo(49, 47); g.closePath(); g.fill();
    g.fillStyle = '#eef2e8';
    g.fillRect(55.2, 50, 2.6, 5);
    if (px >= 60) textLines(g, 45, 59, 23, 1, 3, 'rgba(40,70,45,0.7)', 1.6, 2);
    g.restore();
  },
};
