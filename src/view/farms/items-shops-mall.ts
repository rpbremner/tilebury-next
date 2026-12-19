/* The Shopping Mall's items: the designer handbag, the kiddie rocket ride and the mannequin
   occupancy permit. */
import { ITEM_ART, iconShadow, textLines, type ItemArt } from './item-model.ts';
import { Back, lin, outline, polyPath, rad, shape, tape } from './items-shops-kit.ts';

// The point of a circle of radius r around the back's (0, 0) nearest the viewer, as (u, v).
function nearest(b: Back, r: number): [number, number] {
  let best: [number, number] = [r, 0], depth = -Infinity;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r, d = b.depth(u, v);
    if (d > depth + 1e-9) { depth = d; best = [u, v]; }
  }
  return best;
}

// ---- Designer Handbag ---------------------------------------------------------------------

const TAN = '#cf9a58';

// A meaningless monogram, repeated: little four-petal flowers and diamonds.
function monogram(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, px: number): void {
  g.fillStyle = px >= 56 ? 'rgba(112,64,24,0.42)' : 'rgba(112,64,24,0.25)';
  let row = 0;
  for (let y = y0; y <= y1; y += 8.5, row++) {
    let col = 0;
    for (let x = x0 + (row % 2) * 5; x <= x1; x += 10, col++) {
      if ((row + col) % 2 === 0) {
        for (const [dx, dy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) { g.beginPath(); g.arc(x + dx, y + dy, 1.1, 0, Math.PI * 2); g.fill(); }
      } else {
        g.beginPath(); g.moveTo(x, y - 2.1); g.lineTo(x + 1.6, y); g.lineTo(x, y + 2.1); g.lineTo(x - 1.6, y); g.closePath(); g.fill();
      }
    }
  }
}

const HANDBAG: ItemArt = {
  art: ITEM_ART.DESIGNER_HANDBAG,
  height: 0.11,

  // Standing on the back, a size up: the tan bag with its darker flap and gold buckle, the handle
  // arched above it.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k * 1.3);
    b.box(-0.037, -0.016, 0.037, 0.016, 0, 0.05, TAN, '#a8723c', false, 0.006);
    const side = b.sees(0, 1) ? 1 : -1, vf = side * 0.0162;
    // The flap over the near side, and the buckle on it.
    b.poly([-0.031, vf, 0.05, 0.031, vf, 0.05, 0.03, vf, 0.036, 0, vf, 0.03, -0.03, vf, 0.036], b.col('#a8723c', 0.92));
    b.poly([-0.0075, vf * 1.02, 0.026, 0.0075, vf * 1.02, 0.026, 0.0075, vf * 1.02, 0.037, -0.0075, vf * 1.02, 0.037], b.col('#f0c64a'));
    if (b.px >= 96) {
      for (const [u, dz] of [[-0.022, 0.012], [-0.008, 0.02], [0.014, 0.012], [0.024, 0.022], [0.002, 0.008]]) b.dot(u, vf, dz, 0.0018, b.col('#8a5a2c'));
    }
    const pts: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push(-0.021 + 0.042 * t, 0, 0.05 + Math.sin(t * Math.PI) * 0.03);
    }
    b.path(pts, b.col('#2e1a0c'), 0.0075);
    b.path(pts, b.col('#6b3f1f'), 0.005);
  },

  // A structured tan bag: an arched handle on gold rings, a flap with a big gold buckle, a
  // monogram of nothing in particular, and one corner peeling to show the white backing.
  icon(g, px) {
    g.save();
    iconShadow(g, 50, 87, 33, 5.5);
    g.lineCap = 'round';
    const handle = new Path2D();
    handle.moveTo(34, 44);
    handle.bezierCurveTo(33, 15, 67, 15, 66, 44);
    g.strokeStyle = '#3a2516';
    g.lineWidth = 7.6;
    g.stroke(handle);
    g.strokeStyle = lin(g, 34, 18, 66, 44, ['#8a5530', '#6b3f1f', '#4a2a12']);
    g.lineWidth = 5;
    g.stroke(handle);
    g.strokeStyle = 'rgba(255,220,170,0.45)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(36, 36); g.bezierCurveTo(37, 22, 50, 19.5, 58, 22); g.stroke();
    for (const rx of [34, 66]) {
      g.strokeStyle = '#3a2516';
      g.lineWidth = 3.6;
      g.beginPath(); g.arc(rx, 43, 3, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#efc250';
      g.lineWidth = 2;
      g.stroke();
    }
    const body = new Path2D();
    body.moveTo(25.5, 42);
    body.lineTo(74.5, 42);
    body.lineTo(83.5, 79);
    body.quadraticCurveTo(84.5, 85, 79, 85);
    body.lineTo(21, 85);
    body.quadraticCurveTo(15.5, 85, 16.5, 79);
    body.closePath();
    g.fillStyle = lin(g, 18, 40, 82, 86, ['#efc98d', TAN, '#975f2d']);
    g.fill(body);
    g.save();
    g.clip(body);
    monogram(g, 14, 46, 88, 86, px);
    g.restore();
    // The corner peeling: white backing under a curl of the "leather".
    if (px >= 56) {
      g.fillStyle = '#f4f0e6';
      g.fill(polyPath([74, 85, 79, 85, 81.5, 80.5, 82.6, 77]));
      g.strokeStyle = 'rgba(160,150,130,0.6)';
      g.lineWidth = 0.4;
      for (const o of [0, 1.6, 3.2]) { g.beginPath(); g.moveTo(75 + o, 85); g.lineTo(82 + o * 0.2, 78 + o); g.stroke(); }
      shape(g, polyPath([82.6, 77, 74, 85, 71.5, 82.5, 76, 78]), lin(g, 72, 78, 82, 84, ['#e9bf82', '#b47b42']), 0.8);
    }
    outline(g, body, 1.6);
    const flap = new Path2D();
    flap.moveTo(24.5, 42);
    flap.lineTo(75.5, 42);
    flap.lineTo(78, 53);
    flap.quadraticCurveTo(50, 68, 22, 53);
    flap.closePath();
    shape(g, flap, lin(g, 22, 42, 78, 64, ['#dcae70', '#b27a3d', '#87521f']), 1.4);
    if (px >= 56) {
      g.strokeStyle = 'rgba(255,236,200,0.7)';
      g.lineWidth = 0.7;
      g.setLineDash([1.6, 1.3]);
      g.beginPath(); g.moveTo(24.6, 51.6); g.quadraticCurveTo(50, 64.5, 75.4, 51.6); g.stroke();
      g.beginPath(); g.moveTo(26.5, 44.2); g.lineTo(73.5, 44.2); g.stroke();
      g.setLineDash([]);
    }
    // The buckle.
    g.fillStyle = '#5a3317';
    g.fillRect(46.5, 54, 7, 14);
    const buckle = new Path2D();
    buckle.roundRect(40.5, 53.5, 19, 12.5, 2.4);
    buckle.roundRect(44, 56.6, 12, 6.3, 1);
    g.fillStyle = lin(g, 40, 53, 60, 66, ['#fff0a0', '#efc04a', '#a97814']);
    g.fill(buckle, 'evenodd');
    outline(g, buckle, 1.1);
    g.fillStyle = '#e8b93e';
    g.fillRect(49.3, 55.5, 1.6, 9);
    g.restore();
  },
};

// ---- Kiddie Rocket Ride -------------------------------------------------------------------

const ROCKET_RED = '#d8382e';

const ROCKET_RIDE: ItemArt = {
  art: ITEM_ART.KIDDIE_ROCKET_RIDE,
  height: 0.31,

  // Upright and oversized: a red and white rocket with fins on its yellow base, the cockpit's
  // seat facing forward and the coin box beside it; at close zoom the porthole, the taped-on card
  // and the coins piled by the box.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k * 1.15), r = 0.025;
    b.cyl(0, 0, 0, 0.016, 0.043, '#f2c230');
    const boxNear = b.depth(-0.021, 0.021) > b.depth(0, 0);
    const coinBox = () => {
      b.box(-0.032, 0.011, -0.012, 0.031, 0.016, 0.022, '#6f7f90', '#93a2b2');
      if (b.px >= 80) for (const [u, v] of [[-0.006, 0.03], [-0.011, 0.036], [0.0, 0.035]]) b.disc(u, v, 0.0165, 0.0045, b.col('#f0c23a'));
    };
    if (!boxNear) coinBox();
    const fins = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((a) => [Math.cos(a), Math.sin(a)] as const);
    const fin = ([c, s]: readonly [number, number]) => b.poly([
      r * c * 0.8, r * s * 0.8, 0.075, r * c * 0.8, r * s * 0.8, 0.03, (r + 0.03) * c, (r + 0.03) * s, 0.016, (r + 0.024) * c, (r + 0.024) * s, 0.034,
    ], b.col(ROCKET_RED, b.shade(c, s)));
    const front = (f: readonly [number, number]) => b.depth(f[0], f[1]) > b.depth(0, 0);
    for (const f of fins) if (!front(f)) fin(f);
    b.cyl(0, 0, 0.018, 0.17, r, '#f3f4f6', false, false);
    b.cyl(0, 0, 0.098, 0.112, r * 1.01, ROCKET_RED, false, false);
    if (b.sees(1, 0)) {
      b.poly([r, -0.013, 0.122, r, 0.013, 0.122, r, 0.013, 0.152, r, -0.013, 0.152], b.col('#2a2b33'));
      if (b.px >= 80) b.poly([r * 0.95, -0.009, 0.124, r * 0.95, 0.009, 0.124, r * 0.95, 0.009, 0.14, r * 0.95, -0.009, 0.14], b.col('#b52a24'));
    }
    b.cone(0, 0, 0.17, 0.255, r, ROCKET_RED);
    const [nu, nv] = nearest(b, 1);
    if (b.px >= 80) {
      b.dot(nu * 0.016, nv * 0.016, 0.192, 0.0062, b.col('#cdd5dd'));
      b.dot(nu * 0.016, nv * 0.016, 0.192, 0.0045, b.col('#8cc8f0'));
      const tu = -nv * 0.011, tv = nu * 0.011, cu = nu * (r + 0.001), cv = nv * (r + 0.001);
      b.poly([cu - tu, cv - tv, 0.058, cu + tu, cv + tv, 0.06, cu + tu, cv + tv, 0.083, cu - tu, cv - tv, 0.081], b.col('#fbfaf4'));
      b.poly([cu - tu, cv - tv, 0.076, cu + tu, cv + tv, 0.078, cu + tu, cv + tv, 0.083, cu - tu, cv - tv, 0.081], b.col('#d8382e'));
    }
    for (const f of fins) if (front(f)) fin(f);
    if (boxNear) coinBox();
  },

  // A chunky red and white rocket on a yellow base: fins, a porthole, the cockpit's seat and
  // wheel, an out-of-order card taped on, and the coin box with coins piled up beside it.
  icon(g, px) {
    g.save();
    iconShadow(g, 50, 91, 35, 5.5);
    // The base.
    const side = new Path2D();
    side.moveTo(17, 82);
    side.lineTo(17, 87.5);
    side.ellipse(50, 87.5, 33, 7.5, 0, Math.PI, 0, true);
    side.lineTo(83, 82);
    side.ellipse(50, 82, 33, 7.5, 0, 0, Math.PI, true);
    side.closePath();
    shape(g, side, lin(g, 17, 0, 83, 0, ['#f0b52a', '#d19414', '#a06e0c']), 1.4);
    const top = new Path2D();
    top.ellipse(50, 82, 33, 7.5, 0, 0, Math.PI * 2);
    shape(g, top, lin(g, 20, 74, 80, 90, ['#ffe98c', '#f5c836', '#dca218']), 1.3);
    // The coin box, and the coins it no longer has room for.
    shape(g, polyPath([69, 64, 81, 64, 81, 80, 69, 80]), lin(g, 69, 64, 81, 80, ['#8a9aab', '#617080']), 1.2);
    shape(g, polyPath([69, 64, 72, 61, 84, 61, 81, 64]), '#a9b6c4', 1);
    shape(g, polyPath([81, 64, 84, 61, 84, 77, 81, 80]), '#4f5c69', 1);
    g.fillStyle = '#20252b';
    g.fillRect(72, 69, 6, 1.6);
    const coin = (cx: number, cy: number, upright = false) => {
      const c = new Path2D();
      if (upright) c.ellipse(cx, cy, 1.5, 3.1, 0, 0, Math.PI * 2); else c.ellipse(cx, cy, 3.3, 1.6, 0, 0, Math.PI * 2);
      shape(g, c, lin(g, cx - 3, cy - 2, cx + 3, cy + 2, ['#fff2a0', '#e9b830', '#a87a12']), 0.7);
    };
    coin(75, 67.6, true);
    for (const [cx, cy] of [[64, 86], [70.5, 86.6], [67, 84.4], [76, 84.8], [65.5, 82.8]]) coin(cx, cy);
    // Fins behind the body.
    const red = (x0: number, x1: number) => lin(g, x0, 0, x1, 0, ['#ff7466', ROCKET_RED, '#9c1f19']);
    shape(g, polyPath([39, 55, 24.5, 70, 23.5, 80, 39, 74]), red(23, 40), 1.4);
    shape(g, polyPath([61, 55, 75.5, 70, 76.5, 80, 61, 74]), red(60, 77), 1.4);
    // The body and its red band.
    const body = new Path2D();
    body.moveTo(38, 36);
    body.lineTo(38, 75);
    body.quadraticCurveTo(50, 80, 62, 75);
    body.lineTo(62, 36);
    body.closePath();
    shape(g, body, lin(g, 38, 0, 62, 0, ['#e9edf1', '#ffffff', '#d5dbe2', '#9aa4b0']), 1.5);
    const band = polyPath([38, 56, 62, 56, 62, 61.5, 38, 61.5]);
    shape(g, band, red(38, 62), 1.1);
    // The cockpit: the seat's red back, and the wheel in front of it.
    const pit = new Path2D();
    pit.roundRect(41.5, 40, 17, 13.5, 5);
    shape(g, pit, '#262830', 1.2);
    g.fillStyle = '#c3302a';
    g.beginPath(); g.roundRect(44.5, 41.6, 11, 9, 3); g.fill();
    g.strokeStyle = '#e8ebee';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(50, 50, 3.4, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(46.8, 50); g.lineTo(53.2, 50); g.moveTo(50, 50); g.lineTo(50, 53.2); g.stroke();
    // The nose cone and its porthole.
    const nose = new Path2D();
    nose.moveTo(38, 36.5);
    nose.bezierCurveTo(38, 23, 45.5, 12.5, 50, 7);
    nose.bezierCurveTo(54.5, 12.5, 62, 23, 62, 36.5);
    nose.closePath();
    shape(g, nose, red(38, 62), 1.5);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.moveTo(41.5, 33); g.bezierCurveTo(42, 24, 45.5, 17, 48.5, 12.5); g.lineTo(46, 20); g.lineTo(44, 33); g.closePath(); g.fill();
    const port = new Path2D();
    port.arc(50, 24.5, 4.6, 0, Math.PI * 2);
    g.fillStyle = rad(g, 50, 24.5, 0.5, 4.6, ['#e6f6ff', '#8cc8f0', '#3d7fb8'], 48.5, 23);
    g.fill(port);
    g.strokeStyle = '#d5dbe2';
    g.lineWidth = 1.6;
    g.stroke(port);
    outline(g, port, 0.8);
    // The front fin.
    shape(g, polyPath([47.6, 64, 52.4, 64, 53, 82, 47, 82]), red(47, 53), 1.2);
    // The out-of-order card, taped on.
    g.save();
    g.translate(50, 68.5);
    g.rotate(-0.16);
    const card = new Path2D();
    card.rect(-10, -5.5, 20, 11);
    shape(g, card, '#fbfaf4', 0.9);
    g.fillStyle = '#d23b30';
    g.fillRect(-10, -5.5, 20, 2.8);
    g.fillStyle = 'rgba(60,50,40,0.7)';
    g.fillRect(-6.5, -0.6, 13, 1.5);
    g.fillRect(-6.5, 2.2, 9, 1.3);
    g.restore();
    tape(g, 40.6, 64.5, 6, 2.6, -0.7);
    tape(g, 59.6, 70.6, 6, 2.6, -0.7);
    g.restore();
  },
};

// ---- Mannequin Occupancy Permit -----------------------------------------------------------

const PERMIT = '#f4cf4a';
const MANNEQUIN = '#e8cba8';

// The permit card, centered on (0, 0): a photo of a mannequin's blank head, the seal, the lines.
function permitCard(g: CanvasRenderingContext2D, px: number): void {
  const card = new Path2D();
  card.roundRect(-26, -32, 52, 64, 2.5);
  shape(g, card, lin(g, -26, -32, 26, 32, ['#ffeb94', PERMIT, '#d6a521']), 1.5);
  g.strokeStyle = 'rgba(150,108,20,0.8)';
  g.lineWidth = 1;
  g.strokeRect(-22.5, -28.5, 45, 57);
  g.fillStyle = 'rgba(60,45,20,0.78)';
  g.fillRect(-19, -25, 38, 3.4);
  // The photo: a blank egg of a head on a neck.
  const photo = new Path2D();
  photo.rect(-19, -17.5, 17, 21);
  g.fillStyle = lin(g, -19, -17, -2, 4, ['#d7e4ec', '#a9bccb']);
  g.fill(photo);
  g.save();
  g.clip(photo);
  g.fillStyle = lin(g, -16, -14, -6, 4, ['#f6e2c8', MANNEQUIN, '#b58d64']);
  g.beginPath(); g.ellipse(-10.5, -9.5, 4.4, 5.6, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(-12, -5, 3, 4);
  g.beginPath(); g.ellipse(-10.5, 3.5, 8, 4.4, 0, Math.PI, 0); g.fill();
  g.restore();
  outline(g, photo, 0.9);
  textLines(g, 1.5, -14.5, 17, 4, 4.2, 'rgba(60,45,20,0.6)', 1.2, 11);
  textLines(g, -19, 10, 22, 3, 4.6, 'rgba(60,45,20,0.6)', 1.2, 13);
  // The seal: a notched red disc.
  const seal = new Path2D();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, rr = i % 2 ? 6.4 : 7.4;
    if (i === 0) seal.moveTo(13 + Math.cos(a) * rr, 17 + Math.sin(a) * rr); else seal.lineTo(13 + Math.cos(a) * rr, 17 + Math.sin(a) * rr);
  }
  seal.closePath();
  shape(g, seal, rad(g, 13, 17, 0.5, 7.4, ['#f26a4f', '#c8352a', '#8e1e16'], 11.5, 15.5), 0.9);
  if (px >= 56) {
    g.strokeStyle = 'rgba(255,220,200,0.7)';
    g.lineWidth = 0.7;
    g.beginPath(); g.arc(13, 17, 4.2, 0, Math.PI * 2); g.stroke();
  }
}

const MANNEQUIN_PERMIT: ItemArt = {
  art: ITEM_ART.MANNEQUIN_OCCUPANCY_PERMIT,
  height: 0.14,

  // A beige mannequin hand rising from the wool on its wrist joint, holding the yellow permit up
  // across the way: coming toward the viewer, the thumb, the photo and the seal; going away, the
  // card's back and the fingers holding it.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k * 1.15), toward = b.sees(1, 0), cu = 0.004;
    const hand = () => {
      b.cyl(-0.003, 0, 0, 0.026, 0.0105, MANNEQUIN);
      b.cyl(-0.003, 0, 0.009, 0.014, 0.0118, '#b48d66', false, false);
      b.blob(-0.001, 0, 0.034, 0.0145, MANNEQUIN);
    };
    const back = () => {
      if (!toward) for (const v of [-0.011, -0.0037, 0.0037, 0.011]) b.dot(cu - 0.005, v, 0.045, 0.005, b.col('#e2c29c'));
    };
    const card = () => {
      b.poly([cu, -0.035, 0.034, cu, 0.035, 0.034, cu - 0.006, 0.035, 0.11, cu - 0.006, -0.035, 0.11], b.col(PERMIT, toward ? 1 : 0.82));
      if (toward) {
        const at = (v: number, dz: number) => [cu + 0.0005 - (dz - 0.034) * 0.08, v, dz];
        if (b.px >= 56) b.poly([...at(-0.027, 0.07), ...at(-0.009, 0.07), ...at(-0.009, 0.1), ...at(-0.027, 0.1)], b.col('#c3d3df'));
        if (b.px >= 80) {
          const [hu, hv, hz] = at(-0.018, 0.087);
          b.dot(hu, hv, hz, 0.0045, b.col(MANNEQUIN));
        }
        if (b.px >= 64) { const [su, sv, sz] = at(0.017, 0.052); b.dot(su, sv, sz, 0.0065, b.col('#c8352a')); }
        if (b.px >= 96) {
          for (const dz of [0.097, 0.088, 0.079]) { const [a0, a1, a2] = at(-0.004, dz), [c0, c1, c2] = at(0.026, dz); b.line(a0, a1, a2, c0, c1, c2, b.rgba('#5a4520', 0.6), 0.0016, 0.5); }
        }
      }
    };
    if (toward) { hand(); card(); b.dot(cu + 0.007, 0.005, 0.041, 0.0068, b.col(MANNEQUIN)); }
    else { card(); hand(); back(); }
  },

  // The yellow permit with a seal and a photo of a blank mannequin head, held up by a beige
  // mannequin hand with its wrist joint showing.
  icon(g, px) {
    g.save();
    iconShadow(g, 54, 90, 34, 5);
    const skin = (x0: number, y0: number, x1: number, y1: number) => lin(g, x0, y0, x1, y1, ['#fbe6cc', MANNEQUIN, '#b88f66']);
    // The forearm's stub and the wrist joint.
    const arm = polyPath([13, 95, 22, 99, 29, 86, 21, 82]);
    shape(g, arm, skin(13, 82, 29, 99), 1.3);
    const joint = new Path2D();
    joint.ellipse(25.2, 84.2, 5.2, 2.6, -0.5, 0, Math.PI * 2);
    shape(g, joint, lin(g, 20, 82, 30, 87, ['#d4b18a', '#9c7650']), 1.1);
    // The palm, behind the card.
    const palm = new Path2D();
    palm.moveTo(21.5, 82);
    palm.bezierCurveTo(17, 74, 20, 64, 28, 58);
    palm.lineTo(40, 58);
    palm.lineTo(40, 78);
    palm.bezierCurveTo(36, 82, 31, 86, 28.5, 85.5);
    palm.closePath();
    shape(g, palm, skin(18, 58, 40, 86), 1.4);
    g.save();
    g.translate(58, 40);
    g.rotate(0.1);
    permitCard(g, px);
    g.restore();
    // The thumb across the card's corner, smooth as a mannequin's.
    const thumb = new Path2D();
    thumb.moveTo(27, 77);
    thumb.bezierCurveTo(29, 71, 33, 66, 38.5, 63.5);
    thumb.bezierCurveTo(42, 62.5, 43.5, 66, 41, 68);
    thumb.bezierCurveTo(37, 71, 34, 75, 33, 79.5);
    thumb.closePath();
    shape(g, thumb, skin(27, 62, 43, 80), 1.3);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(31, 71); g.quadraticCurveTo(34, 66.5, 38.5, 64.6); g.stroke();
    g.beginPath(); g.moveTo(20.5, 72); g.quadraticCurveTo(21.5, 64, 27, 60); g.stroke();
    g.restore();
  },
};

export const MALL_ITEMS: readonly ItemArt[] = [HANDBAG, ROCKET_RIDE, MANNEQUIN_PERMIT];
