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

  // Lying flat, cover up: navy boards around a cream block of pages, the sawn edge along the
  // spine side, and at close zoom the gold stave on the cover and the clerk's red stamp.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const z1 = z + 0.003 * k, z2 = z + 0.014 * k, z3 = z + 0.018 * k;
    backBox(p, at, -0.052, -0.04, 0.052, 0.034, z, z1, '#2a4382');
    backBox(p, at, -0.049, -0.037, 0.049, 0.034, z1, z2, '#e9dfc4', '#f7f0dc', [undefined, undefined, '#d8c49a']);
    backBox(p, at, -0.052, -0.04, 0.052, 0.034, z2, z3, '#2f4a8c', '#3656a0', [undefined, undefined, '#cdb88e']);
    // The raw sawn edge along the spine side.
    const rag: number[] = [-0.052, 0.027];
    for (let i = 0; i <= 10; i++) rag.push(-0.052 + i * 0.0104, i % 2 ? 0.038 : 0.031);
    rag.push(0.052, 0.027);
    backPoly(p, at, z3 + 0.0005, rag, p.col('#d8c49a'));
    if (p.B * k >= 72) {
      const w = Math.max(0.6, p.B * 0.0028 * k);
      for (const u of [-0.002, 0.005, 0.012]) backLine(p, at, u, -0.033, z3 + 0.0006, u, 0.03, z3 + 0.0006, p.col('#e2c26a'), w);
    }
    backPoly(p, at, z3 + 0.001, [-0.036, -0.03, -0.014, -0.03, -0.014, -0.004, -0.036, -0.004], p.rgba('#e8403c', 0.9));
    if (p.B * k >= 96) backPoly(p, at, z3 + 0.0012, [-0.032, -0.026, -0.018, -0.026, -0.018, -0.008, -0.032, -0.008], p.col('#2f4a8c'));
  },

  // One half of a navy hardback songbook, sawed down the spine: the cover's gold frame and stave
  // stop at the ragged cut, the pages show along its edges, sawdust lies below, and the clerk's
  // red stamp sits on the cover.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 54, 90, 36, 7);
    g.translate(52, 50);
    g.rotate(-0.1);
    g.translate(-52, -50);
    // The pages' edges and the back board, showing below and right of the cover.
    const block = new Path2D();
    block.moveTo(80, 10); block.lineTo(84.5, 14.5); block.lineTo(84.5, 90.5); block.lineTo(29, 90.5); block.lineTo(26.5, 86);
    block.lineTo(80, 86); block.closePath();
    fillStroke(g, block, '#ebe1c6', 1.3);
    if (px >= 60) {
      g.strokeStyle = 'rgba(150,135,100,0.6)';
      g.lineWidth = 0.5;
      for (const d of [1.4, 2.8]) {
        g.beginPath(); g.moveTo(80 + d, 11 + d); g.lineTo(80 + d, 86 + d); g.lineTo(28 + d, 86 + d); g.stroke();
      }
    }
    g.strokeStyle = '#1d2d5e';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(85, 15); g.lineTo(85, 90.5); g.lineTo(29.5, 90.5); g.stroke();
    // The front board.
    const cover = new Path2D();
    cover.moveTo(26, 10);
    cover.lineTo(78, 10);
    cover.quadraticCurveTo(80, 10, 80, 12);
    cover.lineTo(80, 84);
    cover.quadraticCurveTo(80, 86, 78, 86);
    cover.lineTo(27, 86);
    raggedEdge(cover, 25, 10, 86, false);
    cover.closePath();
    fillStroke(g, cover, linear(g, 26, 10, 80, 86, [[0, '#5276c4'], [0.5, '#2f4a8c'], [1, '#1d2d5e']]), 1.5);
    g.strokeStyle = 'rgba(170,198,245,0.6)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(30, 11.6); g.lineTo(77, 11.6); g.moveTo(78.4, 13); g.lineTo(78.4, 42); g.stroke();
    // Gold frame and stave, sawn through with the spine.
    g.save();
    g.clip(cover);
    g.strokeStyle = '#e2c26a';
    g.lineWidth = 1.5;
    g.strokeRect(14, 16.5, 59.5, 63);
    if (px >= 60) {
      g.lineWidth = 0.7;
      g.strokeRect(11, 19.5, 59.5, 57);
      for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(14, 33 + l * 2.2); g.lineTo(66, 33 + l * 2.2); g.stroke(); }
    } else {
      g.fillStyle = 'rgba(226,194,106,0.8)';
      g.fillRect(14, 32.5, 52, 9.6);
    }
    g.fillStyle = '#efd27e';
    for (const [nx, ny] of [[34, 39.6], [46, 35.2], [58, 37.4]]) {
      g.beginPath(); g.ellipse(nx, ny, 2.6, 1.9, -0.4, 0, Math.PI * 2); g.fill();
      g.fillRect(nx + 1.9, ny - 9, 1.1, 9);
    }
    g.restore();
    stamp(g, 53, 62, 32, 13, -0.2, 'rgba(236,64,58,0.95)');
    // The sawn edge: raw board and paper fibers, and threads from the binding.
    g.strokeStyle = '#dcc79c';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(25.6 + RAGGED[0], 10);
    raggedEdgeStroke(g, 25.6, 10, 86);
    g.stroke();
    if (px >= 60) {
      g.strokeStyle = '#f3ead2';
      g.lineWidth = 0.8;
      for (const [ty, dy] of [[26, -3], [48, 2.5], [70, -2]]) {
        g.beginPath(); g.moveTo(25, ty); g.quadraticCurveTo(20, ty + dy, 18, ty + dy * 0.3); g.stroke();
      }
    }
    g.restore();
    g.fillStyle = '#d6bd8a';
    for (const [sx, sy, r] of [[20, 88, 1.6], [25, 92, 1.2], [16, 92, 1], [12, 89, 0.8], [21, 95, 0.9]]) {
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
    const z0 = z - 0.006 * k, top = z + 0.048 * k;
    const shade = uprightShade(p, at, 0, 0, 0, 1);
    const outline: number[] = [-0.056, 0, z0, 0.056, 0, z0];
    for (let i = 0; i <= 10; i++) outline.push(0.056 - i * 0.0112, 0, top + (i % 2 ? 0.003 : -0.001) * k);
    backPoly3(p, at, outline, p.col('#5f6a7e'));
    const face: number[] = [-0.051, 0, z0 + 0.003 * k, 0.051, 0, z0 + 0.003 * k];
    for (let i = 0; i <= 10; i++) face.push(0.051 - i * 0.0102, 0, top - 0.003 * k + (i % 2 ? 0.003 : -0.001) * k);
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
    // The torn strip, still hanging on at the right end and curling up.
    const strip = new Path2D();
    strip.moveTo(24, -11);
    strip.bezierCurveTo(32, -12, 40, -13.5, 42.5, -21);
    strip.bezierCurveTo(44, -27, 39, -30, 36, -26.5);
    strip.bezierCurveTo(38.5, -26.5, 39.6, -23.5, 38.6, -20.5);
    strip.bezierCurveTo(36.5, -15.6, 31, -14.4, 24, -14);
    strip.closePath();
    fillStroke(g, strip, linear(g, 24, -30, 44, -11, [[0, '#ffffff'], [1, '#d3d9e2']]), 1.1);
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
