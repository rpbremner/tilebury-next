/* Trade items from the Tower Block (the game's High-Rise): Penthouse Noise Waiver, Rooftop
   Satellite Dish and Denied-Floor Lease Rider. */
import { ITEM_ART, INK, iconShadow, onBack, textLines, type ItemArt } from './item-model.ts';
import {
  backBox, backLine, backRod, drumstick, fillStroke, hoofSmear, linear, nearer, roundRectPath,
} from './items-homes-kit.ts';

// A gold paper clip, centered at (0, 0) and pointing up, h units long.
function paperClip(g: CanvasRenderingContext2D, h: number): void {
  const w = h * 0.36;
  for (const [color, width] of [['#7a5a14', 2.4], ['#e9c45a', 1.3]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(w * 0.22, h * 0.2);
    g.lineTo(w * 0.22, -h * 0.32);
    g.arc(0, -h * 0.32, w * 0.22, 0, Math.PI, true);
    g.lineTo(-w * 0.22, h * 0.38);
    g.arc(0, h * 0.38, w * 0.5, Math.PI, 0, true);
    g.lineTo(w * 0.5, -h * 0.4);
    g.arc(0, -h * 0.4, w * 0.5, 0, Math.PI, true);
    g.lineTo(-w * 0.5, h * 0.05);
    g.stroke();
  }
}

export const PENTHOUSE_NOISE_WAIVER: ItemArt = {
  art: ITEM_ART.PENTHOUSE_NOISE_WAIVER,

  // Lying flat, a little larger than life so it reads on the sheep: a long cream page with the
  // drumstick clipped across it, and at close zoom the gold clip and the muddy hoof smear on the
  // signature line.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k * 1.2);
    const z1 = z + 0.003 * k;
    backBox(p, at, -0.056, -0.033, 0.056, 0.033, z, z1, '#e6dcc0', '#f8f1df');
    if (p.B * k >= 96) {
      const w = Math.max(1, p.B * 0.0025 * k);
      for (let i = 0; i < 4; i++) {
        const u = 0.03 - i * 0.014;
        backLine(p, at, u, -0.024, z1 + 0.0003, u, 0.012 - (i % 2) * 0.01, z1 + 0.0003, p.rgba('#6e6450', 0.55), w);
      }
      backLine(p, at, -0.042, -0.024, z1 + 0.0003, -0.042, 0.02, z1 + 0.0003, p.col('#3a3530'), w);
      const [sx, sy] = at(-0.04, 0.002), [tx, ty] = at(-0.046, -0.008);
      p.disc(sx, sy, z1 + 0.0005, 0.0075 * k, p.rgba('#6a4524', 0.85));
      p.disc(tx, ty, z1 + 0.0005, 0.005 * k, p.rgba('#7e5832', 0.5));
    }
    backRod(p, at, -0.066, 0.03, 0.074, -0.036, z1 + 0.0045 * k, 0.0042 * k, '#dcb274', 0.5);
    const [bx, by] = at(0.074, -0.036);
    p.disc(bx, by, z1 + 0.0065 * k, 0.006 * k, p.col('#ead0a0'));
    backBox(p, at, 0.04, -0.03, 0.05, -0.012, z1, z1 + 0.0055 * k, '#e2b94a');
  },

  // A legal page with a drumstick under a gold paper clip, and a muddy hoof smear where the
  // tenant signs.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 91, 32, 6);
    g.translate(50, 50);
    g.rotate(-0.1);
    g.translate(-50, -50);
    g.fillStyle = 'rgba(30,20,10,0.18)';
    g.fillRect(29, 12, 48, 80);
    const page = roundRectPath(27, 9, 46, 80, 0.8);
    fillStroke(g, page, linear(g, 27, 9, 73, 89, [[0, '#fffbf0'], [1, '#e7dcc0']]), 1.3);
    // Ruled margin with line marks, as legal paper has.
    g.strokeStyle = 'rgba(192,57,59,0.75)';
    g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(34, 9.5); g.lineTo(34, 88.5); g.moveTo(35.6, 9.5); g.lineTo(35.6, 88.5); g.stroke();
    if (px >= 60) {
      g.fillStyle = 'rgba(110,100,80,0.5)';
      for (let i = 0; i < 14; i++) g.fillRect(29.6, 24 + i * 4.4, 2.2, 0.9);
    }
    // Heading and terms.
    g.fillStyle = 'rgba(50,44,36,0.8)';
    g.fillRect(42, 25, 22, 2.6);
    textLines(g, 39, 33, 30, 5, 4, 'rgba(70,60,50,0.55)', px >= 60 ? 1.1 : 1.6, 5);
    textLines(g, 39, 56, 30, 3, 4, 'rgba(70,60,50,0.55)', px >= 60 ? 1.1 : 1.6, 7);
    // The signature line and the hoof smear on it.
    g.strokeStyle = '#3a3530';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(42, 81); g.lineTo(68, 81); g.stroke();
    hoofSmear(g, 58, 78.5, 6.2, -0.15, 'rgba(88,56,28,0.95)');
    // The drumstick under the clip.
    drumstick(g, 12, 40, 92, 8, 5);
    g.save();
    g.translate(57, 17);
    g.rotate(-0.1);
    paperClip(g, 19);
    g.restore();
    g.restore();
  },
};

const DISH_R = 0.058, DISH_Z = 0.128, DISH_TILT = 0.22;

export const ROOFTOP_SATELLITE_DISH: ItemArt = {
  art: ITEM_ART.ROOFTOP_SATELLITE_DISH,
  height: 0.2,

  // Raised on its mast like a parasol, aimed down the road ahead: the white bowl and its feed arm
  // coming toward the viewer, the gray back and its mount going away.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k);
    const g = p.g as CanvasRenderingContext2D;
    const uc = -0.004, ca = Math.cos(DISH_TILT), sa = Math.sin(DISH_TILT);
    // A circle across the axis (forward and a little down), s in radius, du back along the axis.
    const rimPoly = (s: number, du: number, fill: string) => {
      const out: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t = i / 20 * Math.PI * 2, c = Math.cos(t) * s, e = Math.sin(t) * s;
        const [px, py] = at(uc + du * ca + e * sa, c);
        out.push(px, py, z + (DISH_Z - du * sa + e * ca) * k);
      }
      p.poly(out, fill);
    };
    const facing = nearer(p, at, uc + 0.01, 0, uc, 0);
    const mw = Math.max(1, p.B * 0.009 * k);
    g.lineCap = 'round';
    const mast = () => {
      backLine(p, at, uc - 0.01, 0, z, uc - 0.012, 0, z + (DISH_Z - 0.01) * k, p.col('#5d636e'), mw + 1);
      backLine(p, at, uc - 0.01, 0, z, uc - 0.012, 0, z + (DISH_Z - 0.01) * k, p.col('#a3aab5'), mw);
    };
    // The feed arm from the bottom of the rim to the head at the focus.
    const arm = () => {
      const f = 0.05, fu = uc + f * ca, fz = z + (DISH_Z - f * sa) * k;
      backLine(p, at, uc - DISH_R * 0.95 * sa, 0, z + (DISH_Z - DISH_R * 0.95 * ca) * k, fu, 0, fz, p.col('#7d838e'), Math.max(1, p.B * 0.005 * k));
      const [lx, ly] = at(fu, 0);
      p.disc(lx, ly, fz, 0.008 * k, p.col('#3f444d'));
    };
    if (facing) {
      mast();
      rimPoly(DISH_R * 0.92, -0.012, p.col('#b9bec6'));
      rimPoly(DISH_R, 0, p.col('#f7f8fa'));
      rimPoly(DISH_R * 0.62, -0.01, p.col('#d9dde3'));
      arm();
    } else {
      rimPoly(DISH_R, 0, p.col('#eceef1'));
      rimPoly(DISH_R * 0.82, -0.014, p.col('#c3c8cf'));
      rimPoly(DISH_R * 0.5, -0.02, p.col('#b1b7c0'));
      const [bx, by] = at(uc - 0.024 * ca, 0);
      p.disc(bx, by, z + (DISH_Z + 0.024 * sa) * k, 0.011 * k, p.col('#7e848e'));
      mast();
    }
    g.lineCap = 'butt';
  },

  // A white dish on its mast and wall bracket, aimed sideways instead of at the sky, with a paper
  // airplane caught in the bowl.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 44, 91, 30, 6);
    // Roof plate and an angled mast up to the dish's back.
    fillStroke(g, roundRectPath(8, 83, 30, 8, 1.5), linear(g, 8, 83, 38, 91, [[0, '#b8bec8'], [1, '#6c727d']]), 1.2);
    g.fillStyle = '#4b505a';
    for (const bx of [13, 33]) { g.beginPath(); g.arc(bx, 87, 1.4, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = 7.4;
    g.beginPath(); g.moveTo(23, 85); g.lineTo(38, 50); g.stroke();
    g.strokeStyle = '#a3aab5'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(23, 85); g.lineTo(38, 50); g.stroke();
    g.strokeStyle = 'rgba(235,240,246,0.85)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(22, 83); g.lineTo(36, 50.5); g.stroke();
    // The dish's back, then its bowl.
    g.save();
    g.translate(50, 42);
    g.rotate(0.3);
    const shell = new Path2D();
    shell.ellipse(-5, 0, 17, 35, 0, 0, Math.PI * 2);
    fillStroke(g, shell, linear(g, -22, -35, 12, 35, [[0, '#ffffff'], [1, '#aeb5bf']]), 1.5);
    const bowl = new Path2D();
    bowl.ellipse(1, 0, 18, 35, 0, 0, Math.PI * 2);
    const inside = g.createRadialGradient(-6, -14, 4, 4, 6, 40);
    inside.addColorStop(0, '#b9c0ca');
    inside.addColorStop(0.55, '#e9ecf0');
    inside.addColorStop(1, '#ffffff');
    fillStroke(g, bowl, inside, 1.6);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(1, 0, 16.4, 33.2, 0, Math.PI * 0.55, Math.PI * 1.45, true); g.stroke();
    // The paper airplane it picked up.
    if (px >= 40) {
      g.save();
      g.translate(4, 12);
      g.rotate(-0.5);
      const plane = new Path2D();
      plane.moveTo(-9, 0); plane.lineTo(13, -6); plane.lineTo(6, 1); plane.lineTo(13, 7); plane.closePath();
      fillStroke(g, plane, linear(g, -9, -6, 13, 7, [[0, '#ffffff'], [1, '#cfd6e2']]), 0.9);
      g.strokeStyle = 'rgba(90,100,120,0.8)';
      g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(6, 1); g.stroke();
      g.restore();
    }
    // The feed arm and its head at the focus, light enough to show on a dark panel.
    g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.moveTo(2, 33); g.quadraticCurveTo(24, 24, 31, 3); g.stroke();
    g.strokeStyle = '#c9ced6'; g.lineWidth = 3.8;
    g.beginPath(); g.moveTo(2, 33); g.quadraticCurveTo(24, 24, 31, 3); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(3.5, 31.2); g.quadraticCurveTo(23, 22.6, 29.5, 4); g.stroke();
    fillStroke(g, roundRectPath(23, -8, 16, 13, 3), linear(g, 23, -8, 39, 5, [[0, '#e3e7ec'], [1, '#8b929d']]), 1.4);
    g.fillStyle = '#2a2e35';
    g.beginPath(); g.ellipse(23.5, -1.5, 2.2, 5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.restore();
  },
};

export const DENIED_FLOOR_LEASE_RIDER: ItemArt = {
  art: ITEM_ART.DENIED_FLOOR_LEASE_RIDER,

  // Lying flat, a little larger than life: a cream page with a brass button panel fixed to it,
  // and at close zoom its two columns of buttons with one dark empty socket.
  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k * 1.2);
    const z1 = z + 0.003 * k, z2 = z1 + 0.005 * k;
    backBox(p, at, -0.052, -0.036, 0.052, 0.036, z, z1, '#e6dcc0', '#f8f1df');
    backBox(p, at, -0.04, -0.019, 0.04, 0.019, z1, z2, '#b8892f', '#e2b64e');
    // Two columns of buttons where each is bigger than a pixel; below that, the columns as light
    // stripes. The empty socket shows either way.
    if (p.B * k >= 160) {
      for (let i = 0; i < 5; i++) {
        for (const v of [-0.008, 0.008]) {
          const [bx, by] = at(0.028 - i * 0.014, v), empty = i === 2 && v < 0;
          p.disc(bx, by, z2 + 0.0004, 0.005 * k, p.col(empty ? '#1b1712' : '#f4ead0'));
        }
      }
    } else if (p.B * k >= 72) {
      const w = Math.max(1, p.B * 0.007 * k);
      for (const v of [-0.008, 0.008]) backLine(p, at, -0.03, v, z2 + 0.0004, 0.03, v, z2 + 0.0004, p.col('#f4ead0'), w);
      const [sx, sy] = at(0, -0.008);
      p.disc(sx, sy, z2 + 0.0006, Math.max(0.0065 * k, 0.9 / p.S), p.col('#1b1712'));
    }
  },

  // A lease rider with a brass elevator panel screwed through the page: two columns of ivory
  // buttons and, in one column, a dark empty socket where a button should be.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 91, 34, 6);
    g.translate(50, 50);
    g.rotate(0.08);
    g.translate(-50, -50);
    g.fillStyle = 'rgba(30,20,10,0.18)';
    g.fillRect(22, 12, 56, 80);
    fillStroke(g, roundRectPath(20, 9, 56, 80, 0.8), linear(g, 20, 9, 76, 89, [[0, '#fffbf0'], [1, '#e5d9bc']]), 1.3);
    g.fillStyle = 'rgba(50,44,36,0.8)';
    g.fillRect(27, 15, 26, 2.6);
    textLines(g, 27, 22, 40, 2, 4, 'rgba(70,60,50,0.55)', px >= 60 ? 1.1 : 1.6, 3);
    textLines(g, 27, 77, 16, 3, 4, 'rgba(70,60,50,0.55)', px >= 60 ? 1.1 : 1.6, 9);
    // The brass panel.
    const plate = roundRectPath(45, 28, 27, 56, 3);
    fillStroke(g, plate, linear(g, 45, 28, 72, 84, [[0, '#f8dc8a'], [0.45, '#d4a446'], [1, '#8a5f1c']]), 1.5);
    g.strokeStyle = 'rgba(255,244,200,0.75)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(47.5, 30.5); g.lineTo(69.5, 30.5); g.moveTo(47.2, 31); g.lineTo(47.2, 70); g.stroke();
    for (const sy of [32.5, 79.5]) {
      g.fillStyle = '#7a5418';
      g.beginPath(); g.arc(58.5, sy, 1.7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f2d68a'; g.lineWidth = 0.6;
      g.beginPath(); g.moveTo(57.3, sy - 0.8); g.lineTo(59.7, sy + 0.8); g.stroke();
    }
    for (let row = 0; row < 5; row++) {
      for (const bx of [52.5, 64.5]) {
        const by = 40 + row * 8.6;
        if (row === 2 && bx < 58) {
          g.fillStyle = '#16120d';
          g.beginPath(); g.arc(bx, by, 3.3, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(255,236,170,0.85)'; g.lineWidth = 0.8; g.stroke();
          continue;
        }
        g.fillStyle = '#6e4c16';
        g.beginPath(); g.arc(bx + 0.4, by + 0.5, 3.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = linear(g, bx - 3, by - 3, bx + 3, by + 3, [[0, '#fffaf0'], [1, '#e0d2ae']]);
        g.beginPath(); g.arc(bx, by, 3, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  },
};
