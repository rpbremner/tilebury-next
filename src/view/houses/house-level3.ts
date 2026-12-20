/* Level 3 House models: semi-detached Townhouses and Grand Residences (12 residents).

   Report 04 specifies Level 3 Houses as a pair of semi-detached townhouses filling the tile,
   with two roofs and two doors. Every variant (0-11) explores a distinct high-craft urban/
   residential townhouse architecture while sharing unmistakable Level 3 cues at 40 px/tile:
   - Broad, street-filling frontage (w ~0.82-0.86, d ~0.62-0.68, ~55-60% of the tile).
   - 2.5 to 3 stories tall (peaks ~1.16-1.30, double Level 1's height while staying clearly
     below 5-8 story Apartments at 1.71-2.52).
   - Paired units in complementary family tones, twin entry doors/stoops, dual rooflines,
     stone/brick forecourt, wrought-iron railings, three window tiers and twin stoop lamps. */

import { housePalette, type HousePalette } from './house-palettes.ts';
import {
  HouseModel, bayWindow, beltCourse, chimney, coveredPorch, entryStoop, framedDoor,
  gableRoof, hedgeRun, hippedRoof, houseWindows, lotGround, mansardRoof, parapetRoof,
  shrub, sideSpan, upperBalcony, yardFence, yardTree,
  type MassBox, type Painter, type Side,
} from './house-parts.ts';

function threeStoryTownhouseFaces(
  x: number, y: number, w: number, d: number, wallH: number,
  doorX: number, doorHex: string, pal: HousePalette,
  unitSalt: number, outerSide: 'w' | 'e', storeys: 2 | 3, lampSide: 'left' | 'right',
): Record<Side, (p: Painter) => void> {
  const drawSide = (p: Painter, s: Side) => {
    const [plane, a0, a1] = sideSpan(s, x, y, w, d);
    p.wall(s, plane, a0, a1, 0, 0.085, p.col(pal.stone, p.shadeOf(s) * 0.94));
    beltCourse(p, s, plane, a0, a1, 0.33, 0.02, pal.trim);
    if (storeys === 3) beltCourse(p, s, plane, a0, a1, 0.63, 0.02, pal.trim);

    if (s === 's') {
      // Subtle party-wall pilaster along the shared inner edge so paired townhouses read clearly at 40 px/tile.
      const innerX = outerSide === 'w' ? x + w - 0.015 : x;
      p.wall('s', plane, innerX, innerX + 0.015, 0, wallH, p.col(pal.trim, p.shadeOf('s') * 0.98));
      framedDoor(p, 's', plane, doorX, 0.046, 0.055, 0.28, doorHex, { trim: pal.trim, transom: true, lamp: lampSide });
      const winL0 = doorX > x + w / 2 ? x + 0.04 : doorX + 0.075;
      const winL1 = doorX > x + w / 2 ? doorX - 0.075 : x + w - 0.04;
      if (winL1 - winL0 > 0.09) {
        houseWindows(p, 's', plane, winL0, winL1, 0.09, 0.28, 1, 1, {
          fx: 0.78, fz: 0.74, salt: unitSalt + 1, forceOne: true, sill: pal.trim,
        });
      }
      houseWindows(p, 's', plane, x + 0.04, x + w - 0.04, 0.38, 0.59, 2, 1, {
        fx: 0.58, fz: 0.74, salt: unitSalt + 2, forceOne: true, sill: pal.trim,
      });
      if (storeys === 3) {
        houseWindows(p, 's', plane, x + 0.04, x + w - 0.04, 0.68, wallH - 0.05, 2, 1, {
          fx: 0.58, fz: 0.74, salt: unitSalt + 3, lit: 0.58, sill: pal.trim,
        });
      }
      return;
    }

    if (s === 'n' || s === outerSide) {
      const cols = s === outerSide ? 2 : 2;
      houseWindows(p, s, plane, a0 + 0.05, a1 - 0.05, 0.09, 0.28, cols, 1, {
        fx: 0.52, fz: 0.72, salt: unitSalt + 4, sill: pal.trim,
      });
      houseWindows(p, s, plane, a0 + 0.05, a1 - 0.05, 0.38, 0.59, cols, 1, {
        fx: 0.52, fz: 0.72, salt: unitSalt + 5, sill: pal.trim,
      });
      if (storeys === 3) {
        houseWindows(p, s, plane, a0 + 0.05, a1 - 0.05, 0.68, wallH - 0.05, cols, 1, {
          fx: 0.52, fz: 0.72, salt: unitSalt + 6, lit: 0.52, sill: pal.trim,
        });
      }
    }
  };
  return {
    n: (p) => drawSide(p, 'n'),
    e: (p) => drawSide(p, 'e'),
    s: (p) => drawSide(p, 's'),
    w: (p) => drawSide(p, 'w'),
  };
}

function twinForecourt(
  m: HouseModel, x0: number, x1: number, yFront: number,
  doorL: number, doorR: number, apronHex = '#cfc8bb', walkHex = '#dfd8ca',
  extraTree?: [number, number, number, number],
): void {
  const shadows: [number, number, number, number][] = extraTree ? [extraTree] : [];
  lotGround(m, {
    lawnHex: '#8bc459',
    lawnInset: 0.04,
    flats: [
      { x: x0 - 0.01, y: yFront, w: x1 - x0 + 0.02, d: 0.98 - yFront, hex: apronHex },
      { x: doorL - 0.065, y: yFront, w: 0.13, d: 0.99 - yFront, hex: walkHex, z: 0.0045 },
      { x: doorR - 0.065, y: yFront, w: 0.13, d: 0.99 - yFront, hex: walkHex, z: 0.0045 },
    ],
    treeShadows: shadows,
    lampPools: [[doorL, yFront + 0.08, 0.14], [doorR, yFront + 0.08, 0.14]],
  });
}

export function buildHouseLevel3(m: HouseModel, variant: number): MassBox[] {
  const vc = ((variant % 12) + 12) % 12;
  const pal = housePalette(vc);

  switch (vc) {
    case 0: {
      // 0: Twin Gable Townhouses - classic semi-detached pair with twin front gables & wrought-iron rail.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.64;
      const hL = 0.9, hR = 0.94, rh = 0.29;
      const doorL = xL + wU * 0.68, doorR = xR + wU * 0.32;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#d3ccbf', '#e2dcd0');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 10, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 30, 'e', 3, 'right'),
      });
      gableRoof(m, xL, y, hL, wU, d, rh, pal.roof, pal.wall, 0.03, 'y', pal.trim, 'e');
      gableRoof(m, xR, y, hR, wU, d, rh, pal.roofAlt, pal.wallAlt, 0.03, 'y', pal.trim, 'w');

      chimney(m, xR + 0.02, y + 0.18, hR + 0.04, hR + rh + 0.04, '#8a5a48', pal.stone);
      entryStoop(m, doorL, y + d + 0.002, 0.14, 0.09, pal.stone, pal.shutter);
      entryStoop(m, doorR, y + d + 0.002, 0.14, 0.09, pal.stone, pal.shutter);
      yardFence(m, xL + 0.01, 0.94, doorL - 0.09, 0.94, 0.085, '#3b434b', 3);
      yardFence(m, doorR + 0.09, 0.94, xR + wU - 0.01, 0.94, 0.085, '#3b434b', 3);
      shrub(m, xL + 0.09, y + d + 0.07, 0.05, '#4b9445', '#eb6e5b');
      shrub(m, xR + wU - 0.09, y + d + 0.07, 0.05, '#4b9445', '#f0c050');
      return [[xL, y, wU, d, hL + rh * 0.95], [xR, y, wU, d, hR + rh * 0.95]];
    }

    case 1: {
      // 1: Stepped Rowhouses with Umber Mansard-Crest Cornices & Two-Story Projecting Bays.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.94, hR = 1.02;
      const doorL = xL + 0.11, doorR = xR + wU - 0.11;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#ccc4b6', '#ded7c9');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 40, 'w', 3, 'right'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 60, 'e', 3, 'left'),
      });
      mansardRoof(m, xL, y, hL, wU, d, 0.16, pal.roof, '#6d655d', pal.trim, 0.024, 0.055, 'e');
      mansardRoof(m, xR, y, hR, wU, d, 0.18, pal.roofAlt, '#655e57', pal.trim, 0.024, 0.055, 'w');
      m.box(xR + 0.12, y + 0.18, hR + 0.201, 0.18, 0.2, 0.08, pal.trim, { top: '#8ab0c7' });

      bayWindow(m, xL + 0.2, y + d + 0.002, 0.04, 0.18, 0.075, 0.58, 's', 2, pal.wall, pal.roof, pal.trim, 45);
      bayWindow(m, xR + 0.04, y + d + 0.002, 0.04, 0.18, 0.075, 0.58, 's', 2, pal.wallAlt, pal.roofAlt, pal.trim, 65);
      entryStoop(m, doorL, y + d + 0.002, 0.13, 0.095, pal.stone, '#464d54');
      entryStoop(m, doorR, y + d + 0.002, 0.13, 0.095, pal.stone, '#464d54');
      return [[xL, y, wU, d + 0.07, hL + 0.17], [xR, y, wU, d + 0.07, hR + 0.22]];
    }

    case 2: {
      // 2: Slate Mansard Twin Townhomes with Twin Attic Dormers & Recessed Transom Entries.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.64;
      const wallH = 0.84, mrh = 0.34;
      const doorL = xL + wU * 0.66, doorR = xR + wU * 0.34;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#c8cfd6', '#dde3e8');

      m.box(xL, y, 0, wU, d, wallH, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, wallH, doorL, pal.door, pal, 70, 'w', 2, 'left'),
      });
      m.box(xR, y, 0, wU, d, wallH + 0.03, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, wallH + 0.03, doorR, pal.doorAlt, pal, 90, 'e', 2, 'right'),
      });
      mansardRoof(m, xL, y, wallH, wU, d, mrh, pal.roof, '#697380', pal.trim, 0.025, 0.08, 'e', [
        { x: xL + 0.13, y: y + d - 0.15, z: wallH + 0.05, w: 0.16, d: 0.13, h: 0.14, faceSide: 's', wallHex: pal.trim, roofHex: pal.roofAlt, salt: 75 },
      ]);
      mansardRoof(m, xR, y, wallH + 0.03, wU, d, mrh, pal.roofAlt, '#5f6975', pal.trim, 0.025, 0.08, 'w', [
        { x: xR + 0.13, y: y + d - 0.15, z: wallH + 0.08, w: 0.16, d: 0.13, h: 0.14, faceSide: 's', wallHex: pal.trim, roofHex: pal.roof, salt: 95 },
      ]);

      chimney(m, xL + 0.06, y + 0.14, wallH + mrh + 0.022, wallH + mrh + 0.1, pal.stone, pal.trim);
      chimney(m, xR + wU - 0.135, y + 0.14, wallH + 0.03 + mrh + 0.022, wallH + mrh + 0.13, pal.stone, pal.trim);
      entryStoop(m, doorL, y + d + 0.002, 0.14, 0.09, pal.stone, pal.shutter);
      entryStoop(m, doorR, y + d + 0.002, 0.14, 0.09, pal.stone, pal.shutter);
      hedgeRun(m, xL + 0.02, y + d + 0.055, 0.14, 0.055, 0.085, '#438646');
      hedgeRun(m, xR + wU - 0.16, y + d + 0.055, 0.14, 0.055, 0.085, '#438646');
      return [[xL, y, wU, d, wallH + mrh + 0.06], [xR, y, wU, d, wallH + mrh + 0.09]];
    }

    case 3: {
      // 3: Twin Victorian Bay-Front Townhomes - steep twin gables + 2-story bays + entry canopies.
      const xL = 0.09, wU = 0.408, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.9, hR = 0.95, rh = 0.35;
      const doorL = xL + 0.11, doorR = xR + wU - 0.11;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#d5c9c3', '#e6dcd6');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 110, 'w', 3, 'right'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 130, 'e', 3, 'left'),
      });
      gableRoof(m, xL, y, hL, wU, d, rh, pal.roof, pal.wall, 0.032, 'y', pal.trim, 'e');
      gableRoof(m, xR, y, hR, wU, d, rh, pal.roofAlt, pal.wallAlt, 0.032, 'y', pal.trim, 'w');

      bayWindow(m, xL + 0.2, y + d + 0.002, 0.04, 0.18, 0.08, 0.58, 's', 2, pal.wall, pal.roof, pal.trim, 115);
      bayWindow(m, xR + 0.03, y + d + 0.002, 0.04, 0.18, 0.08, 0.58, 's', 2, pal.wallAlt, pal.roofAlt, pal.trim, 135);
      coveredPorch(m, doorL - 0.075, y + d + 0.002, 0.15, 0.085, 0.3, 's', pal.stone, pal.trim, pal.roofAlt, false);
      coveredPorch(m, doorR - 0.075, y + d + 0.002, 0.15, 0.085, 0.3, 's', pal.stone, pal.trim, pal.roof, false);
      chimney(m, xR + 0.02, y + 0.15, hR + 0.05, hR + rh + 0.03, '#84594d', pal.stone);
      return [[xL, y, wU, d + 0.08, hL + rh * 0.95], [xR, y, wU, d + 0.08, hR + rh * 0.95]];
    }

    case 4: {
      // 4: Courtyard Balcony Duplex - U-shaped twin wings framing a landscaped entry court & balcony.
      const xL = 0.08, wW = 0.28, xC = xL + wW + 0.002, wC = 0.276, xR = xC + wC + 0.002;
      const y = 0.15, dWing = 0.68, dCourt = 0.5, wallH = 0.9, rh = 0.3;
      const doorL = xL + wW * 0.5, doorR = xR + wW * 0.5;
      twinForecourt(m, xL, xR + wW, y + dWing, doorL, doorR, '#cfc9bb', '#ded8ca');

      m.box(xL, y, 0, wW, dWing, wallH, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wW, dWing, wallH, doorL, pal.door, pal, 150, 'w', 3, 'right'),
      });
      m.box(xC, y, 0, wC, dCourt, wallH - 0.04, pal.wallAlt, {
        faces: {
          s: (p: Painter) => {
            beltCourse(p, 's', y + dCourt, xC, xC + wC, 0.33, 0.02, pal.trim);
            houseWindows(p, 's', y + dCourt, xC + 0.04, xC + wC - 0.04, 0.09, 0.28, 2, 1, { fx: 0.64, fz: 0.74, salt: 160, forceOne: true });
            houseWindows(p, 's', y + dCourt, xC + 0.04, xC + wC - 0.04, 0.37, 0.6, 2, 1, { fx: 0.68, fz: 0.8, salt: 161, forceOne: true });
            houseWindows(p, 's', y + dCourt, xC + 0.05, xC + wC - 0.05, 0.66, wallH - 0.08, 2, 1, { fx: 0.55, fz: 0.72, salt: 162 });
          },
          n: (p: Painter) => houseWindows(p, 'n', y, xC + 0.04, xC + wC - 0.04, 0.38, 0.6, 2, 1, { salt: 163 }),
        },
      });
      m.box(xR, y, 0, wW, dWing, wallH, pal.wall, {
        faces: threeStoryTownhouseFaces(xR, y, wW, dWing, wallH, doorR, pal.doorAlt, pal, 170, 'e', 3, 'left'),
      });

      gableRoof(m, xL, y, wallH, wW, dWing, rh, pal.roof, pal.wall, 0.03, 'y', pal.trim, 'e');
      m.add(xC, y - 0.02, wallH - 0.04, xC + wC, y + dCourt + 0.02, wallH + 0.2, (p) => {
        p.gable(xC + 0.015, y, wallH - 0.04, wC - 0.03, dCourt, 0.24, pal.roofAlt, pal.wallAlt, 0.015, 'x');
      });
      gableRoof(m, xR, y, wallH, wW, dWing, rh, pal.roof, pal.wall, 0.03, 'y', pal.trim, 'w');

      upperBalcony(m, xC + 0.02, y + dCourt + 0.022, wC - 0.04, 0.095, 0.33, 's', pal.stone, pal.shutter);
      shrub(m, xC + wC / 2, y + dCourt + 0.19, 0.06, '#4a9544', '#f2c85b');
      entryStoop(m, doorL, y + dWing + 0.002, 0.13, 0.08, pal.stone);
      entryStoop(m, doorR, y + dWing + 0.002, 0.13, 0.08, pal.stone);
      return [[xL, y, xR + wW - xL, dWing, wallH + rh * 0.95]];
    }

    case 5: {
      // 5: Grand Roof-Garden Townhouse Pair - taller pitched 3-story unit + gabled penthouse twin.
      const xL = 0.08, wL = 0.43, xR = xL + wL + 0.004, wR = 0.406, y = 0.16, d = 0.64;
      const hL = 0.96, rh = 0.32, hR = 0.72;
      const doorL = xL + wL * 0.68, doorR = xR + 0.11;
      twinForecourt(m, xL, xR + wR, y + d, doorL, doorR, '#cfc8b8', '#e1dacb');

      m.box(xL, y, 0, wL, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wL, d, hL, doorL, pal.door, pal, 180, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wR, d, hR, pal.wallAlt, {
        faces: {
          s: (p: Painter) => {
            const sh = p.shadeOf('s');
            beltCourse(p, 's', y + d, xR, xR + wR, 0.34, 0.02, pal.trim);
            framedDoor(p, 's', y + d, doorR, 0.044, 0.05, 0.27, pal.doorAlt, { trim: pal.trim, lamp: 'right' });
            p.wall('s', y + d, xR + 0.2, xR + wR - 0.035, 0, 0.23, p.col('#9e988d', sh * 0.95));
            houseWindows(p, 's', y + d, xR + 0.04, xR + wR - 0.04, 0.39, hR - 0.05, 2, 1, { fx: 0.62, fz: 0.74, salt: 192, forceOne: true, sill: pal.trim });
          },
          e: (p: Painter) => {
            houseWindows(p, 'e', xR + wR, y + 0.08, y + d - 0.08, 0.09, 0.28, 2, 1, { salt: 193, sill: pal.trim });
            houseWindows(p, 'e', xR + wR, y + 0.08, y + d - 0.08, 0.39, hR - 0.05, 2, 1, { salt: 194, sill: pal.trim });
          },
          n: (p: Painter) => houseWindows(p, 'n', y, xR + 0.05, xR + wR - 0.05, 0.39, hR - 0.05, 2, 1, { salt: 195 }),
        },
        top: '#c7bfb0',
      });

      gableRoof(m, xL, y, hL, wL, d, rh, pal.roof, pal.wall, 0.03, 'y', pal.trim, 'e');
      m.box(xR + 0.02, y + 0.02, hR + 0.001, wR - 0.04, 0.34, 0.32, pal.wall, {
        faces: {
          s: (p: Painter) => houseWindows(p, 's', y + 0.36, xR + 0.06, xR + wR - 0.06, hR + 0.04, hR + 0.27, 2, 1, { fx: 0.72, fz: 0.82, salt: 196, forceOne: true }),
          e: (p: Painter) => houseWindows(p, 'e', xR + wR - 0.02, y + 0.06, y + 0.32, hR + 0.05, hR + 0.26, 1, 1, { salt: 197 }),
        },
      });
      gableRoof(m, xR + 0.02, y + 0.02, hR + 0.321, wR - 0.04, 0.34, 0.16, pal.roofAlt, pal.wall, 0.02, 'x', pal.trim, 'w');
      upperBalcony(m, xR + 0.015, y + 0.39, wR - 0.03, d - 0.4, hR + 0.001, 's', pal.stone, pal.shutter, [
        [xR + 0.1, y + 0.49, '#f0c050'],
        [xR + wR - 0.1, y + 0.49, '#e55c4c'],
      ]);

      entryStoop(m, doorL, y + d + 0.002, 0.14, 0.09, pal.stone);
      entryStoop(m, doorR, y + d + 0.002, 0.12, 0.085, pal.stone);
      return [[xL, y, wL, d, hL + rh * 0.95], [xR, y, wR, d, hR + 0.47]];
    }

    case 6: {
      // 6: Twin Brick Brownstones with Slate Mansard-Crest Caps & Prominent Limestone Stoops.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.95, hR = 1.02;
      const doorL = xL + 0.13, doorR = xR + 0.13;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#cbc4b9', '#dfd9ce');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 210, 'w', 3, 'right'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 230, 'e', 3, 'right'),
      });
      mansardRoof(m, xL, y, hL, wU, d, 0.16, pal.roof, '#575b61', pal.stone, 0.024, 0.055, 'e');
      mansardRoof(m, xR, y, hR, wU, d, 0.18, pal.roofAlt, '#4f5359', pal.stone, 0.024, 0.055, 'w');

      chimney(m, xL + 0.06, y + 0.16, hL + 0.182, hL + 0.25, pal.wallAlt, pal.stone);
      chimney(m, xR + wU - 0.135, y + 0.16, hR + 0.202, hR + 0.27, pal.wall, pal.stone);
      entryStoop(m, doorL, y + d + 0.002, 0.15, 0.115, pal.stone, '#3d454e');
      entryStoop(m, doorR, y + d + 0.002, 0.15, 0.115, pal.stone, '#3d454e');
      yardFence(m, doorL + 0.095, 0.94, doorR - 0.095, 0.94, 0.085, '#3d454e', 3);
      yardFence(m, doorR + 0.095, 0.94, xR + wU - 0.01, 0.94, 0.085, '#3d454e', 3);
      return [[xL, y, wU, d + 0.08, hL + 0.18], [xR, y, wU, d + 0.08, hR + 0.2]];
    }

    case 7: {
      // 7: Twin Stepped-Gable Canal Townhouses - crisp white gable trim, tall proportions & birch.
      const xL = 0.09, wU = 0.408, xR = xL + wU + 0.004, y = 0.18, d = 0.62;
      const hL = 0.92, hR = 0.96, rh = 0.34;
      const doorL = xL + wU * 0.65, doorR = xR + wU * 0.35;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#c8c6bd', '#dcdad0', [0.16, 0.09, 0.09, 0.44]);

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 250, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 270, 'e', 3, 'right'),
      });
      gableRoof(m, xL, y, hL, wU, d, rh, pal.roof, pal.wall, 0.025, 'y', pal.trim, 'e');
      gableRoof(m, xR, y, hR, wU, d, rh, pal.roofAlt, pal.wallAlt, 0.025, 'y', pal.trim, 'w');
      m.box(xL + wU / 2 - 0.045, y + d - 0.03, hL + rh + 0.001, 0.09, 0.05, 0.048, pal.trim, { top: pal.trim });
      m.box(xR + wU / 2 - 0.045, y + d - 0.03, hR + rh + 0.001, 0.09, 0.05, 0.048, pal.trim, { top: pal.trim });

      entryStoop(m, doorL, y + d + 0.002, 0.13, 0.085, pal.stone);
      entryStoop(m, doorR, y + d + 0.002, 0.13, 0.085, pal.stone);
      hedgeRun(m, xL + 0.02, y + d + 0.045, 0.14, 0.055, 0.08, '#468e47');
      hedgeRun(m, xR + wU - 0.16, y + d + 0.045, 0.14, 0.055, 0.08, '#468e47');
      yardTree(m, 0.15, 0.08, 3, 0.56, 43);
      return [[xL, y, wU, d, hL + rh * 0.95], [xR, y, wU, d, hR + rh * 0.95]];
    }

    case 8: {
      // 8: Copper Mansard Townhomes with Second-Floor Wrought-Iron Balconies & Flush Stoops.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const wallH = 0.86, mrh = 0.34;
      const doorL = xL + wU * 0.66, doorR = xR + wU * 0.34;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#d2cabd', '#e4ddd0');

      m.box(xL, y, 0, wU, d, wallH, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, wallH, doorL, pal.door, pal, 290, 'w', 2, 'left'),
      });
      m.box(xR, y, 0, wU, d, wallH, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, wallH, doorR, pal.doorAlt, pal, 310, 'e', 2, 'right'),
      });
      mansardRoof(m, xL, y, wallH, wU, d, mrh, pal.roof, '#5b8a78', pal.trim, 0.026, 0.08, 'e', [
        { x: xL + 0.13, y: y + d - 0.15, z: wallH + 0.05, w: 0.16, d: 0.13, h: 0.14, faceSide: 's', wallHex: pal.wall, roofHex: pal.roofAlt, salt: 295 },
      ]);
      mansardRoof(m, xR, y, wallH, wU, d, mrh, pal.roofAlt, '#4e7b6a', pal.trim, 0.026, 0.08, 'w', [
        { x: xR + 0.13, y: y + d - 0.15, z: wallH + 0.05, w: 0.16, d: 0.13, h: 0.14, faceSide: 's', wallHex: pal.wallAlt, roofHex: pal.roof, salt: 315 },
      ]);

      // Stoops at z=0..0.12 and balconies at z=0.34..0.455 are strictly separated in Z.
      entryStoop(m, doorL, y + d + 0.002, 0.13, 0.085, pal.stone);
      entryStoop(m, doorR, y + d + 0.002, 0.13, 0.085, pal.stone);
      upperBalcony(m, xL + 0.04, y + d + 0.002, wU - 0.08, 0.075, 0.34, 's', pal.stone, '#394c44');
      upperBalcony(m, xR + 0.04, y + d + 0.002, wU - 0.08, 0.075, 0.34, 's', pal.stone, '#394c44');
      return [[xL, y, wU, d + 0.08, wallH + mrh + 0.06], [xR, y, wU, d + 0.08, wallH + mrh + 0.06]];
    }

    case 9: {
      // 9: Twin Steep-Gable & Turret-Hipped Victorian Rowhouses.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.92, hR = 0.98;
      const doorL = xL + 0.68 * wU, doorR = xR + 0.12;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#cbc5d3', '#dfdbe6');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 330, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 350, 'e', 3, 'right'),
      });
      gableRoof(m, xL, y, hL, wU, d, 0.34, pal.roof, pal.wall, 0.032, 'y', pal.trim, 'e');
      hippedRoof(m, xR, y, hR, wU, d, 0.31, pal.roofAlt, 0.035, 'w', [
        { x: xR + 0.14, y: y + d - 0.17, z: hR + 0.03, w: 0.15, d: 0.13, h: 0.12, faceSide: 's', wallHex: pal.trim, roofHex: pal.roof, salt: 355 },
      ]);

      bayWindow(m, xL + 0.03, y + d + 0.002, 0.04, 0.18, 0.08, 0.58, 's', 2, pal.wall, pal.roof, pal.trim, 335);
      bayWindow(m, xR + 0.21, y + d + 0.002, 0.04, 0.18, 0.08, 0.58, 's', 2, pal.wallAlt, pal.roofAlt, pal.trim, 358);
      entryStoop(m, doorL, y + d + 0.002, 0.13, 0.09, pal.stone, pal.shutter);
      entryStoop(m, doorR, y + d + 0.002, 0.13, 0.09, pal.stone, pal.shutter);
      yardFence(m, xL + 0.01, 0.94, doorL - 0.085, 0.94, 0.085, '#463f52', 3);
      yardFence(m, doorR + 0.085, 0.94, xR + wU - 0.01, 0.94, 0.085, '#463f52', 3);
      return [[xL, y, wU, d + 0.08, hL + 0.32], [xR, y, wU, d + 0.08, hR + 0.3]];
    }

    case 10: {
      // 10: Twin Craftsman Gabled Duplex with Stone Base, Timber Balconies & Shrubs.
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.88, hR = 0.92, rh = 0.32;
      const doorL = xL + wU * 0.66, doorR = xR + wU * 0.34;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#c8bfa9', '#ddd4bf');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 370, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 390, 'e', 3, 'right'),
      });
      gableRoof(m, xL, y, hL, wU, d, rh, pal.roof, pal.wall, 0.038, 'y', pal.shutter, 'e');
      gableRoof(m, xR, y, hR, wU, d, rh, pal.roofAlt, pal.wallAlt, 0.038, 'y', pal.shutter, 'w');

      chimney(m, xR + 0.02, y + 0.16, hR + 0.03, hR + rh + 0.04, pal.stone, pal.trim);
      upperBalcony(m, xL + 0.03, y + d + 0.002, 0.2, 0.085, 0.34, 's', '#9c754d', pal.roof);
      upperBalcony(m, xR + wU - 0.23, y + d + 0.002, 0.2, 0.085, 0.34, 's', '#9c754d', pal.roofAlt);
      entryStoop(m, doorL, y + d + 0.002, 0.13, 0.085, pal.stone);
      entryStoop(m, doorR, y + d + 0.002, 0.13, 0.085, pal.stone);
      shrub(m, xL + 0.11, y + d + 0.145, 0.052, '#468d43');
      shrub(m, xR + wU - 0.11, y + d + 0.145, 0.052, '#468d43');
      return [[xL, y, wU, d + 0.08, hL + rh * 0.95], [xR, y, wU, d + 0.08, hR + rh * 0.95]];
    }

    default: {
      // 11: Grand Clay-Tiled Twin Mediterranean Villa Townhomes (taller 3-story hipped pair).
      const xL = 0.08, wU = 0.418, xR = xL + wU + 0.004, y = 0.16, d = 0.62;
      const hL = 0.96, hR = 1.02, rh = 0.28;
      const doorL = xL + wU * 0.66, doorR = xR + wU * 0.34;
      twinForecourt(m, xL, xR + wU, y + d, doorL, doorR, '#d7c3ab', '#e5d4be');

      m.box(xL, y, 0, wU, d, hL, pal.wall, {
        faces: threeStoryTownhouseFaces(xL, y, wU, d, hL, doorL, pal.door, pal, 410, 'w', 3, 'left'),
      });
      m.box(xR, y, 0, wU, d, hR, pal.wallAlt, {
        faces: threeStoryTownhouseFaces(xR, y, wU, d, hR, doorR, pal.doorAlt, pal, 430, 'e', 3, 'right'),
      });
      hippedRoof(m, xL, y, hL, wU, d, rh, pal.roof, 0.036, 'e');
      hippedRoof(m, xR, y, hR, wU, d, rh, pal.roofAlt, 0.036, 'w');

      coveredPorch(m, doorL - 0.085, y + d + 0.002, 0.17, 0.095, 0.3, 's', '#d7c3ab', pal.stone, pal.roof, false);
      coveredPorch(m, doorR - 0.085, y + d + 0.002, 0.17, 0.095, 0.3, 's', '#d7c3ab', pal.stone, pal.roofAlt, false);
      upperBalcony(m, xL + 0.04, y + d + 0.002, 0.17, 0.075, 0.65, 's', pal.stone, '#3d4f46');
      upperBalcony(m, xR + wU - 0.21, y + d + 0.002, 0.17, 0.075, 0.65, 's', pal.stone, '#3d4f46');
      shrub(m, xL + 0.1, y + d + 0.14, 0.055, '#458a45', '#df6649');
      shrub(m, xR + wU - 0.1, y + d + 0.14, 0.055, '#458a45', '#df6649');
      return [[xL, y, wU, d + 0.09, hL + rh * 0.94], [xR, y, wU, d + 0.09, hR + rh * 0.94]];
    }
  }
}
