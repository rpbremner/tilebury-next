/* Level 2 House models: two-story Family Homes (9 residents).

   Every variant (0-11) steps up unmistakably from Level 1 at normal gameplay zoom (40 px/tile):
   - Full two-story height (wallH ~0.58-0.64, roof peak ~0.88-0.96 vs Level 1's ~0.63).
   - Larger footprint (~42-46% of the lot) with an articulated secondary volume (covered porch,
     attached garage + driveway, cross-gable wing, bay window, loggia or upper terrace).
   - Two stacked rows of warm windows at night plus a front porch/entry coach lamp.
   - Landscaped family yard (hedges, fences, garden trees and paved walks). */

import { housePalette } from './house-palettes.ts';
import {
  HouseModel, bayWindow, beltCourse, chimney, coveredPorch, entryStoop, framedDoor,
  gableRoof, gambrelRoof, hedgeRun, hippedRoof, houseWindows, lotGround,
  shedRoof, shrub, sideSpan, upperBalcony, yardFence, yardTree,
  type MassBox, type Painter, type Side,
} from './house-parts.ts';

function twoStorySide(
  p: Painter, s: Side, x: number, y: number, w: number, d: number,
  wallH: number, sillHex: string, cols = 2, saltBase = 10,
): void {
  const [plane, a0, a1] = sideSpan(s, x, y, w, d);
  houseWindows(p, s, plane, a0 + 0.05, a1 - 0.05, 0.08, 0.28, cols, 1, { fx: 0.54, fz: 0.72, salt: saltBase, sill: sillHex });
  houseWindows(p, s, plane, a0 + 0.05, a1 - 0.05, 0.36, wallH - 0.06, cols, 1, { fx: 0.54, fz: 0.72, salt: saltBase + 1, sill: sillHex });
}

export function buildHouseLevel2(m: HouseModel, variant: number): MassBox[] {
  const vc = ((variant % 12) + 12) % 12;
  const pal = housePalette(vc);

  switch (vc) {
    case 0: {
      // 0: Porch Colonial - broad 2-story side-gable house with full front timber porch & backyard tree.
      const x = 0.16, y = 0.22, w = 0.64, d = 0.46, wallH = 0.62, rh = 0.28;
      const doorX = x + w * 0.5;
      lotGround(m, {
        lawnHex: '#90c95e',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.065, y: y + d + 0.12, w: 0.13, d: 0.98 - (y + d + 0.12), hex: '#d8d0bf' }],
        treeShadows: [[0.84, 0.18, 0.12, 0.52]],
        lampPools: [[doorX, y + d + 0.13, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.31, 0.022, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.05, 0.035, 0.26, pal.door, { trim: pal.trim, lamp: 'right' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.09, 0.08, 0.27, 1, 1, { fx: 0.76, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, doorX + 0.09, x + w - 0.05, 0.08, 0.27, 1, 1, { fx: 0.76, fz: 0.74, salt: 2, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.36, wallH - 0.06, 3, 1, { fx: 0.54, fz: 0.74, salt: 3, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, s === 'n' ? 3 : 2, 10);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'x', pal.trim);
      chimney(m, x + w - 0.12, y + 0.08, wallH + 0.04, wallH + rh + 0.06, '#8a5a48', pal.stone);
      coveredPorch(m, x + 0.03, y + d + 0.002, w - 0.06, 0.118, 0.27, 's', pal.stone, pal.trim, pal.roofAlt, true);
      yardTree(m, 0.9, 0.15, 1, 0.68, 13);
      hedgeRun(m, 0.04, 0.25, 0.065, 0.42, 0.085, '#4b9244');
      return [[x, y, w, d, 0.88], [x + 0.03, y + d, w - 0.06, 0.12, 0.31]];
    }

    case 1: {
      // 1: Cross-Gable Family Home with Attached Garage & Driveway.
      const x = 0.12, y = 0.2, w = 0.48, d = 0.56, wallH = 0.63, rh = 0.29;
      const gx = x + w + 0.002, gy = 0.3, gw = 0.26, gd = 0.44, gh = 0.33;
      const doorX = x + w * 0.66;
      lotGround(m, {
        lawnHex: '#92cb60',
        lawnInset: 0.05,
        flats: [
          { x: gx + 0.02, y: gy + gd, w: gw - 0.04, d: 0.98 - (gy + gd), hex: '#8b9096' },
          { x: doorX - 0.06, y: y + d + 0.08, w: 0.12, d: 0.98 - (y + d + 0.08), hex: '#d8d0bf' },
        ],
        lampPools: [[gx + gw * 0.5, gy + gd + 0.06, 0.13]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.31, 0.02, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0.05, 0.27, pal.door, { trim: pal.trim, lamp: 'left' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.08, 0.08, 0.27, 1, 1, { fx: 0.78, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.37, wallH - 0.06, 2, 1, { fx: 0.6, fz: 0.74, salt: 2, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 12);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'y', pal.trim);
      chimney(m, x + 0.06, y + 0.14, wallH + 0.04, wallH + rh + 0.05, '#8a5a48', pal.stone);
      entryStoop(m, doorX, y + d + 0.002, 0.15, 0.08, pal.stone);

      // Attached garage strictly to the east with flush west roof edge
      m.box(gx, gy, 0, gw, gd, gh, pal.wallAlt, {
        faces: {
          s: (p: Painter) => {
            const sh = p.shadeOf('s');
            p.wall('s', gy + gd, gx + 0.03, gx + gw - 0.03, 0, 0.24, p.col(pal.trim, sh * 1.02));
            p.wall('s', gy + gd, gx + 0.042, gx + gw - 0.042, 0, 0.225, p.col('#a6a095', sh * 0.95));
            houseWindows(p, 's', gy + gd, gx + 0.055, gx + gw - 0.055, 0.165, 0.21, 3, 1, { fx: 0.78, fz: 0.85, lit: 0.35, salt: 8 });
            p.disc(gx + gw * 0.5, gy + gd, 0.28, 0.017, p.night && p.lights ? p.lit('#ffe69c') : p.col('#dfd8c8'));
          },
          e: (p: Painter) => houseWindows(p, 'e', gx + gw, gy + 0.1, gy + gd - 0.1, 0.11, 0.25, 1, 1, { fx: 0.65, fz: 0.72, salt: 9 }),
        },
      });
      shedRoof(m, gx, gy, gh, gh + 0.1, gw, gd, 'e', pal.roofAlt, 0.03, 'w');
      yardFence(m, 0.08, 0.1, 0.88, 0.1, 0.1, pal.trim, 5);
      shrub(m, x + 0.12, y + d + 0.09, 0.055, '#4c9645', '#f2b84b');
      return [[x, y, w, d, 0.89], [gx, gy, gw, gd, 0.41]];
    }

    case 2: {
      // 2: Hipped Four-Square with Attic Dormer, Stone Belt Course & Portico.
      const x = 0.2, y = 0.2, w = 0.58, d = 0.54, wallH = 0.63, rh = 0.28;
      const doorX = 0.49;
      lotGround(m, {
        lawnHex: '#8fc85d',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.065, y: y + d + 0.1, w: 0.13, d: 0.98 - (y + d + 0.1), hex: '#cfd4d9' }],
        treeShadows: [[0.11, 0.26, 0.1, 0.46]],
        lampPools: [[doorX, y + d + 0.11, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        p.wall(s, plane, a0, a1, 0, 0.08, p.col(pal.stone, p.shadeOf(s) * 0.92));
        beltCourse(p, s, plane, a0, a1, 0.32, 0.022, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.05, 0.04, 0.27, pal.door, { trim: pal.trim, transom: true, lamp: 'right' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.09, 0.09, 0.28, 1, 1, { fx: 0.75, fz: 0.72, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, doorX + 0.09, x + w - 0.05, 0.09, 0.28, 1, 1, { fx: 0.75, fz: 0.72, salt: 2, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.37, wallH - 0.06, 3, 1, { fx: 0.55, fz: 0.72, salt: 3, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 14);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.045, undefined, [
        { x: doorX - 0.09, y: y + d - 0.19, z: wallH + 0.03, w: 0.18, d: 0.14, h: 0.12, faceSide: 's', wallHex: pal.wallAlt, roofHex: pal.roofAlt, salt: 6 },
      ]);
      chimney(m, x + 0.08, y + 0.1, wallH + 0.04, wallH + rh + 0.05, '#7c858f', pal.trim);
      coveredPorch(m, doorX - 0.13, y + d + 0.002, 0.26, 0.1, 0.28, 's', pal.stone, pal.trim, pal.roofAlt, false);
      hedgeRun(m, x, y + d + 0.04, 0.13, 0.06, 0.085, '#468a44');
      hedgeRun(m, doorX + 0.15, y + d + 0.04, 0.13, 0.06, 0.085, '#468a44');
      yardTree(m, 0.1, 0.26, 1, 0.6, 19);
      return [[x, y, w, d, 0.89], [doorX - 0.13, y + d, 0.26, 0.1, 0.32]];
    }

    case 3: {
      // 3: Dutch Gambrel Family House with Projecting Bay Window & Birch Tree.
      const x = 0.16, y = 0.22, w = 0.6, d = 0.48, wallH = 0.58, rh = 0.33;
      const doorX = x + 0.17, bayX = x + 0.34, bayW = 0.21, bayD = 0.08;
      lotGround(m, {
        lawnHex: '#91ca5f',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.06, y: y + d + 0.08, w: 0.12, d: 0.98 - (y + d + 0.08), hex: '#dfd5c6' }],
        treeShadows: [[0.87, 0.24, 0.11, 0.54]],
        lampPools: [[doorX, y + d + 0.1, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.3, 0.02, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0.05, 0.26, pal.door, { trim: pal.trim, lamp: 'left' });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.35, wallH - 0.05, 3, 1, { fx: 0.56, fz: 0.74, salt: 2, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 16);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gambrelRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'x', pal.trim);
      chimney(m, x + w - 0.12, y + 0.08, wallH + 0.05, wallH + rh + 0.05, '#8c5d4c', pal.stone);
      entryStoop(m, doorX, y + d + 0.002, 0.15, 0.08, pal.stone, pal.trim);
      bayWindow(m, bayX, y + d + 0.002, 0.03, bayW, bayD, 0.27, 's', 1, pal.wallAlt, pal.roofAlt, pal.trim, 4);
      yardTree(m, 0.87, 0.24, 3, 0.7, 23);
      shrub(m, bayX + bayW / 2, y + d + bayD + 0.065, 0.052, '#489347', '#f08c7d');
      return [[x, y, w, d, 0.88], [bayX, y + d, bayW, bayD, 0.34]];
    }

    case 4: {
      // 4: Craftsman Two-Story with Stone Plinth, Wide Gable Dormer & Deep Corner Porch.
      const x = 0.16, y = 0.2, w = 0.64, d = 0.48, wallH = 0.6, rh = 0.31;
      const porchW = 0.36, doorX = x + 0.19;
      lotGround(m, {
        lawnHex: '#8ec75b',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.065, y: y + d + 0.12, w: 0.13, d: 0.98 - (y + d + 0.12), hex: '#cfc8b8' }],
        lampPools: [[doorX, y + d + 0.13, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        p.wall(s, plane, a0, a1, 0, 0.12, p.col(pal.stone, p.shadeOf(s) * 0.94));
        beltCourse(p, s, plane, a0, a1, 0.31, 0.022, pal.shutter);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.05, 0.035, 0.26, pal.door, { trim: pal.trim, lamp: 'right' });
          houseWindows(p, s, plane, x + porchW + 0.03, x + w - 0.05, 0.09, 0.27, 2, 1, { fx: 0.62, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.36, wallH - 0.05, 3, 1, { fx: 0.56, fz: 0.74, salt: 2, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, s === 'n' ? 3 : 2, 18);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.05, 'x', pal.trim, undefined, [
        { x: x + w * 0.38, y: y + d - 0.2, z: wallH + 0.03, w: 0.22, d: 0.16, h: 0.13, faceSide: 's', wallHex: pal.wallAlt, roofHex: pal.roofAlt, salt: 7 },
      ]);
      chimney(m, x + 0.06, y + 0.12, wallH + 0.04, wallH + rh + 0.05, '#876853', pal.stone);
      coveredPorch(m, x + 0.02, y + d + 0.002, porchW, 0.118, 0.27, 's', pal.stone, pal.trim, pal.roofAlt, true);
      yardFence(m, 0.1, 0.1, 0.88, 0.1, 0.1, '#a07a50', 5);
      yardFence(m, 0.88, 0.1, 0.88, 0.68, 0.1, '#a07a50', 4);
      shrub(m, x + porchW + 0.14, y + d + 0.075, 0.055, '#4f9948', '#e8c455');
      return [[x, y, w, d, 0.89], [x + 0.02, y + d, porchW, 0.12, 0.31]];
    }

    case 5: {
      // 5: Split-Wing Villa with Garage & Walkout Roof Terrace.
      const x = 0.13, y = 0.2, w = 0.46, d = 0.56, wallH = 0.64, rh = 0.28;
      const wx = x + w + 0.002, wy = 0.26, ww = 0.27, wd = 0.48, wh = 0.34;
      const doorX = x + w * 0.62;
      lotGround(m, {
        lawnHex: '#92cb60',
        lawnInset: 0.05,
        flats: [
          { x: wx + 0.02, y: wy + wd, w: ww - 0.04, d: 0.98 - (wy + wd), hex: '#8e9399' },
          { x: doorX - 0.06, y: y + d + 0.08, w: 0.12, d: 0.98 - (y + d + 0.08), hex: '#dcd3c2' },
        ],
        lampPools: [[doorX, y + d + 0.1, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.33, 0.02, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0.05, 0.27, pal.door, { trim: pal.trim, lamp: 'left' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.08, 0.09, 0.28, 1, 1, { fx: 0.78, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.38, wallH - 0.06, 2, 1, { fx: 0.6, fz: 0.74, salt: 2, forceOne: true, sill: pal.trim });
        } else if (s === 'e') {
          houseWindows(p, s, plane, y + 0.1, y + d - 0.1, 0.37, wallH - 0.06, 2, 1, { fx: 0.65, fz: 0.78, salt: 3, forceOne: true });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 20);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'y', pal.trim, 'e');
      entryStoop(m, doorX, y + d + 0.002, 0.15, 0.08, pal.stone);

      m.box(wx, wy, 0, ww, wd, wh, pal.wallAlt, {
        faces: {
          s: (p: Painter) => {
            const sh = p.shadeOf('s');
            p.wall('s', wy + wd, wx + 0.03, wx + ww - 0.03, 0, 0.24, p.col(pal.trim, sh));
            p.wall('s', wy + wd, wx + 0.042, wx + ww - 0.042, 0, 0.225, p.col('#a8a296', sh * 0.94));
          },
          e: (p: Painter) => houseWindows(p, 'e', wx + ww, wy + 0.1, wy + wd - 0.1, 0.12, 0.26, 2, 1, { salt: 5 }),
        },
        top: '#c9c1b2',
      });
      upperBalcony(m, wx + 0.01, wy + 0.02, ww - 0.02, wd - 0.04, wh + 0.001, 'w', pal.stone, pal.shutter, [
        [wx + ww - 0.075, wy + 0.1, '#e45c4e'],
      ]);
      return [[x, y, w, d, 0.89], [wx, wy, ww, wd, 0.45]];
    }

    case 6: {
      // 6: Brick Georgian with White Columned Portico, Twin End Chimneys & Hedges.
      const x = 0.18, y = 0.22, w = 0.64, d = 0.5, wallH = 0.64, rh = 0.27;
      const doorX = 0.5;
      lotGround(m, {
        lawnHex: '#8ec75c',
        lawnInset: 0.05,
        flats: [{ x: 0.435, y: y + d + 0.1, w: 0.13, d: 0.98 - (y + d + 0.1), hex: '#d8d2c7' }],
        lampPools: [[doorX, y + d + 0.11, 0.15]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        p.wall(s, plane, a0, a1, 0, 0.075, p.col(pal.stone, p.shadeOf(s)));
        beltCourse(p, s, plane, a0, a1, 0.32, 0.022, pal.trim);
        beltCourse(p, s, plane, a0, a1, wallH - 0.025, 0.025, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.052, 0.04, 0.27, pal.door, { trim: pal.trim, transom: true, lamp: 'top' });
          houseWindows(p, s, plane, x + 0.045, doorX - 0.1, 0.09, 0.28, 1, 1, { fx: 0.74, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, doorX + 0.1, x + w - 0.045, 0.09, 0.28, 1, 1, { fx: 0.74, fz: 0.74, salt: 2, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.045, x + w - 0.045, 0.37, wallH - 0.06, 3, 1, { fx: 0.52, fz: 0.74, salt: 3, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 22);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.04);
      chimney(m, x + 0.04, y + d * 0.38, wallH + 0.03, wallH + rh + 0.06, pal.wallAlt, pal.stone);
      chimney(m, x + w - 0.115, y + d * 0.38, wallH + 0.03, wallH + rh + 0.06, pal.wallAlt, pal.stone);
      coveredPorch(m, doorX - 0.12, y + d + 0.002, 0.24, 0.1, 0.29, 's', pal.stone, pal.trim, pal.trim, false);
      hedgeRun(m, x, y + d + 0.042, 0.16, 0.06, 0.085, '#458942');
      hedgeRun(m, x + w - 0.16, y + d + 0.042, 0.16, 0.06, 0.085, '#458942');
      return [[x, y, w, d, 0.89], [doorX - 0.12, y + d, 0.24, 0.1, 0.33]];
    }

    case 7: {
      // 7: Veranda L-Wing Family Home - 2-story rear bar + forward gable wing (flush roof junction).
      const x = 0.18, y = 0.18, wRear = 0.338, dRear = 0.42, wWing = 0.32, dWing = 0.6, wallH = 0.61, rh = 0.29;
      const rx = x + wRear + 0.002;
      const doorX = x + 0.18;
      lotGround(m, {
        lawnHex: '#91ca5f',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.06, y: y + dWing, w: 0.12, d: 0.98 - (y + dWing), hex: '#d8d0bf' }],
        treeShadows: [[0.09, 0.16, 0.11, 0.52]],
        lampPools: [[doorX, y + dRear + 0.1, 0.14]],
      });
      m.box(x, y, 0, wRear, dRear, wallH, pal.wall, {
        faces: {
          s: (p: Painter) => {
            framedDoor(p, 's', y + dRear, doorX, 0.048, 0.035, 0.26, pal.door, { trim: pal.trim, lamp: 'left' });
            houseWindows(p, 's', y + dRear, x + 0.05, x + wRear - 0.05, 0.36, wallH - 0.05, 2, 1, { fx: 0.56, fz: 0.72, salt: 1, forceOne: true, sill: pal.trim });
          },
          w: (p: Painter) => twoStorySide(p, 'w', x, y, wRear, dRear, wallH, pal.trim, 2, 24),
          n: (p: Painter) => twoStorySide(p, 'n', x, y, wRear, dRear, wallH, pal.trim, 2, 25),
        },
      });
      m.box(rx, y, 0, wWing, dWing, wallH, pal.wallAlt, {
        faces: {
          s: (p: Painter) => {
            beltCourse(p, 's', y + dWing, rx, rx + wWing, 0.31, 0.02, pal.trim);
            houseWindows(p, 's', y + dWing, rx + 0.05, rx + wWing - 0.05, 0.08, 0.27, 2, 1, { fx: 0.58, fz: 0.74, salt: 3, forceOne: true, sill: pal.trim });
            houseWindows(p, 's', y + dWing, rx + 0.05, rx + wWing - 0.05, 0.36, wallH - 0.05, 2, 1, { fx: 0.58, fz: 0.74, salt: 4, sill: pal.trim });
          },
          e: (p: Painter) => twoStorySide(p, 'e', rx, y, wWing, dWing, wallH, pal.trim, 2, 26),
          n: (p: Painter) => twoStorySide(p, 'n', rx, y, wWing, dWing, wallH, pal.trim, 1, 27),
        },
      });
      gableRoof(m, x, y, wallH, wRear, dRear, rh, pal.roof, pal.wall, 0.04, 'x', pal.trim, 'e');
      gableRoof(m, rx, y, wallH, wWing, dWing, rh, pal.roof, pal.wallAlt, 0.04, 'y', pal.trim, 'w');
      coveredPorch(m, x + 0.02, y + dRear + 0.002, wRear - 0.03, dWing - dRear - 0.002, 0.27, 's', pal.stone, pal.trim, pal.roofAlt, true);
      yardTree(m, 0.09, 0.16, 3, 0.66, 29);
      return [[x, y, wRear + wWing + 0.002, dWing, 0.88]];
    }

    case 8: {
      // 8: Copper-Dormer Hipped Limestone Home with Attached Garage (taller 2-story hip).
      const x = 0.14, y = 0.22, w = 0.5, d = 0.52, wallH = 0.65, rh = 0.31;
      const gx = x + w + 0.002, gy = 0.3, gw = 0.24, gd = 0.42, gh = 0.33;
      const doorX = x + w * 0.54;
      lotGround(m, {
        lawnHex: '#90c85d',
        lawnInset: 0.05,
        flats: [
          { x: gx + 0.02, y: gy + gd, w: gw - 0.04, d: 0.98 - (gy + gd), hex: '#8d9298' },
          { x: doorX - 0.06, y: y + d + 0.09, w: 0.12, d: 0.98 - (y + d + 0.09), hex: '#dcd4c4' },
        ],
        lampPools: [[doorX, y + d + 0.1, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.32, 0.022, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0.05, 0.27, pal.door, { trim: pal.trim, lamp: 'right' });
          houseWindows(p, s, plane, x + 0.045, doorX - 0.08, 0.08, 0.27, 1, 1, { fx: 0.76, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.37, wallH - 0.05, 2, 1, { fx: 0.6, fz: 0.74, salt: 2, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 28);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.04, 'e', [
        { x: x + w * 0.32, y: y + d - 0.18, z: wallH + 0.03, w: 0.18, d: 0.14, h: 0.12, faceSide: 's', wallHex: pal.wallAlt, roofHex: pal.roofAlt, salt: 9 },
      ]);
      entryStoop(m, doorX, y + d + 0.002, 0.15, 0.085, pal.stone);
      m.box(gx, gy, 0, gw, gd, gh, pal.wallAlt, {
        faces: {
          s: (p: Painter) => p.wall('s', gy + gd, gx + 0.035, gx + gw - 0.035, 0, 0.22, p.col('#9fa7a3', p.shadeOf('s'))),
        },
      });
      hippedRoof(m, gx, gy, gh, gw, gd, 0.14, pal.roofAlt, 0.03, 'w');
      hedgeRun(m, x, y + d + 0.045, 0.16, 0.055, 0.08, '#468d45');
      return [[x, y, w, d, 0.93], [gx, gy, gw, gd, 0.45]];
    }

    case 9: {
      // 9: Victorian Two-Story with Two-Story Front Bay, Steep Gable & White Fence.
      const x = 0.18, y = 0.2, w = 0.58, d = 0.5, wallH = 0.63, rh = 0.32;
      const doorX = x + 0.16, bayX = x + 0.33, bayW = 0.21, bayD = 0.085;
      lotGround(m, {
        lawnHex: '#8fc85d',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.06, y: y + d + 0.09, w: 0.12, d: 0.98 - (y + d + 0.09), hex: '#d8d2dc' }],
        treeShadows: [[0.87, 0.2, 0.11, 0.52]],
        lampPools: [[doorX, y + d + 0.1, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.31, 0.022, pal.trim);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.048, 0.05, 0.27, pal.door, { trim: pal.trim, transom: true, lamp: 'left' });
          houseWindows(p, s, plane, x + 0.05, x + 0.27, 0.36, wallH - 0.05, 1, 1, { fx: 0.75, fz: 0.74, salt: 1, forceOne: true, sill: pal.trim });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 30);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.045, 'y', pal.trim);
      chimney(m, x + 0.06, y + 0.1, wallH + 0.05, wallH + rh + 0.05, '#7a5d68', pal.stone);
      entryStoop(m, doorX, y + d + 0.002, 0.15, 0.085, pal.stone, pal.trim);
      bayWindow(m, bayX, y + d + 0.002, 0.02, bayW, bayD, wallH - 0.08, 's', 2, pal.wallAlt, pal.roofAlt, pal.trim, 11);
      yardFence(m, 0.09, 0.88, 0.25, 0.88, 0.09, pal.trim, 3);
      yardFence(m, 0.45, 0.88, 0.84, 0.88, 0.09, pal.trim, 4);
      yardTree(m, 0.87, 0.2, 2, 0.66, 31);
      return [[x, y, w, d, 0.92], [bayX, y + d, bayW, bayD, 0.62]];
    }

    case 10: {
      // 10: Timber Chalet Family Home with Front Balcony & Backyard Pine.
      const x = 0.18, y = 0.2, w = 0.6, d = 0.52, wallH = 0.61, rh = 0.32;
      const doorX = 0.48;
      lotGround(m, {
        lawnHex: '#8dc55a',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.065, y: y + d, w: 0.13, d: 0.98 - (y + d), hex: '#d3c8b4' }],
        treeShadows: [[0.89, 0.22, 0.1, 0.58]],
        lampPools: [[doorX, y + d + 0.08, 0.14]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        p.wall(s, plane, a0, a1, 0, 0.11, p.col(pal.stone, p.shadeOf(s) * 0.95));
        beltCourse(p, s, plane, a0, a1, 0.32, 0.024, pal.roof);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.05, 0, 0.24, pal.door, { trim: pal.trim, lamp: 'right' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.09, 0.09, 0.27, 1, 1, { fx: 0.78, fz: 0.74, salt: 1, forceOne: true });
          houseWindows(p, s, plane, doorX + 0.09, x + w - 0.05, 0.09, 0.27, 1, 1, { fx: 0.78, fz: 0.74, salt: 2 });
          houseWindows(p, s, plane, x + 0.09, x + w - 0.09, 0.35, wallH - 0.05, 2, 1, { fx: 0.68, fz: 0.8, salt: 3, forceOne: true });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.trim, 2, 32);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      gableRoof(m, x, y, wallH, w, d, rh, pal.roof, pal.wall, 0.055, 'y', pal.shutter);
      chimney(m, x + 0.05, y + 0.18, wallH + 0.03, wallH + rh + 0.04, pal.stone, pal.trim);
      upperBalcony(m, x + 0.11, y + d + 0.002, w - 0.22, 0.095, 0.32, 's', '#9f7850', pal.roof);
      yardTree(m, 0.89, 0.22, 0, 0.72, 37);
      shrub(m, 0.24, 0.85, 0.055, '#468a42');
      return [[x, y, w, d + 0.09, 0.9]];
    }

    default: {
      // 11: Two-Story Stucco Villa with Taller Clay Hipped Roof & Side Shaded Loggia.
      const x = 0.15, y = 0.22, w = 0.5, d = 0.52, wallH = 0.66, rh = 0.29;
      const lx = x + w + 0.002, ly = 0.3, lw = 0.22, ld = 0.4, lh = 0.34;
      const doorX = x + w * 0.56;
      lotGround(m, {
        lawnHex: '#92cb60',
        lawnInset: 0.05,
        flats: [{ x: doorX - 0.08, y: y + d, w: 0.28, d: 0.98 - (y + d), hex: '#d8c2aa' }],
        lampPools: [[doorX, y + d + 0.09, 0.15]],
      });
      const face = (p: Painter, s: Side) => {
        const [plane, a0, a1] = sideSpan(s, x, y, w, d);
        beltCourse(p, s, plane, a0, a1, 0.33, 0.02, pal.stone);
        if (s === 's') {
          framedDoor(p, s, plane, doorX, 0.052, 0, 0.26, pal.door, { trim: pal.stone, transom: true, lamp: 'left' });
          houseWindows(p, s, plane, x + 0.05, doorX - 0.09, 0.09, 0.27, 1, 1, { fx: 0.75, fz: 0.74, salt: 1, forceOne: true, sill: pal.stone });
          houseWindows(p, s, plane, x + 0.05, x + w - 0.05, 0.38, wallH - 0.06, 2, 1, { fx: 0.58, fz: 0.74, salt: 2, forceOne: true, sill: pal.stone });
        } else {
          twoStorySide(p, s, x, y, w, d, wallH, pal.stone, 2, 34);
        }
      };
      m.box(x, y, 0, w, d, wallH, pal.wall, { faces: { n: face, e: face, s: face, w: face } });
      hippedRoof(m, x, y, wallH, w, d, rh, pal.roof, 0.04, 'e');
      coveredPorch(m, lx, ly, lw, ld, lh, 's', '#d8c2aa', pal.wallAlt, pal.roofAlt, true);
      yardFence(m, 0.1, 0.91, 0.31, 0.91, 0.09, pal.wallAlt, 3);
      shrub(m, 0.22, 0.83, 0.05, '#478b46', '#df6d4e');
      shrub(m, 0.78, 0.835, 0.052, '#478b46');
      return [[x, y, w, d, 0.92], [lx, ly, lw, ld, 0.39]];
    }
  }
}
