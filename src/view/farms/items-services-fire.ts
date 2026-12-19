/* Trade items from the Fire Station: the Pancake Fundraiser Cashbox, the Station Karaoke Machine,
   the Rescued Weather Balloon and the Tabbed Block Photo. */
import { INK, ITEM_ART, PAPER, flatQuad, iconShadow, onBack, scribble, type ItemArt } from './item-model.ts';
import { FINE, FLAT, backBox, backDot, backLine, glow, inked, nearU, nearV, polygon, quad3, ramp, rounded, sheen, wallEllipse } from './items-services-kit.ts';

// A gray steel cashbox with its lid up: a taped label inside the lid, a few coins in the tray, a
// syrup drip down the front, and a glossy hot tub brochure standing up out of it.
export const PANCAKE_FUNDRAISER_CASHBOX: ItemArt = {
  art: ITEM_ART.PANCAKE_FUNDRAISER_CASHBOX,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * 1.15, at = onBack(x, y, angle, k), h = 0.03 * k, top = z + h;
    const u0 = -0.042, u1 = 0.038, v0 = -0.033, v1 = 0.033;
    // The lid swung well back, so the brochure shows from behind too.
    const drawLid = () => {
      quad3(p, at, [u0, v0, top], [u0, v1, top], [u0 - 0.026, v1, top + 0.03 * k], [u0 - 0.026, v0, top + 0.03 * k], p.col('#b7c0c8'));
      quad3(p, at, [u0 - 0.007, v0 + 0.012, top + 0.008 * k], [u0 - 0.007, v1 - 0.01, top + 0.008 * k], [u0 - 0.014, v1 - 0.01, top + 0.016 * k], [u0 - 0.014, v0 + 0.012, top + 0.016 * k], p.col('#e5d7a6'));
    };
    const brochure = () => {
      const b0 = -0.024, b1 = -0.016, hb = 0.04 * k;
      quad3(p, at, [b0, -0.024, top], [b0, 0.02, top], [b1, 0.022, top + hb], [b1, -0.022, top + hb], p.col('#f8f8f4'));
      quad3(p, at, [b0 + 0.001, -0.019, top + 0.008 * k], [b0 + 0.001, 0.015, top + 0.008 * k], [b1 - 0.001, 0.017, top + hb * 0.78], [b1 - 0.001, -0.017, top + hb * 0.78], p.col('#22bfc6'));
    };
    if (nearU(p, at) > 0) drawLid();
    backBox(p, at, z, u0, v0, u1, v1, h, '#97a1aa', '#3f454c');
    flatQuad(p, at, top + 0.001 * k, -0.008, v0 + 0.004, u1 - 0.004, v1 - 0.004, p.col('#8b949c'));
    backDot(p, at, 0.014, -0.014, top + 0.002 * k, 0.0065, k, p.col('#e8c15a'));
    backDot(p, at, 0.024, 0.012, top + 0.002 * k, 0.0055, k, p.col('#d7dce0'));
    brochure();
    if (nearU(p, at) < 0) drawLid();
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 85, 40, 6);
    // The lid, hinged at the back and raised: its inside, with a strip of masking tape.
    const lid = polygon([30, 45, 80, 45, 86, 14, 36, 14]);
    inked(g, lid, ramp(g, 36, 14, 80, 45, '#d3d9df', '#a7b0b9', '#8a949e'), 1.5);
    g.save();
    g.translate(60, 26);
    g.rotate(-0.08);
    g.fillStyle = 'rgba(236,222,170,0.95)';
    g.fillRect(-14, -4, 28, 8);
    if (px >= 56) scribble(g, -11, 0.5, 21, '#2b2b33', 1.2, 2);
    g.restore();
    // Inside the box: dark, with the brochure standing up out of it.
    inked(g, polygon([16, 56, 66, 56, 80, 45, 30, 45]), '#3d434a', 1.2);
    g.save();
    g.translate(38, 37);
    g.rotate(-0.2);
    const sheet = rounded(-14, -19, 28, 36, 1);
    inked(g, sheet, '#fbfbf8', 1.2);
    const pic = rounded(-12, -17, 24, 23, 0.5);
    g.fillStyle = ramp(g, 0, -17, 0, -5, '#8fd2f2', '#d6f1fb');
    g.fill(pic);
    g.fillStyle = '#b8783e';
    g.fillRect(-12, -3, 24, 9);
    const tub = rounded(-10, -7, 20, 9, 4);
    inked(g, tub, ramp(g, -10, -7, 10, 2, '#5ff0ee', '#1fb7bf', '#12868f'), 0.9, '#0d5961');
    if (px >= 56) {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [bx, by] of [[-6, -4.5], [-2, -3], [3, -5], [6.5, -3.2], [0.5, -1.2]] as const) {
        g.beginPath(); g.arc(bx, by, 1, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(70,60,50,0.5)';
      g.fillRect(-11, 9.5, 18, 1.4);
      g.fillRect(-11, 12.5, 12, 1.4);
    }
    sheen(g, sheet, -20, -20, 14, 14, 0.35);
    g.restore();
    // The coin tray across the front of the box, nearly empty.
    const tray = polygon([18, 55, 64, 55, 72, 49, 26, 49]);
    g.fillStyle = '#8e979f';
    g.fill(tray);
    g.strokeStyle = 'rgba(40,46,52,0.7)';
    g.lineWidth = 0.9;
    for (const fx of [29.5, 41, 52.5]) { g.beginPath(); g.moveTo(fx, 55); g.lineTo(fx + 8, 49); g.stroke(); }
    g.stroke(tray);
    for (const [cx, cy, c] of [[48, 52.3, '#e9c35a'], [35, 52.6, '#d6dbe0']] as const) {
      g.beginPath();
      g.ellipse(cx, cy, 3.2, 1.6, 0, 0, Math.PI * 2);
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = 'rgba(60,50,30,0.6)';
      g.lineWidth = 0.6;
      g.stroke();
    }
    // The box's front and side, a keyhole, and a drip of syrup.
    inked(g, polygon([66, 56, 80, 45, 80, 71, 66, 82]), ramp(g, 66, 45, 80, 82, '#7b858e', '#58616a'), 1.5);
    const front = polygon([16, 56, 66, 56, 66, 82, 16, 82]);
    inked(g, front, ramp(g, 16, 56, 66, 82, '#c3cbd2', '#9aa4ad', '#7a848d'), 1.5);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(18, 57.6); g.lineTo(64.5, 57.6); g.stroke();
    g.fillStyle = '#2c3036';
    g.beginPath(); g.arc(41, 67, 2.3, 0, Math.PI * 2); g.fill();
    g.fill(polygon([39.8, 67.5, 42.2, 67.5, 43, 73, 39, 73]));
    const drip = new Path2D();
    drip.moveTo(52, 56.4);
    drip.lineTo(59, 56.4);
    drip.quadraticCurveTo(57.5, 60, 57.4, 63.5);
    drip.arc(55.7, 65, 2.3, 0, Math.PI);
    drip.quadraticCurveTo(53.5, 60, 52, 56.4);
    drip.closePath();
    g.fillStyle = ramp(g, 52, 56, 58, 67, '#d98b2b', '#9a5212');
    g.fill(drip);
    g.fillStyle = 'rgba(255,240,200,0.7)';
    g.beginPath(); g.arc(55, 64.2, 0.8, 0, Math.PI * 2); g.fill();
    g.restore();
  },
};

// A purple karaoke machine: a big speaker, a little level meter, a microphone on a curly cord,
// soot up one side and a patch of silver tape over it.
export const STATION_KARAOKE_MACHINE: ItemArt = {
  art: ITEM_ART.STATION_KARAOKE_MACHINE,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * 1.25, at = onBack(x, y, angle, k), h = 0.05 * k, nv = nearV(p, at), nu = nearU(p, at);
    const u0 = -0.038, u1 = 0.028, v0 = -0.03, v1 = 0.03;
    backBox(p, at, z, u0, v0, u1, v1, h, '#8646c4', '#a974de');
    const vs = (nv > 0 ? v1 : v0) + nv * 0.0006;
    wallEllipse(p, at, -0.006, vs, z + h * 0.46, 0.0175, 0.0175 * k, p.col('#cfd2da'));
    wallEllipse(p, at, -0.006, vs + nv * 0.0004, z + h * 0.46, 0.0135, 0.0135 * k, p.col('#211b28'));
    // Soot up the end facing the viewer.
    const us = (nu > 0 ? u1 : u0) + nu * 0.0006, sv = nv > 0 ? 1 : -1;
    const soot: number[] = [];
    for (const [v, f] of [[0.028, 0], [0.004, 0], [0.008, 0.55], [0.014, 0.92], [0.019, 0.62], [0.024, 1.0], [0.028, 0.7]] as const) {
      const [sx, sy] = at(us, sv * v);
      soot.push(sx, sy, z + h * f);
    }
    p.poly(soot, p.rgba('#1b1418', 0.72));
    if (p.B * k >= 96) {
      quad3(p, at, [us, sv * 0.005, z + h * 0.36], [us, sv * 0.027, z + h * 0.5], [us, sv * 0.027, z + h * 0.62], [us, sv * 0.005, z + h * 0.48], p.col('#c9ccd1'));
    }
    // The microphone lying on top, its head forward, and the handle on top.
    if (p.B * k >= 64) backLine(p, at, -0.03, -0.018, z + h + 0.003 * k, -0.03, 0.018, z + h + 0.003 * k, p.col('#2a2233'), 0.006, k);
    backLine(p, at, -0.02, 0.01, z + h + 0.005 * k, 0.008, 0.01, z + h + 0.005 * k, p.col('#1f1c24'), 0.009, k);
    backDot(p, at, 0.013, 0.01, z + h + 0.006 * k, 0.0085, k, p.col('#dfe2e8'));
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 86, 40, 6);
    // Side and top, then the carrying handle.
    inked(g, polygon([64, 36, 76, 27, 76, 71, 64, 80]), ramp(g, 64, 27, 76, 80, '#5c2c8c', '#40195f'), 1.5);
    const top = polygon([14, 36, 64, 36, 76, 27, 26, 27]);
    inked(g, top, ramp(g, 14, 27, 76, 36, '#c69cf0', '#a774dc'), 1.5);
    g.strokeStyle = INK;
    g.lineWidth = 5.4;
    g.beginPath(); g.moveTo(31, 32.5); g.lineTo(34, 21); g.lineTo(58, 21); g.lineTo(61, 32.5); g.stroke();
    g.strokeStyle = '#4a4152';
    g.lineWidth = 3.4;
    g.stroke();
    g.strokeStyle = 'rgba(220,210,235,0.6)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(35, 21.6); g.lineTo(57, 21.6); g.stroke();
    // The front: level meter, knobs, buttons and the speaker.
    const front = rounded(14, 36, 50, 44, 3);
    inked(g, front, ramp(g, 14, 36, 64, 80, '#aa70e6', '#7a40b8', '#55278a'), 1.6);
    g.fillStyle = '#1c1722';
    g.fillRect(18, 41, 17, 7);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i < 3 ? '#57d68a' : i === 3 ? '#f2d15a' : '#ef5b4f';
      g.fillRect(19.5 + i * 3.1, 46.5 - (i % 3 + 2), 2.2, i % 3 + 2);
    }
    for (const kx of [21, 30]) {
      g.beginPath();
      g.arc(kx, 55, 3, 0, Math.PI * 2);
      g.fillStyle = '#d7dbe2';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.9;
      g.stroke();
    }
    if (px >= 56) {
      for (const [i, c] of ['#ef5b4f', '#57d68a', '#5aa7ef'].entries()) { g.fillStyle = c; g.fillRect(18 + i * 5.5, 63, 4, 3); }
    }
    g.beginPath();
    g.arc(47, 59, 14, 0, Math.PI * 2);
    g.fillStyle = '#d8dce4';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 1.2;
    g.stroke();
    const cone = new Path2D();
    cone.arc(47, 59, 11.4, 0, Math.PI * 2);
    g.fillStyle = ramp(g, 38, 50, 56, 68, '#3a3142', '#17121c');
    g.fill(cone);
    if (px >= 56) {
      g.save();
      g.clip(cone);
      g.fillStyle = 'rgba(190,180,205,0.35)';
      for (let gy = 49; gy < 70; gy += 2.6) for (let gx = 37; gx < 58; gx += 2.6) g.fillRect(gx, gy, 1, 1);
      g.restore();
    }
    g.beginPath();
    g.arc(47, 59, 3.4, 0, Math.PI * 2);
    g.fillStyle = '#4a4054';
    g.fill();
    // Soot up the left side and over the top, and the tape that keeps it going.
    const shell = new Path2D();
    shell.addPath(front);
    shell.addPath(top);
    g.save();
    g.clip(shell);
    for (const [sx, sy, rx, ry] of [[16, 76, 9, 12], [19, 60, 7, 14], [17, 44, 6, 10], [24, 33, 8, 4], [27, 30, 5, 3]] as const) {
      const sg = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(rx, ry));
      sg.addColorStop(0, 'rgba(24,16,20,0.85)');
      sg.addColorStop(0.6, 'rgba(24,16,20,0.5)');
      sg.addColorStop(1, 'rgba(24,16,20,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.save();
    g.translate(22, 66);
    g.rotate(-0.55);
    const tape = polygon([-11, -3, 11, -3, 10, -1.5, 11, 0, 10, 1.5, 11, 3, -11, 3, -10, 1.5, -11, 0, -10, -1.5]);
    g.fillStyle = ramp(g, 0, -3, 0, 3, '#e1e4e8', '#a6abb2');
    g.fill(tape);
    g.strokeStyle = 'rgba(58,37,22,0.6)';
    g.lineWidth = 0.7;
    g.stroke(tape);
    g.restore();
    // The microphone on its curly cord.
    g.strokeStyle = '#2a2530';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(69, 86);
    for (let i = 1; i <= 10; i++) {
      const t = i / 10, cx = 69 - t * 5 + Math.sin(i * 1.9) * 2.2, cy = 86 - t * 10;
      g.lineTo(cx, cy);
    }
    g.stroke();
    g.save();
    g.translate(78, 79);
    g.rotate(-0.75);
    inked(g, rounded(-2.6, -2, 5.2, 16, 2), ramp(g, -2.6, 0, 2.6, 0, '#4b4551', '#1c1820'), 1.1);
    g.fillStyle = '#c9ccd3';
    g.fillRect(-3, -3, 6, 2.4);
    const head = new Path2D();
    head.arc(0, -7, 5.6, 0, Math.PI * 2);
    const hg = g.createRadialGradient(-2, -9, 0.5, 0, -7, 6);
    hg.addColorStop(0, '#ffffff');
    hg.addColorStop(0.5, '#c4c9d1');
    hg.addColorStop(1, '#7c838e');
    inked(g, head, hg, 1.2);
    if (px >= 56) {
      g.save();
      g.clip(head);
      g.strokeStyle = 'rgba(70,74,84,0.45)';
      g.lineWidth = 0.6;
      for (let o = -12; o <= 12; o += 2.4) { g.beginPath(); g.moveTo(o - 6, -13); g.lineTo(o + 6, -1); g.stroke(); }
      g.restore();
    }
    g.restore();
    g.restore();
  },
};

// A big pale silver balloon with a band of little lights around it, the instrument box on its
// string, and the station's filing tag. Carried, it floats high over the lead sheep on its
// string, trailing behind, and its lights glow at night. BALLOON_FLOAT is how high its center
// rides above the back, and BALLOON_R its radius (world units at full scale).
const BALLOON_FLOAT = 0.43, BALLOON_R = 0.12;

export const RESCUED_WEATHER_BALLOON: ItemArt = {
  art: ITEM_ART.RESCUED_WEATHER_BALLOON,
  height: BALLOON_FLOAT + BALLOON_R * 1.4,

  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), g = p.g as CanvasRenderingContext2D;
    const [tx, ty] = at(-0.03, 0), [ix, iy] = at(-0.05, 0), [bx, by] = at(-0.064, 0);
    const iz = z + BALLOON_FLOAT * 0.46 * k, bz = z + BALLOON_FLOAT * k, R = BALLOON_R * k * p.S;
    const cx = p.X(bx, by), cy = p.Y(bx, by, bz);
    g.strokeStyle = p.rgba('#f0f3f6', p.B * k >= 96 ? 0.9 : 0.55);
    g.lineWidth = Math.max(1, p.B * 0.003 * k);
    g.beginPath();
    g.moveTo(p.X(tx, ty), p.Y(tx, ty, z + 0.004 * k));
    g.lineTo(p.X(ix, iy), p.Y(ix, iy, iz));
    g.moveTo(p.X(ix, iy), p.Y(ix, iy, iz + 0.016 * k));
    g.lineTo(cx, cy + R * 1.08);
    g.stroke();
    backBox(p, at, iz, -0.058, -0.008, -0.042, 0.008, 0.016 * k, '#e6e9ec');
    if (p.night) {
      const halo = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.9);
      halo.addColorStop(0, 'rgba(143,245,230,0.24)');
      halo.addColorStop(1, 'rgba(120,240,220,0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(cx, cy, R * 1.9, 0, Math.PI * 2);
      g.fill();
    }
    const body = new Path2D();
    body.moveTo(cx, cy + R * 1.1);
    body.bezierCurveTo(cx - R * 0.35, cy + R * 0.95, cx - R, cy + R * 0.55, cx - R, cy);
    body.arc(cx, cy, R, Math.PI, 0);
    body.bezierCurveTo(cx + R, cy + R * 0.55, cx + R * 0.35, cy + R * 0.95, cx, cy + R * 1.1);
    body.closePath();
    const shade = g.createRadialGradient(cx - R * 0.38, cy - R * 0.45, R * 0.08, cx, cy, R * 1.05);
    shade.addColorStop(0, p.col('#ffffff'));
    shade.addColorStop(0.3, p.col('#e2e7ed'));
    shade.addColorStop(0.72, p.col('#a3aebb'));
    shade.addColorStop(1, p.col('#68727e'));
    g.fillStyle = shade;
    g.fill(body);
    if (R >= 6) {
      g.strokeStyle = p.col('#47505b');
      g.lineWidth = Math.max(1, R * 0.05);
      g.stroke(body);
    }
    if (R >= 3.5) {
      g.save();
      g.clip(body);
      g.strokeStyle = p.col('#5b6672');
      g.lineWidth = Math.max(1, R * 0.08);
      g.beginPath();
      g.ellipse(cx, cy + R * 0.1, R, R * 0.24, 0, 0.04 * Math.PI, 0.96 * Math.PI);
      g.stroke();
      g.fillStyle = p.night ? p.lit('#b4fff4') : p.col('#7fd9cd');
      for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const a = t * Math.PI;
        g.beginPath();
        g.arc(cx + Math.cos(a) * R * 0.98, cy + R * 0.1 + Math.sin(a) * R * 0.24, Math.max(0.7, R * 0.075), 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    g.fillStyle = p.night ? 'rgba(220,235,245,0.35)' : 'rgba(255,255,255,0.75)';
    g.beginPath();
    g.ellipse(cx - R * 0.38, cy - R * 0.42, R * 0.28, R * 0.17, -0.6, 0, Math.PI * 2);
    g.fill();
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 54, 94, 14, 3.5);
    // The string down to the instrument box, and the station's filing tag tied on it.
    g.strokeStyle = '#e8ebef';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(50, 64);
    g.bezierCurveTo(47, 71, 56, 74, 53, 81);
    g.stroke();
    inked(g, rounded(46.5, 80.5, 13, 10, 1.5), ramp(g, 46, 80, 60, 91, '#ffffff', '#c9cfd5'), 1.2);
    g.fillStyle = '#34465a';
    g.fillRect(49, 83.2, 5, 3);
    g.strokeStyle = '#aab2bb';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(58, 90.5); g.lineTo(61.5, 96); g.stroke();
    g.save();
    g.translate(57, 72);
    g.rotate(0.55);
    g.strokeStyle = '#d8cfb8';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-6.5, -2); g.lineTo(-4, 0); g.stroke();
    const tag = polygon([-4, 0, -1.5, -3, 9, -3, 9, 4, -1.5, 4, -4, 1]);
    inked(g, tag, '#ead7a0', 0.9, '#8f7a4a');
    g.fillStyle = 'rgba(190,40,40,0.8)';
    g.fillRect(1, -0.6, 6, 1.6);
    g.restore();
    // The balloon.
    const b = new Path2D();
    b.moveTo(50, 63);
    b.bezierCurveTo(40, 58, 21, 48, 21, 31);
    b.bezierCurveTo(21, 14, 34, 4, 50, 4);
    b.bezierCurveTo(66, 4, 79, 14, 79, 31);
    b.bezierCurveTo(79, 48, 60, 58, 50, 63);
    b.closePath();
    const grad = g.createRadialGradient(39, 19, 2, 50, 31, 36);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#e3e8ee');
    grad.addColorStop(0.7, '#a9b4bf');
    grad.addColorStop(1, '#6d7884');
    inked(g, b, grad, 1.5, '#3e4652');
    // The band of little lights around its middle.
    g.save();
    g.clip(b);
    g.strokeStyle = 'rgba(66,78,94,0.6)';
    g.lineWidth = 2.6;
    g.beginPath();
    g.ellipse(50, 34, 29.5, 7, 0, 0.03 * Math.PI, 0.97 * Math.PI);
    g.stroke();
    for (const t of [0.18, 0.34, 0.5, 0.66, 0.82]) {
      const a = t * Math.PI;
      glow(g, 50 + Math.cos(a) * 29.5, 34 + Math.sin(a) * 7, 3.4, '#c9fff7', 'rgba(110,236,216,0.55)');
    }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath();
    g.ellipse(37, 17, 7, 4.2, -0.6, 0, Math.PI * 2);
    g.fill();
    inked(g, polygon([47.4, 66.5, 52.6, 66.5, 50, 62.5]), '#9aa3ad', 0.9);
    g.restore();
  },
};

function house(g: CanvasRenderingContext2D, x: number, base: number, w: number, h: number, wall: string, roof: string): void {
  g.fillStyle = wall;
  g.fillRect(x, base - h, w, h);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(x - 1, base - h);
  g.lineTo(x + w / 2, base - h - w * 0.5);
  g.lineTo(x + w + 1, base - h);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(40,30,30,0.7)';
  g.fillRect(x + w / 2 - 1, base - 3, 2, 3);
}

// A red file folder with a labeled tab, and clipped to it a plain instant photo of a tidy little
// block of houses, a sooty thumbprint on its border.
export const TABBED_BLOCK_PHOTO: ItemArt = {
  art: ITEM_ART.TABBED_BLOCK_PHOTO,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * FLAT, at = onBack(x, y, angle, k), dz = 0.003 * k;
    flatQuad(p, at, z, 0.038, 0.0, 0.058, 0.03, p.col('#9b241c'));
    flatQuad(p, at, z, -0.054, -0.039, 0.047, 0.037, p.col('#8a1f18'));
    flatQuad(p, at, z + dz, -0.051, -0.036, 0.044, 0.034, p.col('#d6463b'));
    flatQuad(p, at, z + dz, 0.044, 0.005, 0.055, 0.025, p.col('#f1e8d4'));
    flatQuad(p, at, z + dz * 2, -0.028, -0.026, 0.026, 0.022, p.col('#fbfaf4'));
    flatQuad(p, at, z + dz * 2.5, 0.001, -0.02, 0.02, 0.016, p.col('#93c4e6'));
    flatQuad(p, at, z + dz * 2.5, -0.014, -0.02, 0.001, 0.016, p.col('#6aaa4b'));
    if (p.B * k >= FINE) {
      flatQuad(p, at, z + dz * 3, -0.003, -0.015, 0.01, -0.006, p.col('#efc75e'));
      flatQuad(p, at, z + dz * 3, -0.003, 0.0, 0.013, 0.01, p.col('#8fa9c7'));
      backDot(p, at, -0.022, 0.014, z + dz * 3, 0.0055, k, p.rgba('#3a3030', 0.45));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 86, 38, 6);
    g.translate(50, 51);
    g.rotate(0.06);
    const back = polygon([-37, -24, 6, -24, 9, -33, 31, -33, 34, -24, 37, -24, 37, 31, -37, 31]);
    inked(g, back, ramp(g, -37, -33, 37, 31, '#dd4a3e', '#a32920'), 1.5);
    g.fillStyle = '#f5eee0';
    g.fillRect(12, -31, 17, 5.6);
    if (px >= 56) scribble(g, 13.5, -28, 13, '#3a2a2a', 1, 1.4);
    g.fillStyle = PAPER;
    g.fillRect(-33, -22, 66, 8);
    const front = rounded(-37, -15, 74, 46, 1.5);
    inked(g, front, ramp(g, -37, -15, 37, 31, '#ea5c4f', '#b23128', '#8f221b'), 1.5);
    g.strokeStyle = 'rgba(255,200,190,0.45)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-35.5, -13.3); g.lineTo(35.5, -13.3); g.stroke();
    // The photo: a white border, a tidy block of houses, and a sooty thumbprint.
    g.save();
    g.translate(-4, 6);
    g.rotate(-0.12);
    inked(g, rounded(-19, -23, 38, 46, 1), ramp(g, -19, -23, 19, 23, '#fdfdf9', '#e1ded5'), 1.2);
    g.fillStyle = ramp(g, 0, -20, 0, 0, '#86bfe6', '#d2eaf6');
    g.fillRect(-16, -20, 32, 21);
    g.fillStyle = '#74b152';
    g.fillRect(-16, 1, 32, 10);
    g.fillStyle = '#a3a39e';
    g.fillRect(-16, 6.5, 32, 2.4);
    g.fillStyle = '#3f7d34';
    g.beginPath(); g.arc(12, -5, 4, 0, Math.PI * 2); g.fill();
    g.fillRect(11.3, -2, 1.4, 4);
    house(g, -14, 2, 8, 7, '#efc75e', '#b8402f');
    house(g, -3.5, 2, 9, 9, '#8fa9c7', '#584870');
    house(g, 7, 2, 7, 6, '#eb9ca6', '#7a4b2f');
    g.strokeStyle = 'rgba(40,30,20,0.3)';
    g.lineWidth = 0.6;
    g.strokeRect(-16, -20, 32, 31);
    if (px >= 56) {
      g.fillStyle = 'rgba(52,44,44,0.32)';
      g.beginPath(); g.ellipse(9, 16.5, 3.4, 4.3, 0.4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(40,34,34,0.4)';
      g.lineWidth = 0.5;
      for (const r of [1.2, 2.2, 3.1]) { g.beginPath(); g.ellipse(9, 16.5, r * 0.8, r, 0.4, 0.2, 2.8); g.stroke(); }
    }
    g.restore();
    // The paper clip over the photo's top edge.
    const clip = new Path2D();
    clip.moveTo(-14.5, -5);
    clip.lineTo(-14.5, -23);
    clip.arc(-11.5, -23, 3, Math.PI, 0);
    clip.lineTo(-8.5, -8);
    clip.arc(-10.5, -8, 2, 0, Math.PI);
    clip.lineTo(-12.5, -20);
    g.strokeStyle = '#5d646e';
    g.lineWidth = 2.6;
    g.stroke(clip);
    g.strokeStyle = '#e3e7ec';
    g.lineWidth = 1.3;
    g.stroke(clip);
    g.restore();
  },
};
