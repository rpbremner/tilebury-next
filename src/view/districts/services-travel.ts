/* Travel and care: three buildings people pass through.

   Coach Station (2x2): long-distance coaches at angled bays. Look 0: a streamlined waiting hall of the
   1930s, cream and orange, its round bow under a deep brim, with a tall neon fin and a clock. Look 1:
   a thin white roof rolling over three timber trees. Open: coaches in, a driver swinging bags into the
   hold. Busy: a line at every bay. Closed: bays empty, shutters down, one bag that nobody came back
   for. Event: a coach pulls out and one commuter runs after it, tie and papers flying. Scene 1, a Hotel
   in town: a tour in matching yellow hats follows an umbrella in a perfect line, and has stopped to
   photograph the trash can. If a commuter runs past, they photograph him.

   Metro Station (1x1): the street entrance to an underground railway. Look 0, as in old Paris: the
   stairs run along the street under a fan of glass on curling green ironwork, with two lamps like
   flower buds. Look 1: a smooth glass shell that opens to the street. Both have an escalator beside
   the stairs, going down into warm light. Open: a few people coming up. Busy: a crowd pours out.
   Closed: dark, a folding gate across. Event: the escalator has stopped, and everyone on it stands
   and waits for the mechanic beside a perfectly empty staircase. Scene 1, a Park nearby: pigeons
   wait their turn in the line and ride down, one to a step.

   Hospital (3x3): the Clinic's orange heart on something far bigger, and it beats. Look 0: cream brick
   of the 1930s stepping up to a copper cap, round sun rooms on its wings, a landing pad in the garden.
   Look 1: a white and blue-green tower on a base with a garden on top, the pad on the roof. Both have
   ambulances on the east side, a small round parking deck behind them, and a garden where patients in
   dressing gowns meet visitors with flowers. Busy: an ambulance in every bay. Closed: dark and shut.
   Event: a helicopter over the pad, everyone's hair and gowns streaming. Scene 1, lots of people to look
   after: the parking has outgrown the hospital, a spiral a dozen turns high with a beacon and a flag on
   top, and a family is setting out from its foot with hiking poles and balloons.

   The loops: neon chasing down the fin and bags going aboard, the escalator running, the heart's beat.
   What slides along (riders, papers, exhaust) moves one place in a loop, so the last picture leads into
   the first. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Showing, type Stage } from './art.ts';
import {
  C, CLOTHES, allSides, bench, clearOf, ctx, faceShade, glowAt, lampPost, lines, lot, onWall, pane, roofDeck, scatter, span, staffLit, trail, tree, umbrella, wallDisc, wallHeart, wallShape,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';
import { blink, hvac, lounger, neon, planter, sway } from './props.ts';

const TAU = Math.PI * 2;

// ---- Shared ------------------------------------------------------------------------------------------

// A color `t` of the way from one to another.
function mix(a: string, b: string, t: number): string {
  const u = parseInt(a.slice(1), 16), v = parseInt(b.slice(1), 16), k = (s: number) => Math.round(((u >> s) & 255) + (((v >> s) & 255) - ((u >> s) & 255)) * t);
  return '#' + ((1 << 24) | (k(16) << 16) | (k(8) << 8) | k(0)).toString(16).slice(1);
}
// A color at opacity a that night doesn't darken.
function veil(hex: string, a: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}
// How near the camera a spot on the ground is.
function depth(p: Painter, x: number, y: number): number { return p.A(x, y) + p.Bv(x, y); }

const SKIN = ['#f1c9a5', '#e0ac82', '#c68a5e', '#8d5a3b', '#f6d7bd', '#a86f4c'] as const;
const HAIR = ['#6b4423', '#2b2018', '#d9b96b', '#9a9a9a', '#a0522d'] as const;
const TROUSERS = ['#2f3d55', '#3a3a3f', '#7d6b4f', '#4a5568', '#5f86bf'] as const;

interface Folk {
  h?: number; shirt?: string; legs?: string; seat?: boolean;
  hat?: string;                          // a cap
  brim?: string;                         // or a hat with a brim
  robe?: string;                         // a dressing gown or a long coat
  face?: readonly [number, number];      // what they are turned to
  stride?: number;                       // legs apart, -1 to 1
  tall?: number;                         // room for what they hold up
  lamp?: number;                         // how much of the building's light falls on them at night
  gale?: readonly [number, number, number];   // a wind blowing out from (x, y), and how far through the loop it is
}
// Where a drawn person is on screen: the feet, the height and which way they face (1 right, -1 left).
interface Body { X: number; Y: number; H: number; s: number; shirt: string; ink: Ink }

// A color as it looks `lamp` bright in the light of a staffed building at night, and otherwise as it is.
type Ink = (hex: string, f?: number) => string;
function lampLit(p: Painter, lamp: number): Ink { return staffLit(p) ? (hex, f = 1) => p.lit(mix(hex, '#a8784a', 0.22), f * lamp) : (hex, f) => p.col(hex, f); }

// Someone standing at (x, y, z), of the same build as the town's figures (kit.ts) but able to turn,
// stride and wear a robe or a brimmed hat. Returns where to put what they are holding.
function folk(p: Painter, x: number, y: number, z: number, k: number, o: Folk = {}): Body {
  const g = ctx(p), ink = lampLit(p, o.lamp ?? 0.42), X = p.X(x, y), Y = p.Y(x, y, z), H = (o.h ?? 0.2) * p.zk, w = H * 0.15;
  const s = o.face ? (p.X(o.face[0], o.face[1]) >= X ? 1 : -1) : hashInt(k, 2, 4) & 1 ? 1 : -1;
  const shirt = o.shirt ?? CLOTHES[hashInt(k, 7, 3) % CLOTHES.length], skin = SKIN[hashInt(k, 3, 5) % SKIN.length];
  if (!p.night && z >= 0) { g.fillStyle = 'rgba(18,28,39,0.22)'; g.beginPath(); g.ellipse(X + H * 0.12, Y, H * 0.2, H * 0.08, 0, 0, TAU); g.fill(); }
  const hip = Y - H * (o.seat ? 0.12 : 0.42), neck = hip - H * 0.36, leg = ink(o.legs ?? TROUSERS[hashInt(k, 11, 7) % TROUSERS.length]);
  if (o.stride) {
    g.strokeStyle = leg; g.lineWidth = w * 0.8; g.beginPath();
    for (const d of [-1, 1]) { g.moveTo(X, hip); g.lineTo(X + d * o.stride * H * 0.17, Y); }
    g.stroke();
  } else { g.fillStyle = leg; g.fillRect(X - w * 0.75, hip, w * 1.5, Y - hip); }
  g.fillStyle = ink(o.robe ?? shirt);
  g.fillRect(X - w, neck, w * 2, H * 0.37);
  if (o.robe) { g.beginPath(); g.moveTo(X - w, hip - H * 0.05); g.lineTo(X + w, hip - H * 0.05); g.lineTo(X + w * 1.35, Y - H * 0.1); g.lineTo(X - w * 1.35, Y - H * 0.1); g.closePath(); g.fill(); }
  const hair = ink(HAIR[hashInt(k, 13, 9) % HAIR.length]);
  if (o.gale) {
    // Hair straight out from the head, hems out from the knees.
    const d = X >= p.X(o.gale[0], o.gale[1]) ? 1 : -1, flap = H * 0.07 * sway(o.gale[2], k);
    g.beginPath(); g.moveTo(X, hip); g.lineTo(X + d * w, hip - H * 0.1); g.quadraticCurveTo(X + d * H * 0.34, hip + H * 0.02 + flap, X + d * H * 0.56, hip + H * 0.08 - flap); g.lineTo(X + d * H * 0.46, Y - H * 0.12 - flap); g.quadraticCurveTo(X + d * H * 0.2, Y - H * 0.16, X, Y - H * 0.1); g.closePath(); g.fill();
    g.fillStyle = hair; g.beginPath(); g.moveTo(X - d * H * 0.08, neck - H * 0.22); g.quadraticCurveTo(X + d * H * 0.2, neck - H * 0.3 - flap, X + d * H * 0.46, neck - H * 0.2 + flap); g.quadraticCurveTo(X + d * H * 0.24, neck - H * 0.12, X + d * H * 0.36, neck - H * 0.04 - flap); g.quadraticCurveTo(X + d * H * 0.14, neck - H * 0.06, X, neck - H * 0.02); g.closePath(); g.fill();
  }
  g.fillStyle = ink(skin); g.beginPath(); g.arc(X, neck - H * 0.11, H * 0.12, 0, TAU); g.fill();
  g.fillStyle = o.brim || o.hat ? ink((o.brim ?? o.hat)!) : hair;
  g.beginPath(); g.arc(X, neck - H * 0.14, H * 0.12, Math.PI, TAU); g.fill();
  if (o.brim) { g.beginPath(); g.ellipse(X, neck - H * 0.14, H * 0.2, H * 0.055, 0, 0, TAU); g.fill(); }
  return { X, Y, H, s, shirt: o.robe ?? shirt, ink };
}

// Someone as a part of the model, with whatever `extra` puts in their hands.
function put(m: DistrictModel, x: number, y: number, k: number, o: Folk = {}, extra?: (p: Painter, b: Body) => void, z = 0): void {
  m.add(x - 0.025, y - 0.025, z, x + 0.025, y + 0.025, z + (o.tall ?? o.h ?? 0.2), (p) => { const b = folk(p, x, y, z, k, o); extra?.(p, b); });
}

// An arm from the shoulder to (u, v), in body heights ahead of the feet and above them.
function arm(p: Painter, b: Body, u: number, v: number): void {
  const g = ctx(p);
  g.strokeStyle = b.ink(b.shirt, 0.86); g.lineWidth = Math.max(0.8, b.H * 0.085); g.lineCap = 'round';
  g.beginPath(); g.moveTo(b.X + b.s * b.H * 0.08, b.Y - b.H * 0.7); g.lineTo(b.X + b.s * b.H * u, b.Y - b.H * v); g.stroke();
  g.lineCap = 'butt';
}

// A plump gray pigeon, chest high to the people round it so that it reads from far off, turned the
// way `s` says. Small, it is only a body, a dark head and orange feet.
function pigeon(p: Painter, x: number, y: number, z: number, s: number, bob: number, lamp: number): void {
  const g = ctx(p), ink = lampLit(p, lamp), X = p.X(x, y), Y = p.Y(x, y, z), fine = p.B >= 90, u = (fine ? 0.037 : 0.04) * p.B;
  const oval = (dx: number, up: number, rx: number, ry: number, tilt: number, hex: string) => {
    g.fillStyle = ink(hex); g.beginPath(); g.ellipse(X + s * dx * u, Y - up * u, rx * u, ry * u, s * tilt, 0, TAU); g.fill();
  };
  if (fine && !p.night && z >= 0) { g.fillStyle = 'rgba(18,28,39,0.24)'; g.beginPath(); g.ellipse(X + u * 0.2, Y, u * 0.95, u * 0.36, 0, 0, TAU); g.fill(); }
  g.strokeStyle = ink('#f0592f'); g.lineWidth = Math.max(0.8, u * 0.2);
  g.beginPath(); for (const d of [-0.22, 0.24]) { g.moveTo(X + d * u, Y); g.lineTo(X + d * u, Y - u * 0.5); } g.stroke();
  g.fillStyle = ink('#5b6782');
  g.beginPath(); g.moveTo(X - s * u * 0.5, Y - u * 1.3); g.lineTo(X - s * u * 1.55, Y - u * 0.74); g.lineTo(X - s * u * 1.3, Y - u * 0.48); g.lineTo(X - s * u * 0.4, Y - u * 0.6); g.closePath(); g.fill();
  oval(0.02, 1.08, 1, 0.74, -0.3, fine ? '#a0adc2' : '#93a1ba');
  if (fine) { oval(-0.26, 1.12, 0.68, 0.4, -0.4, '#7b89a3'); oval(-0.52, 0.94, 0.1, 0.32, 0.5, '#424c66'); oval(-0.28, 0.88, 0.1, 0.28, 0.5, '#424c66'); }
  const hx = 0.6 + 0.16 * bob, hz = 2.08 - 0.05 * bob;
  if (fine) { oval(hx - 0.12, 1.64, 0.38, 0.5, 0.3, '#6d7b98'); oval(hx - 0.1, 1.54, 0.3, 0.24, 0.3, '#6f8f9a'); }
  oval(hx, hz, 0.41, 0.38, 0, fine ? '#5b6885' : '#46516e');
  g.fillStyle = ink('#2b313d');
  g.beginPath(); g.moveTo(X + s * (hx + 0.34) * u, Y - (hz + 0.06) * u); g.lineTo(X + s * (hx + 0.66) * u, Y - (hz - 0.1) * u); g.lineTo(X + s * (hx + 0.32) * u, Y - (hz - 0.14) * u); g.closePath(); g.fill();
  if (fine) oval(hx + 0.12, hz + 0.06, 0.1, 0.1, 0, '#ff9a3c');
}

// ---- Turned things -----------------------------------------------------------------------------------

// A spot facing any way on the ground: u runs ahead of it, v to its right. Angle 0 faces +x, a quarter turn +y.
interface Turned { at(u: number, v: number): [number, number]; c: number; s: number }
function turned(x: number, y: number, a: number): Turned {
  const c = Math.cos(a), s = Math.sin(a);
  return { c, s, at: (u, v) => [x + u * c - v * s, y + u * s + v * c] };
}
type End = 'front' | 'right' | 'back' | 'left';
// Paints on one face of a turned box: `m` runs along it from `lo` to `hi`.
interface Pen { end: End; shade: number; lo: number; hi: number; rect(m0: number, m1: number, z0: number, z1: number, fill: string): void; disc(m: number, z: number, r: number, fill: string): void; heart(m: number, z: number, r: number, fill: string): void }
const HEART_LINE = Array.from({ length: 24 }, (_, k) => { const t = k / 24 * TAU; return [Math.pow(Math.sin(t), 3), (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16] as const; });

function turnedBox(p: Painter, f: Turned, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, hex: string, o: { top?: string; face?: (pen: Pen) => void } = {}): void {
  for (const [end, nx, ny] of [['front', f.c, f.s], ['right', -f.s, f.c], ['back', -f.c, -f.s], ['left', f.s, -f.c]] as const) {
    const shade = faceShade(p, nx, ny);
    if (shade === null) continue;
    const long = end === 'left' || end === 'right', fixed = end === 'front' ? u1 : end === 'back' ? u0 : end === 'right' ? v1 : v0;
    const at = (m: number, z: number): [number, number, number] => [...(long ? f.at(m, fixed) : f.at(fixed, m)), z];
    const pen: Pen = {
      end, shade, lo: long ? u0 : v0, hi: long ? u1 : v1,
      rect: (a, b, c, d, fill) => p.poly([...at(a, c), ...at(b, c), ...at(b, d), ...at(a, d)], fill),
      disc: (m, z, r, fill) => p.poly(Array.from({ length: 12 }, (_, k) => at(m + Math.cos(k / 12 * TAU) * r, z + Math.sin(k / 12 * TAU) * r)).flat(), fill),
      heart: (m, z, r, fill) => p.poly(HEART_LINE.flatMap(([a, b]) => at(m + a * r, z + b * r)), fill),
    };
    pen.rect(pen.lo, pen.hi, z0, z1, p.col(hex, shade));
    o.face?.(pen);
  }
  p.poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => [...f.at(u, v), z1]), p.col(o.top ?? hex, 1.04));
}

// Things standing on convex outlines [x, y, ...] that don't overlap, drawn back to front whichever way
// they are turned. Some straight line runs between any two of them, and the one on the camera's side of
// it goes later; when lines disagree, neither hides the other.
interface Thing { foot: readonly number[]; draw: (p: Painter) => void }
function settle(p: Painter, things: readonly Thing[]): void {
  const n = things.length, feet = things.map(({ foot }) => { const v: [number, number][] = []; for (let i = 0; i < foot.length; i += 2) v.push([p.A(foot[i], foot[i + 1]), p.Bv(foot[i], foot[i + 1])]); return v; });
  const nearer = (a: readonly [number, number][], b: readonly [number, number][]): number => {
    let found = 0;
    for (const q of [a, b]) for (let i = 0; i < q.length; i++) {
      const [x0, y0] = q[i], [x1, y1] = q[(i + 1) % q.length], nx = y1 - y0, ny = x0 - x1, lean = nx + ny;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of a) { const d = x * nx + y * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, y] of b) { const d = x * nx + y * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      const side = a1 <= b0 + 1e-6 ? 1 : b1 <= a0 + 1e-6 ? -1 : 0;
      if (!side) continue;
      const way = Math.abs(lean) < 1e-9 ? 0 : side * Math.sign(lean);
      if (!way || (found && way !== found)) return 0;
      found = way;
    }
    return found;
  };
  const after = Array.from({ length: n }, () => [] as number[]), waits = new Array<number>(n).fill(0), done = new Set<number>();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const way = nearer(feet[i], feet[j]);
    if (way > 0) { after[i].push(j); waits[j]++; } else if (way < 0) { after[j].push(i); waits[i]++; }
  }
  while (done.size < n) {
    let k = waits.findIndex((w, i) => w <= 0 && !done.has(i));
    if (k < 0) k = things.findIndex((_, i) => !done.has(i));
    done.add(k); things[k].draw(p);
    for (const j of after[k]) waits[j]--;
  }
}
const spot = (x: number, y: number, r = 0.02): number[] => [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r];

// A wall round a convex outline [x, y, ...] whose corners run as a box's do. `dress` paints on each
// length of it: `strip(t0, t1, z0, z1, fill)`, with t from 0 to 1 along that length.
type Strip = (t0: number, t1: number, z0: number, z1: number, fill: string) => void;
function wallRound(p: Painter, line: readonly number[], z0: number, z1: number, hex: string, dress?: (strip: Strip, shade: number, x: number, y: number, k: number) => void, top?: string): void {
  const n = line.length / 2;
  for (let k = 0; k < n; k++) {
    const x0 = line[2 * k], y0 = line[2 * k + 1], x1 = line[(2 * k + 2) % (2 * n)], y1 = line[(2 * k + 3) % (2 * n)], shade = faceShade(p, y1 - y0, x0 - x1);
    if (shade === null) continue;
    const strip: Strip = (a, b, c, d, fill) => p.poly([x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, c, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, c, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b, d, x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, d], fill);
    strip(-0.01, 1.01, z0, z1, p.col(hex, shade));
    dress?.(strip, shade, (x0 + x1) / 2, (y0 + y1) / 2, k);
  }
  if (top) p.poly(Array.from({ length: n }, (_, k) => [line[2 * k], line[2 * k + 1], z1]).flat(), p.col(top, 1.02));
}
// A rectangle with rounded corners [NW, NE, SE, SW], in lengths of about `bay`.
function roundRect(x: number, y: number, w: number, d: number, [nw, ne, se, sw]: readonly number[], bay = 0.1): number[] {
  const out: number[] = [], run = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / bay);
    for (let i = 1; i < n; i++) out.push(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n);
  };
  const arc = (cx: number, cy: number, r: number, from: number) => {
    const n = r > 0 ? Math.max(2, Math.round(r * Math.PI / 2 / bay)) : 0;
    for (let i = 0; i <= n; i++) { const a = (from + (n ? i / n : 0)) * Math.PI / 2; out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  };
  arc(x + w - ne, y + ne, ne, -1); run(x + w, y + ne, x + w, y + d - se);
  arc(x + w - se, y + d - se, se, 0); run(x + w - se, y + d, x + sw, y + d);
  arc(x + sw, y + d - sw, sw, 1); run(x, y + d - sw, x, y + nw);
  arc(x + nw, y + nw, nw, 2); run(x + nw, y, x + w - ne, y);
  return out;
}

// A suitcase standing at (x, y).
function suitcase(p: Painter, x: number, y: number, hex: string, s = 1, z = 0): void {
  const w = 0.042 * s, d = 0.022 * s, h = 0.058 * s;
  p.line(x, y, z + h, x, y, z + h * 1.4, p.col('#4a4f57'), Math.max(0.7, p.B * 0.007));
  p.box(x - w / 2, y - d / 2, z + 0.005, w, d, h, hex);
}
const CASES = ['#d64545', '#2f8f8f', '#f2b91d', '#3f6fc6', '#8a5d3b', '#9a5fc0'] as const;

// ---- Coach Station -----------------------------------------------------------------------------------

const LONG = 0.34, HALF = 0.102;                          // half a coach's length and width
interface Livery { body: string; upper: string; belt: string; roof: string; old: boolean }
const HERITAGE: Livery = { body: '#a02f3c', upper: '#f4ead2', belt: '#f0a03a', roof: '#d9dee1', old: true };
const MODERN: readonly Livery[] = [
  { body: '#f07c2b', upper: '#f07c2b', belt: '#fff4dc', roof: '#f8b27a', old: false },
  { body: '#d8366f', upper: '#d8366f', belt: '#ffffff', roof: '#ee8fb0', old: false },
  { body: '#f4f4f1', upper: '#f4f4f1', belt: '#18a3b4', roof: '#ffffff', old: false },
  { body: '#6b4fb3', upper: '#6b4fb3', belt: '#ffd23f', roof: '#a896da', old: false },
];
const TOUR = '#ffd21f';
const footOf = (f: Turned, u0 = -LONG, u1 = LONG, v0 = -HALF, v1 = HALF): number[] => [...f.at(u0, v0), ...f.at(u1, v0), ...f.at(u1, v1), ...f.at(u0, v1)];

// A long-distance coach: high windows over a deep luggage hold, a tall windshield with a lit sign
// above it, twin rear wheels and mirrors like ears. Its door and hold are on `side`.
function drawCoach(p: Painter, f: Turned, c: Livery, o: { hold?: boolean; door?: boolean; beams?: boolean; side?: 'left' | 'right' } = {}): void {
  const lit = staffLit(p), boards = o.side ?? 'right', glass = (sh: number, k = 0) => lit ? p.lit(k % 3 ? '#ffdf9a' : '#ffebbd') : p.col('#4d6b80', sh * (1.05 + 0.1 * (k % 2)));
  turnedBox(p, f, -LONG, LONG, -HALF, HALF, 0.028, 0.256, c.upper, { top: c.roof, face: ({ end, shade, lo, hi, rect, disc }) => {
    rect(lo, hi, 0.028, 0.142, p.col(c.body, shade));
    rect(lo, hi, 0.028, 0.044, p.col('#2b2e33', shade));
    if (end === 'left' || end === 'right') {
      const door = end === boards ? 0.236 : 9;
      if (c.old) for (const z of [0.066, 0.084, 0.102, 0.12]) rect(lo + 0.01, Math.min(hi - 0.01, door), z, z + 0.006, p.col(mix(c.body, '#ffffff', 0.3), shade));
      else {
        rect(lo + 0.06, lo + 0.3, 0.044, 0.142, p.col(mix(c.body, c.belt, 0.22), shade));
        for (const m of [-0.05, 0.03, 0.11]) rect(m, m + 0.004, 0.05, 0.136, p.col(mix(c.body, '#000000', 0.25), shade));
      }
      if (o.hold && end === boards) {
        rect(-0.05, 0.11, 0.05, 0.134, p.col('#2c2a2b'));
        [0, 1, 2, 3].forEach((k) => rect(-0.042 + k * 0.037, -0.012 + k * 0.037, 0.052, 0.092 + 0.018 * (k % 2), p.col(CASES[k], shade)));
        rect(-0.05, 0.11, 0.134, 0.148, p.col(mix(c.body, '#ffffff', 0.35), shade));
      }
      rect(lo, hi, 0.142, 0.156, p.col(c.belt, shade));
      const n = 8, a0 = lo + 0.018, a1 = Math.min(hi - 0.012, door - 0.008);
      rect(a0 - 0.006, a1 + 0.006, 0.164, 0.244, p.col('#2f3a45', shade));
      for (let k = 0; k < n; k++) rect(a0 + (a1 - a0) * k / n + 0.004, a0 + (a1 - a0) * (k + 1) / n - 0.004, 0.17, 0.238, glass(shade, k));
      if (end === boards) { rect(door, 0.322, 0.046, 0.244, p.col('#2f3a45', shade)); rect(door + 0.008, 0.314, 0.054, 0.236, o.door ? (lit ? p.lit('#fff0c8') : p.col('#1f2226')) : glass(shade)); }
      for (const m of [0.17, -0.2, -0.128]) { disc(m, 0.034, 0.034, p.col('#1d1f22')); disc(m, 0.034, 0.016, p.col('#b9c0c6', shade)); }
    } else if (end === 'front') {
      rect(lo, hi, 0.142, 0.156, p.col(c.belt, shade));
      rect(lo + 0.008, hi - 0.008, 0.128, 0.236, p.col('#2f3a45', shade));
      const pane = p.night ? p.col('#6b7f90') : p.col('#86b4c9', shade * 1.12);
      if (c.old) { rect(lo + 0.016, -0.004, 0.136, 0.228, pane); rect(0.004, hi - 0.016, 0.136, 0.228, pane); } else rect(lo + 0.014, hi - 0.014, 0.134, 0.23, pane);
      rect(lo + 0.03, hi - 0.03, 0.238, 0.252, p.night && p.lights ? p.lit('#ffc44d') : p.col('#f2b53a', shade));
      rect(lo + 0.004, hi - 0.004, 0.044, 0.058, p.col('#dfe4e7', shade));
      for (const m of [lo + 0.03, hi - 0.03]) disc(m, 0.084, 0.014, p.night && (p.lights || o.beams) ? p.lit('#fff6cf') : p.col('#fbf6e2', shade * 1.1));
      if (c.old) for (const z of [0.074, 0.09, 0.106]) rect(-0.045, 0.045, z, z + 0.007, p.col('#e6eaec', shade));
    } else {
      rect(lo, hi, 0.142, 0.156, p.col(c.belt, shade));
      rect(lo + 0.03, hi - 0.03, 0.18, 0.236, glass(shade));
      for (const z of [0.066, 0.084, 0.102]) rect(lo + 0.04, hi - 0.04, z, z + 0.008, p.col('#2b2e33', shade));
      for (const m of [lo + 0.018, hi - 0.018]) rect(m - 0.012, m + 0.012, 0.09, 0.124, p.night ? p.lit('#ff4a3a') : p.col('#d63b32', shade));
    }
  } });
  // The roof turns over at its edges.
  turnedBox(p, f, -LONG + 0.014, LONG - 0.022, -HALF + 0.014, HALF - 0.014, 0.256, 0.278, mix(c.roof, c.upper, 0.4), { top: c.roof });
  turnedBox(p, f, -0.2, -0.05, -0.055, 0.055, 0.278, 0.296, '#b9bfc4', { top: '#d3d7da' });
  for (const v of [-1, 1]) {
    const [ax, ay] = f.at(LONG - 0.004, v * HALF), [bx, by] = f.at(LONG + 0.034, v * (HALF + 0.018)), lw = Math.max(0.8, p.B * 0.009);
    p.line(ax, ay, 0.244, bx, by, 0.234, p.col('#2b2e33'), lw); p.line(bx, by, 0.236, bx, by, 0.186, p.col('#2b2e33'), lw * 2.2);
  }
}

// Coaches at angled bays, with whoever is boarding and the bags. Each bay is where its coach stands,
// how it is turned and how many wait at its door; `side` is the side they board from.
interface Bay { x: number; y: number; a: number; livery: Livery | null; line: number; loading?: boolean }
function bays(m: DistrictModel, box: readonly [number, number, number, number], at: readonly Bay[], side: 'left' | 'right', turn: number): void {
  const things: Thing[] = [], h = side === 'right' ? 1 : -1, person = (f: Turned, u: number, v: number, k: number, o: Folk = {}, extra?: (p: Painter, b: Body) => void) => {
    const [x, y] = f.at(u, v * h);
    things.push({ foot: spot(x, y, 0.024), draw: (p) => { const b = folk(p, x, y, 0, k, o); extra?.(p, b); } });
  };
  at.forEach(({ x, y, a, livery, line, loading }, i) => {
    if (!livery) return;
    const f = turned(x, y, a);
    things.push({ foot: footOf(f, -LONG, LONG + 0.034, -HALF - 0.018, HALF + 0.018), draw: (p) => drawCoach(p, f, livery, { hold: loading || line > 2, door: true, side }) });
    m.shade(...(Math.abs(Math.cos(a)) > 0.7 ? [x - 0.33, y - 0.13, 0.66, 0.26] : [x - 0.14, y - 0.33, 0.28, 0.66]) as [number, number, number, number], 0.26);
    if (loading) {
      // The driver, in a peaked cap, swings the bags into the hold.
      const lift = 0.5 + 0.5 * Math.sin(turn * TAU + i), [bx, by] = f.at(0.085, h * (HALF + 0.085));
      person(f, 0.02, HALF + 0.078, 50 + i, { shirt: '#eef0f2', legs: '#2f3d55', hat: '#24304a', face: f.at(0.02, 0) }, (p, b) => {
        arm(p, b, 0.3, 0.44 + 0.12 * lift);
        const g = ctx(p); g.fillStyle = b.ink(CASES[(i + 3) % 6]); g.fillRect(b.X + b.s * b.H * 0.3 - b.H * 0.12, b.Y - b.H * (0.44 + 0.12 * lift), b.H * 0.24, b.H * 0.26);
      });
      things.push({ foot: spot(bx, by, 0.022), draw: (p) => suitcase(p, bx, by, CASES[i]) });
    }
    // The line to the door, bags at their sides.
    for (let k = 0; k < line; k++) {
      const u = 0.27 - k * 0.088 + 0.008 * sway(turn, k + i * 5), v = HALF + 0.07;
      person(f, u, v, i * 31 + k * 7 + 2, { face: f.at(0.6, v * h) }, k % 2 ? undefined : (p, b) => {
        const g = ctx(p); g.fillStyle = b.ink(CASES[(k + i) % 6]); g.fillRect(b.X - b.s * b.H * 0.34 - b.H * 0.09, b.Y - b.H * 0.3, b.H * 0.2, b.H * 0.3);
      });
    }
  });
  if (things.length) m.add(box[0], box[1], 0, box[2], box[3], 0.32, (p) => settle(p, things));
}

// A flat slab standing on edge in the plane x = `x0` to `x1`, cut to `cut` [y, z, ...], its corners running
// up the +y edge, back along the top and down. A color that isn't a hex is used as it is (a lit slab).
function blade(p: Painter, x0: number, x1: number, cut: readonly number[], hex: string, edge: string): void {
  const n = cut.length / 2, VZ = 0.8165, shade = (c: string, f: number) => (c[0] === '#' ? p.col(c, f) : c);
  for (let k = 0; k < n; k++) {
    const y0 = cut[2 * k], z0 = cut[2 * k + 1], y1 = cut[(2 * k + 2) % (2 * n)], z1 = cut[(2 * k + 3) % (2 * n)], ny = z1 - z0, nz = y0 - y1;
    const near = (p.A(0, ny) - p.A(0, 0)) + (p.Bv(0, ny) - p.Bv(0, 0)), up = Math.max(0, nz);
    if (near + VZ * nz <= 1e-9) continue;
    const side = p.shadeOf(ny > 0 ? 's' : 'n'), f = (Math.abs(ny) * side + up * 1.05) / (Math.abs(ny) + up || 1);
    p.poly([x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y1, z1], shade(edge, f));
  }
  const s: Side = p.visible('e') ? 'e' : 'w', x = s === 'e' ? x1 : x0;
  p.poly(Array.from({ length: n }, (_, k) => [x, cut[2 * k], cut[2 * k + 1]]).flat(), shade(hex, p.shadeOf(s) * 1.06));
}

// A clock with no figures on it, on a wall.
function clockFace(p: Painter, side: Side, plane: number, u: number, z: number, r: number, rim: string, on: boolean, turn: number): void {
  const out = side === 's' || side === 'e' ? 0.002 : -0.002, at = (a: number, q: number): [number, number, number] => [...onWall(side, plane + out * 3, u + Math.sin(a * TAU) * q * r), z + Math.cos(a * TAU) * q * r];
  wallDisc(p, side, plane, u, z, r, p.col(rim, 0.9), 20);
  wallDisc(p, side, plane + out, u, z, r * 0.84, on ? p.lit('#fff6dc') : p.col('#fbf6e8'), 20);
  const ink = on ? '#3a2c28' : p.col('#3a2c28'), lw = Math.max(0.8, r * p.B * 0.12);
  p.line(...at(0, 0), ...at(0.17, 0.5), ink, lw * 1.2); p.line(...at(0, 0), ...at(0.94, 0.72), ink, lw);
  p.line(...at(turn + 0.5, 0.2), ...at(turn, 0.74), on ? '#e4572a' : p.col('#e4572a'), lw * 0.6);
}

// The street front both stations share: a walk, the lane the coaches leave by, and the far curb.
function streetFront(p: Painter, walk: string): void {
  p.flat(0.03, 1.53, 0.0045, 1.94, 0.13, p.col(walk));
  p.flat(0.03, 1.885, 0.0045, 1.94, 0.085, p.col(walk));
  for (const y of [1.655, 1.88]) p.flat(0.03, y, 0.005, 1.94, 0.008, p.col('#b9b2a4'));
}

function taxi(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.15, y - 0.075, 0, x + 0.15, y + 0.075, 0.17, (p) => {
    p.box(x - 0.15, y - 0.075, 0.025, 0.3, 0.15, 0.06, '#f4b81f', { faces: allSides((q, s) => {
      const [pl, lo, hi] = s === 'n' || s === 's' ? [s === 's' ? y + 0.075 : y - 0.075, x - 0.15, x + 0.15] : [s === 'e' ? x + 0.15 : x - 0.15, y - 0.075, y + 0.075], f = q.shadeOf(s);
      if (s === 'n' || s === 's') { for (let k = 0; k < 10; k++) q.wall(s, pl, lo + 0.03 + k * 0.024, lo + 0.042 + k * 0.024, 0.052, 0.064, q.col('#2b2e33', f)); for (const u of [lo + 0.06, hi - 0.06]) wallDisc(q, s, pl, u, 0.03, 0.028, q.col('#1d1f22'), 10); }
      else for (const u of [lo + 0.025, hi - 0.025]) q.wall(s, pl, u - 0.014, u + 0.014, 0.052, 0.07, s === 'e' ? (q.night ? q.lit('#fff6cf') : q.col('#fbf6e2', f)) : (q.night ? q.lit('#ff4a3a') : q.col('#d63b32', f)));
    }) });
    p.box(x - 0.085, y - 0.06, 0.085, 0.16, 0.12, 0.048, '#33414f', { top: '#f4b81f' });
    p.box(x - 0.025, y - 0.03, 0.133, 0.03, 0.06, 0.02, '#fff6dc', { glow: !!p.night });
  });
  m.shade(x - 0.15, y - 0.075, 0.3, 0.15, 0.12);
}

// An ordinary trash can.
function trashCan(m: DistrictModel, x: number, y: number): void {
  m.add(x - 0.048, y - 0.048, 0, x + 0.048, y + 0.048, 0.2, (p) => {
    p.cylinder(x, y, 0, 0.128, 0.042, '#3f7f66', false);
    for (const z of [0.022, 0.104]) p.cylinder(x, y, z, z + 0.014, 0.045, '#2b5a48', false);
    p.disc(x, y, 0.128, 0.042, p.col('#1d2925'));
    p.blob(x - 0.014, y + 0.004, 0.142, 0.024, '#f7f5ee'); p.blob(x + 0.02, y - 0.01, 0.142, 0.018, '#e0d7c4');
    const lw = Math.max(1, p.B * 0.014);
    p.line(x + 0.014, y + 0.014, 0.152, x + 0.042, y + 0.028, 0.108, p.col('#f6cf32'), lw); p.line(x + 0.014, y + 0.014, 0.152, x + 0.002, y + 0.044, 0.112, p.col('#f6cf32'), lw);
    p.box(x - 0.008, y - 0.026, 0.145, 0.021, 0.021, 0.038, '#e5484d');
  });
}

// A burst of light at a camera, in screen space.
function flashAt(p: Painter, X: number, Y: number, r: number): void {
  const g = ctx(p);
  g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(X, Y, r * 0.75, 0, TAU); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath();
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, q = k % 2 ? r * 0.26 : r; g.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}

// The tour: fifteen people in the same yellow hat, in a perfect line, every one of them taking the
// same picture, and the guide with an umbrella held high.
function tour(m: DistrictModel, y: number, sight: readonly [number, number], guide: readonly [number, number], turn: number): void {
  const beat = Math.round(turn * 4);
  for (let k = 0; k < 15; k++) put(m, 0.185 + k * 0.098, y, k * 13 + 4, { brim: TOUR, face: sight, tall: 0.24, lamp: 0.72 }, (p, b) => {
    const g = ctx(p), X = b.X + b.s * b.H * 0.2, Y = b.Y - b.H * 0.9;
    arm(p, b, 0.2, 0.8);
    g.fillStyle = p.col('#22252a'); g.fillRect(X - b.H * 0.09, Y - b.H * 0.05, b.H * 0.18, b.H * 0.13);
    if ((hashInt(k, 9, 2) + beat) % 4 === 0) flashAt(p, X + b.s * b.H * 0.12, Y, b.H * 0.42);
  });
  put(m, guide[0], guide[1], 5, { shirt: '#2f6fbf', legs: '#2f3d55', face: sight, tall: 0.46, lamp: 0.72 }, (p, b) => {
    const g = ctx(p), X = b.X - b.s * b.H * 0.22, T = b.Y - b.H * (1.86 + 0.05 * sway(turn, 1)), R = b.H * 0.6;
    arm(p, b, 0.42, 0.66); arm(p, { ...b, s: -b.s }, 0.2, 1.06);
    g.strokeStyle = b.ink('#5d4a3a'); g.lineWidth = Math.max(0.9, b.H * 0.05); g.beginPath(); g.moveTo(X, b.Y - b.H * 1.0); g.lineTo(X, T - R * 0.8); g.stroke();
    for (let k = 0; k < 5; k++) {
      const a = X - R + R * 2 * k / 5, c = X - R + R * 2 * (k + 1) / 5, up = (u: number) => T - R * 0.8 * Math.sqrt(Math.max(0, 1 - Math.pow((u - X) / R, 2)));
      g.fillStyle = b.ink(k % 2 ? '#fbf3e4' : '#e5383b'); g.beginPath(); g.moveTo(a, T); for (let i = 0; i <= 4; i++) g.lineTo(a + (c - a) * i / 4, up(a + (c - a) * i / 4)); g.lineTo(c, T); g.quadraticCurveTo((a + c) / 2, T - R * 0.16, a, T); g.fill();
    }
  });
}

// The one who missed it: flat out along the lane, tie flying, the briefcase open and its papers
// streaming away behind.
function lateRunner(m: DistrictModel, x: number, y: number, turn: number): void {
  const beat = Math.round(turn * 4);
  for (let k = 0; k < 7; k++) {
    // Each sheet blows back to where the next one was, so the stream never ends.
    const t = k + turn, px = x - 0.1 - 0.092 * t, py = y + 0.035 * Math.sin(t * 2.1), pz = 0.135 + 0.07 * Math.sin(t * 1.25 + 0.4) * Math.min(1, t / 2) - 0.012 * t;
    m.add(px - 0.025, py - 0.03, 0, px + 0.025, py + 0.03, 0.26, (p) => {
      const g = ctx(p), X = p.X(px, py), Y = p.Y(px, py, Math.max(0.012, pz)), u = 0.026 * p.B, a = t * 1.7;
      g.fillStyle = lampLit(p, 0.8)('#ffffff');
      g.beginPath(); g.moveTo(X + Math.cos(a) * u, Y + Math.sin(a) * u * 0.6); g.lineTo(X + Math.cos(a + 1.3) * u, Y + Math.sin(a + 1.3) * u * 0.6); g.lineTo(X - Math.cos(a) * u, Y - Math.sin(a) * u * 0.6); g.lineTo(X - Math.cos(a + 1.3) * u, Y - Math.sin(a + 1.3) * u * 0.6); g.closePath(); g.fill();
    });
  }
  m.add(x - 0.06, y - 0.03, 0, x + 0.06, y + 0.03, 0.26, (p) => {
    const g = ctx(p), ink = lampLit(p, 0.75), H = 0.215 * p.zk, s = p.X(x + 1, y) >= p.X(x, y) ? 1 : -1, X = p.X(x, y), Y = p.Y(x, y, 0) - (beat % 2 ? 0 : H * 0.05), up = beat % 2;
    const limb = (pts: readonly number[], hex: string, w: number) => { g.strokeStyle = ink(hex); g.lineWidth = Math.max(1, H * w); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(X + s * pts[i] * H, Y - pts[i + 1] * H); g.stroke(); g.lineCap = 'butt'; };
    if (!p.night) { g.fillStyle = 'rgba(18,28,39,0.25)'; g.beginPath(); g.ellipse(X, p.Y(x, y, 0), H * 0.32, H * 0.1, 0, 0, TAU); g.fill(); }
    limb(up ? [-0.02, 0.42, -0.2, 0.26, -0.46, 0.3] : [-0.02, 0.42, 0.02, 0.2, -0.2, 0.02], '#39415a', 0.12);
    limb(up ? [-0.02, 0.42, 0.24, 0.34, 0.2, 0.04] : [-0.02, 0.42, 0.28, 0.46, 0.34, 0.2], '#2c3348', 0.12);
    limb([0.08, 0.72, -0.16, 0.62, -0.32, 0.74], '#d9dde2', 0.09);
    g.fillStyle = ink('#8a5a34'); g.beginPath(); g.moveTo(X - s * H * 0.28, Y - H * 0.74); g.lineTo(X - s * H * 0.58, Y - H * 0.84); g.lineTo(X - s * H * 0.64, Y - H * 0.62); g.lineTo(X - s * H * 0.34, Y - H * 0.52); g.closePath(); g.fill();
    g.fillStyle = ink('#f6f7f8'); g.beginPath(); g.moveTo(X - s * H * 0.12, Y - H * 0.4); g.lineTo(X + s * H * 0.12, Y - H * 0.38); g.lineTo(X + s * H * 0.26, Y - H * 0.76); g.lineTo(X - s * H * 0.02, Y - H * 0.78); g.closePath(); g.fill();
    limb([0.2, 0.72, 0.42, 0.68, 0.6, 0.82], '#f6f7f8', 0.09);
    // The tie streams over the shoulder.
    limb([0.18, 0.76, -0.06, 0.88, -0.22, up ? 0.84 : 0.94], '#e5262c', 0.085);
    g.fillStyle = ink('#e8b48c'); g.beginPath(); g.arc(X + s * H * 0.24, Y - H * 0.88, H * 0.125, 0, TAU); g.fill();
    g.fillStyle = ink('#4a2f1e'); g.beginPath(); g.arc(X + s * H * 0.22, Y - H * 0.91, H * 0.125, Math.PI, TAU); g.fill();
  });
}

// ---- The streamlined station ----

const CREAM = '#f7ecd3', FLAME = '#e4572a', COCOA = '#6f3a30', AQUA = '#54e0dc';

// Look 0: a waiting hall like a ship, its round bow to the street under a deep eyebrow of a canopy,
// and a tall fin with a clock.
function streamline(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const x = 0.1, y = 0.08, w = 0.72, d = 1.32, on = (p: Painter) => staffLit(p) && !st.closed;
  const hall = roundRect(x, y, w, d, [0.1, 0.1, w / 2, w / 2]), eaves = roundRect(0.03, 0.02, 1.03, 1.47, [0.14, 0.14, 0.46, 0.44]), deck = roundRect(0.2, 0.28, 0.52, 1.0, [0.08, 0.08, 0.26, 0.26]);
  m.add(x, y, 0, x + w, y + d, 0.3, (p) => wallRound(p, hall, 0, 0.3, CREAM, (strip, f, _x, my, k) => {
    strip(-0.01, 1.01, 0, 0.055, p.col(COCOA, f));
    if (my > y + d - 0.035) {
      strip(0, 1, 0, 0.258, p.col(FLAME, f));
      strip(0.09, 0.91, 0.01, 0.246, st.closed ? p.col('#9b8f78', f) : on(p) ? p.lit('#fff2cf') : p.col('#93c4cf', f));
      strip(0.46, 0.54, 0.1, 0.15, p.col('#f7ecd3', f));
    } else if (my < y + 0.02) strip(0.14, 0.86, 0.17, 0.24, on(p) ? p.lit('#ffdd92') : p.col('#7fa3ac', f));
    else {
      strip(-0.01, 1.01, 0.086, 0.25, p.col('#3a4246', f));
      if (st.closed) { strip(0.03, 0.97, 0.09, 0.246, p.col('#d3c6a4', f)); for (let z = 0.108; z < 0.24; z += 0.022) strip(0.03, 0.97, z, z + 0.005, p.col('#a8997a', f)); }
      else {
        strip(0.04, 0.96, 0.093, 0.243, on(p) ? p.lit(k % 4 ? '#ffdc8e' : '#ffebbd') : p.col('#8cbdc8', f * (0.95 + 0.06 * (k % 3))));
        if (hash01(k, 5, 3) < (st.busy ? 0.85 : 0.5)) { const ink = on(p) ? '#8a4b2e' : p.col('#4f7079', f); strip(0.34, 0.66, 0.093, 0.15, ink); strip(0.4, 0.6, 0.152, 0.178, ink); }
      }
    }
    strip(-0.01, 1.01, 0.268, 0.284, p.col(FLAME, f));
  }));
  // The eyebrow, deepest over the platform, with a tube of light under its edge.
  m.add(0.03, 0.02, 0.3, 1.06, 1.49, 0.334, (p) => wallRound(p, eaves, 0.3, 0.334, FLAME, (strip) => {
    if (on(p)) { strip(-0.02, 1.02, 0.282, 0.35, veil('#ff8a5a', 0.3)); strip(-0.02, 1.02, 0.294, 0.338, veil('#ff8a5a', 0.4)); strip(-0.02, 1.02, 0.305, 0.327, p.lit('#ffd9c2')); }
  }, '#fbf4e2'));
  for (const py of [0.2, 0.68, 1.16]) m.add(1.0, py - 0.012, 0, 1.024, py + 0.012, 0.3, (p) => p.cylinder(1.012, py, 0, 0.3, 0.01, '#f4eee0', false));
  m.add(x, y, 0.334, x + w, y + d, 0.42, (p) => wallRound(p, hall, 0.334, 0.42, CREAM, (strip, f) => { strip(-0.01, 1.01, 0.395, 0.42, p.col('#fffaf0', f)); strip(-0.01, 1.01, 0.366, 0.378, p.col(FLAME, f)); }, '#e8dec7'));
  m.add(0.2, 0.28, 0.42, 0.72, 1.28, 0.585, (p) => wallRound(p, deck, 0.42, 0.585, CREAM, (strip, f, _x, _y, k) => {
    strip(-0.01, 1.01, 0.452, 0.53, p.col('#3a4246', f)); strip(0.04, 0.96, 0.458, 0.524, on(p) ? p.lit(k % 3 ? '#ffdc8e' : '#ffebbd') : p.col('#8cbdc8', f));
    strip(-0.01, 1.01, 0.553, 0.565, p.col(FLAME, f));
  }, '#efe6d0'));
  m.mark(x, y, w, 0.98, 0.42); m.mark(x + 0.1, 1.06, w - 0.2, 0.3, 0.42); m.mark(0.2, 0.28, 0.52, 0.94, 0.585);
  hvac(m, 0.26, 0.34, 0.585, 0.16, 0.12); hvac(m, 0.5, 0.36, 0.585, 0.14, 0.1);
  // The fin, its sweep running back along the roof.
  const x0 = 0.432, x1 = 0.488, tip = 1.27, sweep = (z: number) => tip - 0.68 * (1 - Math.pow((z - 0.585) / 0.4, 1 / 1.7));
  m.box(x0, 1.282, 0.42, x1 - x0, 0.068, 0.165, FLAME, { faces: allSides((p, s) => { const [pl, lo, hi] = span(s, x0, 1.282, x1 - x0, 0.068); p.wall(s, pl, lo, hi, 0.42, 0.585, p.col(FLAME, p.shadeOf(s) * 1.06)); }) });
  const cut: number[] = [1.35, 0.585];
  for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; cut.push(tip + Math.cos(a) * 0.08, 0.905 + Math.sin(a) * 0.08); }
  for (let k = 1; k <= 10; k++) cut.push(tip - 0.68 * k / 10, 0.585 + 0.4 * Math.pow(1 - k / 10, 1.7));
  m.add(x0 - 0.01, 0.58, 0.585, x1 + 0.01, 1.36, 1.0, (p) => {
    blade(p, x0, x1, cut, on(p) ? p.lit(FLAME, 0.86) : FLAME, on(p) ? p.lit('#ffd2a6', 0.8) : '#fff0dc');
    const s: Side = p.visible('e') ? 'e' : 'w', pl = s === 'e' ? x1 : x0;
    [0.655, 0.7, 0.745].forEach((z, k) => neon(p, s, pl, [1.335, z, sweep(z + 0.02) + 0.03, z], AQUA, { on: !st.closed && blink(turn, 0.75, k * 0.25), w: 0.013 }));
    neon(p, s, pl, cut.slice(0, 26), '#ffb37a', { on: !st.closed, w: 0.011 });
    clockFace(p, s, pl, 1.262, 0.868, 0.068, CREAM, on(p), turn);
    if (on(p)) glowAt(p, 0.46, 1.2, 0.8, 0.4, '#ff8a5a', 0.3);
  });
  m.mark(x0, 1.12, x1 - x0, 0.23, 0.97); m.mark(x0, 0.86, x1 - x0, 0.26, 0.75);
  planter(m, 0.06, 1.41, 0.17, 0.06, '#ef5a86', '#a89f8e'); planter(m, 0.69, 1.41, 0.17, 0.06, '#ef5a86', '#a89f8e');
}

// ---- The station under the trees ----

const TIMBER = '#c78b49';

// Look 1: a thin white roof rolling over three timber trees, round skylights in it, with a glass
// waiting hall behind.
function grove(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const on = (p: Painter) => staffLit(p) && !st.closed, X0 = 0.05, X1 = 1.95, YC = 0.72, trunks = [0.35, 1, 1.65];
  const top = (x: number) => 0.85 + 0.045 * Math.cos((x - 0.35) / 0.65 * TAU), half = (x: number) => 0.3 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, Math.abs(x - 1) - 0.75) / 0.2, 2)));
  m.solid(0.16, 0.08, 0, 1.22, 0.34, 0.4, '#f3efe5', { top: '#93c26c', faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, 0.16, 0.08, 1.22, 0.34), f = p.shadeOf(s), n = Math.round((hi - lo) / 0.102), w = (hi - lo) / n;
    if (s === 'n') {
      p.wall(s, pl, lo, hi, 0, 0.35, p.col(TIMBER, f));
      for (let u = lo + 0.02; u < hi - 0.01; u += 0.034) p.wall(s, pl, u, u + 0.008, 0, 0.35, p.col('#9a6630', f));
      for (let k = 0; k < 4; k++) p.wall(s, pl, lo + 0.1 + k * 0.29, lo + 0.26 + k * 0.29, 0.14, 0.28, st.closed ? p.col('#5f6468', f) : on(p) ? p.lit('#ffe2a0') : p.col('#8fb6c6', f));
      return;
    }
    for (let k = 0; k < n; k++) {
      const a = lo + k * w + 0.005, b = a + w - 0.01;
      p.wall(s, pl, a, b, 0.015, 0.34, st.closed ? p.col('#aeb1ae', f) : on(p) ? p.lit(k % 3 ? '#ffe0a0' : '#fff0c9') : p.col('#93c0cf', f * (0.95 + 0.07 * (k % 2))));
      if (st.closed) for (let z = 0.04; z < 0.33; z += 0.03) p.wall(s, pl, a, b, z, z + 0.005, p.col('#8b8f8d', f));
      else if (hash01(k, 3, 8) < (st.busy ? 0.8 : 0.4)) { const ink = on(p) ? '#8a5230' : p.col('#53727d', f), u = (a + b) / 2; p.wall(s, pl, u - 0.02, u + 0.02, 0.015, 0.13, ink); p.wall(s, pl, u - 0.012, u + 0.012, 0.135, 0.165, ink); }
    }
  }) });
  for (const tx of trunks) {
    m.add(tx - 0.034, YC - 0.034, 0, tx + 0.034, YC + 0.034, 0.32, (p) => {
      const g = ctx(p), X = p.X(tx, YC), Y0 = p.Y(tx, YC, 0), Y1 = p.Y(tx, YC, 0.325), r = 0.03 * p.S, grad = g.createLinearGradient(X - r, 0, X + r, 0), c = (f: number) => on(p) ? p.lit(mix(TIMBER, '#ffcf80', 0.3), f * 0.95) : p.col(TIMBER, f);
      grad.addColorStop(0, c(1.12)); grad.addColorStop(1, c(0.7));
      p.disc(tx, YC, 0.002, 0.046, p.col('#a8a399'));
      g.fillStyle = grad; g.beginPath(); g.moveTo(X - r * 1.15, Y0); g.lineTo(X - r * 0.75, Y1); g.lineTo(X + r * 0.75, Y1); g.lineTo(X + r * 1.15, Y0); g.ellipse(X, Y0, r * 1.15, r * 0.55, 0, 0, Math.PI); g.closePath(); g.fill();
    });
    m.add(tx - 0.25, YC - 0.245, 0.32, tx + 0.25, YC + 0.245, 0.765, (p) => {
      const g = ctx(p), limbs = Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) / 8 * TAU; return [Math.cos(a), Math.sin(a)] as const; }).sort((a, b) => depth(p, a[0], a[1]) - depth(p, b[0], b[1]));
      g.lineCap = 'round';
      limbs.forEach(([cx, cy], i) => {
        const q = [[0, 0.31], [0.02, 0.48], [0.1, 0.62]].map(([r, z]) => [p.X(tx + cx * r, YC + cy * r), p.Y(tx + cx * r, YC + cy * r, z)]), ex = tx + cx * 0.23, ey = YC + cy * 0.23, E = [p.X(ex, ey), p.Y(ex, ey, top(ex) - 0.035)];
        g.strokeStyle = on(p) ? p.lit(mix(TIMBER, '#ffd890', 0.45), 0.8 + 0.03 * i) : p.col(TIMBER, 0.68 + 0.05 * i);
        g.lineWidth = Math.max(1, p.B * 0.017); g.beginPath(); g.moveTo(q[0][0], q[0][1]); g.bezierCurveTo(q[1][0], q[1][1], q[2][0], q[2][1], E[0], E[1]); g.stroke();
      });
      g.lineCap = 'butt';
      if (on(p)) glowAt(p, tx, YC, 0.6, 0.3, '#ffd48a', 0.34);
    });
  }
  m.add(X0, YC - 0.3, 0.765, X1, YC + 0.3, 0.9, (p) => {
    const N = 48, xs = Array.from({ length: N + 1 }, (_, k) => X0 + (X1 - X0) * k / N), lamp = on(p);
    // The rim: a white edge over a timber one.
    const rim = [...xs.map((x) => [x, YC - half(x)]), ...xs.slice().reverse().map((x) => [x, YC + half(x)])];
    rim.forEach(([ax, ay], k) => {
      const [bx, by] = rim[(k + 1) % rim.length], f = faceShade(p, by - ay, ax - bx);
      if (f === null) return;
      const band = (d0: number, d1: number, fill: string) => p.poly([ax, ay, top(ax) - d0, bx, by, top(bx) - d0, bx, by, top(bx) - d1, ax, ay, top(ax) - d1], fill);
      band(0.036, 0.012, lamp ? p.lit('#ffcf86') : p.col(TIMBER, f * 1.05)); band(0.014, -0.001, p.col('#ffffff', f * 1.04));
    });
    for (let k = 0; k < N; k++) {
      const a = xs[k], b = xs[k + 1], slope = (top(b) - top(a)) / (b - a), lean = p.A(-slope, 0) - p.A(0, 0), left = p.Bv(-slope, 0) - p.Bv(0, 0);
      p.poly([a - 0.002, YC - half(a), top(a), b, YC - half(b), top(b), b, YC + half(b), top(b), a - 0.002, YC + half(a), top(a)], p.col('#f6f7f4', 1 + 0.16 * left - 0.3 * lean));
    }
    for (let k = 1; k < 19; k++) { const x = X0 + 0.1 * k; p.line(x, YC - half(x), top(x) + 0.001, x, YC + half(x), top(x) + 0.001, p.rgba('#aeb8bb', 0.4), Math.max(0.5, p.B * 0.004)); }
    // A round skylight over every tree.
    for (const tx of trunks) {
      const ring = (r: number) => Array.from({ length: 24 }, (_, k) => { const a = k / 24 * TAU, x = tx + Math.cos(a) * r; return [x, YC + Math.sin(a) * r, top(x) + 0.002]; });
      if (lamp) glowAt(p, tx, YC, 0.9, 0.34, '#ffdc98', 0.35);
      p.poly(ring(0.185).flat(), p.col('#ffffff', 1.02));
      p.poly(ring(0.165).flat(), lamp ? p.lit('#ffe6ae') : p.col('#8fcbdc'));
      const pts = ring(0.165), lw = Math.max(0.7, p.B * 0.008);
      for (let k = 0; k < 24; k += 3) p.line(tx, YC, top(tx) + 0.003, pts[k][0], pts[k][1], pts[k][2], lamp ? p.lit('#e0b064') : p.col('#f4fafb'), lw);
      if (!lamp) p.poly([...pts.slice(12, 19).flat(), tx, YC, top(tx) + 0.002], p.rgba('#ffffff', 0.35));
    }
  });
  m.mark(0.1, YC - 0.24, 1.8, 0.48, 0.87);
  // A station clock hung from the roof.
  m.add(0.61, 0.918, 0.53, 0.74, 0.942, 0.765, (p) => {
    p.line(0.675, 0.93, 0.69, 0.675, 0.93, 0.79, p.col('#4a5058'), Math.max(1, p.B * 0.012));
    for (const s of ['s', 'n'] as const) clockFace(p, s, 0.93, 0.675, 0.625, 0.066, '#4a5058', on(p), turn);
  });
  m.pool(0.7, 0.62, 0.7, 0.34, true); m.pool(1.4, 0.62, 0.6, 0.34, true);
  tree(m, 1.55, 0.2, 1, 0.78, 21); tree(m, 1.83, 0.26, 3, 0.72, 9); planter(m, 1.62, 0.33, 0.2, 0.06, '#ef6a2c', '#c9c3b4');
}

function traveler(m: DistrictModel, x: number, y: number, k: number, o: Folk = {}): void {
  put(m, x, y, k, { lamp: 0.55, ...o }, (p, b) => { const g = ctx(p); g.fillStyle = b.ink(CASES[k % 6]); g.fillRect(b.X - b.s * b.H * 0.34 - b.H * 0.09, b.Y - b.H * 0.3, b.H * 0.2, b.H * 0.3); });
}

function coachStation(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, old = v === 0, touring = scene === 1 && !st.closed, side = old ? 'right' as const : 'left' as const;
  const stands: [number, number, number][] = old ? [[1.46, 0.4, 0.35], [1.46, 0.84, 0.35], [1.46, 1.28, 0.35]] : [[0.42, 1.17, 1.13], [0.84, 1.17, 1.13], [1.26, 1.17, 1.13], [1.68, 1.17, 1.13]], last = stands.length - 1;
  lot(m, '#737981', (p) => {
    if (old) { p.flat(0.03, 0.03, 0.004, 1.03, 1.52, p.col('#dcd2be')); p.flat(1.05, 0.03, 0.0046, 0.014, 1.5, p.col('#f2b53a')); }
    else { p.flat(0.03, 0.03, 0.004, 1.94, 0.735, p.col('#e0dcd1')); p.flat(1.42, 0.05, 0.0045, 0.53, 0.35, p.col(C.lawn)); p.flat(0.03, 0.752, 0.0046, 1.94, 0.014, p.col('#f2b53a')); }
    streetFront(p, old ? '#dcd2be' : '#e0dcd1');
    const pitch = old ? 0.207 : 0.19;
    for (let i = 0; i <= last + 1; i++) {
      const [x, y, a] = stands[Math.min(i, last)], f = turned(x, y, a), e = i > last ? pitch : -pitch;
      const [ax, ay] = f.at(-0.34, e), [bx, by] = f.at(0.32, e);
      if (Math.min(ax, bx) > 0.04 && Math.max(ax, bx) < 1.96) lines(p, [ax, ay, bx, by], 0.005, '#eef0ee', 0.012);
    }
  });
  if (old) streamline(m, st, now); else grove(m, st, now);
  lampPost(m, 0.06, 1.93, 0.4, true); lampPost(m, 1.65, 1.6, 0.4, true);
  m.pool(old ? 0.9 : 1, old ? 1.0 : 1.1, 0.8, 0.3, true); m.pool(old ? 0.48 : 0.85, 1.6, 0.6, 0.34, true);
  trashCan(m, 0.84, 1.925);
  if (st.closed) {
    // One bag that nobody came back for.
    const [x, y] = old ? [0.95, 0.96] : [1.2, 0.62];
    m.add(x - 0.03, y - 0.02, 0, x + 0.03, y + 0.02, 0.1, (p) => suitcase(p, x, y, '#d64545', 1.15));
    return;
  }
  // Round the gags the station is quiet: no one stands near the tour or in the runner's way.
  const waits = st.event ? [3, 4, 3, 3] : st.busy ? [7, 7, 7, 7] : touring ? [2, 0, 0, 0] : old ? [2, 0, 3] : [2, 0, 3, 1], leaving = old ? HERITAGE : MODERN[3];
  bays(m, old ? [1.075, 0.14, 1.93, 1.56] : [0.12, 0.775, 1.978, 1.565], stands.map(([x, y, a], i): Bay => ({
    x, y, a, line: st.event && i === last ? 0 : waits[i], loading: i === 1 && !st.busy,
    livery: st.event && i === last ? null : touring && i === 1 ? { body: '#f4b81f', upper: old ? '#fff6dc' : '#f4b81f', belt: '#ffffff', roof: '#ffe48f', old } : old ? HERITAGE : MODERN[i],
  })), side, turn);
  for (const [x, y, k] of old ? [[0.93, 0.44, 3], [0.95, 0.56, 7], [0.92, 1.28, 14]] : [[0.5, 0.56, 3], [0.6, 0.64, 7], [1.24, 0.55, 14], [1.42, 0.63, 19]]) traveler(m, x, y, k);
  if (st.busy) for (const [x, y, k] of old ? [[0.97, 0.82, 21], [0.9, 0.96, 25], [0.95, 0.3, 29], [0.98, 1.36, 34]] : [[0.18, 0.58, 21], [0.84, 0.54, 25], [1.12, 0.65, 29], [1.82, 0.6, 34]]) traveler(m, x, y, k);
  const chase: [number, number] = [0.94, 1.775];
  if (st.event) {
    m.add(1.13, 1.655, 0, 1.95, 1.9, 0.32, (p) => drawCoach(p, turned(1.54, 1.777, -0.03), leaving, { beams: true, side }));
    m.shade(1.2, 1.68, 0.68, 0.2, 0.26);
    m.add(1.02, 1.72, 0, 1.12, 1.88, 0.2, (p) => { for (let k = 0; k < 3; k++) p.disc(1.1 - 0.024 * (k + turn), 1.84, 0.05 + 0.022 * (k + turn), 0.018 + 0.007 * (k + turn), p.rgba('#d6d9dc', 0.75 - 0.2 * (k + turn))); });
    lateRunner(m, chase[0], chase[1], turn);
  } else if (!touring) { taxi(m, 0.26, 1.77); if (st.busy) taxi(m, 0.84, 1.77); }
  if (touring) tour(m, 1.6, st.event ? chase : [0.84, 1.925], [0.075, 1.6], turn);
  else if (!st.event) for (const [x, k] of st.busy ? [[0.4, 41], [0.56, 44], [0.74, 47], [0.95, 52]] : [[0.46, 41], [0.98, 52]]) traveler(m, x, 1.6, k, { stride: (Math.round(turn * 4) + k) % 2 ? 0.9 : 0.35 });
}

export const COACH_STATION = defineDistrict({
  key: 'coach_station', name: 'Coach Station', family: 'services', size: 2, height: 1, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['Coaches in, a driver loading bags', 'A line at every bay', 'Bays empty, shutters down, one bag left behind', 'A coach pulls out with one commuter running after it'],
  front: 'The entrance, the walk and the lane the coaches leave by face +y.',
  lit: 'staff',
  build: coachStation,
});

// ---- Metro Station -----------------------------------------------------------------------------------

const IRON = '#2f9170', IRON_DARK = '#1f6a53', BUD = '#ff8a3c', WARM = '#ffdf9c';

// The way down: a rectangle open to the sky, its stairs falling toward +x or -y. Lane 0 is the
// escalator, on the side the default view sees whole, and lane 1 the broad stairs beside it.
interface Well { x: number; y: number; w: number; d: number; deep: number; n: number; down: 'e' | 'n' }
// Someone on the way: `at` steps from the top (below 0 on the paving before it), `s` across the lane.
interface Rider { lane: 0 | 1; at: number; s?: number; draw(p: Painter, x: number, y: number, z: number): void }
const LANES = [[0.02, 0.3], [0.37, 0.98]] as const, BETWEEN = 0.335;

// A point in the well: t from its top to its foot, s across it.
function inWell(q: Well, t: number, s: number): [number, number] {
  return q.down === 'e' ? [q.x + q.w * t, q.y + q.d * s] : [q.x + q.w * s, q.y + q.d * (1 - t)];
}

// Everything below the street, drawn in one part and cut off where the paving's near edges hide it:
// tiled walls, the lit platform at the foot, both flights and whoever is on them. `run` is how many
// steps the escalator has moved down.
function stairwell(p: Painter, q: Well, run: number, riders: readonly Rider[], shut: boolean): void {
  const g = ctx(p), r = p.vrect(q.x, q.y, q.w, q.d), up = 3 * p.B, on = staffLit(p) && !shut, step = q.deep / q.n;
  const at = (t: number, s: number, z: number): [number, number, number] => [...inWell(q, t, s), z];
  const tint = (hex: string, t: number, f: number) => shut || (p.night && !on) ? p.col(mix(hex, '#23262d', 0.35 + 0.6 * t), f)
    : on ? p.lit(mix(mix(hex, '#6b4a3c', 0.42), '#ffe9b4', 0.3 + 0.7 * t), 0.74 + 0.28 * f) : p.col(mix(hex, '#ffd183', 0.75 * t), f);
  const toward = depth(p, ...inWell(q, 1, 0.5)) > depth(p, ...inWell(q, 0, 0.5));
  const near = depth(p, ...inWell(q, 0.5, 1)) > depth(p, ...inWell(q, 0.5, 0)) ? 1 : 0;
  const place = (w: Rider, z: number) => { const [s0, s1] = LANES[w.lane]; w.draw(p, ...inWell(q, w.at / q.n, s0 + (s1 - s0) * (w.s ?? 0.5)), z); };
  const landing = () => {
    const far = (w: Rider) => { const [s0, s1] = LANES[w.lane]; return depth(p, ...inWell(q, w.at / q.n, s0 + (s1 - s0) * (w.s ?? 0.5))); };
    for (const w of riders.filter((o) => o.at < 0).sort((a, b) => far(a) - far(b))) place(w, 0);
  };
  if (toward) landing();
  g.save();
  g.beginPath();
  g.moveTo(p.sx(r.a0, r.b1), p.sy(r.a0, r.b1, 0)); g.lineTo(p.sx(r.a1, r.b1), p.sy(r.a1, r.b1, 0)); g.lineTo(p.sx(r.a1, r.b0), p.sy(r.a1, r.b0, 0));
  g.lineTo(p.sx(r.a1, r.b0), p.sy(r.a1, r.b0, 0) - up); g.lineTo(p.sx(r.a0, r.b1), p.sy(r.a0, r.b1, 0) - up); g.closePath(); g.clip();
  p.flat(q.x, q.y, 0.001, q.w, q.d, tint('#8d7f6a', 1, 0.8));
  // The two walls that run down beside the flights: pale tile with a green line along them.
  for (const [s, faces] of (q.down === 'e' ? [[0, 's'], [1, 'n']] : [[0, 'e'], [1, 'w']]) as [number, Side][]) {
    if (!p.visible(faces)) continue;
    const f = p.shadeOf(faces);
    for (let k = 0; k < q.n; k++) {
      const a = k / q.n, b = (k + 1) / q.n, za = -q.deep * a, zb = -q.deep * b;
      p.poly([...at(a, s, 0), ...at(b, s, 0), ...at(b, s, zb - step), ...at(a, s, za - step)], tint('#efe7d4', (a + b) / 2, f));
      p.poly([...at(a, s, Math.min(0, za + 0.075)), ...at(b, s, Math.min(0, zb + 0.075)), ...at(b, s, Math.min(-0.001, zb + 0.055)), ...at(a, s, Math.min(-0.001, za + 0.055))], tint('#3f9a7c', a, f));
    }
  }
  // The foot of the stairs: a bright passage under a lintel.
  const foot: Side = q.down === 'e' ? 'w' : 's';
  if (p.visible(foot)) {
    const f = p.shadeOf(foot);
    p.poly([...at(1, 0, 0), ...at(1, 1, 0), ...at(1, 1, -q.deep - step), ...at(1, 0, -q.deep - step)], tint('#efe7d4', 0.7, f));
    p.poly([...at(1, 0.05, -0.05), ...at(1, 0.95, -0.05), ...at(1, 0.95, -q.deep), ...at(1, 0.05, -q.deep)], shut || (p.night && !on) ? p.col('#17191d') : p.lit(WARM, on ? 1 : 0.96));
  }
  // A slope beside a flight: `z0` to `z1` above the nosings.
  const slope = (s: number, z0: number, z1: number, fill: string) => p.poly([...at(0, s, z0), ...at(1, s, z0 - q.deep), ...at(1, s, z1 - q.deep), ...at(0, s, z1)], fill);
  const flight = (lane: 0 | 1) => {
    const [s0, s1] = LANES[lane], moved = lane ? 0 : ((run % 1) + 1) % 1, side: Side = q.down === 'e' ? 'e' : 'n';
    const rail = (s: number) => {
      if (lane) return;
      slope(s, -0.02, 0.022, on ? veil('#fff0cf', 0.2) : p.rgba('#dfe9ec', 0.4));
      p.line(...at(-0.03, s, 0.026), ...at(1, s, 0.026 - q.deep), p.col(shut ? '#3a3d42' : '#24272c'), Math.max(0.9, p.B * 0.012));
    };
    rail(near ? s0 : s1);
    for (let i = 0; i <= q.n; i++) {
      const k = toward ? i - 1 : q.n - 1 - i, a = Math.max(0, (k + moved) / q.n), b = Math.min(1, (k + 1 + moved) / q.n), z = -step * (k + 1 + moved);
      if (b - a < 1e-6) continue;
      const tread = lane ? '#ded4c0' : '#7b828b', t = (a + b) / 2;
      p.poly([...at(a, s0, z), ...at(b, s0, z), ...at(b, s1, z), ...at(a, s1, z)], tint(tread, t, 1.02));
      if (toward && b < 1) p.poly([...at(b, s0, z), ...at(b, s1, z), ...at(b, s1, z - step), ...at(b, s0, z - step)], tint(lane ? '#c3b69c' : '#565c65', t, p.shadeOf(side)));
      if (b < 1) p.line(...at(b, s0 + 0.01, z + 0.001), ...at(b, s1 - 0.01, z + 0.001), lane ? tint('#f6efdf', t, 1) : shut ? p.col('#8a7a3a') : on ? p.lit('#ffcf4a') : p.col('#f2c230'), Math.max(0.7, p.B * 0.009));
      for (const w of riders.filter((o) => o.lane === lane && o.at >= 0 && o.at >= k + moved - 1e-6 && o.at < k + 1 + moved - 1e-6).sort((c, e) => ((c.s ?? 0.5) - (e.s ?? 0.5)) * (near ? 1 : -1))) place(w, z);
    }
    rail(near ? s1 : s0);
  };
  flight(near ? 0 : 1);
  slope(BETWEEN, -0.03, 0.03, tint('#cfc4ae', 0.4, near ? 0.9 : 0.8));
  p.line(...at(0, BETWEEN, 0.035), ...at(1, BETWEEN, 0.035 - q.deep), p.col('#c9a24d'), Math.max(0.8, p.B * 0.01));
  flight(near ? 1 : 0);
  g.restore();
  if (!toward) landing();
  if (on) glowAt(p, ...inWell(q, 0.6, 0.5), 0.02, 0.42, '#ffd98a', 0.4);
}

// A picture of a train's face on a round enamel plate: a wide windshield, two lamps, a rounded roof.
function trainSign(p: Painter, side: Side, plane: number, u: number, z: number, r: number, paper: string, ink: string, on: boolean): void {
  if (!p.visible(side)) return;
  const f = p.shadeOf(side) * 0.3 + 0.72, c = (hex: string) => on ? p.lit(hex) : p.col(hex, f), at = (pts: readonly number[]) => pts.map((q, i) => (i % 2 ? z : u) + q * r);
  wallDisc(p, side, plane, u, z, r, c(ink), 20);
  wallDisc(p, side, plane, u, z, r * 0.88, c(paper), 20);
  const top = side === 's' || side === 'e' ? 0.001 : -0.001;
  wallShape(p, side, plane + top, at([-0.5, -0.5, 0.5, -0.5, 0.54, 0.2, 0.34, 0.58, 0, 0.66, -0.34, 0.58, -0.54, 0.2]), c(ink));
  wallShape(p, side, plane + top * 2, at([-0.4, 0, 0.4, 0, 0.38, 0.24, 0.24, 0.42, -0.24, 0.42, -0.38, 0.24]), c(paper));
  for (const d of [-0.28, 0.28]) wallDisc(p, side, plane + top * 2, u + d * r, z - 0.26 * r, 0.13 * r, c('#ffd23f'), 8);
}

// A folding lattice gate pulled across the stairs.
function gate(p: Painter, side: 'w' | 's', plane: number, u0: number, u1: number, h: number): void {
  const n = 7, at = (k: number, z: number): [number, number, number] => { const u = u0 + (u1 - u0) * k / n; return side === 'w' ? [plane, u, z] : [u, plane, z]; };
  const lw = Math.max(0.8, p.B * 0.009), iron = p.col('#565d66');
  p.poly([...at(0, 0), ...at(n, 0), ...at(n, h), ...at(0, h)], p.rgba('#3a3f46', 0.25));
  for (let k = 0; k < n; k++) for (const z of [0.01, h / 2]) { p.line(...at(k, z), ...at(k + 1, z + h / 2 - 0.01), iron, lw); p.line(...at(k + 1, z), ...at(k, z + h / 2 - 0.01), iron, lw); }
  for (let k = 0; k <= n; k++) p.line(...at(k, 0), ...at(k, h), p.col(k === 0 || k === n ? '#3a3f46' : '#8b939d'), lw * (k === 0 || k === n ? 2 : 0.9));
  p.line(...at(0, h), ...at(n, h), p.col('#8b939d'), lw * 1.3);
  p.disc(...at(n / 2, h * 0.5), 0.014, p.col('#d9b04a'));
}

const COMMUTER: Folk = { shirt: '#34405a', legs: '#2b3040', brim: '#23262d', h: 0.19 };

// Who is on the stairs and in the line for them. `line` runs back from the head of the escalator, with
// `ahead` of them already on the paving before it.
function commuters(m: DistrictModel, q: Well, line: readonly number[], ahead: number, st: Stage, { turn, scene }: Showing): { riders: Rider[]; run: number } {
  const riders: Rider[] = [], birds = scene === 1, top = inWell(q, -2, 0.5), foot = inWell(q, 3, 0.2);
  const person = (lane: 0 | 1, at: number, k: number, o: Folk = {}, extra?: (p: Painter, b: Body) => void, s?: number) =>
    riders.push({ lane, at, s, draw: (p, x, y, z) => { const b = folk(p, x, y, z, k, { h: 0.19, face: top, lamp: 0.86, ...o }); extra?.(p, b); } });
  const bird = (at: number, k: number) => riders.push({ lane: 0, at, draw: (p, x, y, z) => pigeon(p, x, y, z, p.X(...foot) >= p.X(x, y) ? 1 : -1, Math.max(0, sway(turn, k)), 0.86) });
  if (st.closed) return { riders, run: 0 };
  const waiting = (all: readonly number[], gap: number) => {
    const kinds = all.slice(ahead);
    all.slice(0, ahead).forEach((kind, k) => { const at = -0.9 - k * 1.35; if (kind) bird(at, k + 9); else person(0, at, k * 7 + 33, { face: foot }); });
    let i = 0, left = 0;
    kinds.forEach((kind, k) => {
      let at = k * gap - left;
      for (; i + 3 < line.length; i += 2) {
        const len = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]);
        if (at <= len) break;
        left += len; at -= len;
      }
      if (i + 3 >= line.length) return;
      const len = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]), t = at / len;
      const x = line[i] + (line[i + 2] - line[i]) * t, y = line[i + 1] + (line[i + 3] - line[i + 1]) * t, face: [number, number] = [line[i] * 2 - line[i + 2], line[i + 1] * 2 - line[i + 3]];
      if (kind) m.add(x - 0.03, y - 0.03, 0, x + 0.03, y + 0.03, 0.16, (p) => pigeon(p, x, y, 0, p.X(...face) >= p.X(x, y) ? 1 : -1, Math.max(0, sway(turn, k + 3)), 0.68));
      else put(m, x, y, k * 7 + 40, { face, lamp: 0.64 });
    });
  };
  const climb = (at: number, s: number, k: number) => person(1, at, k, { stride: Math.round(turn * 4 + k) % 2 ? 0.9 : 0.35 }, undefined, s);
  if (st.event) {
    // Stopped. No one thinks of the stairs.
    for (let k = 0; k < q.n; k++) if (birds && k % 3 !== 1) bird(k + 0.5, k); else {
      person(0, k + 0.5, k * 5 + 21, { face: k % 3 === 1 ? top : foot }, (p, b) => { if (k % 3 === 1) arm(p, b, 0.24 + 0.08 * sway(turn, k), 1.14); else if (k % 3 === 2) arm(p, b, 0.24, 0.6); });
    }
    // Where the line starts on the landing it stays short, and so does its view of the empty stairs.
    waiting(birds ? [1, 0, 1, 1, 1, 0, 1, 1, 1, 1] : ahead ? [0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0, 0], birds ? 0.158 : 0.105);
    if (ahead) riders.push({ lane: 0, at: -0.85, s: 1.4, draw: (p, x, y) => mechanic(p, x, y, foot, turn) }, { lane: 0, at: -0.15, s: 1.3, draw: cone }, { lane: 0, at: -1.55, s: 1.35, draw: cone });
    return { riders, run: 0 };
  }
  if (birds) {
    for (let k = -1; k < q.n; k++) if (k + 0.5 + turn > 0) bird(k + 0.5 + turn, 0);
    climb(1.5, 0.75, 5); climb(3.5, 0.45, 9);
    if (st.busy) { climb(2.5, 0.85, 14); climb(0.5, 0.5, 18); }
    waiting([1, 0, 1, 1, 1, 0, 1, 1, 1, 1], 0.158);
    return { riders, run: turn };
  }
  const every = st.busy ? 1 : 2;
  for (let k = 0; k <= q.n; k += every) if (k + 0.5 - every * turn > 0) person(0, k + 0.5 - every * turn, 8, COMMUTER, (p, b) => {
    const g = ctx(p); g.fillStyle = p.col('#7a4a2c'); g.fillRect(b.X - b.s * b.H * 0.3, b.Y - b.H * 0.4, b.H * 0.2, b.H * 0.16);
  });
  if (st.busy) for (let k = 0; k < q.n; k++) for (const s of [0.18, 0.52, 0.84]) { if (hash01(k, Math.round(s * 10), 4) < 0.78) climb(k + 0.5, s + 0.06 * (k % 2), k * 11 + Math.round(s * 40)); }
  else { climb(1.5, 0.3, 17); climb(3.5, 0.7, 39); }
  return { riders, run: -every * turn };
}

// The mechanic, kneeling at the head of the stopped escalator with a wrench, and the cones round the job.
function mechanic(p: Painter, x: number, y: number, face: readonly [number, number], turn: number): void {
  const b = folk(p, x, y, 0, 3, { shirt: '#f08a2c', legs: '#f08a2c', hat: '#f4c542', seat: true, face, lamp: 0.8 }), g = ctx(p), lift = 0.3 + 0.08 * Math.sin(turn * TAU);
  arm(p, b, 0.34, lift);
  g.strokeStyle = b.ink('#c9ced4'); g.lineWidth = Math.max(0.9, b.H * 0.07);
  g.beginPath(); g.moveTo(b.X + b.s * b.H * 0.34, b.Y - b.H * lift); g.lineTo(b.X + b.s * b.H * 0.5, b.Y - b.H * (lift - 0.22)); g.stroke();
}
function cone(p: Painter, x: number, y: number): void {
  const g = ctx(p), ink = lampLit(p, 0.8), X = p.X(x, y), Y = p.Y(x, y, 0.006), R = 0.022 * p.S, T = 0.075 * p.zk;
  p.box(x - 0.022, y - 0.022, 0, 0.044, 0.044, 0.006, '#e2601a');
  g.fillStyle = ink('#f5721e'); g.beginPath(); g.moveTo(X - R, Y); g.lineTo(X - R * 0.2, Y - T); g.lineTo(X + R * 0.2, Y - T); g.lineTo(X + R, Y); g.closePath(); g.fill();
  g.fillStyle = ink('#ffffff'); g.beginPath(); g.moveTo(X - R * 0.72, Y - T * 0.36); g.lineTo(X - R * 0.5, Y - T * 0.6); g.lineTo(X + R * 0.5, Y - T * 0.6); g.lineTo(X + R * 0.72, Y - T * 0.36); g.closePath(); g.fill();
}

// Open ironwork beside the stairs: a stone curb, posts, a rail and a shield in every bay.
function ironRail(m: DistrictModel, side: Side, plane: number, u0: number, u1: number, bays: number): void {
  const t = 0.026, alongX = side === 'n' || side === 's', out = side === 'n' || side === 'w' ? -t : 0;
  const [x, y, w, d] = alongX ? [u0, plane + out, u1 - u0, t] : [plane + out, u0, t, u1 - u0], h = 0.115;
  m.add(x, y, 0, x + w, y + d, h + 0.02, (p) => {
    p.box(x, y, 0, w, d, 0.022, '#d9d0bd');
    const at = (u: number, z: number): [number, number, number] => alongX ? [u, y + t / 2, z] : [x + t / 2, u, z], lw = Math.max(0.8, p.B * 0.011), iron = p.col(IRON);
    for (let k = 0; k <= bays; k++) { const u = u0 + 0.012 + (u1 - u0 - 0.024) * k / bays; p.line(...at(u, 0.02), ...at(u, h), p.col(IRON_DARK), lw * 1.25); p.disc(...at(u, h + 0.008), 0.011, iron); }
    for (let k = 0; k < bays; k++) {
      const a = u0 + 0.012 + (u1 - u0 - 0.024) * (k + 0.5) / bays, r = (u1 - u0) / bays * 0.24, pts: number[] = [];
      for (const [du, z] of [[-0.6, 0.096], [0, 0.087], [0.6, 0.096], [1, 0.082], [0.72, 0.056], [0, 0.036], [-0.72, 0.056], [-1, 0.082]]) pts.push(...at(a + du * r, z));
      p.poly(pts, p.rgba(IRON, 0.4));
      p.strokePoly(pts, iron, lw * 0.8, true);
      if (p.B >= 90) for (const e of [-1, 1]) p.line(...at(a + e * r, 0.07), ...at(a + e * r * 1.9, 0.04), iron, lw * 0.7);
    }
    p.line(...at(u0, h), ...at(u1, h), iron, lw * 1.5);
  });
}

// Look 0: ironwork and a fan of glass.
function ironwork(m: DistrictModel, st: Stage, now: Showing): void {
  const q: Well = { x: 0.27, y: 0.11, w: 0.6, d: 0.62, deep: 0.25, n: 5, down: 'e' }, mid = q.y + q.d / 2;
  lot(m, '#d8cfbd', (p) => {
    p.flat(0.03, 0.03, 0.004, 0.94, 0.94, p.col('#cbc1ad'));
    p.flat(0.06, 0.06, 0.005, 0.88, 0.88, p.col('#dcd3c2'));
    const seg: number[] = [];
    for (let k = 1; k < 6; k++) seg.push(0.06 + k * 0.147, 0.06, 0.06 + k * 0.147, 0.94, 0.06, 0.06 + k * 0.147, 0.94, 0.06 + k * 0.147);
    lines(p, seg, 0.006, '#cdc3b0', 0.006);
  });
  const { riders, run } = commuters(m, q, [0.2, 0.212, 0.1, 0.212, 0.1, 0.875, 0.95, 0.875], 0, st, now);
  m.add(q.x, q.y, 0, q.x + q.w, q.y + q.d, 0.22, (p) => stairwell(p, q, run, riders, st.closed));
  m.mark(q.x - 0.05, q.y - 0.05, q.w + 0.1, q.d + 0.1, 0.12);
  ironRail(m, 'n', q.y, q.x - 0.02, q.x + q.w + 0.03, 4);
  ironRail(m, 's', q.y + q.d, q.x - 0.02, q.x + q.w + 0.03, 4);
  ironRail(m, 'e', q.x + q.w, q.y, q.y + q.d, 4);
  // Two stems at the head of the stairs and one at the foot carry the fan.
  const stems = [q.y - 0.05, q.y + q.d + 0.05], head = q.x - 0.045, tail = q.x + q.w + 0.055;
  for (const y of stems) m.add(head - 0.022, y - 0.022, 0, head + 0.022, y + 0.022, 0.3, (p) => {
    p.cylinder(head, y, 0, 0.05, 0.022, IRON_DARK); p.cylinder(head, y, 0.05, 0.3, 0.011, IRON, false);
    p.disc(head, y, 0.13, 0.017, p.col(IRON)); p.disc(head, y, 0.24, 0.016, p.col(IRON));
  });
  m.add(tail - 0.02, mid - 0.02, 0, tail + 0.02, mid + 0.02, 0.3, (p) => { p.cylinder(tail, mid, 0, 0.05, 0.022, IRON_DARK); p.cylinder(tail, mid, 0.05, 0.3, 0.013, IRON, false); });
  if (st.closed) m.add(q.x - 0.024, q.y + 0.005, 0, q.x, q.y + q.d - 0.005, 0.2, (p) => gate(p, 'w', q.x - 0.012, q.y + 0.005, q.y + q.d - 0.005, 0.18));
  m.add(0.03, 0.02, 0.3, 0.97, 0.88, 0.72, (p) => fan(p, tail, mid, head, stems, st.closed));
  m.mark(0.2, 0.12, 0.62, 0.6, 0.55);
  m.pool(0.5, 0.45, 0.66, 0.36, true);
  m.pool(0.1, 0.06, 0.3, 0.3, true); m.pool(0.1, 0.8, 0.34, 0.34, true);
  if (!st.closed && !st.event && now.scene === 0) flowers(m, 0.6, 0.775, now.turn);
}

// Buckets of cut flowers on two steps by the railing, and the person who sells them.
function flowers(m: DistrictModel, x: number, y: number, turn: number): void {
  m.add(x, y, 0, x + 0.27, y + 0.075, 0.13, (p) => {
    p.box(x, y, 0, 0.27, 0.035, 0.05, '#8a6a4a', { top: '#a3805a' }); p.box(x, y + 0.035, 0, 0.27, 0.04, 0.022, '#8a6a4a', { top: '#a3805a' });
    const tall = depth(p, x, y) < depth(p, x, y + 1), rows = [[0.017, 0.05, 0], [0.055, 0.022, 1]];
    for (const [dy, z, r] of tall ? rows : rows.slice().reverse()) for (let k = 0; k < 4; k++) {
      const a = x + 0.036 + k * 0.066, b = y + dy, hue = [['#f2c230', '#ef5a86', '#f7f3ea', '#e5484d'], ['#e98ad0', '#f58a3c', '#9a6fd0', '#f2c230']][r][k];
      p.cylinder(a, b, z, z + 0.03, 0.018, '#b8c0c6');
      p.blob(a, b, z + 0.043, 0.026, '#4f9a45');
      for (const [u, v] of [[-0.013, 0.008], [0.014, 0.004], [0.001, -0.012], [0, 0.014]]) p.disc(a + u, b + v, z + 0.062 + v * 0.3, 0.0125, p.col(hue, 1.02));
    }
  });
  put(m, x - 0.045, y + 0.05, 61, { shirt: '#f7f3ea', legs: '#3f6b4f', brim: '#d9b96b', face: [x + 1, y] }, (p, b) => {
    arm(p, b, 0.36, 0.52 + 0.05 * sway(turn, 2));
    const g = ctx(p); g.fillStyle = p.col('#ef5a86'); g.beginPath(); g.arc(b.X + b.s * b.H * 0.4, b.Y - b.H * (0.62 + 0.05 * sway(turn, 2)), b.H * 0.1, 0, TAU); g.fill();
  });
}

// The fan: seven panes of pale glass spreading up from the foot of the stairs to a scalloped rim over
// their head, the stems branching to hold it, the enamel sign and the two lamps.
function fan(p: Painter, ax: number, ay: number, head: number, stems: readonly number[], shut: boolean): void {
  const n = 7, R = 0.735, spread = 0.565, on = staffLit(p) && !shut, lw = Math.max(1, p.B * 0.013), iron = on ? p.lit('#2a7a60', 0.86) : p.col(IRON);
  const at = (j: number, r: number): [number, number, number] => { const a = (j / n * 2 - 1) * spread; return [ax - Math.cos(a) * R * r, ay + Math.sin(a) * R * r, 0.41 + 0.215 * Math.pow(r, 1.35)]; };
  const curve = (pts: readonly (readonly [number, number, number])[], c: string, w: number) => {
    const g = ctx(p), P = pts.map(([x, y, z]) => [p.X(x, y), p.Y(x, y, z)]);
    g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(P[0][0], P[0][1]); g.bezierCurveTo(P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1]); g.stroke(); g.lineCap = 'butt';
  };
  const lamps = () => stems.forEach((y, i) => {
    const out = i ? 1 : -1, tip: [number, number, number] = [head - 0.115, y + out * 0.035, 0.5];
    curve([[head, y, 0.3], [head + 0.01, y, 0.56], [head - 0.05, y + out * 0.02, 0.66], [head - 0.115, y + out * 0.035, 0.545]], iron, lw * 1.5);
    const g = ctx(p), X = p.X(tip[0], tip[1]), Y = p.Y(...tip), u = 0.03 * p.B;
    if (on) glowAt(p, tip[0], tip[1], tip[2], 0.2, BUD, 0.6);
    g.fillStyle = on ? p.lit('#ffb163') : p.col(BUD); g.beginPath(); g.moveTo(X, Y - u * 1.1); g.bezierCurveTo(X + u, Y - u * 0.6, X + u * 0.75, Y + u * 0.8, X, Y + u * 1.05); g.bezierCurveTo(X - u * 0.75, Y + u * 0.8, X - u, Y - u * 0.6, X, Y - u * 1.1); g.fill();
    if (on) { g.fillStyle = p.lit('#fff0cf'); g.beginPath(); g.ellipse(X, Y + u * 0.15, u * 0.34, u * 0.5, 0, 0, TAU); g.fill(); }
    g.fillStyle = iron; g.beginPath(); g.moveTo(X - u * 0.62, Y - u * 0.42); g.quadraticCurveTo(X, Y - u * 1.6, X + u * 0.62, Y - u * 0.42); g.quadraticCurveTo(X, Y - u * 0.75, X - u * 0.62, Y - u * 0.42); g.fill();
  });
  const sign = () => {
    // A cream enamel panel hung between the stems, with a train on both faces.
    const y0 = ay - 0.12, w = 0.24, z0 = 0.33;
    for (const y of [y0 + 0.02, y0 + w - 0.02]) p.line(head, y, z0 + 0.11, head + 0.02, y, 0.6, iron, lw * 0.7);
    p.box(head - 0.008, y0, z0, 0.016, w, 0.115, IRON, { faces: allSides((q, s) => {
      if (s !== 'e' && s !== 'w') return;
      const pl = s === 'e' ? head + 0.008 : head - 0.008;
      wallShape(q, s, pl, [y0 + 0.01, z0 + 0.01, y0 + w - 0.01, z0 + 0.01, y0 + w - 0.01, z0 + 0.105, y0 + 0.01, z0 + 0.105], on ? q.lit('#fff0c4') : q.col('#f6e6b4', 0.98));
      trainSign(q, s, pl + (s === 'e' ? 0.002 : -0.002), ay, z0 + 0.0575, 0.046, '#fff6dc', IRON_DARK, on);
    }) });
  };
  const west = p.visible('w');
  if (!west) { lamps(); sign(); }
  for (const j of [1, n - 1]) { const y = stems[j === 1 ? 0 : 1]; curve([[head, y, 0.3], [head, y, 0.44], at(j, 0.9), at(j, 0.93)], iron, lw * 1.5); curve([[head, y, 0.36], [head + 0.02, y, 0.5], at(j + (j === 1 ? 1 : -1), 0.7), at(j + (j === 1 ? 1 : -1), 0.8)], iron, lw * 1.1); }
  p.line(ax, ay, 0.3, ax, ay, 0.41, iron, lw * 2.2);
  const rim = (j: number, r: number, bulge: number): number[] => { const v: number[] = []; for (let i = 0; i <= 6; i++) { const u = i / 6; v.push(...at(j + u, r + bulge * 4 * u * (1 - u))); } return v; };
  for (let j = 0; j < n; j++) {
    // Lit from below at night, brightest over the stairs.
    p.poly([...at(j, 0.02), ...rim(j, 1, 0.055)], on ? p.lit(j % 2 ? '#e9d79a' : '#dcc98a') : p.rgba(j % 2 ? '#d5f0e6' : '#bfe4da', 0.8));
    if (on) p.poly([...at(j, 0.02), ...rim(j, 0.72, 0.02)], p.lit(j % 2 ? '#fff0bd' : '#f8e4a6'));
    else p.poly([...at(j, 0.72), ...rim(j, 1, 0.055), ...at(j + 1, 0.72)], p.rgba('#f3fbf4', 0.5));
  }
  for (const r of [0.4, 0.72]) for (let j = 0; j < n; j++) p.strokePoly(rim(j, r, 0.02), iron, lw * 0.6, false);
  for (let j = 0; j <= n; j++) {
    p.line(...at(j, 0), ...at(j, 0.5), iron, lw * 0.9); p.line(...at(j, 0.5), ...at(j, 1), iron, lw * 0.9);
    p.disc(...at(j, 1.015), 0.014, iron);
  }
  for (let j = 0; j < n; j++) p.strokePoly(rim(j, 1, 0.055), iron, lw * 1.5, false);
  if (on) glowAt(p, ax - 0.4, ay, 0.5, 0.55, '#ffe6a6', 0.2);
  if (west) { sign(); lamps(); }
  // The pivot of the fan is a medallion with a train on it.
  for (const s of ['e', 'w'] as const) trainSign(p, s, ax + (s === 'e' ? 0.022 : -0.022), ay, 0.385, 0.064, '#fff6dc', on ? '#2a7a60' : IRON_DARK, on);
}

// ---- The glass shell ----

// Look 1: a smooth hood of glass on white ribs, its mouth to the street, sinking into the ground behind.
function shell(m: DistrictModel, st: Stage, now: Showing): void {
  const q: Well = { x: 0.2, y: 0.09, w: 0.6, d: 0.55, deep: 0.23, n: 5, down: 'n' };
  lot(m, '#d3d4cf', (p) => {
    p.flat(0.06, 0.06, 0.005, 0.88, 0.88, p.col('#e3e4df'));
    lines(p, [0.06, 0.8, 0.94, 0.8, 0.06, 0.87, 0.94, 0.87, 0.28, 0.72, 0.28, 0.94, 0.5, 0.72, 0.5, 0.94, 0.72, 0.72, 0.72, 0.94], 0.006, '#cdcfca', 0.006);
    p.flat(0.21, 0.662, 0.0065, 0.58, 0.028, p.col('#f2c230'));
  });
  const { riders, run } = commuters(m, q, [0.302, 0.875, 0.95, 0.9], 1, st, now);
  m.add(0.11, 0.03, 0, 0.89, 0.83, 0.57, (p) => {
    const N = 9, M = 14, on = staffLit(p) && !st.closed, front = p.visible('s');
    const at = (i: number, j: number): [number, number, number] => {
      const v = i / N, a = Math.PI * j / M, c = Math.cos(a), s = Math.sin(a);
      const z = 0.5 * Math.pow(1 - Math.pow(v, 2.3), 0.72) * Math.pow(s, 0.82);
      return [0.5 + 0.36 * Math.pow(1 - Math.pow(v, 5), 0.32) * Math.sign(c) * Math.pow(Math.abs(c), 0.8), 0.695 - 0.65 * v + 0.2 * z * (1 - v) * (1 - v), z];
    };
    const spot: number[][][] = [], S = (i: number, j: number) => spot[i][j];
    for (let i = 0; i <= N; i++) spot.push(Array.from({ length: M + 1 }, (_, j) => { const [x, y, z] = at(i, j); return [p.X(x, y), p.Y(x, y, z)]; }));
    const facing = (i: number, j: number) => { const o = S(i, j), u = S(i + 1, j), w = S(i, j + 1), e = S(i + 1, j + 1); return (e[0] - o[0]) * (w[1] - u[1]) - (e[1] - o[1]) * (w[0] - u[0]) < 0; };
    const g = ctx(p), rib = on ? veil('#fff6df', 0.85) : p.col('#f7fafa'), lw = Math.max(0.8, p.B * 0.011);
    const skin = (outer: boolean) => {
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        if (facing(i, j) !== outer) continue;
        const crown = Math.pow(Math.sin(Math.PI * (j + 0.5) / M), 3) * (1 - i / N), west = p.shadeOf(j < M / 2 ? 'e' : 'w') > 0.8 ? 1 : 0, quad = [S(i, j), S(i + 1, j), S(i + 1, j + 1), S(i, j + 1)];
        g.beginPath(); quad.forEach(([X, Y], k) => (k ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.closePath();
        g.fillStyle = on ? veil(outer ? '#ffe3a0' : '#ffd27a', outer ? 0.26 + 0.12 * crown : 0.6) : p.rgba(outer ? mix('#79bfe2', '#eefafc', Math.min(1, 0.75 * crown + 0.25 * west)) : '#8fc3dc', outer ? 0.46 : 0.66);
        g.fill();
      }
      g.strokeStyle = rib; g.lineCap = 'round';
      for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) {
        if ((facing(Math.min(i, N - 1), j) || (i > 0 && facing(i - 1, j))) !== outer) continue;
        g.lineWidth = outer ? lw : lw * 0.6; g.beginPath(); g.moveTo(S(i, j)[0], S(i, j)[1]); g.lineTo(S(i, j + 1)[0], S(i, j + 1)[1]); g.stroke();
      }
      for (const j of [0, 4, 7, 10, M]) for (let i = 0; i < N; i++) {
        if ((facing(i, Math.min(j, M - 1)) || (j > 0 && facing(i, j - 1))) !== outer) continue;
        g.lineWidth = j % M ? lw * 0.6 : lw * 2.4; g.beginPath(); g.moveTo(S(i, j)[0], S(i, j)[1]); g.lineTo(S(i + 1, j)[0], S(i + 1, j)[1]); g.stroke();
      }
      g.lineCap = 'butt';
    };
    const mouth = () => {
      const pts = Array.from({ length: M + 1 }, (_, j) => at(0, j)).flat();
      g.lineJoin = 'round';
      if (on) { p.strokePoly(pts, veil('#ffe2a0', 0.28), p.B * 0.1, false); p.strokePoly(pts, veil('#ffe2a0', 0.4), p.B * 0.062, false); }
      p.strokePoly(pts, on ? p.lit('#fff8e6') : p.col('#aeb8bd'), Math.max(1.6, p.B * 0.042), false);
      if (!on) p.strokePoly(pts, p.col('#ffffff'), Math.max(1.2, p.B * 0.03), false);
    };
    if (!front) { mouth(); if (st.closed) gate(p, 's', 0.7, 0.165, 0.835, 0.2); }
    skin(false);
    stairwell(p, q, run, riders, st.closed);
    skin(true);
    if (front) { if (st.closed) gate(p, 's', 0.7, 0.165, 0.835, 0.2); mouth(); }
  });
  m.mark(0.14, 0.05, 0.72, 0.68, 0.42);
  m.pool(0.5, 0.6, 0.62, 0.4, true); m.pool(0.5, 0.9, 0.4, 0.34, true);
  // A round sign on a slim post.
  m.add(0.01, 0.888, 0, 0.15, 0.912, 0.56, (p) => {
    const on = staffLit(p) && !st.closed;
    p.box(0.07, 0.892, 0, 0.02, 0.016, 0.42, '#4a5560');
    for (const s of ['s', 'n'] as const) trainSign(p, s, s === 's' ? 0.908 : 0.892, 0.08, 0.475, 0.07, '#ffffff', '#ef6a2c', on);
    if (on) glowAt(p, 0.08, 0.9, 0.475, 0.18, '#ffb27a', 0.35);
  });
}

function metroStation(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  if (v === 0) ironwork(m, st, now); else shell(m, st, now);
  if (st.closed) return;
  const step = Math.round(now.turn * 4), walk = (k: number) => ((step + k) % 2 ? 0.9 : 0.35);
  if (st.event) {
    if (v) return;
    m.add(0.185, 0.295, 0, 0.235, 0.345, 0.2, (p) => mechanic(p, 0.21, 0.32, [0.4, 0.2], now.turn));
    for (const [x, y] of [[0.2, 0.4], [0.17, 0.14]]) m.add(x - 0.022, y - 0.022, 0, x + 0.022, y + 0.022, 0.085, (p) => cone(p, x, y));
  } else if (now.scene === 0) {
    const spots = v === 0 ? [...scatter(0.07, 0.1, 0.12, 0.8, 11, 5, 0.075), ...scatter(0.2, 0.83, 0.74, 0.12, 12, 9, 0.075)] : scatter(0.17, 0.86, 0.78, 0.09, 26, 23, 0.062);
    const few: [number, number, number][] = v === 0 ? [[0.12, 0.45, 12], [0.34, 0.86, 30], [0.93, 0.9, 27]] : [[0.4, 0.88, 12], [0.62, 0.91, 31], [0.87, 0.89, 27]];
    for (const [x, y, k] of clearOf(m, st.busy ? spots : few, 0.028)) put(m, x, y, k, { stride: walk(k), lamp: 0.6 });
  }
}

export const METRO_STATION = defineDistrict({
  key: 'metro_station', name: 'Metro Station', family: 'services', size: 1, height: 0.74, variants: 2, frames: 4, beat: 0.4, scenes: 2,
  stages: ['A few people coming up', 'A crowd pouring out', 'Dark, a folding gate across the stairs', 'The escalator has stopped, and everyone waits on it beside the empty stairs'],
  front: 'The paved strip where people wait runs along +y.',
  lit: 'staff',
  build: metroStation,
});

// ---- Hospital ----------------------------------------------------------------------------------------

const PALE_BRICK = '#eedcb5', LIMESTONE = '#fbf4e4', SPANDREL = '#b99b6c', COPPER = '#74b59d', HEART = '#ef7a2a';
const ROBES = ['#8db9ea', '#f3a6bf', '#98d4b3', '#c5a8e3', '#f5d67c'] as const;

// The emblem, an orange heart. It beats, lub-dub, once a loop.
function emblem(p: Painter, side: Side, plane: number, u: number, z: number, r: number, turn: number, on: boolean, hex = HEART): void {
  if (!p.visible(side)) return;
  wallHeart(p, side, plane, u, z, r * [1, 1.14, 1, 1.07][Math.round(turn * 4) & 3], on ? p.lit(hex === HEART ? '#ff8a35' : hex) : p.col(hex, 0.4 * p.shadeOf(side) + 0.64));
  if (on) glowAt(p, ...onWall(side, plane, u), z, r * 3.2, '#ff8a35', 0.42);
}

function ambulance(m: DistrictModel, x: number, y: number, flash: boolean, turn: number): void {
  m.add(x - 0.215, y - 0.09, 0, x + 0.215, y + 0.09, 0.28, (p) => {
    const f = turned(x, y, 0), wheels = ({ end, shade, disc }: Pen, at: readonly number[]) => { if (end === 'left' || end === 'right') for (const u of at) { disc(u, 0.034, 0.034, p.col('#1d1f22')); disc(u, 0.034, 0.015, p.col('#b9c0c6', shade)); } };
    const body = () => turnedBox(p, f, -0.21, 0.075, -0.085, 0.085, 0.03, 0.232, '#fbfaf6', { top: '#ffffff', face: (pen) => {
      const { end, shade, lo, hi, rect, heart, disc } = pen;
      rect(lo, hi, 0.03, 0.046, p.col('#4a4f57', shade)); rect(lo, hi, 0.09, 0.122, p.col(HEART, shade));
      if (end === 'back') { rect(-0.07, -0.004, 0.05, 0.215, p.col('#e6e4de', shade)); rect(0.004, 0.07, 0.05, 0.215, p.col('#e6e4de', shade)); for (const v of [-0.037, 0.037]) rect(v - 0.022, v + 0.022, 0.15, 0.2, p.col('#5d7f93', shade)); }
      else { heart(-0.07, 0.172, 0.032, p.col(HEART, shade * 1.05)); disc(-0.07, 0.172, 0.001, p.col(HEART)); }
      wheels(pen, [-0.135]);
    } });
    const cab = () => turnedBox(p, f, 0.079, 0.21, -0.078, 0.078, 0.03, 0.172, '#fbfaf6', { face: (pen) => {
      const { end, shade, lo, hi, rect, disc } = pen, glass = p.night ? p.col('#6b7f90') : p.col('#7fb0c6', shade * 1.08);
      rect(lo, hi, 0.03, 0.046, p.col('#4a4f57', shade)); rect(lo, hi, 0.09, 0.108, p.col(HEART, shade));
      if (end === 'front') { rect(lo + 0.012, hi - 0.012, 0.112, 0.162, glass); for (const v of [lo + 0.024, hi - 0.024]) disc(v, 0.07, 0.012, p.night && p.lights ? p.lit('#fff6cf') : p.col('#fbf6e2', shade * 1.1)); }
      else rect(0.1, 0.178, 0.114, 0.162, glass);
      wheels(pen, [0.145]);
    } });
    if (depth(p, 1, 0) > depth(p, 0, 0)) { body(); cab(); } else { cab(); body(); }
    [-1, 1].forEach((v, k) => {
      const lit = flash && blink(turn, 0.5, k * 0.5), hex = k ? '#3b7bff' : '#ff3b30', by = y + v * 0.04;
      p.box(x + 0.03, by - 0.026, 0.232, 0.03, 0.052, 0.022, hex, { glow: lit });
      if (lit) glowAt(p, x + 0.045, by, 0.25, p.night ? 0.26 : 0.13, k ? '#6b9bff' : '#ff6a5a', p.night ? 0.6 : 0.45);
    });
  });
  m.shade(x - 0.21, y - 0.085, 0.42, 0.17, 0.22);
}

// A helicopter heading along `f`, its skids at height z, the rotor a blur with four blades in it.
function helicopter(p: Painter, f: Turned, z: number, turn: number): void {
  const line = (a: readonly [number, number, number], b: readonly [number, number, number], hex: string, w: number) => p.line(...f.at(a[0], a[1]), z + a[2], ...f.at(b[0], b[1]), z + b[2], p.col(hex), Math.max(0.9, p.B * w));
  const skid = (v: number) => { line([-0.12, v, 0], [0.13, v, 0], '#4a5058', 0.013); for (const u of [-0.06, 0.07]) line([u, v, 0], [u, v * 0.6, 0.05], '#4a5058', 0.009); };
  const tail = () => {
    turnedBox(p, f, -0.36, -0.1, -0.015, 0.015, z + 0.1, z + 0.128, '#fbfaf6', { face: ({ end, lo, shade, rect }) => { if (end === 'left' || end === 'right') rect(lo, lo + 0.1, z + 0.1, z + 0.128, p.col(HEART, shade)); } });
    turnedBox(p, f, -0.395, -0.345, -0.007, 0.007, z + 0.09, z + 0.21, HEART);
    turnedBox(p, f, -0.34, -0.3, -0.05, 0.05, z + 0.118, z + 0.126, HEART);
  };
  const cabin = () => {
    turnedBox(p, f, -0.12, 0.1, -0.062, 0.062, z + 0.045, z + 0.16, '#fbfaf6', { top: '#ffffff', face: ({ end, shade, lo, hi, rect, heart }) => {
      rect(lo, hi, z + 0.045, z + 0.068, p.col(HEART, shade));
      if (end === 'left' || end === 'right') { rect(0.02, 0.088, z + 0.085, z + 0.145, p.col('#3f6a80', shade * 1.1)); heart(-0.055, z + 0.112, 0.03, p.col(HEART, shade * 1.05)); }
    } });
    turnedBox(p, f, 0.1, 0.17, -0.05, 0.05, z + 0.045, z + 0.125, '#3f6a80', { top: '#5f91a8', face: ({ shade, lo, hi, rect }) => rect(lo, hi, z + 0.045, z + 0.066, p.col(HEART, shade)) });
    turnedBox(p, f, -0.1, 0.045, -0.036, 0.036, z + 0.16, z + 0.19, '#e4e7e8');
  };
  const far = depth(p, ...f.at(0, 1)) > depth(p, ...f.at(0, -1)) ? -0.062 : 0.062;
  skid(far);
  if (depth(p, ...f.at(1, 0)) > depth(p, ...f.at(0, 0))) { tail(); cabin(); } else { cabin(); tail(); }
  skid(-far);
  const [cx, cy] = f.at(-0.02, 0), g = ctx(p), hub = z + 0.225;
  p.line(cx, cy, z + 0.19, cx, cy, hub, p.col('#4a5058'), Math.max(1, p.B * 0.016));
  p.disc(cx, cy, hub, 0.34, p.night ? 'rgba(200,215,225,0.13)' : 'rgba(250,252,253,0.24)');
  g.strokeStyle = p.rgba('#39404a', 0.7); g.lineWidth = Math.max(0.9, p.B * 0.011); g.beginPath();
  for (let k = 0; k < 2; k++) { const a = (turn + k) * Math.PI / 2 + 0.3, dx = Math.cos(a) * 0.33, dy = Math.sin(a) * 0.33; g.moveTo(p.X(cx - dx, cy - dy), p.Y(cx - dx, cy - dy, hub)); g.lineTo(p.X(cx + dx, cy + dy), p.Y(cx + dx, cy + dy, hub)); }
  g.stroke();
  p.disc(cx, cy, hub + 0.004, 0.018, p.col('#39404a'));
  if (p.night) { glowAt(p, ...f.at(-0.37, 0), z + 0.21, 0.12, '#ff5a4a', 0.7); glowAt(p, ...f.at(0.17, 0), z + 0.05, 0.16, '#fff3c4', 0.6); }
}
// Wind spreading over the ground from under it: rings that grow and fade, each into the next one's place.
function downwash(p: Painter, x: number, y: number, z: number, r: number, turn: number): void {
  for (let k = 0; k < 3; k++) {
    const t = (k + turn) / 3, q = r * (0.75 + t * 1.1), n = 7;
    for (let i = 0; i < n; i++) {
      const pts: number[] = [];
      for (let j = 0; j <= 4; j++) { const a = (i + j * 0.13 + k * 0.4) / n * TAU; pts.push(x + Math.cos(a) * q, y + Math.sin(a) * q, z); }
      p.strokePoly(pts, p.rgba('#ffffff', 0.75 * (1 - t)), Math.max(0.8, p.B * 0.011), false);
    }
  }
}
// The heart painted flat on a landing pad, upright in the default view and drawn long to allow for the slant.
function padHeart(p: Painter, x: number, y: number, z: number, r: number, fill: string): void {
  const d = Math.SQRT1_2 * r;
  p.poly(HEART_LINE.flatMap(([a, b]) => [x + (a - b * 1.45) * d, y - (a + b * 1.45) * d, z]), fill);
}

// ---- The visitors' parking ----

const PARKED = ['#e5484d', '#3f7fd6', '#f7f7f2', '#f5bb22', '#43a873', '#8c5bb8', '#f07c2b', '#2fb0b8', '#c9d0d6'] as const;

// A concrete ramp winding up round a stair tower, cars parked nose out all the way. One turn is a small
// parking deck. A dozen are the joke.
function parking(m: DistrictModel, turns: number, full: number, turn: number, summit: boolean): void {
  const cx = 2.5, cy = 0.5, R = 0.43, r0 = 0.14, pitch = 0.262, zb = 0.03, N = 24, K = Math.round(turns * N), H = zb + pitch * turns;
  const zAt = (k: number) => zb + pitch * k / N, ang = (k: number) => Math.PI / 2 - k / N * TAU;
  m.add(cx - R - 0.012, cy - R - 0.012, 0, cx + R + 0.012, cy + R + 0.012, H + (summit ? 0.24 : 0.17), (p) => {
    const at = (k: number, r: number, z: number): [number, number, number] => [cx + Math.cos(ang(k)) * r, cy + Math.sin(ang(k)) * r, z];
    const shadeAt = (k: number) => faceShade(p, Math.cos(ang(k + 0.5)), Math.sin(ang(k + 0.5)));
    const band = (k: number, r: number, d0: number, d1: number, fill: string, a = 0, b = 1) => { const za = zAt(k + a), zc = zAt(k + b); p.poly([...at(k + a, r, za + d0), ...at(k + b, r, zc + d0), ...at(k + b, r, zc + d1), ...at(k + a, r, za + d1)], fill); };
    const paint = (k: number) => (hash01(k, 9, 5) < full ? PARKED[hashInt(k, 3, 7) % PARKED.length] : null), lamps = !!p.night;
    const wall = (k: number, f: number) => { band(k, R, -0.034, 0.03, p.col('#d6d1c6', f), -0.02, 1.02); band(k, R, 0.022, 0.032, p.col('#f1ede4', f), -0.02, 1.02); };
    // The turns that have another above them: noses in the gap, a parapet across them.
    const brim = H - pitch * 0.94, below = () => {
      // The dark between the decks, up to the near edge of the open one.
      const g = ctx(p), X = p.X(cx, cy), Y0 = p.Y(cx, cy, 0), Y1 = p.Y(cx, cy, brim), q = R * 0.985 * p.S, shade = g.createLinearGradient(X - q, 0, X + q, 0);
      shade.addColorStop(0, p.col('#565b62')); shade.addColorStop(1, p.col('#34373c'));
      g.fillStyle = shade; g.beginPath(); g.moveTo(X - q, Y1); g.lineTo(X - q, Y0); g.ellipse(X, Y0, q, q / 2, 0, Math.PI, 0, true); g.lineTo(X + q, Y1); g.ellipse(X, Y1, q, q / 2, 0, 0, Math.PI, false); g.closePath(); g.fill();
      for (let k = 0; k < K - N; k++) {
        const f = shadeAt(k), square = depth(p, Math.cos(ang(k + 0.5)), Math.sin(ang(k + 0.5))) - depth(p, 0, 0), hex = square > 0.4 ? paint(k) : null;
        if (f === null) continue;
        // The inside, up to the deck above: dark by day, lit at night.
        if (lamps && p.lights) { band(k, R * 0.987, 0, 0.13, p.lit('#b98a45', 0.5 + 0.35 * f), -0.02, 1.02); band(k, R * 0.987, 0.13, pitch - 0.03, p.lit('#ffd88c', 0.6 + 0.35 * f), -0.02, 1.02); }
        else band(k, R * 0.987, 0, pitch - 0.03, p.col(mix('#34373c', '#565b62', Math.min(1, Math.max(0, (f - 0.7) * 5)))), -0.02, 1.02);
        if (hex) {
          band(k, R - 0.004, 0.012, 0.068, p.col(hex, f * 1.02), 0.14, 0.86); band(k, R - 0.004, 0.068, 0.1, p.col('#2e3a46', f), 0.2, 0.8); band(k, R - 0.004, 0.1, 0.112, p.col(hex, f * 1.12), 0.22, 0.78);
          if (p.B >= 80) for (const u of [0.22, 0.7]) band(k, R - 0.002, 0.042, 0.054, lamps ? p.col('#fff3c4') : p.col('#fdf8e6', f), u, u + 0.08);
        }
        wall(k, f);
      }
    };
    // The open turn at the top, and the stair tower it winds round, which stands down inside the rest.
    const parts = [{ d: depth(p, cx, cy), draw: () => {
      const top = H + (summit ? 0.1 : 0.12);
      p.cylinder(cx, cy, Math.max(0, H - pitch - 0.26), top, 0.115, '#e9e4d8');
      p.cylinder(cx, cy, top - 0.03, top, 0.13, HEART);
      if (lamps && summit && blink(turn)) glowAt(p, cx, cy, top + 0.12, 0.2, '#ff4a3a', 0.8);
      if (summit) {
        // It's tall enough to need a beacon, and a flag.
        p.line(cx, cy, top, cx, cy, top + 0.13, p.col('#7a8088'), Math.max(1, p.B * 0.011));
        p.disc(cx, cy, top + 0.13, 0.018, lamps && blink(turn) ? p.lit('#ff5a4a') : p.col('#d63b32'));
        const g = ctx(p), X = p.X(cx, cy), Y = p.Y(cx, cy, top + 0.115), u = 0.1 * p.B, w = 0.016 * p.B * Math.sin(turn * TAU);
        g.fillStyle = p.col('#e5383b'); g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + u * 0.5, Y - w, X + u, Y + u * 0.3 + w); g.lineTo(X, Y + u * 0.55); g.closePath(); g.fill();
      }
      below();
    } }];
    for (let k = K - N; k < K; k++) {
      const mid = at(k + 0.5, R * 0.72, 0), f = shadeAt(k), hex = paint(k), z = zAt(k + 0.5);
      parts.push({ d: depth(p, mid[0], mid[1]), draw: () => {
        p.poly([...at(k - 0.02, r0, zAt(k)), ...at(k - 0.02, R, zAt(k)), ...at(k + 1.02, R, zAt(k + 1)), ...at(k + 1.02, r0, zAt(k + 1))], p.col('#a9a69e', 1.02));
        if (k % 2) p.line(...at(k, r0 + 0.12, zAt(k) + 0.002), ...at(k, R, zAt(k) + 0.002), p.rgba('#f4f1ea', 0.7), Math.max(0.6, p.B * 0.005));
        if (f === null) band(k, R, 0, 0.032, p.col('#bdb7ab', 0.92), -0.02, 1.02);
        if (hex) {
          const [px, py] = at(k + 0.5, R - 0.085, 0), c = turned(px, py, ang(k + 0.5));
          turnedBox(p, c, -0.065, 0.065, -0.038, 0.038, z + 0.014, z + 0.06, hex, { face: ({ end, lo, hi, shade, rect }) => { if (end === 'front') for (const v of [lo + 0.008, hi - 0.02]) rect(v, v + 0.012, z + 0.034, z + 0.046, p.col('#fdf8e6', shade)); } });
          turnedBox(p, c, -0.045, 0.026, -0.032, 0.032, z + 0.06, z + 0.094, '#33414f', { top: hex });
        }
        if (f !== null) wall(k, f);
      } });
    }
    p.disc(cx, cy, brim, R * 0.985, p.col('#43474d'));
    for (const q of parts.sort((a, b) => a.d - b.d)) q.draw();
    // The way in, under a striped arm.
    if (p.visible('s')) { wallShape(p, 's', cy + R + 0.004, [cx - 0.09, 0, cx + 0.05, 0, cx + 0.05, 0.13, cx - 0.09, 0.13], p.col('#2e3136')); for (let i = 0; i < 5; i++) wallShape(p, 's', cy + R + 0.006, [cx - 0.09 + i * 0.028, 0.055, cx - 0.062 + i * 0.028, 0.055, cx - 0.062 + i * 0.028, 0.07, cx - 0.09 + i * 0.028, 0.07], p.col(i % 2 ? '#ffffff' : HEART)); }
  });
  m.mark(cx - 0.36, cy - 0.36, 0.72, 0.72, H);
}

// The expedition: a family setting off from the ramp with poles, packs and balloons for whoever is inside.
function expedition(m: DistrictModel, x: number, y: number, turn: number): void {
  const step = Math.round(turn * 4), poles = (p: Painter, b: Body) => {
    const g = ctx(p), swing = 0.05 * (step % 2 ? 1 : -1);
    arm(p, b, 0.3, 0.52); arm(p, b, 0.16, 0.5);
    g.strokeStyle = b.ink('#39404a'); g.lineWidth = Math.max(0.9, b.H * 0.045); g.beginPath();
    g.moveTo(b.X + b.s * b.H * 0.29, b.Y - b.H * 0.62); g.lineTo(b.X + b.s * b.H * (0.46 + swing), b.Y + b.H * 0.01); g.moveTo(b.X + b.s * b.H * 0.15, b.Y - b.H * 0.6); g.lineTo(b.X - b.s * b.H * (0.12 + swing), b.Y + b.H * 0.01); g.stroke();
  }, pack = (p: Painter, b: Body, hex: string) => {
    const g = ctx(p), w = b.H * 0.21, h = b.H * 0.4, X = b.X - b.s * b.H * 0.2 - w / 2, Y = b.Y - b.H * 0.84;
    g.fillStyle = b.ink(hex); g.fillRect(X, Y, w, h); g.fillStyle = b.ink('#e9dcc0'); g.fillRect(X - w * 0.08, Y - h * 0.16, w * 1.16, h * 0.2);
  }, balloons = (p: Painter, b: Body, hues: readonly string[], high: number) => {
    const g = ctx(p), hx = b.X + b.s * b.H * 0.12, hy = b.Y - b.H * 0.62, r = b.H * 0.25;
    arm(p, b, 0.12, 0.62);
    hues.forEach((hex, k) => {
      const X = hx + (k - (hues.length - 1) / 2) * r * 1.35 + b.H * 0.05 * sway(turn, k), Y = b.Y - b.H * (high + (k % 2) * 0.3);
      g.strokeStyle = p.rgba('#5d6168', 0.7); g.lineWidth = Math.max(0.6, b.H * 0.025); g.beginPath(); g.moveTo(hx, hy); g.lineTo(X, Y + r); g.stroke();
      g.fillStyle = b.ink(hex, 1.1); g.beginPath(); g.ellipse(X, Y, r * 0.86, r, 0, 0, TAU); g.fill();
      g.fillStyle = p.rgba('#ffffff', 0.55); g.beginPath(); g.ellipse(X - r * 0.3, Y - r * 0.4, r * 0.18, r * 0.28, 0.5, 0, TAU); g.fill();
    });
  };
  const face: [number, number] = [x - 2, y], walk = (k: number) => ((step + k) % 2 ? 0.95 : 0.4), on = { face, lamp: 0.7 };
  put(m, x, y, 17, { ...on, brim: '#b9824a', shirt: '#d64545', legs: '#8a7a58', stride: walk(0) }, (p, b) => { pack(p, b, '#2f6f5a'); poles(p, b); });
  put(m, x + 0.17, y + 0.03, 23, { ...on, brim: '#f2d9a0', shirt: '#2f8f8f', legs: '#5d5648', stride: walk(1), tall: 0.6 }, (p, b) => { pack(p, b, '#d8772f'); balloons(p, b, ['#ef4e4e', '#ffcf33', '#3f86e0'], 1.95); });
  put(m, x + 0.3, y - 0.005, 31, { ...on, h: 0.145, shirt: '#f2b91d', legs: '#3f5f8f', hat: '#d64545', stride: walk(0) }, (p, b) => poles(p, b));
  put(m, x + 0.41, y + 0.03, 38, { ...on, h: 0.13, shirt: '#e98ad0', legs: '#5d4a78', hat: '#7b5bc0', stride: walk(1), tall: 0.42 }, (p, b) => balloons(p, b, ['#ff7ac0'], 2.2));
}

// ---- The grounds ----

// A patient out in a dressing gown, perhaps with a drip on its stand or in a wheelchair with a nurse behind.
interface Patient { robe: number; aid?: 'drip' | 'chair' }
function patient(m: DistrictModel, x: number, y: number, k: number, { robe, aid }: Patient, gale: Folk['gale'], z = 0): void {
  if (aid === 'chair') {
    m.add(x - 0.05, y - 0.03, z, x + 0.05, y + 0.03, z + 0.18, (p) => {
      const g = ctx(p), s = p.X(x + 1, y) >= p.X(x, y) ? 1 : -1, X = p.X(x, y), Y = p.Y(x, y, z), u = 0.2 * p.zk;
      const { ink } = folk(p, x, y, z + 0.045, k, { h: 0.17, robe: ROBES[robe], seat: true, face: [x + 1, y], gale });
      g.fillStyle = ink('#5d6b7a'); g.fillRect(X - s * u * 0.26 - u * 0.03, Y - u * 0.62, u * 0.06, u * 0.44);
      g.strokeStyle = ink('#39404a'); g.lineWidth = Math.max(1, u * 0.06); g.beginPath(); g.arc(X - s * u * 0.06, Y - u * 0.19, u * 0.19, 0, TAU); g.stroke(); g.beginPath(); g.arc(X + s * u * 0.28, Y - u * 0.07, u * 0.07, 0, TAU); g.stroke();
      g.fillStyle = ink(ROBES[robe]); g.fillRect(X - (s < 0 ? u * 0.3 : 0), Y - u * 0.36, u * 0.3, u * 0.14);
    });
    put(m, x - 0.1, y, k + 1, { shirt: '#ffffff', robe: '#ffffff', hat: '#ffffff', face: [x + 1, y], gale }, (p, b) => arm(p, b, 0.32, 0.56), z);
    return;
  }
  put(m, x, y, k, { robe: ROBES[robe], legs: SKIN[k % 6], gale, tall: aid ? 0.24 : 0.2 }, (p, b) => {
    const g = ctx(p);
    g.fillStyle = p.rgba('#ffffff', 0.7); g.fillRect(b.X - b.H * 0.15, b.Y - b.H * 0.5, b.H * 0.3, b.H * 0.05);
    if (aid === 'drip') {
      const X = b.X + b.s * b.H * 0.34;
      arm(p, b, 0.32, 0.58);
      g.strokeStyle = b.ink('#8d959e'); g.lineWidth = Math.max(0.9, b.H * 0.05); g.beginPath(); g.moveTo(X, b.Y); g.lineTo(X, b.Y - b.H * 1.12); g.lineTo(X + b.s * b.H * 0.12, b.Y - b.H * 1.12); g.stroke();
      g.fillStyle = b.ink('#cfe9f2'); g.fillRect(X + b.s * b.H * 0.12 - b.H * 0.06, b.Y - b.H * 1.1, b.H * 0.13, b.H * 0.24);
    }
  }, z);
}
// Someone come to visit, with flowers.
function caller(m: DistrictModel, x: number, y: number, k: number, face: readonly [number, number], step: number, gale: Folk['gale']): void {
  put(m, x, y, k, { face, stride: (step + k) % 2 ? 0.9 : 0.35, gale, lamp: 0.55 }, (p, b) => {
    const g = ctx(p), X = b.X + b.s * b.H * 0.27, Y = b.Y - b.H * 0.66;
    arm(p, b, 0.24, 0.56);
    g.fillStyle = b.ink('#fbf6ea'); g.beginPath(); g.moveTo(X - b.H * 0.13, Y - b.H * 0.04); g.lineTo(X + b.H * 0.13, Y - b.H * 0.04); g.lineTo(X, Y + b.H * 0.24); g.closePath(); g.fill();
    g.fillStyle = b.ink('#4f9a45'); g.beginPath(); g.arc(X, Y - b.H * 0.06, b.H * 0.15, 0, TAU); g.fill();
    [[-0.1, -0.08], [0.1, -0.06], [0, -0.18], [0.01, 0]].forEach(([u, v], i) => { g.fillStyle = b.ink([['#ef5a86', '#ffd23f'], ['#e5484d', '#ffffff'], ['#b06fe0', '#ff9a3c']][k % 3][i % 2]); g.beginPath(); g.arc(X + u * b.H, Y + v * b.H, b.H * 0.075, 0, TAU); g.fill(); });
  });
}

function flowerBed(m: DistrictModel, x: number, y: number, r: number, hues: readonly string[]): void {
  m.add(x - r, y - r, 0, x + r, y + r, 0.07, (p) => {
    p.disc(x, y, 0.006, r, p.col('#e9e2d0')); p.disc(x, y, 0.008, r * 0.88, p.col('#6b8f45'));
    for (let ring = 3; ring >= 1; ring--) for (let k = 0, n = ring * 6; k < n; k++) { const a = k / n * TAU, q = r * 0.26 * ring; p.disc(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.028, r * 0.115, p.col(hues[ring % hues.length], 0.94 + 0.1 * (k % 2))); }
    p.disc(x, y, 0.034, r * 0.16, p.col(hues[0]));
  });
}

// The emergency side, on the east: lit doors under an orange canopy with a glowing heart on it, and
// three bays with their backs to the doors.
function emergency(m: DistrictModel, st: Stage, { turn }: Showing): void {
  const on = (p: Painter) => staffLit(p) && !st.closed;
  m.add(1.98, 1.36, 0, 1.995, 1.62, 0.28, (p) => {
    if (!p.visible('e')) return;
    const f = p.shadeOf('e'), pl = 1.996;
    p.wall('e', pl, 1.36, 1.62, 0, 0.275, p.col(HEART, f));
    if (st.closed) { p.wall('e', pl, 1.38, 1.6, 0, 0.255, p.col('#a9adb0', f)); for (let z = 0.03; z < 0.25; z += 0.028) p.wall('e', pl, 1.38, 1.6, z, z + 0.006, p.col('#7f858a', f)); }
    else for (const u of [1.38, 1.495]) p.wall('e', pl, u, u + 0.105, 0.008, 0.255, on(p) ? p.lit('#fff6dc') : p.col('#a5cfdb', f));
  });
  for (const y of [1.32, 1.66]) m.add(2.3, y - 0.012, 0, 2.324, y + 0.012, 0.3, (p) => p.cylinder(2.312, y, 0, 0.3, 0.011, '#e9ebec', false));
  m.add(1.98, 1.29, 0.3, 2.36, 1.69, 0.56, (p) => {
    p.box(1.98, 1.29, 0.3, 0.38, 0.4, 0.045, HEART, { top: '#ffffff', glow: on(p) });
    p.box(2.17, 1.4, 0.345, 0.16, 0.18, 0.19, '#ffffff', { glow: on(p), faces: allSides((q, s) => { const [pl, lo, hi] = span(s, 2.17, 1.4, 0.16, 0.18); emblem(q, s, pl, (lo + hi) / 2, 0.44, 0.058, turn, on(q)); }) });
  });
  m.shade(1.98, 1.29, 0.38, 0.4, 0.32); m.pool(2.3, 1.5, 0.6, 0.4, true);
  if (st.closed) { m.add(2.36, 1.32, 0, 2.38, 1.66, 0.1, (p) => { for (const y of [1.33, 1.65]) p.line(2.37, y, 0, 2.37, y, 0.09, p.col('#5d6168'), Math.max(1, p.B * 0.012)); p.strokePoly([2.37, 1.33, 0.085, 2.37, 1.49, 0.05, 2.37, 1.65, 0.085], p.col('#f2b91d'), Math.max(1, p.B * 0.012), false); }); return; }
  const here = st.event ? [1, 0, 1] : st.busy ? [1, 1, 1] : [0, 1, 1];
  here.forEach((yes, k) => { if (yes) ambulance(m, 2.66, 1.5 + k * 0.255, st.busy && k === 0, turn); });
  if (st.busy) m.add(2.03, 1.42, 0, 2.29, 1.56, 0.24, (p) => {
    // A patient going in on a stretcher, one of the crew at each end.
    const crew = [2.06, 2.27].map((x, k) => () => folk(p, x, 1.49, 0, 7 + k * 2, { shirt: '#2f9a8f', legs: '#2f9a8f', face: [1, 1.49], lamp: 0.8 })), [first, last] = p.visible('e') ? crew : crew.reverse(), ink = lampLit(p, 0.8);
    first();
    for (const x of [2.1, 2.23]) p.line(x, 1.49, 0, x, 1.49, 0.085, p.col('#8d959e'), Math.max(1, p.B * 0.01));
    p.box(2.09, 1.455, 0.085, 0.15, 0.07, 0.018, '#ffffff'); p.box(2.115, 1.46, 0.103, 0.12, 0.06, 0.025, '#8db9ea'); p.disc(2.102, 1.49, 0.118, 0.02, ink('#e0ac82'));
    last();
  });
}

// ---- The old building ----

// A tall front of the 1930s: windows stacked in slots between pale piers, under a stone cap.
function decoWall(p: Painter, side: Side, x: number, y: number, w: number, d: number, z0: number, z1: number, floors: number, salt: number, shut: boolean): void {
  const [pl, lo, hi] = span(side, x, y, w, d), f = p.shadeOf(side), n = Math.max(2, Math.round((hi - lo) / 0.165)), bw = (hi - lo - 0.05) / n, fh = (z1 - z0 - 0.12) / floors;
  for (let b = 0; b < n; b++) {
    const a = lo + 0.025 + b * bw + bw * 0.21, c = a + bw * 0.58;
    p.wall(side, pl, a, c, z0 + 0.045, z1 - 0.07, p.col(SPANDREL, f));
    for (let k = 0; k < floors; k++) p.wall(side, pl, a, c, z0 + 0.055 + (k + 0.12) * fh, z0 + 0.055 + (k + 0.8) * fh, shut && !p.night ? p.col('#d9ceb2', f * 0.93) : pane(p, side, salt + b * 7 + k * 31, 0.7, '#6d97ae'));
  }
  for (let b = 0; b <= n; b++) { const u = lo + 0.025 + b * bw; p.wall(side, pl, u - 0.013, u + 0.013, z0, z1, p.col(LIMESTONE, f)); }
  p.wall(side, pl, lo, hi, z1 - 0.062, z1 - 0.05, p.col('#cdb68b', f)); p.wall(side, pl, lo, hi, z1 - 0.05, z1, p.col(LIMESTONE, f));
  if (z0 === 0) p.wall(side, pl, lo, hi, 0, 0.05, p.col('#c9b78f', f));
}

function creamBrick(m: DistrictModel, st: Stage, now: Showing): void {
  const { turn } = now, shut = st.closed, on = (p: Painter) => staffLit(p) && !shut;
  const block = (x: number, y: number, z: number, w: number, d: number, h: number, floors: number, salt: number, more?: (p: Painter, s: Side) => void) => {
    m.solid(x, y, z, w, d, h, PALE_BRICK, { top: LIMESTONE, faces: allSides((p, s) => { decoWall(p, s, x, y, w, d, z, z + h, floors, salt, shut); more?.(p, s); }) });
    roofDeck(m, x, y, w, d, z + h, '#dccfb2', 0.035);
  };
  // The wings, each ending in round sun rooms.
  [0.12, 1.48].forEach((wx, i) => {
    block(wx, 0.35, 0, 0.5, 1.35, 0.8, 3, 10 + i * 40);
    const bow = [wx, 1.7, ...Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI; return [wx + 0.25 + Math.cos(a) * 0.25, 1.7 + Math.sin(a) * 0.25]; }).flat()];
    m.add(wx, 1.7, 0, wx + 0.5, 1.95, 0.72, (p) => wallRound(p, bow, 0, 0.72, LIMESTONE, (strip, f, _x, _y, k) => {
      strip(-0.01, 1.01, 0, 0.045, p.col('#c9b78f', f));
      for (let r = 0; r < 3; r++) {
        const z = 0.06 + r * 0.218;
        strip(-0.01, 1.01, z, z + 0.155, p.col('#7a6a4c', f));
        strip(0.05, 0.95, z + 0.006, z + 0.149, shut && !p.night ? p.col('#d9ceb2', f * 0.95) : on(p) ? p.lit((k + r) % 3 ? '#ffdf9a' : '#ffeec4') : p.col(p.night ? '#3f5a68' : '#8fb9c9', f * (0.96 + 0.08 * ((k + r) % 2))));
      }
    }, '#e3d8be'));
    m.mark(wx + 0.05, 1.7, 0.4, 0.2, 0.72);
  });
  // The middle, with a tall stone doorway.
  block(0.62, 0.2, 0, 0.86, 1.7, 1, 4, 90, (p, s) => {
    if (s !== 's') return;
    const f = p.shadeOf(s);
    p.wall(s, 1.9, 0.83, 1.27, 0, 1, p.col(LIMESTONE, f)); p.wall(s, 1.9, 0.83, 1.27, 0.93, 0.95, p.col('#d9c79c', f));
    for (let k = 0; k < 3; k++) p.wall(s, 1.9, 0.875 + k * 0.123, 0.975 + k * 0.123, 0.42, 0.88, shut && !p.night ? p.col('#d9ceb2', f) : on(p) ? p.lit('#ffe2a0') : p.col(p.night ? '#3f5a68' : '#7fa9bd', f));
    for (let k = 0; k < 3; k++) for (const z of [0.56, 0.71]) p.wall(s, 1.9, 0.875 + k * 0.123, 0.975 + k * 0.123, z, z + 0.012, p.col('#8a7a58', f));
    p.wall(s, 1.9, 0.9, 1.2, 0, 0.27, on(p) ? p.lit('#fff0c8') : p.col(shut ? '#7a6248' : '#8fbccb', f));
    for (const u of [0.9, 1.0, 1.1, 1.2]) p.wall(s, 1.9, u - 0.008, u + 0.008, 0, 0.27, p.col('#7a5a3a', f));
  });
  m.add(0.8, 1.9, 0, 1.3, 2.08, 0.06, (p) => { p.box(0.84, 1.9, 0, 0.42, 0.17, 0.02, '#e9dfc8'); p.box(0.86, 1.9, 0.02, 0.38, 0.12, 0.02, '#f1e8d3'); });
  m.add(0.8, 1.9, 0.29, 1.3, 2.1, 0.36, (p) => p.box(0.8, 1.9, 0.29, 0.5, 0.2, 0.05, HEART, { top: LIMESTONE }));
  m.pool(1.05, 2.1, 0.5, 0.4, true);
  // The tower steps up to a lantern with a copper cap.
  block(0.72, 0.45, 1, 0.66, 1.2, 0.42, 2, 140);
  m.solid(0.8, 0.62, 1.42, 0.5, 0.86, 0.4, PALE_BRICK, { top: LIMESTONE, faces: allSides((p, s) => {
    const [pl, lo, hi] = span(s, 0.8, 0.62, 0.5, 0.86), f = p.shadeOf(s), mid = (lo + hi) / 2;
    p.wall(s, pl, lo, hi, 1.77, 1.82, p.col(LIMESTONE, f)); p.wall(s, pl, lo, lo + 0.05, 1.42, 1.82, p.col(LIMESTONE, f)); p.wall(s, pl, hi - 0.05, hi, 1.42, 1.82, p.col(LIMESTONE, f));
    wallDisc(p, s, pl, mid, 1.595, 0.165, p.col('#cdb68b', f), 28); wallDisc(p, s, pl, mid, 1.595, 0.15, on(p) ? p.lit('#fff3dc') : p.col('#fffaf0', f * 1.04), 28);
    emblem(p, s, pl, mid, 1.59, 0.105, turn, on(p));
  }) });
  roofDeck(m, 0.8, 0.62, 0.5, 0.86, 1.82, '#dccfb2', 0.03);
  m.solid(0.88, 0.79, 1.82, 0.34, 0.52, 0.17, LIMESTONE, { top: COPPER, faces: allSides((p, s) => { const [pl, lo, hi] = span(s, 0.88, 0.79, 0.34, 0.52), n = Math.round((hi - lo) / 0.085), w = (hi - lo) / n; for (let k = 0; k < n; k++) p.wall(s, pl, lo + (k + 0.2) * w, lo + (k + 0.8) * w, 1.84, 1.97, on(p) ? p.lit('#ffdf9a') : p.col('#7fa9bd', p.shadeOf(s))); }) });
  m.box(0.86, 0.77, 1.99, 0.38, 0.56, 0.035, COPPER); m.box(0.94, 0.88, 2.025, 0.22, 0.34, 0.045, COPPER); m.box(1.0, 0.98, 2.07, 0.1, 0.14, 0.05, COPPER);
  // Out on the roof of the east wing, patients take the sun.
  if (!shut) for (let k = 0; k < 4; k++) lounger(m, 1.64 + (k % 2) * 0.2, 0.72 + Math.floor(k / 2) * 0.2, false, k === 2 && !st.busy ? '#ffffff' : ROBES[k], k === 2 && !st.busy ? 0 : k + 1, 0.8);
  umbrella(m, 1.73, 1.28, 0.12, HEART, !shut, true, 0.8); hvac(m, 1.6, 0.42, 0.8, 0.2, 0.13); hvac(m, 0.28, 0.5, 0.8, 0.2, 0.14); hvac(m, 0.26, 0.9, 0.8, 0.16, 0.12);
}

// ---- The new building ----

// Look 1: a long white bed tower with round ends and blue-green glass, set back on a broad base that has
// a garden on its roof, and a landing pad on top like a saucer.
function whiteTower(m: DistrictModel, st: Stage, { turn }: Showing, gale: Folk['gale']): void {
  const shut = st.closed, on = (p: Painter) => staffLit(p) && !shut, WHITE = '#fafbf9';
  const base = roundRect(0.12, 0.24, 1.86, 1.66, [0.14, 0.14, 0.3, 0.36], 0.115), slab = roundRect(0.2, 0.34, 1.7, 0.64, [0.32, 0.32, 0.32, 0.32], 0.105);
  const glass = (p: Painter, f: number, k: number, share: number) => shut && !p.night ? p.col('#c3d3d0', f)
    : on(p) && hash01(k, 7, 4) < share ? p.lit(['#ffe2a0', '#fff1cc', '#ffd98a'][k % 3]) : p.col(mix('#2b9a9c', '#a6e4dd', 0.15 + 0.5 * hash01(k, 3, 6)), p.night ? 0.8 : f * 1.06);
  m.add(0.12, 0.24, 0, 1.98, 1.9, 0.5, (p) => wallRound(p, base, 0, 0.5, WHITE, (strip, f, _x, _y, k) => {
    strip(-0.01, 1.01, 0, 0.04, p.col('#8fa3a5', f));
    for (const [z, r] of [[0.075, 0], [0.285, 1]]) { strip(-0.01, 1.01, z, z + 0.15, p.col('#1f7476', f)); strip(0.05, 0.95, z + 0.007, z + 0.143, glass(p, f, k * 2 + r, 0.85)); }
  }, '#e6eae6'));
  m.mark(0.12, 0.24, 1.86, 1.36, 0.5); m.mark(0.4, 1.6, 1.3, 0.3, 0.5);
  // The front hall: a drum of glass under an orange brim.
  const drum = (r: number) => [1.05 - r, 1.9, ...Array.from({ length: 11 }, (_, k) => { const a = k / 10 * Math.PI; return [1.05 + Math.cos(a) * r, 1.9 + Math.sin(a) * r]; }).flat()];
  m.add(0.79, 1.9, 0, 1.31, 2.16, 0.3, (p) => wallRound(p, drum(0.25), 0, 0.3, WHITE, (strip, f, _x, my, k) => { strip(0.04, 0.96, my > 2.12 ? 0.006 : 0.03, 0.285, shut ? p.col('#b7c4c2', f) : on(p) ? p.lit('#fff0c8') : p.col(k % 2 ? '#8fd3d0' : '#7cc6c5', f * 1.04)); }));
  m.add(0.72, 1.9, 0.3, 1.38, 2.23, 0.345, (p) => wallRound(p, drum(0.325), 0.3, 0.345, HEART, (strip) => { if (on(p)) strip(-0.02, 1.02, 0.3, 0.345, p.lit('#ff9a52')); }, '#fffdf8'));
  m.add(0.79, 1.9, 0.345, 1.31, 2.16, 0.62, (p) => wallRound(p, drum(0.25), 0.345, 0.62, WHITE, (strip, f, _x, _y, k) => { strip(0.05, 0.95, 0.36, 0.59, shut ? p.col('#b7c4c2', f) : on(p) ? p.lit(k % 2 ? '#ffe2a0' : '#fff1cc') : p.col(k % 2 ? '#8fd3d0' : '#7cc6c5', f * 1.04)); }, '#eef1ee'));
  m.mark(0.86, 1.9, 0.38, 0.22, 0.6); m.pool(1.05, 2.2, 0.5, 0.42, true);
  // The garden on the base.
  m.add(0.2, 1.05, 0.5, 1.92, 1.86, 0.5, (p) => {
    p.flat(0.26, 1.1, 0.503, 0.6, 0.62, p.col('#8fd077')); p.flat(1.24, 1.1, 0.503, 0.56, 0.5, p.col('#8fd077'));
    for (const [x, y, w, d] of [[0.88, 1.1, 0.34, 0.76], [0.26, 1.36, 1.54, 0.09]]) p.flat(x, y, 0.505, w, d, p.col('#ece4d2'));
  });
  tree(m, 0.36, 1.2, 1, 0.5, 4, 0.5); tree(m, 1.72, 1.2, 1, 0.52, 9, 0.5); planter(m, 0.27, 1.76, 0.5, 0.06, '#ef5a86', '#f1ede2', 0.5); planter(m, 1.24, 1.64, 0.4, 0.06, '#ffb23f', '#f1ede2', 0.5);
  umbrella(m, 0.62, 1.25, 0.11, HEART, !shut, true, 0.5); umbrella(m, 1.46, 1.24, 0.11, '#3f86e0', !shut, true, 0.5);
  if (!shut) {
    [0.48, 0.62, 0.76].forEach((x, k) => lounger(m, x, 1.6, false, ROBES[(k + 1) % 5], k === 1 && !st.busy ? 0 : k + 1, 0.5));
    patient(m, 1.0, 1.32, 61, { robe: 1 }, gale, 0.5); patient(m, 1.62, 1.41, 67, { robe: 0, aid: 'drip' }, gale, 0.5); if (st.busy) { patient(m, 1.12, 1.62, 71, { robe: 4 }, gale, 0.5); patient(m, 1.3, 1.4, 74, { robe: 3 }, gale, 0.5); }
  }
  // Six floors of beds, and a white spine front and back that carries the heart.
  m.add(0.2, 0.34, 0.5, 1.9, 0.98, 1.72, (p) => wallRound(p, slab, 0.5, 1.72, WHITE, (strip, f, _x, _y, k) => {
    for (let r = 0; r < 6; r++) { const z = 0.535 + r * 0.196; strip(-0.01, 1.01, z, z + 0.125, p.col('#1f7476', f)); strip(0.05, 0.95, z + 0.006, z + 0.119, glass(p, f, k * 6 + r + 50, 0.66)); }
  }, '#e6eae6'));
  m.mark(0.36, 0.34, 1.38, 0.64, 1.72); m.mark(0.22, 0.46, 1.66, 0.4, 1.72);
  for (const [y, s] of [[0.98, 's'], [0.29, 'n']] as const) m.box(0.89, y, 0.5, 0.32, 0.05, 1.3, WHITE, { faces: allSides((p, q) => {
    if (q !== s) return;
    const pl = s === 's' ? y + 0.05 : y, f = p.shadeOf(q);
    if (on(p)) p.wall(q, pl, 0.89, 1.21, 1.3, 1.8, p.lit('#fff6e6'));
    for (const u of [0.95, 1.05, 1.15]) p.wall(q, pl, u - 0.02, u + 0.02, 0.56, 1.24, on(p) ? p.lit('#ffe2a0') : p.col('#7cc6c5', f));
    emblem(p, q, pl, 1.05, 1.54, 0.128, turn, on(p));
  }) });
  // The pad stands clear of the roof on splayed legs.
  const X = 1.05, Y = 0.655;
  m.add(0.61, 0.345, 1.72, 1.49, 0.975, 1.79, (p) => { p.box(0.9, 0.5, 1.72, 0.3, 0.3, 0.06, '#d3d9d7'); p.box(0.4 + 0.24, 0.56, 1.72, 0.14, 0.12, 0.05, '#c3cac8'); p.box(1.32, 0.56, 1.72, 0.14, 0.12, 0.05, '#c3cac8'); });
  m.add(X - 0.45, Y - 0.45, 1.8, X + 0.45, Y + 0.45, 1.975, (p) => {
    const legs = Array.from({ length: 8 }, (_, k) => k / 8 * TAU + 0.2).sort((a, b) => depth(p, Math.cos(a), Math.sin(a)) - depth(p, Math.cos(b), Math.sin(b)));
    for (const a of legs) p.line(X + Math.cos(a) * 0.17, Y + Math.sin(a) * 0.17, 1.76, X + Math.cos(a) * 0.38, Y + Math.sin(a) * 0.38, 1.92, p.col('#ffffff', 0.86), Math.max(1, p.B * 0.016));
    p.disc(X, Y, 1.918, 0.445, p.rgba('#c9d4d6', 0.6));
    p.cylinder(X, Y, 1.925, 1.96, 0.4, '#e9edeb', false);
    p.disc(X, Y, 1.96, 0.4, p.col('#4f8086')); p.disc(X, Y, 1.961, 0.345, p.col('#f4f6f2')); p.disc(X, Y, 1.962, 0.315, p.col('#4f8086'));
    padHeart(p, X, Y, 1.963, 0.17, staffLit(p) ? p.lit('#ff9a4a', 0.9) : p.col(HEART));
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU, x = X + Math.cos(a) * 0.4, y = Y + Math.sin(a) * 0.4, lit = p.night && p.lights && (st.event ? blink(turn, 0.5, (k % 2) * 0.5) : true);
      if (lit) glowAt(p, x, y, 1.965, 0.075, '#7dffb0', 0.6);
      p.disc(x, y, 1.965, 0.012, lit ? p.lit('#b9ffd2') : p.col('#cfd8d5'));
    }
  });
  m.mark(X - 0.34, Y - 0.34, 0.68, 0.68, 1.96);
}

// A round pond with a jet, lilies and two ducks going about their business.
function pond(m: DistrictModel, x: number, y: number, r: number, turn: number, still: boolean): void {
  m.add(x - r, y - r, 0, x + r, y + r, 0.3, (p) => {
    p.disc(x, y, 0.006, r, p.col('#ece4d2')); p.disc(x, y, 0.008, r * 0.88, p.col('#3f97ae')); p.disc(x + 0.01, y + 0.01, 0.009, r * 0.84, p.night && !still ? p.lit('#55b9cc', 0.8) : p.col(C.water));
    for (const [a, q, k] of [[0.5, 0.62, 0], [0.8, 0.7, 1], [2.6, 0.66, 0], [3.9, 0.6, 1], [4.2, 0.7, 0]]) { const lx = x + Math.cos(a) * r * q, ly = y + Math.sin(a) * r * q; p.disc(lx, ly, 0.011, r * 0.1, p.col('#5fae5a')); if (k) p.disc(lx, ly, 0.02, r * 0.045, p.col('#f7a8c4')); }
    if (!still) for (let k = 0; k < 2; k++) { const t = (k + turn) / 2, q = r * (0.12 + 0.5 * t), pts: number[] = []; for (let j = 0; j < 20; j++) pts.push(x + Math.cos(j / 20 * TAU) * q, y + Math.sin(j / 20 * TAU) * q, 0.012); p.strokePoly(pts, p.rgba('#ffffff', 0.6 * (1 - t)), Math.max(0.7, p.B * 0.007), true); }
    const g = ctx(p), duck = (a: number) => {
      const dx = x + Math.cos(a) * r * 0.5, dy = y + Math.sin(a) * r * 0.5, X = p.X(dx, dy), Y = p.Y(dx, dy, 0.012), u = 0.024 * p.B, s = p.X(dx - Math.sin(a), dy + Math.cos(a)) > X ? 1 : -1;
      g.fillStyle = p.col('#ffffff'); g.beginPath(); g.ellipse(X, Y - u * 0.4, u, u * 0.55, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(X + s * u * 0.75, Y - u * 1.15, u * 0.42, 0, TAU); g.fill();
      g.fillStyle = p.col('#f5a623'); g.fillRect(X + s * u * 1.1 - (s < 0 ? u * 0.45 : 0), Y - u * 1.2, u * 0.45, u * 0.24);
    };
    const sail = 0.05 * Math.sin(turn * TAU);
    duck(1.9 + sail); duck(2.35 + sail);
    if (!still) { const X = p.X(x, y), Y = p.Y(x, y, 0.012), h = (0.2 + 0.015 * Math.sin(turn * TAU)) * p.zk; g.strokeStyle = p.rgba('#ffffff', p.night ? 0.6 : 0.9); g.lineWidth = Math.max(0.9, p.B * 0.011); for (const d of [-1, -0.4, 0.4, 1]) { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + d * 0.03 * p.B, Y - h * 1.5, X + d * 0.075 * p.B, Y - h * 0.1); g.stroke(); } }
  });
}

function hospital(m: DistrictModel, v: number, st: Stage, now: Showing): void {
  const { turn, scene } = now, step = Math.round(turn * 4), shut = st.closed, old = v === 0, pad: [number, number] = old ? [2.5, 2.56] : [1.05, 0.655];
  const gale: Folk['gale'] = st.event ? [pad[0], pad[1], turn] : undefined;
  lot(m, C.lawn, (p) => {
    p.flat(2.0, 0.03, 0.004, 0.97, 1.28, p.col('#dcd5c6')); p.flat(2.0, 1.3, 0.0042, 0.97, 0.86, p.col('#777d85'));
    p.disc(2.5, 0.5, 0.0045, 0.46, p.col('#8b9097'));
    lines(p, [2.42, 1.375, 2.94, 1.375, 2.42, 1.63, 2.94, 1.63, 2.42, 1.885, 2.94, 1.885, 2.42, 2.14, 2.94, 2.14], 0.005, '#f4f1ea', 0.012);
    for (let k = 0; k < 6; k++) lines(p, [2.03 + k * 0.05, 1.68, 2.08 + k * 0.05, 1.98], 0.005, '#f2b91d', 0.01);
    trail(p, [1.05, 1.92, 1.05, 2.97], 0.26, 0.0046, p.col('#e6dcc6')); trail(p, old ? [0.12, 2.3, 1.9, 2.3] : [0.12, 2.36, 2.4, 2.36], 0.12, 0.0045, p.col('#e6dcc6')); trail(p, [0.5, 2.33, 0.42, 2.62, 0.62, 2.84, 1.05, 2.86], 0.1, 0.0045, p.col('#e6dcc6'));
    if (old) {
      p.disc(2.5, 2.56, 0.0046, 0.38, p.col('#cfd2d0')); p.disc(2.5, 2.56, 0.005, 0.345, p.col('#4f8086')); p.disc(2.5, 2.56, 0.0052, 0.29, p.col('#f4f3ee')); p.disc(2.5, 2.56, 0.0054, 0.265, p.col('#4f8086'));
      padHeart(p, 2.5, 2.56, 0.0056, 0.14, staffLit(p) ? p.lit('#ff9a4a', 0.9) : p.col(HEART));
    }
  });
  if (old) creamBrick(m, st, now); else whiteTower(m, st, now, gale);
  emergency(m, st, now);
  parking(m, scene === 1 ? 11.6 : 1.3, shut ? 0.08 : scene === 1 ? 0.97 : st.busy ? 0.95 : 0.7, turn, scene === 1);
  if (old) for (let k = 0; k < 8; k++) {
    const x = 2.5 + Math.cos(k / 8 * TAU) * 0.36, y = 2.56 + Math.sin(k / 8 * TAU) * 0.36;
    m.add(x - 0.012, y - 0.012, 0, x + 0.012, y + 0.012, 0.03, (p) => { const lit = p.night && p.lights && (st.event ? blink(turn, 0.5, (k % 2) * 0.5) : true); if (lit) glowAt(p, x, y, 0.02, 0.07, '#7dffb0', 0.6); p.disc(x, y, 0.02, 0.012, lit ? p.lit('#b9ffd2') : p.col('#dfe4e2')); });
  } else pond(m, 2.46, 2.6, 0.31, turn, shut);
  // The garden.
  tree(m, 0.09, 2.14, 1, 0.8, 3); tree(m, 0.62, 2.13, 1, 0.6, 8); tree(m, 1.5, 2.16, 1, 0.7, 14); tree(m, 0.1, 2.9, 2, 0.6, 6);
  if (!old) tree(m, 2.05, 2.56, 1, 0.55, 12);
  flowerBed(m, 0.79, 2.6, 0.13, ['#ffd23f', '#ef5a86', '#f7f3ea']); flowerBed(m, 1.5, 2.64, 0.15, ['#ffffff', '#ff8a3c', '#b98be6']);
  bench(m, 0.28, 2.45, true); bench(m, 1.75, 2.46, true);
  for (const x of [0.88, 1.22]) lampPost(m, x, 2.43, 0.36, true);
  lampPost(m, 2.08, 1.24, 0.42, true); lampPost(m, 2.08, 2.2, 0.42, true);
  if (st.event) {
    const bob = 0.02 * Math.sin(turn * TAU), [x, y] = pad, z = old ? 0 : 1.975;
    m.add(x - 0.45, y - (old ? 0.36 : 0.45), z, x + 0.45, y + 0.39, z + 0.02, (p) => downwash(p, x, y, z + (old ? 0.012 : -0.01), old ? 0.24 : 0.2, turn));
    m.add(x - 0.45, y - (old ? 0.36 : 0.45), z + (old ? 0.24 : 0.02), x + 0.45, y + 0.39, z + (old ? 0.72 : 0.46), (p) => helicopter(p, turned(x, y, -0.5), z + (old ? 0.33 : 0.1) + bob, turn));
    if (old) m.shade(2.3, 2.42, 0.4, 0.28, 0.3);
  }
  if (shut) return;
  const inn: [number, number] = [1.05, 1.6];
  patient(m, 0.5, 2.47, 4, { robe: 0, aid: 'drip' }, gale); patient(m, 0.63, 2.73, 11, { robe: 1 }, gale); patient(m, 1.36, 2.45, 19, { robe: 2 }, gale); patient(m, 0.42, 2.78, 26, { robe: 3, aid: 'chair' }, gale); patient(m, 1.72, 2.76, 35, { robe: 4, aid: 'drip' }, gale);
  if (st.busy) { patient(m, 1.32, 2.82, 41, { robe: 3 }, gale); patient(m, 0.2, 2.64, 47, { robe: 2 }, gale); patient(m, 1.84, 2.6, 52, { robe: 0 }, gale); }
  caller(m, 1.0, 2.62, 6, inn, step, gale); caller(m, 1.1, 2.88, 13, inn, step, gale);
  if (st.busy) { caller(m, 1.11, 2.5, 20, inn, step, gale); caller(m, 0.99, 2.78, 28, inn, step, gale); caller(m, 1.02, 2.34, 33, inn, step, gale); }
  if (scene === 1) expedition(m, 2.33, 1.11, turn);
}

export const HOSPITAL = defineDistrict({
  key: 'hospital', name: 'General Hospital', family: 'services', size: 3, height: 3.32, variants: 2, frames: 4, beat: 0.35, scenes: 2,
  stages: ['Visitors with flowers, patients out in the garden', 'Ambulances in every bay', 'Dark, the emergency doors shut', 'A helicopter lands, and hair and gowns stream in its wind'],
  front: 'The main doors and the garden face +y; the ambulances come in on the east side.',
  lit: 'staff',
  build: hospital,
});
