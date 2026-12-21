/* Reversible facades for G5.3's BuildingAppearance.setTreatment (src/view/building-art.ts).

   - Smokestack Lofts A: a home in the smoke repainted as an artists' loft: matte-black walls,
     steel-framed windows with canvases, warm string lights, a bike by the door and, on the first
     loft, LOFTS in brush paint (scripts/factory-row/facades.js at a091941). The loft is built
     from the home's own massing for its current look, so a House keeps growing underneath and
     shows a Cottage, Family Home or Townhouses loft; the shadows, picking and selection stay the
     home's, since no treatment supplies massing.
   - Complaints A: the Department of Complaints counter and sign on an Office lobby, and the
     furnace mouth on the Factory, both painted over the real building (drawBase).

   Each definition is shared and frozen: one per base model, side and sign, so identical sites
   share sprites. setTreatment(building, null) reveals the building as it is now. These are
   pictures only: nothing here is saved, and the adaptation owner reapplies a treatment to the
   replacement record after Undo, a conversion or a load. */
import { BT, BUILDINGS } from '../../core/config.js';
import { hash01, hashInt } from '../../core/util.js';
import { lookLevel, lookVariant } from '../../core/look.ts';
import type { BuildingTreatment } from '../building-art.ts';
import { FarmModel, paintParts, type Painter } from '../farms/model.ts';
import { allSides, onWall, span, type Side } from '../farms/outcome-parts.ts';
import { houseMassing } from '../houses/house-sprites.ts';
import { buildingViewBoxes } from '../sprites.js';
import { BULBS, CANVASES, LOFT_BLACK, LOFT_ROOF_TOP, LOFT_ROOFS, SIGN_PAINT, STEEL } from './palette.ts';

export type { Side };
export const SIDES: readonly Side[] = ['n', 'e', 's', 'w'];
type G = CanvasRenderingContext2D;
type Box = readonly [number, number, number, number, number];   // x, y, w, d, h (local, facing 0)

// ---- Shared loft details (the playtest's, made complete for every rotation) ------------------

function lettering(p: Painter, side: Side, plane: number, u: number, w: number, z: number, h: number,
  text: string, ink: string, brush = false): void {
  const [ax, ay] = onWall(side, plane, u - w / 2), [bx, by] = onWall(side, plane, u + w / 2);
  const x = p.X(ax, ay), y = p.Y(ax, ay, z), dx = p.X(bx, by) - x, dy = p.Y(bx, by, z) - y;
  const g = p.g as G;
  g.save();
  g.translate(x + dx / 2, y + dy / 2);
  g.font = brush ? 'bold 90px "Ink Free", "Segoe Print", cursive' : '800 90px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const width = g.measureText(text).width || 1;
  // Text runs left to right on screen whichever way the wall is seen.
  const scale = (dx < 0 ? -1 : 1) / width;
  g.transform(dx * scale, dy * scale, 0, h * p.zk / 100, 0, 0);
  g.fillStyle = ink;
  g.fillText(text, 0, 0);
  g.restore();
}

// Steel-framed panes across a wall from a to b: sky by day, warm bulbs at night when someone is
// home, and canvases on easels behind some of them.
function glass(p: Painter, side: Side, plane: number, a: number, b: number, bottom: number, top: number,
  columns: number, seed: number): void {
  const width = (b - a + 0.03) / columns, h = top - bottom, steel = p.col(STEEL);
  for (let c = 0; c < columns; c++) {
    const x = a + c * width, w = width - 0.03, v = hash01(c + seed, 3, 77);
    const lit = !!p.night && !!p.lights && v < 0.85;
    const fill = p.night ? (lit ? BULBS[hashInt(c, seed, 5) % 4] : p.col('#6f8796', 0.5))
      : p.col('#b4c9d2', p.shadeOf(side) * (0.92 + v * 0.12));
    p.wall(side, plane, x, x + w, bottom, top, steel);
    p.wall(side, plane, x + 0.014, x + w - 0.014, bottom + 0.014, top - 0.014, fill);
    if (v < 0.45 || (seed === 1 && !c)) {
      const color = CANVASES[hashInt(c + seed, 0, 11) % CANVASES.length];
      const paint = lit ? p.lit(color, 0.92) : p.col(color, p.night ? 0.6 : p.shadeOf(side));
      p.wall(side, plane, x + w * 0.14, x + w * 0.6, bottom + 0.015, bottom + h * 0.63, paint);
    }
    for (let k = 1; k < 3; k++) {
      const post = x + w * k / 3;
      p.wall(side, plane, post - 0.008, post + 0.008, bottom, top, steel);
    }
    p.wall(side, plane, x, x + w, bottom + h * 0.5, bottom + h * 0.5 + 0.015, steel);
  }
}

// A string of warm bulbs sagging along a wall at height z. Bulbs glow at night when someone is home.
function stringLights(p: Painter, side: Side, plane: number, a: number, b: number, z: number): void {
  if (!p.visible(side) || b - a < 0.08) return;
  const g = p.g as G, n = Math.max(2, Math.round((b - a) / 0.092)), r = Math.max(0.7, p.B * 0.014);
  const glow = !!p.night && !!p.lights;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const [x, y] = onWall(side, plane, a + (b - a) * i / n);
    const sx = p.X(x, y), sy = p.Y(x, y, z - 0.06 * Math.sin(Math.PI * i / n));
    if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy);
  }
  g.strokeStyle = p.col(STEEL);
  g.lineWidth = Math.max(0.65, p.B / 180);
  g.stroke();
  for (let i = 0; i <= n; i++) {
    const [x, y] = onWall(side, plane, a + (b - a) * i / n);
    const sx = p.X(x, y), sy = p.Y(x, y, z - 0.06 * Math.sin(Math.PI * i / n));
    if (glow) {
      g.fillStyle = 'rgba(255,203,80,0.32)';
      g.beginPath(); g.arc(sx, sy + r, r * 2.8, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = glow || !p.night ? BULBS[i % 4] : p.col('#6d6a63');
    g.beginPath(); g.arc(sx, sy + r, r, 0, Math.PI * 2); g.fill();
  }
}

// A bicycle leaning on a wall, its wheels along the wall.
function bike(p: Painter, x: number, y: number, z: number, side: Side): void {
  const g = p.g as G, r = Math.max(0.7, 0.04 * p.zk);
  const along = side === 'n' || side === 's';
  const xx = x + (along ? 0.14 : 0), yy = y + (along ? 0 : -0.14);
  const x0 = p.X(x, y), y0 = p.Y(x, y, z + 0.04), x1 = p.X(xx, yy), y1 = p.Y(xx, yy, z + 0.04);
  g.lineWidth = Math.max(0.7, p.B / 140);
  g.strokeStyle = p.col(STEEL);
  for (const [sx, sy] of [[x0, y0], [x1, y1]]) {
    g.beginPath(); g.ellipse(sx, sy, r * 0.8, r, 0, 0, Math.PI * 2); g.stroke();
  }
  g.strokeStyle = p.col('#e04848');
  g.beginPath(); g.moveTo(x0, y0); g.lineTo((x0 + x1) / 2, (y0 + y1) / 2 - r * 1.2);
  g.lineTo(x1, y1); g.lineTo(x1, y1 - r * 1.5); g.stroke();
}

// A sign on both end walls, so the first loft is labeled from every side the camera turns to.
function sign(p: Painter, x: number, y: number, w: number, d: number, z: number, h: number): void {
  for (const side of ['e', 'w'] as const) {
    if (!p.visible(side)) continue;
    const [plane, a, b] = span(side, x, y, w, d);
    lettering(p, side, plane, (a + b) / 2, b - a - 0.06, z, h, 'LOFTS', p.night ? p.col(SIGN_PAINT, 1.35) : SIGN_PAINT, true);
  }
}

// ---- Lofts --------------------------------------------------------------------------------

// The home's massing for this look, in local coordinates at facing 0.
function localMassing(type: number, baseLook: number): Box[] {
  if (type === BT.HOUSE) return houseMassing(baseLook).map((b) => [b[0], b[1], b[2], b[3], b[4]] as Box);
  return buildingViewBoxes(baseLook & ~3, 0).map(([x0, y0, x1, y1, h]: number[]) => [x0, y0, x1 - x0, y1 - y0, h] as Box);
}

// A House-sized loft over one massing box. Low boxes (a porch, wing or garage) become a flat
// studio with a roll-up door; Cottage and Family Home boxes get a gable; Townhouses a flat roof.
function houseLoft(m: FarmModel, box: Box, vc: number, main: boolean, signed: boolean): void {
  const [x, y, w, d, h] = box, x1 = x + w, y1 = y + d;
  if (h < 0.5 && Math.min(w, d) < 0.2) {
    // A porch becomes a steel canopy on posts, strung with bulbs.
    const posts: [number, number][] = [[x + 0.02, y + 0.02], [x1 - 0.02, y + 0.02], [x + 0.02, y1 - 0.02], [x1 - 0.02, y1 - 0.02]];
    for (const [px, py] of posts) {
      m.add(px - 0.015, py - 0.015, 0, px + 0.015, py + 0.015, h - 0.03, (p) => p.line(px, py, 0, px, py, h - 0.03, p.col(STEEL), Math.max(1, p.B / 90)));
    }
    m.add(x, y, h - 0.03, x1, y1, h, (p) => {
      p.box(x, y, h - 0.03, w, d, 0.03, '#3a3c41', { top: '#4a4d53' });
      for (const side of SIDES) {
        const [plane, a, b] = span(side, x, y, w, d);
        stringLights(p, side, plane, a, b, h - 0.035);
      }
    });
    return;
  }
  if (h < 0.5) {
    m.box(x, y, 0, w, d, h, LOFT_BLACK, {
      top: LOFT_ROOF_TOP,
      faces: allSides((p: Painter, side: Side) => {
        const [plane, a, b] = span(side, x, y, w, d);
        if (side === 's' || side === 'n') {
          p.wall(side, plane, a + 0.03, b - 0.03, 0, h * 0.72, p.col('#5b6168', p.shadeOf(side)));
          for (let z = 0.04; z < h * 0.72; z += 0.045) p.wall(side, plane, a + 0.03, b - 0.03, z, z + 0.008, p.col(STEEL));
        } else glass(p, side, plane, a + 0.03, b - 0.03, 0.05, Math.min(h - 0.05, 0.3), 1, vc + 21);
        stringLights(p, side, plane, a, b, h - 0.015);
      }),
    });
    return;
  }
  const flat = h >= 1;
  const rh = flat ? 0.04 : Math.min(0.27, 0.42 * h), wall = h - rh;
  const floors = Math.max(1, Math.round((wall - 0.04) / 0.3)), floor = (wall - 0.04) / floors;
  const door = x + w * (vc % 3 === 0 ? 0.25 : 0.72);
  m.box(x, y, 0, w, d, flat ? h : wall, LOFT_BLACK, {
    top: LOFT_ROOF_TOP,
    faces: allSides((p: Painter, side: Side) => {
      const [plane, lo, hi] = span(side, x, y, w, d);
      const labeled = signed && (side === 'e' || side === 'w');
      for (let k = 0; k < floors; k++) {
        if (labeled && k === Math.min(1, floors - 1)) continue;
        const z0 = 0.06 + k * floor, z1 = z0 + floor * 0.82, columns = Math.max(1, Math.round((hi - lo) / 0.5));
        if (main && side === 's' && k === 0) {
          p.wall(side, plane, door - 0.05, door + 0.05, 0, 0.22, p.col(STEEL));
          const left = door < x + w / 2;
          glass(p, side, plane, left ? door + 0.08 : lo + 0.04, left ? hi - 0.04 : door - 0.08, z0, z1, 1, vc + 2);
        } else glass(p, side, plane, lo + 0.05, hi - 0.05, z0, z1, columns, vc + 9 + k * 13 + (side === 's' ? 1 : 7));
      }
      stringLights(p, side, plane, lo, hi, wall - 0.02);
      if (flat) stringLights(p, side, plane, lo, hi, 0.34);
    }),
  });
  if (flat) {
    m.add(x + 0.1, y + 0.12, h, x + 0.3, y + 0.3, h + 0.07, (p) => {
      p.box(x + 0.1, y + 0.12, h, 0.2, 0.18, 0.05, '#55585e');
      p.box(x + 0.13, y + 0.15, h + 0.05, 0.14, 0.12, 0.015, '#7d9fb8');
    });
  } else {
    m.add(x - 0.05, y - 0.05, wall, x1 + 0.05, y1 + 0.05, h, (p) =>
      p.gable(x, y, wall, w, d, rh, LOFT_ROOFS[vc % LOFT_ROOFS.length], LOFT_BLACK, 0.05, w >= d ? 'x' : 'y'));
  }
  if (main) {
    m.add(door + 0.03, y1 + 0.02, 0, door + 0.2, y1 + 0.09, 0.12, (p) => { if (p.visible('s')) bike(p, door + 0.05, y1 + 0.05, 0, 's'); });
  }
  if (signed && main) {
    const z = Math.min(1, floors - 1);
    m.add(x - 0.01, y - 0.01, 0, x1 + 0.01, y1 + 0.01, wall, (p) =>
      sign(p, x, y, w, d, 0.06 + z * floor + floor * 0.42, Math.min(0.2, floor * 0.72)));
  }
}

// Steel-and-glass loft flats over an Apartments block or one High-Rise tower, from z = base.
function flats(m: FarmModel, box: Box, base: number, signed: boolean): void {
  const [x, y, w, d, top] = box, x1 = x + w, y1 = y + d;
  const height = top - (base ? 0.15 : 0.1);
  const floors = Math.max(4, Math.round((height - base - 0.36) / 0.27) - 1), floor = (height - base - 0.36) / floors;
  m.box(x, y, base, w, d, height - base, LOFT_BLACK, {
    top: LOFT_ROOF_TOP,
    faces: allSides((p: Painter, side: Side) => {
      const [plane, a, b] = span(side, x, y, w, d), labeled = signed && (side === 'e' || side === 'w');
      glass(p, side, plane, a + 0.05, b - 0.05, base + 0.04, base + 0.29, 2, 3);
      for (let row = 0; row < floors; row++) {
        if (labeled && row === 0) continue;
        const z = base + 0.34 + (row + 0.08) * floor;
        glass(p, side, plane, a + 0.05, b - 0.05, z, z + floor * 0.8, 2, row * 13 + (side === 's' || side === 'n' ? 1 : 7));
      }
      stringLights(p, side, plane, a + 0.02, b - 0.02, base + 0.33);
      stringLights(p, side, plane, a + 0.02, b - 0.02, height - 0.025);
      if (labeled && p.visible(side)) {
        lettering(p, side, plane, (a + b) / 2, b - a - 0.12, base + 0.34 + floor / 2, floor * 0.9,
          'LOFTS', p.night ? p.col(SIGN_PAINT, 1.35) : SIGN_PAINT, true);
      }
    }),
  });
  // Balconies with bikes on every other floor, on all four sides.
  for (let row = 1; row < floors; row += 2) {
    const z = base + 0.34 + row * floor;
    for (const side of SIDES) {
      const along = side === 's' || side === 'n', far = side === 's' || side === 'e';
      const bw = along ? 0.25 : 0.09, bd = along ? 0.09 : 0.25;
      const a = along ? (far ? x + 0.09 : x1 - 0.09 - bw) : (far ? x1 : x - bw);
      const b = along ? (far ? y1 : y - bd) : (far ? y + 0.09 : y1 - 0.09 - bd);
      m.add(a, b, z - 0.025, a + bw, b + bd, z + 0.13, (p) => {
        p.box(a, b, z - 0.025, bw, bd, 0.025, '#55585e');
        const railPlane = side === 's' ? b + bd : side === 'n' ? b : side === 'e' ? a + bw : a;
        const [lo, hi] = along ? [a, a + bw] : [b, b + bd];
        p.wall(side, railPlane, lo, hi, z, z + 0.055, p.rgba(STEEL, 0.85));
        if (p.visible(side)) bike(p, along ? a + 0.05 : a + bw / 2, along ? b + bd / 2 : b + 0.19, z, side);
      });
    }
  }
  m.box(x + 0.14, y + 0.14, height, 0.24, 0.2, 0.1, '#55585e');
  m.box(x + 0.44, y + 0.4, height, 0.14, 0.14, 0.16, '#6a5240');
}

function paintLoft(p: Painter, type: number, baseLook: number, signed: boolean): void {
  const boxes = localMassing(type, baseLook), vc = lookVariant(baseLook), m = new FarmModel();
  if (type === BT.HOUSE) {
    let main = 0;
    for (let k = 1; k < boxes.length; k++) if (boxes[k][2] * boxes[k][3] * boxes[k][4] > boxes[main][2] * boxes[main][3] * boxes[main][4]) main = k;
    // The largest box carries the door, the bike and, on the first loft, the sign.
    boxes.forEach((box, k) => houseLoft(m, box, vc + k * lookLevel(baseLook), k === main, signed && k === main));
    paintParts(p, m, 1);
    return;
  }
  if (type === BT.TOWER) {
    const [podium, ...towers] = boxes, [x, y, w, d, h] = podium;
    m.box(x, y, 0, w, d, h, LOFT_BLACK, {
      top: LOFT_ROOF_TOP,
      faces: allSides((q: Painter, side: Side) => {
        const [plane, a, b] = span(side, x, y, w, d);
        glass(q, side, plane, a + 0.08, b - 0.08, 0.04, h - 0.05, 6, 5);
        stringLights(q, side, plane, a + 0.02, b - 0.02, h - 0.01);
      }),
    });
    towers.forEach((box, k) => flats(m, box, h, signed && k === 0));
    paintParts(p, m, 3);
    return;
  }
  flats(m, boxes[0], 0, signed);
  paintParts(p, m, 1);
}

const LOFT_TYPES = [BT.HOUSE, BT.APARTMENT, BT.TOWER] as const;
const lofts = new Map<number, BuildingTreatment>();

// The loft treatment for a home of building type `type` (House, Apartments or High-Rise): one
// for the first loft of a district, with the LOFTS sign, and one for the rest.
export function loftTreatment(type: number, signed: boolean): BuildingTreatment {
  if (!(LOFT_TYPES as readonly number[]).includes(type)) throw new RangeError(`no loft for building type ${type}`);
  const key = type * 2 + (signed ? 1 : 0);
  let t = lofts.get(key);
  if (!t) {
    t = Object.freeze({ base: BUILDINGS[type].art, paint: (p: Painter, baseLook: number) => paintLoft(p, type, baseLook, signed) });
    lofts.set(key, t);
  }
  return t;
}

// ---- The Department of Complaints and its furnace ----------------------------------------------

// Where the counter and the furnace meet the street: the middle of the window and of the furnace
// mouth on each side of the 2x2 Office and Factory, on the edge of the footprint, in the
// building's own coordinates (add its x and y). doorPoint steps out from them along the side's
// outward direction, as the playtest's door.at(offset) did: its line formed from +0.1, the truck
// stopped at +0.53 by the counter and +0.64 by the furnace, and the furnace glowed at -0.18.
export const COUNTER_DOOR: Readonly<Record<Side, readonly [number, number]>> = { n: [1, 0], e: [2, 1], s: [1, 2], w: [0, 1] };
export const FURNACE_DOOR: Readonly<Record<Side, readonly [number, number]>> = { n: [1, 0], e: [2, 1.43], s: [1, 2], w: [0, 1] };
const FURNACE_PLANE: Readonly<Record<Side, number>> = { s: 1.756, n: 0.294, w: 0.144, e: 1.866 };
const OUT: Readonly<Record<Side, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

// The world angle a side faces, as Path.pose headings are given (atan2 of y south and x east).
export function sideHeading(side: Side): number { return Math.atan2(OUT[side][1], OUT[side][0]); }

// A world point `offset` tiles out from a door of building b (negative steps inside).
export function doorPoint(b: { x: number; y: number }, door: Readonly<Record<Side, readonly [number, number]>>,
  side: Side, offset: number): [number, number] {
  const [u, v] = door[side], [dx, dy] = OUT[side];
  return [b.x + u + dx * offset, b.y + v + dy * offset];
}

function counter(p: Painter, side: Side): void {
  if (!p.visible(side)) return;
  const u = 1, plane = side === 's' || side === 'e' ? 2 - 0.115 : 0.115, width = 0.77;
  const lit = !!p.night && !!p.lights, ink = lit ? '#1f3a64' : p.col('#1f3a64'), card = lit ? '#f6f4ee' : p.col('#f6f4ee');
  p.wall(side, plane, u - 0.31, u + 0.31, 0.04, 0.37, p.col('#f6f4ee'));
  p.wall(side, plane, u - 0.26, u + 0.26, 0.1, 0.34, lit ? '#ffd58a' : p.night ? p.col('#2c343d', 0.7) : '#2c343d');
  const [x, y] = onWall(side, plane, u), g = p.g as G;
  g.fillStyle = p.col('#e0ac82');
  g.beginPath(); g.arc(p.X(x, y), p.Y(x, y, 0.225), 0.045 * p.zk, 0, 2 * Math.PI); g.fill();
  p.wall(side, plane, u - width, u + width, 0.36, 0.82, ink);
  p.wall(side, plane, u - width + 0.025, u + width - 0.025, 0.393, 0.787, card);
  lettering(p, side, plane, u, width * 1.7, 0.697, 0.14, 'DEPARTMENT OF', ink);
  lettering(p, side, plane, u, width * 1.82, 0.506, 0.215, 'COMPLAINTS', ink);
}

function furnace(p: Painter, side: Side): void {
  if (!p.visible(side)) return;
  const plane = FURNACE_PLANE[side], u = side === 'e' ? 1.43 : 1;
  p.wall(side, plane, u - 0.27, u + 0.27, 0, 0.44, p.col('#35292b'));
  p.wall(side, plane, u - 0.22, u + 0.22, 0.035, 0.388, p.lit('#d74c13'));
  p.wall(side, plane, u - 0.18, u + 0.18, 0.04, 0.267, p.lit('#ff9b2f'));
  p.wall(side, plane, u - 0.14, u + 0.14, 0.045, 0.145, p.lit('#ffe898'));
  p.wall(side, plane, u - 0.27, u + 0.27, 0.44, 0.48, p.col('#24191a'));
}

const counters = new Map<Side, BuildingTreatment>(), furnaces = new Map<Side, BuildingTreatment>();

// The Office with the Department of Complaints counter and sign on side `side` (the side its line
// of complainers forms on, toward their road).
export function complaintsTreatment(side: Side): BuildingTreatment {
  let t = counters.get(side);
  if (!t) {
    t = Object.freeze({ base: BUILDINGS[BT.OFFICE].art, paint: (p: Painter, _look: number, drawBase: () => void) => { drawBase(); counter(p, side); } });
    counters.set(side, t);
  }
  return t;
}

// The Factory with its furnace opened on side `side` (toward the road the truck backs in from).
export function furnaceTreatment(side: Side): BuildingTreatment {
  let t = furnaces.get(side);
  if (!t) {
    t = Object.freeze({ base: BUILDINGS[BT.FACTORY].art, paint: (p: Painter, _look: number, drawBase: () => void) => { drawBase(); furnace(p, side); } });
    furnaces.set(side, t);
  }
  return t;
}

// The side of a 2x2 building that a world point (such as a road tile's middle) lies off.
export function sideToward(b: { x: number; y: number; size: number }, x: number, y: number): Side {
  const dx = x - (b.x + b.size / 2), dy = y - (b.y + b.size / 2);
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
}
