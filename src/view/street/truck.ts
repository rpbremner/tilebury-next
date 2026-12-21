/* The Department of Complaints' dump truck: the playtest's gold cab, steel bed on its hinge,
   orange beacon and a load of mustard forms (scripts/factory-row/props.js at a091941), painted
   for the four views a vehicle has, centered on a one-tile canvas as cars are.

   Truck units are the playtest's: u along the truck from the tailgate (0) to the bumper (0.62),
   w across it, z up, scaled by SCALE to tiles. The bed tips about the tailgate hinge, so a load
   tipped at the furnace leaves over the tailgate. */
import { ZK } from '../../core/config.js';
import type { Painter } from '../farms/model.ts';
import { FORM } from './palette.ts';

export const TRUCK_SCALE = 1.68;
const MIDDLE = 0.31;   // the truck's middle, in truck units from the tailgate
// From the scene toward the camera, in the painter's own coordinates (x right-down, y left-down).
const CAMERA = [1, 1, 1 / (2 * ZK)] as const;

type Vec = [number, number, number];
interface Faces { side: string; end: string; top: string; bottom?: string }

// Paints a box in truck units, its u axis pitched up by `pitch` about (hingeU, hingeZ), drawing
// only the faces that turn toward the camera. Colors are already shaded for the time of day.
function solid(p: Painter, frame: (u: number, w: number, z: number) => Vec, u0: number, u1: number,
  w0: number, w1: number, z0: number, z1: number, faces: Faces, pitch = 0, hingeU = 0, hingeZ = 0): void {
  const c = Math.cos(pitch), s = Math.sin(pitch);
  const corner = (i: number): Vec => {
    const u = i & 1 ? u1 : u0, w = i & 2 ? w1 : w0, z = i & 4 ? z1 : z0;
    const du = u - hingeU, dz = z - hingeZ;
    return frame(hingeU + du * c - dz * s, w, hingeZ + du * s + dz * c);
  };
  const pts: Vec[] = [];
  for (let i = 0; i < 8; i++) pts.push(corner(i));
  const mid: Vec = [0, 0, 0];
  for (const q of pts) { mid[0] += q[0] / 8; mid[1] += q[1] / 8; mid[2] += q[2] / 8; }
  const quads: [number[], string | undefined][] = [
    [[0, 1, 3, 2], faces.bottom], [[4, 5, 7, 6], faces.top],
    [[0, 1, 5, 4], faces.side], [[2, 3, 7, 6], faces.side],
    [[0, 2, 6, 4], faces.end], [[1, 3, 7, 5], faces.end],
  ];
  const g = p.g as CanvasRenderingContext2D;
  for (const [q, fill] of quads) {
    if (!fill) continue;
    const a = pts[q[0]], b = pts[q[1]], d = pts[q[3]];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const fc = [0, 0, 0];
    for (const k of q) { fc[0] += pts[k][0] / 4; fc[1] += pts[k][1] / 4; fc[2] += pts[k][2] / 4; }
    if (nx * (fc[0] - mid[0]) + ny * (fc[1] - mid[1]) + nz * (fc[2] - mid[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (nx * CAMERA[0] + ny * CAMERA[1] + nz * CAMERA[2] <= 1e-9) continue;
    g.fillStyle = fill;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const [x, y, z] = pts[q[k]];
      if (k) g.lineTo(p.X(x, y), p.Y(x, y, z)); else g.moveTo(p.X(x, y), p.Y(x, y, z));
    }
    g.closePath();
    g.fill();
  }
}

// The truck for view `view` (0 up-right, 1 down-right, 2 down-left, 3 up-left: the way its cab
// points), its middle at local (0.5, 0.5). load and tilt as in truckLook; beacon lit or not.
export function drawTruck(p: Painter, view: number, load: number, tilt: number, beacon: boolean): void {
  const angle = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][view & 3];
  const fx = Math.cos(angle), fy = Math.sin(angle), rx = -fy, ry = fx, k = TRUCK_SCALE;
  const frame = (u: number, w: number, z: number): Vec =>
    [0.5 + ((u - MIDDLE) * fx + w * rx) * k, 0.5 + ((u - MIDDLE) * fy + w * ry) * k, z * k];
  const g = p.g as CanvasRenderingContext2D, col = (hex: string) => p.col(hex);

  // The playtest's contact shadow, then the parts from the back of the view to the front.
  g.fillStyle = 'rgba(30,34,40,0.28)';
  g.beginPath();
  g.ellipse(p.X(0.5, 0.5), p.Y(0.5, 0.5, 0), 0.204 * k * p.B, 0.075 * k * p.B, 0, 0, Math.PI * 2);
  g.fill();
  if (p.night) {
    const [hx, hy] = frame(0.95, 0, 0);
    p.disc(hx, hy, 0.003, 0.24, 'rgba(255,236,170,0.24)');
  }

  const parts: { depth: number; draw: () => void }[] = [];
  const depthOf = (u: number, z = 0.1) => { const [x, y, zz] = frame(u, 0, z); return x * CAMERA[0] + y * CAMERA[1] + zz * CAMERA[2]; };
  parts.push({ depth: -9, draw: () => solid(p, frame, 0.01, 0.6, -0.118, 0.118, 0.04, 0.09, { side: col('#2b2f35'), end: col('#29292a'), top: col('#384044') }) });
  for (const u of [0.065, 0.47]) {
    parts.push({ depth: -8, draw: () => solid(p, frame, u, u + 0.102, -0.133, 0.133, 0, 0.079, { side: col('#171c24'), end: col('#262c37'), top: col('#2b2f35') }) });
  }
  parts.push({
    depth: depthOf(0.53, 0.18),
    draw: () => {
      solid(p, frame, 0.435, 0.62, -0.12, 0.12, 0.08, 0.18, { side: col('#f0b429'), end: col('#d88412'), top: col('#ffcd57') });
      solid(p, frame, 0.452, 0.605, -0.109, 0.109, 0.18, 0.267, { side: col('#31475a'), end: col('#253748'), top: col('#8296a2') });
      solid(p, frame, 0.44, 0.615, -0.12, 0.12, 0.267, 0.292, { side: col('#d99c23'), end: col('#dfa323'), top: col('#ffd76a') });
      const on = beacon, light = (hex: string) => (on ? p.lit(hex) : col(hex));
      solid(p, frame, 0.51, 0.563, -0.04, 0.04, 0.295, 0.35, { side: light(on ? '#ff9a3a' : '#e37620'), end: light(on ? '#ffa848' : '#ee8120'), top: light(on ? '#fff3a0' : '#fff180') });
      if (on && p.night) {
        const [bx, by, bz] = frame(0.536, 0, 0.33);
        const gx = p.X(bx, by), gy = p.Y(bx, by, bz), r = 0.16 * p.B;
        const halo = g.createRadialGradient(gx, gy, 0, gx, gy, r);
        halo.addColorStop(0, 'rgba(255,170,70,0.55)');
        halo.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = halo;
        g.fillRect(gx - r, gy - r, 2 * r, 2 * r);
      }
      if (p.night) {
        const [lx, ly, lz] = frame(0.622, 0, 0.12), [tx, ty, tz] = frame(0.0, 0, 0.11);
        p.disc(lx, ly, lz, 0.025, '#fff6cf');
        p.disc(tx, ty, tz, 0.022, '#ff4a3a');
      }
    },
  });
  const bed = () => {
    const H = 0.092, pitch = tilt;
    solid(p, frame, 0, 0.414, -0.12, 0.12, H, H + 0.14, { side: col('#7e8b97'), end: col('#53626f'), top: col('#404b56'), bottom: col('#3a434c') }, pitch, 0, H);
    for (const u of [0, 0.13, 0.26, 0.39]) {
      solid(p, frame, u, u + 0.02, -0.126, 0.126, H, H + 0.142, { side: col('#c2ccd0'), end: col('#8b999f'), top: col('#cdd8dd') }, pitch, 0, H);
    }
    if (load > 0) {
      solid(p, frame, 0.01, 0.01 + 0.39 * load, -0.11, 0.11, H + 0.14, H + 0.14 + 0.09 * load, { side: col('#bea031'), end: col('#a68a1e'), top: col(FORM) }, pitch, 0, H);
      solid(p, frame, 0.03, 0.03 + 0.26 * load, -0.08, 0.08, H + 0.14 + 0.09 * load, H + 0.165 + 0.09 * load, { side: col(FORM), end: col(FORM), top: col('#f2d640') }, pitch, 0, H);
    }
  };
  parts.push({ depth: depthOf(0.2, 0.18 + 0.2 * Math.sin(tilt)), draw: bed });
  parts.sort((a, b) => a.depth - b.depth);
  for (const part of parts) part.draw();
}

// Height above the ground of the tipped bed's top, in world units, for the sprite's headroom.
export const TRUCK_HEADROOM = (0.092 + 0.414 * Math.sin(1.07) + 0.25 * Math.cos(1.07)) * TRUCK_SCALE;
