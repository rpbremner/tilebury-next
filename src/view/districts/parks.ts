/* Parks: three places to be outdoors that each look like what they are for (the Public Pool is in
   pool.ts).

   Town Plaza (2x2): a paved square downtown with a small fountain (or a shade tree in a round
   planter with a circular bench), café umbrellas, a coffee kiosk, benches, corner planters, lamps
   and string lights. Open: people strolling and sitting. Busy: a crowd and extra umbrellas.
   Closed: empty, umbrellas furled. Event: café umbrellas take over the whole square and the
   fountain runs dry.

   Sports Field (3x3): mown stripes, a soccer pitch inside a running track (or a ball diamond),
   goals, aluminum bleachers, a scoreboard, a clubhouse and four light masts. Open: a practice.
   Busy: a game with a crowd in the stands. Closed: empty. Event: a night game under the lights.

   Woodland Park (4x4): dense mixed woods round a pond, a looping dirt trail from a trailhead with
   a map board, a lamp and a bench, a timber picnic shelter, rocks and reeds. Open: hikers and a dog
   walker. Busy: picnickers and families. Closed: no one. Event: the forest edge trimmed into a
   topiary sawtooth factory, chimney and all, with the gardener still at it.

   Each lot's ground reaches a little past its edges (PARK_JOIN, as the Park's lawn does), so that
   neighboring parks meet with no strip of grass between them. */
import { hash01, hashInt } from '../../core/util.js';
import { PARK_JOIN } from '../sprites.js';
import { defineDistrict, type Stage } from './art.ts';
import {
  allSides, bench, block, clearOf, ctx, figure, floodMast, glowAt, groundPoly, lampPost, lines, lot, people, scatter, shrub,
  stringLights, staffLit, trail, tree, umbrella, type DistrictModel,
} from './kit.ts';

const UMBRELLAS = ['#d9534f', '#3c9d5d', '#2f7fc1', '#e8a33d', '#8e5bb5'] as const;

// Points round a rounded rectangle, as sprites.js's roundedRect: [x, y] pairs, k per corner.
function roundRect(cx: number, cy: number, hx: number, hy: number, rr: number, k = 5): number[] {
  const pts: number[] = [];
  const corners: [number, number, number][] = [[cx + hx - rr, cy + hy - rr, 0], [cx - hx + rr, cy + hy - rr, 0.5], [cx - hx + rr, cy - hy + rr, 1], [cx + hx - rr, cy - hy + rr, 1.5]];
  for (const [ox, oy, a0] of corners) {
    for (let i = 0; i <= k; i++) {
      const a = (a0 + 0.5 * i / k) * Math.PI;
      pts.push(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr);
    }
  }
  return pts;
}

// ---- Town Plaza -----------------------------------------------------------------------------------

function townPlaza(m: DistrictModel, v: number, st: Stage): void {
  const brick = v === 0, takeover = st.event;
  // The paving runs to the lot's edges and a little past, as the parks' lawns do, so that the
  // square meets a neighboring park without a strip of grass between.
  lot(m, brick ? '#c98f6c' : '#cfcbc2', (p) => {
    // Paving: a border band, then courses or a compass inlay.
    p.flat(0.1, 0.1, 0.004, 1.8, 1.8, p.col(brick ? '#d19a78' : '#d8d4cb'));
    if (brick && p.B >= 40) {
      const segs: number[] = [];
      for (let k = 1; k < 12; k++) segs.push(0.1, 0.1 + k * 0.15, 1.9, 0.1 + k * 0.15);
      lines(p, segs, 0.005, '#b57a59', 0.006);
    } else if (!brick) {
      for (const r of [0.62, 0.5]) {
        const ring: number[] = [];
        for (let k = 0; k <= 32; k++) { const a = k / 32 * Math.PI * 2; ring.push(1 + Math.cos(a) * r, 1 + Math.sin(a) * r, 0.005); }
        p.strokePoly(ring, p.col('#a9a398'), Math.max(0.6, p.B * 0.008), false);
      }
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2, r = k % 2 ? 0.5 : 0.62;
        groundPoly(p, [1 + Math.cos(a) * r, 1 + Math.sin(a) * r, 1 + Math.cos(a + 0.2) * 0.3, 1 + Math.sin(a + 0.2) * 0.3,
          1 + Math.cos(a - 0.2) * 0.3, 1 + Math.sin(a - 0.2) * 0.3], 0.005, p.col(k % 2 ? '#bdb6a9' : '#a9a398'));
      }
    }
  }, -PARK_JOIN);
  // Corner planters: trees at the back, flowers at the front.
  for (const [px, py, trees] of [[0.12, 0.12, true], [1.6, 0.12, true], [0.12, 1.6, false], [1.6, 1.6, false]] as const) {
    m.solid(px, py, 0, 0.28, 0.28, 0.08, '#b9b1a1', { top: '#6c9d4f' });
    if (trees) tree(m, px + 0.14, py + 0.14, 1, 0.8, Math.round(px * 10 + py), 0.08);
    else for (const [dx, dy] of [[0.08, 0.08], [0.2, 0.1], [0.12, 0.2]]) shrub(m, px + dx, py + dy, 0.045, '#4c9645', ['#e5484d', '#f4c542', '#e98ad0'][hashInt(dx * 100, dy * 100, v) % 3], 0.08);
  }
  // The centerpiece: a fountain (dry when the umbrellas take over) or a shade tree in a round planter.
  if (v === 0) {
    m.add(0.72, 0.72, 0, 1.28, 1.28, 0.42, (p) => {
      p.cylinder(1, 1, 0, 0.08, 0.27, '#d8d0c0', false);
      p.disc(1, 1, 0.08, 0.27, p.col('#e4ddcf'));
      p.disc(1, 1, 0.081, 0.23, takeover ? p.col('#b9b1a1') : p.night ? p.lit('#3fb7cf') : p.col('#6cc3dd'));
      p.cylinder(1, 1, 0.08, 0.22, 0.04, '#d9d3c7', true);
      p.cylinder(1, 1, 0.22, 0.25, 0.1, '#d8d0c0', true);
      if (!takeover && !st.closed) {
        const g = ctx(p), X = p.X(1, 1), Y = p.Y(1, 1, 0.34), R = 0.12 * p.S;
        g.strokeStyle = p.night ? p.lit('#dff6ff') : p.rgba('#ffffff', 0.85);
        g.lineWidth = Math.max(0.7, p.B * 0.007);
        g.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2, ex = X + Math.cos(a) * R * 1.6, ey = Y + Math.sin(a) * R * 0.8 + R * 1.2;
          g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * R, Y - R * 0.7, ex, ey);
        }
        g.stroke();
        if (p.night) glowAt(p, 1, 1, 0.12, 0.3, '#9fe8ff', 0.25);
      }
    });
    m.mark(0.74, 0.74, 0.52, 0.52, 0.3);
  } else {
    m.solid(0.78, 0.78, 0, 0.44, 0.44, 0.1, '#b9b1a1', { top: '#6c9d4f' });
    tree(m, 1, 1, 1, 1.05, 77, 0.1);
    for (const [bx, by, along] of [[1, 0.68, true], [1, 1.32, true], [0.68, 1, false], [1.32, 1, false]] as const) bench(m, bx, by, along, '#8a5d3b');
  }
  // The coffee kiosk.
  block(m, 0.16, 0.6, 0, 0.26, 0.3, 0.22, '#2f6b4f', {
    top: '#e9e2d0', bands: [[0.17, 0.2, '#e9e2d0']],
    faces: { e: (p, side) => p.wall(side, 0.42, 0.66, 0.84, 0.08, 0.16, staffLit(p) || p.night ? p.lit('#ffe2a0') : p.col('#e9e2d0', p.shadeOf(side))) },
  });
  // Benches and lamps.
  if (v === 0) for (const [bx, by, along] of [[0.75, 1.72, true], [1.3, 0.3, true]] as const) if (!takeover || bx !== 0.75) bench(m, bx, by, along);
  for (const [lx, ly] of [[0.5, 0.5], [1.5, 1.5], [0.5, 1.5], [1.5, 0.5]] as const) lampPost(m, lx, ly, 0.38);
  // Café tables under umbrellas along the east side; when they take over, everywhere they fit.
  const cafe: [number, number][] = [[1.74, 0.62], [1.74, 0.94], [1.74, 1.26]];
  const more: [number, number][] = st.busy ? [[1.25, 1.74], [0.3, 1.25]] : [];
  const sprawl: [number, number][] = takeover ? [[1.0, 0.3], [0.7, 0.3], [0.62, 1.74], [1.0, 1.52], [1.28, 1.42], [0.3, 1.0], [1.3, 0.6], [0.72, 1.3]] : [];
  let k = 0;
  for (const [ux, uy] of [...cafe, ...more, ...sprawl]) {
    if (!clearOf(m, [[ux, uy, 0]], 0.14).length) continue;
    umbrella(m, ux, uy, 0.13, UMBRELLAS[(k++ + v) % UMBRELLAS.length], !st.closed);
  }
  m.add(1.47, 0.54, 0.33, 1.53, 1.46, 0.4, (p) => stringLights(p, [1.5, 0.5, 0.38, 1.5, 1.5, 0.38], false));
  // People, wherever there's room.
  if (!st.closed) {
    const n = takeover ? 14 : st.busy ? 16 : 7;
    people(m, clearOf(m, scatter(0.3, 0.3, 1.4, 1.4, n * 4, 31 + v, 0.09), 0.04).slice(0, n));
  }
}

export const TOWN_PLAZA = defineDistrict({
  key: 'town_plaza', name: 'Town Plaza', family: 'parks', size: 2, height: 1.0, variants: 2,
  stages: ['People strolling and sitting', 'A crowd and extra café tables', 'Empty, umbrellas furled', 'Café umbrellas take over, fountain dry'],
  front: 'Open on every side; the kiosk counter faces +x.',
  lit: 'always',
  build: townPlaza,
});

// ---- Sports Field ---------------------------------------------------------------------------------

const TEAMS = [['#d64545', '#f4f1ea'], ['#2f6fbf', '#f4f1ea']] as const;

// Aluminum bleachers rising toward +y along x, with spectators on the benches when there's a game.
function bleachers(m: DistrictModel, x: number, y: number, w: number, rows: number, crowd: number, seed: number): void {
  const step = 0.08, rise = 0.06, d = rows * step;
  m.add(x, y, 0, x + w, y + d, rows * rise + 0.12, (p) => {
    for (let r = 0; r < rows; r++) {
      const ry = y + r * step, z = (r + 1) * rise;
      p.box(x, ry, 0, w, step, z, '#b9bec3', { top: '#d6dadd' });
      if (crowd > 0) {
        const n = Math.round(w / 0.07 * crowd);
        for (let k = 0; k < n; k++) {
          if (hash01(k, r, seed) > crowd) continue;
          figure(p, x + 0.04 + (k + 0.5) * (w - 0.08) / n, ry + step * 0.5, z, k * 7 + r + seed, { seat: true, h: 0.17 });
        }
      }
    }
  });
  m.mark(x, y, w, d, rows * rise);
}

function goal(m: DistrictModel, gx: number, gy: number, back: number): void {
  m.add(gx - Math.max(0, -back) - 0.01, gy - 0.14, 0, gx + Math.max(0, back) + 0.01, gy + 0.14, 0.13, (p) => {
    const lw = Math.max(1, p.B * 0.01), c = p.col('#f7f7f2');
    p.poly([gx + back, gy - 0.12, 0, gx + back, gy + 0.12, 0, gx, gy + 0.12, 0.12, gx, gy - 0.12, 0.12], p.rgba('#ffffff', p.night ? 0.12 : 0.3));
    p.line(gx, gy - 0.12, 0, gx, gy - 0.12, 0.12, c, lw);
    p.line(gx, gy + 0.12, 0, gx, gy + 0.12, 0.12, c, lw);
    p.line(gx, gy - 0.12, 0.12, gx, gy + 0.12, 0.12, c, lw);
  });
}

function sportsField(m: DistrictModel, v: number, st: Stage): void {
  const soccer = v === 0, game = st.busy, lightsOn = st.busy;
  lot(m, '#7cc768', (p) => {
    for (let k = 0; k < 12; k += 2) p.flat(0.06, 0.06 + k * 0.24, 0.0035, 2.88, 0.24, p.col('#86d070'));
    const lw = 0.012;
    if (soccer) {
      const outer = roundRect(1.5, 1.42, 1.36, 1.12, 0.62), inner = roundRect(1.5, 1.42, 1.1, 0.86, 0.48);
      groundPoly(p, outer, 0.004, p.col('#c8664f'));
      groundPoly(p, inner, 0.0045, p.col('#7cc768'));
      for (let k = 0; k < 12; k += 2) {
        const y0 = Math.max(0.56, 0.06 + k * 0.24), y1 = Math.min(2.28, 0.06 + (k + 1) * 0.24);
        if (y1 > y0) p.flat(0.62, y0, 0.005, 1.76, y1 - y0, p.col('#86d070'));
      }
      for (const [hx, hy, rr] of [[1.27, 1.03, 0.56], [1.18, 0.94, 0.52]] as const) {
        const ring = roundRect(1.5, 1.42, hx, hy, rr), pts: number[] = [];
        for (let k = 0; k < ring.length; k += 2) pts.push(ring[k], ring[k + 1], 0.006);
        pts.push(ring[0], ring[1], 0.006);
        p.strokePoly(pts, p.col('#f2ece4'), Math.max(0.5, 0.006 * p.S), false);
      }
      lines(p, [0.62, 0.78, 2.38, 0.78, 2.38, 0.78, 2.38, 2.06, 2.38, 2.06, 0.62, 2.06, 0.62, 2.06, 0.62, 0.78, 1.5, 0.78, 1.5, 2.06,
        0.62, 1.12, 0.86, 1.12, 0.86, 1.12, 0.86, 1.72, 0.86, 1.72, 0.62, 1.72, 2.38, 1.12, 2.14, 1.12, 2.14, 1.12, 2.14, 1.72, 2.14, 1.72, 2.38, 1.72], 0.006, '#f7f7f2', lw);
      const circle: number[] = [];
      for (let k = 0; k <= 20; k++) { const a = k / 20 * Math.PI * 2; circle.push(1.5 + Math.cos(a) * 0.2, 1.42 + Math.sin(a) * 0.2, 0.006); }
      p.strokePoly(circle, p.col('#f7f7f2'), Math.max(0.6, lw * p.S), false);
    } else {
      // A ball diamond: home plate in the south-west corner, the infield dirt and its grass.
      const home: [number, number] = [0.55, 2.45], dirt: number[] = [home[0], home[1]];
      for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + (k / 12) * Math.PI / 2; dirt.push(home[0] + Math.cos(a) * 1.25, home[1] + Math.sin(a) * 1.25); }
      groundPoly(p, dirt, 0.004, p.col('#c49a6c'));
      groundPoly(p, [0.68, 2.32, 1.3, 2.32, 1.3, 1.7, 0.68, 1.7], 0.0045, p.col('#86d070'));
      lines(p, [0.55, 2.45, 2.85, 2.45, 0.55, 2.45, 0.55, 0.15], 0.006, '#f7f7f2', 0.012);
      p.disc(0.99, 2.01, 0.006, 0.07, p.col('#c49a6c'));
      for (const [bx, by] of [[1.4, 2.45], [1.4, 1.6], [0.55, 1.6], [0.55, 2.45]]) p.flat(bx - 0.03, by - 0.03, 0.007, 0.06, 0.06, p.col('#ffffff'));
      const arc: number[] = [];
      for (let k = 0; k <= 16; k++) { const a = -Math.PI / 2 + (k / 16) * Math.PI / 2; arc.push(home[0] + Math.cos(a) * 2.28, home[1] + Math.sin(a) * 2.28, 0.006); }
      p.strokePoly(arc, p.col('#e8c547'), Math.max(0.8, p.B * 0.012), false);
    }
  }, -PARK_JOIN);
  if (soccer) {
    goal(m, 0.62, 1.42, -0.08);
    goal(m, 2.38, 1.42, 0.08);
    bleachers(m, 0.75, 2.6, 1.5, 4, game ? 0.85 : st.closed ? 0 : 0.15, 11);
  } else {
    // Backstop behind home, the dugouts and bleachers along the first-base line.
    m.add(0.25, 2.43, 0, 0.58, 2.76, 0.3, (p) => {
      const pts: number[] = [];
      for (let k = 0; k <= 6; k++) { const a = Math.PI * 0.5 + (k / 6) * Math.PI * 0.5; pts.push(0.55 + Math.cos(a) * 0.28, 2.45 + Math.sin(a) * 0.28); }
      for (let k = 0; k + 3 < pts.length; k += 2) {
        p.poly([pts[k], pts[k + 1], 0, pts[k + 2], pts[k + 3], 0, pts[k + 2], pts[k + 3], 0.28, pts[k], pts[k + 1], 0.28], p.rgba('#8d959e', 0.35));
        p.line(pts[k], pts[k + 1], 0, pts[k], pts[k + 1], 0.29, p.col('#9aa1a8'), Math.max(1, p.B * 0.008));
      }
    });
    for (const [dx, dy, dw, dd] of [[0.95, 2.62, 0.4, 0.12], [0.3, 1.75, 0.12, 0.4]] as const) {
      m.solid(dx, dy, 0, dw, dd, 0.12, '#2f5f8f', { top: '#3f6f9f' });
    }
    bleachers(m, 1.6, 2.6, 1.1, 4, game ? 0.85 : st.closed ? 0 : 0.15, 13);
  }
  // Scoreboard, clubhouse, light masts.
  m.add(1.22, 0.06, 0, 1.78, 0.16, 0.56, (p) => {
    for (const sx of [1.28, 1.72]) p.line(sx, 0.11, 0, sx, 0.11, 0.32, p.col('#5d6168'), Math.max(1, p.B * 0.012));
    p.box(1.24, 0.08, 0.3, 0.52, 0.06, 0.24, '#2e3238', { faces: allSides((q, side) => {
      if (side !== 's' && side !== 'n') return;
      const plane = side === 's' ? 0.14 : 0.08, on = lightsOn && !!q.night;
      for (let k = 0; k < 4; k++) q.wall(side, plane, 1.32 + k * 0.1, 1.38 + k * 0.1, 0.38, 0.47, on ? q.lit(k < 2 ? '#ffb84d' : '#ff5a4a') : q.col('#4a4f57'));
    }) });
  });
  m.mark(1.24, 0.08, 0.52, 0.06, 0.54);
  block(m, soccer ? 0.08 : 2.45, 0.08, 0, 0.42, 0.34, 0.24, '#e8e2d4', {
    top: '#b9b4aa', bands: [[0.2, 0.24, soccer ? '#2f5f9f' : '#c0392b']],
    windows: { z0: 0.09, z1: 0.18, every: 0.12, lit: 0.9 },
  });
  const masts: readonly (readonly [number, number])[] = soccer ? [[0.18, 0.62], [2.82, 0.62], [0.18, 2.4], [2.82, 2.4]] : [[0.15, 1.3], [0.62, 0.15], [2.85, 1.3], [2.85, 2.3]];
  for (const [x, y] of masts) floodMast(m, x, y, 1.35, lightsOn, false);
  // Players: a practice, or a game between two teams with a referee.
  if (!st.closed) {
    const spots: [number, number, number, string][] = [];
    const add = (x: number, y: number, team: number, k: number) => spots.push([x, y, k, TEAMS[team][0]]);
    if (soccer) {
      const n = game ? 9 : 4;
      for (let k = 0; k < n; k++) {
        add(0.85 + hash01(k, 1, 5) * 0.6, 0.95 + hash01(k, 2, 5) * 0.95, 0, k);
        if (game) add(1.55 + hash01(k, 3, 5) * 0.6, 0.95 + hash01(k, 4, 5) * 0.95, 1, k + 20);
      }
      add(0.7, 1.42, game ? 0 : 1, 40);
      if (game) add(2.3, 1.42, 1, 41);
    } else {
      for (const [x, y] of [[0.99, 2.01], [1.45, 2.38], [1.42, 1.58], [0.62, 1.62], [1.05, 1.55], [1.6, 1.05], [2.3, 1.6], [1.1, 0.7]] as const) add(x, y, 1, Math.round(x * 31 + y * 7));
      add(0.5, 2.37, 0, 3);
      if (game) add(0.66, 2.36, 0, 4);
    }
    if (game) spots.push([1.5, 1.2, 90, '#2e3238']);
    for (const [x, y, k, shirt] of spots) people(m, clearOf(m, [[x, y, k]], 0.035), 0, { shirt, h: 0.19 });
  }
}

export const SPORTS_FIELD = defineDistrict({
  key: 'sports_field', name: 'Sports Field', family: 'parks', size: 3, height: 1.45, variants: 2,
  stages: ['A practice on the field', 'A game with a crowd in the stands', 'Empty field', 'Night game under the lights'],
  front: 'The bleachers face the field from +y.',
  lit: 'always',
  build: sportsField,
});

// ---- Woodland Park ---------------------------------------------------------------------------------

const TRAIL = [2.0, 3.97, 2.0, 3.3, 1.25, 2.85, 0.95, 2.0, 1.35, 1.15, 2.35, 0.85, 3.15, 1.45, 3.1, 2.5, 2.0, 3.3];
const POND = { x: 2.15, y: 1.95, r: 0.42 };
const SHELTER = [0.45, 3.0, 0.62, 0.46] as const;

function nearTrail(x: number, y: number, d: number): boolean {
  for (let k = 0; k + 3 < TRAIL.length; k += 2) {
    const x0 = TRAIL[k], y0 = TRAIL[k + 1], x1 = TRAIL[k + 2], y1 = TRAIL[k + 3];
    const t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)));
    if (Math.hypot(x - (x0 + (x1 - x0) * t), y - (y0 + (y1 - y0) * t)) < d) return true;
  }
  return false;
}

// Whether a tree can stand at (x, y) in the woods: clear of the trail, the pond, the shelter, the
// trailhead, the rocks and the lamp, and of the topiary while the gardener is at it (the event).
export function woodlandRoom(x: number, y: number, gardener: boolean): boolean {
  const [sx, sy, sw, sd] = SHELTER;
  return !nearTrail(x, y, 0.2) && Math.hypot(x - POND.x, y - POND.y) > POND.r + 0.17
    && !(x > sx - 0.15 && x < sx + sw + 0.15 && y > sy - 0.15 && y < sy + sd + 0.15) && !(x > 1.55 && x < 2.6 && y > 3.3)
    && !(gardener && x > 2.65 && y > 2.85) && Math.hypot(x - 0.7, y - 1.55) > 0.2 && Math.hypot(x - 2.75, y - 0.55) > 0.2
    && Math.hypot(x - 3.5, y - 2.9) > 0.22 && Math.hypot(x - 1.32, y - 2.45) > 0.16;
}

// A topiary factory: a hedge clipped into a sawtooth shed with a hedge chimney.
function topiary(m: DistrictModel, x: number, y: number): void {
  const w = 0.7, d = 0.36, h = 0.26;
  m.add(x, y, 0, x + w, y + d, 0.62, (p) => {
    p.box(x, y, 0, w, d, h, '#3f7f3a', { top: '#4c8f44' });
    for (let k = 0; k < 3; k++) {
      const x0 = x + k * w / 3, x1 = x0 + w / 3;
      p.poly([x0, y, h, x0, y + d, h, x1, y + d, h + 0.12, x1, y, h + 0.12], p.col('#4c8f44', 0.95));
      if (p.visible('e')) p.poly([x1, y, h, x1, y + d, h, x1, y + d, h + 0.12, x1, y, h + 0.12], p.col('#3a7536', p.shadeOf('e')));
      if (p.visible('s')) p.poly([x0, y + d, h, x1, y + d, h, x1, y + d, h + 0.12], p.col('#3f7f3a', p.shadeOf('s')));
    }
    p.cylinder(x + w - 0.1, y + 0.1, h, 0.6, 0.05, '#3f7f3a', true);
  });
  m.mark(x, y, w, d, h + 0.12);
  m.mark(x + w - 0.15, y + 0.05, 0.1, 0.1, 0.6);
}

// The woods' own trees for variant v: [x, y, kind, scale], seeded, clear of the trail, the pond,
// the shelter, the trailhead, the rocks and the lamp (woodlandRoom) and of each other. Each stands
// with salt Math.round(x * 100 + y * 7).
export function woodlandTrees(v: number, gardener: boolean): [number, number, number, number][] {
  const trees: [number, number, number, number][] = [];
  for (let k = 0; trees.length < 34 && k < 900; k++) {
    const x = 0.14 + hash01(k, 1, 77 + v) * 3.72, y = 0.14 + hash01(k, 2, 77 + v) * 3.72;
    if (!woodlandRoom(x, y, gardener) || trees.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < 0.27)) continue;
    const kind = [0, 0, 1, 1, 1, 3, 2][hashInt(k, 3, 9 + v) % 7], s = 0.8 + hash01(k, 4, 5) * 0.32;
    trees.push([x, y, kind, s]);
  }
  return trees;
}

// The Woodland Park; with `plant` false, everything but its own trees (districts/groves.ts draws
// the trees of a Woodland on wooded land on their own).
export function woodlandPark(m: DistrictModel, v: number, st: Stage, plant = true): void {
  lot(m, '#6fa856', (p) => {
    for (let k = 0; k < 14; k++) p.disc(0.3 + hash01(k, 1, 3 + v) * 3.4, 0.3 + hash01(k, 2, 3 + v) * 3.4, 0.004, 0.12 + hash01(k, 3, 3) * 0.16, p.col(k % 3 ? '#5f9a4c' : '#93834e'));
    trail(p, TRAIL, 0.14, 0.005, p.col('#c9ad7c'));
    p.disc(POND.x, POND.y, 0.0055, POND.r + 0.05, p.col('#7f9a5a'));
    p.disc(POND.x, POND.y, 0.006, POND.r, p.night ? p.col('#2f5f7a') : p.col('#5fa9c4'));
    p.disc(POND.x - 0.12, POND.y - 0.1, 0.0065, POND.r * 0.4, p.rgba('#ffffff', p.night ? 0.05 : 0.2));
  }, -PARK_JOIN);
  // The trailhead: a map board, a lamp, a bench.
  m.add(2.18, 3.58, 0, 2.48, 3.66, 0.32, (p) => {
    for (const sx of [2.22, 2.44]) p.line(sx, 3.62, 0, sx, 3.62, 0.28, p.col('#6b4a2f'), Math.max(1, p.B * 0.012));
    p.box(2.2, 3.6, 0.14, 0.26, 0.03, 0.14, '#7a5a3c', { faces: allSides((q, side) => {
      if (side !== 's' && side !== 'n') return;
      q.wall(side, side === 's' ? 3.63 : 3.6, 2.23, 2.43, 0.16, 0.26, q.col('#d9cfa8'));
      q.wall(side, side === 's' ? 3.63 : 3.6, 2.27, 2.34, 0.19, 0.23, q.col('#6fa856'));
    }) });
  });
  lampPost(m, 1.76, 3.7, 0.36);
  bench(m, 1.72, 3.42, false);
  lampPost(m, 1.32, 2.45, 0.3);
  // The picnic shelter.
  const [sx, sy, sw, sd] = SHELTER;
  m.add(sx - 0.03, sy - 0.03, 0, sx + sw + 0.03, sy + sd + 0.03, 0.5, (p) => {
    p.flat(sx, sy, 0.006, sw, sd, p.col('#c9bfa8'));
    for (const [tx, ty] of [[sx + 0.16, sy + 0.23], [sx + 0.46, sy + 0.23]]) {
      p.box(tx - 0.1, ty - 0.04, 0.06, 0.2, 0.08, 0.012, '#9a7650');
      p.box(tx - 0.1, ty - 0.1, 0.035, 0.2, 0.03, 0.01, '#9a7650');
      p.box(tx - 0.1, ty + 0.07, 0.035, 0.2, 0.03, 0.01, '#9a7650');
    }
    const lw = Math.max(1, p.B * 0.016);
    for (const [px, py] of [[sx + 0.02, sy + 0.02], [sx + sw - 0.02, sy + 0.02], [sx + sw - 0.02, sy + sd - 0.02], [sx + 0.02, sy + sd - 0.02]]) {
      p.line(px, py, 0, px, py, 0.32, p.col('#6b4a2f'), lw);
    }
    if (st.busy) {
      for (const [fx, fy, k] of [[sx + 0.1, sy + 0.12, 1], [sx + 0.22, sy + 0.35, 2], [sx + 0.4, sy + 0.12, 3], [sx + 0.52, sy + 0.35, 4]] as const) {
        figure(p, fx, fy, 0.035, k + 50, { seat: true, h: 0.17 });
      }
    }
    p.gable(sx, sy, 0.32, sw, sd, 0.14, '#4f6b3a', '#7a5a3c', 0.04, 'x');
    if (p.night) { glowAt(p, sx + sw / 2, sy + sd / 2, 0.3, 0.12, '#ffe2a0', 0.5); p.disc(sx + sw / 2, sy + sd / 2, 0.3, 0.02, p.lit('#fff1b8')); }
  });
  m.mark(sx, sy, sw, sd, 0.46);
  m.pool(sx + sw / 2, sy + sd / 2, 0.36, 0.22);
  // Reeds and a small pier at the pond.
  m.add(POND.x - 0.05, POND.y + POND.r - 0.18, 0, POND.x + 0.05, POND.y + POND.r + 0.1, 0.06, (p) => p.box(POND.x - 0.05, POND.y + POND.r - 0.18, 0.02, 0.1, 0.28, 0.025, '#9a7650'));
  for (let k = 0; k < 6; k++) {
    const a = 0.4 + k * 0.85, rx = POND.x + Math.cos(a) * POND.r * 0.95, ry = POND.y + Math.sin(a) * POND.r * 0.95;
    if (Math.abs(rx - POND.x) < 0.08 && ry > POND.y) continue;
    m.add(rx - 0.02, ry - 0.02, 0, rx + 0.02, ry + 0.02, 0.1, (p) => {
      const w = Math.max(1, p.B * 0.008);
      for (let j = -1; j <= 1; j++) p.line(rx + j * 0.012, ry, 0, rx + j * 0.02, ry - 0.01, 0.07 + 0.02 * (j & 1), p.col('#5c7d3a'), w);
    });
  }
  // Rocks along the trail.
  for (const [rx, ry, s] of [[0.7, 1.55, 1.1], [2.75, 0.55, 0.9], [3.5, 2.9, 1.2]] as const) {
    m.add(rx - 0.12, ry - 0.12, 0, rx + 0.12, ry + 0.12, 0.2, (p) => p.rock(rx, ry, s, Math.round(rx * 10 + ry)));
  }
  // The woods: seeded trees clear of the trail, the pond, the shelter, the trailhead and the edges.
  const gardener = st.event;
  if (plant) for (const [x, y, kind, s] of woodlandTrees(v, gardener)) tree(m, x, y, kind, s, Math.round(x * 100 + y * 7));
  m.mark(0.14, 0.14, 3.72, 3.72, 0.06);
  if (gardener) {
    topiary(m, 2.95, 3.25);
    m.add(2.82, 3.12, 0, 2.9, 3.2, 0.42, (p) => {
      p.line(2.83, 3.14, 0, 2.87, 3.16, 0.38, p.col('#c9ccd0'), Math.max(1, p.B * 0.01));
      p.line(2.87, 3.13, 0, 2.89, 3.18, 0.38, p.col('#c9ccd0'), Math.max(1, p.B * 0.01));
      figure(p, 2.86, 3.16, 0.22, 9, { shirt: '#3f6b47', hat: '#d9b96b' });
    });
  }
  // People on the trail and at the shelter.
  if (!st.closed) {
    const walkers: [number, number, number][] = [];
    const along = st.busy ? [0.12, 0.22, 0.36, 0.5, 0.63, 0.78, 0.9] : [0.2, 0.55, 0.82];
    for (const t of along) {
      const k = Math.floor(t * (TRAIL.length / 2 - 1)), u = t * (TRAIL.length / 2 - 1) - k;
      const x = TRAIL[2 * k] + (TRAIL[2 * k + 2] - TRAIL[2 * k]) * u, y = TRAIL[2 * k + 1] + (TRAIL[2 * k + 3] - TRAIL[2 * k + 1]) * u;
      walkers.push([x, y, Math.round(t * 100)]);
    }
    people(m, clearOf(m, walkers, 0.035));
    if (st.busy) people(m, clearOf(m, [[sx + sw + 0.12, sy + 0.38, 53], [POND.x + 0.14, POND.y + POND.r + 0.12, 54], [POND.x - 0.3, POND.y + POND.r + 0.1, 55]], 0.035));
  }
}

export const WOODLAND_PARK = defineDistrict({
  key: 'woodland_park', name: 'Woodland Park', family: 'parks', size: 4, height: 1.0, variants: 2,
  stages: ['Hikers and a dog walker on the trail', 'Picnickers and families out', 'No one about', 'Forest edge clipped into a topiary factory'],
  front: 'The trailhead opens onto +y.',
  lit: 'always',
  build: (m, v, st) => woodlandPark(m, v, st),
});
