/* Level 1 House models: starter Cottages (6 residents).

   Variants 0-5 reproduce Tilebury's current BT.HOUSE models verbatim (dimensions, colors,
   gable axes, doors, windows, chimneys and small side garages) so existing neighborhoods look
   unchanged at Level 1 and visibly grow from their current appearance.
   Variants 6-11 explore six additional starter-cottage silhouettes at the same single-story
   scale and lot coverage (~30% of the tile, open grass lawn, single window tier, no streetfront
   coach lamps yet). */

import { housePalette } from './house-palettes.ts';
import {
  HouseModel, chimney, coveredPorch, framedDoor, gableRoof, hedgeRun, hippedRoof,
  houseWindows, lotGround, shedRoof, shrub, sideSpan, yardTree,
  type MassBox, type Painter, type Side,
} from './house-parts.ts';

function classicDims(vc: number): { x: number; y: number; w: number; d: number } {
  return vc % 2 === 0 ? { x: 0.2, y: 0.25, w: 0.6, d: 0.5 } : { x: 0.25, y: 0.2, w: 0.5, d: 0.6 };
}

// Exact reproduction of sprites.js modelHouse for variants 0-5.
function buildClassicLevel1(m: HouseModel, vc: number): MassBox[] {
  const { x, y, w, d } = classicDims(vc);
  const pal = housePalette(vc);
  const wallH = 0.36, rh = 0.27, o = 0.05;
  const doorA = x + w * (vc % 3 === 0 ? 0.3 : 0.66);
  const winA = doorA < x + w / 2 ? x + w * 0.72 : x + w * 0.3;

  m.add(doorA - 0.06, y + d, -0.01, doorA + 0.06, 0.98, 0, (p) =>
    p.flat(doorA - 0.06, y + d, 0.004, 0.12, 0.98 - y - d, p.col('#d8d0bf')),
  );
  m.box(x, y, 0, w, d, wallH, pal.wall, {
    faces: {
      s: (p: Painter) => {
        p.wall('s', y + d, doorA - 0.05, doorA + 0.05, 0, 0.21, p.col('#6b4a33', p.shadeOf('s')));
        p.windows('s', y + d, winA - 0.08, winA + 0.08, 0.1, 0.3, 1, 1, { fx: 0.8, fz: 0.75 });
      },
      e: (p: Painter) => p.windows('e', x + w, y + 0.06, y + d - 0.06, 0.1, 0.3, 2, 1, { fx: 0.5, fz: 0.75 }),
      n: (p: Painter) => p.windows('n', y, x + 0.06, x + w - 0.06, 0.1, 0.3, 2, 1, { fx: 0.5, fz: 0.75 }),
      w: (p: Painter) => p.windows('w', x, y + 0.06, y + d - 0.06, 0.1, 0.3, 2, 1, { fx: 0.5, fz: 0.75 }),
    },
  });
  m.add(x - o, y - o, wallH, x + w + o, y + d + o, wallH + rh, (p) =>
    p.gable(x, y, wallH, w, d, rh, pal.roof, pal.wall, o, vc % 2 === 0 ? 'x' : 'y'),
  );
  if (vc === 1 || vc === 3 || vc === 4) {
    const cx = vc % 2 === 0 ? x + w * 0.75 : x + 0.12;
    const cy = vc % 2 === 0 ? y + 0.12 : y + d * 0.25;
    m.box(cx, cy, wallH + 0.05, 0.07, 0.07, rh + 0.06, '#8a5a48');
  }
  const boxes: MassBox[] = [[x, y, w, d, 0.56]];
  if (vc === 2 || vc === 5) {
    const gx = x + w, gy = y + d - 0.34;
    boxes.push([gx, gy, 0.16, 0.34, 0.26]);
    m.box(gx, gy, 0, 0.16, 0.34, 0.26, pal.wall, {
      faces: {
        s: (p: Painter) => p.wall('s', y + d, gx + 0.02, gx + 0.14, 0, 0.2, p.col('#a9a49a', p.shadeOf('s'))),
      },
    });
  }
  return boxes;
}

export function buildHouseLevel1(m: HouseModel, variant: number): MassBox[] {
  const vc = ((variant % 12) + 12) % 12;
  if (vc < 6) return buildClassicLevel1(m, vc);

  const pal = housePalette(vc);

  switch (vc) {
    case 6: {
      // Hipped-roof brick starter bungalow with modest stone stoop.
      const x = 0.22, y = 0.24, w = 0.56, d = 0.5, wallH = 0.35, rh = 0.23;
      const doorX = x + w * 0.5;
      lotGround(m, { flats: [{ x: doorX - 0.06, y: y + d, w: 0.12, d: 0.98 - (y + d), hex: '#d8d0bf' }] });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0, 0.21, pal.door, { trim: pal.trim });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.08, 0.1, 0.29, 1, 1, { fx: 0.78, fz: 0.75, salt: 1, forceOne: true });
          houseWindows(p, s, plane, doorX + 0.08, x + w - 0.05, 0.1, 0.29, 1, 1, { fx: 0.78, fz: 0.75, salt: 2 });
        } else {
          houseWindows(p, s, plane, a0 + 0.06, a1 - 0.06, 0.1, 0.29, 2, 1, { fx: 0.52, fz: 0.75, salt: 3 });
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.045);
      chimney(m, x + w - 0.14, y + 0.08, wallH + 0.03, wallH + rh + 0.04, '#7d5042', pal.stone);
      return [[x, y, w, d, 0.54]];
    }

    case 7: {
      // L-plan starter garden cottage: rear main bar + small forward right gable wing (flush junction).
      const x = 0.2, y = 0.22, w1 = 0.358, d1 = 0.46, w2 = 0.24, d2 = 0.56, wallH = 0.35, rh = 0.25;
      const rx = x + w1 + 0.002;
      lotGround(m, {
        flats: [{ x: x + 0.13, y: y + d1, w: 0.11, d: 0.98 - (y + d1), hex: '#d8d0bf' }],
        treeShadows: [[0.27, 0.8, 0.08, 0.18]],
      });
      m.box(x, y, 0, w1, d1, wallH, pal.wall, {
        faces: {
          s: (p: Painter) => {
            framedDoor(p, 's', y + d1, x + 0.185, 0.046, 0, 0.21, pal.door, { trim: pal.trim });
          },
          n: (p: Painter) => houseWindows(p, 'n', y, x + 0.05, x + w1 - 0.04, 0.1, 0.29, 2, 1, { salt: 1 }),
          w: (p: Painter) => houseWindows(p, 'w', x, y + 0.06, y + d1 - 0.06, 0.1, 0.29, 2, 1, { salt: 2 }),
        },
      });
      m.box(rx, y, 0, w2, d2, wallH, pal.wallAlt, {
        faces: {
          s: (p: Painter) => houseWindows(p, 's', y + d2, rx + 0.04, rx + w2 - 0.04, 0.1, 0.29, 1, 1, { fx: 0.72, fz: 0.75, salt: 3, forceOne: true }),
          e: (p: Painter) => houseWindows(p, 'e', rx + w2, y + 0.06, y + d2 - 0.06, 0.1, 0.29, 2, 1, { salt: 4 }),
          n: (p: Painter) => houseWindows(p, 'n', y, rx + 0.04, rx + w2 - 0.04, 0.1, 0.29, 1, 1, { salt: 5 }),
        },
      });
      gableRoof(m, x, y, wallH, w1, d1, rh, pal.roof, pal.wall, 0.035, 'x', undefined, 'e');
      gableRoof(m, rx, y, wallH, w2, d2, rh, pal.roof, pal.wallAlt, 0.035, 'y', undefined, 'w');
      shrub(m, 0.27, 0.8, 0.065, '#4e9848');
      return [[x, y, w1 + w2 + 0.002, d2, 0.56]];
    }

    case 8: {
      // Front-porch starter bungalow: compact cottage with shallow covered porch.
      const x = 0.21, y = 0.2, w = 0.58, d = 0.46, wallH = 0.34, rh = 0.25;
      lotGround(m, { flats: [{ x: 0.44, y: y + d + 0.11, w: 0.12, d: 0.98 - (y + d + 0.11), hex: '#d8d0bf' }] });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        if (s === 's') {
          framedDoor(p, s, plane, 0.5, 0.046, 0, 0.21, pal.door);
          houseWindows(p, s, plane, x + 0.05, 0.41, 0.09, 0.28, 1, 1, { fx: 0.76, fz: 0.75, salt: 1, forceOne: true });
          houseWindows(p, s, plane, 0.59, x + w - 0.05, 0.09, 0.28, 1, 1, { fx: 0.76, fz: 0.75, salt: 2 });
        } else {
          houseWindows(p, s, plane, a0 + 0.06, a1 - 0.06, 0.09, 0.28, 2, 1, { salt: 3 });
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.04, 'x');
      coveredPorch(m, x + 0.06, y + d + 0.002, w - 0.12, 0.105, 0.22, 's', pal.stone, pal.trim, pal.roofAlt, false);
      return [[x, y, w, d + 0.11, 0.55]];
    }

    case 9: {
      // Cross-gable cottage with projecting entry vestibule (flush against front wall) & chimney.
      const x = 0.22, y = 0.22, w = 0.56, d = 0.48, wallH = 0.35, rh = 0.27;
      const vx = 0.4, vw = 0.2, vd = 0.08;
      lotGround(m, { flats: [{ x: 0.44, y: y + d + vd, w: 0.12, d: 0.98 - (y + d + vd), hex: '#d8d0bf' }] });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        if (s === 's') {
          houseWindows(p, s, plane, x + 0.04, vx - 0.03, 0.1, 0.29, 1, 1, { fx: 0.76, fz: 0.75, salt: 1, forceOne: true });
          houseWindows(p, s, plane, vx + vw + 0.03, x + w - 0.04, 0.1, 0.29, 1, 1, { fx: 0.76, fz: 0.75, salt: 2 });
        } else {
          houseWindows(p, s, plane, a0 + 0.06, a1 - 0.06, 0.1, 0.29, 2, 1, { salt: 3 });
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.04, 'x');
      chimney(m, x + 0.08, y + 0.08, wallH + 0.04, wallH + rh + 0.05, '#7e5a5c', pal.stone);
      // Small front entry vestibule strictly in front of y + d, roof below wallH
      m.box(vx, y + d + 0.002, 0, vw, vd, 0.24, pal.wallAlt, {
        faces: {
          s: (p: Painter) => framedDoor(p, 's', y + d + 0.002 + vd, vx + vw / 2, 0.046, 0, 0.2, pal.door, { trim: pal.trim }),
        },
      });
      gableRoof(m, vx, y + d + 0.002, 0.24, vw, vd, 0.1, pal.roofAlt, pal.wallAlt, 0.018, 'y', undefined, 'n');
      return [[x, y, w, d + vd, 0.57]];
    }

    case 10: {
      // Dormer starter cottage with tiny attic peek window (drawn on visible slope) and backyard pine.
      const x = 0.2, y = 0.28, w = 0.56, d = 0.46, wallH = 0.33, rh = 0.28;
      const doorX = x + w * 0.34;
      lotGround(m, {
        flats: [{ x: doorX - 0.06, y: y + d, w: 0.12, d: 0.98 - (y + d), hex: '#d4cab7' }],
        treeShadows: [[0.86, 0.16, 0.09, 0.42]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0, 0.21, pal.door, { trim: pal.trim });
          houseWindows(p, s, plane, doorX + 0.1, x + w - 0.05, 0.09, 0.27, 2, 1, { fx: 0.62, fz: 0.75, salt: 1, forceOne: true });
        } else {
          houseWindows(p, s, plane, a0 + 0.06, a1 - 0.06, 0.09, 0.27, 2, 1, { salt: 2 });
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'x', undefined, undefined, [
        { x: x + w * 0.54, y: y + d - 0.17, z: wallH + 0.04, w: 0.15, d: 0.13, h: 0.1, faceSide: 's', wallHex: pal.wallAlt, roofHex: pal.roofAlt, salt: 7 },
      ]);
      yardTree(m, 0.86, 0.16, 0, 0.55, 41);
      return [[x, y, w, d, 0.57]];
    }

    default: {
      // vc 11: Chalk-stucco casita with clay hipped roof and flush side shade lean-to.
      const x = 0.2, y = 0.24, w = 0.52, d = 0.5, wallH = 0.35, rh = 0.21;
      const doorX = x + w * 0.64;
      lotGround(m, {
        flats: [{ x: doorX - 0.065, y: y + d, w: 0.13, d: 0.98 - (y + d), hex: '#d7c3ab' }],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0, 0.22, pal.door, { trim: pal.stone });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.09, 0.1, 0.28, 1, 1, { fx: 0.76, fz: 0.75, salt: 1, forceOne: true });
        } else {
          houseWindows(p, s, plane, a0 + 0.06, a1 - 0.06, 0.1, 0.28, 2, 1, { salt: 2 });
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.04);
      m.box(x + w + 0.002, y + 0.12, 0, 0.13, 0.3, 0.24, pal.wallAlt);
      shedRoof(m, x + w + 0.002, y + 0.12, 0.24, 0.29, 0.13, 0.3, 'e', pal.roofAlt, 0.02, 'w');
      hedgeRun(m, x, y + d + 0.06, 0.22, 0.055, 0.075, '#529449');
      return [[x, y, w + 0.13, d, 0.54]];
    }
  }
}
