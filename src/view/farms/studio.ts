/* The Music Production Studio (3.3), a rare result of a sheep farm's trading that replaces the farm
   on the same plot: the farm's red barn, converted. One look ("Built"), in each farm size:
     2x2  the barn with its big door opening glazed as a recording booth (a sheep at the microphone,
          in headphones), a padded door under a red lamp with a sheep waiting at it, a vinyl record
          in the gable, acoustic foam over its east wall and a louvered cupola on the ridge; a tour
          van with road cases stacked behind it, cables across the gravel, string lights, and the
          farm's fence and gate
     3x3  a bigger barn with skylights, a glass control room beside it (the mixing desk and its
          monitors behind the glass) with a satellite dish and an air conditioner, the van and its
          cases, and a picnic table, hay bales and a sheep at rest under crossed strings of lights
     4x4  a longer barn with two cupolas and more skylights, the control room, a tour bus with a
          wave of color down its side, the van, a big dish on the lawn, cases, and a little stage
          (speakers, spotlights, a sheep at the microphone and two backing singers) facing picnic
          tables and hay bales under the string lights
   The front and the drive face the road on the south side (+y) at facing 0. At night the booth
   glows magenta, the control room amber with its meters lit, the lamp red, the record's label,
   the cupola's louvers, the skylights, the string lights and the stage's spotlights.
   The signature animation (studio-notes.ts): music notes pour out of the cupola on the beat and
   drift up, swaying and fading, glowing at night; the barn thumps very slightly to the beat; and
   at night a violet glow round the cupola pumps with the music. */
import { fence, flowerDots, gate, hayStack, yardLight, type ShadowBox } from './farm-parts.ts';
import { ART, FarmModel, paintParts, type FarmArt, type Painter } from './model.ts';
import { ground, picnicTable } from './outcome-parts.ts';
import { drawSheep, type Pose } from './sheep.ts';
import { NOTE_PROPS, cupolaGlow, noteStream, thump, type Emitter } from './studio-notes.ts';
import {
  airCon, cable, controlRoom, cupolaTop, festoon, redPool, roadCases, satelliteDish, stage, studioBarn, tourBus, van,
  type RoomOpts, type StudioBarnOpts,
} from './studio-parts.ts';

const FENCE = 0.08;
const GRASS = '#8cc55d', GRAVEL = '#cdb488';
const HEIGHT: Readonly<Record<number, number>> = { 2: 1.3, 3: 1.45, 4: 1.62 };

type Stack = readonly (readonly [number, number, number, number, number, number])[];
type Rect = readonly [number, number, number, number];   // x0, y0, x1, y1
interface Layout {
  barn: StudioBarnOpts;
  room?: RoomOpts;
  van: readonly [number, number];                      // x, y, lengthwise along y, nose to the north
  bus?: readonly [number, number, number];             // x, y, length
  cases: readonly (readonly [number, number, Stack])[];
  dishes: readonly (readonly [number, number, number, number])[];   // x, y, z, radius
  air: readonly (readonly [number, number])[];
  tables: readonly (readonly [number, number])[];
  hay: readonly (readonly [number, number, number])[];  // x, y, rows (along x)
  stage?: readonly [number, number, number, number];    // x, y, w, d, facing south
  sheep: readonly (readonly [number, number, number, Pose])[];   // x, y, heading, pose
  lights: readonly (readonly [number, number])[];
  gravel: readonly Rect[];
  gate: readonly [number, number];                     // x and width of the gap in the front fence
  cables: readonly (readonly [string, readonly number[]])[];
  strings: readonly (readonly [number, number, number, number, number, number, boolean, boolean])[];   // ends, and a pole at each?
}

// Road cases: a trunk, an amp rack and a keyboard case on the trunk.
const CASES: Stack = [[0, 0, 0.16, 0.12, 0.1, 0], [0.19, 0.01, 0.12, 0.11, 0.16, 0], [0.0, 0.015, 0.16, 0.09, 0.05, 0.1]];
const FEW: Stack = [[0, 0, 0.14, 0.11, 0.09, 0], [0.17, 0.02, 0.1, 0.09, 0.12, 0]];

function layout(size: number): Layout {
  if (size === 2) return {
    barn: { x: 0.2, y: 0.2, w: 0.84, d: 1.0, wallH: 0.42, roofH: 0.46, cupolas: [0.66], skylights: 0 },
    van: [1.38, 0.24], cases: [[1.3, 0.86, CASES]], dishes: [], air: [], tables: [], hay: [], sheep: [[0.88, 1.38, -Math.PI / 2, 'stand']],
    lights: [[1.8, 1.78]], gravel: [[0.14, 1.2, 1.86, 1.5], [1.2, 1.5, 1.62, 1.95], [1.3, 0.2, 1.7, 1.2]], gate: [1.41, 0.42],
    cables: [['#24262b', [1.04, 0.66, 1.2, 0.78, 1.38, 0.6]], ['#e8772e', [0.98, 1.2, 1.12, 1.4, 1.32, 1.02]]],
    strings: [[0.22, 1.22, 0.38, 0.4, 1.8, 0.36, false, true], [0.4, 1.8, 0.36, 1.08, 1.8, 0.36, false, true]],
  };
  if (size === 3) return {
    barn: { x: 0.86, y: 0.22, w: 1.02, d: 1.32, wallH: 0.5, roofH: 0.54, cupolas: [0.88], skylights: 2 },
    room: { x: 0.2, y: 0.62, w: 0.66, d: 0.92, h: 0.42 },
    van: [2.3, 0.26], cases: [[2.22, 0.9, CASES]], dishes: [[0.46, 0.86, 0.42, 0.13]], air: [[0.32, 0.3]],
    tables: [[0.62, 2.36]], hay: [[1.18, 2.26, 2]], sheep: [[1.02, 2.62, 2.6, 'lie'], [1.7, 1.72, -Math.PI / 2, 'stand']],
    lights: [[2.78, 2.76]], gravel: [[0.14, 1.54, 2.86, 1.86], [1.98, 1.86, 2.52, 2.95], [2.1, 0.2, 2.75, 1.54]], gate: [2.25, 0.5],
    cables: [['#24262b', [1.88, 0.62, 2.1, 0.72, 2.3, 0.56]], ['#e8772e', [1.8, 1.54, 1.98, 1.72, 2.22, 1.02]], ['#24262b', [0.7, 1.54, 0.62, 1.82, 0.3, 2.0]]],
    strings: [[0.3, 2.0, 0.42, 1.85, 2.8, 0.42, true, true], [1.85, 2.0, 0.42, 0.3, 2.8, 0.42, true, true]],
  };
  return {
    barn: { x: 1.04, y: 0.24, w: 1.2, d: 1.7, wallH: 0.58, roofH: 0.62, cupolas: [0.74, 1.44], skylights: 3 },
    room: { x: 0.22, y: 0.74, w: 0.82, d: 1.2, h: 0.48 },
    van: [3.4, 0.3], bus: [2.62, 0.26, 1.16],
    cases: [[2.56, 1.56, CASES], [3.36, 0.94, FEW]], dishes: [[0.52, 1.02, 0.48, 0.14], [3.42, 3.0, 0, 0.24]], air: [[0.32, 0.34], [0.6, 0.34]],
    tables: [[1.35, 3.12], [0.62, 3.46], [1.95, 3.5]], hay: [[1.3, 2.66, 1]], stage: [0.34, 2.4, 0.72, 0.38], sheep: [[1.62, 3.02, 3.4, 'lie']],
    lights: [[3.78, 3.76], [0.24, 3.76], [2.42, 2.32]], gravel: [[0.14, 1.94, 3.86, 2.28], [2.68, 2.28, 3.22, 3.95], [2.5, 0.2, 3.8, 1.94]], gate: [2.95, 0.54],
    cables: [['#24262b', [2.24, 0.8, 2.42, 0.9, 2.62, 0.78]], ['#e8772e', [2.16, 1.94, 2.36, 2.1, 2.62, 1.7]], ['#24262b', [1.04, 1.96, 1.1, 2.12, 0.86, 2.06]], ['#24262b', [2.92, 0.56, 3.16, 0.66, 3.4, 0.5]], ['#24262b', [1.04, 1.94, 1.1, 2.2, 0.9, 2.42]]],
    strings: [[0.28, 2.98, 0.46, 2.5, 3.8, 0.46, true, true], [2.5, 2.42, 0.46, 0.24, 3.76, 0.46, true, false]],
  };
}

// The notes' sources: the top of each cupola.
const EMITTERS = new Map<number, Emitter[]>();
for (const size of [2, 3, 4]) {
  const L = layout(size);
  EMITTERS.set(size, L.barn.cupolas.map((cy, i) => {
    const [x, y, z] = cupolaTop(L.barn, cy);
    return { x, y, z, seed: size * 37 + i * 11 + 5 };
  }));
}

function inside(x: number, y: number, r: Rect, pad = 0): boolean {
  return x > r[0] - pad && x < r[2] + pad && y > r[1] - pad && y < r[3] + pad;
}

export function modelStudio(m: FarmModel, size: number): void {
  const L = layout(size), b = L.barn, shadows: ShadowBox[] = [], f1 = size - FENCE;
  const front = b.y + b.d, lampX = b.x + b.w * 0.785;
  const blocks: Rect[] = [...L.gravel, [b.x, b.y, b.x + b.w, front]];
  if (L.room) blocks.push([L.room.x, L.room.y, L.room.x + L.room.w, L.room.y + L.room.d]);
  for (const [x, y] of L.tables) blocks.push([x - 0.15, y - 0.15, x + 0.15, y + 0.15]);
  for (const [x, y] of L.hay) blocks.push([x - 0.02, y - 0.02, x + 0.38, y + 0.1]);
  if (L.stage) blocks.push([L.stage[0], L.stage[1], L.stage[0] + L.stage[2], L.stage[1] + L.stage[3]]);
  const flowers = flowerDots(size, FENCE, size * size * 3, size * 53 + 20).filter(([x, y]) => !blocks.some((r) => inside(x, y, r, 0.03)));
  ground(m, size, 0.04, GRASS, (p: Painter) => {
    for (let k = 0; k < size * 2; k++) {
      const x = 0.3 + ((k * 0.618 + size * 0.13) % 1) * (size - 0.6), y = 0.3 + ((k * 0.382 + 0.27) % 1) * (size - 0.6);
      if (!blocks.some((r) => inside(x, y, r, 0.1))) p.disc(x, y, 0.0035, 0.1 + (k % 3) * 0.03, p.col('#80b755'));
    }
    for (const [x0, y0, x1, y1] of L.gravel) p.flat(x0, y0, 0.004, x1 - x0, y1 - y0, p.col(GRAVEL));
    for (const [x, y, r, hex] of flowers) p.disc(x, y, 0.0045, r, p.col(hex));
    for (const [hex, pts] of L.cables) cable(p, pts, hex);
    redPool(p, lampX, front + 0.1, 0.17);
  }, shadows);

  fence(m, { x0: FENCE, y0: FENCE, x1: f1, y1: f1, gate: { side: 's', at: L.gate[0], width: L.gate[1] } });
  gate(m, 's', f1, L.gate[0], L.gate[1], -1, true);

  if (L.room) controlRoom(m, L.room, shadows);
  studioBarn(m, b, shadows);
  for (const [x, y, z, r] of L.dishes) satelliteDish(m, x, y, z, r, shadows);
  for (const [x, y] of L.air) airCon(m, x, y);
  if (L.bus) tourBus(m, L.bus[0], L.bus[1], L.bus[2], shadows);
  van(m, L.van[0], L.van[1], false, false, '#f2efe6', '#3aa6b9', shadows);
  for (const [x, y, stack] of L.cases) roadCases(m, x, y, stack, shadows);
  for (const [x, y, rows] of L.hay) hayStack(m, x, y, true, rows);
  if (L.stage) stage(m, L.stage[0], L.stage[1], L.stage[2], L.stage[3], shadows);
  for (const [x, y] of L.tables) picnicTable(m, x, y, true);
  for (const [x, y] of L.lights) yardLight(m, x, y);
  for (const [x0, y0, z0, x1, y1, z1, p0, p1] of L.strings) festoon(m, x0, y0, z0, x1, y1, z1, [p0, p1]);
  for (const [x, y, angle, pose] of L.sheep) m.add(x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 0.16, (p) => drawSheep(p, x, y, 0, angle, { pose }));
}

// Massing boxes [x, y, w, d, h] for the town's shadows, picking and status icons.
function studioMassing(size: number): number[][] {
  const L = layout(size), b = L.barn, top = b.wallH + b.roofH;
  const out: number[][] = [[FENCE, FENCE, size - 2 * FENCE, size - 2 * FENCE, 0.12], [b.x, b.y, b.w, b.d, top]];
  for (const cy of b.cupolas) out.push([b.x + b.w / 2 - 0.085, cy - 0.085, 0.17, 0.17, top + 0.19]);
  if (L.room) out.push([L.room.x, L.room.y, L.room.w, L.room.d, L.room.h]);
  out.push([L.van[0], L.van[1], 0.22, 0.5, 0.23]);
  if (L.bus) out.push([L.bus[0], L.bus[1], 0.3, L.bus[2], 0.33]);
  return out;
}

export const STUDIO_ART: FarmArt = {
  art: ART.STUDIO, name: 'Music Production Studio', looks: ['Built'],
  height: (size) => HEIGHT[size] || HEIGHT[2],
  paint(p, _vc, size) {
    const m = new FarmModel();
    modelStudio(m, size);
    paintParts(p, m, size);
  },
  massing: (size) => studioMassing(size),
  props: NOTE_PROPS,
  fx(f, out) {
    const em = EMITTERS.get(f.size) || EMITTERS.get(2)!;
    return noteStream(f, em, out, cupolaGlow(f, em, out, 0));
  },
  squash: (t) => thump(t),
};
