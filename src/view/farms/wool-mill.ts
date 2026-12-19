/* The Wool Mill (3.3), an ordinary result of a sheep farm's trading that replaces the farm on the
   same plot. One look ("Built"), in each farm size:
     2x2  a brick weaving shed with a sawtooth roof, a loading dock stacked with wool bales, a
          flatbed truck backed up to it with more, a car, and pallets of bales beside the shed
     3x3  a bigger shed, a two-story office and engine house, a round brick chimney, and the same
          busy dock
     4x4  the shed beside a three-story spinning block with a water tank on its roof, a taller
          chimney, cars in the yard and bales on the dock, the truck and the pallets
   The entrance and the dock face the road on the south side (+y) at facing 0. At night the
   windows, the roof glazing and the open loading door glow when the mill is staffed. */
import { yardLight, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt, type Painter } from './model.ts';
import { allSides, bales, car, ctx, ground, lightPool, onWall, pallet, pane, span, truck, type Side } from './outcome-parts.ts';

const BRICK = '#a8553e', BRICK_DARK = '#86412f', STONE = '#e6dcc8', ROOF = '#6e7680', GLAZE = '#9fc4d8';
const CONCRETE = '#c9c3b7', ASPHALT = '#6b7179', GRASS = '#8cc55d', PAINT = '#ece9df', YELLOW = '#e8c547';
const DOCK_Z = 0.1, DOOR_HALF = 0.11;

interface Box { x: number; y: number; w: number; d: number; h: number }
interface Layout {
  hall: Box & { teeth: number; th: number };
  office?: Box;                  // a two-story office and engine house (3x3)
  block?: Box;                   // a three-story spinning block with a water tank (4x4)
  entry: readonly ['hall' | 'office' | 'block', number];   // the building with the main door, and its x
  dock: readonly [number, number, number];   // x0, x1 along the shed's south face, and depth
  doors: readonly number[];      // loading door centers along x
  open: number;                  // which door is open, with the truck at it
  dockBales: readonly (readonly [number, number, number])[];   // x, cols, layers on the dock
  pallets: readonly (readonly [number, number, number, number])[];   // x, y, cols, layers
  truck: readonly [number, number, boolean, string, number];   // x, y, along x, cab color, layers
  cars: readonly (readonly [number, number, string])[];   // x, y (parked along y), color
  chimney?: readonly [number, number, number, number];   // x, y, radius, height
  lights: readonly (readonly [number, number])[];
  drive: readonly [number, number];   // the driveway's x range through the verge
}

function layout(size: number): Layout {
  if (size === 2) return {
    hall: { x: 0.14, y: 0.14, w: 1.4, d: 1.0, h: 0.5, teeth: 3, th: 0.2 },
    entry: ['hall', 0.3], dock: [0.74, 1.5, 0.2], doors: [0.94, 1.3], open: 1,
    dockBales: [[0.78, 3, 2]], pallets: [[1.66, 0.24, 2, 2], [1.66, 0.6, 2, 1]],
    truck: [1.19, 1.36, false, '#3f7fd6', 2], cars: [[0.55, 1.56, '#e8b23a']], lights: [[1.86, 1.84]], drive: [0.66, 1.56],
  };
  if (size === 3) return {
    hall: { x: 0.14, y: 0.16, w: 1.9, d: 1.4, h: 0.55, teeth: 4, th: 0.22 },
    office: { x: 2.12, y: 0.84, w: 0.74, d: 0.72, h: 0.72 },
    entry: ['office', 2.49], dock: [0.84, 1.98, 0.22], doors: [1.06, 1.47, 1.8], open: 1,
    dockBales: [[0.88, 3, 2], [1.68, 2, 2]], pallets: [[2.2, 1.9, 2, 2], [2.52, 1.9, 2, 1]],
    truck: [1.36, 1.8, false, '#d64545', 1], cars: [[0.5, 2.3, '#e8b23a']], chimney: [2.47, 0.42, 0.13, 1.85],
    lights: [[0.2, 2.8], [2.82, 2.8]], drive: [1.1, 2.0],
  };
  return {
    hall: { x: 1.0, y: 0.14, w: 2.2, d: 2.0, h: 0.55, teeth: 5, th: 0.24 },
    block: { x: 0.14, y: 0.14, w: 0.86, d: 2.4, h: 1.02 },
    entry: ['block', 0.57], dock: [1.86, 3.16, 0.24], doors: [2.08, 2.47, 2.86], open: 1,
    dockBales: [[1.9, 3, 2], [2.66, 2, 2], [2.92, 2, 1]], pallets: [[3.34, 1.0, 2, 2], [3.34, 1.36, 2, 2], [3.64, 1.0, 2, 1]],
    truck: [2.36, 2.42, false, '#4aa36c', 2], cars: [[0.36, 3.1, '#3f7fd6'], [0.7, 3.1, '#f0f0ec']],
    chimney: [3.58, 0.5, 0.15, 2.2], lights: [[0.2, 3.8], [3.82, 3.8], [3.82, 2.3]], drive: [1.9, 3.1],
  };
}

const HEIGHT: Readonly<Record<number, number>> = { 2: 0.95, 3: 1.95, 4: 2.3 };

// Faint brick courses, only where they show (close up).
function courses(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number): void {
  if (p.B < 64) return;
  const g = ctx(p), [ax, ay] = onWall(side, plane, lo), [bx, by] = onWall(side, plane, hi);
  g.beginPath();
  for (let z = z0 + 0.045; z < z1; z += 0.045) {
    g.moveTo(p.X(ax, ay), p.Y(ax, ay, z));
    g.lineTo(p.X(bx, by), p.Y(bx, by, z));
  }
  g.strokeStyle = p.rgba('#4e2016', 0.16);
  g.lineWidth = Math.max(0.5, p.B * 0.003);
  g.stroke();
}

// A row of tall mill windows with stone sills and heads, skipping the stretches in `skip`.
function windowRow(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number, skip: readonly (readonly [number, number])[], share = 0.85): void {
  const n = Math.max(1, Math.round((hi - lo) / 0.19)), cw = (hi - lo) / n, half = Math.min(0.038, cw * 0.28), shade = p.shadeOf(side);
  for (let k = 0; k < n; k++) {
    const c = lo + (k + 0.5) * cw;
    if (skip.some(([a, b]) => c > a && c < b)) continue;
    p.wall(side, plane, c - half - 0.012, c + half + 0.012, z0 - 0.018, z0, p.col(STONE, shade));
    p.wall(side, plane, c - half - 0.006, c + half + 0.006, z1, z1 + 0.022, p.col(STONE, shade));
    p.wall(side, plane, c - half, c + half, z0, z1, pane(p, side, k + Math.round(z0 * 40), share));
    if (p.B >= 72) {
      const [x, y] = onWall(side, plane, c), lw = Math.max(0.5, p.B * 0.004), col = p.rgba('#efe7d6', p.night ? 0.35 : 0.8);
      p.line(x, y, z0, x, y, z1, col, lw);
      for (const f of [1 / 3, 2 / 3]) {
        const [x0, y0] = onWall(side, plane, c - half), [x1, y1] = onWall(side, plane, c + half), z = z0 + (z1 - z0) * f;
        p.line(x0, y0, z, x1, y1, z, col, lw);
      }
    }
  }
}

// A roll-up loading door at dock height, open (a warm interior at night) or shut.
function loadingDoor(p: Painter, side: Side, plane: number, c: number, open: boolean): void {
  const shade = p.shadeOf(side), z0 = DOCK_Z, z1 = DOCK_Z + 0.27;
  p.wall(side, plane, c - DOOR_HALF - 0.018, c + DOOR_HALF + 0.018, z0, z1 + 0.024, p.col(STONE, shade));
  p.wall(side, plane, c - DOOR_HALF, c + DOOR_HALF, z0, z1, p.col('#8d949b', shade));
  const zo = open ? z0 + 0.19 : z0;
  if (open) p.wall(side, plane, c - DOOR_HALF, c + DOOR_HALF, z0, zo, p.night && p.lights ? p.lit('#ffcf7a') : p.col('#3a3430', shade));
  if (p.B >= 56) {
    const [x0, y0] = onWall(side, plane, c - DOOR_HALF), [x1, y1] = onWall(side, plane, c + DOOR_HALF);
    for (let z = zo + 0.03; z < z1; z += 0.03) p.line(x0, y0, z, x1, y1, z, p.rgba('#5f666d', 0.6), Math.max(0.5, p.B * 0.004));
  }
}

// The main door: a stone surround, a green door under a lit fanlight, a lamp, and a round sign
// with a ball of yarn on it.
function entryDoor(p: Painter, side: Side, plane: number, c: number): void {
  const shade = p.shadeOf(side), on = p.night && p.lights;
  p.wall(side, plane, c - 0.062, c + 0.062, 0, 0.3, p.col(STONE, shade));
  p.wall(side, plane, c - 0.045, c + 0.045, 0, 0.22, p.col('#2f5d4a', shade));
  p.wall(side, plane, c - 0.045, c + 0.045, 0.235, 0.285, on ? p.lit('#ffd98a') : p.col(GLAZE, shade * 0.8));
  const out = side === 's' || side === 'e' ? 1 : -1, [lx, ly] = onWall(side, plane, c + 0.1);
  const [ox, oy] = side === 's' || side === 'n' ? [0, out * 0.02] : [out * 0.02, 0];
  p.disc(lx + ox, ly + oy, 0.25, 0.016, on ? p.lit('#fff1c2') : p.col('#d9d6cc'));
  const [sx, sy] = onWall(side, plane, c - 0.13);
  p.blob(sx + ox, sy + oy, 0.3, 0.05, '#f1e8d4');
  p.blob(sx + ox * 1.4, sy + oy * 1.4, 0.3, 0.036, '#d9668e');
  if (p.B >= 64) {
    const g = ctx(p), X = p.X(sx + ox * 1.6, sy + oy * 1.6), Y = p.Y(sx + ox * 1.6, sy + oy * 1.6, 0.3), r = 0.036 * p.S;
    g.strokeStyle = p.rgba('#8f2f55', 0.7);
    g.lineWidth = Math.max(0.5, p.B * 0.004);
    for (const k of [-0.45, 0, 0.45]) { g.beginPath(); g.ellipse(X + k * r * 0.5, Y, r * 0.75, r * 0.95, 0.5, 0, Math.PI * 2); g.stroke(); }
  }
}

// A sawtooth roof tooth rising toward +y, glazed on its vertical +y face, as drawSawTooth in
// sprites.js draws the factory's, with brick gable ends, stone coping and glazing bars.
function sawTooth(p: Painter, x0: number, ya: number, x1: number, yb: number, h: number, th: number): void {
  const lw = Math.max(0.6, p.B * 0.006);
  p.poly([x0, ya, h, x1, ya, h, x1, yb, h + th, x0, yb, h + th], p.col(ROOF, 0.95));
  for (const [side, x] of [['e', x1], ['w', x0]] as const) {
    if (!p.visible(side)) continue;
    p.poly([x, ya, h, x, yb, h, x, yb, h + th], p.col(BRICK, p.shadeOf(side)));
    p.line(x, ya, h, x, yb, h + th, p.col(STONE, p.shadeOf(side)), lw * 1.4);
  }
  if (p.visible('s')) {
    p.wall('s', yb, x0, x1, h, h + th, p.night && p.lights ? p.lit('#ffd98a') : p.col(GLAZE, p.shadeOf('s')));
    if (p.B >= 40) for (let u = x0 + 0.1; u < x1 - 0.05; u += 0.1) p.line(u, yb, h, u, yb, h + th, p.rgba('#4f5963', 0.55), lw);
  }
  p.line(x0, yb, h + th, x1, yb, h + th, p.col('#555c65'), lw);
}

// A round brick chimney on a square base, with stone bands and a corbeled top.
function chimney(m: FarmModel, cx: number, cy: number, r: number, H: number, shadows: ShadowBox[]): void {
  const b = r + 0.05;
  m.box(cx - b, cy - b, 0, 2 * b, 2 * b, 0.28, BRICK_DARK, { top: STONE });
  m.add(cx - r * 1.15, cy - r * 1.15, 0.28, cx + r * 1.15, cy + r * 1.15, H, (p) => {
    p.cylinder(cx, cy, 0.28, H - 0.06, r, BRICK);
    for (const z of [H - 0.34, H - 0.22]) p.cylinder(cx, cy, z, z + 0.035, r * 1.02, STONE, false);
    p.cylinder(cx, cy, H - 0.06, H, r * 1.15, BRICK_DARK);
    p.disc(cx, cy, H + 0.001, r * 0.85, p.col('#2b2826'));
  });
  shadows.push([cx - r, cy - r, 2 * r, 2 * r, H]);
}

// A wooden water tank on steel legs, with hoops and a conical roof, standing at height z.
function waterTank(m: FarmModel, cx: number, cy: number, z: number): void {
  const r = 0.13, legs = 0.2, tank = 0.24, cone = 0.11, zt = z + legs + tank;
  m.add(cx - r, cy - r, z, cx + r, cy + r, zt + cone, (p) => {
    const lw = Math.max(1, p.B * 0.01), c = p.col('#4a4f55'), k = r * 0.72;
    const feet = [[-k, -k], [k, -k], [k, k], [-k, k]];
    for (const [dx, dy] of feet) p.line(cx + dx, cy + dy, z, cx + dx, cy + dy, z + legs, c, lw);
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = feet[i], [bx, by] = feet[(i + 1) & 3];
      p.line(cx + ax, cy + ay, z, cx + bx, cy + by, z + legs, c, lw * 0.6);
    }
    p.cylinder(cx, cy, z + legs, zt, r, '#8a6a4a', false);
    for (const f of [0.25, 0.7]) p.cylinder(cx, cy, z + legs + tank * f, z + legs + tank * f + 0.014, r * 1.01, '#3e3a36', false);
    const g = ctx(p), sx = p.X(cx, cy), yt = p.Y(cx, cy, zt), apex = p.Y(cx, cy, zt + cone), rx = r * 1.1 * p.S, ry = rx / 2;
    g.beginPath(); g.moveTo(sx, apex); g.lineTo(sx - rx, yt); g.ellipse(sx, yt, rx, ry, 0, Math.PI, Math.PI / 2, true); g.closePath();
    g.fillStyle = p.col('#5d6670', 1.05); g.fill();
    g.beginPath(); g.moveTo(sx, apex); g.lineTo(sx + rx, yt); g.ellipse(sx, yt, rx, ry, 0, 0, Math.PI / 2, false); g.closePath();
    g.fillStyle = p.col('#5d6670', 0.72); g.fill();
  });
}

// A brick building of `floors` stories with rows of mill windows, the main door if it has it.
function brickBlock(m: FarmModel, L: Layout, B: Box, name: 'office' | 'block', floors: number, roofTop: string): void {
  const fh = (B.h - 0.06) / floors;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, B.x, B.y, B.w, B.d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.035, p.col(BRICK_DARK, shade));
    courses(p, side, plane, lo, hi, 0.035, B.h - 0.035);
    p.wall(side, plane, lo, hi, B.h - 0.04, B.h, p.col(STONE, shade));
    const door = side === 's' && L.entry[0] === name;
    if (door) entryDoor(p, side, plane, L.entry[1]);
    for (let f = 0; f < floors; f++) {
      const z0 = 0.04 + f * fh;
      if (f > 0) p.wall(side, plane, lo, hi, z0 - 0.012, z0 + 0.008, p.col(STONE, shade));
      const skip = door && f === 0 ? [[L.entry[1] - 0.22, L.entry[1] + 0.12] as const] : [];
      windowRow(p, side, plane, lo + 0.03, hi - 0.03, z0 + 0.07, z0 + fh - 0.06, skip, f === 0 ? 0.85 : 0.65);
    }
  };
  m.box(B.x, B.y, 0, B.w, B.d, B.h, BRICK, { faces: allSides(face), top: roofTop });
}

function modelWoolMill(m: FarmModel, size: number): void {
  const L = layout(size), H = L.hall, fy = H.y + H.d, [d0, d1, dd] = L.dock, shadows: ShadowBox[] = [];
  const openAt = L.doors[L.open];
  ground(m, size, 0.04, CONCRETE, (p) => {
    const ax0 = Math.min(L.drive[0], d0) - 0.06, ax1 = Math.max(L.drive[1], d1) + 0.06;
    p.flat(ax0, fy, 0.004, ax1 - ax0, size - 0.16 - fy, p.col(ASPHALT));
    for (const [cx, cy] of L.cars) p.flat(cx - 0.17, cy - 0.19, 0.0042, 0.34, 0.38, p.col(ASPHALT));
    p.flat(0.04, size - 0.16, 0.004, size - 0.08, 0.12, p.col(GRASS));
    p.flat(L.drive[0], size - 0.17, 0.0045, L.drive[1] - L.drive[0], 0.13, p.col(ASPHALT));
    p.flat(d0, fy + dd + 0.015, 0.005, d1 - d0, 0.018, p.col(YELLOW));
    for (const [cx, cy] of L.cars) for (const s of [-1, 1]) p.flat(cx + s * 0.16 - 0.008, cy - 0.17, 0.005, 0.016, 0.34, p.col(PAINT));
    lightPool(p, openAt, fy + dd + 0.2, 0.26, 0.2);
    lightPool(p, (d0 + d1) / 2, fy + dd + 0.1, 0.4, 0.1);
  }, shadows);

  const hallFace = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, H.x, H.y, H.w, H.d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.035, p.col(BRICK_DARK, shade));
    courses(p, side, plane, lo, hi, 0.035, H.h - 0.035);
    p.wall(side, plane, lo, hi, H.h - 0.035, H.h, p.col(STONE, shade));
    const skip: (readonly [number, number])[] = [];
    if (side === 's') {
      L.doors.forEach((c, i) => { loadingDoor(p, side, plane, c, i === L.open); skip.push([c - DOOR_HALF - 0.05, c + DOOR_HALF + 0.05]); });
      if (L.entry[0] === 'hall') { entryDoor(p, side, plane, L.entry[1]); skip.push([L.entry[1] - 0.22, L.entry[1] + 0.12]); }
    }
    windowRow(p, side, plane, lo + 0.04, hi - 0.04, 0.14, H.h - 0.1, skip);
  };
  m.box(H.x, H.y, 0, H.w, H.d, H.h, BRICK, { faces: allSides(hallFace), top: ROOF });
  const td = H.d / H.teeth;
  for (let k = 0; k < H.teeth; k++) {
    const ya = H.y + k * td, yb = ya + td;
    m.add(H.x, ya, H.h, H.x + H.w, yb, H.h + H.th, (p) => sawTooth(p, H.x, ya, H.x + H.w, yb, H.h, H.th));
  }
  shadows.push([H.x, H.y, H.w, H.d, H.h + H.th * 0.6]);

  // The loading dock, its canopy, and the wool waiting on it.
  const dockFace = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, d0, fy, d1 - d0, dd), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, DOCK_Z - 0.018, DOCK_Z, p.col(YELLOW, shade));
    if (side === 's') for (const c of L.doors) for (const s of [-1, 1]) p.wall(side, plane, c + s * 0.08 - 0.018, c + s * 0.08 + 0.018, 0.015, 0.07, p.col('#2a2d31', shade));
  };
  m.box(d0, fy, 0, d1 - d0, dd, DOCK_Z, '#cfc8bb', { faces: allSides(dockFace), top: '#d8d2c6' });
  const cz = H.h - 0.06;
  m.add(d0 - 0.03, fy, cz, d1 + 0.03, fy + dd - 0.02, cz + 0.022, (p) => p.box(d0 - 0.03, fy, cz, d1 - d0 + 0.06, dd - 0.02, 0.022, ROOF));
  for (const [bx, cols, layers] of L.dockBales) bales(m, bx, fy + 0.04, DOCK_Z, cols, 1, layers);
  shadows.push([d0, fy, d1 - d0, dd, DOCK_Z]);

  if (L.office) {
    const O = L.office;
    brickBlock(m, L, O, 'office', 2, ROOF);
    m.add(O.x - 0.04, O.y - 0.04, O.h, O.x + O.w + 0.04, O.y + O.d + 0.04, O.h + 0.18, (p) => p.hipRoof(O.x, O.y, O.h, O.w, O.d, 0.18, '#5d6670', 0.04));
    shadows.push([O.x, O.y, O.w, O.d, O.h + 0.1]);
  }
  if (L.block) {
    const K = L.block;
    brickBlock(m, L, K, 'block', 3, '#7b828c');
    m.add(K.x + 0.04, K.y + 0.04, K.h, K.x + K.w - 0.04, K.y + K.d - 0.04, K.h, (p) => p.flat(K.x + 0.04, K.y + 0.04, K.h + 0.001, K.w - 0.08, K.d - 0.08, p.col('#5f666f')));
    waterTank(m, K.x + K.w / 2, K.y + 0.5, K.h);
    shadows.push([K.x, K.y, K.w, K.d, K.h]);
  }
  if (L.chimney) chimney(m, L.chimney[0], L.chimney[1], L.chimney[2], L.chimney[3], shadows);

  for (const [px, py, cols, layers] of L.pallets) {
    pallet(m, px, py, cols * 0.108 - 0.008, 0.208);
    bales(m, px, py, 0.025, cols, 2, layers);
    shadows.push([px, py, cols * 0.108, 0.216, 0.025 + layers * 0.09]);
  }
  const [tx, ty, along, cab, tl] = L.truck;
  truck(m, tx, ty, along, true, cab, tl, shadows);
  for (const [cx, cy, col] of L.cars) {
    car(m, cx, cy, false, col);
    shadows.push([cx - 0.075, cy - 0.15, 0.15, 0.3, 0.12]);
  }
  for (const [x, y] of L.lights) yardLight(m, x, y);
}

// Massing boxes [x, y, w, d, h] for the town's shadows, picking and status icons.
function woolMillMassing(size: number): number[][] {
  const L = layout(size), H = L.hall, out: number[][] = [[H.x, H.y, H.w, H.d, H.h + H.th]];
  out.push([L.dock[0], H.y + H.d, L.dock[1] - L.dock[0], L.dock[2], DOCK_Z]);
  if (L.office) out.push([L.office.x, L.office.y, L.office.w, L.office.d, L.office.h + 0.18]);
  if (L.block) {
    const K = L.block;
    out.push([K.x, K.y, K.w, K.d, K.h], [K.x + K.w / 2 - 0.13, K.y + 0.37, 0.26, 0.26, K.h + 0.55]);
  }
  if (L.chimney) {
    const [cx, cy, r, h] = L.chimney;
    out.push([cx - r, cy - r, 2 * r, 2 * r, h]);
  }
  return out;
}

export const WOOL_MILL_ART: FarmArt = {
  art: ART.WOOL_MILL, name: 'Wool Mill', looks: ['Built'],
  height: (size) => HEIGHT[size],
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelWoolMill(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => woolMillMassing(size),
};

