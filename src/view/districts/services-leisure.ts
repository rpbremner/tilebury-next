/* Going out: a seaside pier, a hilltop observatory and an opera house.

   Boardwalk (3x3): a timber deck of striped stalls over a strip of sand and the sea, which runs
   across the front. Looks: 0, a pier with a carousel at its end and a Ferris wheel of eight gondolas,
   which turns an eighth of the way round in a loop. 1, a white timber roller coaster that dips out
   over the waves. Open: a few on the sand. Busy: high summer. Closed: boarded up for the winter, one
   person walking a dog. Event: the cotton-candy machine has burst its stall, and the ride is winding
   the floss up like a stick. Scene 1: factory smoke has drifted over the top of the ride, where the
   riders hold up umbrellas; they fold them again on the way down.

   Observatory (2x2): a hill of grass and rock, a winding path and as little light as possible. Looks:
   0, a brick rotunda with a white dome, a brass telescope and a long low wing. 1, a copper dome and two
   silver ones over a bow of glass in the hillside. Open: an astronomer or two. Busy: the public, with
   red flashlights. Closed: the shutters shut. Event: everyone lies on the grass, and at night there are
   meteors. Scene 0: the telescopes point at the sky. Scenes 1 to 4: they're level, aimed at -y, +x, +y
   or -x, where somebody has built tall homes, and sliding into focus while the astronomers line up.
   The signboard by the path keeps up with what there is to see.

   Opera House (3x3). Looks: 0, a gilded old house with a green copper dome and a sweeping stair. 1, a
   white flower folded from paper over a ring of glass, lit from inside at night. Open: a few people
   and a cellist. Busy: a gala. Closed: dark, the doors barred. Event: intermission; the line for one
   door runs along the wall and across the forecourt, and one man strolls out of the other drying his
   hands. Scene 1: a valet in white gloves has parked golf carts between the limousines. */
import { convexHull, hash01, hashInt, unrotX, unrotY } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  CLOTHES, allSides, car, clearOf, ctx, faceShade, figure, glowAt, groundPoly, lot, pane, people, prism, scatter, span, staffLit, tree, wallDisc, wallShape,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { dog, gable, golfCart, neonSign, pelican, sway } from './props.ts';
import { BOX_FACES, Mesh } from './shapes.ts';

const TAU = Math.PI * 2;
type V3 = readonly [number, number, number];

// ---- Shared -----------------------------------------------------------------------------------------

function mix(a: string, b: string, t: number): string {
  const u = parseInt(a.slice(1), 16), v = parseInt(b.slice(1), 16);
  const k = (s: number) => Math.round(((u >> s) & 255) + (((v >> s) & 255) - ((u >> s) & 255)) * t);
  return `#${((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1)}`;
}
// A light's own color at opacity a, the same by day and night.
function glare(hex: string, a: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}
// A patch of color with a soft edge on the screen, `squash` times as tall as it is wide.
function soft(p: Painter, X: number, Y: number, R: number, squash: number, inner: string, outer: string, core = 0): void {
  const g = ctx(p);
  g.save(); g.translate(X, Y); g.scale(1, squash);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R);
  grad.addColorStop(core, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  g.restore();
}
// Light lying on a floor at height z.
function spill(p: Painter, x: number, y: number, z: number, r: number, hex: string, a: number): void { soft(p, p.X(x, y), p.Y(x, y, z), r * p.S, 0.5, glare(hex, a), glare(hex, 0)); }
// A bulb outdoors after dark, bright or between blinks.
function lamp(p: Painter, v: V3, r: number, hex: string, on = true): void {
  const g = ctx(p), X = p.X(v[0], v[1]), Y = p.Y(...v), R = Math.max(0.85, r * p.S);
  if (on) soft(p, X, Y, R * 3.2, 1, glare(hex, 0.6), glare(hex, 0));
  g.fillStyle = on ? p.lit(mix(hex, '#ffffff', 0.5)) : p.lit(hex, 0.6); g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
}

// How a part's colors come out: plain, or floodlit after dark while the place is open.
type Tone = (hex: string, f?: number) => string;
function washed(p: Painter, on: boolean, tint = '#7d5628', by = 0.36): Tone { return (hex, f = 1) => (on && staffLit(p) ? p.lit(mix(hex, tint, by), f * 0.84) : p.col(hex, f)); }

// How near a point is to the camera, to sort what is drawn inside one part.
function near(p: Painter, x: number, y: number, z = 0): number { return p.A(x, y) + p.Bv(x, y) + 0.8165 * z; }
// Whether the camera is on the +y side.
function fromFront(p: Painter): boolean { return near(p, 0, 1) > near(p, 0, 0); }
// How squarely a direction faces the camera: 1 straight at it, 0 edge on, below 0 away.
function facing(p: Painter, x: number, y: number, z: number): number { return 0.6124 * (near(p, x, y) - near(p, 0, 0)) + 0.5 * z; }

interface Item { readonly x: number; readonly y: number; readonly z?: number; draw(p: Painter): void }
function backToFront(p: Painter, items: readonly Item[]): void {
  for (const q of items.slice().sort((a, b) => near(p, a.x, a.y, a.z) - near(p, b.x, b.y, b.z))) q.draw(p);
}

function clipTo(p: Painter, x: number, y: number, w: number, d: number, z: number, draw: () => void): void {
  const g = ctx(p);
  g.save(); g.beginPath();
  [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].forEach(([a, b], k) => (k ? g.lineTo(p.X(a, b), p.Y(a, b, z)) : g.moveTo(p.X(a, b), p.Y(a, b, z))));
  g.closePath(); g.clip(); draw(); g.restore();
}

// The shadow that a line of steel or timber [x, y, z, ...] throws on the level zp by day.
function castLine(p: Painter, pts: readonly number[], zp: number, width: number, close = false): void {
  if (p.night) return;
  const g = ctx(p);
  g.beginPath();
  for (let k = 0; k < pts.length; k += 3) {
    const h = Math.max(0, pts[k + 2] - zp), a = p.A(pts[k], pts[k + 1]) + 0.3 * h, b = p.Bv(pts[k], pts[k + 1]) - 0.45 * h;
    if (k) g.lineTo(p.sx(a, b), p.sy(a, b, zp)); else g.moveTo(p.sx(a, b), p.sy(a, b, zp));
  }
  if (close) g.closePath();
  g.strokeStyle = 'rgba(22,34,48,0.17)'; g.lineWidth = width; g.stroke();
}

const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'] as const;
const HAIR = ['#6b4423', '#2b2018', '#d9b96b', '#9a9a9a', '#a0522d'] as const;
interface Who {
  h?: number; top?: string; legs?: string; hair?: string; skin?: string; seat?: boolean;
  gown?: boolean;                       // a skirt to the ground
  coat?: number;                        // how far down the legs the top reaches, 0 to 1
  hat?: string; tall?: boolean;         // a cap, or a top hat
  arms?: readonly [number, number];     // each arm's angle: 0 hangs down, PI points straight up
  hands?: string;                       // gloves
  bib?: string;                         // a shirt front under a tailcoat
  glow?: boolean;                       // after dark, standing in the light of an open building
}
// Someone doing something: figure() with arms, coats, gowns and hats.
function person(p: Painter, x: number, y: number, z: number, k: number, o: Who = {}): void {
  const g = ctx(p), X = p.X(x, y), H = (o.h ?? 0.2) * p.zk, Y = p.Y(x, y, z) + (o.seat ? H * 0.3 : 0), tint = washed(p, !!o.glow, '#5a3440', 0.24);
  const top = o.top ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], skin = tint(o.skin ?? SKIN[hashInt(k, 3, 5) % SKIN.length]);
  const hair = tint(o.hair ?? HAIR[hashInt(k, 13, 9) % HAIR.length]);
  if (!p.night && !o.seat) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * (o.gown ? 0.3 : 0.2), H * 0.09, 0, 0, TAU); g.fill(); }
  if (o.gown) {
    const skirt = (from: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(X + from * H * 0.09, Y - H * 0.58);
      g.quadraticCurveTo(X + from * H * 0.12, Y - H * 0.24, X + from * H * 0.27, Y - H * 0.02);
      g.quadraticCurveTo(X + (from > 0 ? H * 0.2 : 0), Y + H * 0.09, X + H * 0.27, Y - H * 0.02);
      g.quadraticCurveTo(X + H * 0.12, Y - H * 0.24, X + H * 0.09, Y - H * 0.58); g.closePath(); g.fill();
    };
    skirt(-1, tint(top)); skirt(0.25, tint(top, 0.84));
    g.fillStyle = tint(top); g.fillRect(X - H * 0.1, Y - H * 0.72, H * 0.2, H * 0.17);
    g.fillStyle = skin; g.fillRect(X - H * 0.1, Y - H * 0.78, H * 0.2, H * 0.07);
  } else {
    const legs = H * (o.seat ? 0.12 : 0.42);
    g.fillStyle = tint(o.legs ?? '#2f3d55'); g.fillRect(X - H * 0.11, Y - H * 0.42, H * 0.22, legs);
    g.fillStyle = tint(top); g.fillRect(X - H * 0.15, Y - H * 0.78, H * 0.3, H * (0.36 + 0.42 * (o.coat ?? 0)));
    if (o.bib) { g.fillStyle = tint(o.bib); g.beginPath(); g.moveTo(X - H * 0.075, Y - H * 0.78); g.lineTo(X + H * 0.075, Y - H * 0.78); g.lineTo(X, Y - H * 0.5); g.closePath(); g.fill(); }
  }
  g.fillStyle = skin; g.beginPath(); g.arc(X, Y - H * 0.89, H * 0.12, 0, TAU); g.fill();
  if (o.tall) {
    g.fillStyle = tint(o.hat ?? '#1f2227'); g.fillRect(X - H * 0.16, Y - H * 0.99, H * 0.32, H * 0.045); g.fillRect(X - H * 0.1, Y - H * 1.17, H * 0.2, H * 0.2);
  } else {
    g.fillStyle = o.hat ? tint(o.hat) : hair; g.beginPath(); g.arc(X, Y - H * 0.92, H * 0.125, Math.PI, TAU); g.fill();
    if (o.gown) { g.beginPath(); g.arc(X, Y - H * 1.03, H * 0.06, 0, TAU); g.fill(); }
  }
  if (o.arms) {
    g.lineCap = 'round'; g.lineWidth = Math.max(0.8, H * 0.09);
    o.arms.forEach((a, i) => {
      const d = i ? 1 : -1, x0 = X + d * H * 0.14, y0 = Y - H * 0.73, x1 = x0 + d * Math.sin(a) * H * 0.33, y1 = y0 + Math.cos(a) * H * 0.33;
      g.strokeStyle = o.gown ? skin : tint(top, 0.88);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.fillStyle = o.hands ? tint(o.hands) : skin; g.beginPath(); g.arc(x1, y1, H * (o.hands ? 0.085 : 0.055), 0, TAU); g.fill();
    });
    g.lineCap = 'butt';
  }
}
type Drawn = (p: Painter, x: number, y: number, k: number) => void;
// People standing at [x, y] on the ground.
function standing(m: DistrictModel, spots: readonly (readonly [number, number])[], draw: Drawn): void {
  spots.forEach(([x, y], k) => m.add(x - 0.025, y - 0.025, 0, x + 0.025, y + 0.025, 0.26, (p) => draw(p, x, y, k)));
}
// People in a line along [x, y, ...] on height z, shifting from foot to foot.
function file(m: DistrictModel, path: readonly number[], n: number, gap: number, height: number | ((x: number, y: number) => number), turn: number, seed: number, draw: Drawn): void {
  let left = 0, i = 0;
  for (let k = 0; k < n; k++) {
    let at = k * gap - left, len = 0;
    for (; i + 3 < path.length; i += 2) {
      len = Math.hypot(path[i + 2] - path[i], path[i + 3] - path[i + 1]);
      if (at <= len) break;
      left += len; at -= len;
    }
    if (i + 3 >= path.length) return;
    const t = (at + 0.008 * sway(turn, seed + k)) / len, x = path[i] + (path[i + 2] - path[i]) * t, y = path[i + 1] + (path[i + 3] - path[i + 1]) * t, z = typeof height === 'number' ? height : height(x, y);
    m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + 0.24, (p) => draw(p, x, y, k));
  }
}

// A striped cone of n panels, its rim at z, with a scalloped edge if `hem`.
function cone(p: Painter, x: number, y: number, z: number, top: number, r: number, n: number, hex: string, tone: Tone, hem = 0): void {
  const at = (k: number): [number, number] => [x + Math.cos(k / n * TAU) * r, y + Math.sin(k / n * TAU) * r];
  for (const k of Array.from({ length: n }, (_, i) => i).sort((i, j) => near(p, ...at(i + 0.5)) - near(p, ...at(j + 0.5)))) {
    const [ax, ay] = at(k), [bx, by] = at(k + 1), [mx, my] = at(k + 0.5), c = k % 2 ? '#fdf8ec' : hex, f = 0.89 + 0.14 * ((p.Bv(mx, my) - p.Bv(x, y)) - (p.A(mx, my) - p.A(x, y))) / r;
    p.poly([x, y, top, ax, ay, z, bx, by, z], tone(c, f));
    if (hem && near(p, mx, my) > near(p, x, y)) p.poly([ax, ay, z, bx, by, z, bx, by, z - hem * 0.58, mx, my, z - hem, ax, ay, z - hem * 0.58], tone(c, f * 0.9));
  }
}

// A globe on an iron post, standing on height z.
function globe(m: DistrictModel, x: number, y: number, z: number, h: number, on: boolean, hex = '#fff1b8'): void {
  m.add(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + h + 0.04, (p) => {
    const lit = on && staffLit(p);
    p.line(x, y, z, x, y, z + h, p.col('#3b3f45'), Math.max(1, p.B / 80));
    if (lit) glowAt(p, x, y, z + h, 0.15, '#ffd98a', 0.55);
    p.disc(x, y, z + h, 0.03, lit ? p.lit(hex) : p.col('#f4efe2'));
  });
}

// ---- Boardwalk --------------------------------------------------------------------------------------

const DECK = 0.13, EDGE = 1.72, SHORE = 2.28;      // the deck's height and front, and the waterline
const HUES = ['#e5484d', '#f08a32', '#f5c63c', '#62b957', '#2fa8a0', '#3b82d6', '#7d5bc4', '#e66ab0'] as const;
// The rainbow stays where it is and the gondolas travel through it, so the loop has no jump.
function hue(a: number): string { const t = ((a / TAU * 8) % 8 + 8) % 8, k = Math.floor(t); return mix(HUES[k], HUES[(k + 1) % 8], t - k); }

interface Glint { readonly x: number; readonly y: number; readonly z: number; readonly hex: string; readonly r: number }

// Sand, wet sand and the sea, whose edge comes and goes with the loop. At night `glints` lie on it.
function shore(p: Painter, turn: number, winter: boolean, glints: readonly Glint[]): void {
  const swell = Math.sin(turn * TAU), g = ctx(p);
  const edge = (x: number, off: number) => SHORE + off + 0.022 * swell + 0.026 * Math.sin(x * 3.7 + 0.6) + 0.012 * Math.sin(x * 8.3 + turn * TAU);
  const line = (off: number) => Array.from({ length: 33 }, (_, k) => { const x = 0.03 + 2.94 * k / 32; return [x, edge(x, off)]; }).flat();
  // The sea runs to the very edge of the lot, where the real water takes over.
  const sea = (off: number, hex: string) => groundPoly(p, [...line(off), 2.97, 3, 0.03, 3], 0.004, p.col(hex));
  const wet: number[] = [];
  for (let k = 0; k <= 32; k++) { const x = 0.03 + 2.94 * k / 32; wet.push(x, SHORE - 0.055 + 0.026 * Math.sin(x * 3.7 + 0.6)); }
  groundPoly(p, [...wet, 2.97, 2.97, 0.03, 2.97], 0.004, p.col(winter ? '#b7aa86' : '#d9c18a'));
  const tones = winter ? ['#9fb8ba', '#7d9fa8', '#64899a'] : ['#a4e3e0', '#66c6d8', '#3fa8cc'];
  sea(0, tones[0]); sea(0.11, tones[1]); sea(0.34, tones[2]);
  if (!p.night) {
    const dash = (x: number, y: number, w: number, a: number) => { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = Math.max(0.6, p.B * 0.007); g.beginPath(); g.moveTo(p.X(x, y) - w * p.B, p.Y(x, y, 0.005)); g.lineTo(p.X(x, y) + w * p.B, p.Y(x, y, 0.005)); g.stroke(); };
    for (let k = 0; k < 26; k++) dash(0.12 + hash01(k, 1, 5) * 2.76, SHORE + 0.2 + hash01(k, 2, 5) * 0.44, 0.02 + 0.03 * hash01(k, 3, 5) + 0.008 * sway(turn, k), winter ? 0.5 : 0.62);
  } else if (fromFront(p) && glints.length) {
    // Each light's reflection hangs straight below it, squeezed into the strip of sea.
    g.save(); g.beginPath();
    const rim = [...line(0.03), 2.97, 2.97, 0.03, 2.97];
    for (let k = 0; k < rim.length; k += 2) { const X = p.X(rim[k], rim[k + 1]), Y = p.Y(rim[k], rim[k + 1], 0.004); if (k) g.lineTo(X, Y); else g.moveTo(X, Y); }
    g.closePath(); g.clip();
    const spots = glints.map((q, k) => ({ X: p.X(q.x, q.y) + 0.01 * p.B * sway(turn, k), Y: p.Y(q.x, q.y, 0) + ((SHORE + 0.07 - q.y) / 2 + 0.125 * q.z) * p.B, R: q.r * p.B, hex: q.hex, k }));
    for (const { X, Y, R, hex } of spots) soft(p, X, Y, R * 3, 1.15, glare(hex, 0.34), glare(hex, 0));
    for (const { X, Y, R, hex, k } of spots) {
      g.fillStyle = glare(mix(hex, '#ffffff', 0.25), 0.8);
      for (const [d, w] of [[-0.9, 0.55], [0, 1], [0.9, 0.6]]) { g.beginPath(); g.ellipse(X + 0.5 * R * sway(turn, k * 3 + d * 9), Y + d * R, R * w, R * 0.17, 0, 0, TAU); g.fill(); }
    }
    g.restore();
  }
  const foam = (off: number, a: number, w: number) => { const v: number[] = []; line(off).forEach((c, k) => { v.push(c); if (k % 2) v.push(0.005); }); p.strokePoly(v, p.night ? `rgba(200,220,240,${a * 0.3})` : `rgba(255,255,255,${a})`, Math.max(0.8, p.B * w), false); };
  foam(0, 0.95, 0.018); foam(0.1, 0.5, 0.008);
}

const PLANKS = ['#d9b483', '#d2aa78', '#deba8b', '#cca270'] as const;
// The timber deck on its piles, with `shade` for what falls across it.
function timber(m: DistrictModel, x: number, y: number, w: number, d: number, alongX: boolean, shade?: (p: Painter) => void): void {
  m.add(x, y, 0, x + w, y + d, DECK, (p) => {
    p.box(x, y, 0, w, d, DECK, '#b08458', { top: '#b58c5f', faces: allSides((q, s) => {
      const [pl, lo, hi] = span(s, x, y, w, d), f = q.shadeOf(s), n = Math.max(1, Math.round((hi - lo) / 0.2));
      q.wall(s, pl, lo, hi, 0, DECK - 0.035, q.col('#46382c', f));
      for (let k = 0; k <= n; k++) { const u = lo + 0.02 + (hi - lo - 0.04) * k / n; q.wall(s, pl, u - 0.015, u + 0.015, 0, DECK - 0.03, q.col('#a47a52', f)); }
    }) });
    const n = Math.round((alongX ? d : w) / 0.062);
    for (let k = 0; k < n; k++) {
      const hex = p.col(PLANKS[hashInt(k, 3, 5) & 3]), t = (alongX ? d : w) / n;
      if (alongX) p.flat(x, y + k * t, DECK + 0.0005, w, t - 0.007, hex); else p.flat(x + k * t, y, DECK + 0.0005, t - 0.007, d, hex);
    }
    if (shade) clipTo(p, x, y, w, d, DECK, () => shade(p));
  });
}

// White railings along x or y on height z.
function rail(m: DistrictModel, x0: number, y0: number, x1: number, y1: number, z = DECK): void {
  const ex = x1 > x0 ? 0 : 0.012, ey = y1 > y0 ? 0 : 0.012;
  m.add(x0 - ex, y0 - ey, z, x1 + ex, y1 + ey, z + 0.1, (p) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.13)), white = p.col('#fbf7ee'), lw = Math.max(0.7, p.B * 0.011);
    for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; p.line(x, y, z, x, y, z + 0.095, white, lw); }
    p.line(x0, y0, z + 0.095, x1, y1, z + 0.095, white, lw * 1.2); p.line(x0, y0, z + 0.05, x1, y1, z + 0.05, white, lw * 0.6);
  });
}

// A striped tent roof over a rectangle, its eaves at z, with a scalloped edge.
function tent(p: Painter, x: number, y: number, w: number, d: number, z: number, rh: number, hex: string, n = 6): void {
  const cx = x + w / 2, cy = y + d / 2, sides: [Side, number, number, number, number][] = [
    ['n', x, y, x + w, y], ['e', x + w, y, x + w, y + d], ['s', x + w, y + d, x, y + d], ['w', x, y + d, x, y]];
  sides.sort((a, b) => +p.visible(a[0]) - +p.visible(b[0]));
  for (const [s, ax, ay, bx, by] of sides) {
    const seen = p.visible(s), f = seen ? p.shadeOf(s) + 0.1 : 0.94;
    for (let k = 0; k < n; k++) {
      const at = (t: number): [number, number] => [ax + (bx - ax) * t, ay + (by - ay) * t], [x0, y0] = at(k / n), [x1, y1] = at((k + 1) / n), [xm, ym] = at((k + 0.5) / n), c = k % 2 ? '#fdf8ec' : hex;
      p.poly([cx, cy, z + rh, x0, y0, z, x1, y1, z], p.col(c, f));
      if (seen) p.poly([x0, y0, z, x1, y1, z, x1, y1, z - 0.02, xm, ym, z - 0.036, x0, y0, z - 0.02], p.col(c, f - 0.1));
    }
  }
}

type Ware = 'floss' | 'ices' | 'prizes' | 'rings';
interface Booth { readonly x: number; readonly y: number; readonly w: number; readonly d: number; readonly hex: string; readonly ware: Ware; readonly hut?: boolean }
// A stall facing +y: a striped counter under a tent or a gable, its goods and whoever sells them.
// Boarded up in winter.
function paintStall(p: Painter, { x, y, w, d, hex, ware }: Booth, st: Stage, seed: number): void {
  const z = DECK, h = 0.27, bx = x + 0.025, by = y + 0.025, bw = w - 0.05, bd = d - 0.05, front = by + bd, lit = staffLit(p) && !st.closed;
  p.box(bx, by, z, bw, bd, h, '#fdf8ec', { faces: allSides((q, s) => {
    const [pl, lo, hi] = span(s, bx, by, bw, bd), f = q.shadeOf(s), n = Math.max(3, Math.round((hi - lo) / 0.055)) | 1, tall = s === 's' ? 0.1 : h;
    for (let k = 0; k < n; k += 2) q.wall(s, pl, lo + (hi - lo) * k / n, lo + (hi - lo) * (k + 1) / n, z, z + tall, q.col(hex, f));
    if (s === 'n') q.wall(s, pl, lo + 0.1, lo + 0.2, z, z + 0.2, q.col('#7a5a44', f));
    if (s !== 's') return;
    if (st.closed) {
      q.wall(s, pl, lo + 0.01, hi - 0.01, z + 0.1, z + h - 0.02, q.col('#a08a6c', f));
      for (let k = 0; k < 4; k++) q.wall(s, pl, lo + 0.01, hi - 0.01, z + 0.104 + k * 0.037, z + 0.133 + k * 0.037, q.col(k % 2 ? '#b89f7c' : '#ad9470', f));
      for (const [u0, u1] of [[lo + 0.03, hi - 0.03], [hi - 0.03, lo + 0.03]]) q.line(u0, pl + 0.004, z + 0.11, u1, pl + 0.004, z + h - 0.03, q.col('#7d6548', f), Math.max(1, q.B * 0.018));
      return;
    }
    q.wall(s, pl, lo + 0.015, hi - 0.015, z + 0.1, z + h - 0.015, lit ? q.lit('#ffd488') : q.col('#6d4434', f));
    for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) {
      const u = lo + 0.04 + k * (hi - lo - 0.08) / 5, c = ware === 'floss' ? '#ff9ccb' : ware === 'ices' ? ['#fbe3b5', '#ff9ccb', '#a5dcc0'][(k + r) % 3] : HUES[(k * 3 + r * 5 + seed) % 8];
      if (Math.abs(k - 2.5) < 1 && !r) continue;
      const g = ctx(q);
      g.fillStyle = lit ? q.lit(c, 0.92) : q.col(c, f); g.beginPath(); g.arc(q.X(u, pl), q.Y(u, pl, z + 0.15 + r * 0.055), 0.017 * q.S * (ware === 'floss' ? 1.25 : 1), 0, TAU); g.fill();
    }
  }) });
  if (!st.closed && p.visible('s')) {
    figure(p, x + w / 2, front + 0.004, z + 0.03, seed * 7 + 2, { h: 0.19, shirt: '#fdf8ec', hat: hex });
    p.box(bx - 0.01, front, z + 0.09, bw + 0.02, 0.03, 0.016, '#fdf8ec');
    p.box(bx, front, z, bw, 0.012, 0.09, '#fdf8ec', { faces: { s: (q: Painter, s: Side) => { for (let k = 0; k < 7; k += 2) q.wall(s, front + 0.012, bx + bw * k / 7, bx + bw * (k + 1) / 7, z, z + 0.09, q.col(hex, q.shadeOf(s))); } } });
  }
}
function paintRoof(p: Painter, { x, y, w, d, hex, hut }: Booth, z: number, st: Stage): void {
  const roof = st.closed ? mix(hex, '#a9a498', 0.45) : hex, cx = x + w / 2, cy = y + d / 2;
  if (hut) {
    p.gable(x + 0.02, y + 0.02, z, w - 0.04, d - 0.04, 0.16, roof, '#fdf8ec', 0.02, 'y');
    for (const s of ['s', 'n'] as const) if (p.visible(s)) {
      const e = s === 's' ? y + d - 0.018 : y + 0.018;
      for (const dx of [-1, 1]) p.line(cx + dx * (w / 2), e, z - 0.01, cx, e, z + 0.155, p.col('#fdf8ec', p.shadeOf(s) + 0.1), Math.max(1, p.B * 0.022));
      p.disc(cx, e, z + 0.05, 0.022, p.col(roof));
    }
    return;
  }
  tent(p, x, y, w, d, z, 0.15, roof);
  p.line(cx, cy, z + 0.14, cx, cy, z + 0.23, p.col('#8d959e'), Math.max(0.8, p.B * 0.01));
  if (!st.closed) p.poly([cx, cy, z + 0.23, cx + 0.085, cy, z + 0.205, cx, cy, z + 0.18], p.col(mix(hex, '#ffffff', 0.2)));
}
function stall(m: DistrictModel, b: Booth, st: Stage, seed: number): void {
  m.add(b.x, b.y, DECK, b.x + b.w, b.y + b.d, DECK + 0.51, (p) => { paintStall(p, b, st, seed); paintRoof(p, b, DECK + 0.27, st); });
  m.mark(b.x, b.y, b.w, b.d, DECK + 0.37);
}

function parasol(p: Painter, x: number, y: number, z: number, r: number, hex: string): void {
  p.line(x, y, z, x, y, z + 0.2 + r * 0.5, p.col('#f4efe2'), Math.max(0.9, p.B * 0.01));
  cone(p, x, y, z + 0.2, z + 0.2 + r * 0.5, r, 8, hex, (c, f) => p.col(c, f));
}

// A pitch on the sand: towels with someone on each, under a parasol.
function pitch(m: DistrictModel, x: number, y: number, k: number): void {
  const hex = HUES[(k * 3) % 8];
  m.add(x - 0.14, y - 0.095, 0, x + 0.14, y + 0.095, 0.3, (p) => {
    [-0.075, 0.06].forEach((dx, i) => {
      const cx = x + dx, c = HUES[(k * 5 + i * 3 + 1) % 8], cy = y + (i ? 0.012 : -0.008), g = ctx(p), lw = p.B * 0.028;
      p.flat(cx - 0.048, cy - 0.08, 0.006, 0.096, 0.16, p.col(c)); p.flat(cx - 0.048, cy - 0.065, 0.007, 0.096, 0.02, p.col('#fdf8ec')); p.flat(cx - 0.048, cy + 0.045, 0.007, 0.096, 0.02, p.col('#fdf8ec'));
      if (hash01(k, i, 77) > 0.85) return;
      g.lineCap = 'round';
      p.line(cx, cy - 0.03, 0.02, cx, cy + 0.07, 0.015, p.col(SKIN[(k + i * 2) % 6]), lw); p.line(cx, cy - 0.015, 0.024, cx, cy + 0.012, 0.022, p.col(HUES[(k + i * 5 + 4) % 8]), lw * 1.15);
      g.lineCap = 'butt';
      p.disc(cx, cy - 0.066, 0.024, 0.021, p.col(SKIN[(k + i * 2) % 6])); p.disc(cx, cy - 0.074, 0.03, 0.017, p.col(HAIR[(k + i) % 5]));
    });
    if (!p.night) p.vdisc(p.A(x, y) + 0.07, p.Bv(x, y) - 0.1, 0.008, 0.11, 'rgba(60,45,20,0.2)');
    parasol(p, x, y, 0, 0.12, hex);
  });
}

const WHEEL = { x: 1.42, y: 1.2, z: 1.37, r: 0.97 } as const;

// An umbrella held up over (x, y, z): 1 open, 0.5 on its way, 0 rolled.
function brolly(p: Painter, x: number, y: number, z: number, r: number, open: number, hex = '#23262d'): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S, lw = Math.max(0.8, p.B * 0.009), up = R * (open ? 1.05 : 1.3);
  g.strokeStyle = p.col('#6b4a2f'); g.lineWidth = lw; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y - up); g.stroke();
  g.fillStyle = p.col(hex);
  if (!open) { g.beginPath(); g.moveTo(X, Y - up - R * 0.12); g.lineTo(X + R * 0.17, Y - up * 0.86); g.lineTo(X, Y - up * 0.18); g.lineTo(X - R * 0.17, Y - up * 0.86); g.closePath(); g.fill(); return; }
  const w = open === 1 ? R : R * 0.5, h = open === 1 ? R * 0.72 : R * 1.05, base = Y - up + (open === 1 ? R * 0.42 : R * 0.72);
  g.beginPath(); g.moveTo(X - w, base); g.bezierCurveTo(X - w * 0.9, base - h * 0.95, X - w * 0.3, base - h * 1.1, X, base - h * 1.1); g.bezierCurveTo(X + w * 0.3, base - h * 1.1, X + w * 0.9, base - h * 0.95, X + w, base);
  for (let k = 0; k < 4; k++) { const x1 = X + w - w * 2 * (k + 1) / 4; g.quadraticCurveTo(x1 + w * 0.25, base - h * 0.2, x1, base); }
  g.closePath(); g.fill();
  g.strokeStyle = p.col('#8a93a3', 0.9); g.lineWidth = lw * 0.6;
  for (const d of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(X, base - h * 1.1); g.quadraticCurveTo(X + d * w * 0.9, base - h * 0.8, X + d * w, base - h * 0.08); g.stroke(); }
}

// A band of factory smoke across the top of a ride, from (x0, y0) to (x1, y1) at height z.
function smog(p: Painter, x0: number, y0: number, x1: number, y1: number, z: number, turn: number, a: number, seed: number): void {
  for (let k = 0; k < 15; k++) {
    const t = (k + 0.5) / 15, r = 0.19 + 0.13 * hash01(k, 1, seed), x = x0 + (x1 - x0) * t + 0.03 * sway(turn, k), y = y0 + (y1 - y0) * t, hex = k % 3 ? '#8a8072' : '#6a6258';
    soft(p, p.X(x, y), p.Y(x, y, z + 0.2 * (hash01(k, 2, seed) - 0.5)), r * 1.5 * p.S, 0.64, p.rgba(hex, a), p.rgba(hex, 0), 0.5);
  }
}

const PINKS = ['#ffa6d0', '#ff97c9', '#ffb7db', '#fd8cc1'] as const;
// One tuft of cotton candy, soft at the edges so that tufts run together.
function fluff(p: Painter, x: number, y: number, z: number, r: number, k: number): void {
  const X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S * 1.14, hex = PINKS[k & 3], lit = staffLit(p);
  const low = mix(hex, '#c9508f', 0.42), high = mix(hex, '#ffffff', 0.62), tone = (c: string, a: number) => (lit ? glare(mix(c, '#3a1030', 0.14), a) : p.rgba(c, a));
  soft(p, X, Y, R, 1, tone(low, 1), tone(low, 0), 0.74);
  soft(p, X - R * 0.1, Y - R * 0.15, R * 0.86, 1, tone(hex, 1), tone(hex, 0), 0.45);
  soft(p, X - R * 0.26, Y - R * 0.34, R * 0.52, 1, tone(high, 0.95), tone(high, 0), 0.08);
}
// A child with more cotton candy than child.
function sweetTooth(p: Painter, x: number, y: number, z: number, k: number): void {
  person(p, x, y, z, k, { h: 0.16, arms: [0.3, 2.3], legs: '#5f86bf' });
  const X = p.X(x, y) + 0.045 * p.B, Y = p.Y(x, y, z) - 0.1 * p.B, g = ctx(p);
  g.strokeStyle = p.col('#fdf8ec'); g.lineWidth = Math.max(0.8, p.B * 0.009); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + 0.008 * p.B, Y - 0.06 * p.B); g.stroke();
  fluff(p, x + 0.05, y - 0.05, z + 0.26, 0.065, k);
}

// The machine in stall `b` won't stop. The floss has burst out of the top with the roof still on it,
// it runs over the rail to the sand, and (toward `hook`) the ride is winding it up like a stick.
function runaway(m: DistrictModel, b: Booth, st: Stage, turn: number, hook?: V3): void {
  const cx = b.x + b.w / 2, cy = b.y + b.d / 2, left = b.x - 0.42, lift = DECK + 0.92;
  m.add(left, b.y, DECK, b.x + b.w + 0.03, b.y + b.d, 1.5, (p) => {
    const g = ctx(p), swell = (k: number) => 1 + 0.06 * sway(turn, k), behind: Item[] = [], cloud: Item[] = [], front: Item[] = [];
    for (let k = 0; k < 40; k++) {
      const up = (k + 0.5) / 40, a = hash01(k, 1, 13) * TAU, wide = 0.13 + 0.17 * Math.sin(Math.PI * (0.12 + 0.7 * up)), q = Math.sqrt(hash01(k, 3, 13)) * wide;
      const x = cx - 0.03 + Math.cos(a) * q, y = cy + Math.sin(a) * q * 0.6, z = DECK + 0.32 + 0.56 * up;
      (up < 0.18 ? behind : cloud).push({ x, y, z: z * 0.7, draw: () => fluff(p, x, y, z, (0.15 - 0.03 * Math.abs(up - 0.5)) * swell(k), k) });
    }
    for (let k = 0; k < 13; k++) { const t = k / 12, x = cx - 0.02 - 0.42 * t, y = b.y + b.d - 0.02 - 0.1 * hash01(k, 4, 13), z = DECK + 0.05 + (1 - t) * 0.09 * hash01(k, 5, 13); front.push({ x, y, draw: () => fluff(p, x, y, z, (0.085 - 0.03 * t) * swell(k), k + 2) }); }
    front.push({ x: left + 0.19, y: b.y + 0.12, draw: () => person(p, left + 0.19, b.y + 0.12, DECK, 8, { top: '#fdf8ec', hat: b.hex, arms: [2.7, 2.5] }) },
      { x: left + 0.07, y: b.y + 0.08, draw: () => sweetTooth(p, left + 0.07, b.y + 0.08, DECK, 21) }, { x: left + 0.04, y: b.y + 0.23, draw: () => sweetTooth(p, left + 0.04, b.y + 0.23, DECK, 34) });
    const strand = () => {
      if (!hook) return;
      const from: V3 = [cx - 0.12, cy, DECK + 0.72], at = (t: number, q = 0): V3 => [from[0] + (hook[0] - from[0]) * t, from[1] + (hook[1] - from[1]) * t, from[2] + (hook[2] - from[2]) * t - Math.sin(t * Math.PI) * 0.05 + q * (1 - t * 0.5)];
      for (let k = 0; k <= 12; k++) fluff(p, ...at(k / 12), 0.105 - 0.045 * k / 12, k);
      for (const q of [-0.09, -0.045, 0.05, 0.1]) p.strokePoly([0, 0.25, 0.5, 0.75, 1].flatMap((t) => [...at(t, q)]), staffLit(p) ? p.lit('#ffd3e8') : p.col('#ffe3f0'), Math.max(0.6, p.B * 0.006), false);
    };
    if (!fromFront(p)) backToFront(p, front); else strand();
    backToFront(p, behind); paintStall(p, b, st, 5); backToFront(p, cloud);
    const X = p.X(cx, cy), Y = p.Y(cx, cy, lift);
    g.save(); g.translate(X, Y); g.rotate(-0.2 + 0.05 * sway(turn, 5)); g.translate(-X, -Y); paintRoof(p, b, lift, st); g.restore();
    if (fromFront(p)) backToFront(p, front); else strand();
  });
  m.add(b.x - 0.3, EDGE + 0.01, 0, b.x + b.w + 0.04, EDGE + 0.5, 0.42, (p) => {
    const items: Item[] = [{ x: cx - 0.4, y: EDGE + 0.28, draw: () => sweetTooth(p, cx - 0.4, EDGE + 0.28, 0, 47) }, { x: cx - 0.1, y: EDGE + 0.33, draw: () => person(p, cx - 0.1, EDGE + 0.33, 0, 12, { arms: [2.6, 2.6] }) }];
    for (let k = 0; k < 20; k++) { const t = hash01(k, 2, 29), x = cx - 0.14 + (hash01(k, 1, 29) - 0.5) * 0.44, y = EDGE + 0.05 + 0.33 * t; items.push({ x, y: y + 0.02, draw: () => fluff(p, x, y, 0.05 + 0.13 * (1 - t), (0.09 - 0.025 * t) * (1 + 0.06 * sway(turn, k)), k) }); }
    backToFront(p, items);
  });
  m.mass.push([b.x, b.y, b.w, b.d, DECK + 1]);
}

function ferrisWheel(m: DistrictModel, st: Stage, now: Showing): void {
  const { x: cx, y: cy, z: cz, r } = WHEEL, a0 = (st.closed ? 0 : now.turn) * TAU / 8, smoke = now.scene === 1 && !st.closed;
  m.add(cx - r - 0.14, cy - 0.2, DECK, cx + r + 0.14, cy + 0.2, 2.5, (p) => {
    const s = fromFront(p) ? 1 : -1, lit = staffLit(p) && !st.closed, g = ctx(p), lw = Math.max(0.75, p.B * 0.011);
    const at = (a: number, q: number, side: number): V3 => [cx + Math.cos(a) * q, cy + side * s * 0.085, cz + Math.sin(a) * q];
    const legs = (side: number) => {
      const y = cy + side * s * 0.15, red = lit ? p.lit('#d8402f', side > 0 ? 0.62 : 0.45) : p.col('#d8402f', side > 0 ? 1 : 0.8);
      for (const d of [-1, 1]) {
        p.line(cx + d * 0.03, y, cz, cx + d * 0.46, y, DECK, red, Math.max(1.6, p.B * 0.036));
        if (side > 0) p.line(cx + d * 0.022, y, cz, cx + d * 0.452, y, DECK, p.col('#f08a7c'), Math.max(0.6, p.B * 0.009));
        p.box(cx + d * 0.46 - 0.05, y - 0.03, DECK, 0.1, 0.06, 0.035, '#e9e3d5');
      }
      p.line(cx - 0.24, y, DECK + 0.62, cx + 0.24, y, DECK + 0.62, red, lw * 1.6);
    };
    const frame = (side: number) => {
      const iron = lit ? p.lit('#b9a7c9', side > 0 ? 0.8 : 0.55) : p.col('#fdfaf2', side > 0 ? 1 : 0.84), ring = (q: number, w: number) => p.strokePoly(Array.from({ length: 48 }, (_, k) => at(k / 48 * TAU, q, side)).flat(), iron, w, true);
      for (let k = 0; k < 16; k++) { const a = a0 + k * TAU / 16; p.line(...at(a, 0.05, side), ...at(a, r - (k % 2 ? 0.09 : 0), side), iron, lw * (k % 2 ? 0.55 : 1)); }
      ring(r, lw * 1.9); ring(r - 0.09, lw); ring(r * 0.46, lw * 0.8);
      for (let k = 0; k < 48; k++) p.line(...at(a0 + k * TAU / 48, k % 2 ? r : r - 0.09, side), ...at(a0 + (k + 1) * TAU / 48, k % 2 ? r - 0.09 : r, side), iron, lw * 0.5);
      if (!lit) return;
      if (side > 0) for (let k = 0; k < 8; k++) for (let i = 1; i < 7; i++) { const a = a0 + k * TAU / 8; lamp(p, at(a, r * (0.1 + i * 0.125), side), 0.012, mix('#ffe08a', hue(a), i / 8), (i + 4 - now.frame) % 4 !== 0); }
      for (let k = 0; k < 64; k++) { const a = a0 + k * TAU / 64; lamp(p, at(a, r + 0.012, side), side > 0 ? 0.017 : 0.012, hue(a), (k + now.frame) % 4 !== 0); }
    };
    const gondola = (k: number) => {
      const a = a0 + k * TAU / 8, [gx, , gz] = at(a, r, 0), zt = gz - 0.09, zb = gz - 0.21, hex = st.closed ? '#b3aea2' : hue(a), high = Math.sin(a), steel = p.col('#d3d7da');
      const X = p.X(gx, cy), Yt = p.Y(gx, cy, zt), Yb = p.Y(gx, cy, zb), R = 0.12 * p.S, rb = R * 0.7;
      const c = (f: number) => (lit ? p.lit(hex, f * 0.95) : p.col(hex, f));
      if (lit) soft(p, X, (Yt + Yb) / 2, R * 2.1, 1, glare(hex, 0.45), glare(hex, 0));
      for (const d of [-1, 1]) { g.strokeStyle = steel; g.lineWidth = lw; g.beginPath(); g.moveTo(X, p.Y(gx, cy, gz)); g.lineTo(X + d * R * 0.92, Yt); g.stroke(); }
      g.fillStyle = p.col('#fdfaf2'); g.beginPath(); g.arc(X, p.Y(gx, cy, gz), Math.max(1, 0.02 * p.S), 0, TAU); g.fill();
      g.fillStyle = lit ? p.lit('#7a4a34') : p.col('#5d463c'); g.beginPath(); g.ellipse(X, Yt, R, R / 2, 0, 0, TAU); g.fill();
      if (!st.closed) {
        const open = smoke ? (high > 0.45 ? 1 : high > -0.35 ? 0.5 : 0) : -1, up = st.event ? [2.6, 2.7] as const : undefined;
        for (const d of [-1, 1]) person(p, gx + d * 0.045, cy, zb + 0.075, k * 7 + d + 61, { h: 0.2, seat: true, arms: up ?? (open >= 0 && d > 0 ? [0.4, 2.5] : undefined) });
        if (open >= 0) brolly(p, gx + 0.02, cy, zb + 0.16, open === 1 ? 0.2 : 0.17, open);
      }
      const bowl = g.createLinearGradient(X - R, 0, X + R, 0);
      bowl.addColorStop(0, c(0.95)); bowl.addColorStop(0.35, c(1.1)); bowl.addColorStop(1, c(0.7));
      g.fillStyle = bowl; g.beginPath(); g.moveTo(X - R, Yt); g.quadraticCurveTo(X - R * 0.95, Yb, X - rb, Yb); g.ellipse(X, Yb, rb, rb / 2, 0, Math.PI, 0, true); g.quadraticCurveTo(X + R * 0.95, Yb, X + R, Yt); g.ellipse(X, Yt, R, R / 2, 0, 0, Math.PI); g.closePath(); g.fill();
      g.strokeStyle = lit ? p.lit('#fff3d0') : p.col('#fdfaf2'); g.lineWidth = lw * 1.3; g.beginPath(); g.ellipse(X, Yt, R, R / 2, 0, 0, Math.PI); g.stroke();
      if (st.closed) { g.fillStyle = p.col('#8f9aa3'); g.beginPath(); g.ellipse(X, Yt, R, R / 2, 0, 0, Math.PI); g.lineTo(X, Yt - R * 0.9); g.closePath(); g.fill(); }
      if (st.event && high > -0.4) for (const d of [-1, 0, 1]) fluff(p, gx + d * 0.07, cy, zt - 0.015 - 0.02 * Math.abs(d), 0.05, k + d + 1);
    };
    if (smoke) smog(p, cx - 1, cy, cx + 1, cy, 2.26, now.turn, 0.66, 3);
    if (lit) soft(p, p.X(cx, cy), p.Y(cx, cy, cz), 1.35 * p.S, 1, 'rgba(255,120,190,0.26)', 'rgba(120,90,255,0)');
    legs(-1); frame(-1);
    p.line(cx, cy - s * 0.16, cz, cx, cy + s * 0.16, cz, p.col('#6f767e'), Math.max(2, p.B * 0.05));
    frame(1);
    if (st.event) for (let k = 0; k < 46; k++) { const a = -0.42 + k * 0.085; fluff(p, ...at(a, r - 0.03 + 0.07 * (hash01(k, 1, 9) - 0.5), k % 3 ? 1 : -0.4), (0.075 + 0.045 * hash01(k, 2, 9)) * (1 - k / 110), k); }
    [0, 1, 2, 3, 4, 5, 6, 7].sort((i, j) => near(p, ...at(a0 + i * TAU / 8, r, 0)) - near(p, ...at(a0 + j * TAU / 8, r, 0))).forEach(gondola);
    legs(1);
    // The hub: a gold star on red.
    const ring = (q: number, n: number, inner: number, y: number) => Array.from({ length: n }, (_, k) => { const a = a0 * 2 + k / n * TAU + Math.PI / 2, w = k % 2 ? inner : q; return [cx + Math.cos(a) * w, y, cz + Math.sin(a) * w]; }).flat(), hy = cy + s * 0.165;
    if (lit) glowAt(p, cx, hy, cz, 0.36, '#ffd36b', 0.7);
    p.poly(ring(0.14, 20, 0.14, hy), lit ? p.lit('#e0452f') : p.col('#c93a2c')); p.poly(ring(0.125, 10, 0.055, hy), lit ? p.lit('#fff0b0') : p.col('#f5c63c'));
    if (smoke) smog(p, cx - 0.95, cy, cx + 0.95, cy, 2.34, now.turn, 0.15, 8);
  });
  for (const [u, w, h] of [[-1, 0.35, 1.95], [-0.65, 0.3, 2.25], [-0.35, 0.7, 2.4], [0.35, 0.3, 2.25], [0.65, 0.35, 1.95]]) m.mass.push([cx + u, cy - 0.12, w, 0.24, h]);
}
// ---- The roller coaster ------------------------------------------------------------------------------
interface Course { readonly at: readonly V3[]; readonly side: readonly (readonly [number, number])[]; readonly clock: readonly number[] }
// A closed track through `knots` in even steps, which way its outer side lies, and when a train
// reaches each step: hauled up to the highest, then as fast as it has fallen.
function survey(knots: readonly V3[], step: number): Course {
  const n = knots.length, fine: V3[] = [], run = [0];
  for (let k = 0; k < n; k++) for (let i = 0; i < 16; i++) {
    const [a, b, c, d] = [n - 1, 0, 1, 2].map((o) => knots[(k + o) % n]), t = i / 16;
    const q = (j: 0 | 1 | 2) => b[j] + 0.5 * ((c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    fine.push([q(0), q(1), q(2)]);
  }
  fine.forEach((a, k) => { const b = fine[(k + 1) % fine.length]; run.push(run[k] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); });
  const total = run[fine.length], count = 2 * Math.round(total / step / 2), at: V3[] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const s = total * i / count;
    while (run[k + 1] < s) k++;
    const t = (s - run[k]) / (run[k + 1] - run[k]), a = fine[k], b = fine[(k + 1) % fine.length];
    at.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  const side = at.map((_, i): [number, number] => { const a = at[(i + count - 1) % count], b = at[(i + 1) % count], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; });
  const peak = at.reduce((best, q, i) => (q[2] > at[best][2] ? i : best), 0), clock = [0];
  at.forEach((q, i) => clock.push(clock[i] + 1 / (i < peak ? 1.3 : Math.sqrt(1.69 + 2.2 * (at[peak][2] - q[2])))));
  return { at, side, clock };
}
// Up from the station to the high turn at the back, down past the stalls, over a hump and out across the waves.
const COURSE = survey([
  [2.2, 0.52, 0.34], [1.95, 0.52, 0.42], [1.6, 0.52, 0.86], [1.2, 0.52, 1.38], [0.86, 0.52, 1.8], [0.58, 0.54, 2.0], [0.36, 0.66, 2.04], [0.26, 0.86, 2.01],
  [0.35, 1.07, 1.96], [0.57, 1.19, 1.85], [0.82, 1.2, 1.42], [1.05, 1.2, 0.8], [1.26, 1.2, 0.4], [1.46, 1.2, 0.42], [1.66, 1.2, 0.8], [1.86, 1.21, 1.0],
  [2.05, 1.28, 0.86], [2.17, 1.46, 0.56], [2.2, 1.72, 0.4], [2.2, 1.98, 0.5], [2.22, 2.2, 0.64], [2.32, 2.42, 0.54], [2.5, 2.52, 0.36], [2.68, 2.43, 0.36],
  [2.76, 2.2, 0.52], [2.76, 1.95, 0.6], [2.76, 1.68, 0.44], [2.76, 1.4, 0.34], [2.76, 1.05, 0.34], [2.72, 0.78, 0.34], [2.56, 0.6, 0.34], [2.4, 0.53, 0.34],
], 0.07);

function coasterShade(p: Painter, zp: number): void {
  castLine(p, COURSE.at.flat(), zp, p.B * 0.07, true);
  COURSE.at.forEach((q, i) => { if (i % 4 === 0) castLine(p, [...q, q[0], q[1], zp], zp, p.B * 0.012); });
}

interface Car { readonly q: number; readonly c: V3; readonly t: V3; readonly lead: boolean; readonly n: number }
// Four short trains, each a quarter of the way round from the next, so the loop hands one on to the
// next and somebody is always at the top.
const TRAINS = 4;
function trains(st: Stage, turn: number): Car[] {
  const { at, clock } = COURSE, n = at.length, cars: Car[] = [];
  for (let k = 0; k < (st.closed ? 1 : TRAINS); k++) for (let j = 0; j < 3; j++) {
    const t = ((k + turn + 0.5) / TRAINS % 1) * clock[n];
    let i = 0;
    while (clock[i + 1] <= t) i++;
    const q = ((st.closed ? n - 12 : i + (t - clock[i]) / (clock[i + 1] - clock[i])) - j * 2.5 + n) % n, a = Math.floor(q), f = q - a, A = at[a], B = at[(a + 1) % n];
    const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    cars.push({ q, c: [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f], t: [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l], lead: !j, n: k * 3 + j });
  }
  return cars;
}

function paintCar(p: Painter, car: Car, st: Stage, smoke: boolean): void {
  const { c, t } = car, flat = Math.hypot(t[0], t[1]) || 1, l: V3 = [-t[1] / flat, t[0] / flat, 0], u: V3 = [-t[2] * t[0] / flat, -t[2] * t[1] / flat, flat], lit = staffLit(p) && !st.closed;
  const at = (a: number, b: number, h: number): V3 => [c[0] + t[0] * a + l[0] * b + u[0] * h, c[1] + t[1] * a + l[1] * b + u[1] * h, c[2] + t[2] * a + l[2] * b + u[2] * h];
  const hull = (a0: number, a1: number, w: number, h0: number, h1: number, hex: string) => new Mesh().solid([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(k & 1 ? a1 : a0, k & 2 ? w : -w, k & 4 ? h1 : h0)), BOX_FACES, hex).draw(p, lit ? { glow: [-1, 6] } : {});
  const hex = st.closed ? '#8f9aa3' : car.lead ? '#f5c63c' : '#2f7fd6';
  hull(-0.074, 0.072, 0.05, 0.012, 0.036, hex); hull(-0.076, 0.074, 0.052, 0.036, 0.048, st.closed ? hex : '#fdf8ec'); hull(-0.074, 0.072, 0.05, 0.048, 0.08, hex);
  if (st.closed) return;
  p.poly([...at(-0.055, -0.036, 0.081), ...at(0.055, -0.036, 0.081), ...at(0.055, 0.036, 0.081), ...at(-0.055, 0.036, 0.081)], lit ? p.lit('#5a3a34') : p.col('#3c4350'));
  const high = c[2] > 1.5 ? 1 : c[2] > 0.95 ? 0.5 : 0, whee = t[2] < -0.3 || st.event;
  for (const d of [-1, 1]) { const s = at(0, d * 0.024, 0.075); person(p, s[0], s[1], s[2], car.n * 7 + d + 40, { h: 0.17, seat: true, arms: whee && !smoke ? [2.7, 2.6] : smoke && d > 0 ? [0.4, 2.5] : undefined }); }
  const s = at(0, 0, 0.1);
  if (smoke) brolly(p, s[0], s[1], s[2] + 0.06, high === 1 ? 0.19 : 0.16, high);
  if (st.event && c[0] > 1.2 && c[1] > 0.9) for (const d of [-1, 0, 1]) fluff(p, s[0] + d * 0.045, s[1], s[2] + 0.03 - 0.02 * Math.abs(d), 0.055, car.n + d + 1);
}

// The coaster on its white trestle, in short lengths, so that people and stalls stand among them.
function coaster(m: DistrictModel, st: Stage, now: Showing): void {
  const { at, side } = COURSE, n = at.length, cars = trains(st, now.turn), smoke = now.scene === 1 && !st.closed, W = 0.068;
  // A car is drawn with whichever length under it is nearest the camera.
  const under = (q: number) => 2 * Math.floor(((q + n) % n) / 2);
  const owner = (p: Painter, q: number) => [under(q - 1.1), under(q), under(q + 1.1)].reduce((a, b) => (near(p, at[b + 1][0], at[b + 1][1]) > near(p, at[a + 1][0], at[a + 1][1]) + 1e-6 ? b : a));
  for (let i = 0; i < n; i += 2) {
    const a = at[i], b = at[(i + 2) % n], sa = side[i], sb = side[(i + 2) % n], foot = a[1] < EDGE ? DECK : 0;
    let [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])], [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    if (x1 - x0 < 0.4 * (y1 - y0)) { x0 -= 0.03; x1 += 0.03; } else if (y1 - y0 < 0.4 * (x1 - x0)) { y0 -= 0.03; y1 += 0.03; }
    if (y0 < EDGE && y1 > EDGE) y1 = EDGE;      // a length over the deck's edge sorts with the deck
    m.add(x0, y0, y0 < EDGE ? DECK : 0, x1, y1, Math.max(a[2], b[2]) + 0.02, (p) => {
      const lit = staffLit(p) && !st.closed, lw = Math.max(0.65, p.B * 0.0095), low = Math.min(a[2], b[2]) - 0.03, far = near(p, sa[0], sa[1]) > near(p, 0, 0) ? -1 : 1;
      const timber = (f: number) => (lit ? p.lit('#c9a988', f * 0.62) : p.col('#fcf7ea', f));
      for (const e of [far, -far]) {
        const c = timber(e === far ? 0.82 : 1), ax = a[0] + sa[0] * 0.05 * e, ay = a[1] + sa[1] * 0.05 * e, bx = b[0] + sb[0] * 0.05 * e, by = b[1] + sb[1] * 0.05 * e;
        p.line(ax, ay, foot, ax, ay, a[2], c, lw * 1.25);
        for (let z = foot + 0.2, k = i / 2; z < low; z += 0.2, k++) {
          p.line(ax, ay, z, bx, by, z, c, lw * 0.75);
          const z1 = Math.min(z + 0.2, low);
          if (k % 2) p.line(ax, ay, z, bx, by, z1, c, lw * 0.55); else p.line(ax, ay, z1, bx, by, z, c, lw * 0.55);
        }
        if (e > 0 && a[2] - foot > 0.75 && i % 4 === 0) p.line(ax, ay, foot + (a[2] - foot) * 0.72, a[0] + sa[0] * 0.19, a[1] + sa[1] * 0.19, foot, c, lw * 1.1);
      }
      const edge = (k: number, d: number, z = 0): V3 => { const q = at[k % n], s = side[k % n]; return [q[0] + s[0] * d, q[1] + s[1] * d, q[2] + z]; };
      for (const k of [i, i + 1].sort((u, v) => near(p, at[u][0], at[u][1]) - near(p, at[v][0], at[v][1]))) {
        p.poly([...edge(k, -far * W), ...edge(k + 1, -far * W), ...edge(k + 1, -far * W, -0.032), ...edge(k, -far * W, -0.032)], lit ? p.lit('#d8402f', 0.5) : p.col('#b3362a'));
        p.poly([...edge(k, -W), ...edge(k + 1, -W), ...edge(k + 1, W), ...edge(k, W)], lit ? p.lit('#d8402f', 0.75) : p.col('#dd4633', at[(k + 1) % n][2] < at[k][2] - 0.02 ? 0.96 : 1.04));
        for (const d of [-0.034, 0.034]) p.line(...edge(k, d, 0.004), ...edge(k + 1, d, 0.004), lit ? p.lit('#ffe9c4', 0.8) : p.col('#fdf8ec'), lw * 0.9);
        if (lit) for (const d of [far, -far]) lamp(p, edge(k, d * W), d === far ? 0.011 : 0.016, '#ffc95c', (k + 4 - now.frame) % 4 !== 0);
      }
      for (const car of cars) if (owner(p, car.q) === i) paintCar(p, car, st, smoke);
    });
    if (i % 6 === 0) { const c = at[(i + 6) % n], xs = [a[0], c[0]].sort((u, v) => u - v), ys = [a[1], c[1]].sort((u, v) => u - v); m.mass.push([xs[0] - 0.05, ys[0] - 0.05, xs[1] - xs[0] + 0.1, ys[1] - ys[0] + 0.1, Math.min(a[2], c[2]) + 0.05]); }
  }
  // Smoke behind the high turn and a little in front of it, whichever way the camera faces.
  if (smoke) for (const [x, y] of [[0.06, 0.26], [1.32, 0.26], [0.06, 1.37], [1.32, 1.37]]) m.add(x - 0.01, y - 0.01, DECK, x + 0.01, y + 0.01, 2.5, (p) => {
    const d = near(p, x, y) - near(p, 0.69, 0.82), [ax, ay, bx, by] = p.rot % 2 ? [0.05, 0.4, 1.05, 1.25] : [0.05, 1.25, 1.05, 0.4];
    if (Math.abs(d) > 0.9) smog(p, ax, ay, bx, by, 2.26, now.turn, d < 0 ? 0.62 : 0.14, d < 0 ? 4 : 9);
  });
  // The station: a platform and a roof the trains run in under.
  m.box(2.5, 0.87, DECK, 0.155, 0.51, 0.17, '#e9e3d5', { top: '#d9b483' });
  for (const [x, y] of [[2.53, 0.88], [2.53, 1.34]]) m.box(x, y, DECK + 0.17, 0.02, 0.02, 0.33, '#fdf8ec');
  for (const [x, y] of [[2.9, 0.88], [2.9, 1.34]]) m.box(x, y, DECK, 0.02, 0.02, 0.5, '#fdf8ec');
  m.add(2.47, 0.8, 0.63, 2.95, 1.42, 0.86, (p) => {
    p.gable(2.5, 0.83, 0.64, 0.43, 0.56, 0.18, st.closed ? '#6f9895' : '#2fa8a0', '#fdf8ec', 0.02, 'y');
    if (staffLit(p) && !st.closed) for (let k = 0; k <= 6; k++) lamp(p, [p.visible('e') ? 2.95 : 2.48, 0.83 + 0.56 * k / 6, 0.63], 0.012, '#fff0c0');
  });
  m.mark(2.5, 0.83, 0.43, 0.56, 0.8);
}

// The wheel's shadow on the deck or the sand.
function wheelShade(p: Painter, zp: number, turn: number): void {
  const { x, y, z, r } = WHEEL, w = p.B * 0.03;
  castLine(p, Array.from({ length: 40 }, (_, k) => [x + Math.cos(k / 40 * TAU) * r, y, z + Math.sin(k / 40 * TAU) * r]).flat(), zp, w, true);
  for (let k = 0; k < 4; k++) { const a = (k + turn) * TAU / 8; castLine(p, [x - Math.cos(a) * r, y, z - Math.sin(a) * r, x + Math.cos(a) * r, y, z + Math.sin(a) * r], zp, w * 0.4); }
  for (const d of [-1, 1]) castLine(p, [x, y, z, x + d * 0.46, y, DECK], zp, w);
}

// A carousel at the end of the pier, its horses going round.
function carousel(m: DistrictModel, x: number, y: number, st: Stage, turn: number): void {
  const z = DECK, r = 0.27, zr = z + 0.34, top = z + 0.53;
  m.add(x - r, y - r, z, x + r, y + r, z + 0.66, (p) => {
    const lit = staffLit(p) && !st.closed, g = ctx(p);
    p.cylinder(x, y, z, z + 0.035, r - 0.01, '#d8402f', true); p.disc(x, y, z + 0.036, r - 0.03, lit ? p.lit('#e8b878') : p.col('#e2bd86'));
    if (st.closed) p.cylinder(x, y, z + 0.035, zr, r - 0.04, '#b9b6ab', false);
    else {
      const horse = (k: number): Item => {
        const a = (k + turn) * TAU / 6, hx = x + Math.cos(a) * 0.17, hy = y + Math.sin(a) * 0.17, hz = z + 0.11 + 0.025 * Math.sin((turn + (k % 2) / 2) * TAU), left = p.X(x - Math.sin(a), y + Math.cos(a)) < p.X(x, y) ? -1 : 1;
        return { x: hx, y: hy, draw: () => {
          const X = p.X(hx, hy), Y = p.Y(hx, hy, hz), u = 0.05 * p.S, c = (hex: string, f = 1) => (lit ? p.lit(hex, 0.92 * f) : p.col(hex, f));
          p.line(hx, hy, z + 0.03, hx, hy, zr, c('#f5c63c'), Math.max(0.7, p.B * 0.008));
          g.strokeStyle = c('#e9e3d5', 0.85); g.lineWidth = Math.max(0.7, u * 0.24); g.beginPath(); for (const d of [-0.7, -0.4, 0.45, 0.8]) { g.moveTo(X + d * u * 0.9, Y); g.lineTo(X + d * u * 1.15, Y + u * 0.95); } g.stroke();
          g.fillStyle = c('#fdfaf2'); g.beginPath(); g.ellipse(X, Y, u, u * 0.45, 0, 0, TAU); g.fill();
          g.beginPath(); g.moveTo(X + left * u * 0.55, Y - u * 0.1); g.lineTo(X + left * u * 0.95, Y - u * 1.05); g.lineTo(X + left * u * 1.6, Y - u * 0.7); g.lineTo(X + left * u * 1.05, Y + u * 0.1); g.closePath(); g.fill();
          g.fillStyle = c(HUES[k % 8]); g.fillRect(X - u * 0.4, Y - u * 0.5, u * 0.75, u * 0.5);
        } };
      };
      backToFront(p, [...[0, 1, 2, 3, 4, 5].map(horse), { x, y, draw: () => { p.cylinder(x, y, z + 0.035, zr, 0.075, lit ? '#ffe9b0' : '#f7ecd2', false); if (lit) glowAt(p, x, y, z + 0.2, 0.3, '#ffcf7a', 0.5); } }]);
    }
    const n = 16;
    cone(p, x, y, zr, top, r, n, st.closed ? '#8a7f86' : '#e66ab0', (c, f = 1) => (lit ? p.lit(c, f * 0.76) : p.col(c, f)), 0.052);
    if (lit) for (let k = 0; k < n; k++) { const a = k / n * TAU, q: V3 = [x + Math.cos(a) * r, y + Math.sin(a) * r, zr]; if (near(p, q[0], q[1]) > near(p, x, y) - 0.05) lamp(p, q, 0.013, '#ffc24d', (k + Math.floor(turn * 4)) % 2 === 0); }
    p.line(x, y, top, x, y, top + 0.1, p.col('#8d959e'), Math.max(0.8, p.B * 0.01));
    p.disc(x, y, top + 0.01, 0.022, lit ? p.lit('#ffe08a') : p.col('#f5c63c'));
    if (!st.closed) p.poly([x, y, top + 0.11, x + 0.1, y, top + 0.085 + 0.008 * sway(turn), x, y, top + 0.055], p.col('#3b82d6'));
  });
  m.mark(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6, z + 0.45);
}

// The gate from the street: striped poles and a sunburst between them.
function gate(m: DistrictModel, x: number, y: number, st: Stage): void {
  const half = 0.36, z = DECK, zs = z + 0.4;
  m.add(x - half - 0.04, y - 0.03, z, x + half + 0.04, y + 0.03, zs + 0.4, (p) => {
    const lit = staffLit(p) && !st.closed, side: Side = p.visible('s') ? 's' : 'n';
    for (const d of [-1, 1]) {
      const px = x + d * half;
      p.cylinder(px, y, z, zs, 0.026, '#fdf8ec', true);
      for (let k = 0; k < 4; k++) p.cylinder(px, y, z + 0.03 + k * 0.1, z + 0.08 + k * 0.1, 0.0265, st.closed ? '#a8665c' : '#e5484d', false);
      p.disc(px, y, zs + 0.02, 0.035, lit ? p.lit('#ffe9a8') : p.col('#f5c63c'));
    }
    const n = 9, at = (t: number, q: number): V3 => [x + Math.cos(Math.PI * t) * q, y, zs - 0.02 + Math.sin(Math.PI * t) * q * 0.9];
    for (let k = 0; k < n; k++) p.poly([x, y, zs - 0.02, ...at(k / n, 0.34), ...at((k + 0.5) / n, 0.35), ...at((k + 1) / n, 0.34)], lit ? p.lit(k % 2 ? '#ffd36b' : '#e5484d', 0.92) : p.col(k % 2 ? '#fbd98a' : '#e5484d', st.closed ? 0.78 : p.shadeOf(side) + 0.12));
    p.poly([x, y, zs - 0.02, ...Array.from({ length: 13 }, (_, k) => at(k / 12, 0.17)).flat()], lit ? p.lit('#24405e') : p.col('#2f6f9e'));
    neonSign(p, side, y, x, zs + 0.05, 0.085, 'wave', '#9fe8ff', { on: !st.closed, w: 0.014 });
    p.box(x - half, y - 0.02, zs - 0.05, half * 2, 0.04, 0.03, '#fdf8ec');
    if (lit) for (let k = 0; k <= 12; k++) lamp(p, at(k / 12, 0.355), 0.013, '#ffd678');
  });
  m.mark(x - half, y - 0.02, half * 2, 0.04, zs + 0.25);
}

// A test of strength: the mallet swings, the puck climbs and the bell lights up.
function striker(m: DistrictModel, x: number, y: number, st: Stage, frame: number): void {
  const z = DECK, rise = st.closed ? 0 : [0, 0.55, 1, 0.5][frame], raised = frame === 0 || frame === 3;
  m.add(x - 0.05, y - 0.05, z, x + 0.23, y + 0.05, z + 0.86, (p) => {
    const lit = staffLit(p) && !st.closed, side: Side = p.visible('s') ? 's' : 'n', pl = side === 's' ? y + 0.022 : y - 0.022;
    p.box(x - 0.05, y - 0.045, z, 0.1, 0.09, 0.05, '#3b82d6');
    p.box(x - 0.032, y - 0.022, z + 0.05, 0.064, 0.044, 0.66, '#fdf8ec');
    ['#62b957', '#f5c63c', '#f08a32', '#e5484d'].forEach((hex, k) => p.wall(side, pl, x - 0.026, x + 0.026, z + 0.07 + k * 0.155, z + 0.215 + k * 0.155, lit ? p.lit(hex, 0.8) : p.col(hex, p.shadeOf(side))));
    p.wall(side, pl, x - 0.03, x + 0.03, z + 0.08 + rise * 0.56, z + 0.115 + rise * 0.56, lit ? p.lit('#ffffff') : p.col('#23262d'));
    if (rise === 1) soft(p, p.X(x, y), p.Y(x, y, z + 0.77), 0.17 * p.S, 1, glare('#ffe08a', 0.85), glare('#ffe08a', 0));
    p.disc(x, y, z + 0.73, 0.045, p.col('#c98a1a')); p.dome(x, y, z + 0.73, 0.045, lit ? '#ffffff' : '#f5c63c');
    if (st.closed) return;
    person(p, x + 0.15, y, z, 23, { top: '#e5484d', arms: raised ? [2.9, 2.7] : [1.35, 0.9] });
    const X = p.X(x + 0.15, y), Y = p.Y(x + 0.15, y, z), H = 0.2 * p.zk, g = ctx(p), [hx, hy] = raised ? [X + H * 0.35, Y - H * 1.45] : [p.X(x + 0.03, y) , p.Y(x + 0.03, y, z + 0.09)];
    g.strokeStyle = p.col('#8a5d3b'); g.lineWidth = Math.max(0.8, H * 0.08); g.beginPath(); g.moveTo(X, Y - H * (raised ? 1.05 : 0.62)); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = p.col('#4a5058'); g.fillRect(hx - H * 0.13, hy - H * 0.09, H * 0.26, H * 0.18);
  });
  m.mark(x - 0.04, y - 0.04, 0.08, 0.08, z + 0.72);
}

// The ticket booth: eight sides under a striped cone.
function booth(m: DistrictModel, x: number, y: number, st: Stage, hex: string): void {
  const z = DECK, r = 0.12, h = 0.3, lit = (p: Painter) => staffLit(p) && !st.closed;
  m.add(x - r - 0.02, y - r - 0.02, z, x + r + 0.02, y + r + 0.02, z + h + 0.22, (p) => {
    const oct = (q: number, k: number): [number, number] => { const a = (k + 0.5) / 8 * TAU; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; };
    prism(p, [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => oct(r, k)), z, z + h, '#fdf8ec');
    for (let k = 0; k < 8; k++) {
      const [ax, ay] = oct(r + 0.001, k), [bx, by] = oct(r + 0.001, k + 1), f = faceShade(p, by - ay, ax - bx);
      if (f === null) continue;
      const pt = (t: number): [number, number] => [ax + (bx - ax) * t, ay + (by - ay) * t];
      p.poly([...pt(0), z, ...pt(1), z, ...pt(1), z + 0.11, ...pt(0), z + 0.11], p.col(k % 2 ? hex : mix(hex, '#ffffff', 0.25), f));
      p.poly([...pt(0.16), z + 0.13, ...pt(0.84), z + 0.13, ...pt(0.84), z + 0.25, ...pt(0.16), z + 0.25], st.closed ? p.col('#a99d88', f) : lit(p) ? p.lit('#ffd98a') : p.col('#7ea9bd', f));
    }
    cone(p, x, y, z + h - 0.01, z + h + 0.17, r + 0.035, 8, hex, washed(p, !st.closed));
    p.disc(x, y, z + h + 0.18, 0.02, p.col('#f5c63c'));
  });
  m.mark(x - r, y - r, 2 * r, 2 * r, z + h + 0.08);
}

function boardwalk(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn } = now, winter = st.closed, still = winter ? 0 : turn, wheel = v === 0, glints: Glint[] = [];
  if (!winter) {
    if (wheel) for (let k = 0; k < 40; k++) { const a = (k + turn * 5) * TAU / 40; glints.push({ x: WHEEL.x + Math.cos(a) * WHEEL.r, y: WHEEL.y, z: WHEEL.z + Math.sin(a) * WHEEL.r, hex: hue(a), r: 0.026 }); }
    else COURSE.at.forEach(([x, y, z], i) => { if (y > 1 && i % 2) glints.push({ x, y, z: y > EDGE ? z * 0.8 : z, hex: i % 8 === 1 ? '#ff7a4a' : '#ffc95c', r: 0.024 }); });
    for (const x of wheel ? [0.8, 1.45, 2.05] : [0.6, 1.3, 1.9]) glints.push({ x, y: EDGE - 0.06, z: 0.43, hex: '#ffe2a0', r: 0.035 });
  }
  const shade = (p: Painter, zp: number) => {
    if (wheel) wheelShade(p, zp, still); else coasterShade(p, zp);
    if (!staffLit(p) || winter) return;
    if (wheel) spill(p, WHEEL.x, WHEEL.y, zp, 1.15, '#ff9ccb', 0.26); else for (const [x, y] of [[1.2, 1.2], [2.0, 1.3], [0.5, 0.9]]) spill(p, x, y, zp, 0.7, '#ffb45a', 0.24);
    for (const [x, y] of wheel ? [[0.3, 0.62], [0.78, 0.62], [2.2, 0.62], [2.66, 0.62], [2.67, 1.75]] : [[0.3, 1.74], [0.74, 1.74], [1.57, 1.74], [2.6, 1.1]]) spill(p, x, y, zp, 0.42, '#ffcf7a', 0.4);
  };
  lot(m, winter ? '#dccfaa' : '#f3e0ad', (p) => { shore(p, turn, winter, glints); clipTo(p, 0.03, 0.03, 2.94, 2.94, 0, () => shade(p, 0.004)); });
  timber(m, 0.05, 0.13, 2.9, EDGE - 0.13, true, (p) => shade(p, DECK));
  m.box(0.95, 0.03, 0, 1.02, 0.1, 0.065, '#c79f6e');
  const front = EDGE - 0.012, back: Booth[] = [
    { x: 0.08, y: 0.17, w: 0.44, d: 0.36, hex: '#3b82d6', ware: 'prizes' }, { x: 0.55, y: 0.17, w: 0.44, d: 0.36, hex: '#f5b92e', ware: 'ices' },
    { x: 1.98, y: 0.17, w: 0.44, d: 0.36, hex: '#2fa8a0', ware: 'rings' }, { x: 2.45, y: 0.17, w: 0.44, d: 0.36, hex: '#e5484d', ware: 'prizes' }];
  const huts: Booth[] = [{ x: 0.1, y: 1.41, w: 0.4, d: 0.27, hex: '#5fb7c9', ware: 'ices', hut: true }, { x: 0.54, y: 1.41, w: 0.4, d: 0.27, hex: '#f5b92e', ware: 'prizes', hut: true }, { x: 2.36, y: 0.16, w: 0.42, d: 0.27, hex: '#e5746b', ware: 'rings', hut: true }];
  const floss: Booth = wheel ? { x: 2.46, y: 1.41, w: 0.42, d: 0.27, hex: '#e66ab0', ware: 'floss' } : { x: 1.36, y: 1.41, w: 0.42, d: 0.27, hex: '#e66ab0', ware: 'floss', hut: true };
  (wheel ? back : huts).forEach((b, k) => stall(m, b, st, k + 1));
  if (st.event) runaway(m, floss, st, turn, wheel ? [WHEEL.x + WHEEL.r * 0.91, WHEEL.y, WHEEL.z - 0.4] : undefined); else stall(m, floss, st, 5);
  gate(m, 1.485, 0.2, st);
  if (wheel) {
    timber(m, 0.05, EDGE, 0.63, 1.16, false);
    ferrisWheel(m, st, now);
    carousel(m, 0.365, 2.5, st, still);
    booth(m, 2.7, 0.92, st, '#3b82d6');
    striker(m, 0.76, 1.55, st, now.frame);
    rail(m, 0.69, EDGE + 0.012, 0.69, 2.84); rail(m, 0.07, 0.6, 0.07, EDGE - 0.01); rail(m, 0.07, EDGE + 0.012, 0.07, 2.84); rail(m, 0.09, 2.86, 0.67, 2.86);
    rail(m, 0.72, front, 0.98, front); rail(m, 1.24, front, 2.92, front); rail(m, 2.93, 0.6, 2.93, 1.68);
    m.add(0.72, 2.9, 0, 0.8, 2.96, 0.36, (p) => { p.line(0.76, 2.93, 0, 0.76, 2.93, 0.17, p.col('#8a6443'), Math.max(1.4, p.B * 0.03)); pelican(p, 0.76, 2.93, 0.17, 4, turn, 0.8); });
  } else {
    coaster(m, st, now);
    booth(m, 1.9, 0.86, st, '#e5484d');
    rail(m, 0.07, front, 0.98, front); rail(m, 1.24, front, 2.1, front); rail(m, 0.07, 0.3, 0.07, 1.36);
  }
  m.box(1.0, EDGE, 0, 0.22, 0.07, 0.085, '#c79f6e'); m.box(1.0, EDGE + 0.07, 0, 0.22, 0.07, 0.045, '#d2aa78');
  for (const x of wheel ? [1.3, 1.85] : st.event ? [1.92] : [1.29, 1.92]) globe(m, x, EDGE - 0.06, DECK, 0.3, !winter);
  const [sand, wide] = wheel ? [0.88, 1.98] : [0.18, 1.86];
  if (winter) {
    m.add(sand + 0.76, 1.95, 0, sand + 1.16, 2.03, 0.25, (p) => {
      const x = sand + 0.84;
      person(p, x, 1.99, 0, 5, { top: '#3f5573', coat: 0.6, hat: '#b5473a', arms: [0.2, 1.1] });
      p.line(x + 0.035, 1.99, 0.115, x + 0.2, 1.99, 0.055, p.col('#b5473a'), Math.max(0.6, p.B * 0.006)); dog(p, x + 0.24, 1.99, 0, '#8a5d3b', turn);
    });
    return;
  }
  const camps = Math.floor(wide / 0.29);
  if (st.busy) for (let k = 0; k < camps * 2; k++) { const x = sand + (k % camps) * 0.29 + (k < camps ? 0 : 0.1); if (!st.event || x < floss.x - 0.46 || x > floss.x + floss.w + 0.2) pitch(m, x, k < camps ? 1.97 : 2.165, k); }
  else for (const [t, k] of [[0.06, 1], [0.36, 6], [0.82, 3]]) pitch(m, sand + wide * t, 2.0, k);
  scatter(sand, SHORE + 0.17, wide, 0.42, st.busy ? 13 : 5, 6, 0.09).forEach(([x, y, k], i) => m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.07, (p) => figure(p, x, y, 0.006 + 0.006 * sway(turn, k), k, { swim: true, shirt: HUES[i % 8] })));
  if (st.busy) file(m, wheel ? (st.event ? [1.66, 1.48, 1.98, 1.48] : [1.72, 1.48, 2.36, 1.48]) : [2.42, 1.3, 2.42, 0.86, 2.05, 0.8], wheel ? (st.event ? 4 : 8) : 9, 0.082, DECK, turn, 11, (p, x, y, k) => figure(p, x, y, DECK, k * 5 + 9));
  const crowd = st.busy ? 24 : 9;
  people(m, clearOf(m, wheel ? scatter(0.15, 0.62, 2.7, 0.36, crowd, 31, 0.1) : [...scatter(0.95, 0.68, 1.3, 0.34, crowd, 31, 0.1), ...scatter(1.0, 0.27, 1.6, 0.12, 6, 37, 0.1)], 0.03, DECK), DECK);
  people(m, clearOf(m, scatter(wheel ? 0.95 : 0.1, 1.44, wheel ? 1.4 : 1.95, 0.22, crowd * 0.7, 47, 0.1), 0.03, DECK), DECK);
}

export const BOARDWALK = defineDistrict({
  key: 'boardwalk', name: 'Boardwalk', family: 'services', size: 3, height: 2.5, variants: 2, frames: 4, beat: 0.35, scenes: 2,
  stages: ['The ride turning, a few on the sand', 'High summer, every inch of sand taken', 'Shut for the winter, one person and a dog', 'The cotton-candy machine gets out of hand'],
  front: 'The sand and the sea face +y; the gate from the street is at the back.',
  lit: 'staff',
  build: boardwalk,
});

// ---- Observatory ------------------------------------------------------------------------------------

// The hilltop, and which way each scene's telescopes point. In scene 0 they're tipped up at the sky.
const CREST = 0.24;
const AIM: readonly (readonly [number, number])[] = [[0, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
// The modern one's window: an arc in the hillside, bowed toward the front.
const BOW = { x: 1.02, y: 0.42, r: 0.94, half: 0.64 } as const;

// The hill's height: a gentle slope in front to walk up and steeper sides, some of them rock.
function hill(v: number, x: number, y: number): number {
  const a = Math.atan2(y - 0.9, x - 1), dx = Math.max(0.36 - x, 0, x - 1.34) / (x < 1 ? 0.33 : 0.63), dy = Math.max(0.68 - y, 0, y - 1.12) / (y < 0.9 ? 0.65 : 0.85);
  const e = Math.hypot(dx, dy) * (1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(7 * a + 2)), t = Math.min(1, Math.max(0, (e - 0.36) / 0.62)), h = CREST * (1 - 0.22 * t - 0.78 * t * t * (3 - 2 * t));
  if (v === 0) return h;
  // The cut behind the glass is sheer, and eases out into the slope at either end.
  const q = Math.hypot(x - BOW.x, y - BOW.y), off = Math.abs(Math.atan2(x - BOW.x, y - BOW.y)), ease = (t: number) => Math.min(1, Math.max(0, t));
  return h + (Math.min(h, 0.035) - h) * ease((0.9 - off) / 0.24) * ease((q - BOW.r + 0.05) / (0.01 + 1.5 * Math.max(0, off - BOW.half)));
}

function paintHill(p: Painter, v: number): void {
  const N = p.B > 90 ? 60 : 38, c = 1.94 / N, lap = 0.6 / p.B, g = ctx(p), h: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) h.push(i % N && j % N ? hill(v, 0.03 + i * c, 0.03 + j * c) : 0);
  // Cells of one shade in one band of depth are filled together, far quicker than one at a time.
  const shades = new Map<string, { d: number; fill: string; quads: number[][] }>();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * (N + 1) + i, [a, b, d, e] = [h[k], h[k + 1], h[k + N + 2], h[k + N + 1]], x = 0.03 + i * c, y = 0.03 + j * c;
    if (Math.max(a, b, d, e) < 0.002) continue;
    const sx = (b + d - a - e) / 2 / c, sy = (d + e - a - b) / 2 / c, l = Math.hypot(sx, sy, 1);
    if (facing(p, -sx / l, -sy / l, 1 / l) <= 0) continue;
    // Sunlight from the left of the screen; steep ground is rock.
    const na = (p.A(-sx, -sy) - p.A(0, 0)) / l, nb = (p.Bv(-sx, -sy) - p.Bv(0, 0)) / l, sun = Math.max(0, -0.264 * na + 0.396 * nb + 0.879 / l);
    const rock = Math.round(6 * Math.min(1, Math.max(0, (Math.hypot(sx, sy) + 0.16 * Math.sin(x * 11 + 1) * Math.sin(y * 9) - 0.8) / 0.25))) / 6;
    const band = Math.floor(10 * near(p, x + c / 2, y + c / 2)), fill = p.col(mix('#86d070', '#b3ac9b', rock), 0.52 + 0.546 * Math.round(40 * sun) / 40), key = `${band} ${fill}`;
    let q = shades.get(key);
    if (!q) shades.set(key, q = { d: band / 10, fill, quads: [] });
    const x0 = Math.max(0.03, x - lap), y0 = Math.max(0.03, y - lap), x1 = Math.min(1.97, x + c + lap), y1 = Math.min(1.97, y + c + lap);
    q.quads.push([x0, y0, a, x1, y0, b, x1, y1, d, x0, y1, e]);
  }
  const items = [...shades.values()].map(({ d, fill, quads }) => ({ d, draw: () => {
    g.beginPath();
    for (const q of quads) { for (let i = 0; i < 12; i += 3) { const X = p.X(q[i], q[i + 1]), Y = p.Y(q[i], q[i + 1], q[i + 2]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.closePath(); }
    g.fillStyle = fill; g.fill();
  } }));
  CRAGS[v].forEach(([x, y, s], k) => items.push({ d: near(p, x, y, s * 1.3), draw: () => crag(p, x, y, hill(v, x, y) - 0.02, s, k + 3 * v) }));
  for (const q of items.sort((a, b) => a.d - b.d)) q.draw();
}
// Where rock breaks through the grass: x, y and size.
const CRAGS = [
  [[1.62, 0.95, 0.085], [1.7, 1.08, 0.055], [1.56, 1.24, 0.05], [1.3, 0.3, 0.09], [1.12, 0.22, 0.06], [0.5, 0.36, 0.08], [0.38, 0.44, 0.05], [0.12, 1.26, 0.06], [0.3, 1.42, 0.05]],
  [[1.72, 0.86, 0.075], [1.66, 1.14, 0.1], [1.76, 1.24, 0.055], [1.2, 0.2, 0.08], [1.02, 0.14, 0.055], [0.62, 0.2, 0.075], [0.39, 1.15, 0.1], [0.27, 1.22, 0.06]],
] as const;
// A faceted boulder on height z.
function crag(p: Painter, x: number, y: number, z: number, s: number, k: number): void {
  const n = 6, at = (i: number, q: number, h: number): V3 => { const a = (i + 0.4 * hash01(i % n, k, 21)) / n * TAU, r = s * q * (0.85 + 0.3 * hash01(i % n, k, 22)); return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + h * (0.8 + 0.4 * hash01(i % n, k, 23))]; };
  const m = new Mesh();
  for (let i = 0; i < n; i++) { m.face([...at(i, 1, 0), ...at(i + 1, 1, 0), ...at(i + 1, 0.72, s * 0.62), ...at(i, 0.72, s * 0.62)], '#aaa496', x, y, z); m.face([...at(i, 0.72, s * 0.62), ...at(i + 1, 0.72, s * 0.62), x, y, z + s * 0.95], '#b8b2a3', x, y, z); }
  m.draw(p, { contrast: 1.25 });
}

// The shadow by day of discs [x, y, z, r] on the hill, laid over its slopes.
function hillShade(p: Painter, v: number, discs: readonly (readonly [number, number, number, number])[]): void {
  if (p.night) return;
  const ring = discs.flatMap(([x, y, z, r]) => Array.from({ length: 16 }, (_, k) => {
    const t = z - CREST, a = k / 16 * TAU;
    return [p.A(x, y) + Math.cos(a) * r + 0.3 * t, p.Bv(x, y) + Math.sin(a) * r - 0.45 * t];
  })), hull = convexHull(ring) as number[][], g = ctx(p);
  g.beginPath();
  hull.forEach((q, i) => {
    const s = hull[(i + 1) % hull.length];
    for (let j = 0; j < 4; j++) {
      const a = q[0] + (s[0] - q[0]) * j / 4, b = q[1] + (s[1] - q[1]) * j / 4;
      let t = 0;
      const at = (): [number, number] => [Math.min(1.97, Math.max(0.03, a + 0.3 * t)), Math.min(1.97, Math.max(0.03, b - 0.45 * t))];
      while (t < CREST && CREST - t > hill(v, unrotX(p.rot, 2, ...at()), unrotY(p.rot, 2, ...at()))) t += 0.01;
      const [A, B] = at();
      if (i || j) g.lineTo(p.sx(A, B), p.sy(A, B, CREST - t)); else g.moveTo(p.sx(A, B), p.sy(A, B, CREST - t));
    }
  });
  g.closePath(); g.fillStyle = 'rgba(22,34,48,0.2)'; g.fill();
}

// A smooth line through [x, y, ...], as points.
function bend(path: readonly number[], n = 8): [number, number][] {
  const m = path.length / 2, q = (k: number, j: number) => path[2 * Math.min(m - 1, Math.max(0, k)) + j], out: [number, number][] = [];
  for (let k = 0; k + 1 < m; k++) for (let i = 0; i < n; i++) {
    const t = i / n, f = (j: number) => { const [a, b, c, d] = [q(k - 1, j), q(k, j), q(k + 1, j), q(k + 2, j)]; return b + 0.5 * ((c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
    out.push([f(0), f(1)]);
  }
  out.push([q(m - 1, 0), q(m - 1, 1)]);
  return out;
}
// The winding path, from the door down to the front.
const PATHS = [
  bend([1.12, 1.33, 1.06, 1.42, 0.76, 1.44, 0.6, 1.53, 0.72, 1.66, 1.1, 1.69, 1.5, 1.68, 1.72, 1.78, 1.7, 1.97]),
  bend([1.02, 1.37, 1.0, 1.5, 0.78, 1.58, 0.66, 1.7, 0.84, 1.82, 1.2, 1.78, 1.52, 1.74, 1.7, 1.83, 1.7, 1.97]),
] as const;

function paintPath(p: Painter, v: number, turn: number, lights: boolean): void {
  const path = PATHS[v], W = 0.052, edge = (k: number, d: number): V3 => {
    const [ax, ay] = path[Math.max(0, k - 1)], [bx, by] = path[Math.min(path.length - 1, k + 1)], l = Math.hypot(bx - ax, by - ay) || 1, x = path[k][0] - (by - ay) / l * d, y = Math.min(1.97, path[k][1] + (bx - ax) / l * d);
    return [x, y, hill(v, x, y) + 0.004];
  };
  // Lengths on the far side of the hill are behind it.
  const seen = path.map(([x, y]) => facing(p, (hill(v, x - 0.03, y) - hill(v, x + 0.03, y)) / 0.06, (hill(v, x, y - 0.03) - hill(v, x, y + 0.03)) / 0.06, 1) > 0.03);
  for (const [w, hex] of v ? [[W + 0.012, '#c9ccc8'], [W, '#e9ebe6']] as const : [[W + 0.012, '#b7a47c'], [W, '#e6d6ae']] as const) for (let k = 0; k + 1 < path.length; k++) if (seen[k]) p.poly([...edge(k, -w), ...edge(k + 1, -w), ...edge(k + 1, w), ...edge(k, w)], p.col(hex));
  for (let k = 3; k + 3 < path.length; k += 3) if (seen[k]) p.line(...edge(k, -W), ...edge(k, W), p.col(v ? '#c4c8c4' : '#b39a6c'), Math.max(0.6, p.B * 0.007));
  // Stars of light along both edges.
  if (p.night && lights) for (let k = 2; k + 1 < path.length; k += 4) for (const d of [-1, 1]) {
    if (!seen[k]) continue;
    const q = edge(k + (d > 0 ? 2 : 0), d * (W + 0.02)), X = p.X(q[0], q[1]), Y = p.Y(...q) - 0.012 * p.B, R = (0.021 + 0.009 * sway(turn, k * 2 + d)) * p.B, g = ctx(p);
    soft(p, X, Y, R * 2, 1, 'rgba(255,238,196,0.45)', 'rgba(255,238,196,0)');
    g.fillStyle = 'rgba(255,250,232,0.96)'; g.beginPath();
    for (let j = 0; j < 8; j++) { const a = j / 8 * TAU - Math.PI / 2, r = j % 2 ? R * 0.24 : R; if (j) g.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); else g.moveTo(X, Y - R); }
    g.closePath(); g.fill();
  }
}

// A panel on an upright cylinder from angle a0 to a1, with a round head if `arch`, in its own light if `glow`.
function curved(p: Painter, x: number, y: number, r: number, a0: number, a1: number, z0: number, z1: number, hex: string, arch = false, glow = false): void {
  const am = (a0 + a1) / 2, cx = Math.cos(am), sy = Math.sin(am);
  if (facing(p, cx, sy, 0) < 0.1) return;
  const lean = (p.Bv(cx, sy) - p.Bv(0, 0)) - (p.A(cx, sy) - p.A(0, 0)), rise = arch ? r * (a1 - a0) / 2 : 0, v: number[] = [];
  for (let k = 0; k <= 3; k++) { const a = a0 + (a1 - a0) * k / 3; v.push(x + Math.cos(a) * r, y + Math.sin(a) * r, z0); }
  for (let k = 0; k <= 8; k++) { const a = a1 + (a0 - a1) * k / 8; v.push(x + Math.cos(a) * r, y + Math.sin(a) * r, z1 - rise + rise * Math.sin(k / 8 * Math.PI)); }
  p.poly(v, glow ? p.lit(hex) : p.col(hex, 0.84 + 0.17 * lean));
}

// A round bar between two points, lit from the left, as wide at each end as r0 and r1.
function tube(p: Painter, a: V3, b: V3, r0: number, r1: number, hex: string): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, [x, y, z] = d.map((q) => q / l), f = Math.hypot(x, y) || 1, h = [-y / f, x / f, 0], w = [h[1] * z, -h[0] * z, h[0] * y - h[1] * x], g = ctx(p);
  const ring = (c: V3, r: number) => Array.from({ length: 20 }, (_, k) => { const s = Math.sin(k / 20 * TAU) * r, t = Math.cos(k / 20 * TAU) * r, u = c[0] + h[0] * t + w[0] * s, v = c[1] + h[1] * t + w[1] * s; return [p.X(u, v), p.Y(u, v, c[2] + w[2] * s)]; });
  const hull = convexHull([...ring(a, r0), ...ring(b, r1)]) as number[][], X = (p.X(a[0], a[1]) + p.X(b[0], b[1])) / 2, Y = (p.Y(...a) + p.Y(...b)) / 2;
  let nx = p.Y(...a) - p.Y(...b), ny = p.X(b[0], b[1]) - p.X(a[0], a[1]);
  const m = Math.hypot(nx, ny) || 1, R = Math.max(r0, r1) * p.S, s = ny > 0 || (Math.abs(ny) < 1e-6 && nx > 0) ? -1 : 1;
  nx *= s / m; ny *= s / m;
  const grad = g.createLinearGradient(X + nx * R, Y + ny * R, X - nx * R, Y - ny * R);
  grad.addColorStop(0, p.col(hex, 1.02)); grad.addColorStop(0.3, p.col(mix(hex, '#ffffff', 0.45), 1.05)); grad.addColorStop(0.6, p.col(hex, 0.94)); grad.addColorStop(1, p.col(hex, 0.56));
  g.beginPath(); hull.forEach(([u, v], k) => (k ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.fillStyle = grad; g.fill();
}
function faceOn(p: Painter, c: V3, d: V3, r: number, fill: string): void {
  const f = Math.hypot(d[0], d[1]) || 1, h = [-d[1] / f, d[0] / f], w = [h[1] * d[2], -h[0] * d[2], h[0] * d[1] - h[1] * d[0]];
  p.poly(Array.from({ length: 20 }, (_, k) => { const s = Math.sin(k / 20 * TAU) * r, t = Math.cos(k / 20 * TAU) * r; return [c[0] + h[0] * t + w[0] * s, c[1] + h[1] * t + w[1] * s, c[2] + w[2] * s]; }).flat(), fill);
}

interface Scope { readonly x: number; readonly y: number; readonly z: number; readonly r: number; readonly skin: string; readonly bore: number; readonly reach: number; readonly tube: string; readonly ring: string; readonly hood: string }

// The stretch of a telescope from l0 to l1 along `d`, whose far end is at `reach`.
function barrel(p: Painter, o: V3, d: V3, s: Scope, l0: number, l1: number, reach: number): void {
  const at = (l: number, up = 0): V3 => [o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l + up], R = s.bore, mid = s.reach * 0.64, toward = facing(p, ...d) > 0, hood = s.reach * 0.16;
  const bits: [number, number, number, number, string][] = [[0, s.r * 0.98, R, R, mix(s.tube, '#20242b', 0.5)], [s.r * 0.98, mid, R, R, s.tube], [mid - R * 0.5, mid, R * 1.16, R * 1.16, s.ring], [mid, reach - hood, R * 0.84, R * 0.84, mix(s.tube, '#ffffff', 0.25)], [reach - hood, reach, R * 1.04, R * 1.26, s.hood], [reach - R * 0.3, reach, R * 1.3, R * 1.3, s.ring]];
  for (const [a, b, r0, r1, hex] of toward ? bits : bits.reverse()) if (b > l0 && a < l1) tube(p, at(Math.max(a, l0)), at(Math.min(b, l1)), r0, r1, hex);
  if (l1 >= reach - hood && s.bore > 0.05) tube(p, at(mid - R * 0.6, R * 1.3), at(mid + R * 1.5, R * 1.3), R * 0.24, R * 0.3, s.hood);
  if (l1 < reach - 1e-6 || facing(p, ...d) < 0.05) return;
  const tip = at(reach);
  faceOn(p, tip, d, R * 1.12, p.col('#20262e')); faceOn(p, tip, d, R * 0.96, p.night ? p.col('#3f6f96') : p.col('#4d86b4'));
  soft(p, p.X(tip[0], tip[1]) - R * 0.3 * p.S, p.Y(...tip) - R * 0.35 * p.S, R * 0.6 * p.S, 1, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');
}

// A dome turned toward `aim`, its shutters open on a slit from the rim to past the top, or shut.
function skyDome(p: Painter, s: Scope, aim: readonly [number, number], open: boolean, glow: number): void {
  const { x, y, z, r } = s, across = [-aim[1], aim[0]], w = s.bore * 1.42, g = ctx(p);
  const at = (v: number, e: number, q: number): V3 => { const m = Math.sqrt(Math.max(0, q * q - v * v)); return [x + across[0] * v + aim[0] * m * Math.cos(e), y + across[1] * v + aim[1] * m * Math.cos(e), z + m * Math.sin(e)]; };
  const seen = (q: V3) => facing(p, q[0] - x, q[1] - y, q[2] - z) > 0;
  p.cylinder(x, y, z - 0.035, z, r * 1.015, mix(s.skin, '#6b7076', 0.45), false);
  p.dome(x, y, z, r, s.skin);
  g.lineJoin = 'round';
  const seam = p.rgba(mix(s.skin, '#3a3f45', 0.6), 0.38), lw = Math.max(0.5, p.B * 0.005);
  for (let k = 0; k < 16; k++) {
    const a = Math.atan2(aim[1], aim[0]) + (k + 0.5) / 16 * TAU, run: number[] = [];
    for (let e = 0; e <= 1.5; e += 0.1) { const q: V3 = [x + Math.cos(a) * Math.cos(e) * r, y + Math.sin(a) * Math.cos(e) * r, z + Math.sin(e) * r]; if (seen(q)) run.push(...q); }
    if (run.length > 5) p.strokePoly(run, seam, lw, false);
  }
  // A strip of the dome between v0 and v1 across the slit, wherever it faces the camera.
  const strip = (v0: number, v1: number, q: number, fill: string, line?: string) => {
    const a: number[] = [], b: number[] = [];
    for (let e = -0.02; e <= 1.92; e += 0.05) if (seen(at((v0 + v1) / 2, e, q))) { a.push(...at(v0, e, q)); b.unshift(...at(v1, e, q)); }
    if (a.length < 6) return;
    p.poly([...a, ...b], fill);
    if (line) p.strokePoly([...a, ...b], line, lw * 1.1, true);
  };
  const leaf = p.col(mix(s.skin, '#ffffff', 0.4), 1.02), rim = p.rgba(mix(s.skin, '#3a3f45', 0.7), 0.7);
  if (!open) { strip(-w, 0, r * 1.02, leaf, rim); strip(0, w, r * 1.02, leaf, rim); return; }
  const red = staffLit(p) && glow > 0;
  strip(-w, w, r * 1.004, red ? p.lit('#a3121a') : p.col('#23272e'));
  if (red) { strip(-w * 0.62, w * 0.62, r * 1.004, p.lit('#e0281f')); const q = at(0, 0.7, r); if (seen(q)) soft(p, p.X(q[0], q[1]), p.Y(...q), r * p.S, 1, glare('#ff2a20', glow), glare('#ff2a20', 0)); }
  strip(-w * 2, -w, r * 1.035, leaf, rim); strip(w, w * 2, r * 1.035, leaf, rim);
}

// A dome on its drum with a telescope that points up at the sky, or level at the neighbors. The
// length that sticks out past the dome is a part of its own, and slides as it's brought into focus.
function telescope(m: DistrictModel, s: Scope, foot: number, st: Stage, now: Showing, base: (p: Painter) => void): void {
  const aim = AIM[now.scene], level = now.scene > 0, tilt = level ? 0 : 0.88, flat = Math.cos(tilt), open = !st.closed, R = s.r * 1.05, q = s.bore * 1.35, o: V3 = [s.x, s.y, s.z + (level ? s.r * 0.34 : s.r * 0.1)];
  const d: V3 = [aim[0] * flat, aim[1] * flat, Math.sin(tilt)], reach = s.reach - s.reach * 0.08 * (level ? [1, 0.45, 0, 0.45][now.frame] : 0), cut = Math.min(reach, R / flat);
  m.add(s.x - R, s.y - R, foot, s.x + R, s.y + R, Math.max(s.z + s.r * 1.17, open ? o[2] + d[2] * cut + q : 0), (p) => {
    base(p);
    const front = facing(p, d[0] * 0.94, d[1] * 0.94, level ? 0.33 : d[2]) > 0.12;
    if (open && !level && !front) barrel(p, o, d, s, s.r * 0.6, cut, reach);
    skyDome(p, s, aim, open, s.r * 0.95);
    if (open && front) barrel(p, o, d, s, s.r * 0.8, cut, reach);
  });
  m.mark(s.x - s.r, s.y - s.r, 2 * s.r, 2 * s.r, s.z + s.r);
  if (!open || cut >= reach) return;
  const x0 = s.x + aim[0] * R, y0 = s.y + aim[1] * R, x1 = s.x + aim[0] * s.reach * flat, y1 = s.y + aim[1] * s.reach * flat;
  m.add(Math.min(x0, x1) - (aim[0] ? 0 : q), Math.min(y0, y1) - (aim[1] ? 0 : q), o[2] + d[2] * cut - q, Math.max(x0, x1) + (aim[0] ? 0 : q), Math.max(y0, y1) + (aim[1] ? 0 : q), o[2] + d[2] * s.reach + q, (p) => barrel(p, o, d, s, cut, reach, reach));
}

// Someone flat on their back on a blanket, head uphill, now and then pointing.
function stargazer(p: Painter, v: number, x: number, y: number, k: number, coat: boolean): void {
  const l = Math.hypot(1.1 - x, 0.9 - y) || 1, u = (1.1 - x) / l, w = (0.9 - y) / l, on = (a: number, b: number, up: number): V3 => { const X = x + u * a - w * b, Y = y + w * a + u * b; return [X, Y, hill(v, X, Y) + up]; };
  const g = ctx(p), wide = p.B * 0.04, top = coat ? '#fbfdff' : ['#3f7fd6', '#d9a53a', '#b5473a', '#6b4a8e', '#2f8f8f', '#e98ad0'][k % 6];
  p.poly([...on(-0.11, -0.05, 0.004), ...on(0.1, -0.05, 0.004), ...on(0.1, 0.05, 0.004), ...on(-0.11, 0.05, 0.004)], p.col(['#c8473f', '#46688f', '#d8b45a', '#5b8a63'][k % 4]));
  p.poly([...on(-0.11, -0.012, 0.005), ...on(0.1, -0.012, 0.005), ...on(0.1, 0.012, 0.005), ...on(-0.11, 0.012, 0.005)], p.col('#f4ead0'));
  g.lineCap = 'round';
  p.line(...on(-0.09, 0, 0.018), ...on(-0.01, 0, 0.022), p.col('#37415a'), wide * 0.7); p.line(...on(-0.015, 0, 0.026), ...on(0.045, 0, 0.026), p.col(top), wide);
  if (k % 3 === 0) { const s = on(0.035, 0.018, 0.03); p.line(...s, s[0] - 0.01, s[1] + 0.01, s[2] + 0.085, p.col(top, 0.9), wide * 0.36); }
  g.lineCap = 'butt';
  const h = on(0.082, 0, 0.032); p.disc(...h, 0.024, p.col(SKIN[k % 6])); const c = on(0.093, 0, 0.034); p.disc(...c, 0.019, p.col(HAIR[(k * 3) % 5]));
}

// A signboard by the path. It shows what's worth seeing tonight: the moon, or somebody's window.
function board(m: DistrictModel, x: number, y: number, z: number, moon: boolean): void {
  m.add(x - 0.09, y - 0.012, z - 0.01, x + 0.09, y + 0.012, z + 0.24, (p) => {
    for (const d of [-0.07, 0.07]) p.line(x + d, y, z - 0.01, x + d, y, z + 0.2, p.col('#6b4a2f'), Math.max(0.9, p.B * 0.014));
    const s: Side = p.visible('s') ? 's' : 'n', f = p.shadeOf(s), zc = z + 0.155;
    p.box(x - 0.09, y - 0.008, z + 0.08, 0.18, 0.016, 0.15, '#8a5d3b');
    if (s === 'n') return;
    const e = y + 0.0085, disc = (dx: number, r: number, hex: string) => wallDisc(p, s, e, x + dx, zc, r, p.col(hex, f + 0.1));
    p.wall(s, e, x - 0.078, x + 0.078, z + 0.092, z + 0.218, p.col('#1f3357', f + 0.1));
    if (moon) { disc(0, 0.045, '#fbe9ae'); disc(0.022, 0.038, '#1f3357'); return; }
    // The window is lit, and there's someone in it.
    const bar = (u0: number, u1: number, z0: number, z1: number, hex: string) => p.wall(s, e, x + u0, x + u1, zc + z0, zc + z1, p.col(hex, f + 0.1));
    bar(-0.056, 0.056, -0.054, 0.054, '#fdf8ec'); bar(-0.047, 0.047, -0.045, 0.045, '#ffcf4a');
    disc(0, 0.017, '#4a2f3a'); wallShape(p, s, e, [x - 0.03, zc - 0.045, x + 0.03, zc - 0.045, x + 0.02, zc - 0.014, x - 0.02, zc - 0.014], p.col('#4a2f3a', f + 0.1));
    for (const d of [-1, 1]) wallShape(p, s, e, [x + d * 0.047, zc + 0.045, x + d * 0.018, zc + 0.045, x + d * 0.038, zc + 0.002, x + d * 0.036, zc - 0.045, x + d * 0.047, zc - 0.045], p.col('#c8323c', f + 0.1));
  });
}

function observatory(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, land = (x: number, y: number) => hill(v, x, y), old = v === 0;
  const main: Scope = old
    ? { x: 1.12, y: 0.9, z: CREST + 0.39, r: 0.41, skin: '#f6f4ee', bore: 0.077, reach: 0.87, tube: '#d79f3a', ring: '#fbe6ae', hood: '#5a3a20' }
    : { x: 1.27, y: 0.74, z: CREST + 0.33, r: 0.38, skin: '#cf7440', bore: 0.072, reach: 0.75, tube: '#f1f3f4', ring: '#f08a32', hood: '#2e3640' };
  lot(m, '#86d070');
  m.add(0.03, 0.03, 0, 1.97, 1.97, 0, (p) => {
    paintHill(p, v);
    hillShade(p, v, [[main.x, main.y, CREST, main.r], [main.x, main.y, main.z, main.r], [main.x, main.y, main.z + main.r * 0.6, main.r * 0.8], [main.x, main.y, main.z + main.r * 0.9, main.r * 0.44]]);
    paintPath(p, v, turn, !st.closed);
  });
  if (old) {
    telescope(m, main, CREST, st, now, (p) => {
      const { x, y } = main, z = CREST, brick = '#bd5b41', stone = '#f3ecda';
      p.cylinder(x, y, z, z + 0.33, 0.4, brick, false); p.cylinder(x, y, z, z + 0.045, 0.41, '#e4dac4', false); p.cylinder(x, y, z + 0.15, z + 0.16, 0.403, '#a34c35', false);
      for (let k = 0; k < 10; k++) {
        const a = Math.PI / 2 + k * TAU / 10;
        curved(p, x, y, 0.402, a - (k ? 0.14 : 0.2), a + (k ? 0.14 : 0.2), k ? z + 0.09 : z, z + 0.285, stone, true); curved(p, x, y, 0.404, a - 0.1 - (k ? 0 : 0.04), a + 0.1 + (k ? 0 : 0.04), k ? z + 0.105 : z, z + 0.262, k ? '#43627a' : '#2f6b57', true);
        if (k) { curved(p, x, y, 0.405, a - 0.01, a + 0.01, z + 0.105, z + 0.256, stone); curved(p, x, y, 0.406, a - 0.155, a + 0.155, z + 0.08, z + 0.095, stone); }
      }
      p.cylinder(x, y, z + 0.3, z + 0.35, 0.428, stone, true); p.cylinder(x, y, z + 0.35, z + 0.37, 0.405, '#8f959b', false);
      if (p.visible('s')) p.box(x - 0.09, y + 0.4, z, 0.18, 0.05, 0.022, '#e4dac4');
    });
    // The long low wing.
    m.box(0.12, 0.7, CREST, 0.52, 0.4, 0.2, '#bd5b41', { faces: allSides((p, s) => {
      const [pl, lo, hi] = span(s, 0.12, 0.7, 0.52, 0.4), f = p.shadeOf(s), n = Math.round((hi - lo) / 0.125);
      p.wall(s, pl, lo, hi, CREST, CREST + 0.035, p.col('#e4dac4', f)); p.wall(s, pl, lo, hi, CREST + 0.178, CREST + 0.2, p.col('#f3ecda', f));
      for (let k = 0; k < n; k++) { const u = lo + (k + 0.5) * (hi - lo) / n; for (const [w, h, hex] of [[0.038, 0.158, '#f3ecda'], [0.026, 0.146, '#43627a']] as const) p.wall(s, pl, u - w, u + w, CREST + 0.06, CREST + h, p.col(hex, f)); }
    }) });
    m.mark(0.12, 0.7, 0.52, 0.4, CREST + 0.3);
    gable(m, 0.12, 0.7, CREST + 0.2, 0.52, 0.4, 0.14, '#5d6b7a', '#bd5b41', 'x', 0.02);
    m.box(0.22, 0.87, CREST + 0.34, 0.07, 0.07, 0.08, '#9c4a35', { top: '#e4dac4' });
  } else {
    const lift = CREST + 0.035;
    // The gallery in the hillside: a bow of glass under a white edge.
    m.add(0.4, 1.12, 0, 1.64, 1.41, lift, (p) => {
      const n = 16, on = (k: number, r: number): [number, number] => { const a = Math.PI / 2 + BOW.half - 2 * BOW.half * k / n; return [BOW.x + Math.cos(a) * r, BOW.y + Math.sin(a) * r]; };
      for (let k = 0; k < n; k++) {
        const [ax, ay] = on(k, BOW.r), [bx, by] = on(k + 1, BOW.r), f = faceShade(p, ay - by, bx - ax), door = k === 7 || k === 8;
        if (f === null) continue;
        const hex = door ? '#dfe5e8' : k % 2 ? '#5f8ea6' : '#6f9fb6';
        p.poly([ax, ay, 0.005, bx, by, 0.005, bx, by, CREST, ax, ay, CREST], p.col(hex, f));
        if (door) p.poly([ax + (bx - ax) * 0.12, ay + (by - ay) * 0.12, 0.02, ax + (bx - ax) * 0.88, ay + (by - ay) * 0.88, 0.02, ax + (bx - ax) * 0.88, ay + (by - ay) * 0.88, 0.19, ax + (bx - ax) * 0.12, ay + (by - ay) * 0.12, 0.19], p.col('#30465a', f));
        p.line(ax, ay, 0.02, ax, ay, CREST, p.col('#eef1f2', f), Math.max(0.7, p.B * 0.01));
        const [cx, cy] = on(k, BOW.r + 0.035), [dx, dy] = on(k + 1, BOW.r + 0.035);
        p.poly([cx, cy, CREST - 0.005, dx, dy, CREST - 0.005, dx, dy, lift, cx, cy, lift], p.col('#fbfbf8', f));
      }
      // The roof edge, wide enough to cover the top of the cut in the hill.
      p.poly([...Array.from({ length: n + 1 }, (_, k) => [...on(k, BOW.r + 0.035), lift]).flat(), ...Array.from({ length: n + 1 }, (_, k) => [...on(n - k, BOW.r - 0.12), lift]).flat()], p.col('#f6f6f2', 1.02));
    });
    m.mass.push([0.5, 1.12, 1.04, 0.24, lift]);
    const drum = (s: Scope, foot: number) => (p: Painter) => {
      p.cylinder(s.x, s.y, foot, s.z - 0.03, s.r, '#f4f4f0', true); p.cylinder(s.x, s.y, foot + (s.z - foot) * 0.36, foot + (s.z - foot) * 0.62, s.r * 1.004, '#4c5f6e', false);
    };
    const small = (x: number, y: number, r: number, h: number): Scope => ({ x, y, z: lift + h, r, skin: '#cfd8de', bore: r * 0.21, reach: r * 1.8, tube: '#f1f3f4', ring: '#f08a32', hood: '#2e3640' });
    for (const s of [small(0.4, 0.62, 0.2, 0.075), small(0.7, 1.0, 0.15, 0.06)]) telescope(m, s, lift, st, now, drum(s, lift));
    telescope(m, main, lift, st, now, drum(main, lift));
  }
  tree(m, 1.8, 0.32, 0, 0.62, 5, land(1.8, 0.32)); tree(m, 1.66, 0.2, 0, 0.5, 7, land(1.66, 0.2)); tree(m, 0.2, 1.72, 1, 0.5, 9, land(0.2, 1.72));
  board(m, 1.42, 1.86, land(1.42, 1.86), scene === 0);
  if (st.closed) return;
  // The line for the eyepiece: astronomers when there's something on level ground to see, then the public.
  const steps = PATHS[v].slice(5).flat(), white = scene > 0 ? 8 : st.busy ? 1 : 2, line = st.busy && !st.event ? 14 : white;
  file(m, steps, line, scene > 0 || st.busy ? 0.098 : 0.34, land, turn, 5, (p, x, y, k) => {
    const z = land(x, y);
    if (k < white) return person(p, x, y, z, k * 11 + 4, { top: '#fbfdff', coat: 0.66, legs: '#3a4250', hair: ['#9a9a9a', '#e4e2dc', '#6b4423', '#2b2018'][k % 4], arms: k % 3 === 1 ? [0.5, 1.2] : [0.12, 0.12] });
    person(p, x, y, z, k * 7 + 3, { top: ['#3f5573', '#6b4a5e', '#4d5d49', '#7a5a3c', '#454a58'][k % 5], coat: 0.55, hat: ['#b5473a', '#d9a53a', '#5f86a8', '#e9e3d5'][k % 4], arms: [0.15, 0.95] });
    // A red flashlight held at the chest, so the next in line never hides it, and its light on the ground.
    const X = p.X(x, y), Y = p.Y(x, y, z) - 0.066 * p.B;
    if (p.night) { soft(p, X, Y + 0.072 * p.B, 0.085 * p.B, 0.5, glare('#ff3126', 0.5), glare('#ff3126', 0)); soft(p, X, Y, 0.042 * p.B, 1, glare('#ff4a3a', 0.8), glare('#ff3126', 0)); soft(p, X, Y, 0.015 * p.B, 1, glare('#ffd9d0', 1), glare('#ff5a48', 0.6), 0.3); }
    else { const g = ctx(p); g.fillStyle = p.col('#e0352b'); g.fillRect(X - 0.013 * p.B, Y - 0.007 * p.B, 0.026 * p.B, 0.014 * p.B); }
  });
  if (!st.event) return;
  // Everyone else is on the grass, and after dark there's a meteor shower.
  const lawn = [...scatter(0.16, 1.4, 1.6, 0.5, 90, 12 + v, 0.15), ...scatter(1.7, 0.62, 0.17, 0.75, 6, 8, 0.19)].filter(([x, y]) => PATHS[v].every(([a, b]) => Math.hypot(a - x, b - y) > 0.115)
    && m.parts.every((q) => q.z1 <= 0 || x < q.x0 - 0.09 || x > q.x1 + 0.09 || y < q.y0 - 0.09 || y > q.y1 + 0.09));
  for (const [x, y, k] of lawn.slice(0, 20)) { const z = land(x, y); m.add(x - 0.07, y - 0.07, z, x + 0.07, y + 0.07, z + 0.1, (p) => stargazer(p, v, x, y, k, k % 9 === 0)); }
  m.add(0.05, 0.05, 1.2, 0.07, 0.07, 1.45, (p) => {
    if (!p.night) return;
    const g = ctx(p);
    [[0.5, 0.6, 0], [-0.66, 0.46, 1], [0.12, 0.7, 2], [-0.3, 0.64, 3], [0.74, 0.36, 2]].forEach(([a, b, f]) => {
      if (f !== now.frame) return;
      const X = p.ax + a * p.B, Y = p.ay - b * p.B, L = 0.26 * p.B, grad = g.createLinearGradient(X, Y, X + L, Y - L * 0.55);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)'); grad.addColorStop(0.2, 'rgba(210,228,255,0.6)'); grad.addColorStop(1, 'rgba(180,205,255,0)');
      g.strokeStyle = grad; g.lineWidth = Math.max(1, p.B * 0.014); g.lineCap = 'round'; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + L, Y - L * 0.55); g.stroke(); g.lineCap = 'butt';
      soft(p, X, Y, 0.045 * p.B, 1, 'rgba(255,255,255,0.95)', 'rgba(200,220,255,0)');
    });
  });
}

export const OBSERVATORY = defineDistrict({
  key: 'observatory', name: 'Observatory', family: 'services', size: 2, height: 1.45, variants: 2, frames: 4, beat: 0.6, scenes: 5,
  stages: ['An astronomer or two at work', 'A public night, red flashlights up the path', 'Shutters closed, nobody about', 'Everyone lies on the grass, looking up'],
  front: 'The path and the door face +y. In scenes 1 to 4 the telescopes are level and point at -y, +x, +y and -x.',
  lit: 'staff',
  build: observatory,
});

// ---- Opera House ------------------------------------------------------------------------------------

const GOLD = '#e7b43c', STONE = '#f4ead3', SHADE = '#e0d2b2', COPPER = '#76b59f', VELVET = '#a8252f';
const GOWNS = ['#e5484d', '#f5c63c', '#3b82d6', '#2fa36b', '#e66ab0', '#8c5bb8', '#f08a32', '#2bb5b0', '#fdf8ec', '#c2336b'] as const;
const TAILS: Who = { top: '#23262d', legs: '#23262d', hat: '#1b1d22', tall: true, bib: '#fdfbf4', glow: true };

// A round-headed opening on a wall, its arch springing from height zs.
function archway(p: Painter, side: Side, plane: number, u: number, half: number, z0: number, zs: number, fill: string): void {
  wallShape(p, side, plane, [u - half, z0, u + half, z0, ...Array.from({ length: 9 }, (_, k) => [u + Math.cos(k / 8 * Math.PI) * half, zs + Math.sin(k / 8 * Math.PI) * half]).flat()], fill);
}
// A chandelier hanging in a window: gold by day, blazing at night.
function chandelier(p: Painter, x: number, y: number, z: number, r: number, on: boolean, turn: number): void {
  if (!on) return;
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S, lit = staffLit(p);
  if (lit) soft(p, X, Y, R * 2.6, 1, 'rgba(255,244,205,0.95)', 'rgba(255,214,120,0)');
  g.fillStyle = lit ? '#fffdf0' : p.col(GOLD);
  for (const [a, b, q] of [[0, -0.75, 0.22], [-0.8, 0, 0.26], [-0.28, 0.12, 0.3], [0.28, 0.12, 0.3], [0.8, 0, 0.26], [-0.42, 0.62, 0.22], [0.42, 0.62, 0.22], [0, 0.95, 0.18]]) { g.beginPath(); g.arc(X + a * R, Y + b * R, Math.max(0.5, q * R * (lit ? 1 + 0.18 * sway(turn, a * 9 + b * 5) : 1)), 0, TAU); g.fill(); }
}
// A gilded figure: arm raised, or winged.
function statue(p: Painter, x: number, y: number, z: number, h: number, tone: Tone, wings: boolean, left = 1): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), H = h * p.zk, gold = tone(GOLD), dark = tone('#a87a20'), pale = tone('#ffe9a8');
  if (wings) for (const d of [-1, 1]) { g.fillStyle = d * left > 0 ? gold : dark; g.beginPath(); g.moveTo(X + d * H * 0.06, Y - H * 0.66); g.quadraticCurveTo(X + d * H * 0.3, Y - H * 1.08, X + d * H * 0.52, Y - H * 1.02); g.quadraticCurveTo(X + d * H * 0.42, Y - H * 0.62, X + d * H * 0.06, Y - H * 0.42); g.closePath(); g.fill(); }
  g.fillStyle = dark; g.beginPath(); g.moveTo(X, Y - H * 0.74); g.lineTo(X + H * 0.17, Y); g.lineTo(X - H * 0.17, Y); g.closePath(); g.fill();
  g.fillStyle = gold; g.beginPath(); g.moveTo(X - H * 0.08, Y - H * 0.76); g.lineTo(X + H * 0.07, Y - H * 0.76); g.lineTo(X + H * 0.06, Y); g.lineTo(X - H * 0.17, Y); g.closePath(); g.fill();
  g.beginPath(); g.arc(X, Y - H * 0.86, H * 0.095, 0, TAU); g.fill();
  g.strokeStyle = gold; g.lineWidth = Math.max(0.8, H * 0.075); g.lineCap = 'round'; g.beginPath(); g.moveTo(X + left * H * 0.07, Y - H * 0.7); g.lineTo(X + left * H * 0.2, Y - H * 1.05); g.stroke(); g.lineCap = 'butt';
  g.fillStyle = pale; g.beginPath(); g.arc(X + left * H * 0.21, Y - H * 1.1, H * 0.07, 0, TAU); g.fill();
}

// A dome of any profile [r, z, ...] with `ribs` gilded ribs.
function turned(p: Painter, x: number, y: number, profile: readonly number[], hex: string, tone: Tone, ribs: number): void {
  const g = ctx(p), pts: number[][] = [], n = profile.length / 2, X = p.X(x, y);
  let wide = 0;
  for (let k = 0; k < n; k++) { const r = profile[2 * k] * p.S, Y = p.Y(x, y, profile[2 * k + 1]); wide = Math.max(wide, r); for (let i = 0; i < 24; i++) pts.push([X + Math.cos(i / 24 * TAU) * r, Y + Math.sin(i / 24 * TAU) * r / 2]); }
  const hull = convexHull(pts) as number[][], grad = g.createLinearGradient(X - wide, 0, X + wide, 0);
  grad.addColorStop(0, tone(hex, 0.92)); grad.addColorStop(0.3, tone(mix(hex, '#ffffff', 0.32), 1.05)); grad.addColorStop(0.62, tone(hex, 0.92)); grad.addColorStop(1, tone(hex, 0.6));
  g.beginPath(); hull.forEach(([u, v], k) => (k ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.fillStyle = grad; g.fill();
  for (let k = 0; k < ribs; k++) {
    const a = (k + 0.5) / ribs * TAU, c = Math.cos(a), s = Math.sin(a), run: number[] = [];
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), dr = profile[2 * i1] - profile[2 * i0], dz = profile[2 * i1 + 1] - profile[2 * i0 + 1], l = Math.hypot(dr, dz) || 1;
      if (facing(p, c * dz / l, s * dz / l, -dr / l) > 0) run.push(x + c * profile[2 * i], y + s * profile[2 * i], profile[2 * i + 1]);
    }
    if (run.length > 5) { p.strokePoly(run, tone('#a87a20'), Math.max(0.9, p.B * 0.013), false); p.strokePoly(run, tone(GOLD, 1.05), Math.max(0.6, p.B * 0.007), false); }
  }
}

// The stair: half-ovals stepping up to the doors.
const STAIR = { x: 1.5, y: 1.8, n: 5, rise: 0.024 } as const;
const tread = (k: number): [number, number] => [0.98 - 0.065 * k, 0.6 - 0.095 * k];
function onStair(x: number, y: number): number {
  let z = 0;
  for (let k = 0; k < STAIR.n; k++) { const [rx, ry] = tread(k); if (y > STAIR.y - 0.01 && ((x - STAIR.x) / rx) ** 2 + ((y - STAIR.y) / ry) ** 2 <= 1) z = STAIR.rise * (k + 1); }
  return z;
}
function paintStair(p: Painter, tone: Tone, carpet: boolean): void {
  for (let k = 0; k < STAIR.n; k++) {
    const [rx, ry] = tread(k), z0 = STAIR.rise * k, z1 = z0 + STAIR.rise, pt = (i: number): [number, number] => { const a = i / 20 * Math.PI; return [STAIR.x + Math.cos(a) * rx, STAIR.y + Math.sin(a) * ry]; };
    for (let i = 0; i < 20; i++) { const [ax, ay] = pt(i), [bx, by] = pt(i + 1), f = faceShade(p, by - ay, ax - bx) ?? faceShade(p, ay - by, bx - ax); if (facing(p, ax + bx - 2 * STAIR.x, (ay + by - 2 * STAIR.y) * (rx / ry) ** 2, 0) > 0) p.poly([ax, ay, z0, bx, by, z0, bx, by, z1, ax, ay, z1], tone('#dccfb4', f ?? 0.8)); }
    p.poly(Array.from({ length: 21 }, (_, i) => [...pt(i), z1]).flat(), tone(k % 2 ? '#f1e8d6' : '#f6eee0', 1.02));
    if (!carpet) continue;
    const front = STAIR.y + ry * 0.992, back = k + 1 < STAIR.n ? STAIR.y + tread(k + 1)[1] * 0.992 : STAIR.y;
    p.poly([1.39, front, z1 + 0.001, 1.61, front, z1 + 0.001, 1.61, back, z1 + 0.001, 1.39, back, z1 + 0.001], tone('#c02a35', 1.05));
    if (p.visible('s')) p.poly([1.39, front, z0, 1.61, front, z0, 1.61, front, z1, 1.39, front, z1], tone('#c02a35', p.shadeOf('s') * 0.8));
  }
}

// The old house: gilt, arches and a green copper dome.
function oldHouse(m: DistrictModel, st: Stage, now: Showing): void {
  const on = !st.closed, { turn } = now;
  const glass = (p: Painter, f: number) => (on && staffLit(p) ? p.lit('#ffcf73') : p.col(on ? '#6e3a33' : '#3f5a50', f));
  // The body of the house, with the doors that matter later on its east side.
  m.solid(0.42, 0.2, 0, 2.16, 1.22, 0.9, STONE, { top: '#cfc5ad', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, 0.42, 0.2, 2.16, 1.22), f = p.shadeOf(s), tone = washed(p, on, '#5a4430', 0.55), n = Math.round((hi - lo) / 0.2), bay = (hi - lo) / n;
    p.wall(s, pl, lo, hi, 0, 0.9, tone(STONE, f)); p.wall(s, pl, lo, hi, 0, 0.12, tone(SHADE, f * 0.96)); p.wall(s, pl, lo, hi, 0.45, 0.475, tone(SHADE, f)); p.wall(s, pl, lo, hi, 0.476, 0.484, tone(GOLD, f)); p.wall(s, pl, lo, hi, 0.82, 0.9, tone(SHADE, f)); p.wall(s, pl, lo, hi, 0.85, 0.862, tone(GOLD, f));
    for (let k = 0; k < n; k++) {
      const u = lo + (k + 0.5) * bay, dock = s === 'n' && Math.abs(u - 1.5) < 0.35;
      p.wall(s, pl, lo + k * bay - 0.014, lo + k * bay + 0.014, 0.12, 0.82, tone('#fbf4e3', f));
      if (!dock && !(s === 'e' && DOORS.some((d) => Math.abs(d - u) < 0.15))) { archway(p, s, pl, u, 0.052, 0.18, 0.35, tone(SHADE, f)); archway(p, s, pl, u, 0.038, 0.19, 0.345, pane(p, s, k, on ? 0.75 : 0, '#5d7486', '#ffd98a')); }
      archway(p, s, pl, u, 0.056, 0.52, 0.72, tone('#fbf4e3', f)); archway(p, s, pl, u, 0.04, 0.53, 0.715, pane(p, s, k + 20, on ? 0.75 : 0, '#5d7486', '#ffd98a'));
    }
    if (s === 'n') { p.wall(s, pl, 1.2, 1.8, 0, 0.42, tone('#fbf4e3', f)); p.wall(s, pl, 1.23, 1.77, 0, 0.39, tone('#5b3f33', f)); for (let k = 1; k < 5; k++) p.wall(s, pl, 1.23 + k * 0.108 - 0.004, 1.23 + k * 0.108 + 0.004, 0, 0.39, tone('#3f2b24', f)); }
    if (s === 'e') DOORS.forEach((u, k) => {
      p.wall(s, pl, u - 0.07, u + 0.07, 0, 0.29, tone('#fbf4e3', f)); p.wall(s, pl, u - 0.05, u + 0.05, 0, 0.22, on && staffLit(p) ? p.lit('#ffd98a') : p.col(on ? '#4a3028' : '#6b4a3a', f));
      powder(p, s, pl, u, 0.256, 0.028, k === 1, tone, f);
    });
  }) });
  // The front, five bays deep in arches between two end pavilions.
  const X0 = 0.78, BAY = 0.288;
  m.solid(X0, 1.42, 0, BAY * 5, 0.3, 0.98, STONE, { top: '#cfc5ad', faces: { s: (p: Painter, s: Side) => {
    const f = p.shadeOf(s), tone = washed(p, on), pl = 1.72;
    p.wall(s, pl, X0, X0 + BAY * 5, 0, 0.98, tone(STONE, f)); p.wall(s, pl, X0, X0 + BAY * 5, 0.44, 0.48, tone(SHADE, f)); p.wall(s, pl, X0, X0 + BAY * 5, 0.8, 0.98, tone(SHADE, f));
    for (let k = 0; k < 5; k++) {
      const u = X0 + (k + 0.5) * BAY;
      archway(p, s, pl, u, 0.106, 0.12, 0.318, tone('#fbf4e3', f)); archway(p, s, pl, u, 0.084, 0.12, 0.312, glass(p, f));
      if (!on) for (let i = -2; i <= 2; i++) p.wall(s, pl, u + i * 0.034 - 0.003, u + i * 0.034 + 0.003, 0.12, 0.33, p.col('#2c4039', f));
      wallDisc(p, s, pl, u, 0.412, 0.018, tone(GOLD, f));
      archway(p, s, pl, u, 0.088, 0.5, 0.68, tone('#fbf4e3', f)); archway(p, s, pl, u, 0.068, 0.5, 0.676, glass(p, f));
      for (const d of [-1, 1]) wallShape(p, s, pl, [u + d * 0.068, 0.5, u + d * 0.068, 0.7, u + d * 0.012, 0.735, u + d * 0.05, 0.6, u + d * 0.042, 0.5], tone(VELVET, f * 1.05));
      for (const i of [-0.25, 0.25]) wallDisc(p, s, pl, X0 + (k + 0.5 + i) * BAY, 0.94, 0.017, tone(GOLD, f));
    }
  } } });
  m.add(X0, 1.72, 0, X0 + BAY * 5, 1.8, 0.98, (p) => {
    if (!p.visible('s')) return;
    const tone = washed(p, on), box = (x: number, y: number, z: number, w: number, d: number, h: number, hex: string) => { p.poly([x, y + d, z, x + w, y + d, z, x + w, y + d, z + h, x, y + d, z + h], tone(hex, p.shadeOf('s'))); p.poly([x, y, z + h, x + w, y, z + h, x + w, y + d, z + h, x, y + d, z + h], tone(hex, 1.02)); };
    for (let k = 0; k < 5; k++) { const u = X0 + (k + 0.5) * BAY; chandelier(p, u, 1.73, 0.335, 0.032, on, turn); chandelier(p, u, 1.73, 0.655, 0.03, on, turn + 0.3); }
    box(X0, 1.72, 0, BAY * 5, 0.08, 0.12, '#f1e8d6');
    box(X0, 1.72, 0.455, BAY * 5, 0.045, 0.02, '#fbf4e3');
    for (let k = 0; k <= 30; k++) { const u = X0 + 0.01 + k * (BAY * 5 - 0.02) / 30; p.line(u, 1.763, 0.475, u, 1.763, 0.515, tone('#fbf4e3', 0.94), Math.max(0.6, p.B * 0.008)); }
    box(X0, 1.75, 0.513, BAY * 5, 0.018, 0.012, '#fbf4e3');
    for (let k = 0; k <= 5; k++) for (const d of k === 0 ? [0.022] : k === 5 ? [-0.022] : [-0.021, 0.021]) {
      const u = X0 + k * BAY + d, w = Math.max(1, 0.026 * p.B), g = ctx(p), X = p.X(u, 1.742), a = p.Y(u, 1.742, 0.48), b = p.Y(u, 1.742, 0.8), grad = g.createLinearGradient(X - w / 2, 0, X + w / 2, 0);
      grad.addColorStop(0, tone('#fffaf0', 1)); grad.addColorStop(1, tone('#d8c9a6', 0.86));
      g.fillStyle = grad; g.fillRect(X - w / 2, b, w, a - b); g.fillStyle = tone(GOLD); g.fillRect(X - w * 0.72, b - 0.004 * p.B, w * 1.44, 0.02 * p.B); g.fillRect(X - w * 0.66, a - 0.012 * p.B, w * 1.32, 0.012 * p.B);
    }
    box(X0, 1.72, 0.8, BAY * 5, 0.05, 0.05, '#f7efdc'); box(X0, 1.72, 0.85, BAY * 5, 0.056, 0.012, GOLD);
  });
  for (let k = 1; k < 5; k++) m.add(X0 + k * BAY - 0.04, 1.62, 0.98, X0 + k * BAY + 0.04, 1.7, 1.2, (p) => { const tone = washed(p, on); p.box(X0 + k * BAY - 0.028, 1.63, 0.98, 0.056, 0.056, 0.035, on && staffLit(p) ? '#8a7048' : STONE, { glow: on && staffLit(p) }); statue(p, X0 + k * BAY, 1.66, 1.015, 0.16, tone, false, k % 2 ? 1 : -1); });
  for (const x of [0.42, 2.22]) {
    m.solid(x, 1.42, 0, 0.36, 0.38, 1.02, STONE, { top: '#cfc5ad', faces: allSides((p, s) => {
      const [pl, lo, hi] = span(s, x, 1.42, 0.36, 0.38), f = p.shadeOf(s), tone = washed(p, on), u = (lo + hi) / 2;
      p.wall(s, pl, lo, hi, 0, 1.02, tone(STONE, f)); p.wall(s, pl, lo, hi, 0, 0.12, tone(SHADE, f)); p.wall(s, pl, lo, hi, 0.44, 0.475, tone(SHADE, f)); p.wall(s, pl, lo, hi, 0.476, 0.486, tone(GOLD, f)); p.wall(s, pl, lo, hi, 0.84, 0.92, tone(SHADE, f)); p.wall(s, pl, lo, hi, 0.92, 0.934, tone(GOLD, f));
      for (const d of [lo + 0.02, hi - 0.02]) for (const [a, b] of [[0.12, 0.44], [0.49, 0.84]]) p.wall(s, pl, d - 0.02, d + 0.02, a, b, tone('#fffaf0', f));
      archway(p, s, pl, u, 0.1, s === 's' ? 0.12 : 0.16, 0.31, tone('#fffaf0', f)); archway(p, s, pl, u, 0.078, s === 's' ? 0.12 : 0.175, 0.305, glass(p, f));
      archway(p, s, pl, u, 0.088, 0.52, 0.71, tone('#fffaf0', f)); archway(p, s, pl, u, 0.068, 0.53, 0.705, glass(p, f)); wallDisc(p, s, pl, u, 0.812, 0.02, tone(GOLD, f));
      if (s === 's') chandelier(p, u, pl, 0.32, 0.03, on, turn + 0.5);
      chandelier(p, ...(s === 's' || s === 'n' ? [u, pl] as const : [pl, u] as const), 0.68, 0.028, on, turn + 0.7);
    }) });
    // A curved pediment under a winged group.
    m.add(x - 0.02, 1.42, 1.02, x + 0.38, 1.8, 1.46, (p) => {
      const tone = washed(p, on), arc = (y: number, r: number): number[] => Array.from({ length: 11 }, (_, k) => [x + 0.18 - Math.cos(k / 10 * Math.PI) * 0.2 * r, y, 1.02 + Math.sin(k / 10 * Math.PI) * 0.11 * r]).flat(), ys = fromFront(p) ? [1.44, 1.8] : [1.8, 1.44];
      for (let k = 0; k < 10; k++) { const a = arc(ys[0], 1).slice(k * 3, k * 3 + 6), b = arc(ys[1], 1).slice(k * 3, k * 3 + 6); p.poly([...a, ...b.slice(3), ...b.slice(0, 3)], tone(COPPER, 0.8 + 0.028 * (p.X(1, 0) > p.X(0, 0) ? 10 - k : k))); }
      p.poly(arc(ys[1], 1), tone(SHADE, 0.92)); p.poly(arc(ys[1], 0.78), tone(GOLD, 0.95)); p.poly(arc(ys[1], 0.6), tone('#f7efdc', 0.96));
      statue(p, x + 0.18, 1.7, 1.12, 0.3, tone, true, x < 1 ? -1 : 1);
    });
  }
  // The roof, the fly tower and the dome over the auditorium.
  for (const [x, y, w, d] of [[0.42, 0.2, 2.16, 0.03], [0.42, 0.23, 0.03, 1.19], [2.55, 0.23, 0.03, 1.19]]) m.box(x, y, 0.9, w, d, 0.055, '#fbf4e3');
  m.add(0.5, 0.6, 0.9, 2.5, 1.42, 1.02, (p) => new Mesh().solid([[0.5, 0.6, 0.9], [2.5, 0.6, 0.9], [0.5, 1.41, 0.9], [2.5, 1.41, 0.9], [0.72, 0.6, 1.02], [2.28, 0.6, 1.02], [0.72, 1.3, 1.02], [2.28, 1.3, 1.02]], BOX_FACES, '#8a9aa0').draw(p));
  m.solid(0.8, 0.26, 0.9, 1.4, 0.31, 0.42, STONE, { faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, 0.8, 0.26, 1.4, 0.31), f = p.shadeOf(s), n = Math.max(1, Math.round((hi - lo) / 0.28));
    p.wall(s, pl, lo, hi, 1.26, 1.32, p.col(SHADE, f)); p.wall(s, pl, lo, hi, 1.285, 1.296, p.col(GOLD, f));
    for (let k = 0; k < n; k++) { const u = lo + (k + 0.5) * (hi - lo) / n; p.wall(s, pl, u - 0.1, u - 0.08, 0.9, 1.26, p.col('#fbf4e3', f)); p.wall(s, pl, u + 0.08, u + 0.1, 0.9, 1.26, p.col('#fbf4e3', f)); wallDisc(p, s, pl, u, 1.12, 0.055, p.col('#fbf4e3', f)); wallDisc(p, s, pl, u, 1.12, 0.04, pane(p, s, k + 40, on ? 0.6 : 0, '#5d7486')); }
  }) });
  m.add(0.77, 0.23, 1.32, 2.23, 0.6, 1.82, (p) => {
    const tone = washed(p, on, '#3c5a48', 0.3);
    p.gable(0.8, 0.26, 1.32, 1.4, 0.31, 0.2, COPPER, STONE, 0.03, 'y');
    for (const s of ['s', 'n'] as const) if (p.visible(s)) { const e = s === 's' ? 0.571 : 0.259; p.strokePoly([0.8, e, 1.33, 1.5, e, 1.51, 2.2, e, 1.33], p.col(GOLD), Math.max(1, p.B * 0.016), false); wallDisc(p, s, e, 1.5, 1.4, 0.045, p.col(GOLD)); }
    statue(p, 1.5, 0.56, 1.52, 0.26, tone, true);
  });
  const dome: readonly [number, number] = [1.5, 1.07], r = 0.43;
  m.add(dome[0] - r - 0.02, dome[1] - r - 0.02, 1.02, dome[0] + r + 0.02, dome[1] + r + 0.02, 2.1, (p) => {
    const [x, y] = dome, stone = washed(p, on, '#6b4a24', 0.4), green = washed(p, on, '#1f6a56', 0.3), lit = on && staffLit(p), night = lit ? { drum: '#9c7f55', gold: '#e0b04a' } : { drum: STONE, gold: GOLD };
    if (lit) soft(p, p.X(x, y), p.Y(x, y, 1.45), r * 2.3 * p.S, 1, 'rgba(120,235,195,0.22)', 'rgba(120,235,195,0)');
    turned(p, x, y, [r, 1.02, r, 1.2], night.drum, stone, 0);
    for (let k = 0; k < 14; k++) { const a = (k + 0.5) / 14 * TAU; curved(p, x, y, r + 0.002, a - 0.09, a + 0.09, 1.055, 1.165, '#fbf4e3', true); curved(p, x, y, r + 0.004, a - 0.06, a + 0.06, 1.065, 1.15, lit ? '#ffd98a' : '#5d7486', true, lit); }
    turned(p, x, y, [r + 0.02, 1.19, r + 0.02, 1.215], GOLD, stone, 0);
    turned(p, x, y, [r - 0.01, 1.215, r, 1.27, r * 0.97, 1.35, r * 0.88, 1.45, r * 0.72, 1.55, r * 0.5, 1.635, r * 0.27, 1.69, r * 0.2, 1.7], COPPER, green, 14);
    for (let k = 0; k < 7; k++) { const a = (k + 0.25) / 7 * TAU, q = r * 0.95; if (facing(p, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.5) > 0.25) { const X = p.X(x + Math.cos(a) * q, y + Math.sin(a) * q), Y = p.Y(x + Math.cos(a) * q, y + Math.sin(a) * q, 1.38), g = ctx(p); g.fillStyle = stone(GOLD); g.beginPath(); g.ellipse(X, Y, 0.032 * p.S, 0.042 * p.S, 0, 0, TAU); g.fill(); g.fillStyle = lit ? p.lit('#ffe6a4') : p.col('#3c4f58'); g.beginPath(); g.ellipse(X, Y, 0.018 * p.S, 0.027 * p.S, 0, 0, TAU); g.fill(); } }
    turned(p, x, y, [0.105, 1.695, 0.105, 1.715], GOLD, stone, 0); turned(p, x, y, [0.07, 1.71, 0.07, 1.82], lit ? '#ffe2a0' : '#fbf4e3', lit ? (h, f) => p.lit(h, f) : stone, 8);
    turned(p, x, y, [0.095, 1.815, 0.09, 1.84, 0.06, 1.885, 0.02, 1.91], GOLD, stone, 0);
    p.line(x, y, 1.9, x, y, 2.05, stone(GOLD), Math.max(1.1, p.B * 0.016)); p.disc(x, y, 1.96, 0.024, stone('#ffe9a8'));
  });
  m.mark(dome[0] - 0.3, dome[1] - 0.3, 0.6, 0.6, 1.75);
}

// Where the side doors are, along the east wall: gentlemen, then ladies.
const DOORS = [0.52, 0.98] as const;
// The plaque over a side door: a gown, or a top hat.
function powder(p: Painter, s: Side, pl: number, u: number, z: number, r: number, gown: boolean, tone: Tone, f: number): void {
  p.wall(s, pl, u - r * 1.5, u + r * 1.5, z - r * 1.05, z + r * 1.05, tone(gown ? '#e66ab0' : '#3b5f8a', f + 0.15));
  if (gown) { wallShape(p, s, pl, [u - r * 0.85, z - r * 0.85, u + r * 0.85, z - r * 0.85, u + r * 0.16, z + r * 0.35, u - r * 0.16, z + r * 0.35], tone('#ffffff', f + 0.2)); wallDisc(p, s, pl, u, z + r * 0.62, r * 0.27, tone('#ffffff', f + 0.2), 10); }
  else { p.wall(s, pl, u - r, u + r, z - r * 0.6, z - r * 0.3, tone('#ffffff', f + 0.2)); p.wall(s, pl, u - r * 0.6, u + r * 0.6, z - r * 0.3, z + r * 0.8, tone('#ffffff', f + 0.2)); }
}
// The new house: a white flower folded from paper, over a ring of glass.
const BLOOM = { x: 1.5, y: 1.28, glass: 0.76, z: 0.46 } as const;
// Each whorl: how many petals, turned by, then [out, up, half as wide] at the foot, the belly, the shoulder and the tip.
type Station = readonly [number, number, number];
const WHORLS: readonly (readonly [number, number, Station, Station, Station, Station])[] = [
  [5, 0.32, [0.05, 0.46, 0.05], [0.29, 0.98, 0.25], [0.36, 1.52, 0.225], [0.17, 2.05, 0]],
  [6, 0.02, [0.2, 0.46, 0.08], [0.56, 0.82, 0.32], [0.76, 1.24, 0.27], [0.8, 1.66, 0]],
  [8, 0.2, [0.42, 0.46, 0.1], [0.8, 0.62, 0.31], [1.01, 0.82, 0.235], [1.15, 1.07, 0]],
];
function paperPetals(p: Painter, on: boolean): void {
  const lit = on && staffLit(p), g = ctx(p), lw = Math.max(0.6, p.B * 0.006), faces: { d: number; draw: () => void }[] = [];
  for (const [n, turn, ...row] of WHORLS) for (let k = 0; k < n; k++) {
    const a = turn + k / n * TAU, c = Math.cos(a), s = Math.sin(a), at = (r: number, v: number, z: number): V3 => [BLOOM.x + c * r - s * v, BLOOM.y + s * r + c * v, z];
    // Each petal is creased down the middle, its edges lifted toward the heart of the flower.
    const rib = row.map(([r, z, w]) => at(r + w * 0.26, 0, z - w * 0.1)), edge = [-1, 1].map((d) => row.map(([r, z, w]) => at(r - w * 0.1, d * w, z)));
    const base = p.Y(...rib[0]), top = p.Y(...rib[3]);
    for (const side of edge) for (let i = 0; i < 3; i++) {
      const pts = i < 2 ? [rib[i], side[i], side[i + 1], rib[i + 1]] : [rib[2], side[2], rib[3]], [A, B, C] = pts, u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      let q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...q) || 1; q = q.map((t) => t / l);
      if (facing(p, q[0], q[1], q[2]) < 0) q = q.map((t) => -t);
      const inside = q[0] * c + q[1] * s < 0, na = p.A(q[0], q[1]) - p.A(0, 0), nb = p.Bv(q[0], q[1]) - p.Bv(0, 0), sun = Math.max(0, -0.264 * na + 0.396 * nb + 0.879 * q[2]);
      const mid = [0, 1, 2].map((j) => pts.reduce((t, w) => t + w[j], 0) / pts.length);
      faces.push({ d: near(p, mid[0], mid[1], mid[2]), draw: () => {
        let fill: string | CanvasGradient;
        if (lit) {
          // Lit from inside like a paper lantern: amber at the heart, rose at the tips.
          const f = (inside ? 0.9 : 0.78) + 0.16 * sun, hues = inside ? ['#ffe0a0', '#ffb089', '#e885b8'] : ['#ffb066', '#f58282', '#b85fb0'];
          fill = g.createLinearGradient(0, base, 0, top); hues.forEach((hex, j) => (fill as CanvasGradient).addColorStop([0, 0.42, 1][j], p.lit(hex, f)));
        } else fill = p.col(mix('#aebbd2', '#fffefa', Math.min(1, (inside ? 0.34 : 0.22) + 0.86 * sun)), 1.02);
        g.beginPath(); pts.forEach((t, j) => (j ? g.lineTo(p.X(t[0], t[1]), p.Y(...t)) : g.moveTo(p.X(t[0], t[1]), p.Y(...t)))); g.closePath(); g.fillStyle = fill; g.fill();
        g.strokeStyle = lit ? 'rgba(255,238,216,0.38)' : p.rgba('#ffffff', 0.85); g.lineWidth = lw; g.stroke();
      } });
    }
  }
  for (const q of faces.sort((a, b) => a.d - b.d)) q.draw();
}
// Where the side doors of the new house are, round its glass: gentlemen, then ladies.
const SWING = [-0.52, 0.1] as const;
function paperHouse(m: DistrictModel, st: Stage, now: Showing): void {
  const { x, y, glass: r, z } = BLOOM, on = !st.closed, N = 30;
  // Sorted by the square inside its circle, so that people at its corners stand clear of it.
  m.add(x - 0.74, y - 0.74, 0.05, x + 0.74, y + 0.74, z, (p) => {
    const lit = on && staffLit(p), g = ctx(p);
    if (lit) p.cylinder(x, y, 0.05, 0.06, 0.8, '#e8b06a', true);
    p.cylinder(x, y, 0.05, 0.42, r - 0.012, '#3f5566', false);
    for (let k = 0; k < N; k++) {
      const a0 = k / N * TAU, a1 = (k + 1) / N * TAU, am = (a0 + a1) / 2, off = ((am - Math.PI / 2 + Math.PI) % TAU) - Math.PI, door = SWING.findIndex((a) => Math.abs(((am - a + Math.PI) % TAU + TAU) % TAU - Math.PI) < TAU / N / 2 + 1e-6), main = Math.abs(off) < 0.32;
      if (lit) curved(p, x, y, r, a0 + 0.012, a1 - 0.012, 0.06, 0.4, k % 3 ? '#ffd489' : '#ffe3ab', false, true);
      else curved(p, x, y, r, a0 + 0.012, a1 - 0.012, 0.06, 0.4, !on ? (k % 3 ? '#c3cacd' : '#d2d8da') : k % 3 ? '#86b3c8' : '#9cc4d5');
      if (!on) for (let j = 1; j < 7; j++) curved(p, x, y, r + 0.002, a0 + 0.012, a1 - 0.012, 0.06 + j * 0.048, 0.066 + j * 0.048, '#a4adb2');
      if (main || door >= 0) curved(p, x, y, r + 0.004, a0 + 0.03, a1 - 0.03, 0.05, 0.27, on ? '#2f4350' : '#46545e');
      if (door >= 0 && facing(p, Math.cos(am), Math.sin(am), 0) > 0.1) {
        const X = p.X(x + Math.cos(am) * (r + 0.01), y + Math.sin(am) * (r + 0.01)), Y = p.Y(x + Math.cos(am) * (r + 0.01), y + Math.sin(am) * (r + 0.01), 0.335), u = 0.052 * p.B, c = (hex: string) => (lit ? p.lit(hex) : p.col(hex));
        g.fillStyle = c(door ? '#e66ab0' : '#3b5f8a'); g.beginPath(); g.arc(X, Y, u, 0, TAU); g.fill(); g.fillStyle = c('#ffffff');
        if (door) { g.beginPath(); g.moveTo(X - u * 0.6, Y + u * 0.62); g.lineTo(X + u * 0.6, Y + u * 0.62); g.lineTo(X + u * 0.12, Y - u * 0.2); g.lineTo(X - u * 0.12, Y - u * 0.2); g.closePath(); g.fill(); g.beginPath(); g.arc(X, Y - u * 0.42, u * 0.24, 0, TAU); g.fill(); }
        else { g.fillRect(X - u * 0.68, Y + u * 0.22, u * 1.36, u * 0.24); g.fillRect(X - u * 0.4, Y - u * 0.55, u * 0.8, u * 0.8); }
      }
    }
    // Company inside, and light falling from the ceiling.
    if (lit) for (let k = 0; k < 16; k++) { const a = hash01(k, 1, 51) * TAU, q = r * 0.98; if (facing(p, Math.cos(a), Math.sin(a), 0) < 0.25) continue; const X = p.X(x + Math.cos(a) * q, y + Math.sin(a) * q), Y = p.Y(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.06), H = 0.17 * p.zk; g.fillStyle = 'rgba(96,48,30,0.72)'; g.fillRect(X - H * 0.14, Y - H * 0.78, H * 0.28, H * 0.78); g.beginPath(); g.arc(X, Y - H * 0.9, H * 0.13, 0, TAU); g.fill(); chandelier(p, x + Math.cos(a + 0.2) * q, y + Math.sin(a + 0.2) * q, 0.34, 0.022, on, now.turn + k / 7); }
    p.cylinder(x, y, 0.4, z, 0.81, lit ? '#f7d9b0' : '#fbfaf6', true);
    if (lit) soft(p, p.X(x, y), p.Y(x, y, z), 0.8 * p.S, 0.5, 'rgba(255,190,110,0.9)', 'rgba(255,150,120,0.1)');
  });
  m.add(x - 1.17, y - 1.17, z, x + 1.17, y + 1.17, 2.08, (p) => {
    if (on && staffLit(p)) soft(p, p.X(x, y), p.Y(x, y, 1.15), 1.25 * p.S, 1, 'rgba(255,140,170,0.34)', 'rgba(255,120,200,0)');
    paperPetals(p, on);
  });
  m.mark(x - 0.72, y - 0.72, 1.44, 1.44, 0.5); m.mass.push([x - 0.95, y - 0.95, 1.9, 1.9, 0.95], [x - 0.5, y - 0.5, 1.0, 1.0, 1.5], [x - 0.2, y - 0.2, 0.4, 0.4, 2.0]);
}

// A stretch limousine along the curb, facing +x.
function stretch(m: DistrictModel, x: number, y: number, hex: string): void {
  const L = 0.6, W = 0.15;
  m.add(x - L / 2, y - W / 2, 0, x + L / 2, y + W / 2, 0.14, (p) => {
    const chrome = '#d5dade', sides = (z0: number, z1: number, cabin: boolean) => allSides((q: Painter, s: Side) => {
      const [bx, bw, by, bd] = cabin ? [x - 0.21, 0.37, y - 0.062, 0.124] : [x - L / 2, L, y - W / 2, W], [pl, lo, hi] = span(s, bx, by, bw, bd), f = q.shadeOf(s), lit = staffLit(q);
      if (cabin) { const n = s === 's' || s === 'n' ? 5 : 1; for (let k = 0; k < n; k++) q.wall(s, pl, lo + (hi - lo) * (k + 0.1) / n, lo + (hi - lo) * (k + 0.9) / n, z0 + 0.006, z1 - 0.009, lit ? q.lit('#ffdf9c', 0.9) : q.col('#7f9db3', f)); return; }
      q.wall(s, pl, lo, hi, z0 + 0.018, z0 + 0.024, q.col(chrome, f));
      if (s === 's' || s === 'n') for (const u of [x - 0.2, x + 0.2]) { const g = ctx(q), X = q.X(u, pl), Y = q.Y(u, pl, 0.03); g.fillStyle = q.col('#15171a'); g.beginPath(); g.ellipse(X, Y, 0.022 * q.B, 0.027 * q.B, 0, 0, TAU); g.fill(); g.fillStyle = q.col(chrome); g.beginPath(); g.ellipse(X, Y, 0.01 * q.B, 0.013 * q.B, 0, 0, TAU); g.fill(); }
      else for (const u of [lo + 0.025, hi - 0.025]) q.wall(s, pl, u - 0.014, u + 0.014, z0 + 0.026, z0 + 0.044, q.night ? q.lit(s === 'e' ? '#fff3c4' : '#ff4a3a') : q.col(s === 'e' ? '#fdf8e6' : '#c33a30'));
    });
    p.box(x - L / 2, y - W / 2, 0.022, L, W, 0.056, hex, { faces: sides(0.022, 0.078, false) });
    p.box(x - 0.21, y - 0.062, 0.078, 0.37, 0.124, 0.045, hex, { faces: sides(0.078, 0.123, true), top: hex });
  });
  m.shade(x - L / 2, y - W / 2, L, W, 0.11);
}

// ---- The audience -----------------------------------------------------------------------------------

function lady(p: Painter, x: number, y: number, z: number, k: number, old = false): void {
  const pastel = ['#f3b8d0', '#b9d3f0', '#cfe6c8', '#f7e0a8', '#d9c6ec'];
  person(p, x, y, z, k * 13 + 5, { gown: true, glow: true, h: 0.21, top: old ? pastel[k % 5] : GOWNS[(k * 7) % 10], hair: old ? '#eceae4' : undefined, arms: k % 4 === 1 ? [0.5, 0.35] : k % 4 === 3 ? [0.3, 0.9] : [0.3, 0.3] });
}
function gent(p: Painter, x: number, y: number, z: number, k: number, old = false): void {
  person(p, x, y, z, k * 17 + 3, { ...TAILS, h: 0.21, tall: !old && k % 2 === 0, hat: undefined, hair: old ? '#eceae4' : undefined, coat: 0.25, arms: [0.2, 0.3] });
}

function operaHouse(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, on = !st.closed, gala = st.busy && !st.event, carpet = gala || st.open, old = v === 0, lights = (p: Painter) => on && staffLit(p);
  const front = old ? STAIR.y + 0.59 : 2.31;
  lot(m, old ? '#ded4c3' : '#e4e4e0', (p) => {
    if (old) { for (let k = 0; k < 9; k++) for (let j = 0; j < 9; j++) if ((j + k) % 2) p.flat(0.03 + k * 0.3267, 0.03 + j * 0.3267, 0.004, 0.3267, 0.3267, p.col('#d6cbb8')); }
    else {
      // Paving in petals, and a moat of still water round the back.
      for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * TAU, w = 0.13, at = (q: number, d: number): [number, number] => [BLOOM.x + Math.cos(a + d) * q, BLOOM.y + Math.sin(a + d) * q]; clipTo(p, 0.03, 0.03, 2.94, 2.94, 0, () => groundPoly(p, [...at(0.9, 0), ...at(1.5, -w), ...at(2.1, 0), ...at(1.5, w)], 0.004, p.col('#d8d9d6'))); }
      const arc = (q: number, back = false): number[] => Array.from({ length: 25 }, (_, k) => { const t = 2.45 + (back ? 24 - k : k) / 24 * 2.9; return [BLOOM.x + Math.cos(t) * q, BLOOM.y + Math.sin(t) * q]; }).flat();
      groundPoly(p, [...arc(1.24), ...arc(1.0, true)], 0.005, p.col('#f7f7f4')); groundPoly(p, [...arc(1.215), ...arc(1.02, true)], 0.006, lights(p) ? p.lit('#8a4f86') : p.col('#7cc4d8'));
      if (lights(p)) for (let k = 0; k < 22; k++) { const t = 2.5 + 2.8 * k / 21, q = 1.12 + 0.05 * sway(turn, k); soft(p, p.X(BLOOM.x + Math.cos(t) * q, BLOOM.y + Math.sin(t) * q), p.Y(BLOOM.x + Math.cos(t) * q, BLOOM.y + Math.sin(t) * q, 0.006), 0.085 * p.B, 0.4, 'rgba(255,190,190,0.75)', 'rgba(255,140,190,0)'); }
    }
    p.flat(0.03, 2.62, 0.005, 2.94, 0.35, p.col(old ? '#a9a398' : '#9ba0a4')); p.flat(0.03, 2.6, 0.006, 2.94, 0.025, p.col('#efe8da'));
    if (carpet) p.flat(1.39, front, 0.0065, 0.22, 2.62 - front, p.col('#c02a35'));
    if (lights(p)) clipTo(p, 0.03, 0.03, 2.94, 2.94, 0, () => {
      for (let k = 0; k < 7; k++) spill(p, 0.6 + k * 0.3, old ? 2.35 : 2.2, 0.008, 0.6, old ? '#ffc56a' : '#ffae8a', 0.2);
      spill(p, 2.78, 0.75, 0.008, 0.6, '#ffc56a', 0.3);
    });
  });
  // The curb: limousines, and golf carts between them when the Retirement Village has come.
  const carts = scene === 1 && on, cars = !on ? [] : carts ? [0.42, 2.58] : gala || st.event ? [0.45, 1.5, 2.55] : [];
  cars.forEach((x, k) => stretch(m, x, 2.8, ['#23262d', '#f7f4ec', '#23262d'][carts ? 0 : k]));
  if (st.open && !carts) car(m, 2.32, 2.8, true, '#f5c63c');
  if (carts) {
    for (let k = 0; k < 9; k++) golfCart(m, 0.86 + k * 0.16, 2.8, 0, ['#f3b8d0', '#b9d3f0', '#f7e0a8', '#cfe6c8', '#d9c6ec', '#f4c9a8'][k % 6], 0);
    m.add(1.86, 2.91, 0, 1.94, 2.965, 0.26, (p) => person(p, 1.9, 2.94, 0, 4, { h: 0.22, glow: true, top: '#c8102e', legs: '#1f2227', hat: '#c8102e', hands: '#ffffff', arms: [1.35 + 0.25 * sway(turn, 1), 2.5 + 0.35 * sway(turn, 2)] }));
  }
  if (old) {
    oldHouse(m, st, now);
    for (const x of [0.42, 2.58]) m.add(x - 0.06, 1.86, 0, x + 0.06, 1.98, 0.52, (p) => {
      const tone = washed(p, on), y = 1.92;
      p.box(x - 0.055, y - 0.055, 0, 0.11, 0.11, 0.13, lights(p) ? '#9c7f55' : STONE, { glow: lights(p) }); statue(p, x, y, 0.13, 0.2, tone, false, x < 1 ? -1 : 1);
      for (const [d, h] of [[-0.045, 0.4], [0.045, 0.4], [0, 0.46]]) { p.line(x, y, 0.33, x + d, y, h, tone(GOLD), Math.max(0.8, p.B * 0.01)); if (lights(p)) lamp(p, [x + d, y, h], 0.028, '#ffd98a'); else p.disc(x + d, y, h, 0.026, p.col('#f7f1e0')); }
    });
    for (const [x, y] of [[0.2, 0.55], [0.2, 1.02], [0.2, 1.49]]) tree(m, x, y, 1, 0.5, Math.round(x * 10 + y * 20));
    const steps: Item[] = [], guests = gala ? 17 : st.open ? 5 : 0;
    // Guests on the stair, in pairs either side of the carpet.
    for (let k = 0; k < guests; k++) {
      const side = k % 2 ? 1 : -1, q = hash01(k, 1, 71), x = 1.5 + side * (0.17 + 0.6 * q), y = STAIR.y + 0.06 + 0.42 * hash01(k, 2, 71) * Math.sqrt(1 - (0.75 * q) ** 2), age = scene === 1 && hash01(k, 3, 71) < 0.7;
      steps.push({ x, y, draw: (p) => (gala ? (k % 5 < 3 ? lady : gent)(p, x, y, onStair(x, y), k, age) : person(p, x, y, onStair(x, y), k * 9 + 2, {})) });
      if (gala && k % 5 < 2) steps.push({ x: x + side * 0.055, y: y - 0.02, draw: (p) => gent(p, x + side * 0.055, y - 0.02, onStair(x + side * 0.055, y - 0.02), k + 40, age) });
    }
    m.add(0.5, STAIR.y, 0, 2.5, 2.41, 0.12, (p) => { paintStair(p, washed(p, on), carpet); backToFront(p, steps.map((s) => ({ ...s, z: 0 }))); });
  } else {
    m.add(BLOOM.x - 0.99, BLOOM.y - 0.99, 0, BLOOM.x + 0.99, BLOOM.y + 0.99, 0, (p) => { p.cylinder(BLOOM.x, BLOOM.y, 0, 0.025, 0.98, '#f2f1ec', true); p.cylinder(BLOOM.x, BLOOM.y, 0.025, 0.05, 0.92, '#fbfaf6', true); if (carpet) { p.flat(1.39, BLOOM.y + 0.7, 0.0505, 0.22, 0.21, p.col('#c02a35')); p.flat(1.39, BLOOM.y + 0.91, 0.026, 0.22, 0.06, p.col('#a8202b')); } });
    paperHouse(m, st, now);
    for (const [x, y, s] of [[0.22, 0.24, 0.62], [2.8, 0.2, 0.55], [0.18, 2.36, 0.45]]) tree(m, x, y, 3, s, Math.round(x * 7 + y * 9));
  }
  const elder = (k: number, share: number) => scene === 1 && hash01(k, 5, 83) < share;
  if (gala && !old) {
    // Guests round the plaza and up the carpet.
    const spots: [number, number][] = [[1.25, 2.4], [1.32, 2.36], [1.72, 2.42], [1.79, 2.38], [0.98, 2.34], [0.9, 2.38], [2.08, 2.34], [2.15, 2.3], [0.62, 2.2], [0.69, 2.16], [2.42, 2.12], [2.49, 2.08], [2.36, 2.44], [0.46, 2.44], [0.53, 2.41], [2.62, 1.7], [2.67, 1.65]];
    standing(m, spots, (p, x, y, k) => (k % 2 ? gent : lady)(p, x, y, 0, k, elder(k, 0.7)));
  }
  if (gala) standing(m, [[1.33, 2.52], [1.67, 2.52]], (p, x, y) => person(p, x, y, 0, 9, { h: 0.22, glow: true, top: '#c8102e', legs: '#1f2227', hat: '#8f1022', tall: true, coat: 0.5, arms: [0.15, 0.15] }));
  if (st.open) standing(m, old ? [[0.7, 2.5], [2.3, 2.47], [1.86, 2.5], [2.72, 1.3]] : [[0.8, 2.38], [2.2, 2.32], [1.84, 2.46], [2.66, 1.2]], (p, x, y, k) => {
    if (carts) return (k % 2 ? gent : lady)(p, x, y, 0, k, true);
    // One of them is a cellist.
    if (k === 1) { const g = ctx(p), X = p.X(x, y) - 0.05 * p.B, Y = p.Y(x, y, 0.13); g.fillStyle = p.col('#7a3f22'); g.beginPath(); g.ellipse(X, Y + 0.02 * p.B, 0.036 * p.B, 0.05 * p.B, 0.18, 0, TAU); g.fill(); g.beginPath(); g.ellipse(X + 0.006 * p.B, Y - 0.03 * p.B, 0.026 * p.B, 0.036 * p.B, 0.18, 0, TAU); g.fill(); g.fillRect(X + 0.005 * p.B, Y - 0.105 * p.B, 0.016 * p.B, 0.06 * p.B); }
    person(p, x, y, 0, k * 9 + 31, { arms: k === 1 ? [0.9, 0.2] : undefined });
  });
  if (!st.event) return;
  // Intermission. The line for one door goes along the wall, round the corner and across the forecourt.
  const walk = (a: number): [number, number] => [BLOOM.x + Math.cos(a) * 1.09, BLOOM.y + Math.sin(a) * 1.09];
  const line = old ? [2.72, 1.0, 2.72, 2.24, 2.62, 2.45, 2.38, 2.51, 0.14, 2.51] : [...[0.1, 0.27, 0.44, 0.61, 0.74].flatMap(walk), 2.46, 2.2, 2.52, 2.36, 2.44, 2.48, 2.28, 2.52, 0.14, 2.52];
  file(m, line, 60, 0.083, 0, turn, 5, (p, x, y, k) => lady(p, x, y, 0, k * 3 + 1, elder(k, 0.5)));
  // From the other, one man, drying his hands.
  const [gx, gy] = old ? [2.8, 0.56] : [2.62, 0.62];
  m.add(gx - 0.03, gy - 0.03, 0, gx + 0.03, gy + 0.03, 0.27, (p) => {
    person(p, gx, gy, 0, 3, { h: 0.23, top: '#23262d', legs: '#23262d', bib: '#fdfbf4', glow: true, coat: 0.3, hair: '#5a3a22', arms: [-0.35, -0.35] });
    const g = ctx(p), H = 0.23 * p.zk, X = p.X(gx, gy), Y = p.Y(gx, gy, 0) - H * 0.44, w = H * 0.03 * sway(turn, 1), tone = washed(p, true, '#5a3440', 0.1);
    g.fillStyle = tone('#ffffff'); g.strokeStyle = tone('#9aa6b8'); g.lineWidth = Math.max(0.5, H * 0.03); g.beginPath(); g.moveTo(X - H * 0.12, Y - H * 0.06); g.lineTo(X + H * 0.12, Y - H * 0.06); g.lineTo(X + H * 0.11 + w, Y + H * 0.24); g.lineTo(X - H * 0.11 + w, Y + H * 0.2); g.closePath(); g.fill(); g.stroke();
  });
}

export const OPERA_HOUSE = defineDistrict({
  key: 'opera_house', name: 'Opera House', family: 'services', size: 3, height: 2.1, variants: 2, frames: 4, beat: 0.5, scenes: 2,
  stages: ['Afternoon, a few people on the stair', 'A gala, gowns and capes on the red carpet', 'Dark, the doors barred', 'Intermission, and the line for the ladies\' room'],
  front: 'The stair, the forecourt and the curb face +y; the side doors are on +x.',
  lit: 'staff',
  build: operaHouse,
});
