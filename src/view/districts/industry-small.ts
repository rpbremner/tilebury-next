/* The two one-tile industries.

   Machine Shop: a gable-fronted metal shed that fills a one-tile gap on a street, with a big
   roll-up door showing a lathe in a warm interior, a gear on the gable, bar stock on a rack and gas
   bottles in the side yard. Open: the door up and a machinist at it. Busy: welding a frame on
   trestles in the yard in a shower of sparks. Closed: the door down. Event: a pickup delivering a
   long steel beam. Three looks: corrugated steel, brick, and painted block.

   Fireworks Plant: a fenced compound of earth-covered magazines with red blast doors, a mixing
   shed, a lightning mast, a mortar rack for test shells and a red flag that flies while explosives
   are handled. Open: a worker wheels a cart of shells. Busy: crates of shells at the shed. Closed:
   doors shut and the flag down. Event: a test shell bursting overhead, by day and by night. */
import { defineDistrict, type Stage } from './art.ts';
import {
  C, allSides, ctx, fence, figure, flagpole, lot, pane, people, puffs, rollDoor, span, sparks, staffLit, tank, vehicle, wallDisc,
  wallShape, type DistrictModel, type Painter, type Side,
} from './kit.ts';

// ---- Machine Shop -------------------------------------------------------------------------------

const SHOP_LOOKS = [
  { wall: '#8fa3b5', trim: '#e9ecef', door: '#3d6f9e', roof: '#6f7a86', gear: '#e8b830', ribs: true, bricks: false },
  { wall: '#a9573f', trim: '#e7dccb', door: '#2f6b4f', roof: '#5f6670', gear: '#e7dccb', ribs: false, bricks: true },
  { wall: '#ded3b9', trim: '#b5452f', door: '#b5452f', roof: '#7a8087', gear: '#2f3d55', ribs: false, bricks: false },
] as const;

// A gear painted on a wall: eight teeth and a hole.
function gear(p: Painter, side: Side, plane: number, u: number, z: number, r: number, fill: string, hole: string): void {
  const pts: number[] = [], n = 8;
  for (let t = 0; t < n * 4; t++) {
    const a = (t + 0.5) / (n * 4) * Math.PI * 2, rr = t % 4 === 1 || t % 4 === 2 ? r : r * 0.74;
    pts.push(u + Math.cos(a) * rr, z + Math.sin(a) * rr);
  }
  wallShape(p, side, plane, pts, fill);
  wallDisc(p, side, plane, u, z, r * 0.32, hole, 10);
}

// Ribs on corrugated sheeting, or brick courses, only where they show.
function texture(p: Painter, side: Side, plane: number, lo: number, hi: number, z0: number, z1: number, look: (typeof SHOP_LOOKS)[number]): void {
  if (look.ribs && p.B >= 56) {
    const g = ctx(p);
    g.beginPath();
    for (let u = lo + 0.03; u < hi - 0.01; u += 0.03) {
      const [x, y] = side === 'n' || side === 's' ? [u, plane] : [plane, u];
      g.moveTo(p.X(x, y), p.Y(x, y, z0)); g.lineTo(p.X(x, y), p.Y(x, y, z1));
    }
    g.strokeStyle = p.rgba('#2f3a46', 0.2); g.lineWidth = Math.max(0.5, p.B * 0.004); g.stroke();
  } else if (look.bricks && p.B >= 64) {
    const g = ctx(p), [ax, ay] = side === 'n' || side === 's' ? [lo, plane] : [plane, lo], [bx, by] = side === 'n' || side === 's' ? [hi, plane] : [plane, hi];
    g.beginPath();
    for (let z = z0 + 0.04; z < z1; z += 0.04) { g.moveTo(p.X(ax, ay), p.Y(ax, ay, z)); g.lineTo(p.X(bx, by), p.Y(bx, by, z)); }
    g.strokeStyle = p.rgba('#4e2016', 0.18); g.lineWidth = Math.max(0.5, p.B * 0.003); g.stroke();
  }
}

function machineShop(m: DistrictModel, v: number, st: Stage): void {
  const look = SHOP_LOOKS[v], x = 0.1, y = 0.12, w = 0.6, d = 0.6, h = 0.44, rh = 0.1;
  const doorU = 0.4, half = 0.17, doorH = 0.33, open = st.closed ? 0 : 0.86;
  lot(m, C.pad, (p) => {
    // Hazard stripes on the apron and an oil stain where the trucks stand.
    for (let k = 0; k < 6; k++) {
      const u = doorU - half + k * (2 * half / 6);
      p.flat(u, y + d + 0.02, 0.005, half / 3, 0.035, p.col(k % 2 ? '#2f3237' : '#e8c547'));
    }
    p.disc(0.62, 0.86, 0.004, 0.07, p.rgba('#3a3530', 0.25));
  });
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    texture(p, side, plane, lo, hi, 0, h, look);
    p.wall(side, plane, lo, hi, h - 0.03, h, p.col(look.trim, shade));
    if (side === 's') {
      rollDoor(p, side, plane, doorU, half, 0, doorH, open, '#ffd27e', (zTop) => {
        // A lathe and a drill press inside the open door.
        const g = '#30353b';
        wallShape(p, side, plane, [doorU - 0.12, 0.03, doorU + 0.07, 0.03, doorU + 0.07, 0.09, doorU - 0.12, 0.09], p.col(g));
        wallShape(p, side, plane, [doorU - 0.13, 0.03, doorU - 0.07, 0.03, doorU - 0.07, 0.15, doorU - 0.13, 0.15], p.col(g));
        if (zTop > 0.2) wallShape(p, side, plane, [doorU + 0.1, 0.03, doorU + 0.12, 0.03, doorU + 0.12, 0.22, doorU + 0.1, 0.22], p.col('#454b52'));
        if (zTop > 0.22) wallShape(p, side, plane, [doorU + 0.07, 0.18, doorU + 0.15, 0.18, doorU + 0.15, 0.24, doorU + 0.07, 0.24], p.col('#3d4349'));
      });
      gear(p, side, plane, doorU, 0.385, 0.042, p.col(look.gear, shade), p.col(look.wall, shade));
      p.wall(side, plane, 0.6, 0.665, 0, 0.22, p.col(look.door, shade * 0.95));
      p.wall(side, plane, 0.612, 0.653, 0.245, 0.27, staffLit(p) ? p.lit('#fff1c2') : p.col('#d9d6cc', shade));
    } else {
      // A clerestory band of shop windows under the eaves.
      const n = Math.max(2, Math.round((hi - lo) / 0.15));
      for (let k = 0; k < n; k++) {
        const u0 = lo + 0.04 + k * (hi - lo - 0.08) / n, u1 = u0 + (hi - lo - 0.08) / n - 0.03;
        p.wall(side, plane, u0, u1, 0.29, 0.38, pane(p, side, k, 0.85, '#7d9fb8', '#fff4d6'));
      }
    }
  };
  m.box(x, y, 0, w, d, h, look.wall, { faces: allSides(face) });
  m.add(x - 0.025, y - 0.025, h, x + w + 0.025, y + d + 0.025, h + rh, (p) => p.gable(x, y, h, w, d, rh, look.roof, look.wall, 0.025, 'y'));
  m.mark(x, y, w, d, h + rh);
  // A turbine ventilator on the ridge.
  tank(m, x + w / 2, y + 0.2, h + rh, 0.05, 0.035, '#b8bcc0', { cap: 'dome', mass: false });

  // A lean-to over the side yard, sheltering bar stock on a rack.
  for (const py of [0.13, 0.58]) m.box(0.9, py, 0, 0.025, 0.025, 0.29, '#5d6168');
  m.add(0.74, 0.17, 0, 0.88, 0.57, 0.18, (p) => {
    const lw = Math.max(1, p.B * 0.012);
    for (const ry of [0.19, 0.55]) {
      p.line(0.75, ry, 0, 0.81, ry, 0.17, p.col('#4a5058'), lw);
      p.line(0.87, ry, 0, 0.81, ry, 0.17, p.col('#4a5058'), lw);
    }
    for (let k = 0; k < 5; k++) {
      const bx = 0.77 + k * 0.022, bz = 0.06 + (k % 2) * 0.05;
      p.line(bx, 0.18, bz, bx, 0.56, bz, p.col(k % 3 === 0 ? '#9c6a43' : '#a3a9b0'), lw * 0.9);
    }
  });
  m.add(0.7, 0.1, 0.29, 0.95, 0.63, 0.4, (p) => {
    p.poly([0.7, 0.1, 0.39, 0.95, 0.1, 0.3, 0.95, 0.63, 0.3, 0.7, 0.63, 0.39], p.col(look.roof, p.visible('e') ? 1.0 : 0.85));
    if (p.visible('s')) p.poly([0.7, 0.63, 0.39, 0.95, 0.63, 0.3, 0.95, 0.63, 0.285, 0.7, 0.63, 0.375], p.col(look.roof, 0.6));
    if (p.visible('e')) p.poly([0.95, 0.1, 0.3, 0.95, 0.63, 0.3, 0.95, 0.63, 0.285, 0.95, 0.1, 0.285], p.col(look.roof, 0.55));
  });
  m.mark(0.7, 0.1, 0.25, 0.53, 0.39);
  tank(m, 0.84, 0.71, 0, 0.17, 0.022, '#2f7d4a', { cap: 'dome', mass: false, bands: [[0.15, 0.17, '#c9ccd0']] });
  tank(m, 0.9, 0.73, 0, 0.17, 0.022, '#8a2a2a', { cap: 'dome', mass: false, bands: [[0.15, 0.17, '#c9ccd0']] });

  // A pallet of finished parts, two layers deep when busy.
  if (!st.event) {
    m.box(0.14, 0.8, 0, 0.2, 0.14, 0.025, '#b38b5d', { top: '#c29a69' });
    m.box(0.16, 0.82, 0.025, 0.16, 0.1, 0.07, '#5d7a96', { top: '#6f8ca8' });
    if (st.busy) m.box(0.18, 0.835, 0.095, 0.12, 0.07, 0.06, '#7d8f9f');
  }
  if (st.open) people(m, [[0.47, 0.83, 3]], 0, { shirt: '#2f5f8f' });
  if (st.busy && !st.event) {
    // A frame on two trestles, and the welder at it.
    m.add(0.44, 0.82, 0, 0.64, 0.92, 0.12, (p) => {
      const lw = Math.max(1, p.B * 0.012), c = p.col('#3a3f45');
      for (const tx of [0.47, 0.61]) { p.line(tx - 0.02, 0.86, 0, tx, 0.87, 0.09, c, lw); p.line(tx + 0.02, 0.88, 0, tx, 0.87, 0.09, c, lw); }
      p.strokePoly([0.45, 0.84, 0.1, 0.63, 0.84, 0.1, 0.63, 0.9, 0.1, 0.45, 0.9, 0.1], p.col('#6f777f'), lw * 1.1, true);
    });
    m.add(0.66, 0.84, 0, 0.72, 0.9, 0.26, (p) => {
      figure(p, 0.69, 0.87, 0, 5, { shirt: '#2f5f8f', hat: '#3a3f45' });
      sparks(p, 0.635, 0.865, 0.1, 0.11, 7);
    });
  }
  if (st.event) {
    // A pickup with a long steel beam on its bed, nosing out west.
    vehicle(m, 0.6, 0.875, 3, { L: 0.46, W: 0.16, H: 0.07, body: '#d6d2c8', cab: { L: 0.15, H: 0.15, body: '#3f7fd6' } });
    m.add(0.66, 0.81, 0.1, 0.84, 0.94, 0.16, (p) => {
      const lw = Math.max(1.2, p.B * 0.02);
      p.line(0.67, 0.85, 0.12, 0.83, 0.85, 0.12, p.col('#8a5236'), lw);
      p.line(0.67, 0.9, 0.12, 0.83, 0.9, 0.12, p.col('#7a4a30'), lw);
    });
  }
}

export const MACHINE_SHOP = defineDistrict({
  key: 'machine_shop', name: 'Machine Shop', family: 'industry', size: 1, height: 0.8, variants: 3,
  stages: ['Door up, machinist at the lathe', 'Welding in the yard', 'Door down', 'Steel delivery'],
  front: 'The roll-up door, gear sign and yard apron face the street on +y.',
  lit: 'staff',
  build: machineShop,
});

// ---- Fireworks Plant -----------------------------------------------------------------------------

const EARTH = '#6f9d52', TURF = '#7fb060', HEADWALL = '#d2cec4', BLAST = '#c0392b';

// An earth-covered magazine: a turfed mound with a concrete headwall and red blast door on +y.
function magazine(m: DistrictModel, x: number, y: number, w: number, d: number, open: boolean): void {
  const h = 0.1, rh = 0.14;
  const face = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    if (side !== 's') { p.wall(side, plane, lo, hi, 0, h, p.col(EARTH, shade)); return; }
    const u = (lo + hi) / 2;
    p.wall(side, plane, u - 0.065, u + 0.065, 0, 0.115, p.col('#5d6168', shade));
    if (open) p.wall(side, plane, u - 0.05, u + 0.05, 0, 0.1, staffLit(p) ? p.lit('#ffd48a') : p.col('#2d2a27', shade));
    else p.wall(side, plane, u - 0.055, u + 0.055, 0, 0.105, p.col(BLAST, shade));
    if (open) p.wall(side, plane, u + 0.05, u + 0.105, 0, 0.105, p.col(BLAST, shade * 0.85));
  };
  m.box(x, y, 0, w, d, h, HEADWALL, { faces: allSides(face) });
  m.add(x - 0.02, y - 0.02, h, x + w + 0.02, y + d + 0.02, h + rh, (p) => p.gable(x, y, h, w, d, rh, TURF, HEADWALL, 0.02, 'y'));
  m.mark(x, y, w, d, h + rh);
}

// A burst of stars in the sky: streaks from the center in one or two colors, a bright core, and
// a smoke puff by day.
function burst(p: Painter, x: number, y: number, z: number, r: number, colors: readonly string[], seed: number): void {
  const g = ctx(p), X = p.X(x, y), Y = p.Y(x, y, z), R = r * p.S, n = 18;
  if (p.night) {
    const halo = g.createRadialGradient(X, Y, 0, X, Y, R * 1.4);
    halo.addColorStop(0, 'rgba(255,226,170,0.38)');
    halo.addColorStop(0.5, 'rgba(255,200,140,0.12)');
    halo.addColorStop(1, 'rgba(255,190,130,0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(X, Y, R * 1.4, 0, Math.PI * 2); g.fill();
  } else {
    puffs(p, x + r * 0.15, y, z - 0.04, 2, r * 0.22, seed, '#d9d6cf', 0.45);
  }
  g.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + seed, len = R * (0.82 + 0.18 * Math.sin(k * 7 + seed));
    const ex = X + Math.cos(a) * len, ey = Y + Math.sin(a) * len * 0.92 + len * 0.12;
    const col = colors[k % colors.length];
    g.strokeStyle = p.night ? p.lit(col) : p.col(col);
    g.lineWidth = Math.max(0.7, p.B * 0.009);
    g.beginPath(); g.moveTo(X + Math.cos(a) * R * 0.3, Y + Math.sin(a) * R * 0.3); g.lineTo(ex, ey); g.stroke();
    g.fillStyle = p.lit('#fff6d8');
    g.beginPath(); g.arc(ex, ey, Math.max(0.7, p.B * 0.008), 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = p.lit('#fffbe8');
  g.beginPath(); g.arc(X, Y, Math.max(1, R * 0.1), 0, Math.PI * 2); g.fill();
}

const SHELL_COLORS = [['#ff5a4a', '#ffd84a'], ['#5ad1ff', '#ffffff'], ['#7cff6b', '#ff7ae0']] as const;

function fireworksPlant(m: DistrictModel, v: number, st: Stage): void {
  lot(m, '#8cc55d', (p) => {
    p.poly([0.42, 0.97, 0.004, 0.58, 0.97, 0.004, 0.62, 0.5, 0.004, 0.12, 0.5, 0.004], p.col('#cdc3a8'));
    p.flat(0.12, 0.44, 0.0045, 0.76, 0.08, p.col('#cdc3a8'));
  });
  fence(m, { x0: 0.05, y0: 0.05, x1: 0.95, y1: 0.95, h: 0.13, gate: { side: 's', at: 0.5, width: 0.2 } });
  const open = !st.closed;
  if (v === 0) {
    magazine(m, 0.12, 0.12, 0.27, 0.3, open && st.busy);
    magazine(m, 0.47, 0.12, 0.27, 0.3, open);
  } else {
    magazine(m, 0.12, 0.12, 0.3, 0.3, open);
  }
  // The mixing shed: white walls with a red band, a light blast-relief roof.
  const [sx, sy, sw, sd] = v === 0 ? [0.62, 0.52, 0.26, 0.2] : [0.52, 0.14, 0.36, 0.26];
  const shed = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, sx, sy, sw, sd), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0.13, 0.155, p.col('#c0392b', shade));
    if (side === 's' || side === 'w') {
      const u = (lo + hi) / 2;
      p.wall(side, plane, u - 0.04, u + 0.04, 0, 0.12, st.closed ? p.col('#8f3a2f', shade) : (staffLit(p) ? p.lit('#ffd48a') : p.col('#3a3430', shade)));
    } else {
      p.wall(side, plane, lo + 0.05, hi - 0.05, 0.07, 0.11, staffLit(p) ? p.lit('#ffe2a0') : p.col('#7d9fb8', shade));
    }
  };
  m.solid(sx, sy, 0, sw, sd, 0.18, '#f1ede4', { faces: allSides(shed), top: '#d9d4ca' });
  // A lightning mast behind the magazines.
  const mx = v === 0 ? 0.43 : 0.47, my = v === 0 ? 0.09 : 0.46;
  m.add(mx - 0.012, my - 0.012, 0, mx + 0.012, my + 0.012, 0.66, (p) => {
    p.line(mx, my, 0, mx, my, 0.62, p.col('#7a8088'), Math.max(1, p.B / 100));
    p.disc(mx, my, 0.63, 0.012, p.col('#c9ccd0'));
  });
  m.shade(mx - 0.01, my - 0.01, 0.02, 0.02, 0.62);
  // The red flag flies while explosives are handled.
  if (open) flagpole(m, 0.7, 0.86, 0.5, ['#d0312d']);
  else m.add(0.69, 0.85, 0, 0.71, 0.87, 0.52, (p) => p.line(0.7, 0.86, 0, 0.7, 0.86, 0.5, p.col('#c9ccd0'), Math.max(1, p.B / 100)));
  // The test mortar rack: short tubes in a wooden frame.
  m.add(0.16, 0.6, 0, 0.42, 0.72, 0.12, (p) => {
    p.box(0.17, 0.62, 0, 0.24, 0.08, 0.04, '#9a7650', { top: '#a98760' });
    for (let k = 0; k < 5; k++) p.cylinder(0.2 + k * 0.045, 0.66, 0.04, 0.11, 0.017, '#2f3a2f', true);
  });
  if (!st.closed) {
    if (!st.event) {
      // A cart of shells and the worker pushing it.
      m.box(0.4, 0.78, 0.02, 0.09, 0.07, 0.05, '#7a8088');
      m.box(0.41, 0.79, 0.07, 0.03, 0.05, 0.04, '#c0392b');
      m.box(0.445, 0.79, 0.07, 0.035, 0.05, 0.04, '#2f5f9f');
      people(m, [[0.53, 0.82, 11]], 0, { shirt: '#e8833a' });
    }
    if (st.busy) {
      const cx = v === 0 ? 0.64 : 0.6, cy = v === 0 ? 0.77 : 0.44;
      m.box(cx, cy, 0, 0.07, 0.06, 0.05, '#c0392b');
      m.box(cx + 0.08, cy, 0, 0.07, 0.06, 0.05, '#2f5f9f');
      m.box(cx + 0.04, cy, 0.05, 0.07, 0.06, 0.05, '#e8b830');
    }
  }
  if (st.event) {
    people(m, [[0.47, 0.72, 4]], 0, { shirt: '#e8833a', hat: '#f4f1ea' });
    const colors = SHELL_COLORS[v % SHELL_COLORS.length];
    m.add(0.12, 0.1, 0.9, 0.9, 0.85, 1.82, (p) => {
      // The shell's trail up from the rack, then the burst.
      const g = ctx(p);
      g.setLineDash?.([Math.max(1, p.B * 0.02), Math.max(1, p.B * 0.02)]);
      p.line(0.3, 0.66, 0.92, 0.5, 0.48, 1.32, p.rgba(p.night ? '#ffd9a0' : '#bfb9ae', 0.7), Math.max(0.6, p.B * 0.006));
      g.setLineDash?.([]);
      burst(p, 0.55, 0.45, 1.45, 0.3, colors, 1.3);
      burst(p, 0.3, 0.6, 1.25, 0.16, [colors[1], colors[0]], 0.4);
    });
  }
}

export const FIREWORKS_PLANT = defineDistrict({
  key: 'fireworks_plant', name: 'Fireworks Plant', family: 'industry', size: 1, height: 1.85, variants: 2,
  stages: ['Shells wheeled to the shed, red flag up', 'Crates of shells at the shed', 'Doors shut, flag down', 'Test shell bursting overhead'],
  front: 'The gate, blast doors and mortar rack face +y.',
  lit: 'staff',
  build: fireworksPlant,
});
