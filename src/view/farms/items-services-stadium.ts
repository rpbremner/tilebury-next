/* Trade items from the Stadium: the Stadium Organ Cartridge, the Naming-Rights Draft and the Dud
   Halftime Rocket. */
import { INK, ITEM_ART, flatQuad, iconShadow, onBack, scribble, type ItemArt } from './item-model.ts';
import { FINE, backBox, backDot, backLine, bars, inked, nearU, nearV, polygon, quad3, ramp, rounded, sketch, star, wall, wallEllipse } from './items-services-kit.ts';

// A chunky orange organ cartridge: grip ridges, a label with a note that wobbles off true, gold
// contacts, and the visiting club's striped sticker slapped on crooked.
export const STADIUM_ORGAN_CARTRIDGE: ItemArt = {
  art: ITEM_ART.STADIUM_ORGAN_CARTRIDGE,

  carry(p, x, y, z, angle, k0) {
    const k = k0 * 1.15, at = onBack(x, y, angle, k), h = 0.022 * k, top = z + h, dz = 0.002 * k;
    flatQuad(p, at, z + 0.002 * k, -0.047, -0.022, -0.036, 0.022, p.col('#2f5b3b'));
    backBox(p, at, z, -0.037, -0.031, 0.037, 0.031, h, '#e8781a', '#f8a548');
    flatQuad(p, at, top + dz, -0.021, -0.022, 0.021, 0.022, p.col('#f7efdc'));
    flatQuad(p, at, top + dz * 1.5, 0.015, -0.022, 0.021, 0.022, p.col('#d2452f'));
    backDot(p, at, -0.013, 0.013, top + dz * 2, 0.0095, k, p.col('#2f62c4'));
    if (p.B * k >= FINE) {
      for (const u of [0.025, 0.031]) flatQuad(p, at, top + dz, u, -0.026, u + 0.004, 0.026, p.col('#a9500f'));
      backDot(p, at, -0.013, 0.013, top + dz * 3, 0.0055, k, p.col('#ffffff'));
      backDot(p, at, 0.002, -0.008, top + dz * 2, 0.0055, k, p.col('#2a2220'));
      flatQuad(p, at, z + 0.003 * k, -0.046, -0.018, -0.038, 0.018, p.col('#e6c35b'));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 52, 89, 30, 6);
    g.translate(50, 46);
    g.rotate(-0.14);
    // Gold contacts along the bottom edge.
    inked(g, rounded(-17, 26, 34, 10, 1), '#2f5b3b', 1.2);
    g.fillStyle = '#e6c35b';
    for (let i = 0; i < 6; i++) g.fillRect(-14.5 + i * 5, 30, 3, 6);
    // The shell, its bevel and the grip ridges.
    const shell = rounded(-25, -37, 50, 67, 6);
    inked(g, shell, ramp(g, -25, -37, 25, 30, '#ffb45c', '#f07f1e', '#b4500c'), 1.7);
    g.strokeStyle = 'rgba(255,232,196,0.65)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-22, 25); g.lineTo(-22, -31); g.quadraticCurveTo(-22, -34.4, -18.5, -34.4); g.lineTo(19, -34.4); g.stroke();
    for (let i = 0; i < 4; i++) {
      const ry = -30 + i * 3.3;
      g.strokeStyle = 'rgba(112,44,6,0.55)';
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(-16, ry); g.lineTo(16, ry); g.stroke();
      g.strokeStyle = 'rgba(255,222,176,0.55)';
      g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-16, ry + 1.3); g.lineTo(16, ry + 1.3); g.stroke();
    }
    // The label: a stripe, and a note leaning off true with a wobble beside it.
    inked(g, rounded(-18, -15, 36, 32, 2), ramp(g, -18, -15, 18, 17, '#fcf6e6', '#e2d6bb'), 0.9);
    g.fillStyle = '#cf3f2b';
    g.fillRect(-18, -15, 36, 5);
    g.save();
    g.translate(-7, 3);
    g.rotate(0.3);
    g.fillStyle = '#2a2220';
    g.beginPath(); g.ellipse(0, 6, 4.2, 3, -0.35, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2a2220';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(3.6, 5);
    g.quadraticCurveTo(5.8, 0, 3.4, -3);
    g.quadraticCurveTo(1.2, -6, 3.8, -9.5);
    g.quadraticCurveTo(9.5, -6.5, 8, -1.5);
    g.stroke();
    g.restore();
    g.strokeStyle = '#2a2220';
    g.lineWidth = 1.1;
    for (const [wy, amp] of [[-3, 1.1], [3, 1.6]] as const) {
      g.beginPath();
      for (let i = 0; i <= 8; i++) {
        const wx = 5 + i * 1.3, yy = wy + Math.sin(i * 1.6) * amp;
        if (i) g.lineTo(wx, yy); else g.moveTo(wx, yy);
      }
      g.stroke();
    }
    // The visiting club's sticker.
    g.save();
    g.translate(13, 20);
    g.rotate(0.45);
    const st = new Path2D();
    st.arc(0, 0, 8.6, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill(st);
    g.save();
    g.clip(st);
    g.fillStyle = '#2f62c4';
    for (let sx = -8.8; sx < 9; sx += 4.4) g.fillRect(sx, -9, 2.2, 18);
    g.restore();
    g.strokeStyle = '#1d3f86';
    g.lineWidth = 1.1;
    g.stroke(st);
    g.restore();
    g.restore();
  },
};

// A presentation board on an easel: a stadium drawing under a banner left blank for the sponsor,
// filled in by pencil with a scribble and a little sheep, and the pencil on the ledge. Carried,
// the board rides upright on the back like a sign.
export const NAMING_RIGHTS_DRAFT: ItemArt = {
  art: ITEM_ART.NAMING_RIGHTS_DRAFT,

  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), nv = nearV(p, at), nu = nearU(p, at);
    const u0 = -0.058, u1 = 0.05, z0 = z + 0.002 * k, z1 = z + 0.082 * k, t = 0.004;
    const ue = nu > 0 ? u1 : u0, vf = nv * t;
    quad3(p, at, [ue, -t, z0], [ue, t, z0], [ue, t, z1], [ue, -t, z1], p.col('#b9b3a8'));
    quad3(p, at, [u0, -t, z1], [u1, -t, z1], [u1, t, z1], [u0, t, z1], p.col('#d9d4ca'));
    wall(p, at, u0, vf, u1, vf, z0, z1, p.col('#fbfaf5'));
    const face = vf + nv * 0.0006, mid = (u0 + u1) / 2;
    wallEllipse(p, at, mid, face, z + 0.032 * k, 0.042, 0.02 * k, p.col('#8d949d'));
    wallEllipse(p, at, mid, face + nv * 0.0004, z + 0.031 * k, 0.029, 0.012 * k, p.col('#4f9a3e'));
    wall(p, at, mid - 0.032, face, mid + 0.032, face, z + 0.056 * k, z + 0.07 * k, p.col('#243460'));
    wall(p, at, mid - 0.029, face + nv * 0.0004, mid + 0.029, face + nv * 0.0004, z + 0.058 * k, z + 0.068 * k, p.col('#ffffff'));
    if (p.B * k >= 96) {
      const [s0x, s0y] = at(mid - 0.02, face + nv * 0.0008), [s1x, s1y] = at(mid + 0.022, face + nv * 0.0008);
      p.line(s0x, s0y, z + 0.063 * k, s1x, s1y, z + 0.063 * k, p.col('#77777d'), Math.max(1, p.B * 0.003 * k));
    }
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 94, 33, 4);
    const leg = (x0: number, y0: number, x1: number, y1: number) => {
      g.strokeStyle = INK;
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = '#a86f37';
      g.lineWidth = 3.2;
      g.stroke();
    };
    leg(50, 8, 51, 92);
    leg(50, 6, 22, 94);
    leg(50, 6, 78, 94);
    // The board.
    const board = rounded(11, 15, 78, 55, 2);
    inked(g, board, ramp(g, 11, 15, 89, 70, '#ffffff', '#ece8df', '#d3cec3'), 1.5);
    bars(g, 17, 21.5, 30, 1, 4, 'rgba(36,52,96,0.8)', 2.6);
    g.fillStyle = 'rgba(36,52,96,0.8)';
    g.fillRect(74, 19, 9, 5);
    // The stadium: its bowl, the stands and the pitch, and two light towers.
    for (const lx of [-1, 1]) {
      g.strokeStyle = '#59606a';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(50 + lx * 27, 52); g.lineTo(50 + lx * 29, 37); g.stroke();
      g.fillStyle = '#f6eaa2';
      g.fillRect(50 + lx * 29 - 2.5, 35, 5, 3);
    }
    const bowl = new Path2D();
    bowl.ellipse(50, 53, 28, 13, 0, 0, Math.PI * 2);
    inked(g, bowl, ramp(g, 22, 40, 78, 66, '#b4bac2', '#7d858f'), 1.2);
    g.fillStyle = '#cfd4da';
    g.beginPath(); g.ellipse(50, 53.5, 23, 9.5, 0, 0, Math.PI * 2); g.fill();
    const pitch = new Path2D();
    pitch.ellipse(50, 54.5, 16, 6, 0, 0, Math.PI * 2);
    g.fillStyle = ramp(g, 34, 48, 66, 61, '#66b452', '#3e8a33');
    g.fill(pitch);
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(50, 48.6); g.lineTo(50, 60.4); g.stroke();
    // The sponsor's banner, filled in pencil.
    inked(g, rounded(27, 29, 46, 10, 1), '#ffffff', 1.2, '#243460');
    if (px >= 56) {
      scribble(g, 42, 34.6, 27, '#6d6d73', 1.1, 2.2);
      g.strokeStyle = '#6d6d73';
      g.lineWidth = 0.9;
      for (const [cx, cy] of [[32.4, 34.2], [35, 33.4], [37.2, 34.4], [34.6, 35.6]] as const) {
        g.beginPath(); g.arc(cx, cy, 1.7, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = '#6d6d73';
      g.beginPath(); g.arc(39.6, 34.6, 1.2, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = 'rgba(109,109,115,0.7)';
      g.fillRect(31, 33, 38, 2.2);
    }
    // The ledge, and the pencil left on it.
    inked(g, rounded(14, 70, 72, 5, 1), ramp(g, 14, 70, 14, 75, '#c48a4c', '#8f5c2a'), 1.3);
    g.save();
    g.translate(67, 68.2);
    g.rotate(-0.06);
    inked(g, rounded(-11, -1.7, 20, 3.4, 0.8), '#f2c230', 0.9);
    g.fillStyle = '#ef8fa6';
    g.fillRect(9, -1.7, 3.2, 3.4);
    g.fillStyle = '#e8cfa6';
    g.fill(polygon([-11, -1.7, -15, 0, -11, 1.7]));
    g.fillStyle = '#3a3a3e';
    g.fill(polygon([-13.4, -0.7, -15, 0, -13.4, 0.7]));
    g.restore();
    g.restore();
  },
};

// A red and gold firework rocket on its stick, a five-point star on it, its fuse burned black
// and out, and a folded luxury-box napkin tied on the stick. Carried lying along the back, the
// stick out behind.
export const DUD_HALFTIME_ROCKET: ItemArt = {
  art: ITEM_ART.DUD_HALFTIME_ROCKET,

  carry(p, x, y, z, angle, k) {
    const at = onBack(x, y, angle, k), g = p.g as CanvasRenderingContext2D;
    // Along the back with the nose raised a little: rz(u) is the axis's height at u.
    const z0 = z + 0.014 * k, rise = 0.32, rz = (u: number) => z0 + (u + 0.03) * rise * k;
    const stick = () => {
      backLine(p, at, -0.012, 0.016, rz(-0.012), -0.15, 0.016, z + 0.006 * k, p.col('#c09155'), 0.007, k);
      flatQuad(p, at, z + 0.012 * k, -0.11, 0.004, -0.088, 0.03, p.col('#fbfaf3'));
      if (p.B * k >= FINE) backDot(p, at, -0.095, 0.022, z + 0.013 * k, 0.0055, k, p.col('#e2b84a'));
    };
    const body = () => {
      g.lineCap = 'butt';
      backLine(p, at, -0.03, -0.004, rz(-0.03) - 0.006 * k, -0.04, -0.012, z + 0.002 * k, p.col('#16110f'), 0.005, k);
      backLine(p, at, -0.028, 0, rz(-0.028), 0.058, 0, rz(0.058), p.col('#b92c25'), 0.034, k);
      backLine(p, at, -0.026, 0, rz(-0.026) + 0.008 * k, 0.056, 0, rz(0.056) + 0.008 * k, p.col('#f0604c'), 0.011, k);
      backLine(p, at, -0.028, 0, rz(-0.028), -0.017, 0, rz(-0.017), p.col('#3a2622'), 0.035, k);
      for (const u of [0.002, 0.04]) backLine(p, at, u, 0, rz(u), u + 0.007, 0, rz(u + 0.007), p.col('#e8b844'), 0.035, k);
      backLine(p, at, 0.058, 0, rz(0.058), 0.071, 0, rz(0.071), p.col('#e6b23c'), 0.025, k);
      backLine(p, at, 0.07, 0, rz(0.07), 0.083, 0, rz(0.083), p.col('#f5d06a'), 0.012, k);
    };
    if (nearV(p, at) > 0) { body(); stick(); } else { stick(); body(); }
    g.lineCap = 'butt';
  },

  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 48, 90, 34, 5);
    g.translate(55, 47);
    g.rotate(0.72);
    g.scale(1.14, 1.14);
    // The stick, and the napkin tied to it.
    inked(g, rounded(7, -14, 3.4, 60, 1), ramp(g, 7, 0, 10.4, 0, '#dcb47e', '#a87b45'), 1.1);
    g.save();
    g.translate(8.7, 31);
    g.rotate(-0.3);
    const nap = polygon([-9, -7.5, 7.5, -8.5, 9.5, 6.5, -6.5, 8.5]);
    inked(g, nap, ramp(g, -9, -8, 9, 8, '#ffffff', '#dedad0'), 1.1);
    g.strokeStyle = 'rgba(150,144,132,0.6)';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-8, -7); g.lineTo(8.5, 5.5); g.stroke();
    inked(g, polygon([-6, 1, -1.8, 1, -1.8, 4.2, -3.9, 6.2, -6, 4.2]), '#e4ba4c', 0.7, '#8a6a1c');
    if (px >= 56) scribble(g, -1, -3, 8.5, '#2d3b6b', 0.9, 1.4);
    g.strokeStyle = '#c4ad80';
    g.lineWidth = 1;
    for (const ty of [-4, 3]) { g.beginPath(); g.moveTo(-1.8, ty); g.lineTo(2.2, ty - 0.8); g.stroke(); }
    g.restore();
    // The fuse, burned out.
    sketch(g, [0, 4, -2.2, 8, 1.4, 11, -1.6, 14.6], '#1d1714', 2.1);
    g.fillStyle = '#0d0a09';
    g.beginPath(); g.arc(-1.6, 14.8, 1.7, 0, Math.PI * 2); g.fill();
    // The body: red, gold bands, a gold star, soot at the base, and the nose cone.
    const body = rounded(-7.5, -28, 15, 33, 2);
    inked(g, body, ramp(g, -7.5, 0, 7.5, 0, '#ff7d5e', '#d1352b', '#86190f'), 1.5);
    g.save();
    g.clip(body);
    g.fillStyle = ramp(g, -7.5, 0, 7.5, 0, '#ffe08a', '#e0a93a', '#a4761c');
    g.fillRect(-8, -22.5, 16, 3.4);
    g.fillRect(-8, -3.5, 16, 3.4);
    const soot = g.createRadialGradient(0, 6, 0, 0, 6, 9);
    soot.addColorStop(0, 'rgba(22,14,12,0.85)');
    soot.addColorStop(1, 'rgba(22,14,12,0)');
    g.fillStyle = soot;
    g.fillRect(-8, -6, 16, 12);
    g.restore();
    inked(g, star(0, -12, 4.2, 1.8, 5), '#f6cf5c', 0.7, '#8a5a12');
    inked(g, polygon([-8, -28, 0, -43, 8, -28]), ramp(g, -8, 0, 8, 0, '#ffe796', '#e9b844', '#a97a18'), 1.4);
    g.restore();
  },
};
