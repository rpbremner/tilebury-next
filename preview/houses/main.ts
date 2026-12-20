/* Standalone interactive preview of Tilebury's three House levels (section 3.4, report 04).

   Uses Tilebury's own FrameList, CanvasBackend, SpriteCache, lighting constants and selection
   geometry, while routing BT.HOUSE looks to the isolated artwork in src/view/houses/.
   Sharedrenderer and simulation files remain untouched. */

import { BUILDINGS, BT } from '../../src/core/catalog.ts';
import { LAND_Z, TERRAIN, WATER_Z, ZK } from '../../src/core/config.js';
import {
  LIGHT_DARK, LIGHT_LIT, buildingLook, decoLook,
  lookFacing, lookLevel, lookStage, lookVariant, spriteKey, spriteLook, vehicleLook, viewKey,
} from '../../src/core/look.ts';
import {
  clamp, convexHull, fmtMoney, hash01, hexRgb, mixRgb, pointInPoly,
  rgbCss, rotRectX, rotRectY, rotX, rotY, scaleRgb, unrotRectX, unrotRectY, unrotX, unrotY,
} from '../../src/core/util.js';
import { DIRS } from '../../src/core/world.js';
import {
  CanvasBackend, DUST, FrameList, GLOW, LEFT_EDGE, RIGHT_EDGE,
  type Context2D, type Sprite, type SpriteSource, type View,
} from '../../src/view/frame.ts';
import { SpriteCache, pickBucket } from '../../src/view/sprite-cache.ts';
import {
  FACE_LEFT, FACE_RIGHT, NIGHT_MIX, NIGHT_RGB,
  buildingIcon, buildingShadowShapes, buildingViewBoxes, makeFlameSprite, makeGlowSprite,
} from '../../src/view/sprites.js';
import {
  CLASSIC_HOUSE_VARIANTS, HOUSE_LEVEL_INFO, HOUSE_PALETTES, HOUSE_ROLLOUT_3_4, HOUSE_ROLLOUT_3_7, HOUSE_VARIANTS, HouseDriver,
  houseIcon, houseLookFor, housePalette, houseRoadFacing, houseShadowShapes,
  houseViewBoxes, ownsHouseLook, paintHouseSprite, type HouseArtLevel, type HouseSite,
} from '../../src/view/houses/house-sprites.ts';

type Mode = 'town' | 'lineages' | 'rotations';
type Preset = 'mixed' | 'wave' | 'example' | 'l1' | 'l2' | 'l3';
type LineageFilter = 'all' | 'classic' | 'expanded';

interface PreviewBuilding {
  id: number;
  type: number;
  variant: number;
  x: number;
  y: number;
  size: number;
  level: HouseArtLevel;
  targetMax: HouseArtLevel; // ceiling in wave mode based on local neighborhood cover
  facing: number;
  stage: number;
  born: number;
  tag?: string;
}

interface LabelTag {
  x: number;
  y: number;
  z: number;
  text: string;
  sub?: string;
  accent?: string;
  cardIds?: readonly number[]; // when set, positions above the card's houses in screen space
}

interface Puff {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  r: number; a: number; life: number; max: number;
}

interface Car {
  x0: number; y0: number; x1: number; y1: number;
  t: number; speed: number; color: number; dir: number;
}

const SKY_DAY = ['#b9dff1', '#e9f4ef'] as const;
const SKY_NIGHT = ['#0a1330', '#1b2848'] as const;
const GRASS = ['#9dd068', '#95cb62', '#8dc55d'] as const;
const SAND = '#dfc996';
const WATER = '#4a98c9';
const SOIL = ['#7a5a3c', '#5e442d'] as const;

class PreviewSprites implements SpriteSource {
  readonly game = new SpriteCache();
  private readonly houses = new Map<number, Map<number, Sprite>>();

  get(key: number, bucket: number): Sprite {
    if (!ownsHouseLook(spriteLook(key))) return this.game.get(key, bucket);
    let map = this.houses.get(bucket);
    if (!map) this.houses.set(bucket, map = new Map());
    let s = map.get(key);
    if (!s) {
      s = paintHouseSprite(key, bucket);
      map.set(key, s);
    }
    return s;
  }
}

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const backCtx = ctx as unknown as Context2D;
const sprites = new PreviewSprites();
const backend = new CanvasBackend(makeGlowSprite(), makeFlameSprite());
const list = new FrameList();

let N = 24;
let worldVersion = 1;
let terrain = new Uint8Array(N * N);
let road = new Uint8Array(N * N);
let bld = new Int32Array(N * N);
let deco = new Uint8Array(N * N);
let buildings: PreviewBuilding[] = [];
let buildingMap = new Map<number, HouseSite>();
let labels: LabelTag[] = [];
let cars: Car[] = [];
const puffs: Puff[] = [];

const stars: [number, number, number, number][] = Array.from({ length: 75 }, (_, i) => [
  hash01(i, 1, 91),
  hash01(i, 2, 91) * 0.62,
  hash01(i, 3, 91) * 0.62 * Math.PI * 2,
  0.8 + hash01(i, 4, 91) * 1.1,
]);

const state = {
  mode: 'town' as Mode,
  preset: 'mixed' as Preset,
  lineageFilter: 'all' as LineageFilter,
  rotVariant: 0,
  variantPool: CLASSIC_HOUSE_VARIANTS as 6 | 12,
  rot: 0,
  zoom: 40,
  targetZoom: 40,
  night: 0,
  faceRoad: false,
  varyWindows: false,
  showGeom: false,
  autoGrow: false,
  clock: 5,
  camU: 0,
  camV: 0,
  selectedId: 0,
  waveStep: 0,
  eastShopOpen: false,
  eastServicesOpen: false,
};

const previewWorld = {
  get version() { return worldVersion; },
  get buildings() { return buildingMap; },
  hasRoad: (x: number, y: number) => isRoad(x, y),
};
const houseDriver = new HouseDriver(() => previewWorld, {
  variantCount: state.variantPool,
  faceRoads: state.faceRoad,
  varyWindows: state.varyWindows,
});

function syncDriverMap(): void {
  worldVersion++;
  for (const b of buildings) {
    buildingMap.set(b.id, {
      id: b.id, type: b.type, x: b.x, y: b.y, size: b.size, variant: b.variant,
      house: b.type === BT.HOUSE ? { level: b.level } : undefined,
    });
  }
}

let W = 0, H = 0, dpr = 1;
let autoTimer = 2.0;

function resetGrid(size: number): void {
  N = size;
  worldVersion++;
  terrain = new Uint8Array(N * N);
  road = new Uint8Array(N * N);
  bld = new Int32Array(N * N);
  deco = new Uint8Array(N * N);
  buildings = [];
  buildingMap = new Map<number, HouseSite>();
  labels = [];
  cars = [];
  puffs.length = 0;
}

function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < N && y < N;
}
function isRoad(x: number, y: number): boolean {
  return inside(x, y) && road[y * N + x] === 1;
}

function placeBuilding(b: Omit<PreviewBuilding, 'facing' | 'stage' | 'born'> & { facing?: number; stage?: number; born?: number }): PreviewBuilding {
  const rec: PreviewBuilding = {
    ...b,
    facing: b.facing ?? (b.type === BT.HOUSE ? houseRoadFacing(b.x, b.y, isRoad) : 0),
    stage: b.stage ?? ((b.x * 73 + b.y * 31) & 3),
    born: b.born ?? -10,
  };
  buildings.push(rec);
  for (let dy = 0; dy < rec.size; dy++) {
    for (let dx = 0; dx < rec.size; dx++) {
      const k = (rec.y + dy) * N + (rec.x + dx);
      bld[k] = rec.id;
      deco[k] = 0;
    }
  }
  return rec;
}

function setNews(when: string, text: string): void {
  document.getElementById('newsWhen')!.textContent = when;
  document.getElementById('newsText')!.textContent = text;
}

function dustOver(x: number, y: number, s: number, count = 8): void {
  for (let i = 0; i < count; i++) {
    const ang = hash01(i, Math.round(state.clock * 60), 17) * Math.PI * 2;
    const sp = 0.28 + hash01(i, 2, 19) * 0.45;
    const life = 0.65 + hash01(i, 3, 23) * 0.4;
    puffs.push({
      x: x + (0.2 + 0.6 * hash01(i, 4, 29)) * s,
      y: y + (0.2 + 0.6 * hash01(i, 5, 31)) * s,
      z: LAND_Z + 0.06,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      vz: 0.42 + hash01(i, 6, 37) * 0.4,
      r: 0.075 + hash01(i, 7, 41) * 0.07,
      a: 0.68,
      life,
      max: life,
    });
  }
}

// ---- Scene Builders ---------------------------------------------------------------

function buildNeighborhood(preset: Preset): void {
  resetGrid(24);
  state.waveStep = 0;
  state.eastShopOpen = false;
  state.eastServicesOpen = false;

  if (preset === 'example') {
    buildTwoHouseExample();
    return;
  }

  // Canal at the south edge with a sandy bank and two road bridges.
  for (let x = 0; x < N; x++) {
    terrain[19 * N + x] = TERRAIN.SAND;
    terrain[20 * N + x] = TERRAIN.WATER;
    terrain[21 * N + x] = TERRAIN.WATER;
    terrain[22 * N + x] = TERRAIN.SAND;
  }

  // Neighborhood street grid: three east-west streets and three north-south avenues.
  for (const y of [5, 10, 15]) for (let x = 1; x < N - 1; x++) road[y * N + x] = 1;
  for (const x of [4, 11, 18]) for (let y = 1; y < N - 1; y++) road[y * N + x] = 1;

  let id = 1;
  // Civic, commercial, apartment and park anchors so House levels sit in real Tilebury context.
  placeBuilding({ id: id++, type: BT.TOWNHALL, variant: 0, x: 12, y: 6, size: 2, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.PARK, variant: 1, x: 12, y: 8, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.PARK, variant: 2, x: 13, y: 8, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.PARK, variant: 0, x: 9, y: 9, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.POLICE, variant: 0, x: 14, y: 6, size: 2, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.FIRE, variant: 0, x: 19, y: 11, size: 2, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.OFFICE, variant: 1, x: 19, y: 6, size: 2, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.APARTMENT, variant: 0, x: 17, y: 6, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.APARTMENT, variant: 2, x: 17, y: 7, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.SHOP, variant: 0, x: 10, y: 9, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.SHOP, variant: 3, x: 12, y: 11, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.SHOP, variant: 1, x: 6, y: 9, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.SHOP, variant: 4, x: 16, y: 14, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.PARK, variant: 3, x: 7, y: 14, size: 1, level: 1, targetMax: 1 });

  // Houses facing all four street directions (S, N, E, W) across outer, mid and core blocks.
  const houseSites: readonly [number, number, number, HouseArtLevel][] = [
    // Central park & avenue core -> Level 3 Townhouses in mixed mode
    [13, 9, 0, 3], [14, 9, 6, 3], [15, 9, 2, 3], [16, 9, 8, 3],
    [13, 11, 1, 3], [14, 11, 7, 3], [15, 11, 3, 3], [16, 11, 9, 3],
    [10, 7, 4, 3], [10, 8, 10, 3], [12, 12, 5, 3], [12, 13, 11, 3],

    // Mid-ring residential streets near Shops -> Level 2 Family Homes in mixed mode
    [6, 11, 0, 2], [7, 11, 4, 2], [8, 11, 8, 2], [9, 11, 2, 2],
    [7, 9, 1, 2], [8, 9, 5, 2],
    [13, 14, 3, 2], [14, 14, 7, 2], [15, 14, 11, 2],
    [10, 12, 6, 2], [10, 13, 9, 2], [17, 12, 10, 2], [17, 13, 4, 2],
    [8, 6, 2, 2], [9, 6, 7, 2],

    // Outer streets & canal-side starter lanes -> Level 1 Cottages in mixed mode
    [2, 4, 0, 1], [3, 4, 3, 1], [5, 4, 1, 1], [6, 4, 6, 1], [7, 4, 9, 1],
    [2, 6, 2, 1], [3, 6, 5, 1], [3, 8, 4, 1], [3, 9, 10, 1],
    [5, 14, 1, 1], [6, 14, 8, 1],
    [5, 16, 0, 1], [6, 16, 2, 1], [8, 16, 5, 1], [9, 16, 11, 1],
    [13, 16, 4, 1], [14, 16, 7, 1], [15, 16, 3, 1],
    [19, 16, 6, 1], [20, 16, 10, 1],
  ];

  for (const [x, y, variant, target] of houseSites) {
    const level: HouseArtLevel =
      preset === 'wave' || preset === 'l1' ? 1
      : preset === 'l2' ? 2
      : preset === 'l3' ? 3
      : target;
    placeBuilding({ id: id++, type: BT.HOUSE, variant, x, y, size: 1, level, targetMax: target });
  }

  // Scatter wild trees on open grass tiles.
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (terrain[k] !== TERRAIN.GRASS || road[k] || bld[k]) continue;
      if (hash01(x, y, 53) < 0.34) deco[k] = 1 + Math.floor(hash01(x, y, 71) * 32);
    }
  }

  cars = [
    { x0: 1.5, y0: 10.5, x1: 22.5, y1: 10.5, t: 0.12, speed: 1.55, color: 1, dir: 1 },
    { x0: 22.5, y0: 10.5, x1: 1.5, y1: 10.5, t: 0.58, speed: 1.4, color: 4, dir: 3 },
    { x0: 11.5, y0: 1.5, x1: 11.5, y1: 22.5, t: 0.25, speed: 1.5, color: 0, dir: 2 },
    { x0: 18.5, y0: 22.5, x1: 18.5, y1: 1.5, t: 0.66, speed: 1.35, color: 5, dir: 0 },
    { x0: 22.5, y0: 15.5, x1: 1.5, y1: 15.5, t: 0.42, speed: 1.3, color: 2, dir: 3 },
  ];

  // Select a central Level 3 or Level 1 house by default so the inspector starts populated.
  const firstHouse = buildings.find((b) => b.type === BT.HOUSE && b.x === 13 && b.y === 9)
    || buildings.find((b) => b.type === BT.HOUSE)!;
  state.selectedId = firstHouse.id;
  syncDriverMap();

  if (preset === 'mixed') setNews('Mixed town', 'Outer starter Cottages (L1), mid-street Family Homes (L2) and central Townhouses (L3) at 40 px/tile.');
  else if (preset === 'wave') setNews('Month 0', 'All 47 houses start at Level 1. Click "Grow next wave" or turn on Auto-develop.');
  else setNews(`All Level ${preset.slice(1)}`, `Showing every house in the neighborhood at Level ${preset.slice(1)}.`);
}

// Stages the exact shared two-House example from scout/house-example (d887df5):
// West House at (4, 9), West Shop at (5, 9) (1 tile from West, 9 tiles from East), East House at (14, 9).
function buildTwoHouseExample(): void {
  for (let x = 2; x < 22; x++) road[10 * N + x] = 1;
  for (let y = 5; y < 16; y++) road[y * N + 10] = 1;

  let id = 1;
  const west = placeBuilding({
    id: id++, type: BT.HOUSE, variant: 2, x: 4, y: 9, size: 1, level: 1, targetMax: 3, stage: 0,
    tag: 'West House (Shop 1 tile away)',
  });
  placeBuilding({ id: id++, type: BT.SHOP, variant: 1, x: 5, y: 9, size: 1, level: 1, targetMax: 1, tag: 'West Shop (staffed)' });
  placeBuilding({ id: id++, type: BT.PARK, variant: 1, x: 4, y: 8, size: 1, level: 1, targetMax: 1 });
  placeBuilding({ id: id++, type: BT.PARK, variant: 0, x: 14, y: 8, size: 1, level: 1, targetMax: 1 });
  const east = placeBuilding({
    id: id++, type: BT.HOUSE, variant: 2, x: 14, y: 9, size: 1, level: 1, targetMax: 3, stage: 0,
    tag: 'East House (9 tiles from West Shop: out of 6-tile reach)',
  });
  placeBuilding({ id: id++, type: BT.FACTORY, variant: 0, x: 8, y: 13, size: 2, level: 1, targetMax: 1 });

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (road[k] || bld[k]) continue;
      if ((x < 3 || x > 19 || y < 5 || y > 16) && hash01(x, y, 81) < 0.35) {
        deco[k] = 1 + Math.floor(hash01(x, y, 89) * 32);
      }
    }
  }

  labels = [
    { x: west.x + 0.5, y: west.y + 0.1, z: 1.55, text: 'West House', sub: 'Shop 1 tile away', accent: '#6fd08c' },
    { x: east.x + 0.5, y: east.y + 0.1, z: 1.55, text: 'East House', sub: '9 tiles from Shop', accent: '#f3c44f' },
  ];
  cars = [
    { x0: 2.5, y0: 10.5, x1: 21.5, y1: 10.5, t: 0.2, speed: 1.4, color: 1, dir: 1 },
    { x0: 21.5, y0: 10.5, x1: 2.5, y1: 10.5, t: 0.7, speed: 1.3, color: 0, dir: 3 },
  ];
  state.selectedId = west.id;
  syncDriverMap();
  setNews('May (shared 3.4 example)', 'Both Houses have jobs & happiness, but only West has a Shop within 6 tiles. Click "Grow next wave".');
}

function openEastShop(): void {
  if (state.preset !== 'example' || state.eastShopOpen) return;
  state.eastShopOpen = true;
  const id = buildings.length + 10;
  placeBuilding({
    id, type: BT.SHOP, variant: 3, x: 15, y: 9, size: 1, level: 1, targetMax: 1,
    born: state.clock, tag: 'East Shop (opened in July)',
  });
  syncDriverMap();
  dustOver(15, 9, 1, 10);
  const eastLbl = labels.find((l) => l.text === 'East House');
  if (eastLbl) { eastLbl.sub = 'Shop opened in July!'; eastLbl.accent = '#6fd08c'; }
  setNews('July', 'Working Shop opened beside East House. Click "Grow next wave" to advance to December.');
  syncControls();
}

function buildLineagesGallery(): void {
  const listPal = HOUSE_PALETTES.filter((p) =>
    state.lineageFilter === 'all' ? true : p.group === state.lineageFilter,
  );
  const cols = 2, rows = Math.ceil(listPal.length / cols);
  resetGrid(Math.max(20, Math.max(cols * 8 + 4, rows * 6 + 4)));

  // Spacious rows so each lineage card's header sits completely clear above all three houses.
  let id = 1;
  listPal.forEach((pal, idx) => {
    const col = idx % cols, row = Math.floor(idx / cols);
    const gx = 2 + col * 8, gy = 3 + row * 5;
    for (let dx = 0; dx < 5; dx++) road[(gy + 2) * N + (gx + dx)] = 1;
    const cardIds: number[] = [];
    for (const [step, lv] of [[0, 1], [2, 2], [4, 3]] as const) {
      const h = placeBuilding({
        id: id++, type: BT.HOUSE, variant: pal.index,
        x: gx + step, y: gy + 1, size: 1, level: lv, targetMax: 3, facing: 0, stage: 0,
      });
      cardIds.push(h.id);
      if (idx === 0 && lv === 3) state.selectedId = h.id;
    }
    labels.push({
      x: gx + 2.5, y: gy + 1.5, z: 0,
      cardIds,
      text: `#${pal.index} ${pal.name}`,
      sub: pal.group === 'classic' ? 'Classic starter -> L2 -> L3' : 'Expanded L1 -> L2 -> L3',
      accent: pal.group === 'classic' ? '#9bd679' : '#7cc4f5',
    });
  });

  syncDriverMap();
  setNews('12 Architectural Lineages', 'Each card shows Level 1 (Cottage) -> Level 2 (Family Home) -> Level 3 (Townhouses) left to right.');
}

function buildRotationsMatrix(): void {
  resetGrid(18);
  const vc = state.rotVariant;
  const pal = housePalette(vc);

  // Four-way street cross in the center and four directional rows showing S, E, N, W facings.
  const dirs: readonly { name: string; roadSide: number; facing: number; rx: number; ry: number; hx: number; hy: number; stepX: number; stepY: number }[] = [
    { name: 'Faces South (+y)', roadSide: 2, facing: 0, rx: 3, ry: 5, hx: 3, hy: 4, stepX: 2, stepY: 0 },
    { name: 'Faces North (-y)', roadSide: 0, facing: 2, rx: 3, ry: 9, hx: 3, hy: 10, stepX: 2, stepY: 0 },
    { name: 'Faces East (+x)', roadSide: 1, facing: 3, rx: 12, ry: 4, hx: 11, hy: 4, stepX: 0, stepY: 2 },
    { name: 'Faces West (-x)', roadSide: 3, facing: 1, rx: 14, ry: 4, hx: 15, hy: 4, stepX: 0, stepY: 2 },
  ];

  let id = 1;
  for (const d of dirs) {
    for (let k = 0; k < 5; k++) {
      const tx = d.rx + (d.stepX ? k : 0), ty = d.ry + (d.stepY ? k : 0);
      road[ty * N + tx] = 1;
    }
    for (const [i, lv] of [[0, 1], [1, 2], [2, 3]] as const) {
      const x = d.hx + d.stepX * i, y = d.hy + d.stepY * i;
      const h = placeBuilding({
        id: id++, type: BT.HOUSE, variant: vc, x, y, size: 1,
        level: lv, targetMax: 3, facing: d.facing, stage: i,
      });
      if (d.facing === 0 && lv === 3) state.selectedId = h.id;
    }
    labels.push({
      x: d.hx + d.stepX * 1 + 0.5,
      y: d.hy + d.stepY * 1 + 0.5,
      z: 1.55,
      text: d.name,
      sub: 'L1 · L2 · L3',
    });
  }

  syncDriverMap();
  setNews(`4-Way Orientation (#${vc} ${pal.name})`, 'All four street facings (S, N, E, W) across Levels 1, 2 and 3. Press Q or E to rotate camera too.');
}

// ---- Growth Wave Logic (Preview Stand-In) -----------------------------------------

function advanceGrowthWave(): void {
  if (state.mode !== 'town') return;

  if (state.preset === 'example') {
    const west = buildings.find((b) => b.type === BT.HOUSE && b.x === 4)!;
    const east = buildings.find((b) => b.type === BT.HOUSE && b.x === 14)!;
    if (west.level === 1) {
      west.level = 2; west.born = state.clock; dustOver(west.x, west.y, 1, 9);
      state.selectedId = west.id;
      setNews('June close', 'West House reached Level 2 (Family Home, 9 residents). East House is still waiting for a nearby Shop.');
    } else if (!state.eastShopOpen) {
      openEastShop();
    } else if (east.level === 1) {
      east.level = 2; east.born = state.clock; dustOver(east.x, east.y, 1, 9);
      state.selectedId = east.id;
      setNews('December close', 'Six good months after East Shop opened, East House reached Level 2! Next wave adds Police & Fire for Level 3.');
    } else if (!state.eastServicesOpen) {
      state.eastServicesOpen = true;
      placeBuilding({ id: buildings.length + 20, type: BT.POLICE, variant: 0, x: 7, y: 8, size: 2, level: 1, targetMax: 1, born: state.clock });
      placeBuilding({ id: buildings.length + 21, type: BT.FIRE, variant: 0, x: 11, y: 8, size: 2, level: 1, targetMax: 1, born: state.clock });
      dustOver(7, 8, 2, 12); dustOver(11, 8, 2, 12);
      setNews('Services built', 'Police and Fire Stations now cover the street. Click "Grow next wave" for Level 3 Townhouses.');
    } else if (west.level < 3 || east.level < 3) {
      west.level = 3; west.born = state.clock; dustOver(west.x, west.y, 1, 11);
      east.level = 3; east.born = state.clock; dustOver(east.x, east.y, 1, 11);
      setNews('12 good months later', 'Both West and East Houses reached Level 3 (Townhouses, 12 residents, $3/resident tax)!');
    } else {
      setNews('Complete', 'Both example Houses are at Level 3. Click "Reset to L1" to replay.');
    }
    syncDriverMap();
    updateHudAndInspector();
    syncControls();
    return;
  }

  // Upgrade up to 7 qualifying houses per wave so growth ripples visibly across blocks.
  const candidates = buildings.filter((b) => b.type === BT.HOUSE && b.level < ( state.preset === 'wave' ? b.targetMax : 3 ));
  if (!candidates.length) {
    const extra = buildings.filter((b) => b.type === BT.HOUSE && b.level < 3);
    if (!extra.length) {
      setNews('Fully developed', 'Every House in the neighborhood has reached Level 3! Click "Reset to L1" to watch again.');
      state.autoGrow = false;
      syncControls();
      return;
    }
    candidates.push(...extra);
  }
  candidates.sort((a, b) => (a.level - b.level) || (Math.hypot(a.x - 12, a.y - 10) - Math.hypot(b.x - 12, b.y - 10)));
  const batch = candidates.slice(0, 7);
  for (const h of batch) {
    h.level = (h.level === 1 ? 2 : 3) as HouseArtLevel;
    h.born = state.clock;
    dustOver(h.x, h.y, 1, 8);
  }
  state.waveStep++;
  syncDriverMap();
  const reached3 = batch.some((h) => h.level === 3);
  setNews(
    `Wave ${state.waveStep}`,
    reached3
      ? `${batch.length} homes leveled up, including new Level 3 Townhouses near the park and stations.`
      : `${batch.length} starter Cottages near Shops grew into two-story Level 2 Family Homes.`,
  );
  updateHudAndInspector();
}

function resetHousesToLevel1(): void {
  if (state.mode !== 'town') return;
  if (state.preset === 'example') {
    buildNeighborhood('example');
    centerForMode();
    updateHudAndInspector();
    syncControls();
    return;
  }
  state.waveStep = 0;
  for (const b of buildings) {
    if (b.type === BT.HOUSE) {
      b.level = 1;
      b.born = state.clock;
    }
  }
  syncDriverMap();
  setNews('Reset', 'All neighborhood Houses reset to Level 1 (Cottages).');
  updateHudAndInspector();
}

// ---- Projection, Picking & Selection Geometry (matching render.js) ----------------

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}

function view(): View & { T: number } {
  const T = state.zoom;
  const ox = Math.round((W / 2 - state.camU * T) * dpr) / dpr;
  const oy = Math.round((H / 2 - state.camV * T) * dpr) / dpr;
  return { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox, oy };
}

function centerOn(x: number, y: number): void {
  const a = rotX(state.rot, N, x, y), b = rotY(state.rot, N, x, y);
  state.camU = (a - b) / 2;
  state.camV = (a + b) / 4 - LAND_Z * ZK;
}

function centerPoint(): [number, number] {
  const v = view();
  const d = 2 * (W / 2 - v.ox) / v.T, s = 4 * (H / 2 - v.oy + LAND_Z * v.zk) / v.T;
  const a = (s + d) / 2, b = (s - d) / 2;
  return [unrotX(state.rot, N, a, b), unrotY(state.rot, N, a, b)];
}

function turnCamera(step: number): void {
  const [x, y] = centerPoint();
  state.rot = (state.rot + step + 4) & 3;
  centerOn(x, y);
  updateHudAndInspector();
}

function centerForMode(): void {
  if (state.mode === 'town') {
    if (state.preset === 'example') centerOn(9.8, 9.8);
    else centerOn(11.8, 10.6);
  } else if (state.mode === 'lineages') {
    const count = HOUSE_PALETTES.filter((p) => state.lineageFilter === 'all' ? true : p.group === state.lineageFilter).length;
    const rows = Math.ceil(count / 2);
    centerOn(9.0, 2.5 + rows * 2.5);
  } else {
    centerOn(9.5, 7.5);
  }
}

function lookOf(b: PreviewBuilding): number {
  if (b.type === BT.HOUSE) {
    if (state.mode === 'town') {
      houseDriver.configure({
        variantCount: state.variantPool,
        faceRoads: state.faceRoad,
        varyWindows: state.varyWindows,
      });
      const site = buildingMap.get(b.id);
      if (site) return houseDriver.look(site, state.clock);
    }
    return houseLookFor(b, {
      facing: state.mode === 'rotations' ? b.facing : (state.faceRoad ? b.facing : 0),
      stage: state.varyWindows ? b.stage : 0,
      variantCount: state.mode === 'lineages' ? HOUSE_VARIANTS : state.variantPool,
    });
  }
  return buildingLook(b);
}

function P(v: View, a: number, b: number, z: number): [number, number] {
  return [v.ox + (a - b) * v.hw, v.oy + (a + b) * v.hq - z * v.zk];
}

function viewBoxesOf(b: PreviewBuilding, rot: number): number[][] {
  return b.type === BT.HOUSE
    ? houseViewBoxes(lookOf(b), rot)
    : (buildingViewBoxes(buildingLook(b), rot) as number[][]);
}

// Exact screen-space convex hull silhouette from render.js.
function silhouette(b: PreviewBuilding, v: View): number[][] {
  const va = rotRectX(state.rot, N, b.x, b.y, b.size);
  const vb = rotRectY(state.rot, N, b.x, b.y, b.size);
  let boxes = viewBoxesOf(b, state.rot);
  if (!boxes.length) boxes = [[0, 0, b.size, b.size, 0.15]];
  const pts: [number, number][] = [];
  for (const [a0, b0, a1, b1, h] of boxes) {
    for (const [ca, cb] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]] as const) {
      pts.push(P(v, va + ca, vb + cb, LAND_Z));
      pts.push(P(v, va + ca, vb + cb, LAND_Z + h));
    }
  }
  return convexHull(pts) as number[][];
}

function depthAt(b: PreviewBuilding, u: number): number {
  const s = b.size;
  const va = rotRectX(state.rot, N, b.x, b.y, s);
  const vb = rotRectY(state.rot, N, b.x, b.y, s);
  const k0 = Math.floor(u);
  let d = -1;
  for (let k = k0; k <= k0 + 1; k++) {
    if (k >= u + 1) continue;
    const a = Math.min(va + s - 1, vb + s - 1 + k);
    if (a >= va && a - k >= vb && 2 * a - k > d) d = 2 * a - k;
  }
  return d;
}

function pickBuilding(sx: number, sy: number): PreviewBuilding | null {
  const v = view();
  const u = (sx - v.ox) / v.hw;
  let best: PreviewBuilding | null = null, bestDepth = -Infinity;
  for (const b of buildings) {
    const depth = depthAt(b, u);
    if (depth <= bestDepth) continue;
    if (pointInPoly(sx, sy, silhouette(b, v))) {
      best = b;
      bestDepth = depth;
    }
  }
  return best;
}

// ---- Rendering --------------------------------------------------------------------

let mix = 0;
function tint(hex: string, f = 1): string {
  let c = hexRgb(hex) as number[];
  if (f !== 1) c = scaleRgb(c, f);
  if (mix > 0) c = mixRgb(c, NIGHT_RGB, mix);
  return rgbCss(c);
}

function setIso(v: View, z: number): void {
  ctx.setTransform(v.hw * dpr, v.hq * dpr, -v.hw * dpr, v.hq * dpr, v.ox * dpr, (v.oy - z * v.zk) * dpr);
}
function setScreen(): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function growth(age: number): number {
  if (age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

function drawSky(night: number): void {
  setScreen();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, rgbCss(mixRgb(hexRgb(SKY_DAY[0]), hexRgb(SKY_NIGHT[0]), night)));
  grad.addColorStop(1, rgbCss(mixRgb(hexRgb(SKY_DAY[1]), hexRgb(SKY_NIGHT[1]), night)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  if (night > 0.3) {
    const a = (night - 0.3) / 0.7;
    ctx.fillStyle = '#ffffff';
    for (const [sx, sy, ph, s] of stars) {
      ctx.globalAlpha = a * (0.45 + 0.35 * Math.sin(state.clock * 1.7 + ph));
      ctx.fillRect(sx * W, sy * H, s * 1.3, s * 1.3);
    }
    ctx.globalAlpha = 1;
  }
}

function roadShape(p: Path2D, a: number, b: number, vm: number, half: number): void {
  for (let d = 0; d < 4; d++) {
    if (!(vm & (1 << d))) continue;
    const dx = DIRS[d][0], dy = DIRS[d][1], px = -dy * half, py = dx * half;
    const q = [
      a + 0.5 + px, b + 0.5 + py,
      a + 0.5 + dx * 0.5 + px, b + 0.5 + dy * 0.5 + py,
      a + 0.5 + dx * 0.5 - px, b + 0.5 + dy * 0.5 - py,
      a + 0.5 - px, b + 0.5 - py,
    ];
    const area = (q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3])
      + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7]);
    if (area >= 0) { p.moveTo(q[0], q[1]); p.lineTo(q[2], q[3]); p.lineTo(q[4], q[5]); p.lineTo(q[6], q[7]); }
    else { p.moveTo(q[6], q[7]); p.lineTo(q[4], q[5]); p.lineTo(q[2], q[3]); p.lineTo(q[0], q[1]); }
    p.closePath();
  }
  if (vm !== 5 && vm !== 10) {
    p.moveTo(a + 0.5 + half, b + 0.5);
    p.arc(a + 0.5, b + 0.5, half, 0, Math.PI * 2);
  }
}

function dashes(p: Path2D, x0: number, y0: number, x1: number, y1: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1e-6) return;
  const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  for (let s = 0; s < len; s += 0.25) {
    const e = Math.min(len, s + 0.125);
    p.moveTo(x0 + ux * s, y0 + uy * s);
    p.lineTo(x0 + ux * e, y0 + uy * e);
  }
}

function drawGround(v: View & { T: number }, night: number): void {
  const r = state.rot;
  setScreen();
  const base = LAND_Z - 0.55;
  const L = [P(v, 0, N, LAND_Z), P(v, N, N, LAND_Z), P(v, N, N, base), P(v, 0, N, base)];
  const R = [P(v, N, 0, LAND_Z), P(v, N, N, LAND_Z), P(v, N, N, base), P(v, N, 0, base)];
  for (const [pts, hex, f] of [[L, SOIL[0], FACE_LEFT], [R, SOIL[1], FACE_RIGHT]] as const) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath();
    ctx.fillStyle = tint(hex, f);
    ctx.fill();
  }

  // Water tiles at WATER_Z first, then land tiles at LAND_Z.
  const waterPath = new Path2D(), ripplePath = new Path2D();
  let hasWater = false;
  for (let b = 0; b < N; b++) {
    for (let a = 0; a < N; a++) {
      const x = unrotRectX(r, N, a, b, 1), y = unrotRectY(r, N, a, b, 1);
      if (terrain[y * N + x] !== TERRAIN.WATER) continue;
      hasWater = true;
      waterPath.rect(a - 0.01, b - 0.01, 1.02, 1.02);
      const wave = 0.25 + 0.5 * ((Math.sin(state.clock * 1.4 + x * 0.9 + y * 0.5) + 1) / 2);
      ripplePath.moveTo(a + 0.2, b + wave);
      ripplePath.lineTo(a + 0.65, b + wave);
    }
  }
  if (hasWater) {
    setIso(v, WATER_Z);
    ctx.fillStyle = tint(WATER);
    ctx.fill(waterPath);
    ctx.strokeStyle = 'rgba(220,245,255,0.22)';
    ctx.lineWidth = 0.03;
    ctx.stroke(ripplePath);
  }

  setIso(v, LAND_Z);
  const grass0 = new Path2D(), grass1 = new Path2D(), sand = new Path2D(), speck = new Path2D();
  for (let b = 0; b < N; b++) {
    for (let a = 0; a < N; a++) {
      const x = unrotRectX(r, N, a, b, 1), y = unrotRectY(r, N, a, b, 1), k = y * N + x;
      const t = terrain[k];
      if (t === TERRAIN.WATER) continue;
      if (t === TERRAIN.SAND) sand.rect(a - 0.006, b - 0.006, 1.012, 1.012);
      else if (((x >> 2) + (y >> 2)) % 2 === 0) grass0.rect(a - 0.006, b - 0.006, 1.012, 1.012);
      else grass1.rect(a - 0.006, b - 0.006, 1.012, 1.012);

      for (let s = 0; s < 3; s++) {
        const h = hash01(k, s, 5);
        speck.rect(a + 0.08 + h * 0.84, b + 0.08 + ((h * 91.3) % 0.84), 0.035, 0.035);
      }
    }
  }
  ctx.fillStyle = tint(GRASS[0]); ctx.fill(grass0);
  ctx.fillStyle = tint(GRASS[1]); ctx.fill(grass1);
  ctx.fillStyle = tint(SAND); ctx.fill(sand);
  if (v.T >= 30) {
    ctx.fillStyle = 'rgba(40,90,30,0.15)';
    ctx.fill(speck);
  }

  // Subtle tile grid at close zooms, matching render.js.
  if (v.T >= 36) {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      ctx.moveTo(0, i); ctx.lineTo(N, i);
      ctx.moveTo(i, 0); ctx.lineTo(i, N);
    }
    ctx.lineWidth = 1.8 / v.T;
    ctx.strokeStyle = 'rgba(20,40,20,0.1)';
    ctx.stroke();
  }

  // Roads and canal bridges.
  const deck = new Path2D(), kerb = new Path2D(), asphalt = new Path2D(), dash = new Path2D(), zebra = new Path2D(), rails = new Path2D();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!isRoad(x, y)) continue;
      let m = 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        if (isRoad(nx, ny)) m |= 1 << d;
      }
      if (m === 0) m = 10; // isolated horizontal strip
      let vm = 0;
      for (let d = 0; d < 4; d++) if (m & (1 << d)) vm |= 1 << ((d + r) & 3);
      const a = rotRectX(r, N, x, y, 1), b = rotRectY(r, N, x, y, 1);
      if (terrain[y * N + x] === TERRAIN.WATER) {
        roadShape(deck, a, b, vm, 0.45);
        if (vm === 5 || vm === 1 || vm === 4) {
          rails.moveTo(a + 0.08, b); rails.lineTo(a + 0.08, b + 1);
          rails.moveTo(a + 0.92, b); rails.lineTo(a + 0.92, b + 1);
        } else if (vm === 10 || vm === 2 || vm === 8) {
          rails.moveTo(a, b + 0.08); rails.lineTo(a + 1, b + 0.08);
          rails.moveTo(a, b + 0.92); rails.lineTo(a + 1, b + 0.92);
        }
      }
      roadShape(kerb, a, b, vm, 0.42);
      roadShape(asphalt, a, b, vm, 0.32);
      const cnt = (vm & 1) + ((vm >> 1) & 1) + ((vm >> 2) & 1) + ((vm >> 3) & 1);
      if (cnt <= 2) {
        if (vm === 5) dashes(dash, a + 0.5, b, a + 0.5, b + 1);
        else if (vm === 10) dashes(dash, a, b + 0.5, a + 1, b + 0.5);
        else for (let d = 0; d < 4; d++) if (vm & (1 << d)) dashes(dash, a + 0.5 + DIRS[d][0] * 0.5, b + 0.5 + DIRS[d][1] * 0.5, a + 0.5, b + 0.5);
      } else {
        for (let d = 0; d < 4; d++) {
          if (!(vm & (1 << d))) continue;
          const dx = DIRS[d][0], dy = DIRS[d][1], px = -dy, py = dx;
          for (let t = -2.5; t <= 2.5; t++) {
            const o = t * 0.075;
            zebra.moveTo(a + 0.5 + dx * 0.33 + px * o, b + 0.5 + dy * 0.33 + py * o);
            zebra.lineTo(a + 0.5 + dx * 0.46 + px * o, b + 0.5 + dy * 0.46 + py * o);
          }
        }
      }
    }
  }
  ctx.fillStyle = tint('#6f6a63'); ctx.fill(deck);
  ctx.fillStyle = tint('#d4cfc5'); ctx.fill(kerb);
  ctx.fillStyle = tint('#596069'); ctx.fill(asphalt);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.035; ctx.strokeStyle = tint('#f3e7bf'); ctx.stroke(dash);
  ctx.lineWidth = 0.045; ctx.strokeStyle = tint('#eeeeea'); ctx.stroke(zebra);
  ctx.lineWidth = 0.042; ctx.strokeStyle = tint('#efe9dd'); ctx.stroke(rails);
  ctx.lineCap = 'round';

  // Ground building shadows (using houseShadowShapes for Houses).
  if (night < 0.97 || state.showGeom) {
    const shadow = new Path2D();
    for (const bl of buildings) {
      const va = rotRectX(r, N, bl.x, bl.y, bl.size), vb = rotRectY(r, N, bl.x, bl.y, bl.size);
      const shapes = bl.type === BT.HOUSE
        ? houseShadowShapes(lookOf(bl), r)
        : (buildingShadowShapes(buildingLook(bl), r) as number[][][]);
      for (const hull of shapes) {
        shadow.moveTo(va + hull[0][0], vb + hull[0][1]);
        for (let k = 1; k < hull.length; k++) shadow.lineTo(va + hull[k][0], vb + hull[k][1]);
        shadow.closePath();
      }
    }
    if (night < 0.97) {
      ctx.fillStyle = `rgba(22,34,48,${(0.2 * (1 - night)).toFixed(3)})`;
      ctx.fill(shadow);
    }
    if (state.showGeom) {
      ctx.lineWidth = 1.5 / v.T;
      ctx.strokeStyle = 'rgba(90, 200, 255, 0.7)';
      ctx.stroke(shadow);
    }
  }
  setScreen();
}

function emitBuilding(bl: PreviewBuilding, a: number, b: number, d: number): void {
  const key = viewKey(lookOf(bl), state.rot);
  const scaleY = growth(state.clock - bl.born);
  const light = bl.type === BT.PARK ? LIGHT_DARK : LIGHT_LIT;
  if (bl.size === 1) {
    list.sprite(key, light, a, b, LAND_Z, d, 1, scaleY);
    return;
  }
  const center = a - b, back = a + b + 2 * (bl.size - 1) - d;
  if (back === 0) {
    list.slice(key, light, a, b, LAND_Z, d, scaleY, center - 1, center, 0);
  } else {
    const left = center - 1 - back, right = center + back, outer = back === bl.size - 1;
    list.slice(key, light, a, b, LAND_Z, d, scaleY, left, left, outer ? LEFT_EDGE : 0);
    list.slice(key, light, a, b, LAND_Z, d, scaleY, right, right, outer ? RIGHT_EDGE : 0);
  }
}

function emitScene(night: number): void {
  const r = state.rot;
  const wideRows: PreviewBuilding[][] = Array.from({ length: 2 * N }, () => []);
  const movers: { a: number; b: number; z: number; key: number; alpha: number }[][] = Array.from({ length: 2 * N }, () => []);
  const dusts: Puff[][] = Array.from({ length: 2 * N }, () => []);

  list.clear();
  if (night > 0.05) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (!isRoad(x, y) || (x * 7 + y * 13) % 3 !== 0) continue;
        list.effect(GLOW, rotRectX(r, N, x, y, 1) + 0.5, rotRectY(r, N, x, y, 1) + 0.5, LAND_Z, -1, Math.min(1, night) * 0.55, 0.475);
      }
    }
  }

  for (const bl of buildings) {
    if (bl.size < 2) continue;
    const a = rotRectX(r, N, bl.x, bl.y, bl.size), b = rotRectY(r, N, bl.x, bl.y, bl.size);
    for (let d = a + b + bl.size - 1; d <= a + b + 2 * (bl.size - 1); d++) wideRows[d].push(bl);
  }

  for (const c of cars) {
    const x = c.x0 + (c.x1 - c.x0) * c.t, y = c.y0 + (c.y1 - c.y0) * c.t;
    const len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0);
    const tx = (c.x1 - c.x0) / len, ty = (c.y1 - c.y0) / len;
    const alpha = clamp(Math.min(c.t, 1 - c.t) * len / 0.7, 0, 1);
    const a = rotX(r, N, x - ty * 0.15, y + tx * 0.15), b = rotY(r, N, x - ty * 0.15, y + tx * 0.15);
    const d = Math.floor(a) + Math.floor(b);
    if (d >= 0 && d < 2 * N) movers[d].push({ a, b, z: LAND_Z, key: viewKey(vehicleLook('car', c.color, false, c.dir), r), alpha });
  }

  for (const p of puffs) {
    const a = rotX(r, N, p.x, p.y), b = rotY(r, N, p.x, p.y), d = Math.floor(a) + Math.floor(b);
    if (d >= 0 && d < 2 * N) dusts[d].push(p);
  }

  const byId = new Map(buildings.map((b) => [b.id, b]));
  for (let d = 0; d <= 2 * N - 2; d++) {
    for (let a = Math.max(0, d - N + 1); a <= Math.min(N - 1, d); a++) {
      const b = d - a, x = unrotRectX(r, N, a, b, 1), y = unrotRectY(r, N, a, b, 1), k = y * N + x;
      const id = bld[k];
      if (id) {
        const bl = byId.get(id);
        if (bl && bl.size === 1) emitBuilding(bl, a, b, d);
      }
      if (deco[k]) list.sprite(viewKey(decoLook(deco[k]), 0), LIGHT_DARK, a, b, LAND_Z, d, 1);
    }
    for (const bl of wideRows[d]) {
      emitBuilding(bl, rotRectX(r, N, bl.x, bl.y, bl.size), rotRectY(r, N, bl.x, bl.y, bl.size), d);
    }
    for (const m of movers[d]) list.sprite(m.key, LIGHT_DARK, m.a - 0.5, m.b - 0.5, m.z, d, m.alpha);
    for (const p of dusts[d]) list.effect(DUST, rotX(r, N, p.x, p.y), rotY(r, N, p.x, p.y), p.z, d, p.a, p.r);
  }
}

function drawMassingWireframes(v: View): void {
  setScreen();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  for (const b of buildings) {
    if (b.type !== BT.HOUSE) continue;
    const va = rotRectX(state.rot, N, b.x, b.y, b.size), vb = rotRectY(state.rot, N, b.x, b.y, b.size);
    for (const [a0, b0, a1, b1, h] of houseViewBoxes(lookOf(b), state.rot)) {
      const bot = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([ca, cb]) => P(v, va + ca, vb + cb, LAND_Z));
      const top = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([ca, cb]) => P(v, va + ca, vb + cb, LAND_Z + h));
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const n = (i + 1) & 3;
        ctx.moveTo(bot[i][0], bot[i][1]); ctx.lineTo(bot[n][0], bot[n][1]);
        ctx.moveTo(top[i][0], top[i][1]); ctx.lineTo(top[n][0], top[n][1]);
        ctx.moveTo(bot[i][0], bot[i][1]); ctx.lineTo(top[i][0], top[i][1]);
      }
      ctx.stroke();
    }
  }
}

function drawSelection(v: View): void {
  const b = buildings.find((q) => q.id === state.selectedId);
  if (!b) return;
  setScreen();
  const hull = silhouette(b, v);
  if (hull.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(hull[0][0], hull[0][1]);
  for (let i = 1; i < hull.length; i++) ctx.lineTo(hull[i][0], hull[i][1]);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,214,80,0.14)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,214,80,0.95)';
  ctx.stroke();
}

function drawLabels(v: View & { T: number }): void {
  setScreen();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // In Lineages mode, place L1/L2/L3 badges cleanly below each house's screen silhouette.
  if (state.mode === 'lineages' && v.T >= 32) {
    ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
    for (const b of buildings) {
      if (b.type !== BT.HOUSE) continue;
      const hull = silhouette(b, v);
      const sx = (Math.min(...hull.map((q) => q[0])) + Math.max(...hull.map((q) => q[0]))) / 2;
      const sy = Math.max(...hull.map((q) => q[1])) + 12;
      ctx.fillStyle = 'rgba(15, 23, 34, 0.78)';
      ctx.beginPath();
      ctx.roundRect(sx - 16, sy - 8, 32, 16, 6);
      ctx.fill();
      ctx.fillStyle = b.level === 3 ? '#ffd650' : b.level === 2 ? '#7cc4f5' : '#b7e89b';
      ctx.fillText(`L${b.level}`, sx, sy + 0.5);
    }
  }

  for (const l of labels) {
    let sx: number, sy: number;
    if (l.cardIds && l.cardIds.length) {
      // Position card header strictly above the highest roof peak of the card's three houses
      // so it never overlaps Level 1, Level 2 or Level 3 in any camera rotation.
      let minX = Infinity, maxX = -Infinity, minY = Infinity;
      for (const id of l.cardIds) {
        const hb = buildings.find((q) => q.id === id);
        if (!hb) continue;
        for (const [hx, hy] of silhouette(hb, v)) {
          if (hx < minX) minX = hx;
          if (hx > maxX) maxX = hx;
          if (hy < minY) minY = hy;
        }
      }
      sx = (minX + maxX) / 2;
      sy = minY - 22;
    } else {
      const a = rotX(state.rot, N, l.x, l.y), b = rotY(state.rot, N, l.x, l.y);
      [sx, sy] = P(v, a, b, LAND_Z + l.z);
    }
    if (sx < -120 || sx > W + 120 || sy < -60 || sy > H + 60) continue;
    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    const w1 = ctx.measureText(l.text).width;
    ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
    const w2 = l.sub ? ctx.measureText(l.sub).width : 0;
    const bw = Math.max(w1, w2) + 18, bh = l.sub ? 34 : 22;
    ctx.fillStyle = 'rgba(17, 25, 36, 0.84)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(sx - bw / 2, sy - bh / 2, bw, bh, 8);
    ctx.fill();
    ctx.stroke();
    ctx.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = l.accent || '#eef3f7';
    ctx.fillText(l.text, sx, l.sub ? sy - 6 : sy + 0.5);
    if (l.sub) {
      ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = '#a8bac9';
      ctx.fillText(l.sub, sx, sy + 9);
    }
  }
}

function render(): void {
  const v = view(), night = state.night;
  mix = Math.round(NIGHT_MIX * night * 64) / 64;
  drawSky(night);
  drawGround(v, night);
  emitScene(night);
  const bucket = pickBucket(v.T * dpr);
  setScreen();
  backend.begin(backCtx, sprites, v, W, H, bucket, v.T / bucket, night, dpr);
  backend.flush(list);
  if (state.showGeom) drawMassingWireframes(v);
  drawSelection(v);

  // Exact dusk warm wash from render.js.
  const dusk = Math.sin(Math.PI * clamp(night, 0, 1));
  if (dusk > 0.02) {
    setScreen();
    ctx.fillStyle = `rgba(255,140,70,${(0.12 * dusk).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawLabels(v);
}

// ---- HUD, Inspector & Controls ----------------------------------------------------

function updateHudAndInspector(): void {
  let c1 = 0, c2 = 0, c3 = 0, pop = 0, tax = 0;
  for (const b of buildings) {
    if (b.type === BT.HOUSE) {
      const info = HOUSE_LEVEL_INFO[b.level];
      if (b.level === 1) c1++; else if (b.level === 2) c2++; else c3++;
      pop += info.capacity;
      tax += info.capacity * info.taxPerResident;
    } else if (b.type === BT.APARTMENT) {
      pop += BUILDINGS[BT.APARTMENT].residents;
      tax += BUILDINGS[BT.APARTMENT].residents * 2;
    }
  }
  document.getElementById('cL1')!.textContent = String(c1);
  document.getElementById('cL2')!.textContent = String(c2);
  document.getElementById('cL3')!.textContent = String(c3);
  document.getElementById('cPop')!.textContent = pop.toLocaleString('en-US');
  document.getElementById('cTax')!.textContent = fmtMoney(tax);

  const sel = buildings.find((b) => b.id === state.selectedId);
  const iconEl = document.getElementById('inspIcon') as HTMLCanvasElement;
  const g = iconEl.getContext('2d')!;
  g.clearRect(0, 0, iconEl.width, iconEl.height);

  const lvlRow = document.getElementById('inspLevelRow')!;
  const varRow = document.getElementById('inspVarRow')!;
  const kv = document.getElementById('inspKv')!;

  if (!sel) {
    document.getElementById('inspTitle')!.textContent = 'Nothing selected';
    document.getElementById('inspSub')!.textContent = 'Click any building';
    document.getElementById('inspBadge')!.textContent = 'Select';
    document.getElementById('inspDesc')!.textContent = 'Click any House or neighboring building to inspect its level, silhouette and shared sprite key.';
    lvlRow.classList.add('hidden');
    varRow.classList.add('hidden');
    kv.innerHTML = '';
    return;
  }

  if (sel.type === BT.HOUSE) {
    const look = lookOf(sel), vc = lookVariant(look), lv = lookLevel(look) as HouseArtLevel;
    const pal = housePalette(vc), info = HOUSE_LEVEL_INFO[lv];
    const styleDesc = lv === 1 ? pal.level1Style : lv === 2 ? pal.level2Style : pal.level3Style;
    g.drawImage(houseIcon(iconEl.width, lv, vc), 0, 0, iconEl.width, iconEl.height);
    document.getElementById('inspTitle')!.textContent = sel.tag ? sel.tag.split(' (')[0] : 'House';
    document.getElementById('inspSub')!.textContent = `#${vc} ${pal.name} (${pal.group})`;
    document.getElementById('inspBadge')!.textContent = `Level ${lv} of 3 · ${info.name}`;
    document.getElementById('inspDesc')!.textContent = sel.tag || `${styleDesc}. ${info.summary}`;
    lvlRow.classList.remove('hidden');
    varRow.classList.remove('hidden');
    for (const btn of document.querySelectorAll<HTMLButtonElement>('#inspLevel button')) {
      btn.classList.toggle('on', Number(btn.dataset.v) === lv);
    }
    const facingNames = ['South (+y)', 'West (-x)', 'North (-y)', 'East (+x)'];
    const sKey = spriteKey(look, state.rot, state.night > 0.01 ? LIGHT_LIT : 0);
    kv.innerHTML = [
      ['Capacity', `${info.capacity} residents`],
      ['Monthly tax', `$${info.taxPerResident.toFixed(2)}/res (${fmtMoney(info.capacity * info.taxPerResident)})`],
      ['Tile & facing', `(${sel.x}, ${sel.y}) · ${facingNames[lookFacing(look)]}`],
      ['Night seed', `stage ${lookStage(look)}`],
      ['Shared look', `<span class="mono">0x${look.toString(16)}</span>`],
      ['Sprite key', `<span class="mono">0x${sKey.toString(16)}</span>`],
    ].map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('');
  } else {
    const def = BUILDINGS[sel.type];
    g.drawImage(buildingIcon(sel.type, iconEl.width), 0, 0, iconEl.width, iconEl.height);
    document.getElementById('inspTitle')!.textContent = def.name;
    document.getElementById('inspSub')!.textContent = `${def.size}x${def.size} context building`;
    document.getElementById('inspBadge')!.textContent = 'Reference scale';
    document.getElementById('inspDesc')!.textContent = sel.tag || 'Existing Tilebury building shown for scale, shadow and style comparison alongside the three House levels.';
    lvlRow.classList.add('hidden');
    varRow.classList.add('hidden');
    const look = buildingLook(sel);
    kv.innerHTML = [
      ['Footprint', `${def.size}x${def.size} tiles`],
      ['Catalog height', `${def.height} units`],
      ['Shared look', `<span class="mono">0x${look.toString(16)}</span>`],
    ].map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('');
  }
}

function syncControls(): void {
  const markSeg = (id: string, val: string) => {
    for (const b of document.querySelectorAll<HTMLButtonElement>(`#${id} button`)) {
      b.classList.toggle('on', b.dataset.v === val);
    }
  };
  markSeg('mode', state.mode);
  markSeg('preset', state.preset);
  markSeg('lineageFilter', state.lineageFilter);
  markSeg('pool', String(state.variantPool));
  const rolloutKey =
    state.variantPool === 6 && !state.faceRoad && !state.varyWindows ? '3.4'
    : state.variantPool === 12 && state.faceRoad && state.varyWindows ? '3.7'
    : '';
  markSeg('rollout', rolloutKey);

  document.getElementById('townControls')!.classList.toggle('hidden', state.mode !== 'town');
  document.getElementById('lineageControls')!.classList.toggle('hidden', state.mode !== 'lineages');
  document.getElementById('rotControls')!.classList.toggle('hidden', state.mode !== 'rotations');
  document.getElementById('eastShopRow')!.classList.toggle('hidden', !(state.mode === 'town' && state.preset === 'example' && !state.eastShopOpen));

  (document.getElementById('autoGrow') as HTMLInputElement).checked = state.autoGrow;
  (document.getElementById('faceRoad') as HTMLInputElement).checked = state.faceRoad;
  (document.getElementById('varyWin') as HTMLInputElement).checked = state.varyWindows;
  (document.getElementById('showGeom') as HTMLInputElement).checked = state.showGeom;
  (document.getElementById('rotVariant') as HTMLSelectElement).value = String(state.rotVariant);
  (document.getElementById('night') as HTMLInputElement).value = String(state.night);

  const todVal = Math.abs(state.night) < 0.05 ? '0' : Math.abs(state.night - 0.5) < 0.08 ? '0.5' : Math.abs(state.night - 1) < 0.05 ? '1' : '';
  markSeg('tod', todVal);
  document.getElementById('todLabel')!.textContent =
    state.night < 0.15 ? 'Daylight' : state.night < 0.8 ? `Dusk (${Math.round(state.night * 100)}%)` : 'Nighttime';

  const zSnap = [40, 80, 140].find((z) => Math.abs(state.targetZoom - z) < 3);
  markSeg('zoom', zSnap ? String(zSnap) : '');
  document.getElementById('zoomVal')!.textContent = `${Math.round(state.zoom)} px/tile`;
}

function rebuildCurrentMode(): void {
  if (state.mode === 'town') buildNeighborhood(state.preset);
  else if (state.mode === 'lineages') buildLineagesGallery();
  else buildRotationsMatrix();
  centerForMode();
  syncControls();
  updateHudAndInspector();
}

// ---- Input Wiring -----------------------------------------------------------------

const rotSelect = document.getElementById('rotVariant') as HTMLSelectElement;
for (const p of HOUSE_PALETTES) {
  const opt = document.createElement('option');
  opt.value = String(p.index);
  opt.textContent = `#${p.index} ${p.name} (${p.group})`;
  rotSelect.appendChild(opt);
}

document.getElementById('mode')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v as Mode | undefined;
  if (!v || v === state.mode) return;
  state.mode = v;
  state.autoGrow = false;
  if (v === 'lineages' && state.targetZoom < 56) state.targetZoom = state.zoom = 64;
  else if (v === 'rotations' && state.targetZoom < 56) state.targetZoom = state.zoom = 68;
  else if (v === 'town') state.targetZoom = state.zoom = 40;
  rebuildCurrentMode();
});

document.getElementById('preset')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v as Preset | undefined;
  if (!v) return;
  state.preset = v;
  state.autoGrow = v === 'wave';
  autoTimer = 1.6;
  buildNeighborhood(v);
  centerForMode();
  syncControls();
  updateHudAndInspector();
});

document.getElementById('lineageFilter')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v as LineageFilter | undefined;
  if (!v) return;
  state.lineageFilter = v;
  rebuildCurrentMode();
});

rotSelect.addEventListener('change', () => {
  state.rotVariant = Number(rotSelect.value);
  rebuildCurrentMode();
});

document.getElementById('rollout')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v;
  if (v === '3.4') {
    state.variantPool = HOUSE_ROLLOUT_3_4.variantCount;
    state.faceRoad = HOUSE_ROLLOUT_3_4.faceRoads;
    state.varyWindows = HOUSE_ROLLOUT_3_4.varyWindows;
  } else if (v === '3.7') {
    state.variantPool = HOUSE_ROLLOUT_3_7.variantCount;
    state.faceRoad = HOUSE_ROLLOUT_3_7.faceRoads;
    state.varyWindows = HOUSE_ROLLOUT_3_7.varyWindows;
  } else {
    return;
  }
  syncControls();
  updateHudAndInspector();
});

document.getElementById('pool')!.addEventListener('click', (e) => {
  const v = Number((e.target as HTMLElement).dataset.v);
  if (v !== 6 && v !== 12) return;
  state.variantPool = v;
  syncControls();
  updateHudAndInspector();
});

document.getElementById('stepGrow')!.addEventListener('click', () => advanceGrowthWave());
document.getElementById('resetGrow')!.addEventListener('click', () => resetHousesToLevel1());
document.getElementById('addEastShop')!.addEventListener('click', () => openEastShop());

document.getElementById('autoGrow')!.addEventListener('change', (e) => {
  state.autoGrow = (e.target as HTMLInputElement).checked;
  autoTimer = 1.2;
});

document.getElementById('night')!.addEventListener('input', (e) => {
  state.night = Number((e.target as HTMLInputElement).value);
  syncControls();
  updateHudAndInspector();
});

document.getElementById('tod')!.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).dataset.v;
  if (v === undefined) return;
  state.night = Number(v);
  syncControls();
  updateHudAndInspector();
});

document.getElementById('rotL')!.addEventListener('click', () => turnCamera(-1));
document.getElementById('rotR')!.addEventListener('click', () => turnCamera(1));

document.getElementById('zoom')!.addEventListener('click', (e) => {
  const v = Number((e.target as HTMLElement).dataset.v);
  if (!v) return;
  state.targetZoom = v;
  syncControls();
});

document.getElementById('faceRoad')!.addEventListener('change', (e) => {
  state.faceRoad = (e.target as HTMLInputElement).checked;
  updateHudAndInspector();
});

document.getElementById('varyWin')!.addEventListener('change', (e) => {
  state.varyWindows = (e.target as HTMLInputElement).checked;
  updateHudAndInspector();
});

document.getElementById('showGeom')!.addEventListener('change', (e) => {
  state.showGeom = (e.target as HTMLInputElement).checked;
});

const controlsEl = document.getElementById('controls')!;
const inspectorEl = document.getElementById('inspector')!;
document.getElementById('toggleControls')!.addEventListener('click', () => {
  controlsEl.classList.toggle('mhide');
  if (!controlsEl.classList.contains('mhide')) inspectorEl.classList.add('mhide');
});
document.getElementById('toggleInspector')!.addEventListener('click', () => {
  inspectorEl.classList.toggle('mhide');
  if (!inspectorEl.classList.contains('mhide')) controlsEl.classList.add('mhide');
});
document.getElementById('closeControls')!.addEventListener('click', () => controlsEl.classList.add('mhide'));
document.getElementById('closeInspector')!.addEventListener('click', () => inspectorEl.classList.add('mhide'));

document.getElementById('inspLevel')!.addEventListener('click', (e) => {
  const lv = Number((e.target as HTMLElement).dataset.v) as HouseArtLevel;
  if (lv !== 1 && lv !== 2 && lv !== 3) return;
  const sel = buildings.find((b) => b.id === state.selectedId && b.type === BT.HOUSE);
  if (!sel) return;
  sel.level = lv;
  sel.born = state.clock;
  syncDriverMap();
  dustOver(sel.x, sel.y, 1, 7);
  updateHudAndInspector();
});

function shiftSelectedVariant(delta: number): void {
  const sel = buildings.find((b) => b.id === state.selectedId && b.type === BT.HOUSE);
  if (!sel) return;
  const pool = state.variantPool;
  sel.variant = (((sel.variant + delta) % pool) + pool) % pool;
  sel.born = state.clock;
  syncDriverMap();
  updateHudAndInspector();
}
document.getElementById('prevVar')!.addEventListener('click', () => shiftSelectedVariant(-1));
document.getElementById('nextVar')!.addEventListener('click', () => shiftSelectedVariant(1));

// Pointer pan, two-finger pinch zoom, wheel zoom and click selection.
const pointers = new Map<number, { x: number; y: number }>();
let dragStart: { x: number; y: number; u: number; v: number; moved: boolean } | null = null;
let pinchStartDist = 0, pinchStartZoom = 40;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    dragStart = { x: e.clientX, y: e.clientY, u: state.camU, v: state.camV, moved: false };
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStartDist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    pinchStartZoom = state.targetZoom;
    if (dragStart) dragStart.moved = true;
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    state.targetZoom = clamp(pinchStartZoom * (dist / pinchStartDist), 24, 190);
    syncControls();
    return;
  }
  if (!dragStart) return;
  const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
  if (Math.hypot(dx, dy) > 4) dragStart.moved = true;
  if (dragStart.moved) {
    state.camU = dragStart.u - dx / state.zoom;
    state.camV = dragStart.v - dy / state.zoom;
  }
});
canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size === 0 && dragStart && !dragStart.moved) {
    const rect = canvas.getBoundingClientRect();
    const hit = pickBuilding(e.clientX - rect.left, e.clientY - rect.top);
    state.selectedId = hit ? hit.id : 0;
    if (window.innerWidth <= 900) {
      if (hit) {
        inspectorEl.classList.remove('mhide');
        controlsEl.classList.add('mhide');
      } else {
        inspectorEl.classList.add('mhide');
      }
    }
    updateHudAndInspector();
  }
  if (pointers.size === 0) dragStart = null;
});
canvas.addEventListener('pointercancel', (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size === 0) dragStart = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = Math.exp(-e.deltaY * 0.0014);
  state.targetZoom = clamp(state.targetZoom * factor, 24, 190);
  syncControls();
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (k === 'q') turnCamera(-1);
  else if (k === 'e') turnCamera(1);
  else if (k === 'arrowleft') { e.preventDefault(); state.camU -= 60 / state.zoom; }
  else if (k === 'arrowright') { e.preventDefault(); state.camU += 60 / state.zoom; }
  else if (k === 'arrowup') { e.preventDefault(); state.camV -= 60 / state.zoom; }
  else if (k === 'arrowdown') { e.preventDefault(); state.camV += 60 / state.zoom; }
  else if (k === 'g') {
    state.mode = state.mode === 'lineages' ? 'town' : 'lineages';
    state.targetZoom = state.zoom = state.mode === 'lineages' ? 64 : 40;
    rebuildCurrentMode();
  } else if (k === ' ' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    advanceGrowthWave();
  } else if (k === '1' || k === '2' || k === '3') {
    const sel = buildings.find((b) => b.id === state.selectedId && b.type === BT.HOUSE);
    if (sel) {
      sel.level = Number(k) as HouseArtLevel;
      sel.born = state.clock;
      syncDriverMap();
      dustOver(sel.x, sel.y, 1, 7);
      updateHudAndInspector();
    }
  } else if (k === '+' || k === '=') {
    state.targetZoom = clamp(state.targetZoom * 1.2, 24, 190);
    syncControls();
  } else if (k === '-') {
    state.targetZoom = clamp(state.targetZoom / 1.2, 24, 190);
    syncControls();
  }
});

window.addEventListener('resize', resize);

// ---- Headless Screenshot Hook (mirrors preview/farms/shot.ts) ---------------------

interface PreviewSetOpts {
  mode?: Mode;
  preset?: Preset;
  lineageFilter?: LineageFilter;
  rotVariant?: number;
  variantPool?: 6 | 12;
  rot?: number;
  zoom?: number;
  night?: number;
  faceRoad?: boolean;
  showGeom?: boolean;
  autoGrow?: boolean;
  center?: [number, number];
  selectTile?: [number, number];
  wave?: number;
}

(window as unknown as Record<string, unknown>).tileburyHousePreview = {
  set(o: PreviewSetOpts) {
    let rebuild = false;
    if (o.mode !== undefined && o.mode !== state.mode) { state.mode = o.mode; rebuild = true; }
    if (o.preset !== undefined && o.preset !== state.preset) { state.preset = o.preset; rebuild = true; }
    if (o.lineageFilter !== undefined && o.lineageFilter !== state.lineageFilter) { state.lineageFilter = o.lineageFilter; rebuild = true; }
    if (o.rotVariant !== undefined && o.rotVariant !== state.rotVariant) { state.rotVariant = o.rotVariant; rebuild = true; }
    if (o.variantPool !== undefined) state.variantPool = o.variantPool;
    if (o.faceRoad !== undefined) state.faceRoad = o.faceRoad;
    if (o.showGeom !== undefined) state.showGeom = o.showGeom;
    if (o.autoGrow !== undefined) state.autoGrow = o.autoGrow;
    if (o.night !== undefined) state.night = o.night;
    if (o.rot !== undefined) state.rot = o.rot & 3;
    if (rebuild) rebuildCurrentMode();
    if (o.rot !== undefined && !rebuild) centerForMode();
    if (o.wave !== undefined) {
      for (let i = 0; i < o.wave; i++) advanceGrowthWave();
      // Settle pop-in animations for crisp still captures.
      state.clock += 2;
      puffs.length = 0;
    }
    if (o.zoom !== undefined) state.zoom = state.targetZoom = o.zoom;
    if (o.center !== undefined) centerOn(o.center[0], o.center[1]);
    if (o.selectTile !== undefined) {
      const [sx, sy] = o.selectTile;
      const found = buildings.find((b) => sx >= b.x && sx < b.x + b.size && sy >= b.y && sy < b.y + b.size);
      state.selectedId = found ? found.id : 0;
    }
    syncControls();
    updateHudAndInspector();
    render();
  },
  counts() {
    return {
      buildings: buildings.length,
      houses: buildings.filter((b) => b.type === BT.HOUSE).length,
    };
  },
};

// ---- Main Loop --------------------------------------------------------------------

resize();
rebuildCurrentMode();

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.clock += dt;

  if (Math.abs(state.zoom - state.targetZoom) > 0.05) {
    state.zoom += (state.targetZoom - state.zoom) * Math.min(1, dt * 10);
    document.getElementById('zoomVal')!.textContent = `${Math.round(state.zoom)} px/tile`;
  } else {
    state.zoom = state.targetZoom;
  }

  if (state.autoGrow && state.mode === 'town') {
    autoTimer -= dt;
    if (autoTimer <= 0) {
      autoTimer = 2.0;
      advanceGrowthWave();
    }
  }

  for (const c of cars) {
    c.t += (dt * c.speed) / Math.hypot(c.x1 - c.x0, c.y1 - c.y0);
    if (c.t > 1) c.t -= 1;
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.life -= dt;
    if (p.life <= 0) { puffs.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= 0.9; p.vy *= 0.9; p.vz -= 1.15 * dt;
    if (p.z < LAND_Z + 0.04) { p.z = LAND_Z + 0.04; p.vz = 0; }
    p.r += 0.22 * dt;
    p.a = 0.68 * Math.min(1, (p.life / p.max) * 1.6);
  }

  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
