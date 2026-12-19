/* The Shop's items besides the fiddle (items-fiddle.ts): the back-room deck of cards, the
   astronaut garden gnome and the recalled soda six-pack. */
import { INK, ITEM_ART, iconShadow, type ItemArt } from './item-model.ts';
import { Back, lin, outline, polyPath, rad, shape, tagPath } from './items-shops-kit.ts';

// ---- Back-Room Deck of Cards --------------------------------------------------------------

// A spade pip, (x, y) its middle and s about half its width.
function spade(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.beginPath();
  g.moveTo(x, y - s * 1.1);
  g.bezierCurveTo(x + s * 0.35, y - s * 0.6, x + s * 1.05, y - s * 0.3, x + s, y + s * 0.25);
  g.bezierCurveTo(x + s * 0.95, y + s * 0.8, x + s * 0.3, y + s * 0.85, x + s * 0.12, y + s * 0.45);
  g.lineTo(x + s * 0.42, y + s * 1.15);
  g.lineTo(x - s * 0.42, y + s * 1.15);
  g.lineTo(x - s * 0.12, y + s * 0.45);
  g.bezierCurveTo(x - s * 0.3, y + s * 0.85, x - s * 0.95, y + s * 0.8, x - s, y + s * 0.25);
  g.bezierCurveTo(x - s * 1.05, y - s * 0.3, x - s * 0.35, y - s * 0.6, x, y - s * 1.1);
  g.fill();
}

// A molar on a round sticker.
function toothSticker(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = '#f7f3e8';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#8a1c1a';
  g.lineWidth = 0.9;
  g.stroke();
  const s = r * 0.56;
  g.beginPath();
  g.moveTo(x - s, y - s * 0.4);
  g.bezierCurveTo(x - s, y - s * 1.1, x - s * 0.25, y - s * 1.05, x, y - s * 0.75);
  g.bezierCurveTo(x + s * 0.25, y - s * 1.05, x + s, y - s * 1.1, x + s, y - s * 0.4);
  g.bezierCurveTo(x + s, y + s * 0.15, x + s * 0.75, y + s * 0.3, x + s * 0.62, y + s * 1.0);
  g.quadraticCurveTo(x + s * 0.42, y + s * 1.2, x + s * 0.26, y + s * 0.42);
  g.quadraticCurveTo(x, y + s * 0.22, x - s * 0.26, y + s * 0.42);
  g.quadraticCurveTo(x - s * 0.42, y + s * 1.2, x - s * 0.62, y + s * 1.0);
  g.bezierCurveTo(x - s * 0.75, y + s * 0.3, x - s, y + s * 0.15, x - s, y - s * 0.4);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.strokeStyle = '#5f7f99';
  g.lineWidth = 0.8;
  g.stroke();
}

// One card of the fan, in its own frame: the pivot at (0, 0) below its bottom edge.
function fanCard(g: CanvasRenderingContext2D, px: number, faceUp: boolean): void {
  const card = new Path2D();
  card.roundRect(-12, -43, 24, 36, 2.8);
  g.fillStyle = faceUp ? lin(g, -12, -43, 12, -7, ['#ffffff', '#f3efe4', '#ddd6c4']) : '#f8f4ea';
  g.fill(card);
  if (faceUp) {
    g.fillStyle = '#1e1a1a';
    spade(g, 0, -25.5, 6.2);
    if (px >= 56) { spade(g, -7.6, -38, 1.7); spade(g, 7.6, -12.2, 1.7); }
  } else {
    g.save();
    g.beginPath();
    g.rect(-9.6, -40.6, 19.2, 31.2);
    g.clip();
    g.fillStyle = lin(g, -10, -41, 10, -9, ['#e2473f', '#b8241f', '#8c1517']);
    g.fillRect(-10, -41, 20, 32);
    if (px >= 56) {
      g.strokeStyle = 'rgba(255,196,176,0.5)';
      g.lineWidth = 0.75;
      for (let d = -36; d <= 36; d += 4.6) {
        g.beginPath(); g.moveTo(-10 + d, -41); g.lineTo(22 + d, -9); g.stroke();
        g.beginPath(); g.moveTo(10 - d, -41); g.lineTo(-22 - d, -9); g.stroke();
      }
    }
    g.restore();
  }
  outline(g, card, 1.3);
}

// The worn card box with its flap open, centered on (0, 0).
function cardBox(g: CanvasRenderingContext2D, px: number): void {
  const flap = polyPath([-14, -20, 14, -20, 11, -30, -11, -30]);
  shape(g, flap, lin(g, 0, -30, 0, -20, ['#e9b9a6', '#c9867a']), 1.3);
  const box = new Path2D();
  box.rect(-14, -20, 28, 42);
  shape(g, box, lin(g, -14, -20, 14, 22, ['#e9574d', '#bf2b28', '#7f1518']), 1.5);
  g.fillStyle = '#4a0c0d';
  g.fillRect(-12.5, -20, 25, 2.6);
  // A plain printed frame and a diamond: no words.
  g.strokeStyle = 'rgba(255,240,228,0.85)';
  g.lineWidth = 1;
  g.strokeRect(-10, -14, 20, 31);
  g.fillStyle = 'rgba(255,240,228,0.9)';
  g.beginPath(); g.moveTo(0, -10); g.lineTo(5, -2); g.lineTo(0, 6); g.lineTo(-5, -2); g.closePath(); g.fill();
  // Wear: rubbed corners and a crease.
  if (px >= 56) {
    g.strokeStyle = 'rgba(255,214,200,0.55)';
    g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(-13.5, -14); g.lineTo(-13.5, -19.5); g.lineTo(-8, -19.5); g.stroke();
    g.beginPath(); g.moveTo(13.5, 15); g.lineTo(13.5, 21.5); g.lineTo(8, 21.5); g.stroke();
    g.strokeStyle = 'rgba(80,10,10,0.45)';
    g.beginPath(); g.moveTo(-14, 9); g.lineTo(-4, 12); g.stroke();
  }
  toothSticker(g, 5, 13, 6.4);
}

const DECK: ItemArt = {
  art: ITEM_ART.BACK_ROOM_DECK_OF_CARDS,

  // Flat on the back: the red box and a fan of red-backed cards, the top one face up.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k);
    b.box(-0.062, -0.018, -0.028, 0.018, 0, 0.012, '#c22f2c', '#d23a35');
    if (b.px >= 80) b.disc(-0.044, 0.007, 0.0122, 0.0055, b.col('#f4f1e8'));
    const fan = [-0.62, -0.2, 0.22, 0.64];
    fan.forEach((t, i) => {
      const cu = -0.018 + Math.cos(t) * 0.032, cv = Math.sin(t) * 0.032, dz = 0.004 + i * 0.0015;
      b.card(cu, cv, 0.025, 0.017, t, dz, b.col('#f6f2e6'));
      if (i < fan.length - 1) b.card(cu, cv, 0.02, 0.012, t, dz + 0.0002, b.col('#c8302c'));
      else if (b.px >= 60) b.card(cu + Math.cos(t) * 0.003, cv + Math.sin(t) * 0.003, 0.006, 0.006, t + Math.PI / 4, dz + 0.0002, b.col('#1e1a1a'));
    });
  },

  // The worn red box, flap open, with a tooth sticker; the cards fanned out of it, one face up.
  icon(g, px) {
    g.save();
    iconShadow(g, 54, 85, 38, 6.5);
    g.save();
    g.translate(29, 49);
    g.rotate(-0.13);
    cardBox(g, px);
    g.restore();
    const fan = [-0.72, -0.4, -0.08, 0.24];
    fan.forEach((a, i) => {
      g.save();
      g.translate(63, 84);
      g.rotate(a);
      fanCard(g, px, i === fan.length - 1);
      g.restore();
    });
    g.restore();
  },
};

// ---- Astronaut Garden Gnome ---------------------------------------------------------------

// The red hat, its point squashed against the top of the helmet and folded over.
function gnomeHat(): Path2D {
  const hat = new Path2D();
  hat.moveTo(39.5, 29);
  hat.quadraticCurveTo(43.5, 18, 48.5, 12.4);
  hat.quadraticCurveTo(57, 10.2, 64.5, 18.5);
  hat.lineTo(62, 21);
  hat.quadraticCurveTo(57.5, 15.5, 53.5, 16.5);
  hat.quadraticCurveTo(57.5, 22, 60.5, 29);
  hat.closePath();
  return hat;
}

const GNOME: ItemArt = {
  art: ITEM_ART.ASTRONAUT_GARDEN_GNOME,
  height: 0.12,

  // Riding upright: boots, the white suit with its backpack, and the gnome's red hat inside the
  // round glass helmet. Going away, the backpack and the back of the hat show.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k), g = b.g, toward = b.sees(1, 0), u0 = -0.006;
    for (const v of [-0.009, 0.009]) b.disc(u0 + 0.004, v, 0.001, 0.009, b.col('#5d636b'));
    const pack = () => b.box(u0 - 0.027, -0.013, u0 - 0.013, 0.013, 0.02, 0.03, '#8d97a3', '#a6b0bb');
    if (toward) pack();
    const farV = b.depth(0, 0.02) < b.depth(0, -0.02) ? 0.021 : -0.021;
    const arm = (v: number) => {
      b.cyl(u0 + 0.002, v, 0.024, 0.046, 0.0075, '#e6eaf0');
      b.dot(u0 + 0.004, v, 0.022, 0.0075, b.col('#7c858f'));
    };
    arm(farV);
    b.cyl(u0, 0, 0.004, 0.05, 0.018, '#eef1f5');
    if (toward && b.px >= 64) {
      for (const v of [-0.008, 0.008]) b.dot(u0 + 0.016, v, 0.014, 0.0045, b.col('#5a9a35'));
    }
    arm(-farV);
    if (!toward) pack();
    b.disc(u0, 0, 0.05, 0.0195, b.col('#aab3be'));
    // The helmet: tinted glass behind, the gnome, then the glass's shine in front.
    const hz = 0.075, R = b.len(0.026), cx = b.sx(u0, 0), cy = b.sy(u0, 0, hz);
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fillStyle = b.rgba('#9fc8ec', 0.45);
    g.fill();
    if (toward) {
      b.blob(u0 + 0.008, 0, 0.072, 0.0095, '#f0c09c');
      b.blob(u0 + 0.012, 0, 0.063, 0.0085, '#f7f6f1');
      if (b.px >= 90) b.dot(u0 + 0.017, 0, 0.07, 0.0028, b.col('#e2826c'));
    } else {
      b.blob(u0 - 0.002, 0, 0.068, 0.011, '#f2f1ec');
    }
    b.cone(u0 + 0.001, 0, 0.076, 0.098, 0.0115, '#d8352a');
    if (b.px >= 80) b.dot(u0 - 0.006, 0, 0.096, 0.004, b.col('#c22c22'));
    const shine = g.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R);
    shine.addColorStop(0, b.rgba('#ffffff', 0.7));
    shine.addColorStop(0.35, b.rgba('#e6f3ff', 0.12));
    shine.addColorStop(1, b.rgba('#b8d6f0', 0.35));
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fillStyle = shine;
    g.fill();
    g.strokeStyle = b.col('#8e9aa8');
    g.lineWidth = Math.max(0.8, b.px * 0.003);
    g.stroke();
    // The clearance tag swinging from the near glove.
    if (b.px >= 90) {
      const tx = b.sx(u0 + 0.004, -farV), ty = b.sy(u0 + 0.004, -farV, 0.018), s = b.px * 0.01;
      g.strokeStyle = b.col('#d8d0bb');
      g.lineWidth = Math.max(0.6, s * 0.15);
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + s * 0.6, ty + s * 1.2); g.stroke();
      g.fillStyle = b.col('#ffcf3a');
      g.fillRect(tx + s * 0.2, ty + s * 1.2, s * 1.1, s * 0.8);
    }
  },

  // A garden gnome in a white spacesuit: boots, grass-stained knees, a chest panel, and inside
  // the round helmet a white beard and a red hat too tall for it. A clearance tag on the glove.
  icon(g, px) {
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    iconShadow(g, 50, 90, 25, 5);
    const suit = (x0: number, y0: number, x1: number, y1: number) => lin(g, x0, y0, x1, y1, ['#ffffff', '#e4e8ee', '#aab2be']);
    for (const bx of [41, 59]) {
      const boot = new Path2D();
      boot.ellipse(bx, 86, 8.2, 4.6, 0, 0, Math.PI * 2);
      shape(g, boot, lin(g, bx - 8, 82, bx + 8, 90, ['#8d949d', '#5c6269']), 1.3);
    }
    const legs = new Path2D();
    legs.roundRect(34, 62, 14.5, 25, 5);
    legs.roundRect(51.5, 62, 14.5, 25, 5);
    shape(g, legs, suit(34, 62, 66, 88), 1.4);
    // Grass stains on both knees.
    g.fillStyle = 'rgba(82,148,48,0.88)';
    for (const kx of [41, 59]) {
      g.beginPath(); g.ellipse(kx, 74.5, 4.6, 3.3, -0.3, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(kx + 2.2, 78, 2, 1.4, 0.4, 0, Math.PI * 2); g.fill();
    }
    // Arms (outline, then the sleeve), gloves.
    for (const [x0, y0, x1, y1] of [[34, 49, 26, 64], [66, 49, 74, 63]]) {
      g.strokeStyle = INK;
      g.lineWidth = 11.5;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = suit(x0 - 6, y0, x1 + 6, y1);
      g.lineWidth = 8.6;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    const body = new Path2D();
    body.moveTo(31, 67);
    body.bezierCurveTo(27.5, 52, 32, 43.5, 50, 43);
    body.bezierCurveTo(68, 43.5, 72.5, 52, 69, 67);
    body.closePath();
    shape(g, body, suit(30, 43, 70, 67), 1.5);
    const panel = new Path2D();
    panel.roundRect(43, 52, 14, 9, 1.6);
    shape(g, panel, '#7d8a98', 1);
    for (const [dx, c] of [[-3.6, '#ff5b4d'], [0, '#ffd23f'], [3.6, '#5fd36a']] as const) {
      g.fillStyle = c;
      g.beginPath(); g.arc(50 + dx, 56.5, 1.4, 0, Math.PI * 2); g.fill();
    }
    for (const gx of [25.5, 74.5]) {
      const glove = new Path2D();
      glove.arc(gx, 65.5, 4.6, 0, Math.PI * 2);
      shape(g, glove, lin(g, gx - 4, 61, gx + 4, 70, ['#9aa2ab', '#626970']), 1.3);
    }
    // The clearance tag: a price struck through.
    g.strokeStyle = '#d6ccb4';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(76, 69); g.quadraticCurveTo(79, 74, 80.5, 76.5); g.stroke();
    g.save();
    g.translate(80.5, 76.5);
    g.rotate(1.15);
    shape(g, tagPath(15, 10), lin(g, 0, -5, 15, 5, ['#ffe066', '#f4b929']), 1.1);
    if (px >= 56) {
      g.fillStyle = 'rgba(70,50,20,0.7)';
      g.fillRect(5, -2.6, 7.5, 1.6);
      g.fillRect(5, 1.2, 5, 1.6);
      g.strokeStyle = '#d4261f';
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(4, -0.4); g.lineTo(13.5, -3.8); g.stroke();
    }
    g.restore();
    // The collar, the helmet's back glass, and the gnome inside.
    const collar = new Path2D();
    collar.ellipse(50, 46.5, 13.5, 3.8, 0, 0, Math.PI * 2);
    shape(g, collar, lin(g, 37, 43, 63, 50, ['#dfe4ea', '#9aa4b0']), 1.3);
    g.fillStyle = 'rgba(150,196,236,0.32)';
    g.beginPath(); g.arc(50, 29, 19, 0, Math.PI * 2); g.fill();
    const face = new Path2D();
    face.ellipse(50, 31, 7.4, 6.4, 0, 0, Math.PI * 2);
    shape(g, face, lin(g, 44, 25, 56, 37, ['#ffd9bd', '#e9a985']), 1);
    const beard = new Path2D();
    beard.moveTo(42, 31);
    beard.bezierCurveTo(40, 38, 45, 44.5, 50, 46.5);
    beard.bezierCurveTo(55, 44.5, 60, 38, 58, 31);
    beard.bezierCurveTo(55, 35.5, 45, 35.5, 42, 31);
    beard.closePath();
    shape(g, beard, lin(g, 42, 31, 58, 46, ['#ffffff', '#e8e6df', '#c4c0b4']), 1);
    g.fillStyle = '#e48a72';
    g.beginPath(); g.arc(50, 33, 2.6, 0, Math.PI * 2); g.fill();
    if (px >= 56) {
      g.fillStyle = '#3a2a22';
      for (const ex of [46.6, 53.4]) { g.beginPath(); g.arc(ex, 29.6, 0.95, 0, Math.PI * 2); g.fill(); }
    }
    shape(g, gnomeHat(), lin(g, 40, 12, 62, 30, ['#ff6a55', '#d92f25', '#8e1611']), 1.3);
    const brim = new Path2D();
    brim.roundRect(39, 26.5, 22, 4.4, 2.2);
    shape(g, brim, '#a8201a', 1.1);
    // The glass in front: a tint toward the rim and the shine at the upper left.
    g.fillStyle = rad(g, 50, 29, 4, 19.5, ['rgba(230,244,255,0.05)', 'rgba(190,222,250,0.18)', 'rgba(150,196,236,0.42)'], 45, 23);
    g.beginPath(); g.arc(50, 29, 19, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2.4;
    g.beginPath(); g.arc(50, 29, 14.8, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.arc(57.5, 18.5, 1.5, 0, Math.PI * 2); g.fill();
    const rim = new Path2D();
    rim.arc(50, 29, 19.2, 0, Math.PI * 2);
    g.strokeStyle = '#a9b4c1';
    g.lineWidth = 2.2;
    g.stroke(rim);
    outline(g, rim, 1.2);
    g.restore();
  },
};

// ---- Recalled Soda Six-Pack ---------------------------------------------------------------

const LIME = '#9bdc3c';

// One lime can, its lid's middle at (x, y).
function sodaCan(g: CanvasRenderingContext2D, x: number, y: number, px: number): void {
  const rx = 8.4, ry = 3.4, h = 31;
  const body = new Path2D();
  body.moveTo(x - rx, y);
  body.lineTo(x - rx, y + h);
  body.ellipse(x, y + h, rx, ry, 0, Math.PI, 0, true);
  body.lineTo(x + rx, y);
  body.ellipse(x, y, rx, ry, 0, 0, Math.PI, true);
  body.closePath();
  g.fillStyle = lin(g, x - rx, 0, x + rx, 0, ['#a7e04a', '#e2ff8c', '#a5e243', '#67a922', '#3f7613']);
  g.fill(body);
  g.save();
  g.clip(body);
  g.fillStyle = 'rgba(38,92,22,0.5)';
  g.fillRect(x - rx, y + 13, rx * 2, 7);
  g.fillStyle = 'rgba(250,255,220,0.75)';
  g.fillRect(x - rx, y + 14.4, rx * 2, 1.1);
  if (px >= 56) {
    g.strokeStyle = 'rgba(245,255,225,0.85)';
    g.lineWidth = 0.8;
    for (const [bx, by, br] of [[-3, 8, 1.6], [-0.6, 5.4, 1.1], [-4.2, 24.5, 1.2]]) {
      g.beginPath(); g.arc(x + bx, y + by, br, 0, Math.PI * 2); g.stroke();
    }
  }
  g.restore();
  outline(g, body, 1.2);
  const lid = new Path2D();
  lid.ellipse(x, y, rx * 0.93, ry * 0.93, 0, 0, Math.PI * 2);
  g.fillStyle = lin(g, x - rx, y - ry, x + rx, y + ry, ['#f2f5f7', '#b9c3ca', '#8d989f']);
  g.fill(lid);
  g.fillStyle = '#9aa5ad';
  g.beginPath(); g.ellipse(x + 1.6, y, 2.6, 1.1, 0, 0, Math.PI * 2); g.fill();
  // The plastic ring around the top.
  g.strokeStyle = 'rgba(244,252,255,0.8)';
  g.lineWidth = 1.5;
  g.beginPath(); g.ellipse(x, y + 2.2, rx + 0.9, ry + 0.9, 0, 0, Math.PI * 2); g.stroke();
}

const SODA: ItemArt = {
  art: ITEM_ART.RECALLED_SODA_SIX_PACK,

  // Six lime cans standing in their rings; at night they glow, and so does the wool around them.
  carry(p, x, y, z, angle, k) {
    const b = new Back(p, x, y, z, angle, k), g = b.g, lit = !!p.night;
    if (lit) {
      const cx = b.sx(0, 0), cy = b.sy(0, 0, 0.012), R = b.len(0.085);
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      glow.addColorStop(0, 'rgba(178,255,84,0.6)');
      glow.addColorStop(0.45, 'rgba(178,255,84,0.24)');
      glow.addColorStop(1, 'rgba(178,255,84,0)');
      g.fillStyle = glow;
      g.beginPath(); g.ellipse(cx, cy, R, R * 0.7, 0, 0, Math.PI * 2); g.fill();
    }
    const cans: [number, number][] = [];
    for (const u of [-0.025, 0, 0.025]) for (const v of [-0.0128, 0.0128]) cans.push([u, v]);
    cans.sort((a, c) => b.depth(a[0], a[1]) - b.depth(c[0], c[1]));
    for (const [u, v] of cans) {
      b.cyl(u, v, 0, 0.034, 0.0118, lit ? '#b8ff5c' : LIME, lit, false);
      b.disc(u, v, 0.034, 0.0118, b.col('#c4ee6a', 1, lit));
      b.disc(u, v, 0.0342, 0.0088, b.col('#cdd5da'));
      if (b.px >= 96) b.ring(u, v, 0.03, 0.0125, b.rgba('#f4fbff', 0.75), 0.002, 0.6);
    }
    // The recall tag, tied to the near end of the carrier.
    if (b.px >= 70) {
      const near = b.depth(0.04, 0) > b.depth(-0.04, 0) ? 1 : -1;
      b.card(near * 0.046, 0.006, 0.007, 0.005, 0.3, 0.02, b.col('#e2463a'));
    }
  },

  // Six lime cans in a ring carrier, glowing faintly, with a red recall tag tied on.
  icon(g, px) {
    g.save();
    g.fillStyle = rad(g, 53, 54, 4, 50, ['rgba(186,255,92,0.5)', 'rgba(186,255,92,0.18)', 'rgba(186,255,92,0)']);
    g.fillRect(0, 0, 100, 100);
    iconShadow(g, 55, 84, 36, 6);
    for (const [cx, cy] of [[38, 29], [56, 29], [74, 29], [30, 41], [48, 41], [66, 41]]) sodaCan(g, cx, cy, px);
    // The recall tag on a string from the carrier.
    g.strokeStyle = '#e8e2d0';
    g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(74, 44); g.quadraticCurveTo(80, 50, 81, 58); g.stroke();
    g.save();
    g.translate(81, 58);
    g.rotate(1.35);
    shape(g, tagPath(17, 12), lin(g, 0, -6, 17, 6, ['#ff6a55', '#c92a22']), 1.2);
    // A warning triangle, no words.
    g.fillStyle = '#fff4d8';
    g.beginPath(); g.moveTo(6.5, 4); g.lineTo(14, 4); g.lineTo(10.25, -3.6); g.closePath(); g.fill();
    if (px >= 56) {
      g.fillStyle = '#c92a22';
      g.fillRect(9.7, -1.2, 1.1, 2.8);
    }
    g.restore();
    g.restore();
  },
};

export const SHOP_ITEMS: readonly ItemArt[] = [DECK, GNOME, SODA];
