/* Civic services: four recognizable institutions, each with the activity that tells you what it is.

   Clinic (2x2): a white two-story clinic with an orange band, a glass entrance under a canopy, a
   rooftop sign with an orange heart, a parking lot, and an ambulance bay where the white-and-
   orange ambulance waits on its apron. Open: the ambulance in, patients coming and going. Busy:
   the bay empty (the ambulance is out on a call) and a queue at the door. Closed: dark, the bay
   shut. Event: the ambulance back with its lights flashing, paramedics wheeling a stretcher in.

   Bus Depot (2x2): a garage with three tall bay doors showing bus fronts, a brick dispatch office,
   a wash and fuel canopy, and blue city buses with lit destination signs. Open: buses parked, one
   pulling out. Busy: rush hour, nearly all of them out. Closed: every bus home, doors down. Event:
   a bus in the wash between the brushes.

   Library (2x2): a red-brick public library with tall arched windows, a hipped slate roof, a
   limestone entrance with a pediment and steps, a book return box, a reading garden with
   benches, and a bookmobile. Open: readers coming and going. Busy: the bookmobile out, the garden
   full. Closed: dark. Event: portable trailers crowding the lawn, one stacked on another.

   School (2x2): a two-story brick elementary school with a one-story classroom wing, a flagpole, a
   blacktop playground with swings, a slide and a climbing dome, and yellow school buses at the
   curb. Open: recess on the playground. Busy: dismissal, two buses and a line of children.
   Closed: empty. Event: the class walking in a long cardboard school bus. */
import { hash01 } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, CAR_PAINT, allSides, bench, block, car, clearOf, ctx, figure, flagpole, glowAt, lampPost, lines, lot, pane, people, puffs,
  rollDoor, scatter, shrub, span, staffLit, tank, tree, vehicle, wallDisc, wallHeart, wallShape,
  type DistrictModel, type Painter, type Side,
} from './kit.ts';

// ---- Clinic --------------------------------------------------------------------------------------

const ORANGE = '#e8833a', CLINIC_WHITE = '#f4f3ef';

function clinic(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.58, y = 0.14, w = 0.94, d = 0.94, h = 0.62, out = st.busy && !st.event;
  lot(m, '#d6d1c6', (p) => {
    p.flat(0.06, 0.12, 0.004, 0.44, 1.82, p.col(C.asphalt));
    const stalls: number[] = [];
    for (let k = 0; k <= 5; k++) stalls.push(0.1, 0.24 + k * 0.32, 0.46, 0.24 + k * 0.32);
    lines(p, stalls, 0.005, '#e9e6dc', 0.008);
    p.flat(1.55, 1.02, 0.004, 0.4, 0.93, p.col('#9aa0a6'));
    p.flat(0.56, 1.42, 0.0045, 0.96, 0.52, p.col(C.lawn));
    p.flat(0.86, 1.36, 0.005, 0.28, 0.6, p.col('#e6e1d6'));
  });
  block(m, x, y, 0, w, d, h, CLINIC_WHITE, {
    top: '#dcdcd8',
    bands: [[0, 0.04, '#8d959e'], [h - 0.04, h, ORANGE]],
    windows: [{ z0: 0.08, z1: 0.26, every: 0.12, fx: 0.7, lit: 0.8, glass: '#7fa6c0' }, { z0: 0.36, z1: 0.54, every: 0.12, fx: 0.7, lit: 0.7, glass: '#7fa6c0' }],
    doors: [{ side: 's', u: 1.0, half: 0.08, h: 0.22, hex: '#5d6168', glass: true }],
    faces: { s: (p, side) => p.wall(side, y + d, 0.86, 1.14, 0.3, h - 0.04, p.col(ORANGE, p.shadeOf(side))) },
  });
  m.solid(0.72, 0.3, h, 0.24, 0.2, 0.08, '#b9bec3');
  // The rooftop sign: an orange heart on white, on both faces, lit at night when staffed.
  m.add(0.82, 0.96, h, 1.18, 1.03, h + 0.2, (p) => {
    const on = staffLit(p);
    p.box(0.82, 0.98, h + 0.02, 0.36, 0.04, 0.16, on ? '#fffaf0' : CLINIC_WHITE, { glow: on, faces: allSides((q, side) => {
      if (side !== 's' && side !== 'n') return;
      const plane = side === 's' ? 1.02 : 0.98;
      wallHeart(q, side, plane, 1.0, h + 0.1, 0.055, on ? q.lit(ORANGE) : q.col(ORANGE, q.shadeOf(side)));
    }) });
    for (const sx of [0.86, 1.14]) p.line(sx, 1.0, h, sx, 1.0, h + 0.02, p.col('#8d959e'), Math.max(1, p.B * 0.01));
    if (on) glowAt(p, 1.0, 1.0, h + 0.1, 0.26, '#ffd9b0', 0.3);
  });
  m.mark(0.82, 0.98, 0.36, 0.04, h + 0.18);
  // The canopy over the entrance.
  m.add(0.72, y + d, 0, 1.28, 1.36, 0.32, (p) => {
    for (const cx of [0.76, 1.24]) p.line(cx, 1.32, 0, cx, 1.32, 0.27, p.col('#c9ccd0'), Math.max(1, p.B * 0.014));
    p.box(0.72, y + d, 0.27, 0.56, 1.36 - y - d, 0.04, CLINIC_WHITE, { faces: allSides((q, side) => {
      const [plane, lo, hi] = span(side, 0.72, y + d, 0.56, 1.36 - y - d);
      q.wall(side, plane, lo, hi, 0.28, 0.3, q.col(ORANGE, q.shadeOf(side)));
    }) });
  });
  m.pool(1.0, 1.28, 0.26, 0.3, true);
  // The ambulance bay, and the ambulance.
  block(m, 1.58, 0.3, 0, 0.34, 0.7, 0.4, CLINIC_WHITE, {
    top: '#dcdcd8', bands: [[0.34, 0.4, ORANGE]],
    faces: { s: (p, side) => rollDoor(p, side, 1.0, 1.75, 0.12, 0, 0.3, st.closed ? 0 : 0.92, '#fff2d8') },
  });
  const ambulance = { L: 0.42, W: 0.17, H: 0.2, body: '#f6f5f1', stripe: [0.11, 0.14, ORANGE] as const, cab: { L: 0.13, H: 0.15 }, bar: ['#ff3b30', '#3b7bff', '#ff3b30'], flash: st.event };
  if (!out && !st.closed) vehicle(m, 1.75, st.event ? 1.5 : 1.36, 2, ambulance, true);
  // Parking, the garden, lamps, people.
  const cars = st.closed ? 0 : st.busy ? 5 : 3;
  for (let k = 0; k < cars; k++) car(m, 0.28, 0.4 + k * 0.32, true, CAR_PAINT[(k * 3 + v) % CAR_PAINT.length]);
  tree(m, 0.66, 1.78, 1, 0.75, 17);
  shrub(m, 1.42, 1.5, 0.05, '#4c9645', '#e98ad0');
  bench(m, 1.38, 1.8, true);
  lampPost(m, 0.53, 0.16, 0.38, true);
  lampPost(m, 0.53, 1.9, 0.38, true);
  if (st.event) {
    // Paramedics wheeling a stretcher to the bay.
    m.add(1.56, 1.04, 0, 1.94, 1.2, 0.24, (p) => {
      p.box(1.62, 1.08, 0.08, 0.2, 0.08, 0.025, '#f4f1ea');
      for (const lx of [1.64, 1.8]) p.line(lx, 1.12, 0, lx, 1.12, 0.08, p.col('#8d959e'), Math.max(1, p.B * 0.008));
      figure(p, 1.59, 1.12, 0, 7, { shirt: '#2f5f8f' });
      figure(p, 1.88, 1.12, 0, 9, { shirt: '#2f5f8f' });
    });
  }
  if (!st.closed) {
    const queue: [number, number, number][] = st.busy ? [[0.95, 1.44, 1], [0.98, 1.55, 2], [0.94, 1.66, 3], [0.99, 1.77, 4], [0.96, 1.88, 5]] : [[0.92, 1.5, 1], [1.06, 1.7, 2]];
    people(m, clearOf(m, queue, 0.03));
  }
}

export const CLINIC = defineDistrict({
  key: 'clinic', name: 'Clinic', family: 'services', size: 2, height: 1.0, variants: 2,
  stages: ['Ambulance in, patients coming and going', 'Ambulance out on a call, a queue at the door', 'Closed, bay shut', 'Ambulance back, lights flashing, stretcher going in'],
  front: 'The entrance canopy, the ambulance bay and the parking face +y.',
  lit: 'staff',
  build: clinic,
});

// ---- Bus Depot -----------------------------------------------------------------------------------

const BUS = { L: 0.62, W: 0.2, H: 0.22, body: '#2f6fbf', roof: '#f4f4f0', band: [0.12, 0.21] as const, stripe: [0.05, 0.075, '#f4c542'] as const, sign: '#ffb84d' };
const BAYS = [0.3, 0.69, 1.08];

function busDepot(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.08, y = 0.08, w = 1.22, d = 0.84, h = 0.5;
  const body = v === 0 ? '#2f6fbf' : '#2f8f6f', bus = { ...BUS, body };
  lot(m, C.asphalt, (p) => {
    lines(p, [0.08, 1.0, 1.34, 1.0, 0.08, 1.33, 1.34, 1.33, 0.08, 1.66, 1.92, 1.66], 0.005, '#e9e6dc', 0.008);
    lines(p, [0.1, 1.95, 1.9, 1.95], 0.005, '#e8c547', 0.012);
  });
  const doorsOpen = !st.closed;
  block(m, x, y, 0, w, d, h, '#d9d6cc', {
    bands: [[0.4, 0.46, body]],
    windows: { z0: 0.28, z1: 0.38, every: 0.16, lit: 0.9, sides: ['n', 'e', 'w'] },
    faces: { s: (p, side) => {
      for (const u of BAYS) rollDoor(p, side, y + d, u, 0.15, 0, 0.4, doorsOpen ? 0.96 : 0, '#ffe8b0', () => {
        // A bus nose in the bay: its face, windshield and destination sign.
        const lit = staffLit(p);
        wallShape(p, side, y + d, [u - 0.11, 0.03, u + 0.11, 0.03, u + 0.11, 0.25, u - 0.11, 0.25], p.col(body));
        wallShape(p, side, y + d, [u - 0.1, 0.13, u + 0.1, 0.13, u + 0.1, 0.22, u - 0.1, 0.22], lit ? p.col('#5a6a7a') : p.col('#33414f'));
        wallShape(p, side, y + d, [u - 0.08, 0.225, u + 0.08, 0.225, u + 0.08, 0.245, u - 0.08, 0.245], p.night ? p.lit(BUS.sign) : p.col('#2f3237'));
      });
    } },
  });
  m.add(x - 0.02, y - 0.02, h, x + w + 0.02, y + d + 0.02, h + 0.12, (p) => {
    p.gable(x, y, h, w, d, 0.12, '#8d959e', '#d9d6cc', 0.02, 'x');
    if (p.visible('s')) p.poly([x + 0.1, y + d * 0.62, h + 0.045, x + w - 0.1, y + d * 0.62, h + 0.045, x + w - 0.1, y + d * 0.78, h + 0.02, x + 0.1, y + d * 0.78, h + 0.02],
      staffLit(p) ? p.lit('#fff0c8') : p.col('#bcd3e0'));
  });
  m.mark(x, y, w, d, h + 0.12);
  // The dispatch office.
  block(m, 1.38, 0.08, 0, 0.54, 0.48, 0.56, '#b4644a', {
    top: '#9a9a92', bands: [[0.52, 0.56, '#e7dccb']],
    windows: [{ z0: 0.08, z1: 0.24, every: 0.13, lit: 0.9 }, { z0: 0.32, z1: 0.48, every: 0.13, lit: 0.8 }],
    doors: [{ side: 's', u: 1.52, half: 0.045, h: 0.22, hex: '#5d6168', glass: true }],
  });
  // The wash and fuel canopy: corner posts, the roof, and the pumps or the brushes.
  const washing = st.event;
  for (const [px, py] of [[1.42, 0.72], [1.9, 0.72], [1.42, 1.28], [1.9, 1.28]] as const) m.box(px - 0.015, py - 0.015, 0, 0.03, 0.03, 0.36, '#c9ccd0');
  if (washing) {
    vehicle(m, 1.66, 1.0, 2, bus, true);
    for (const bx of [1.48, 1.84]) tank(m, bx, 1.0, 0, 0.26, 0.035, '#3f7fd6', { cap: 'dome', mass: false });
  } else {
    m.solid(1.58, 0.92, 0, 0.16, 0.16, 0.05, '#c4beb2');
    m.box(1.62, 0.96, 0.05, 0.08, 0.08, 0.16, '#d64545');
  }
  m.add(1.4, 0.7, 0.36, 1.92, 1.3, 0.42, (p) => {
    if (washing) for (const sx of [1.52, 1.8]) puffs(p, sx, 1.1, 0.12, 3, 0.05, Math.round(sx * 10), '#e6f6ff', 0.7, true);
    p.box(1.4, 0.7, 0.36, 0.52, 0.6, 0.04, '#e8e6df', { faces: allSides((q, side) => {
      const [plane, lo, hi] = span(side, 1.4, 0.7, 0.52, 0.6);
      q.wall(side, plane, lo, hi, 0.37, 0.395, q.col(body, q.shadeOf(side)));
    }) });
  });
  m.mark(1.4, 0.7, 0.52, 0.6, 0.4);
  m.pool(1.66, 1.0, 0.32, 0.28, true);
  // Buses in the yard, and one pulling out.
  const slots: [number, number][] = [[0.42, 1.16], [1.04, 1.16], [0.42, 1.5], [1.04, 1.5]];
  const parked = st.closed ? [0, 1, 2, 3] : st.event ? [0, 2, 3] : st.busy ? [2] : [0, 1, 2];
  for (const k of parked) vehicle(m, slots[k][0], slots[k][1], k % 2 ? 1 : 3, { ...bus, body: k === 3 && v === 0 ? '#3f7fd6' : body }, true);
  if (!st.closed && !st.event) vehicle(m, 1.3, 1.82, 1, bus, true);
  lampPost(m, 0.12, 1.86, 0.38, true);
  lampPost(m, 1.9, 1.86, 0.38, true);
  if (!st.closed) people(m, clearOf(m, [[1.36, 0.64, 7], [0.2, 0.98, 8]], 0.03), 0, { shirt: '#2f5f8f' });
}

export const BUS_DEPOT = defineDistrict({
  key: 'bus_depot', name: 'Bus Depot', family: 'services', size: 2, height: 0.8, variants: 2,
  stages: ['Buses parked, one pulling out', 'Rush hour: nearly every bus out', 'Every bus home, doors down', 'A bus in the wash'],
  front: 'The bay doors and the yard exit face +y.',
  lit: 'staff',
  build: busDepot,
});

// ---- Library -------------------------------------------------------------------------------------

const BRICK = '#a8553e', LIMESTONE = '#e7dccb';

// A tall round-headed window with a stone surround, on a wall.
function arched(p: Painter, side: Side, plane: number, u: number, z0: number, z1: number, half: number, k: number): void {
  const shape = (hw: number, lo: number, hi: number) => {
    const pts = [u - hw, lo, u + hw, lo];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(u + Math.cos(a) * hw, hi + Math.sin(a) * hw); }
    return pts;
  };
  wallShape(p, side, plane, shape(half + 0.014, z0 - 0.014, z1), p.col(LIMESTONE, p.shadeOf(side)));
  wallShape(p, side, plane, shape(half, z0, z1), pane(p, side, k, 0.85, '#6f8fa8', '#ffd98a'));
}

function library(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.3, y = 0.35, w = 1.4, d = 0.85, h = 0.58, trailers = st.event;
  lot(m, C.lawn, (p) => {
    p.flat(0.86, 1.36, 0.005, 0.28, 0.61, p.col('#ddd6c8'));
    if (!trailers) p.poly([1.74, 0.6, 0.0045, 1.94, 0.6, 0.0045, 1.94, 1.1, 0.0045, 1.74, 1.1, 0.0045], p.col('#d9cfb4'));
  });
  const brick = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.06, p.col(LIMESTONE, shade));
    p.wall(side, plane, lo, hi, h - 0.06, h, p.col(LIMESTONE, shade));
    const n = Math.round((hi - lo) / 0.2);
    for (let k = 0; k < n; k++) {
      const u = lo + (k + 0.5) * (hi - lo) / n;
      if (side === 's' && Math.abs(u - 1.0) < 0.15) continue;
      arched(p, side, plane, u, 0.12, 0.4, 0.045, k);
    }
  };
  m.box(x, y, 0, w, d, h, v === 0 ? BRICK : '#b5705a', { faces: allSides(brick) });
  m.add(x - 0.03, y - 0.03, h, x + w + 0.03, y + d + 0.03, h + 0.22, (p) => p.hipRoof(x, y, h, w, d, 0.22, '#5f6670', 0.03));
  m.mark(x, y, w, d, h + 0.22);
  // The limestone entrance: pilasters, a pediment, a lit transom, steps.
  block(m, 0.82, y + d, 0, 0.36, 0.14, h, LIMESTONE, {
    top: '#d6ccb9',
    faces: { s: (p, side) => {
      const plane = y + d + 0.14, shade = p.shadeOf(side);
      for (const u of [0.86, 1.14]) p.wall(side, plane, u - 0.02, u + 0.02, 0, h - 0.06, p.col('#f4ede0', shade));
      p.wall(side, plane, 0.94, 1.06, 0, 0.28, p.col('#4a3426', shade));
      p.wall(side, plane, 0.94, 1.06, 0.3, 0.36, staffLit(p) ? p.lit('#ffe2a0') : p.col('#86a9bf', shade));
    } },
  });
  m.add(0.8, y + d - 0.02, h, 1.2, y + d + 0.16, h + 0.12, (p) => p.gable(0.82, y + d, h, 0.36, 0.14, 0.11, '#5f6670', LIMESTONE, 0.02, 'y'));
  m.solid(0.8, 1.34, 0, 0.4, 0.08, 0.04, LIMESTONE);
  m.solid(0.84, 1.42, 0, 0.32, 0.06, 0.02, LIMESTONE);
  // The book return, bike rack and lamps along the walk.
  m.solid(0.64, 1.56, 0, 0.08, 0.08, 0.1, '#2f5f9f', { top: '#3f6faf' });
  m.add(1.26, 1.5, 0, 1.44, 1.58, 0.08, (p) => {
    for (let k = 0; k < 4; k++) {
      const bx = 1.28 + k * 0.045, pts: number[] = [];
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; pts.push(bx, 1.54 + Math.cos(a) * 0.03, Math.sin(a) * 0.06); }
      p.strokePoly(pts, p.col('#8d959e'), Math.max(1, p.B * 0.008), false);
    }
  });
  lampPost(m, 0.78, 1.82, 0.36, true);
  lampPost(m, 1.22, 1.82, 0.36, true);
  // The reading garden, or the trailers that took it over.
  if (trailers) {
    const trailer = (tx: number, ty: number, z: number, tw: number, td: number) => block(m, tx, ty, z, tw, td, 0.2, '#e3dccb', {
      top: '#c9c3b7', bands: [[z + 0.17, z + 0.2, '#9aa0a6']],
      windows: { z0: z + 0.07, z1: z + 0.15, every: 0.14, fx: 0.6, lit: 0.9 },
    });
    trailer(1.74, 0.36, 0, 0.22, 0.74);
    trailer(1.74, 0.36, 0.2, 0.22, 0.74);
    trailer(0.04, 0.4, 0, 0.22, 0.7);
    m.box(1.7, 0.66, 0, 0.04, 0.12, 0.05, '#9a7650');
    people(m, clearOf(m, [[1.62, 1.3, 5], [1.48, 1.34, 6]], 0.03));
  } else {
    tree(m, 1.86, 0.32, 1, 0.8, 23);
    bench(m, 1.8, 0.7, false);
    bench(m, 1.8, 1.0, false);
    shrub(m, 1.88, 1.2, 0.06, '#4c9645', '#f4c542');
    shrub(m, 0.16, 0.42, 0.07, '#4c9645');
    if (st.busy) people(m, clearOf(m, [[1.9, 0.86, 11], [1.88, 0.55, 12], [1.9, 1.04, 13]], 0.02));
  }
  // The bookmobile, home unless it's out on its route.
  if (!(st.busy && !trailers)) {
    vehicle(m, 0.2, 1.58, 2, { L: 0.42, W: 0.17, H: 0.2, body: '#2f8f8f', stripe: [0.12, 0.15, '#f4f1ea'], cab: { L: 0.12, H: 0.16 } }, true);
  }
  if (!st.closed) people(m, clearOf(m, scatter(0.5, 1.45, 1.0, 0.5, st.busy ? 8 : 3, 41 + v, 0.1), 0.03));
}

export const LIBRARY = defineDistrict({
  key: 'library', name: 'Library', family: 'services', size: 2, height: 1.0, variants: 2,
  stages: ['Readers coming and going', 'Bookmobile out, the garden full', 'Closed and dark', 'Portable trailers crowding the lawn'],
  front: 'The limestone entrance and its steps face +y.',
  lit: 'staff',
  build: library,
});

// ---- School --------------------------------------------------------------------------------------

const SCHOOL_BRICK = '#b25a3f', CREAM = '#efe6d0', YELLOW_BUS = '#f2b705';

function school(m: DistrictModel, v: number, st: Stage): void {
  const recess = st.open, dismissal = st.busy && !st.event, walking = st.event;
  lot(m, C.lawn, (p) => {
    p.flat(1.28, 0.08, 0.004, 0.66, 1.24, p.col('#4a4f57'));
    lines(p, [1.5, 0.98, 1.8, 0.98, 1.8, 0.98, 1.8, 1.24, 1.8, 1.24, 1.5, 1.24, 1.5, 1.24, 1.5, 0.98, 1.65, 0.98, 1.65, 1.24, 1.5, 1.11, 1.8, 1.11], 0.005, '#f4f1ea', 0.008);
    for (let k = 0; k < 5; k++) p.flat(1.34, 0.5 + k * 0.07, 0.005, 0.07, 0.06, p.col(['#f4c542', '#e8833a', '#d64545', '#3f7fd6', '#4aa36c'][k]));
    p.flat(0.06, 1.62, 0.004, 1.88, 0.33, p.col('#7d838b'));
    lines(p, [0.08, 1.64, 1.92, 1.64], 0.005, '#e8c547', 0.012);
    p.flat(0.8, 0.66, 0.0045, 0.16, 0.96, p.col('#ddd6c8'));
  });
  block(m, 0.08, 0.1, 0, 1.14, 0.56, 0.5, v === 0 ? SCHOOL_BRICK : '#c08a5a', {
    top: '#9a9a92', bands: [[0.24, 0.26, CREAM], [0.46, 0.5, CREAM]],
    windows: [{ z0: 0.06, z1: 0.22, every: 0.11, fx: 0.75, lit: 0.35 }, { z0: 0.29, z1: 0.44, every: 0.11, fx: 0.75, lit: 0.3 }],
    doors: [{ side: 's', u: 0.88, half: 0.06, h: 0.2, hex: '#2f5f9f', glass: true }],
  });
  block(m, 0.08, 0.66, 0, 0.52, 0.84, 0.3, v === 0 ? SCHOOL_BRICK : '#c08a5a', {
    top: '#9a9a92', bands: [[0.26, 0.3, CREAM]],
    windows: { z0: 0.07, z1: 0.22, every: 0.11, fx: 0.75, lit: 0.35 },
  });
  m.solid(0.3, 0.24, 0.5, 0.2, 0.16, 0.06, '#b9bec3');
  m.add(0.78, 0.66, 0.18, 0.98, 0.78, 0.22, (p) => p.box(0.78, 0.66, 0.18, 0.2, 0.12, 0.03, CREAM));
  flagpole(m, 1.06, 1.14, 0.66, ['#2f5f9f', '#f4c542']);
  // Swings, a slide and a climbing dome on the blacktop.
  m.add(1.36, 0.16, 0, 1.9, 0.34, 0.32, (p) => {
    const lw = Math.max(1, p.B * 0.012), frame = p.col('#d64545');
    for (const fx of [1.38, 1.88]) { p.line(fx, 0.18, 0, fx, 0.25, 0.3, frame, lw); p.line(fx, 0.32, 0, fx, 0.25, 0.3, frame, lw); }
    p.line(1.38, 0.25, 0.3, 1.88, 0.25, 0.3, frame, lw);
    for (let k = 0; k < 4; k++) {
      const sx = 1.46 + k * 0.12, swing = recess && k % 2 === 0 ? 0.05 : 0;
      p.line(sx, 0.25, 0.3, sx, 0.25 + swing, 0.08, p.col('#5d6168'), Math.max(0.6, p.B * 0.006));
      p.box(sx - 0.025, 0.235 + swing, 0.07, 0.05, 0.03, 0.01, '#2e3238');
      if (recess && k % 2 === 0) figure(p, sx, 0.25 + swing, 0.03, k + 3, { seat: true, h: 0.16 });
    }
  });
  m.add(1.66, 0.42, 0, 1.9, 0.84, 0.3, (p) => {
    p.box(1.8, 0.44, 0, 0.08, 0.08, 0.26, '#f4c542', { top: '#e8833a' });
    p.poly([1.8, 0.52, 0.26, 1.88, 0.52, 0.26, 1.88, 0.82, 0.02, 1.8, 0.82, 0.02], p.col('#3f7fd6', 1.0));
    const lw = Math.max(1, p.B * 0.01);
    for (const z of [0.06, 0.12, 0.18, 0.24]) p.line(1.8, 0.44, z, 1.88, 0.44, z, p.col('#8d959e'), lw);
  });
  m.add(1.32, 0.7, 0, 1.6, 0.98, 0.16, (p) => {
    const cx = 1.46, cy = 0.84, r = 0.12, cols = ['#d64545', '#f4c542', '#3f7fd6', '#4aa36c'];
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI, pts: number[] = [];
      for (let i = 0; i <= 10; i++) { const t = (i / 10) * Math.PI; pts.push(cx + Math.cos(a) * Math.cos(t) * r, cy + Math.sin(a) * Math.cos(t) * r, Math.sin(t) * r); }
      p.strokePoly(pts, p.col(cols[k]), Math.max(1, p.B * 0.01), false);
    }
    const ring: number[] = [];
    for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2; ring.push(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, r * 0.7); }
    p.strokePoly(ring, p.col('#e98ad0'), Math.max(1, p.B * 0.01), false);
  });
  lampPost(m, 0.68, 1.56, 0.36, true);
  lampPost(m, 1.24, 1.56, 0.36, true);
  // Buses, children.
  const yellowBus = { L: 0.56, W: 0.18, H: 0.2, body: YELLOW_BUS, roof: '#f4f1e2', band: [0.11, 0.19] as const, stripe: [0.07, 0.085, '#2e3238'] as const };
  if (recess || dismissal) vehicle(m, 0.48, 1.8, 1, yellowBus, true);
  if (dismissal) vehicle(m, 1.24, 1.8, 1, yellowBus, true);
  if (recess) people(m, clearOf(m, scatter(1.32, 0.9, 0.58, 0.38, 14, 7 + v, 0.08), 0.03).slice(0, 7), 0, { h: 0.15 });
  if (recess) people(m, clearOf(m, [[1.58, 0.6, 30], [1.64, 1.1, 31]], 0.03), 0, { h: 0.15 });
  if (dismissal) {
    const line: [number, number, number][] = [];
    for (let k = 0; k < 8; k++) line.push([0.86 + (k % 2) * 0.06, 0.82 + k * 0.09, k + 40]);
    people(m, clearOf(m, line, 0.02), 0, { h: 0.15 });
    people(m, clearOf(m, [[0.98, 1.56, 60]], 0.03));
  }
  if (walking) {
    // The class marching inside one long cardboard school bus.
    const bx0 = 0.3, bx1 = 1.5, by = 1.72, bd = 0.14, z0 = 0.06, z1 = 0.2;
    m.add(bx0, by, 0, bx1, by + bd, z1 + 0.06, (p) => {
      const lw = Math.max(0.8, p.B * 0.007);
      for (let k = 0; k < 12; k++) {
        const lx = bx0 + 0.06 + k * (bx1 - bx0 - 0.12) / 11;
        for (const ly of [by + 0.03, by + bd - 0.03]) p.line(lx, ly, 0, lx + 0.01, ly, z0 + 0.005, p.col('#2f3d55'), lw);
      }
      p.box(bx0, by, z0, bx1 - bx0, bd, z1 - z0, YELLOW_BUS, { faces: allSides((q, side) => {
        const [plane, lo, hi] = span(side, bx0, by, bx1 - bx0, bd), shade = q.shadeOf(side);
        q.wall(side, plane, lo, hi, z0 + 0.03, z0 + 0.042, q.col('#2e3238', shade));
        if (side !== 'n' && side !== 's') return;
        const n = 10;
        for (let k = 0; k < n; k++) {
          const u0 = lo + 0.05 + k * (hi - lo - 0.1) / n, u1 = u0 + (hi - lo - 0.1) / n - 0.02;
          q.wall(side, plane, u0, u1, z0 + 0.07, z0 + 0.12, q.col('#33414f', shade));
          wallDisc(q, side, plane, (u0 + u1) / 2, z0 + 0.095, 0.012, q.col(['#f1c9a5', '#c68a5e', '#e0ac82', '#8d5a3b'][k % 4]), 8);
        }
      }), top: '#f4c542' });
      p.box(bx1 - 0.06, by, z0, 0.06, bd, z1 - z0 + 0.02, '#e0a800');
    });
    people(m, [[bx0 - 0.08, by + 0.07, 70]], 0, { shirt: '#4aa36c' });
  }
}

export const SCHOOL = defineDistrict({
  key: 'school', name: 'School', family: 'services', size: 2, height: 0.85, variants: 2,
  stages: ['Recess on the playground', 'Dismissal: buses at the curb, children in line', 'Empty', 'The class walking in a cardboard school bus'],
  front: 'The entrance, the flagpole and the bus loop face +y.',
  lit: 'staff',
  build: school,
});
