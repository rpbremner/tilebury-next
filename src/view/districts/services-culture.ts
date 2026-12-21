/* Culture and markets: four institutions you can read at a glance.

   Art School (2x2): a converted brick warehouse with big steel windows and a sawtooth studio roof,
   a geometric mural on its courtyard wall, a white gallery annex, and a paved courtyard where a
   class paints at easels round a model's stool with a still life. Open: the class at work. Busy:
   open studio, finished canvases hung along the courtyard. Closed: easels bare. Event: the model's
   stool holds an orange traffic cone, and so does every canvas.

   City Museum (3x3): a pale stone hall with a full-width portico of eight columns under a
   pediment, wide steps, exhibition banners between the columns and a glass pyramid over the
   central atrium. Open: visitors on the steps. Busy: a blockbuster queue between velvet ropes.
   Closed: banners furled, doors shut. Event: a flatbed has brought an exhibit in a crate far wider
   than the doors; it sits on the plaza inside velvet ropes, and people queue to look at the crate.

   Amphitheater (3x3): grass terraces in a half bowl facing a stage under a white band shell of
   concentric arches, with two lighting towers. The stage and its sound face +y, the bowl's open
   side, at facing 0. Open: a rehearsal. Busy: a concert and a crowd on the terraces. Closed:
   empty. Event: a concert at night with the light show on.

   Farmers Market (2x2): an open timber market hall over long tables of produce, rows of colored
   market tents with crates on their tables, and a farm pickup unloading. Open: shoppers in the
   aisles. Busy: market day crowds. Closed: the racks bare and the tents down. Event: empty shopping
   carts lined up overnight to hold places for the morning. */
import { hash01, hashInt } from '../../core/util.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  C, CAR_PAINT, allSides, block, clearOf, ctx, faceShade, figure, glowAt, lampPost, lines, lot, pane, people, sawtooth, scatter,
  span, staffLit, stringLights, tree, vehicle, wallDisc, wallShape, type DistrictModel, type Painter, type Side,
} from './kit.ts';

// ---- Art School ----------------------------------------------------------------------------------

const PAINTS = ['#e8453c', '#f4c542', '#3f7fd6', '#2fa36b', '#e98ad0', '#f7f5ef'] as const;
const CONE = '#f26b1d';

// An easel at (x, y): three legs and a canvas facing +y, painted with blobs or a traffic cone.
function easel(p: Painter, x: number, y: number, k: number, picture: 'none' | 'paint' | 'cone'): void {
  const lw = Math.max(1, p.B * 0.009), wood = p.col('#9a7650');
  p.line(x - 0.04, y + 0.02, 0, x, y, 0.24, wood, lw);
  p.line(x + 0.04, y + 0.02, 0, x, y, 0.24, wood, lw);
  p.line(x, y - 0.05, 0, x, y, 0.22, wood, lw);
  if (picture === 'none') return;
  const x0 = x - 0.06, x1 = x + 0.06, z0 = 0.1, z1 = 0.22, plane = y + 0.012;
  p.poly([x0, plane, z0, x1, plane, z0, x1, plane, z1, x0, plane, z1], p.col('#f7f5ef'));
  if (!p.visible('s')) return;
  if (picture === 'cone') {
    wallShape(p, 's', plane, [x - 0.035, z0 + 0.015, x + 0.035, z0 + 0.015, x, z1 - 0.012], p.col(CONE));
    wallShape(p, 's', plane, [x - 0.02, z0 + 0.05, x + 0.02, z0 + 0.05, x + 0.015, z0 + 0.065, x - 0.015, z0 + 0.065], p.col('#ffffff'));
  } else {
    wallShape(p, 's', plane, [x0 + 0.01, z0 + 0.01, x1 - 0.01, z0 + 0.01, x1 - 0.01, z0 + 0.05, x0 + 0.01, z0 + 0.06], p.col(PAINTS[(k + 2) % 5]));
    wallDisc(p, 's', plane, x - 0.015, z0 + 0.08, 0.022, p.col(PAINTS[k % 5]), 10);
    wallDisc(p, 's', plane, x + 0.025, z0 + 0.06, 0.014, p.col(PAINTS[(k + 3) % 5]), 8);
  }
}

function artSchool(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.08, y = 0.1, w = 0.92, d = 1.2, h = 0.6, cone = st.event;
  const picture: 'none' | 'paint' | 'cone' = st.closed ? 'none' : cone ? 'cone' : 'paint';
  lot(m, '#d8d2c4', (p) => {
    p.flat(1.04, 0.66, 0.004, 0.92, 1.3, p.col('#cfc6b4'));
    lines(p, [1.04, 1.0, 1.96, 1.0, 1.04, 1.33, 1.96, 1.33, 1.04, 1.66, 1.96, 1.66, 1.35, 0.66, 1.35, 1.96, 1.66, 0.66, 1.66, 1.96], 0.005, '#bcb2a0', 0.006);
    p.flat(0.06, 1.34, 0.0045, 0.96, 0.62, p.col(C.lawn));
  });
  const warehouse = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    // Steel studio windows: wide panes with mullions, two rows.
    const n = Math.round((hi - lo) / 0.18);
    for (let r = 0; r < 2; r++) {
      const z0 = r ? 0.34 : 0.08, z1 = r ? 0.54 : 0.27;
      for (let k = 0; k < n; k++) {
        const u0 = lo + 0.04 + k * (hi - lo - 0.08) / n, u1 = u0 + (hi - lo - 0.08) / n - 0.03;
        if (side === 's' && r === 0 && k === Math.floor(n / 2)) {
          p.wall(side, plane, u0 + 0.02, u1 - 0.02, 0, 0.22, p.col(v === 0 ? '#c2185b' : '#2f8f8f', shade));
          continue;
        }
        p.wall(side, plane, u0, u1, z0, z1, pane(p, side, k + r * 13, 0.9, '#9fb8c8', '#ffe2a6'));
        if (p.B >= 48) {
          const [ax, ay] = side === 'n' || side === 's' ? [(u0 + u1) / 2, plane] : [plane, (u0 + u1) / 2];
          p.line(ax, ay, z0, ax, ay, z1, p.rgba('#3a3f45', 0.6), Math.max(0.5, p.B * 0.004));
        }
      }
    }
    // The mural on the courtyard wall.
    if (side === 'e') {
      wallDisc(p, side, plane, 0.42, 0.33, 0.13, p.col('#f4c542', shade));
      wallShape(p, side, plane, [0.62, 0.08, 0.92, 0.08, 0.77, 0.52], p.col('#e8453c', shade));
      wallShape(p, side, plane, [0.9, 0.18, 1.22, 0.18, 1.22, 0.44, 0.9, 0.44], p.col('#3f7fd6', shade));
      wallDisc(p, side, plane, 1.06, 0.31, 0.06, p.col('#f7f5ef', shade));
      wallShape(p, side, plane, [0.2, 0.08, 0.36, 0.08, 0.28, 0.5], p.col('#2fa36b', shade));
    }
  };
  m.box(x, y, 0, w, d, h, v === 0 ? '#a85a42' : '#8f6a52', { faces: allSides(warehouse) });
  sawtooth(m, x, y, w, d, h, 4, 0.18, '#6f7680', v === 0 ? '#a85a42' : '#8f6a52');
  // The gallery annex.
  block(m, 1.12, 0.1, 0, 0.78, 0.5, 0.42, '#f4f3ef', {
    top: '#dcdcd8', bands: [[0.38, 0.42, v === 0 ? '#c2185b' : '#2f8f8f']],
    faces: { s: (p, side) => {
      p.wall(side, 0.6, 1.16, 1.86, 0.06, 0.34, staffLit(p) ? p.lit('#fff4dc') : p.col('#a9cfe0', p.shadeOf(side)));
      if (!p.night) for (const [u, c] of [[1.32, '#e8453c'], [1.5, '#3f7fd6'], [1.68, '#f4c542']] as const) p.wall(side, 0.6, u - 0.05, u + 0.05, 0.14, 0.26, p.col(c));
    } },
  });
  // The model's stool with its still life (or the cone), and the easels round it.
  m.add(1.44, 1.0, 0, 1.56, 1.1, 0.28, (p) => {
    const lw = Math.max(1, p.B * 0.01);
    for (const [lx, ly] of [[1.46, 1.02], [1.54, 1.02], [1.54, 1.08], [1.46, 1.08]]) p.line(lx, ly, 0, 1.5 + (lx - 1.5) * 0.6, 1.05 + (ly - 1.05) * 0.6, 0.12, p.col('#6b4a2f'), lw);
    p.cylinder(1.5, 1.05, 0.12, 0.135, 0.05, '#8a5d3b', true);
    if (cone) {
      const g = ctx(p), X = p.X(1.5, 1.05), Yb = p.Y(1.5, 1.05, 0.135), Yt = p.Y(1.5, 1.05, 0.27), R = 0.035 * p.S;
      g.fillStyle = p.col(CONE);
      g.beginPath(); g.moveTo(X - R, Yb); g.lineTo(X, Yt); g.lineTo(X + R, Yb); g.closePath(); g.fill();
      g.fillStyle = p.col('#ffffff');
      g.fillRect(X - R * 0.55, Yb - (Yb - Yt) * 0.45, R * 1.1, Math.max(1, (Yb - Yt) * 0.12));
    } else if (!st.closed) {
      p.cylinder(1.5, 1.05, 0.135, 0.2, 0.022, '#3f7fd6', true);
      for (let k = 0; k < 3; k++) p.disc(1.49 + k * 0.012, 1.05, 0.22 + (k % 2) * 0.01, 0.016, p.col(['#e8453c', '#f4c542', '#e98ad0'][k]));
    }
  });
  const easels: [number, number][] = [[1.22, 1.32], [1.42, 1.42], [1.64, 1.42], [1.84, 1.3]];
  easels.forEach(([ex, ey], k) => {
    m.add(ex - 0.05, ey - 0.05, 0, ex + 0.06, ey + 0.03, 0.25, (p) => easel(p, ex, ey, k + v, picture));
    if (!st.closed) people(m, [[ex + 0.02, ey + 0.11, k * 9 + 3]], 0, { shirt: PAINTS[(k + 1) % 5] });
  });
  if (!st.closed) people(m, clearOf(m, [[1.2, 0.9, 77]], 0.03), 0, { shirt: '#2e3238' });
  // Open studio: finished canvases hung along the courtyard.
  if (st.busy && !st.event) {
    m.add(1.1, 1.86, 0, 1.9, 1.9, 0.3, (p) => {
      p.line(1.12, 1.88, 0.28, 1.88, 1.88, 0.28, p.col('#5d6168'), Math.max(0.6, p.B * 0.005));
      for (const px of [1.12, 1.88]) p.line(px, 1.88, 0, px, 1.88, 0.29, p.col('#6b4a2f'), Math.max(1, p.B * 0.01));
      for (let k = 0; k < 5; k++) {
        const cx = 1.22 + k * 0.14;
        p.poly([cx - 0.05, 1.88, 0.27, cx + 0.05, 1.88, 0.27, cx + 0.05, 1.88, 0.15, cx - 0.05, 1.88, 0.15], p.col(PAINTS[(k + v) % 6]));
      }
    });
    people(m, clearOf(m, scatter(1.1, 1.5, 0.8, 0.3, 10, 17 + v, 0.09), 0.03).slice(0, 4));
  }
  // A sculpture on the lawn, lamps.
  m.add(0.3, 1.5, 0, 0.62, 1.82, 0.5, (p) => {
    p.box(0.38, 1.58, 0, 0.16, 0.16, 0.08, '#cfc8bb');
    const pts: number[] = [];
    for (let k = 0; k <= 10; k++) { const a = Math.PI * (k / 10); pts.push(0.46 + Math.cos(a) * 0.12, 1.66, 0.08 + Math.sin(a) * 0.3); }
    p.strokePoly(pts, p.col('#d0312d'), Math.max(2, p.B * 0.03), false);
  });
  m.mark(0.38, 1.58, 0.16, 0.16, 0.38);
  lampPost(m, 1.04, 1.94, 0.36, true);
  lampPost(m, 1.93, 0.68, 0.36, true);
}

export const ART_SCHOOL = defineDistrict({
  key: 'art_school', name: 'Art School', family: 'services', size: 2, height: 1.0, variants: 2,
  stages: ['A class painting at easels', 'Open studio, canvases hung outside', 'Easels bare', 'A traffic cone on the stool and on every canvas'],
  front: 'The courtyard and the lawn face +y; the gallery opens onto the courtyard.',
  lit: 'staff',
  build: artSchool,
});

// ---- City Museum ---------------------------------------------------------------------------------

const STONE = '#ece6d6', STONE_DARK = '#d8cfbd';
const BANNERS = [['#c8362c', '#2f8f8f', '#e0a82e'], ['#6b3fa0', '#2f6fbf', '#e8833a']] as const;

function cityMuseum(m: DistrictModel, v: number, st: Stage): void {
  const x = 0.35, y = 0.3, w = 2.3, d = 1.45, h = 0.8;
  const cols = Array.from({ length: 8 }, (_, k) => 0.62 + k * (1.76 / 7));
  lot(m, C.lawn, (p) => {
    p.flat(0.35, 1.7, 0.004, 2.3, 1.27, p.col('#d8d2c4'));
    for (let k = 0; k < 6; k++) p.flat(0.4, 2.3 + k * 0.11, 0.0045, 2.2, 0.012, p.col('#c9c2b2'));
    p.flat(1.3, 2.28, 0.005, 0.4, 0.69, p.col('#cfc8b8'));
  });
  const hall = (p: Painter, side: Side) => {
    const [plane, lo, hi] = span(side, x, y, w, d), shade = p.shadeOf(side);
    p.wall(side, plane, lo, hi, 0, 0.12, p.col(STONE_DARK, shade));
    p.wall(side, plane, lo, hi, h - 0.06, h, p.col(STONE_DARK, shade));
    if (side === 's') {
      p.wall(side, plane, 1.36, 1.64, 0.12, 0.54, p.col(STONE_DARK, shade));
      p.wall(side, plane, 1.38, 1.62, 0.12, 0.5, st.closed ? p.col('#6b4f2f', shade) : staffLit(p) ? p.lit('#ffd98a') : p.col('#4a3426', shade));
      return;
    }
    // Blind niches along the gallery walls.
    const n = Math.round((hi - lo) / 0.28);
    for (let k = 0; k < n; k++) {
      const u = lo + (k + 0.5) * (hi - lo) / n;
      p.wall(side, plane, u - 0.05, u + 0.05, 0.2, 0.62, p.col(STONE_DARK, shade * 0.9));
    }
  };
  m.box(x, y, 0, w, d, h, STONE, { faces: allSides(hall), top: '#cfc8b8' });
  m.mark(x, y, w, d, h);
  // The glass pyramid over the atrium, lit from inside at night.
  m.add(1.05, 0.6, h, 1.95, 1.5, h + 0.5, (p) => {
    const lit = staffLit(p);
    p.hipRoof(1.05, 0.6, h, 0.9, 0.9, 0.5, lit ? '#ffe9b0' : '#9cc3d6', 0, lit);
    const g = ctx(p), apex: [number, number] = [p.X(1.5, 1.05), p.Y(1.5, 1.05, h + 0.5)];
    g.strokeStyle = lit ? 'rgba(160,120,60,0.5)' : p.rgba('#e9f2f6', 0.75);
    g.lineWidth = Math.max(0.5, p.B * 0.005);
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      for (const [bx, by] of [[1.05 + 0.9 * k / 6, 0.6], [1.05 + 0.9 * k / 6, 1.5], [1.05, 0.6 + 0.9 * k / 6], [1.95, 0.6 + 0.9 * k / 6]]) {
        g.moveTo(p.X(bx, by), p.Y(bx, by, h)); g.lineTo(apex[0], apex[1]);
      }
    }
    g.stroke();
    if (lit) glowAt(p, 1.5, 1.05, h + 0.25, 0.6, '#ffd98a', 0.25);
  });
  m.mark(1.25, 0.8, 0.5, 0.5, h + 0.5);
  // The portico: stylobate, steps, eight columns, the entablature and the pediment.
  m.solid(0.45, y + d, 0, 2.1, 0.31, 0.14, STONE, { top: '#e4ddcc' });
  m.solid(0.55, 2.06, 0, 1.9, 0.12, 0.09, STONE, { top: '#e4ddcc' });
  m.solid(0.65, 2.18, 0, 1.7, 0.1, 0.045, STONE, { top: '#e4ddcc' });
  for (const cx of cols) {
    m.add(cx - 0.045, 1.885, 0.14, cx + 0.045, 1.975, 0.74, (p) => {
      p.cylinder(cx, 1.93, 0.14, 0.74, 0.042, '#f4efe2', false);
      p.box(cx - 0.05, 1.88, 0.14, 0.1, 0.1, 0.02, '#e4ddcc');
      p.box(cx - 0.052, 1.878, 0.72, 0.104, 0.104, 0.02, '#e4ddcc');
    });
  }
  // Banners between the columns, uplit at night; furled when closed.
  BANNERS[v].forEach((hex, k) => {
    const bx = (cols[1 + 2 * k] + cols[2 + 2 * k]) / 2;
    m.add(bx - 0.065, 1.84, 0.28, bx + 0.065, 1.87, 0.74, (p) => {
      const lit = !!p.night && !!p.lights;
      if (st.closed) { p.box(bx - 0.06, 1.85, 0.68, 0.12, 0.02, 0.04, hex); return; }
      p.poly([bx - 0.06, 1.86, 0.72, bx + 0.06, 1.86, 0.72, bx + 0.06, 1.86, 0.32, bx, 1.86, 0.29, bx - 0.06, 1.86, 0.32], lit ? p.lit(hex, 0.9) : p.col(hex));
      if (p.visible('s')) wallDisc(p, 's', 1.86, bx, 0.56, 0.035, lit ? p.lit('#fff6e0') : p.col('#fff6e0'), 10);
      if (lit) glowAt(p, bx, 1.87, 0.5, 0.16, '#ffd9a0', 0.22);
    });
  });
  m.add(0.43, 1.73, 0.74, 2.57, 2.08, 1.1, (p) => {
    p.box(0.45, y + d, 0.74, 2.1, 0.31, 0.1, STONE, { faces: allSides((q, side) => {
      const [plane, lo, hi] = span(side, 0.45, y + d, 2.1, 0.31);
      q.wall(side, plane, lo, hi, 0.77, 0.79, q.col(STONE_DARK, q.shadeOf(side)));
    }) });
    p.gable(0.45, y + d, 0.84, 2.1, 0.31, 0.24, '#cfc8b8', STONE, 0.02, 'y');
    if (p.visible('s')) wallDisc(p, 's', 2.06, 1.5, 0.92, 0.05, p.col(STONE_DARK), 12);
  });
  m.mark(0.45, y + d, 2.1, 0.31, 1.08);
  // The lawns: a sculpture and trees; plaza lamps.
  m.add(0.08, 0.84, 0, 0.3, 1.16, 0.46, (p) => {
    p.box(0.12, 0.92, 0, 0.14, 0.14, 0.06, '#cfc8bb');
    p.box(0.15, 0.95, 0.06, 0.08, 0.08, 0.18, '#2f3d55');
    p.box(0.13, 0.97, 0.24, 0.12, 0.04, 0.16, '#c8362c');
  });
  tree(m, 2.82, 0.6, 1, 0.85, 11);
  tree(m, 2.8, 1.4, 0, 0.9, 12);
  lampPost(m, 0.4, 2.62, 0.4, true);
  lampPost(m, 2.6, 2.62, 0.4, true);
  // Visitors, the queue between velvet ropes, or the crate too wide for the doors.
  const rope = (pts: readonly (readonly [number, number])[]) => {
    m.add(Math.min(...pts.map((q) => q[0])) - 0.02, Math.min(...pts.map((q) => q[1])) - 0.02, 0,
      Math.max(...pts.map((q) => q[0])) + 0.02, Math.max(...pts.map((q) => q[1])) + 0.02, 0.12, (p) => {
        const lw = Math.max(0.8, p.B * 0.008);
        for (const [px, py] of pts) p.line(px, py, 0, px, py, 0.1, p.col('#c9a24d'), lw * 1.3);
        for (let k = 0; k + 1 < pts.length; k++) {
          const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
          p.strokePoly([ax, ay, 0.09, (ax + bx) / 2, (ay + by) / 2, 0.07, bx, by, 0.09], p.col('#a3162b'), lw, false);
        }
      });
  };
  if (st.event) {
    vehicle(m, 1.5, 2.7, 1, { L: 1.3, W: 0.24, H: 0.06, body: '#4a5058', cab: { L: 0.2, H: 0.22, body: CAR_PAINT[(v + 1) % 8] } }, true);
    m.add(0.92, 2.58, 0.09, 1.92, 2.82, 0.66, (p) => {
      p.box(0.94, 2.6, 0.09, 0.96, 0.2, 0.52, '#c9a46a', { top: '#d6b47a', faces: allSides((q, side) => {
        const [plane, lo, hi] = span(side, 0.94, 2.6, 0.96, 0.2), shade = q.shadeOf(side);
        for (const z of [0.2, 0.36, 0.5]) q.wall(side, plane, lo, hi, z, z + 0.012, q.col('#9a7a48', shade));
        for (const f of [0.02, 0.98]) { const u = lo + (hi - lo) * f; q.wall(side, plane, u - 0.012, u + 0.012, 0.09, 0.61, q.col('#9a7a48', shade)); }
        if (side === 's' || side === 'n') wallShape(q, side, plane, [1.42, 0.3, 1.5, 0.42, 1.58, 0.3, 1.53, 0.3, 1.53, 0.24, 1.47, 0.24, 1.47, 0.3], q.col('#a3162b', shade));
      }) });
    });
    rope([[0.7, 2.5], [2.3, 2.5]]);
    people(m, clearOf(m, [[0.82, 2.4, 1], [1.0, 2.38, 2], [1.2, 2.42, 3], [1.45, 2.4, 4], [1.7, 2.38, 5], [1.95, 2.42, 6], [2.18, 2.4, 7]], 0.02));
  } else if (st.busy) {
    rope([[0.7, 2.42], [2.3, 2.42]]);
    rope([[0.7, 2.66], [2.3, 2.66]]);
    const queue: [number, number, number][] = [];
    for (let k = 0; k < 9; k++) queue.push([0.8 + k * 0.17, 2.54, k + 10]);
    for (let k = 0; k < 8; k++) queue.push([0.85 + k * 0.17, 2.78, k + 30]);
    for (let k = 0; k < 6; k++) queue.push([0.75 + k * 0.28, 2.32, k + 50]);
    people(m, clearOf(m, queue, 0.02));
  } else if (!st.closed) {
    people(m, clearOf(m, [[0.9, 2.3, 1], [1.4, 2.4, 2], [1.55, 2.6, 3], [2.0, 2.35, 4], [2.2, 2.7, 5], [1.1, 2.75, 6]], 0.03));
  }
}

export const CITY_MUSEUM = defineDistrict({
  key: 'city_museum', name: 'City Museum', family: 'services', size: 3, height: 1.4, variants: 2,
  stages: ['Visitors on the steps', 'A blockbuster queue between velvet ropes', 'Banners furled, doors shut', 'A crate too wide for the doors, roped off and admired'],
  front: 'The portico, the steps and the plaza face +y.',
  lit: 'staff',
  build: cityMuseum,
});

// ---- Amphitheater --------------------------------------------------------------------------------

const BOWL = { cx: 1.5, cy: 0.95, in: [0.62, 0.42], out: [1.4, 1.9], tiers: 5, segs: 10 };

// The seating bowl: grass terraces rising away from the stage, drawn cell by cell from back to
// front for the painter's view, with the audience on them during a show.
function bowl(p: Painter, crowd: number, seed: number): void {
  const { cx, cy, tiers, segs } = BOWL;
  const pt = (f: number, t: number): [number, number] => {
    const rx = BOWL.in[0] + (BOWL.out[0] - BOWL.in[0]) * f, ry = BOWL.in[1] + (BOWL.out[1] - BOWL.in[1]) * f, a = Math.PI * t;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  };
  const cells: { k: number; s: number; depth: number }[] = [];
  for (let k = 0; k < tiers; k++) {
    for (let s = 0; s < segs; s++) {
      const [mx, my] = pt((k + 0.5) / tiers, (s + 0.5) / segs);
      cells.push({ k, s, depth: p.A(mx, my) + p.Bv(mx, my) });
    }
  }
  cells.sort((a, b) => a.depth - b.depth);
  for (const { k, s } of cells) {
    const z = 0.04 + k * 0.05, f0 = k / tiers, f1 = (k + 1) / tiers, t0 = s / segs, t1 = (s + 1) / segs;
    const corners = [pt(f0, t0), pt(f0, t1), pt(f1, t1), pt(f1, t0)];
    for (let e = 0; e < 4; e++) {
      const [x0, y0] = corners[e], [x1, y1] = corners[(e + 1) & 3];
      // Outward normal of the edge for this winding: (dy, -dx) or its opposite, toward the outside of the cell.
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ccx = corners.reduce((a, q) => a + q[0], 0) / 4, ccy = corners.reduce((a, q) => a + q[1], 0) / 4;
      let nx = y1 - y0, ny = -(x1 - x0);
      if (nx * (mx - ccx) + ny * (my - ccy) < 0) { nx = -nx; ny = -ny; }
      const shade = faceShade(p, nx, ny);
      if (shade === null) continue;
      p.poly([x0, y0, 0, x1, y1, 0, x1, y1, z, x0, y0, z], p.col('#c9c2b2', shade));
    }
    const aisle = s === 3 || s === 6;
    p.poly(corners.flatMap(([px, py]) => [px, py, z]), p.col(aisle ? '#d8d0bd' : k % 2 ? '#86c46a' : '#7cbd61'));
    if (crowd > 0 && !aisle) {
      const n = 3;
      for (let i = 0; i < n; i++) {
        if (hash01(k * 31 + s, i, seed) > crowd) continue;
        const [fx, fy] = pt((k + 0.55) / tiers, (s + (i + 0.5) / n) / segs);
        figure(p, fx, fy, z, k * 37 + s * 5 + i, { seat: true, h: 0.17 });
      }
    }
  }
}

// The stage under its band shell: concentric white arches stepping back and down, the shell's
// inner face between them, and whoever is playing. From in front the arches go back to front; from
// behind, front to back.
function stageAndShell(p: Painter, band: number, show: boolean): void {
  p.box(0.9, 0.45, 0, 1.2, 0.5, 0.1, '#5d4a3a', { top: '#a07a50' });
  const rings = [0, 1, 2, 3].map((k) => ({ y: 0.5 - k * 0.1, r: 0.66 - k * 0.09 }));
  const front = p.A(0, 1) - p.A(0, 0) + p.Bv(0, 1) - p.Bv(0, 0) > 0;
  const arc = (y: number, r: number, rev = false): number[] => {
    const out: number[] = [];
    for (let i = 0; i <= 12; i++) { const t = Math.PI * (rev ? 1 - i / 12 : i / 12); out.push(1.5 + Math.cos(t) * r, y, 0.1 + Math.sin(t) * r); }
    return out;
  };
  const performers = () => {
    for (let k = 0; k < band; k++) figure(p, 1.22 + k * 0.18, 0.78 - (k % 2) * 0.06, 0.1, k * 13 + 5, { shirt: ['#2e3238', '#d64545', '#f4f1ea', '#8c5bb8'][k % 4] });
    if (show && p.night) for (const [lx, hex] of [[1.3, '#ff5ad1'], [1.5, '#5ad1ff'], [1.7, '#ffd84a']] as const) glowAt(p, lx, 0.72, 0.12, 0.22, hex, 0.35);
    // Rehearsing after dark: plain work lights wash the stage.
    else if (band > 0 && staffLit(p)) glowAt(p, 1.5, 0.7, 0.2, 0.42, '#ffe9b8', 0.32);
  };
  const shell = () => {
    const order = front ? [3, 2, 1, 0] : [0, 1, 2, 3];
    const back = rings[3];
    if (front) {
      const disc = [...arc(back.y - 0.02, back.r - 0.02)];
      p.poly(disc, p.col('#e9e4da', 0.85));
    }
    for (const k of order) {
      const { y, r } = rings[k];
      if (k < 3) {
        const nxt = rings[k + 1];
        p.poly([...arc(y, r - 0.035), ...arc(nxt.y, nxt.r - 0.035, true)], p.col('#e6e1d6', front ? 0.92 : 0.75));
      }
      p.poly([...arc(y, r), ...arc(y, r - 0.045, true)], p.col('#f7f5ef', front ? 1.0 : 0.85));
    }
    if (!front) p.poly(arc(back.y - 0.02, back.r - 0.02), p.col('#d9d4ca', 0.8));
  };
  if (front) { shell(); performers(); } else { performers(); shell(); }
}

// A lighting tower: a square truss with spotlights at the top, colored when the show is on.
function truss(m: DistrictModel, x: number, y: number, show: boolean): void {
  m.add(x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, 1.05, (p) => {
    const lw = Math.max(0.8, p.B * 0.008), c = p.col('#6f777f'), s = 0.04;
    const corners: [number, number][] = [[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]];
    for (const [cx, cy] of corners) p.line(cx, cy, 0, cx, cy, 0.95, c, lw);
    for (let z = 0.1; z < 0.95; z += 0.15) for (let k = 0; k < 4; k++) {
      const [ax, ay] = corners[k], [bx, by] = corners[(k + 1) & 3];
      p.line(ax, ay, z, bx, by, z + 0.15, c, lw * 0.7);
    }
    p.box(x - 0.06, y - 0.03, 0.95, 0.12, 0.06, 0.04, '#3a3f45');
    const on = show && !!p.night && !!p.lights;
    ['#ff5ad1', '#5ad1ff', '#ffd84a'].forEach((hex, k) => {
      const lx = x - 0.04 + k * 0.04;
      if (on) glowAt(p, lx, y, 1.0, 0.1, hex, 0.5);
      p.disc(lx, y, 1.0, 0.018, on ? p.lit(hex) : p.col('#9aa1a8'));
    });
  });
  m.mark(x - 0.05, y - 0.05, 0.1, 0.1, 1.0);
}

function amphitheater(m: DistrictModel, v: number, st: Stage): void {
  const show = st.busy, crowd = st.event ? 0.92 : st.busy ? 0.72 : st.open ? 0.08 : 0;
  lot(m, C.lawn, (p) => {
    p.flat(1.38, 2.3, 0.004, 0.24, 0.67, p.col('#d8d0bd'));
    p.flat(0.85, 0.08, 0.004, 1.3, 0.4, p.col('#cfc8b8'));
  });
  m.add(0.85, 0.08, 0, 2.15, 0.95, 0.85, (p) => stageAndShell(p, st.closed ? 0 : st.open ? 2 : 4, show));
  m.mark(0.9, 0.2, 1.2, 0.75, 0.78);
  m.add(0.08, 0.95, 0, 2.92, 2.86, 0.27, (p) => bowl(p, crowd, 7 + v));
  // The terraces shade themselves; the bowl counts for picking only.
  m.mass.push([0.1, 0.95, 2.8, 1.88, 0.25]);
  truss(m, 0.6, 0.62, show);
  truss(m, 2.4, 0.62, show);
  tree(m, 0.22, 0.32, 1, 0.85, 31);
  tree(m, 2.78, 0.32, 1, 0.8, 37);
  lampPost(m, 1.3, 2.9, 0.34);
  lampPost(m, 1.7, 2.9, 0.34);
  if (st.event) {
    // The light show: beams from the towers into the night.
    m.add(0.2, 0.2, 1.05, 2.8, 1.2, 2.0, (p) => {
      if (!p.night) return;
      const g = ctx(p);
      for (const [x0, x1, hex] of [[0.6, 0.3, 'rgba(255,90,209,0.18)'], [0.6, 1.1, 'rgba(90,209,255,0.18)'], [2.4, 1.9, 'rgba(255,216,74,0.18)'], [2.4, 2.7, 'rgba(255,90,209,0.18)']] as const) {
        const X0 = p.X(x0, 0.62), Y0 = p.Y(x0, 0.62, 1.0), X1 = p.X(x1, 0.4), Y1 = p.Y(x1, 0.4, 1.95), W = p.B * 0.08;
        g.fillStyle = hex;
        g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X1 - W, Y1); g.lineTo(X1 + W, Y1); g.closePath(); g.fill();
      }
    });
  }
}

export const AMPHITHEATER = defineDistrict({
  key: 'amphitheater', name: 'Amphitheater', family: 'services', size: 3, height: 2.0, variants: 2,
  stages: ['A rehearsal on stage', 'A concert, the terraces full', 'Empty', 'A night concert with the light show'],
  front: 'The stage and its sound face +y, across the terraces; the shell backs onto -y.',
  lit: 'staff',
  build: amphitheater,
});

// ---- Farmers Market ------------------------------------------------------------------------------

const TENTS = ['#d9534f', '#3c9d5d', '#2f7fc1', '#e8a33d', '#8e5bb5', '#d9534f', '#e8a33d', '#3c9d5d'] as const;
const PRODUCE = ['#d8362b', '#f0a04b', '#ecc23e', '#5fa043', '#8c3f8c', '#e8453c'] as const;

function crates(p: Painter, x: number, y: number, w: number, z: number, seed: number, full: boolean): void {
  const n = Math.max(1, Math.round(w / 0.07));
  for (let k = 0; k < n; k++) {
    const cx = x + (k + 0.5) * w / n;
    p.box(cx - 0.028, y - 0.03, z, 0.056, 0.06, 0.025, '#b38b5d', { top: full ? PRODUCE[(k + seed) % PRODUCE.length] : '#8a6a44' });
  }
}

function farmersMarket(m: DistrictModel, v: number, st: Stage): void {
  const open = !st.closed && !st.event, carts = st.event;
  lot(m, '#d6cfc0', (p) => {
    p.flat(0.08, 0.92, 0.004, 1.86, 0.16, p.col('#cbc3b2'));
    p.flat(0.08, 1.46, 0.004, 1.7, 0.1, p.col('#cbc3b2'));
  });
  // The market hall: posts, long tables of produce and the vendors, a gable roof, string lights.
  m.add(0.1, 0.1, 0, 1.9, 0.88, 0.62, (p) => {
    const lw = Math.max(1.2, p.B * 0.016), wood = p.col('#7a5a3c');
    const posts: [number, number][] = [];
    for (let k = 0; k <= 4; k++) for (const py of [0.14, 0.84]) posts.push([0.14 + k * 0.43, py]);
    const depth = (px: number, py: number) => p.A(px, py) + p.Bv(px, py), mid = depth(1.0, 0.49);
    for (const [px, py] of posts) if (depth(px, py) < mid) p.line(px, py, 0, px, py, 0.42, wood, lw);
    for (const ty of [0.32, 0.62]) {
      p.box(0.25, ty - 0.05, 0, 1.5, 0.1, 0.08, '#9a7650', { top: '#b08a60' });
      if (!st.closed) crates(p, 0.27, ty, 1.46, 0.08, Math.round(ty * 10) + v, open);
    }
    if (open) for (let k = 0; k < 4; k++) figure(p, 0.4 + k * 0.38, 0.47, 0, k * 11 + 2, { shirt: ['#f4f1ea', '#4aa36c', '#d64545', '#e8c547'][k] });
    for (const [px, py] of posts) if (depth(px, py) >= mid) p.line(px, py, 0, px, py, 0.42, wood, lw);
    p.gable(0.12, 0.12, 0.42, 1.76, 0.74, 0.16, v === 0 ? '#7a3b2e' : '#3f6b4f', '#c9b99a', 0.04, 'x');
    stringLights(p, [0.12, 0.88, 0.42, 1.0, 0.88, 0.42, 1.88, 0.88, 0.42], true);
  });
  m.mark(0.12, 0.12, 1.76, 0.74, 0.58);
  // Two rows of tents with tables of crates; folded away when the market is shut.
  const rows = [1.1, 1.58], xs = [0.12, 0.52, 0.92, 1.32];
  rows.forEach((ty, r) => xs.forEach((tx, c) => {
    const w = 0.34, d = 0.3, k = r * 4 + c, hex = TENTS[(k + v) % TENTS.length];
    m.add(tx, ty, 0, tx + w, ty + d, 0.4, (p) => {
      if (open) {
        p.box(tx + 0.04, ty + 0.16, 0, w - 0.08, 0.1, 0.08, '#9a7650', { top: '#b08a60' });
        crates(p, tx + 0.05, ty + 0.21, w - 0.1, 0.08, k + v, true);
        figure(p, tx + w / 2, ty + 0.08, 0, k * 7 + 1, { shirt: hex });
      }
      const lw = Math.max(1, p.B * 0.01);
      for (const [lx, ly] of [[tx + 0.02, ty + 0.02], [tx + w - 0.02, ty + 0.02], [tx + w - 0.02, ty + d - 0.02], [tx + 0.02, ty + d - 0.02]]) {
        p.line(lx, ly, 0, lx, ly, open ? 0.3 : 0.18, p.col('#c9ccd0'), lw);
      }
      if (open) p.hipRoof(tx, ty, 0.3, w, d, 0.08, hex, 0.01);
      else p.box(tx + 0.02, ty + d / 2 - 0.02, 0.16, w - 0.04, 0.04, 0.04, hex);
    });
    m.mark(tx, ty, w, d, open ? 0.38 : 0.2);
  }));
  // The farm pickup unloading crates.
  if (open) {
    vehicle(m, 1.86, 1.48, 2, { L: 0.46, W: 0.17, H: 0.06, body: '#8a6a44', cab: { L: 0.15, H: 0.16, body: '#4aa36c' } }, true);
    m.add(1.78, 1.25, 0.09, 1.94, 1.55, 0.18, (p) => crates(p, 1.8, 1.32, 0.12, 0.09, 3, true));
  }
  // Shoppers in the aisles, or the carts holding places overnight.
  if (open) {
    const n = st.busy ? 18 : 8;
    people(m, clearOf(m, [...scatter(0.12, 0.9, 1.75, 0.18, n, 11 + v, 0.08), ...scatter(0.12, 1.44, 1.6, 0.12, n, 23 + v, 0.08), ...scatter(0.12, 1.9, 1.6, 0.06, n, 29 + v, 0.08)], 0.03)
      .slice(0, n), 0, {});
  }
  if (carts) {
    // Two queues of empty shopping carts: along the aisle by the hall, and along the front walk.
    for (let k = 0; k < 8; k++) shoppingCart(m, 0.22 + k * 0.2, 1.0);
    for (let k = 0; k < 8; k++) shoppingCart(m, 0.22 + k * 0.19, 1.935);
  }
  lampPost(m, 1.92, 0.96, 0.36, true);
  tree(m, 1.86, 1.9, 1, 0.55, 5);
}

// An empty shopping cart: wheels, a wire basket (dark inside, pale sides) and a red push handle on
// its west end, so a row of them reads as a queue nose to tail.
function shoppingCart(m: DistrictModel, cx: number, cy: number): void {
  const L = 0.13, W = 0.08, x0 = cx - L / 2, y0 = cy - W / 2;
  m.add(x0 - 0.025, y0, 0, x0 + L, y0 + W, 0.16, (p) => {
    const lw = Math.max(0.7, p.B * 0.007), frame = p.col('#8f969c');
    for (const [wx, wy] of [[x0 + 0.018, y0 + 0.012], [x0 + L - 0.018, y0 + 0.012], [x0 + 0.018, y0 + W - 0.012], [x0 + L - 0.018, y0 + W - 0.012]]) {
      p.disc(wx, wy, 0.012, 0.012, p.col('#2e3238'));
    }
    p.line(x0 + 0.015, cy, 0.03, x0 + L - 0.015, cy, 0.03, frame, lw);
    p.box(x0, y0, 0.05, L, W, 0.08, '#c3c9ce', { top: '#59606b' });
    for (const ey of [y0 + 0.006, y0 + W - 0.006]) p.line(x0, ey, 0.13, x0 - 0.02, ey, 0.155, frame, lw);
    p.line(x0 - 0.02, y0 + 0.004, 0.155, x0 - 0.02, y0 + W - 0.004, 0.155, p.col('#d03a2f'), lw * 2.2);
  });
}

export const FARMERS_MARKET = defineDistrict({
  key: 'farmers_market', name: 'Farmers Market', family: 'services', size: 2, height: 0.8, variants: 2,
  stages: ['Shoppers in the aisles', 'Market day crowds', 'Racks bare, tents down', 'Empty carts lined up overnight to hold places'],
  front: 'The tents and the shopping aisles face +y; the farm pickup unloads on the east side.',
  lit: 'staff',
  build: farmersMarket,
});
