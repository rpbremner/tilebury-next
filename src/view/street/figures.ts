/* The people of the street art, painted for a one-tile sprite round the tile's middle.

   The complainers and artists are the approved Factory Row costumes (scripts/factory-row/people.js
   at a091941), painted straight into the sprite instead of an overlay canvas: Karens with a
   blonde bob, green sweater, gold earrings, necklace, pendant and bracelet, a handbag with a gold
   clasp and a gross mustard form or the stained sheet; hippie artists with long hair, a headband,
   tie-dye and paint-flecked flares, carrying nothing. Rioters are ordinary residents in work
   shirts and hoodies with a pumping fist, a torch, a pitchfork, a placard or a tomato.

   Drawing units are the playtest's: feet at (0, 0), the top of the head near -51, 48 units to
   FIGURE_RATIO of a tile's width (13.4 px at the default zoom of 40, as in the playtest). Every
   color goes through the painter, so the night sprite darkens with the town and a torch glows
   only in a LIGHT_LIT sprite. */
import { ZK } from '../../core/config.js';
import type { Painter } from '../farms/model.ts';
import { FAN_HOP, FAN_PROP, ROLE, type Role } from './looks.ts';
import {
  BAGS, BANDS, BOBS, CAPS, DENIM, DYE, FLAME, FORM, FORM_EDGE, FORM_INK, GOLD, GOLD_DARK, GREENS, HAIR, HOME_DARK,
  HOME_RED, HOME_WHITE, IRON, IRON_DARK, PAPER_BAG, PAPER_BAG_DARK, PLACARDS, SCRAWL, SHIRTS, SKINS, SLACKS, STAINED,
  STAINED_EDGE, TOMATO, TROUSERS, WOOD,
} from './palette.ts';

export const FIGURE_RATIO = 0.335;
const UNITS = 48;

type G = CanvasRenderingContext2D;

// Colors as the painter shades them: darkened at night, and glowing only in a lit sprite.
interface Ink { col(hex: string): string; flame(hex: string): string; night: boolean; glow: boolean }

function inkOf(p: Painter): Ink {
  const glow = !!p.night && !!p.lights;
  return { col: (hex) => p.col(hex), flame: (hex) => (glow || !p.night ? p.lit(hex) : p.col(hex)), night: !!p.night, glow };
}

function circle(g: G, fill: string, x: number, y: number, r: number): void {
  g.fillStyle = fill;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

function stroke(g: G, color: string, width: number, pts: readonly number[]): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}

function shadow(g: G): void {
  g.fillStyle = 'rgba(18,28,39,0.25)';
  g.beginPath(); g.ellipse(3, 0, 14, 5.5, 0, 0, 2 * Math.PI); g.fill();
}

// Two trouser legs. step is +1, 0 or -1: which foot is forward and lifted.
function legs(g: G, ink: Ink, fill: string, width: number, step: number, flecks: boolean): void {
  for (const side of [-1, 1]) {
    const foot = side * 5 + side * step * 3, bottom = -Math.max(0, side * step) * 3;
    g.fillStyle = ink.col(fill);
    g.beginPath(); g.moveTo(side * 5 - 4, -18); g.lineTo(side * 5 + 4, -18);
    g.lineTo(foot + width, bottom); g.lineTo(foot - width, bottom); g.fill();
    if (flecks) {
      circle(g, ink.col('#ffd84d'), foot - 1, -6, 1.3);
      circle(g, ink.col('#f7f5ef'), foot + 2, -13, 1.6);
    }
  }
}

function torso(g: G, ink: Ink, sleeves: string | CanvasGradient, body: string | CanvasGradient): void {
  g.fillStyle = sleeves;
  g.fillRect(-11, -34, 22, 13);
  g.fillStyle = body;
  g.fillRect(-9, -35, 18, 18);
  g.fillStyle = ink.night ? 'rgba(6,10,24,0.24)' : 'rgba(18,23,32,0.2)';
  g.fillRect(0, -35, 9, 18);
}

// The blonde bob, asymmetric, flipped for half the costumes, with gold earrings from the front.
function bob(g: G, ink: Ink, i: number, away: boolean): void {
  const hair = ink.col(BOBS[i % 4]);
  g.save();
  g.translate(0, -40.5);
  if (i % 2) g.scale(-1, 1);
  g.fillStyle = hair;
  g.beginPath();
  if (away) {
    g.moveTo(-9, 1); g.lineTo(-9, -4); g.lineTo(-6, -7); g.lineTo(-4, -11);
    g.lineTo(-1, -7); g.lineTo(1.6, -11.5); g.lineTo(4, -7); g.lineTo(7, -9.5);
    g.lineTo(9, -3); g.lineTo(8.5, 1); g.quadraticCurveTo(0, 4, -9, 1); g.fill();
  } else {
    g.moveTo(-8.6, 6.2); g.lineTo(-9.3, -2.6);
    g.quadraticCurveTo(-8.8, -11.4, 0, -11); g.quadraticCurveTo(9.1, -10.8, 8.5, -2);
    g.lineTo(7.3, 2.3); g.closePath(); g.fill();
    circle(g, ink.col(SKINS[[4, 0, 1][i % 3]]), 0.5, 0.8, 5.6);
    g.fillStyle = hair;
    g.beginPath(); g.moveTo(-6.5, -6.2); g.quadraticCurveTo(1.3, -7.2, 6.2, -2.9);
    g.lineTo(4, -1.6); g.quadraticCurveTo(-0.7, -3.6, -5.9, -0.6); g.fill();
    for (const x of [-6, 6]) circle(g, ink.col(GOLD), x, 3.4, 1.7);
  }
  g.lineCap = 'butt';
  stroke(g, ink.col(GOLD_DARK), 1.2, [-8, -5, -7.6, 4.5]);
  stroke(g, ink.col(GOLD_DARK), 1.2, [-1, -9, 4, -5.5]);
  g.restore();
}

function longHair(g: G, ink: Ink, i: number, away: boolean): void {
  const hair = ink.col(HAIR[i % 6]);
  g.fillStyle = hair;
  g.beginPath(); g.arc(0, -41, 7.5, Math.PI, 2 * Math.PI);
  g.lineTo(7.5, -26); g.lineTo(3.6, -26);
  if (!away) { g.lineTo(4, -41); g.lineTo(-4, -41); }
  g.lineTo(-3.6, -26); g.lineTo(-7.5, -26); g.fill();
  if (!away) {
    circle(g, ink.col(SKINS[i % 6]), 0, -40, 5.3);
    if (i % 2 === 0) {
      g.fillStyle = hair;
      g.beginPath(); g.arc(0, -39.5, 5.1, 0, Math.PI); g.fill();
    }
  }
  g.fillStyle = ink.col(BANDS[i % 5]);
  g.fillRect(-7.2, -44, 14.4, 2.6);
}

function karen(g: G, ink: Ink, i: number, away: boolean, step: number): void {
  legs(g, ink, SLACKS[i % 3], 4, step, false);
  const shirt = ink.col(GREENS[i % 5]);
  torso(g, ink, shirt, shirt);
  bob(g, ink, i, away);
  if (!away) {
    g.lineCap = 'butt';
    g.strokeStyle = ink.col(GOLD); g.lineWidth = 1.6;
    g.beginPath(); g.arc(0, -36, 6, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    circle(g, ink.col(GOLD), 0, -30, 2);
    g.fillStyle = ink.col(GOLD); g.fillRect(9, -24, 3, 2.8);
  }
  stroke(g, ink.col('#754f33'), 1.8, [-7, -32, -14, -25]);
  g.fillStyle = ink.col(BAGS[i % 4]);
  g.beginPath(); g.moveTo(-18, -25); g.lineTo(-10, -25); g.lineTo(-8, -16); g.lineTo(-20, -16); g.fill();
  g.fillStyle = ink.col(GOLD); g.fillRect(-15.5, -23, 3, 2);
}

function artist(g: G, ink: Ink, i: number, away: boolean, step: number): void {
  legs(g, ink, DENIM[i % 3], 6.8, step, true);
  const dye = DYE[i % 4], grad = g.createRadialGradient(-2, -26, 0, -2, -26, 13);
  dye.forEach((c, k) => grad.addColorStop(k / 3, ink.col(c)));
  torso(g, ink, ink.col(dye[1]), grad);
  longHair(g, ink, i, away);
}

function form(g: G, ink: Ink, raise: number): void {
  g.save();
  g.translate(12 - 4 * raise, -31 - 22 * raise);
  g.rotate(-0.12);
  g.fillStyle = ink.col(FORM); g.fillRect(0, 0, 16, 19);
  g.strokeStyle = ink.col(FORM_EDGE); g.lineWidth = 2; g.strokeRect(0, 0, 16, 19);
  g.fillStyle = ink.col(FORM_INK); g.fillRect(3, 4, 9, 1.7); g.fillRect(3, 8, 6, 1);
  g.restore();
}

function sheet(g: G, ink: Ink, raise: number): void {
  g.save();
  g.translate(6, -26 - 12 * raise);
  g.fillStyle = ink.col(STAINED);
  g.beginPath(); g.moveTo(-20, 0); g.lineTo(21, 0); g.lineTo(25, 25);
  g.quadraticCurveTo(0, 33, -25, 25); g.closePath(); g.fill();
  g.strokeStyle = ink.col(STAINED_EDGE); g.lineWidth = 1.7; g.stroke();
  g.beginPath(); g.moveTo(-6, 3); g.lineTo(-8, 22); g.stroke();
  g.restore();
}

// ---- Rioters ----------------------------------------------------------------------------

// A sleeve from the shoulder to a hand, with a bare fist at the end.
function arm(g: G, ink: Ink, shirt: string, skin: string, sx: number, hx: number, hy: number): void {
  g.lineCap = 'round';
  stroke(g, shirt, 5.2, [sx, -32, hx, hy]);
  circle(g, skin, hx, hy, 3.1);
}

function resident(g: G, ink: Ink, i: number, away: boolean, step: number, shout: boolean): { shirt: string; skin: string } {
  legs(g, ink, TROUSERS[i % 4], 4.6, step, false);
  for (const side of [-1, 1]) {
    const foot = side * 5 + side * step * 3, bottom = -Math.max(0, side * step) * 3;
    g.fillStyle = ink.col('#2a2420');
    g.beginPath(); g.ellipse(foot, bottom - 0.6, 4.4, 1.8, 0, 0, Math.PI * 2); g.fill();
  }
  const shirt = ink.col(SHIRTS[i % 8]), skin = ink.col(SKINS[(i * 5 + 1) % 6]);
  torso(g, ink, shirt, shirt);
  if (i % 4 === 1) {
    // A hoodie's hood bunched at the neck.
    g.fillStyle = ink.col('#4a4e55');
    g.fillRect(-6, -37, 12, 4);
  }
  circle(g, skin, 0.5, -40, 5.6);
  const hair = ink.col(HAIR[(i + 3) % 6]);
  if (i % 3 === 0) {
    // A ball cap, its brim forward.
    g.fillStyle = ink.col(CAPS[i % 4]);
    g.beginPath(); g.arc(0.5, -42, 6, Math.PI, 2 * Math.PI); g.fill();
    if (!away) g.fillRect(-1, -43, 9.5, 2.2);
  } else {
    g.fillStyle = hair;
    g.beginPath(); g.arc(0.5, -42, 6, Math.PI * 0.95, Math.PI * 2.05);
    if (away) g.lineTo(6.5, -37);
    g.closePath(); g.fill();
    if (away) { g.beginPath(); g.ellipse(0.5, -39, 6, 4.5, 0, 0, Math.PI * 2); g.fill(); }
  }
  if (!away) {
    // Furrowed brows and, mid-chant, an open mouth.
    g.lineCap = 'round';
    stroke(g, ink.col('#2a1d16'), 1.1, [-3.4, -42.6, -0.6, -41.4]);
    stroke(g, ink.col('#2a1d16'), 1.1, [1.6, -41.4, 4.4, -42.6]);
    g.fillStyle = ink.col('#3a1212');
    g.beginPath(); g.ellipse(1.6, -37.4, 1.7, shout ? 1.8 : 0.7, 0, 0, Math.PI * 2); g.fill();
  }
  return { shirt, skin };
}

function torchFlame(g: G, ink: Ink, x: number, y: number, flicker: number): void {
  if (ink.glow) {
    const halo = g.createRadialGradient(x, y - 6, 0, x, y - 6, 16);
    halo.addColorStop(0, 'rgba(255,190,90,0.55)');
    halo.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = halo;
    g.fillRect(x - 16, y - 22, 32, 32);
  }
  const h = 13 + 2.5 * flicker, w = 5.2 - 0.6 * flicker;
  g.fillStyle = ink.flame(FLAME[3]);
  g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w, y - h * 0.6, x + 0.8 * flicker, y - h);
  g.quadraticCurveTo(x + w, y - h * 0.55, x + w, y); g.closePath(); g.fill();
  g.fillStyle = ink.flame(FLAME[1]);
  g.beginPath(); g.moveTo(x - w * 0.55, y); g.quadraticCurveTo(x - w * 0.5, y - h * 0.45, x, y - h * 0.68);
  g.quadraticCurveTo(x + w * 0.55, y - h * 0.4, x + w * 0.55, y); g.closePath(); g.fill();
  circle(g, ink.flame(FLAME[0]), x, y - 2.2, 1.8);
}

function rioter(g: G, ink: Ink, role: Role, i: number, away: boolean, pose: number, raise: number): void {
  // Pose 0 and 2 are the chant's beat (arms high, a stamp); 1 and 3 between beats.
  const beat = pose % 2 === 0, step = pose === 0 ? 1 : pose === 2 ? -1 : 0, lift = beat ? 0 : 5;
  const { shirt, skin } = resident(g, ink, i, away, step, beat);
  switch (role) {
    case ROLE.FIST:
      arm(g, ink, shirt, skin, -8, -10, -21);
      arm(g, ink, shirt, skin, 8, 10.5, -59 + lift);
      break;
    case ROLE.TORCH: {
      arm(g, ink, shirt, skin, -8, -10, -21);
      const hx = 10, hy = -56 + lift * 0.6;
      g.lineCap = 'round';
      stroke(g, ink.col(WOOD), 2.4, [hx - 1, hy + 5, hx + 2, hy - 13]);
      g.fillStyle = ink.col('#5a3a24');
      g.fillRect(hx - 0.8, hy - 17, 5, 5);
      arm(g, ink, shirt, skin, 8, hx, hy);
      torchFlame(g, ink, hx + 1.7, hy - 16.5, pose === 1 ? 1 : pose === 3 ? 0.4 : 0);
      break;
    }
    case ROLE.FORK: {
      const jab = beat ? -5 : 0;
      g.lineCap = 'round';
      stroke(g, ink.col(WOOD), 2.3, [-6, -18 + jab, 13, -76 + jab]);
      const tx = 13.6, ty = -77 + jab, metal = ink.col(ink.night ? IRON_DARK : IRON);
      stroke(g, metal, 2, [tx - 6.5, ty + 2.4, tx + 6.5, ty - 1.6]);
      for (const k of [-6, 0, 6]) stroke(g, metal, 1.8, [tx + k, ty + 1.9 - k * 0.3, tx + k + 1.6, ty - 9.5 - k * 0.3]);
      arm(g, ink, shirt, skin, -8, -3.5, -28 + jab);
      arm(g, ink, shirt, skin, 8, 8, -58 + jab);
      break;
    }
    case ROLE.SIGN: {
      const bob = beat ? -4 : 0, board = ink.col(PLACARDS[i % 3]);
      g.lineCap = 'round';
      stroke(g, ink.col(WOOD), 2.2, [0.5, -34, 0.5, -74 + bob]);
      g.fillStyle = board;
      g.fillRect(-13, -94 + bob, 27, 19);
      g.strokeStyle = ink.col('#8a7a62'); g.lineWidth = 1.2; g.strokeRect(-13, -94 + bob, 27, 19);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const pen = ink.col(SCRAWL[i % 3]);
      if (i % 3 === 1) {
        // An unhappy face, the town's own mood.
        g.strokeStyle = pen; g.lineWidth = 1.8;
        g.beginPath(); g.arc(0.5, -84.5 + bob, 6.4, 0, Math.PI * 2); g.stroke();
        circle(g, pen, -1.8, -86.5 + bob, 1.1);
        circle(g, pen, 2.8, -86.5 + bob, 1.1);
        g.beginPath(); g.arc(0.5, -79.3 + bob, 3.4, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();
      } else {
        // Hand lettering too small to read: the shape of slogans, not words.
        stroke(g, pen, 2.2, [-9, -88 + bob, -6, -91 + bob, -3, -87 + bob, 0, -91 + bob, 3, -87 + bob, 6, -91 + bob, 9.5, -88 + bob]);
        stroke(g, pen, 1.8, [-8, -81 + bob, -2, -84 + bob, 4, -80 + bob, 9, -83 + bob]);
      }
      arm(g, ink, shirt, skin, -8, -5, -66 + bob);
      arm(g, ink, shirt, skin, 8, 6, -66 + bob);
      break;
    }
    case ROLE.THROW: {
      // raise 0 to 2/3 winds the tomato back past the head; 1 is the release, the hand empty.
      arm(g, ink, shirt, skin, -8, -11, -28);
      if (raise < 0.99) {
        const t = raise * 1.5, hx = 6 - 20 * t, hy = -44 - 10 * t;
        arm(g, ink, shirt, skin, 8, hx, hy);
        circle(g, ink.col(TOMATO), hx - 1.5, hy - 3.6, 3.8);
        g.fillStyle = ink.col('#3f8f3a'); g.fillRect(hx - 2.4, hy - 8, 2, 2);
      } else {
        arm(g, ink, shirt, skin, 8, 16, -46);
      }
      break;
    }
  }
}

// ---- Fans ---------------------------------------------------------------------------------

// Most fans wear the home shirt; a few the white one or whatever they came in.
function fanShirt(i: number): string {
  return i % 4 === 3 ? SHIRTS[(i * 3 + 1) % SHIRTS.length] : i % 4 === 1 ? HOME_WHITE : HOME_RED;
}

// A knitted scarf from (x0, y0) to (x1, y1), `width` across, in red with white bars.
function scarf(g: G, ink: Ink, x0: number, y0: number, x1: number, y1: number, width: number): void {
  const bars = 5, dx = (x1 - x0) / bars, dy = (y1 - y0) / bars;
  g.lineCap = 'butt';
  for (let k = 0; k < bars; k++) {
    stroke(g, ink.col(k % 2 ? HOME_WHITE : HOME_RED), width, [x0 + dx * k, y0 + dy * k, x0 + dx * (k + 1) + dx * 0.02, y0 + dy * (k + 1) + dy * 0.02]);
  }
}

function fan(g: G, ink: Ink, i: number, away: boolean, step: number, prop: number): void {
  const glum = prop === FAN_PROP.GLUM;
  legs(g, ink, i % 3 === 2 ? DENIM[i % 3] : TROUSERS[i % 4], 4.6, step, false);
  for (const side of [-1, 1]) {
    const foot = side * 5 + side * step * 3, bottom = -Math.max(0, side * step) * 3;
    g.fillStyle = ink.col('#2a2420');
    g.beginPath(); g.ellipse(foot, bottom - 0.6, 4.4, 1.8, 0, 0, Math.PI * 2); g.fill();
  }
  const shirt = ink.col(fanShirt(i)), skin = ink.col(SKINS[(i * 5 + 2) % 6]);
  torso(g, ink, shirt, shirt);
  // Arms first, so a raised scarf or a bag's handle sits over the sleeve.
  switch (prop) {
    case FAN_PROP.CHEER:
      arm(g, ink, shirt, skin, -8, -10, -59);
      arm(g, ink, shirt, skin, 8, 11, -59);
      break;
    case FAN_PROP.BAG:
      arm(g, ink, shirt, skin, -8, -10.5, -21);
      arm(g, ink, shirt, skin, 8, 11, -22);
      break;
    default:
      arm(g, ink, shirt, skin, -8, glum ? -9 : -10.5, glum ? -19 : -21);
      arm(g, ink, shirt, skin, 8, glum ? 9.5 : 10.5, glum ? -19 : -21);
  }
  // The scarf round the neck, its ends down the chest.
  scarf(g, ink, -7.5, -34.5, 7.5, -34.5, 3.4);
  if (!away && prop !== FAN_PROP.CHEER) {
    scarf(g, ink, -3, -33, -3.6, glum ? -20 : -23, 2.6);
    scarf(g, ink, 2.6, -33, 3.4, glum ? -21 : -24.5, 2.6);
  }
  const hy = glum ? -38.6 : -40;
  circle(g, skin, 0.5, hy, 5.6);
  if (i % 3 === 0) {
    // A bobble hat in the club's colors.
    g.fillStyle = ink.col(HOME_RED);
    g.beginPath(); g.arc(0.5, hy - 2, 6, Math.PI, 2 * Math.PI); g.fill();
    g.fillStyle = ink.col(HOME_WHITE);
    g.fillRect(-5.5, hy - 3.4, 12, 2.2);
    circle(g, ink.col(HOME_WHITE), 0.5, hy - 8.6, 2.3);
  } else {
    const hair = ink.col(HAIR[(i + 1) % 6]);
    g.fillStyle = hair;
    g.beginPath(); g.arc(0.5, hy - 2, 6, Math.PI * 0.95, Math.PI * 2.05);
    if (away) g.lineTo(6.5, hy + 3);
    g.closePath(); g.fill();
    if (away) { g.beginPath(); g.ellipse(0.5, hy + 1, 6, 4.5, 0, 0, Math.PI * 2); g.fill(); }
  }
  if (!away) {
    // A shout, a grin or a long face.
    g.lineCap = 'round';
    if (prop === FAN_PROP.CHEER) {
      g.fillStyle = ink.col('#3a1212');
      g.beginPath(); g.ellipse(1.6, hy + 2.6, 1.8, 1.9, 0, 0, Math.PI * 2); g.fill();
    } else {
      g.strokeStyle = ink.col('#3a1212'); g.lineWidth = 1.1;
      g.beginPath();
      if (glum) g.arc(1.6, hy + 4.6, 2, 1.2 * Math.PI, 1.8 * Math.PI);
      else g.arc(1.6, hy + 1.6, 2, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
    }
  }
  if (prop === FAN_PROP.CHEER) scarf(g, ink, -12, -62, 13, -62.5, 4.2);
  if (prop === FAN_PROP.BAG) {
    // A paper bag from the shop, by its handles.
    g.fillStyle = ink.col(PAPER_BAG);
    g.fillRect(8, -21, 8.5, 9.5);
    g.fillStyle = ink.col(PAPER_BAG_DARK);
    g.fillRect(8, -21, 8.5, 1.6);
    g.strokeStyle = ink.col(HOME_DARK); g.lineWidth = 1;
    g.beginPath(); g.arc(12.2, -21, 2.4, Math.PI, 2 * Math.PI); g.stroke();
  }
}

// One person standing at local (x, y, z) of the painter's own (unturned) coordinates, as seen in
// view `view`: 1 and 2 face the camera, 0 and 3 show the back; 2 and 3 face left. pose: walkers
// 0, 1, 2 (left step, together, right step); rioters 0-3 (beat, between, beat, between); a fan's
// FAN_HOP is a jump with both feet off the ground.
export function drawFigure(p: Painter, x: number, y: number, z: number, role: Role, costume: number,
  raise: number, pose: number, view: number, ratio = FIGURE_RATIO): void {
  const g = p.g as G, ink = inkOf(p), u = ratio * p.B / UNITS;
  const flip = view === 2 || view === 3 ? -1 : 1, away = view === 0 || view === 3;
  g.save();
  g.translate(p.X(x, y), p.Y(x, y, z));
  g.scale(u * flip, u);
  g.lineJoin = 'round';
  shadow(g);
  const i = costume & 7, step = pose === 0 ? 1 : pose === 2 ? -1 : 0;
  switch (role) {
    case ROLE.ARTIST: artist(g, ink, i, away, step); break;
    case ROLE.NEIGHBOR: karen(g, ink, i, away, step); break;
    case ROLE.FORM: karen(g, ink, i, away, step); form(g, ink, raise); break;
    case ROLE.SHEET: karen(g, ink, i, away, step); sheet(g, ink, raise); break;
    case ROLE.FAN:
      if (pose === FAN_HOP) g.translate(0, -5);
      fan(g, ink, i, away, step, Math.round(raise * 3));
      break;
    default: rioter(g, ink, role, i, away, pose, raise);
  }
  g.restore();
}

// The top of a figure's sprite above its feet, in world height units: walkers with a raised form,
// rioters with a placard held high, a hopping fan with the scarf overhead.
export function figureHeadroom(role: Role, ratio = FIGURE_RATIO): number {
  const units = role === ROLE.FAN ? 72 : role >= ROLE.FIST ? 98 : 56;
  return units * ratio / UNITS / ZK;
}
