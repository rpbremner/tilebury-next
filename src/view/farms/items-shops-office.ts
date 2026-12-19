/* The Office Tower's items: the office drum machine, the stock certificates, the grazing
   non-compete, the lunar acreage deed and the cracked laptop. */
import { ITEM_ART, iconShadow, scribble, textLines, type ItemArt } from './item-model.ts';
import { Back, lin, outline, polyPath, rad, shape } from './items-shops-kit.ts';

type Pt = readonly [number, number];

// A point on the parallelogram O + s U + t V.
function on(O: Pt, U: Pt, V: Pt, s: number, t: number): [number, number] {
  return [O[0] + U[0] * s + V[0] * t, O[1] + U[1] * s + V[1] * t];
}

// A slab seen from above and in front: its top O, O + U, O + U + V, O + V, and the two near sides
// T deep below the edges at O to O + V and O + V to O + U + V. Returns the top's path.
function slab(g: CanvasRenderingContext2D, O: Pt, U: Pt, V: Pt, T: number, top: string | CanvasGradient, left: string, front: string, w = 1.5): Path2D {
  const a = on(O, U, V, 0, 0), b = on(O, U, V, 1, 0), c = on(O, U, V, 1, 1), d = on(O, U, V, 0, 1);
  g.fillStyle = left;
  g.fill(polyPath([a[0], a[1], d[0], d[1], d[0], d[1] + T, a[0], a[1] + T]));
  g.fillStyle = front;
  g.fill(polyPath([d[0], d[1], c[0], c[1], c[0], c[1] + T, d[0], d[1] + T]));
  const topPath = polyPath([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]);
  g.fillStyle = top;
  g.fill(topPath);
  outline(g, polyPath([a[0], a[1], b[0], b[1], c[0], c[1], c[0], c[1] + T, d[0], d[1] + T, a[0], a[1] + T]), w);
  g.strokeStyle = 'rgba(58,37,22,0.55)';
  g.lineWidth = w * 0.6;
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(d[0], d[1]); g.lineTo(c[0], c[1]); g.stroke();
  return topPath;
}

// Draw in a slab top's own frame: x from 0 to w along U, y from 0 to h along V.
function topFrame(g: CanvasRenderingContext2D, O: Pt, U: Pt, V: Pt, w: number, h: number): void {
  g.transform(U[0] / w, U[1] / w, V[0] / h, V[1] / h, O[0], O[1]);
}

// ---- Office Drum Machine ------------------------------------------------------------------

const PADS = [
  ['#ff5c5c', '#ff5c5c', '#ffae3b', '#ffae3b'],
  ['#ffd84d', '#7bd65e', '#7bd65e', '#ffd84d'],
  ['#4fc3f7', '#4fc3f7', '#b28bff', '#b28bff'],
  ['#ff7eb6', '#4fc3f7', '#7bd65e', '#ffae3b'],
];

const DRUM_MACHINE: ItemArt = {
  art: ITEM_ART.OFFICE_DRUM_MACHINE,

  // A gray box lying flat: the pad grid in color, and at close zoom the screen's rising line
  // and the knobs.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k), top = 0.0145;
    b.box(-0.048, -0.033, 0.048, 0.033, 0, 0.014, '#8c939b', '#b4bac0');
    const n = b.px >= 96 ? 4 : 2, u0 = -0.042, u1 = 0.006, v0 = -0.027, v1 = 0.027;
    const gu = (u1 - u0) / n, gv = (v1 - v0) / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const hex = PADS[n === 4 ? r : r * 2][n === 4 ? c : c * 2 + r];
        b.rect(u0 + c * gu + gu * 0.12, v0 + r * gv + gv * 0.12, u0 + (c + 1) * gu - gu * 0.12, v0 + (r + 1) * gv - gv * 0.12, top, b.col(hex));
      }
    }
    b.rect(0.013, -0.027, 0.042, -0.004, top, b.col('#173f33'));
    if (b.px >= 96) {
      b.path([0.016, -0.007, top, 0.022, -0.012, top, 0.027, -0.01, top, 0.033, -0.018, top, 0.039, -0.024, top], b.col('#7dff9a'), 0.002, 0.7);
    }
    if (b.px >= 64) for (const u of [0.018, 0.028, 0.038]) b.disc(u, 0.016, top, 0.0042, b.col('#2b2f35'));
  },

  // A gray box at an angle: a grid of bright pads, three knobs and a small screen with a line
  // that only goes up.
  icon(g, px) {
    g.save();
    iconShadow(g, 54, 80, 43, 7);
    const O: Pt = [7, 47], U: Pt = [62, -19], V: Pt = [27, 22], T = 11;
    slab(g, O, U, V, T, lin(g, 10, 30, 92, 68, ['#dfe3e7', '#b9bfc5', '#949aa1']), '#7e858d', '#5c6168');
    // A lighter rim along the near edges, so the box holds its shape on the dark panel.
    const d = on(O, U, V, 0, 1), c = on(O, U, V, 1, 1);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(d[0] + 1.5, d[1] + 1.2); g.lineTo(c[0] - 1.5, c[1] + 1.2); g.stroke();
    // Jacks along the front.
    g.fillStyle = '#26292e';
    for (let i = 1; i <= 4; i++) {
      const [jx, jy] = on(O, U, V, 0.5 + i * 0.1, 1);
      g.beginPath(); g.ellipse(jx, jy + T * 0.55, 1.5, 1.2, 0, 0, Math.PI * 2); g.fill();
    }
    g.save();
    topFrame(g, O, U, V, 100, 60);
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x0 = 6 + col * 12.6, y0 = 6 + r * 12.4;
        g.fillStyle = PADS[r][col];
        g.beginPath(); g.roundRect(x0, y0, 10.4, 10.2, 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x0 + 1.2, y0 + 1.2, 5, 2.2);
      }
    }
    g.fillStyle = '#123629';
    g.beginPath(); g.roundRect(60, 5, 34, 19, 2); g.fill();
    g.strokeStyle = '#2f3338';
    g.lineWidth = 1.2;
    g.stroke();
    g.strokeStyle = '#7dff9a';
    g.lineWidth = 1.8;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(63, 21); g.lineTo(69, 17); g.lineTo(74, 18.5); g.lineTo(80, 12.5); g.lineTo(85, 13.5); g.lineTo(91, 7.5);
    g.stroke();
    for (const kx of [66, 78, 90]) {
      g.fillStyle = '#2b2f35';
      g.beginPath(); g.arc(kx, 36, 4.8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#8b939c';
      g.lineWidth = 1;
      g.stroke();
      g.strokeStyle = '#f2f2f2';
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(kx, 36); g.lineTo(kx - 2.2, 32.4); g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i === 0 ? '#ff5c5c' : '#eef1f3';
      g.fillRect(61 + i * 8.6, 47, 6, 4.4);
    }
    g.restore();
    g.restore();
  },
};

// ---- Stock Certificates -------------------------------------------------------------------

// A wavy line along a rectangle's edge: the engraved border of a certificate.
function guilloche(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, amp: number, step: number): void {
  g.beginPath();
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    for (let i = 0; i <= n; i++) {
      const t = i / n, o = Math.sin(t * n * Math.PI) * amp;
      const X = x0 + (x1 - x0) * t + nx * o, Y = y0 + (y1 - y0) * t + ny * o;
      if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
    }
  };
  edge(x, y, x + w, y);
  edge(x + w, y, x + w, y + h);
  edge(x + w, y + h, x, y + h);
  edge(x, y + h, x, y);
  g.stroke();
}

// A tiny car, the registered office's parking space.
function carIcon(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - s, y + s * 0.3);
  g.lineTo(x - s, y - s * 0.1);
  g.lineTo(x - s * 0.55, y - s * 0.2);
  g.lineTo(x - s * 0.3, y - s * 0.6);
  g.lineTo(x + s * 0.35, y - s * 0.6);
  g.lineTo(x + s * 0.6, y - s * 0.2);
  g.lineTo(x + s, y - s * 0.1);
  g.lineTo(x + s, y + s * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = '#f5efd8';
  for (const wx of [-0.55, 0.55]) { g.beginPath(); g.arc(x + wx * s, y + s * 0.32, s * 0.24, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = color;
  for (const wx of [-0.55, 0.55]) { g.beginPath(); g.arc(x + wx * s, y + s * 0.32, s * 0.16, 0, Math.PI * 2); g.fill(); }
}

const CERT_GREEN = '#2e7a4c';

// One certificate, w by h, centered on (0, 0). Only the top one gets its details.
function certificate(g: CanvasRenderingContext2D, w: number, h: number, px: number, top: boolean): void {
  const x = -w / 2, y = -h / 2;
  const sheet = new Path2D();
  sheet.rect(x, y, w, h);
  g.fillStyle = lin(g, x, y, x + w, y + h, ['#fdf8e6', '#f1e8c9', '#ddd0a8']);
  g.fill(sheet);
  g.strokeStyle = CERT_GREEN;
  g.lineWidth = 2.2;
  g.strokeRect(x + 3, y + 3, w - 6, h - 6);
  g.lineWidth = 0.9;
  g.strokeRect(x + 7, y + 7, w - 14, h - 14);
  if (top) {
    if (px >= 56) {
      g.strokeStyle = 'rgba(46,122,76,0.75)';
      g.lineWidth = 0.6;
      guilloche(g, x + 5, y + 5, w - 10, h - 10, 1.2, 1.6);
    } else {
      g.strokeStyle = 'rgba(46,122,76,0.45)';
      g.lineWidth = 2.6;
      g.strokeRect(x + 5, y + 5, w - 10, h - 10);
    }
    // The vignette: the sun rising over a pasture, engraved in green.
    g.save();
    g.beginPath();
    g.ellipse(0, y + 18, 11, 7.5, 0, 0, Math.PI * 2);
    g.fillStyle = '#e9f0d8';
    g.fill();
    g.clip();
    g.fillStyle = '#e7b93c';
    g.beginPath(); g.arc(0, y + 21, 5, Math.PI, 0); g.fill();
    g.fillStyle = '#5c9a5e';
    g.beginPath(); g.ellipse(-4, y + 27, 10, 5.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3f7d4a';
    g.beginPath(); g.ellipse(7, y + 28, 9, 5.5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = CERT_GREEN;
    g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(0, y + 18, 11, 7.5, 0, 0, Math.PI * 2); g.stroke();
    // The title as a heavy bar, then lines of small print.
    g.fillStyle = 'rgba(46,122,76,0.85)';
    g.fillRect(-15, y + 28.5, 30, 3);
    textLines(g, -17, y + 35.5, 34, 2, 3.2, 'rgba(60,70,50,0.55)', 1.1, 3);
    // The gold seal and, in the corner, the car.
    const seal = new Path2D();
    seal.arc(w / 2 - 14, h / 2 - 12, 5.6, 0, Math.PI * 2);
    shape(g, seal, rad(g, w / 2 - 14, h / 2 - 12, 0.5, 6, ['#fff1a6', '#e3b23c', '#a87818'], w / 2 - 16, h / 2 - 14), 0.9);
    g.strokeStyle = 'rgba(120,80,10,0.7)';
    g.lineWidth = 0.7;
    g.beginPath(); g.arc(w / 2 - 14, h / 2 - 12, 3.6, 0, Math.PI * 2); g.stroke();
    if (px >= 56) carIcon(g, x + 14, h / 2 - 12, 3.4, CERT_GREEN);
  }
  outline(g, sheet, 1.3);
}

const STOCK_CERTIFICATES: ItemArt = {
  art: ITEM_ART.STOCK_CERTIFICATES,

  // A loose stack of three certificates flat on the back: cream with green borders, and at
  // close zoom the gold seal and the vignette.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k);
    const sheets = [[-0.004, 0.003, -0.2], [0.002, -0.003, 0.12], [0, 0, -0.04]];
    sheets.forEach(([u, v, t], i) => {
      const dz = 0.002 + i * 0.0025;
      b.card(u, v, 0.046, 0.032, t, dz, b.col('#9a9278'));
      b.card(u, v, 0.045, 0.031, t, dz + 0.0002, b.col(CERT_GREEN));
      b.card(u, v, 0.037, 0.023, t, dz + 0.0004, b.col('#f4ecd0'));
      if (i === 2) {
        b.card(u, v, 0.033, 0.019, t, dz + 0.0005, b.col('#79b48d'));
        b.card(u, v, 0.031, 0.017, t, dz + 0.0006, b.col('#f6efd6'));
        if (b.px >= 64) b.disc(u - 0.022 * Math.cos(t), v - 0.022 * Math.sin(t) + 0.012, dz + 0.0008, 0.0065, b.col('#e2b03a'));
        if (b.px >= 90) b.disc(u + 0.016, v, dz + 0.0008, 0.008, b.col('#cfe0bd'));
      }
    });
  },

  // A fanned stack of certificates with ornate green borders, a sunrise vignette, a gold seal
  // and a tiny car in the corner.
  icon(g, px) {
    g.save();
    iconShadow(g, 50, 80, 40, 7);
    const sheets = [[-0.2, -5, 3], [0.12, 4, 0], [-0.04, 0, 0]];
    sheets.forEach(([a, dx, dy], i) => {
      g.save();
      g.translate(50 + dx, 50 + dy);
      g.rotate(a);
      certificate(g, 74, 50, px, i === sheets.length - 1);
      g.restore();
    });
    g.restore();
  },
};

// ---- Grazing Non-Compete ------------------------------------------------------------------

// A sheep side on, grazing: a woolly body, dark head and legs, a tuft of grass in its mouth.
function grazingSheep(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.strokeStyle = '#2f2723';
  g.lineWidth = s * 0.16;
  g.lineCap = 'round';
  for (const lx of [-0.55, -0.2, 0.25, 0.55]) { g.beginPath(); g.moveTo(x + lx * s, y + 0.1 * s); g.lineTo(x + lx * s, y + 0.62 * s); g.stroke(); }
  const wool = new Path2D();
  for (const [dx, dy, r] of [[-0.5, -0.2, 0.38], [-0.12, -0.38, 0.42], [0.3, -0.28, 0.38], [0.45, 0.02, 0.32], [-0.08, 0.02, 0.38], [-0.58, 0.05, 0.3]]) {
    wool.moveTo(x + (dx + r) * s, y + dy * s);
    wool.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
  }
  g.strokeStyle = 'rgba(70,58,48,0.85)';
  g.lineWidth = 1.5;
  g.stroke(wool);
  g.fillStyle = '#f3f1ea';
  g.fill(wool);
  // The head lowered to the grass, with an ear, and the tuft it is chewing.
  g.fillStyle = '#2f2723';
  g.beginPath(); g.ellipse(x + 0.92 * s, y + 0.12 * s, 0.24 * s, 0.17 * s, 0.7, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(x + 0.78 * s, y - 0.08 * s, 0.14 * s, 0.07 * s, -0.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#4f9a32';
  g.lineWidth = s * 0.08;
  for (const a of [-0.5, 0, 0.5]) {
    g.beginPath(); g.moveTo(x + 1.06 * s, y + 0.3 * s); g.lineTo(x + (1.06 + Math.sin(a) * 0.3) * s, y + (0.3 + Math.cos(a) * 0.28) * s); g.stroke();
  }
}

// A notary's gold starburst with two red ribbon tails.
function notarySeal(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = '#c8262b';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + side * r * 0.2, y);
    g.lineTo(x + side * r * 0.95, y + r * 1.9);
    g.lineTo(x + side * r * 0.55, y + r * 1.6);
    g.lineTo(x + side * r * 0.3, y + r * 2.05);
    g.lineTo(x - side * r * 0.25, y + r * 0.2);
    g.closePath();
    g.fill();
  }
  const star = new Path2D();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2, rr = i % 2 ? r * 0.8 : r;
    if (i === 0) star.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else star.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  star.closePath();
  shape(g, star, rad(g, x, y, 0.5, r, ['#fff3a8', '#e7b53d', '#b17e19'], x - r * 0.3, y - r * 0.35), 0.8);
  g.strokeStyle = 'rgba(130,90,10,0.75)';
  g.lineWidth = 0.7;
  g.beginPath(); g.arc(x, y, r * 0.52, 0, Math.PI * 2); g.stroke();
}

const NON_COMPETE: ItemArt = {
  art: ITEM_ART.GRAZING_NON_COMPETE,

  // A white contract flat on the back with a big red circle and slash, a gold seal and its red
  // ribbon; at close zoom, the sheep inside the circle.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k);
    b.card(-0.004, 0.004, 0.047, 0.034, 0.1, 0.002, b.col('#a59e8c'));
    b.card(-0.004, 0.004, 0.046, 0.033, 0.1, 0.0022, b.col('#eeebe2'));
    b.rect(-0.048, -0.035, 0.048, 0.035, 0.004, b.col('#a59e8c'));
    b.rect(-0.047, -0.034, 0.047, 0.034, 0.0042, b.col('#fbfaf5'));
    const cu = 0.012, dz = 0.0045, red = b.col('#d22f29');
    if (b.px >= 96) {
      for (const u of [-0.03, -0.036, -0.042]) b.line(u, -0.026, dz, u, 0.012, dz, b.col('#8d877a'), 0.0015, 0.5);
    }
    // The circle as a flat ring, so it narrows with the page.
    b.disc(cu, 0, dz, 0.025, red);
    b.disc(cu, 0, dz + 0.0001, 0.0195, b.col('#fbfaf5'));
    if (b.px >= 80) {
      b.disc(cu - 0.002, 0, dz + 0.0002, 0.0105, b.col('#efece2'));
      b.disc(cu + 0.01, 0, dz + 0.0003, 0.0042, b.col('#2f2723'));
    }
    b.card(cu, 0, 0.0028, 0.021, 0, dz + 0.0004, red);
    b.card(-0.034, 0.024, 0.009, 0.0025, 0.6, dz, b.col('#c8262b'));
    b.card(-0.03, 0.028, 0.009, 0.0025, -0.3, dz, b.col('#c8262b'));
    b.disc(-0.03, 0.02, dz + 0.0003, 0.0085, b.col('#e3b03a'));
  },

  // A stapled contract: a grazing sheep under a red circle and slash, small print, a signature,
  // and the notary's gold starburst with its red ribbon.
  icon(g, px) {
    g.save();
    iconShadow(g, 52, 88, 32, 5.5);
    g.translate(50, 49);
    g.rotate(0.07);
    for (const [dx, dy, a] of [[7, 5, 0.06], [3.5, 2.5, 0.03]]) {
      g.save();
      g.translate(dx, dy);
      g.rotate(a);
      const back = new Path2D();
      back.rect(-26, -36, 52, 72);
      shape(g, back, lin(g, -26, -36, 26, 36, ['#f4f2ea', '#d9d4c6']), 1.2);
      g.restore();
    }
    const page = new Path2D();
    page.moveTo(-26, -36);
    page.lineTo(18, -36);
    page.lineTo(26, -28);
    page.lineTo(26, 36);
    page.lineTo(-26, 36);
    page.closePath();
    shape(g, page, lin(g, -26, -36, 26, 36, ['#ffffff', '#f6f4ee', '#e2ded2']), 1.4);
    const ear = polyPath([18, -36, 18, -28, 26, -28]);
    shape(g, ear, '#ddd8cb', 1);
    // The staple.
    g.strokeStyle = '#7e8790';
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-22, -31); g.lineTo(-15, -33); g.stroke();
    g.fillStyle = 'rgba(60,50,40,0.7)';
    g.fillRect(-12, -29.5, 26, 2.4);
    g.fillRect(-8, -25.5, 18, 1.6);
    // The sheep, grazing, prohibited.
    grazingSheep(g, -2.6, -4.6, 9.4);
    g.strokeStyle = '#d4302a';
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, -5, 15, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-10.6, -15.6); g.lineTo(10.6, 5.6); g.stroke();
    textLines(g, -19, 15, 38, 3, 3.8, 'rgba(70,60,50,0.5)', 1.2, 7);
    scribble(g, 4, 30, 17, '#2d3b6b', 1, 2);
    notarySeal(g, -14, 26, 7.5);
    g.restore();
  },
};

// ---- Lunar Acreage Deed -------------------------------------------------------------------

const LUNAR_DEED: ItemArt = {
  art: ITEM_ART.LUNAR_ACREAGE_DEED,

  // The heavy frame lying face up: dark wood around a gray moon, and at close zoom the gilt lip,
  // the craters, the plot outlined in red and the brass plate on the rail.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k), top = 0.0102;
    b.box(-0.054, -0.045, 0.054, 0.045, 0, 0.01, '#55331b', '#6e4426');
    b.rect(-0.042, -0.033, 0.042, 0.033, top, b.col('#d9b25a'));
    b.rect(-0.039, -0.03, 0.039, 0.03, top + 0.0002, b.col('#efe6cc'));
    b.disc(0.002, 0.002, top + 0.0004, 0.026, b.col('#a9aaa7'));
    b.disc(0.0, 0.0, top + 0.0005, 0.0235, b.col('#cbccc8'));
    if (b.px >= 80) {
      b.disc(-0.009, 0.007, top + 0.0006, 0.0048, b.col('#9c9d99'));
      b.disc(0.01, -0.008, top + 0.0006, 0.0036, b.col('#9c9d99'));
    }
    if (b.px >= 96) {
      b.path([0.002, 0.001, top + 0.0007, 0.012, 0.001, top + 0.0007, 0.012, 0.011, top + 0.0007, 0.002, 0.011, top + 0.0007], b.col('#c23b2b'), 0.0018, 0.6, true);
    }
    if (b.px >= 64) b.rect(-0.051, -0.012, -0.045, 0.012, top, b.col('#e0b84c'));
  },

  // A heavy dark wood frame with a gilt lip and a brass plate. The deed inside shows a gray moon
  // with one plot outlined in red.
  icon(g, px) {
    g.save();
    iconShadow(g, 51, 88, 38, 5.5);
    g.translate(50, 48);
    g.rotate(-0.05);
    const outer = new Path2D();
    outer.rect(-36, -36, 72, 72);
    g.fillStyle = lin(g, -36, -36, 36, 36, ['#8a5a34', '#5b351b', '#33190a']);
    g.fill(outer);
    // Bevels: lit top and left, shaded bottom and right.
    g.fillStyle = 'rgba(255,214,160,0.3)';
    g.fill(polyPath([-36, -36, 36, -36, 26, -26, -26, -26]));
    g.fill(polyPath([-36, -36, -26, -26, -26, 26, -36, 36]));
    g.fillStyle = 'rgba(20,8,0,0.35)';
    g.fill(polyPath([36, 36, -36, 36, -26, 26, 26, 26]));
    g.fill(polyPath([36, -36, 36, 36, 26, 26, 26, -26]));
    if (px >= 56) {
      g.strokeStyle = 'rgba(30,12,2,0.35)';
      g.lineWidth = 0.7;
      for (const yy of [-33, -30.5]) { g.beginPath(); g.moveTo(-30, yy); g.bezierCurveTo(-10, yy - 1, 10, yy + 1, 30, yy); g.stroke(); }
    }
    outline(g, outer, 1.7);
    // A lighter rim on the outer edge so the dark frame holds on the dark panel.
    g.strokeStyle = 'rgba(255,226,180,0.45)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-34.6, 34); g.lineTo(-34.6, -34.6); g.lineTo(34, -34.6); g.stroke();
    // The deed behind the glass, with the gilt lip around it.
    const inner = new Path2D();
    inner.rect(-26, -26, 52, 52);
    g.fillStyle = lin(g, -26, -26, 26, 26, ['#fbf4de', '#efe4c6', '#dccfa8']);
    g.fill(inner);
    g.strokeStyle = '#e2bd5e';
    g.lineWidth = 2;
    g.stroke(inner);
    outline(g, inner, 0.9);
    // The moon.
    const moon = new Path2D();
    moon.arc(0, -4, 16, 0, Math.PI * 2);
    shape(g, moon, rad(g, 0, -4, 1, 17, ['#f2f2ee', '#c4c5c1', '#8d8e8b'], -5, -9), 1.1);
    g.fillStyle = 'rgba(110,112,110,0.55)';
    for (const [cx, cy, r] of [[-6, -9, 3.4], [7, 2, 2.6], [-3, 5, 2], [6, -12, 1.8]]) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    // The plot: a corner of it, outlined in red, a little flag in it.
    g.fillStyle = 'rgba(255,240,200,0.45)';
    g.fillRect(0, -7, 9, 7);
    g.strokeStyle = '#c62f24';
    g.lineWidth = 1.3;
    g.setLineDash([2.2, 1.4]);
    g.strokeRect(0, -7, 9, 7);
    g.setLineDash([]);
    if (px >= 56) {
      g.strokeStyle = '#3a2516';
      g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(4.5, -2); g.lineTo(4.5, -7.6); g.stroke();
      g.fillStyle = '#c62f24';
      g.fill(polyPath([4.5, -7.6, 8, -6.6, 4.5, -5.6]));
    }
    textLines(g, -15, 17, 30, 2, 3.4, 'rgba(70,60,50,0.5)', 1.1, 5);
    // The brass plate on the bottom rail.
    const plate = new Path2D();
    plate.rect(-11, 27.6, 22, 6.2);
    shape(g, plate, lin(g, -11, 27, 11, 34, ['#fff0a6', '#d9a940', '#9c6e1a']), 0.9);
    g.fillStyle = 'rgba(90,60,10,0.7)';
    g.fillRect(-7, 29.8, 14, 0.9);
    g.fillRect(-5, 31.6, 10, 0.8);
    g.restore();
  },
};

// ---- Cracked Laptop -----------------------------------------------------------------------

// A point on the quad with corners a (bottom left), b (bottom right), c (top right), d (top left).
function bilerp(a: Pt, b: Pt, c: Pt, d: Pt, s: number, t: number): [number, number] {
  const x0 = a[0] + (b[0] - a[0]) * s, y0 = a[1] + (b[1] - a[1]) * s;
  const x1 = d[0] + (c[0] - d[0]) * s, y1 = d[1] + (c[1] - d[1]) * s;
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

// Cracks spreading from (x, y): rays and two broken rings.
function spiderweb(g: CanvasRenderingContext2D, x: number, y: number, r: number, px: number): void {
  const rays = px >= 56 ? 11 : 7;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = px >= 56 ? 0.8 : 1.2;
  g.lineJoin = 'round';
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + Math.sin(i * 7.3) * 0.25;
    g.beginPath();
    g.moveTo(x, y);
    const L = r * (0.75 + ((i * 37) % 10) / 20);
    for (let j = 1; j <= 3; j++) {
      const t = (L * j) / 3, w = Math.sin(i * 3.1 + j * 1.7) * 0.18;
      g.lineTo(x + Math.cos(a + w) * t, y + Math.sin(a + w) * t);
    }
    g.stroke();
  }
  if (px >= 56) {
    for (const rr of [r * 0.22, r * 0.45]) {
      g.beginPath();
      for (let i = 0; i <= rays; i++) {
        const a = (i / rays) * Math.PI * 2 + Math.sin(i * 7.3) * 0.25, q = rr * (0.85 + Math.sin(i * 5.1) * 0.15);
        if (i === 0) g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
}

const LAPTOP: ItemArt = {
  art: ITEM_ART.CRACKED_LAPTOP,

  // Open on the back, the screen at the tail end standing askew on its bent hinge: coming toward
  // the viewer the cracked blue screen shows, going away the lid and its ticket.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k);
    const hinge = -0.036, lid = [hinge, -0.032, 0.007, hinge, 0.032, 0.007, -0.05, 0.038, 0.055, -0.043, -0.031, 0.063];
    const corner = (s: number, t: number) => {
      const bu = lid[0] + (lid[3] - lid[0]) * s, bv = lid[1] + (lid[4] - lid[1]) * s, bz = lid[2] + (lid[5] - lid[2]) * s;
      const tu = lid[9] + (lid[6] - lid[9]) * s, tv = lid[10] + (lid[7] - lid[10]) * s, tz = lid[11] + (lid[8] - lid[11]) * s;
      return [bu + (tu - bu) * t, bv + (tv - bv) * t, bz + (tz - bz) * t];
    };
    const faceUp = b.sees(0.95, 0, 0.3);
    const screen = () => {
      b.poly(lid, b.col(faceUp ? '#8f98a2' : '#b4bcc5'));
      if (faceUp) {
        const q = [...corner(0.07, 0.08), ...corner(0.93, 0.08), ...corner(0.93, 0.92), ...corner(0.07, 0.92)];
        b.poly(q, b.col('#7fb3e3'));
        if (b.px >= 80) {
          const [cu, cv, cz] = corner(0.62, 0.6);
          for (const [s, t] of [[0.1, 0.2], [0.95, 0.9], [0.2, 0.9], [0.9, 0.15], [0.45, 0.95]]) {
            const [eu, ev, ez] = corner(s, t);
            b.line(cu, cv, cz, eu, ev, ez, b.rgba('#ffffff', 0.85), 0.0012, 0.5);
          }
        }
      } else if (b.px >= 70) {
        const sticker: number[] = [];
        for (const [s, t] of [[0.22, 0.34], [0.5, 0.34], [0.5, 0.64], [0.22, 0.64]]) {
          const [su, sv, sz] = corner(s, t);
          sticker.push(su - 0.0015, sv, sz);
        }
        b.poly(sticker, b.col('#fbfaf5'));
        const [cu, cv, cz] = corner(0.36, 0.49);
        b.dot(cu - 0.002, cv, cz, 0.0025, b.col('#3fae4f'));
      }
    };
    const base = () => {
      b.box(hinge, -0.032, 0.036, 0.032, 0, 0.007, '#a6aeb7', '#bfc6cd');
      if (b.px >= 56) b.rect(-0.031, -0.026, 0.008, 0.026, 0.0072, b.col('#3b4047'));
      if (b.px >= 80) b.rect(0.015, -0.009, 0.031, 0.009, 0.0072, b.col('#aeb5bd'));
    };
    if (b.sees(1, 0)) { screen(); base(); } else { base(); screen(); }
  },

  // An open silver laptop, its blue screen cracked like a web and askew on a bent hinge, and on
  // the palm rest the help desk's sticker with a green check.
  icon(g, px) {
    g.save();
    iconShadow(g, 55, 84, 42, 6.5);
    const O: Pt = [13, 73], U: Pt = [61, -14], V: Pt = [20, 13];
    // The screen: square at the left hinge, wrenched at the right.
    const BL: Pt = [14, 72], BR: Pt = [72, 59.5], TR: Pt = [84, 14], TL: Pt = [9, 23];
    const lid = polyPath([BL[0], BL[1], BR[0], BR[1], TR[0], TR[1], TL[0], TL[1]]);
    shape(g, lid, lin(g, 9, 14, 84, 72, ['#e3e7eb', '#b9c0c7', '#8e969f']), 1.6);
    const d0 = bilerp(BL, BR, TR, TL, 0.06, 0.08), d1 = bilerp(BL, BR, TR, TL, 0.94, 0.08);
    const d2 = bilerp(BL, BR, TR, TL, 0.94, 0.93), d3 = bilerp(BL, BR, TR, TL, 0.06, 0.93);
    const disp = polyPath([d0[0], d0[1], d1[0], d1[1], d2[0], d2[1], d3[0], d3[1]]);
    g.fillStyle = lin(g, d3[0], d3[1], d1[0], d1[1], ['#b9dcf7', '#7cb2e2', '#3f73ad']);
    g.fill(disp);
    g.save();
    g.clip(disp);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fill(polyPath([d3[0], d3[1], d3[0] + 22, d3[1] - 3, d0[0] + 6, d0[1]]));
    const [ix, iy] = bilerp(BL, BR, TR, TL, 0.64, 0.6);
    spiderweb(g, ix, iy, 34, px);
    g.restore();
    outline(g, disp, 0.9);
    // The bent hinge: a gap opening toward the right.
    g.fillStyle = '#2b2f35';
    g.fill(polyPath([46, 66, 72, 59.5, 73.5, 63.5]));
    // The base and keyboard.
    slab(g, O, U, V, 3.6, lin(g, 13, 59, 94, 86, ['#e4e8ec', '#c1c8cf', '#9aa2ab']), '#8a929b', '#6d747c');
    g.save();
    topFrame(g, O, U, V, 100, 60);
    g.fillStyle = '#3c4148';
    for (let r = 0; r < 4; r++) for (let c = 0; c < 11; c++) g.fillRect(8 + c * 7.6, 6 + r * 7.4, 6.2, 5.8);
    g.fillStyle = 'rgba(70,78,88,0.35)';
    g.fillRect(36, 38, 26, 16);
    // The ticket sticker: lines of a form and a green check.
    g.fillStyle = '#fbfaf5';
    g.fillRect(68, 37, 22, 17);
    g.strokeStyle = 'rgba(80,80,80,0.6)';
    g.lineWidth = 0.9;
    g.strokeRect(68, 37, 22, 17);
    g.restore();
    const [cx, cy] = on(O, U, V, 0.82, 0.76);
    g.strokeStyle = '#2f9e44';
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - 3.5, cy - 0.5); g.lineTo(cx - 1, cy + 2); g.lineTo(cx + 4, cy - 3.5); g.stroke();
    if (px >= 56) {
      const [lx, ly] = on(O, U, V, 0.71, 0.68);
      g.strokeStyle = 'rgba(60,60,60,0.6)';
      g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + 4, ly - 1); g.stroke();
      g.beginPath(); g.moveTo(lx + 1, ly + 3); g.lineTo(lx + 5, ly + 2); g.stroke();
    }
    g.restore();
  },
};

export const OFFICE_ITEMS: readonly ItemArt[] = [DRUM_MACHINE, STOCK_CERTIFICATES, NON_COMPETE, LUNAR_DEED, LAPTOP];
