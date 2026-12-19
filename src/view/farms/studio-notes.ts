/* The Music Production Studio's animation (studio.ts): music notes pouring out of the cupola on
   the beat, swaying as they rise and fading, in bright colors that glow at night; the barn
   thumping to the beat; and at night a violet glow round the cupola, pumping with the music.
   Everything is a pure function of the game clock. */
import { ZK } from '../../core/config.js';
import { hash01, hexRgb, rgbCss, smoothstep } from '../../core/util.js';
import { PROP_RANGE, fxSlot, propLook, type FxFrame, type FxItem, type Painter, type PropArt } from './model.ts';
import { ctx } from './outcome-parts.ts';

const NOTE = PROP_RANGE.STUDIO, GLOW = PROP_RANGE.STUDIO + 1;
const BEAT = 0.5;                         // seconds a beat: 120 beats a minute of game time
const LIFE = 5, RISE = 0.48;              // seconds a note lasts, and how fast it climbs
// A note prop's glyph is painted at its canvas anchor, which the renderer puts this far above the
// item's point (the back corner of a one-tile canvas, a quarter tile up the screen).
const LIFT = 0.25 / ZK;

const COLORS = ['#ff4f8b', '#ffc93c', '#3ec7ff', '#7ee35a', '#b07cff', '#ff8a3d'];
const ORDER = [0, 2, 1, 4, 3, 5];
const TILTS = [-0.36, -0.13, 0.13, 0.36];
const GLYPHS = 4;   // an eighth note, two beamed eighths, a sixteenth, two beamed sixteenths

// ---- The props --------------------------------------------------------------------------------

function head(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.moveTo(x + 7.2, y);
  g.ellipse(x, y, 7.4, 5.4, -0.45, 0, Math.PI * 2);
}

// The glyph's outline as a path about its middle, in glyph units (u pixels each: a little under a
// hundredth of a tile).
function glyphPath(g: CanvasRenderingContext2D, glyph: number): void {
  g.beginPath();
  if (glyph === 0 || glyph === 2) {
    head(g, -5.5, 10);
    g.rect(0, -20, 3.2, 29);
    g.moveTo(3.2, -20); g.bezierCurveTo(5, -12.5, 14.5, -11.5, 11, -0.5); g.bezierCurveTo(10.5, -7, 7, -9.5, 3.2, -11.5); g.closePath();
    if (glyph === 2) { g.moveTo(3.2, -12.5); g.bezierCurveTo(5, -5, 14.5, -4, 11, 7); g.bezierCurveTo(10.5, 0.5, 7, -2, 3.2, -4); g.closePath(); }
    return;
  }
  head(g, -11.5, 12);
  head(g, 8, 8);
  g.rect(-5.4, -14, 3.2, 25);
  g.rect(14.1, -18, 3.2, 25);
  g.moveTo(-5.4, -14); g.lineTo(17.3, -18); g.lineTo(17.3, -11.5); g.lineTo(-5.4, -7.5); g.closePath();
  if (glyph === 3) { g.moveTo(-5.4, -4.5); g.lineTo(17.3, -8.5); g.lineTo(17.3, -3); g.lineTo(-5.4, 1); g.closePath(); }
}

// A music note, big enough to read at the game's normal zoom (never under about 17 pixels tall, so
// it is a little bigger for its building when zoomed out), upright to the screen whatever the view,
// tilted by `frame` as it sways. By day a bright color with a dark edge; at night it glows.
function paintNote(p: Painter, variant: number, frame: number): void {
  const g = ctx(p), glyph = (variant >> 3) % GLYPHS, hex = COLORS[(variant & 7) % COLORS.length];
  const u = Math.max(p.B * 0.0085, 0.47), glow = p.night && p.lights;
  g.save();
  g.translate(p.ax, p.ay);
  g.scale(u, u);
  if (glow) {
    const gr = g.createRadialGradient(0, -2, 0, 0, -2, 30), c = hexRgb(hex);
    gr.addColorStop(0, rgbCss(c, 0.55));
    gr.addColorStop(0.45, rgbCss(c, 0.2));
    gr.addColorStop(1, rgbCss(c, 0));
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, -2, 30, 0, Math.PI * 2); g.fill();
  }
  g.rotate(TILTS[frame & 3]);
  glyphPath(g, glyph);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(2.6, 2 / u);
  g.strokeStyle = glow ? 'rgba(30,12,48,0.55)' : 'rgba(38,26,58,0.9)';
  g.stroke();
  g.fillStyle = glow ? p.lit(hex, 1.15) : p.col(hex);
  g.fill();
  // A highlight on the head.
  g.fillStyle = glow ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.55)';
  g.beginPath();
  if (glyph === 0 || glyph === 2) g.ellipse(-8, 8, 2.6, 1.5, -0.45, 0, Math.PI * 2);
  else { g.ellipse(-14, 10, 2.6, 1.5, -0.45, 0, Math.PI * 2); g.ellipse(5.5, 6, 2.6, 1.5, -0.45, 0, Math.PI * 2); }
  g.fill();
  g.restore();
}

// The cupola's light at night: a soft violet glow round it that pumps with the beat; nothing by day.
function paintGlow(p: Painter): void {
  if (!(p.night && p.lights)) return;
  const g = ctx(p), R = 0.42 * p.B;
  const gr = g.createRadialGradient(p.ax, p.ay, 0, p.ax, p.ay, R);
  gr.addColorStop(0, 'rgba(255,150,230,0.6)');
  gr.addColorStop(0.4, 'rgba(190,110,255,0.25)');
  gr.addColorStop(1, 'rgba(160,90,255,0)');
  g.fillStyle = gr;
  g.beginPath(); g.arc(p.ax, p.ay, R, 0, Math.PI * 2); g.fill();
}

export const NOTE_PROPS: readonly PropArt[] = [
  { type: NOTE, size: 1, height: 0.9, paint: paintNote },
  { type: GLOW, size: 1, height: 0.8, paint: (p) => paintGlow(p) },
];

// ---- The animation ----------------------------------------------------------------------------

// How hard the beat lands this moment: 1 on the beat, falling away fast; louder on beats one and
// three of each bar.
export function beat(t: number): number {
  const b = Math.floor(t / BEAT), into = t - b * BEAT, accent = (b & 3) === 0 ? 1 : (b & 1) === 0 ? 0.8 : 0.5;
  return accent * Math.exp(-into * 13);
}

// The barn's thump: a quick squash on each beat, two percent at most. (The renderer scales the
// whole sprite about its back corner, so the plot's front edge moves too; more would show.)
export function thump(t: number): number { return 1 - 0.02 * beat(t); }

export interface Emitter { x: number; y: number; z: number; seed: number }

// The notes in the air from the emitters (the cupolas' tops), written into out from slot k;
// returns the next free slot. The cupolas take turns: one note leaves on each beat and now and
// then one on the half beat between. The oldest are drawn first so the newest come out in front.
// No music plays in a studio without staff.
export function noteStream(f: FxFrame, emitters: readonly Emitter[], out: FxItem[], k: number): number {
  if (!f.lights) return k;
  const step = BEAT / 2, slots = Math.ceil(LIFE / step), pulse = beat(f.t), n = emitters.length;
  const now = Math.floor(f.t / step);
  for (let j = slots; j >= 0; j--) {
    const i = now - j, age = f.t - i * step;
    if (age < 0 || age >= LIFE) continue;
    const em = emitters[(((i >> 1) % n) + n) % n];
    if ((i & 1) !== 0 && hash01(i, 1, em.seed) < 0.7) continue;
    const ang = hash01(i, 2, em.seed) * Math.PI * 2, drift = 0.08 + 0.1 * hash01(i, 3, em.seed);
    const h = hash01(i, 4, em.seed), spin = (h < 0.5 ? -1 : 1) * (1.2 + h * 0.9), phase = hash01(i, 5, em.seed) * Math.PI * 2;
    const sway = 0.26 * smoothstep(0, 1.6, age), a = phase + spin * age, s = Math.sin(a);
    const pop = Math.min(1, age / 0.3), back = 1 + 2.7 * Math.pow(pop - 1, 3) + 1.7 * Math.pow(pop - 1, 2);
    const gh = hash01(i, 6, em.seed), glyph = gh < 0.4 ? 0 : gh < 0.75 ? 1 : gh < 0.88 ? 2 : 3;
    const color = ORDER[((i % 6) + 6) % 6];
    const it = fxSlot(out, k++);
    it.kind = 'prop';
    it.x = em.x + Math.cos(ang) * drift * age + sway * Math.cos(a);
    it.y = em.y + Math.sin(ang) * drift * age + sway * s;
    it.z = em.z + 0.12 * back + RISE * age - LIFT;
    it.alpha = smoothstep(0, 0.1, age) * (1 - smoothstep(LIFE * 0.55, LIFE, age));
    it.scaleY = (0.3 + 0.7 * back) * (1 + 0.08 * pulse);
    it.radius = 0.1;
    it.look = propLook(NOTE, glyph * 8 + color, 1, Math.min(3, Math.floor((s + 1) * 2)), 0);
  }
  return k;
}

// The glow round each cupola at night, pumping with the beat. It sits on top of the building, so
// it shows from every side (a light on the ground in front would show through the barn from behind).
export function cupolaGlow(f: FxFrame, emitters: readonly Emitter[], out: FxItem[], k: number): number {
  if (!(f.night > 0.05 && f.lights)) return k;
  for (let e = 0; e < emitters.length; e++) {
    const em = emitters[e], it = fxSlot(out, k++);
    it.kind = 'prop'; it.x = em.x; it.y = em.y; it.z = em.z - 0.08 - LIFT; it.radius = 0.1; it.scaleY = 1;
    it.alpha = Math.min(1, f.night) * (0.45 + 0.55 * beat(f.t));
    it.look = propLook(GLOW, 0, 1, 0, 0);
  }
  return k;
}
