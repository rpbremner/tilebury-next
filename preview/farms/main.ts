/* A standalone preview of the sheep farm art (3.3). A small town drawn the way the game draws it:
   the ground and roads painted here as render.js paints them, and the buildings, trees, cars,
   farm and flock through the game's own frame list, canvas back end and sprite art. Nothing in
   the game is changed. The gameplay is a stand-in: the farm's look is picked by hand, and the
   flock trades when asked, for each of the catalog's items in turn (or the one picked), with a
   building of the kind the item comes from. Build it into one HTML file that opens from disk
   with `node preview/farms/build.ts`. */
import { BT, LAND_Z, ZK } from '../../src/core/config.js';
import { BUILDINGS } from '../../src/core/catalog.ts';
import { LIGHT_DARK, LIGHT_DAY, LIGHT_LIT, buildingLook, decoLook, lookSize, spriteLook, vehicleLook, viewKey, viewSprite } from '../../src/core/look.ts';
import { clamp, hash01, hexRgb, mixRgb, rgbCss, rotRectX, rotRectY, rotX, rotY, scaleRgb, unrotRectX, unrotRectY, unrotX, unrotY } from '../../src/core/util.js';
import { DIRS } from '../../src/core/world.js';
import { CanvasBackend, DUST, FLAME, FrameList, GLOW, LEFT_EDGE, RIGHT_EDGE, SMOKE, SOOT, type Context2D, type Sprite, type SpriteSource, type View } from '../../src/view/frame.ts';
import { SpriteCache, pickBucket } from '../../src/view/sprite-cache.ts';
import { FACE_LEFT, FACE_RIGHT, NIGHT_MIX, NIGHT_RGB, buildingShadowShapes, makeFlameSprite, makeGlowSprite } from '../../src/view/sprites.js';
import { FARM_ARTS, farmArt, farmLook, farmShadowShapes, ownsLook, paintFarmSprite } from '../../src/view/farms/farm-sprites.ts';
import { SPACING, dealTime, facingToward, findRoute, gateTiles, planTrip, sampleTrip, tilesBeside, tripDuration, turned, type SheepState, type Trip } from '../../src/view/farms/flock.ts';
import { ITEM_ART, itemHeight, itemIcon } from '../../src/view/farms/items.ts';
import { ART, STAGE, type FxItem } from '../../src/view/farms/model.ts';
import { flockSize } from '../../src/view/farms/sheep-farm.ts';
import { BACK_Z, FLOCK_SCALE, sheepLook, trotBob } from '../../src/view/farms/sheep.ts';
import { CHANGE, changeDust, planChange, sampleChange, type Change } from '../../src/view/farms/transform.ts';
import { CATALOG_ITEMS, ITEM_PAGES, type CatalogItem } from './items-catalog.ts';

const N = 20;
const GRASS = ['#9dd068', '#95cb62', '#8dc55d'];          // the first of render.js's GRASS_COLORS
const SKY_DAY = ['#b9dff1', '#e9f4ef'], SKY_NIGHT = ['#0a1330', '#1b2848'];
const SOIL = ['#7a5a3c', '#5e442d'];
const FARM_NAME = 'Meadowbank Farm';
// A building's name as the game's catalog gives it (the item catalog's Tower Block is the
// game's High-Rise).
function buildingName(type: number): string { return BUILDINGS[type].name; }
function catalogItem(art: number): CatalogItem { return CATALOG_ITEMS.find((c) => c.art === art)!; }
// Short names for the building picker.
const SHORT: Readonly<Record<number, string>> = {
  [ART.SHEEP_FARM]: 'Sheep', [ART.CROP_FARM]: 'Crops', [ART.LIVESTOCK_FARM]: 'Livestock',
  [ART.WOOL_MILL]: 'Wool Mill', [ART.PETTING_FARM]: 'Petting Farm', [ART.CASINO]: 'Casino',
  [ART.STUDIO]: 'Studio', [ART.SPACE_CENTER]: 'Space Center', [ART.LAB]: 'Lab',
};

// ---- The town ----------------------------------------------------------------------

// A building in the preview town. isFarm marks the plot showing the farm art (the game's own
// building records carry farm state in a `farm` field instead).
interface Bld { id: number; type: number; variant: number; x: number; y: number; size: number; facing: number; isFarm: boolean }
const road = new Uint8Array(N * N), bld = new Int32Array(N * N), deco = new Uint8Array(N * N);
let buildings: Bld[] = [];
let farm!: Bld;

const PLACES: readonly (readonly [number, number, number, number])[] = [
  [7, 9, BT.PARK, 1], [8, 9, BT.HOUSE, 0], [9, 9, BT.HOUSE, 3], [10, 9, BT.HOUSE, 1], [11, 9, BT.SHOP, 3],
  [13, 8, BT.OFFICE, 1], [15, 9, BT.APARTMENT, 0], [16, 9, BT.APARTMENT, 2], [17, 9, BT.HOUSE, 4], [18, 9, BT.HOUSE, 2],
  [11, 6, BT.HOUSE, 1], [11, 7, BT.HOUSE, 3], [13, 6, BT.HOUSE, 0], [13, 5, BT.APARTMENT, 3],
  [11, 11, BT.HOUSE, 5], [11, 12, BT.HOUSE, 2], [11, 13, BT.HOUSE, 0], [11, 14, BT.HOUSE, 4], [9, 11, BT.HOUSE, 2], [8, 11, BT.HOUSE, 4],
  [13, 11, BT.HOUSE, 1], [14, 11, BT.HOUSE, 3], [15, 11, BT.HOUSE, 0], [16, 11, BT.PARK, 3], [17, 11, BT.TOWNHALL, 0],
  [13, 14, BT.HOUSE, 2], [14, 14, BT.SHOP, 0], [15, 14, BT.SHOP, 2], [16, 14, BT.HOUSE, 5], [17, 14, BT.APARTMENT, 1],
  [13, 16, BT.HOUSE, 3], [14, 16, BT.HOUSE, 1], [15, 16, BT.PARK, 0], [16, 16, BT.HOUSE, 0], [17, 16, BT.HOUSE, 3],
  // One of each other kind of building that trade items come from.
  [14, 5, BT.MALL, 0], [17, 5, BT.TOWER, 1], [6, 13, BT.FIRE, 0], [9, 13, BT.POLICE, 0], [5, 16, BT.FACTORY, 1], [7, 16, BT.STADIUM, 0],
];

function isRoad(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < N && y < N && road[y * N + x] === 1; }

function place(b: Bld): void {
  buildings.push(b);
  for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) bld[(b.y + j) * N + b.x + i] = b.id;
}

function buildTown(farmSize: number): void {
  road.fill(0); bld.fill(0); deco.fill(0);
  buildings = [];
  for (let x = 0; x < N; x++) road[10 * N + x] = 1;
  for (let y = 3; y < N; y++) road[y * N + 12] = 1;
  for (let x = 5; x < N; x++) road[15 * N + x] = 1;
  for (let x = 12; x < N; x++) road[4 * N + x] = 1;
  let id = 1;
  for (const [x, y, type, variant] of PLACES) {
    place({ id: id++, type, variant, x, y, size: BUILDINGS[type].size, facing: 0, isFarm: false });
  }
  farm = { id: id++, type: state.art, variant: 0, x: 3, y: 10 - farmSize, size: farmSize, facing: facingToward(2), isFarm: true };
  place(farm);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (road[i] || bld[i]) continue;
      const nearFarm = x >= farm.x - 1 && x <= farm.x + farm.size && y >= farm.y - 1 && y <= farm.y + farm.size;
      if (hash01(x, y, 7) < (nearFarm ? 0.08 : 0.3)) deco[i] = 1 + Math.floor(hash01(x, y, 9) * 32);
    }
  }
}

// ---- Sprites: the game's cache, and the farm art for the new looks ---------------------

class PreviewSprites implements SpriteSource {
  readonly game = new SpriteCache();
  private readonly own = new Map<number, Map<number, Sprite>>();
  get(key: number, bucket: number): Sprite {
    if (!ownsLook(spriteLook(key))) return this.game.get(key, bucket);
    let m = this.own.get(bucket);
    if (!m) this.own.set(bucket, m = new Map());
    let s = m.get(key);
    if (!s) { s = paintFarmSprite(key, bucket); m.set(key, s); }
    return s;
  }
}

// ---- State -------------------------------------------------------------------------------

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
// The frame module's back end takes the structural Context2D, which the DOM's drawImage overloads
// don't match exactly.
const backCtx = ctx as unknown as Context2D;
const sprites = new PreviewSprites();
const backend = new CanvasBackend(makeGlowSprite(), makeFlameSprite());
const list = new FrameList();
const state = {
  mode: 'town' as 'town' | 'gallery' | 'items', art: ART.SHEEP_FARM as number, becomes: ART.WOOL_MILL as number,
  size: 3, stage: STAGE.GROWN as number, rot: 0, zoom: 80, targetZoom: 80, night: 0, speed: 1,
  camU: 0, camV: 0, auto: true, clock: 0,
  page: 0,        // the items page shown
  itemDir: -1,    // the direction the items page's sheep face, or -1 to turn them in turn
  item: -1,       // the item the flock trades for, or -1 for each in turn
};
let W = 0, H = 0, dpr = 1;
let trip: Trip | null = null, tripT = 0, dealt = false, autoWait = 1.5;
let tripItem: CatalogItem = CATALOG_ITEMS[0], turnIndex = 0;
const flock: SheepState[] = [];
// The barn: item art and how many, the most recent six (a farm changes by its sixth trade).
const barnItems = new Map<number, number>();

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; a: number; life: number; max: number; floor: number; anchor: Bld | null }
const puffs: Puff[] = [];
interface Car { x0: number; y0: number; x1: number; y1: number; t: number; speed: number; color: number; dir: number }
const cars: Car[] = [
  { x0: -0.5, y0: 10.5, x1: 20.5, y1: 10.5, t: 0.15, speed: 1.6, color: 1, dir: 1 },
  { x0: 20.5, y0: 10.5, x1: -0.5, y1: 10.5, t: 0.55, speed: 1.4, color: 4, dir: 3 },
  { x0: 12.5, y0: 2.5, x1: 12.5, y1: 20.5, t: 0.3, speed: 1.5, color: 0, dir: 2 },
  { x0: 20.5, y0: 15.5, x1: 4.5, y1: 15.5, t: 0.7, speed: 1.2, color: 6, dir: 3 },
];

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}

function centerOn(x: number, y: number): void {
  const a = rotX(state.rot, N, x, y), b = rotY(state.rot, N, x, y);
  state.camU = (a - b) / 2;
  state.camV = (a + b) / 4 - LAND_Z * ZK;
}

function view(): View & { T: number } {
  const T = state.zoom;
  const ox = Math.round((W / 2 - state.camU * T) * dpr) / dpr, oy = Math.round((H / 2 - state.camV * T) * dpr) / dpr;
  return { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox, oy };
}

// The world point at the middle of the screen, on the land.
function centerPoint(): [number, number] {
  const v = view();
  const d = 2 * (W / 2 - v.ox) / v.T, s = 4 * (H / 2 - v.oy + LAND_Z * v.zk) / v.T;
  const a = (s + d) / 2, b = (s - d) / 2;
  return [unrotX(state.rot, N, a, b), unrotY(state.rot, N, a, b)];
}

function turn(step: number): void {
  const [x, y] = centerPoint();
  state.rot = (state.rot + step + 4) & 3;
  centerOn(x, y);
}

// ---- Placeholder gameplay ------------------------------------------------------------------

function caption(text: string): void {
  const el = document.getElementById('caption')!;
  el.textContent = text;
}

// The item the flock trades for next: the one picked, or each in the catalog's order in turn.
function nextItem(): CatalogItem {
  return state.item > 0 ? catalogItem(state.item) : CATALOG_ITEMS[turnIndex % CATALOG_ITEMS.length];
}

// The nearest building by road of a kind, and the route to it.
function nearest(type: number): { partner: Bld; route: NonNullable<ReturnType<typeof findRoute>> } | null {
  let best: { partner: Bld; route: NonNullable<ReturnType<typeof findRoute>> } | null = null;
  for (const b of buildings) {
    if (b.isFarm || b.type !== type) continue;
    const route = findRoute(N, isRoad, gateTiles(farm), tilesBeside(b));
    if (route && (!best || route.length < best.route.length)) best = { partner: b, route };
  }
  return best;
}

function sendLabel(): void {
  document.getElementById('send')!.textContent = `Send the flock to the ${buildingName(nextItem().building)}`;
}

function startTrip(): void {
  if (trip || change) return;
  if (state.art !== ART.SHEEP_FARM) { caption('Only sheep farms trade. Choose "Sheep" under Building.'); return; }
  if (state.stage !== STAGE.GROWN) { caption('Only a grown farm sends its flock to trade. Choose "Grown" first.'); return; }
  const item = nextItem(), to = nearest(item.building);
  if (!to) { caption(`No road from the farm to a ${buildingName(item.building)}.`); return; }
  trip = planTrip({ farm, partner: to.partner, route: to.route, count: flockSize(farm.size), item: item.art });
  tripItem = item;
  if (state.item <= 0) turnIndex = (turnIndex + 1) % CATALOG_ITEMS.length;
  tripT = 0; dealt = false;
  caption('');
  sendLabel();
}

function finishTrip(): void {
  trip = null;
  const art = tripItem.art, count = (barnItems.get(art) || 0) + 1;
  barnItems.delete(art);
  barnItems.set(art, count);
  while (barnItems.size > 6) barnItems.delete(barnItems.keys().next().value!);
  renderBarn();
  showTrade();
  const news = document.getElementById('news')!;
  news.classList.remove('hidden');
  document.getElementById('newsWhen')!.textContent = 'News';
  document.getElementById('newsText')!.textContent = `Flock from ${FARM_NAME} traded with the ${buildingName(tripItem.building)} for ${tripItem.name}.`;
  autoWait = 4;
}

let tradeTimer = 0;
function showTrade(): void {
  const icon = document.getElementById('tradeIcon') as HTMLCanvasElement, g = icon.getContext('2d')!;
  g.clearRect(0, 0, icon.width, icon.height);
  g.drawImage(itemIcon(tripItem.art, icon.width), 0, 0);
  document.getElementById('tradeName')!.textContent = tripItem.name;
  document.getElementById('tradeNote')!.textContent = tripItem.note;
  document.getElementById('tradeFrom')!.textContent = `From the ${buildingName(tripItem.building)}, for ${FARM_NAME}`;
  document.getElementById('trade')!.classList.remove('out');
  tradeTimer = 5;
}

function renderBarn(): void {
  const art = farmArt(state.art);
  document.getElementById('farmName')!.textContent = FARM_NAME;
  document.getElementById('farmKind')!.textContent = `${art.name}, ${farm.size}x${farm.size}${art.looks.length > 1 ? `, ${art.looks[farmStage()].toLowerCase()}` : ''}`;
  const ul = document.getElementById('barnList')!;
  ul.innerHTML = '';
  if (!barnItems.size) { ul.innerHTML = '<li class="empty">Nothing yet</li>'; return; }
  for (const [item, count] of barnItems) {
    const li = document.createElement('li'), name = catalogItem(item).name;
    li.appendChild(itemIcon(item, 56));
    li.appendChild(document.createTextNode(count > 1 ? `${name} (${count})` : name));
    ul.appendChild(li);
  }
}

// Dust over a footprint, as the game puffs dust where something is built. Puffs anchored to a
// building are drawn in front of it, as the game draws a building's smoke and flames. A big
// puff rises higher and lasts longer, for a farm changing into something else.
function dustOver(x: number, y: number, s: number, count: number, big = false, anchor: Bld | null = null): void {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2, sp = (0.3 + Math.random() * 0.6) * (big ? 1.4 : 1);
    const life = (0.7 + Math.random() * 0.5) * (big ? 1.7 : 1);
    puffs.push({ x: x + Math.random() * s, y: y + Math.random() * s, z: LAND_Z + 0.05, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
      vz: (0.4 + Math.random() * 0.5) * (big ? 1.5 : 1), r: (0.07 + Math.random() * 0.08 * Math.sqrt(s)) * (big ? 1.6 : 1),
      a: 0.7, life, max: life, floor: LAND_Z + 0.05, anchor });
  }
}

// The building that grows into place, as scene.ts eases a new building's height.
function growth(age: number): number {
  if (age >= 0.45) return 1;
  const t = clamp(age / 0.45, 0, 1), c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.05, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
}

// What the farm turns into, and the line the town's news would carry (the approved catalog's
// transformation notices).
const NOTICES: Readonly<Record<number, string>> = {
  [ART.WOOL_MILL]: 'Permit office stamp: "Change of use approved. Sheep reassigned to inventory."',
  [ART.PETTING_FARM]: 'Gate sign: "Petting Farm. Open daily. The sheep have agreed to this in writing."',
  [ART.CASINO]: 'Gaming register: "License issued. Applicant signed with a hoofprint; clerk\'s notary seal attached."',
  [ART.STUDIO]: 'Neighbor\'s noise complaint, amended: "Withdrawn. Also, are they hiring backup singers?"',
  [ART.SPACE_CENTER]: 'County airspace notice: "Vertical launches approved for this parcel. Please bring in outdoor livestock."',
  [ART.LAB]: 'Night inspection memo: "Fog and hum logged within municipal tolerance. No further action."',
};
let change: { plan: Change; t: number; to: number; swapped: boolean } | null = null;
let farmBorn = -10;
const runners: SheepState[] = [];

function startChange(): void {
  if (change) return;
  if (state.art !== ART.SHEEP_FARM || state.stage !== STAGE.GROWN) { caption('Only a grown sheep farm changes. Choose "Sheep" and "Grown" first.'); return; }
  trip = null;
  change = { plan: planChange(farm, farm.x * 31 + farm.y * 7 + farm.size), t: 0, to: state.becomes, swapped: false };
  dustOver(farm.x, farm.y, farm.size, changeDust(farm.size), true, farm);
  caption('');
}

function update(dt: number): void {
  const gdt = dt * state.speed;
  state.clock += gdt;
  if (Math.abs(state.zoom - state.targetZoom) > 0.05) state.zoom += (state.targetZoom - state.zoom) * Math.min(1, dt * 10);
  else state.zoom = state.targetZoom;
  if (change) {
    change.t += gdt;
    if (!change.swapped && change.t >= CHANGE.SWAP) {
      change.swapped = true;
      chooseArt(change.to);
      farmBorn = state.clock - (change.t - CHANGE.SWAP);
      const news = document.getElementById('news')!;
      news.classList.remove('hidden');
      document.getElementById('newsWhen')!.textContent = 'News';
      document.getElementById('newsText')!.textContent = NOTICES[change.to] || '';
    }
    if (change.t >= CHANGE.END) change = null;
  }
  if (trip) {
    tripT += gdt;
    if (!dealt && tripT >= dealTime(trip)) { dealt = true; dustOver(trip.door[0] - 0.25, trip.door[1] - 0.25, 0.5, 10); }
    if (tripT >= tripDuration(trip)) finishTrip();
  } else if (state.auto && state.art === ART.SHEEP_FARM && state.stage === STAGE.GROWN) {
    autoWait -= gdt;
    if (autoWait <= 0) startTrip();
  }
  // A building with a repeating event (a launch) runs it again every so often while auto is on.
  if (state.auto && !change && farmArt(state.art).event && state.clock >= nextEvent) startEvent();
  for (const c of cars) { c.t += gdt * c.speed / Math.hypot(c.x1 - c.x0, c.y1 - c.y0); if (c.t > 1) c.t -= 1; }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.life -= dt;
    if (p.life <= 0) { puffs.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vx *= 0.9; p.vy *= 0.9; p.vz -= 1.2 * dt;
    if (p.z < p.floor) { p.z = p.floor; p.vz = 0; }
    p.r += 0.25 * dt;
    p.a = 0.7 * Math.min(1, p.life / p.max * 1.6);
  }
  if (tradeTimer > 0) { tradeTimer -= dt; if (tradeTimer <= 0) document.getElementById('trade')!.classList.add('out'); }
}

// ---- Drawing: sky, ground and roads -----------------------------------------------------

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
function setScreen(): void { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
function P(v: View, a: number, b: number, z: number): [number, number] { return [v.ox + (a - b) * v.hw, v.oy + (a + b) * v.hq - z * v.zk]; }

function drawSky(night: number): void {
  setScreen();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, rgbCss(mixRgb(hexRgb(SKY_DAY[0]), hexRgb(SKY_NIGHT[0]), night)));
  grad.addColorStop(1, rgbCss(mixRgb(hexRgb(SKY_DAY[1]), hexRgb(SKY_NIGHT[1]), night)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

// A road's surface (half-width `half`) as render.js draws it: an arm from the middle to each
// connected edge, and a disc in the middle where it bends, joins or ends.
function roadShape(p: Path2D, a: number, b: number, vm: number, half: number): void {
  for (let d = 0; d < 4; d++) {
    if (!(vm & (1 << d))) continue;
    const dx = DIRS[d][0], dy = DIRS[d][1], px = -dy * half, py = dx * half;
    const q = [a + 0.5 + px, b + 0.5 + py, a + 0.5 + dx * 0.5 + px, b + 0.5 + dy * 0.5 + py,
      a + 0.5 + dx * 0.5 - px, b + 0.5 + dy * 0.5 - py, a + 0.5 - px, b + 0.5 - py];
    // Wind every arm the same way as the disc, so that overlaps fill rather than cancel.
    const area = (q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7]);
    if (area >= 0) { p.moveTo(q[0], q[1]); p.lineTo(q[2], q[3]); p.lineTo(q[4], q[5]); p.lineTo(q[6], q[7]); }
    else { p.moveTo(q[6], q[7]); p.lineTo(q[4], q[5]); p.lineTo(q[2], q[3]); p.lineTo(q[0], q[1]); }
    p.closePath();
  }
  if (vm !== 5 && vm !== 10) { p.moveTo(a + 0.5 + half, b + 0.5); p.arc(a + 0.5, b + 0.5, half, 0, Math.PI * 2); }
}

function dashes(p: Path2D, x0: number, y0: number, x1: number, y1: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  for (let s = 0; s < len; s += 0.25) {
    const e = Math.min(len, s + 0.125);
    p.moveTo(x0 + ux * s, y0 + uy * s); p.lineTo(x0 + ux * e, y0 + uy * e);
  }
}

function drawGround(v: View & { T: number }, night: number): void {
  const r = state.rot;
  setScreen();
  // The sides of the map block.
  const base = LAND_Z - 0.55;
  const L = [P(v, 0, N, LAND_Z), P(v, N, N, LAND_Z), P(v, N, N, base), P(v, 0, N, base)];
  const R = [P(v, N, 0, LAND_Z), P(v, N, N, LAND_Z), P(v, N, N, base), P(v, N, 0, base)];
  for (const [pts, hex, f] of [[L, SOIL[0], FACE_LEFT], [R, SOIL[1], FACE_RIGHT]] as const) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath(); ctx.fillStyle = tint(hex, f); ctx.fill();
  }
  setIso(v, LAND_Z);
  const grass = new Path2D(), speck = new Path2D();
  for (let b = 0; b < N; b++) {
    for (let a = 0; a < N; a++) {
      const x = unrotRectX(r, N, a, b, 1), y = unrotRectY(r, N, a, b, 1);
      grass.rect(a - 0.005, b - 0.005, 1.01, 1.01);
      for (let k = 0; k < 3; k++) {
        const h = hash01(y * N + x, k, 5);
        speck.rect(a + 0.08 + h * 0.84, b + 0.08 + ((h * 91.3) % 0.84), 0.035, 0.035);
      }
    }
  }
  ctx.fillStyle = tint(GRASS[0]);
  ctx.fill(grass);
  if (v.T >= 30) { ctx.fillStyle = 'rgba(40,90,30,0.16)'; ctx.fill(speck); }

  const kerb = new Path2D(), asphalt = new Path2D(), dash = new Path2D(), zebra = new Path2D();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!isRoad(x, y)) continue;
      let m = 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        const off = nx < 0 || ny < 0 || nx >= N || ny >= N;
        if (isRoad(nx, ny) || (off && isRoad(x - DIRS[d][0], y - DIRS[d][1]))) m |= 1 << d;
      }
      let vm = 0;
      for (let d = 0; d < 4; d++) if (m & (1 << d)) vm |= 1 << ((d + r) & 3);
      const a = rotRectX(r, N, x, y, 1), b = rotRectY(r, N, x, y, 1);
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
  ctx.fillStyle = tint('#d4cfc5'); ctx.fill(kerb);
  ctx.fillStyle = tint('#596069'); ctx.fill(asphalt);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.035; ctx.strokeStyle = tint('#f3e7bf'); ctx.stroke(dash);
  ctx.lineWidth = 0.045; ctx.strokeStyle = tint('#eeeeea'); ctx.stroke(zebra);
  ctx.lineCap = 'round';

  if (night < 0.97) {
    const shadow = new Path2D();
    for (const bl of buildings) {
      const va = rotRectX(r, N, bl.x, bl.y, bl.size), vb = rotRectY(r, N, bl.x, bl.y, bl.size);
      const shapes = bl.isFarm ? farmShadowShapes(lookOf(bl), r) : buildingShadowShapes(buildingLook(bl), r) as number[][][];
      for (const hull of shapes) {
        shadow.moveTo(va + hull[0][0], vb + hull[0][1]);
        for (let k = 1; k < hull.length; k++) shadow.lineTo(va + hull[k][0], vb + hull[k][1]);
        shadow.closePath();
      }
    }
    ctx.fillStyle = `rgba(22,34,48,${(0.2 * (1 - night)).toFixed(3)})`;
    ctx.fill(shadow);
  }
  setScreen();
}

// ---- Drawing: the scene, back to front -------------------------------------------------

// The farm's look: the flock out, an event under way (the pad empty after a launch), or the look
// picked.
function farmStage(): number {
  const art = farmArt(state.art);
  if (trip) return STAGE.FLOCK_AWAY;
  if (art.eventStage) return art.eventStage(farm.size, eventSince());
  return Math.min(state.stage, art.looks.length - 1);
}
function lookOf(bl: Bld): number {
  return bl.isFarm ? farmLook(bl.type, bl.size, farmStage(), bl.facing) : buildingLook(bl);
}

// Seconds since the building's event (a launch) last began, or Infinity.
let eventStart = -Infinity, nextEvent = Infinity;
function eventSince(): number { return state.clock - eventStart; }
function startEvent(): void {
  const art = farmArt(state.art);
  if (!art.event) return;
  eventStart = state.clock;
  nextEvent = state.clock + art.event.every;
}

// A building on view diagonal d, in half-tile column slices as scene.ts draws wide buildings.
function emitBuilding(bl: Bld, a: number, b: number, d: number): void {
  const art = bl.isFarm ? farmArt(bl.type) : null;
  const squash = art && art.squash ? art.squash(state.clock, bl.size) : 1;
  const key = viewKey(lookOf(bl), state.rot), z = LAND_Z, scaleY = bl.isFarm ? growth(state.clock - farmBorn) * squash : 1;
  if (bl.size === 1) { list.sprite(key, LIGHT_LIT, a, b, z, d, 1, scaleY); return; }
  const center = a - b, back = a + b + 2 * (bl.size - 1) - d;
  if (back === 0) list.slice(key, LIGHT_LIT, a, b, z, d, scaleY, center - 1, center, 0);
  else {
    const left = center - 1 - back, right = center + back, outer = back === bl.size - 1;
    list.slice(key, LIGHT_LIT, a, b, z, d, scaleY, left, left, outer ? LEFT_EDGE : 0);
    list.slice(key, LIGHT_LIT, a, b, z, d, scaleY, right, right, outer ? RIGHT_EDGE : 0);
  }
}

// The farm building's effects this frame, drawn after it on its frontmost diagonal as the game
// draws a building's smoke and flames. Positions turn with the building's facing and the view.
const fxItems: FxItem[] = [];
const FX_KIND = { smoke: SMOKE, dust: DUST, soot: SOOT, flame: FLAME, glow: GLOW } as const;
function emitFx(night: number, d: number): void {
  const art = farmArt(farm.type);
  if (!art.fx) return;
  // Just after a farm changes, its effects fade in as the dust settles rather than arriving whole.
  const fade = clamp((state.clock - farmBorn - 0.3) / 1.2, 0, 1);
  if (fade <= 0) return;
  const r = state.rot;
  const n = art.fx({ size: farm.size, t: state.clock, since: eventSince(), night, lights: true }, fxItems);
  for (let i = 0; i < n; i++) {
    const it = fxItems[i];
    const [wx, wy] = turned(farm, it.x, it.y), a = rotX(r, N, wx, wy), b = rotY(r, N, wx, wy), z = LAND_Z + it.z;
    if (it.kind === 'prop') {
      const look = (it.look & ~3) | ((it.look + farm.facing) & 3), s = lookSize(look);
      list.sprite(viewKey(look, r), LIGHT_LIT, a - s / 2, b - s / 2, z, d, it.alpha * fade, it.scaleY);
    } else {
      list.effect(FX_KIND[it.kind], a, b, z, d, it.alpha * fade, it.radius);
    }
  }
}

interface Mover { a: number; b: number; z: number; key: number; alpha: number }
function emitScene(night: number): void {
  const r = state.rot, rows: Bld[][] = [], movers: Mover[][] = [], dusts: Puff[][] = [];
  for (let d = 0; d < 2 * N; d++) { rows.push([]); movers.push([]); dusts.push([]); }
  list.clear();
  const art = farmArt(farm.type), fcx = farm.x + farm.size / 2, fcy = farm.y + farm.size / 2;
  if (night > 0.05) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!isRoad(x, y) || (x * 7 + y * 13) % 3 !== 0) continue;
      const flicker = art.streetLights ? art.streetLights(state.clock, x + 0.5 - fcx, y + 0.5 - fcy, night) : 1;
      list.effect(GLOW, rotRectX(r, N, x, y, 1) + 0.5, rotRectY(r, N, x, y, 1) + 0.5, LAND_Z, -1, Math.min(1, night) * 0.55 * flicker, 0.475);
    }
  }
  const farmFront = rotRectX(r, N, farm.x, farm.y, farm.size) + rotRectY(r, N, farm.x, farm.y, farm.size) + 2 * (farm.size - 1);
  for (const bl of buildings) {
    if (bl.size < 2) continue;
    const a = rotRectX(r, N, bl.x, bl.y, bl.size), b = rotRectY(r, N, bl.x, bl.y, bl.size);
    for (let d = a + b + bl.size - 1; d <= a + b + 2 * (bl.size - 1); d++) rows[d].push(bl);
  }
  const addMover = (x: number, y: number, z: number, key: number, alpha: number) => {
    const a = rotX(r, N, x, y), b = rotY(r, N, x, y), d = Math.floor(a) + Math.floor(b);
    if (d >= 0 && d < 2 * N) movers[d].push({ a, b, z, key, alpha });
  };
  for (const c of cars) {
    const x = c.x0 + (c.x1 - c.x0) * c.t, y = c.y0 + (c.y1 - c.y0) * c.t, len = Math.hypot(c.x1 - c.x0, c.y1 - c.y0);
    const tx = (c.x1 - c.x0) / len, ty = (c.y1 - c.y0) / len;
    const alpha = clamp(Math.min(c.t, 1 - c.t) * len / 0.6, 0, 1);
    addMover(x - ty * 0.15, y + tx * 0.15, LAND_Z, viewKey(vehicleLook('car', c.color, false, c.dir), r), alpha);
  }
  if (trip) {
    const n = sampleTrip(trip, tripT, flock);
    for (let i = 0; i < n; i++) {
      const s = flock[i];
      addMover(s.x, s.y, LAND_Z + s.z, viewKey(sheepLook(s.dir, s.frame, s.carry), r), s.alpha);
    }
  }
  if (change) {
    const n = sampleChange(change.plan, change.t, runners);
    for (let i = 0; i < n; i++) {
      const s = runners[i];
      addMover(s.x, s.y, LAND_Z + s.z, viewKey(sheepLook(s.dir, s.frame, 0), r), s.alpha);
    }
  }
  for (const p of puffs) {
    // Dust that belongs to a building goes in front of it, on its frontmost diagonal.
    const bl = p.anchor;
    const d = bl ? rotRectX(r, N, bl.x, bl.y, bl.size) + rotRectY(r, N, bl.x, bl.y, bl.size) + 2 * (bl.size - 1)
      : Math.floor(rotX(r, N, p.x, p.y)) + Math.floor(rotY(r, N, p.x, p.y));
    if (d >= 0 && d < 2 * N) dusts[d].push(p);
  }
  for (let d = 0; d <= 2 * N - 2; d++) {
    for (let a = Math.max(0, d - N + 1); a <= Math.min(N - 1, d); a++) {
      const b = d - a, x = unrotRectX(r, N, a, b, 1), y = unrotRectY(r, N, a, b, 1), i = y * N + x;
      const id = bld[i];
      if (id) {
        const bl = buildings.find((q) => q.id === id)!;
        if (bl.size === 1) emitBuilding(bl, a, b, d);
      }
      if (deco[i]) list.sprite(viewKey(decoLook(deco[i]), 0), LIGHT_DARK, a, b, LAND_Z, d, 1);
    }
    for (const bl of rows[d]) emitBuilding(bl, rotRectX(r, N, bl.x, bl.y, bl.size), rotRectY(r, N, bl.x, bl.y, bl.size), d);
    if (d === farmFront) emitFx(night, d);
    for (const m of movers[d]) list.sprite(m.key, LIGHT_DARK, m.a - 0.5, m.b - 0.5, m.z, d, m.alpha);
    for (const p of dusts[d]) list.effect(DUST, rotX(r, N, p.x, p.y), rotY(r, N, p.x, p.y), p.z, d, p.a, p.r);
  }
}

function drawTown(night: number): void {
  const v = view();
  drawSky(night);
  drawGround(v, night);
  emitScene(night);
  setScreen();
  const bucket = pickBucket(v.T * dpr);
  backend.begin(backCtx, sprites, v, W, H, bucket, v.T / bucket, night, dpr);
  backend.flush(list);
}

// ---- The gallery: every look at once ---------------------------------------------------------

function label(text: string, x: number, y: number, size = 12, color = '#33424f'): void {
  ctx.font = `600 ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = state.night > 0.5 ? '#c9d6e2' : color;
  ctx.fillText(text, x, y);
}

function groundDiamond(cx: number, top: number, size: number, T: number): void {
  const m = 0.25, hw = T / 2, hq = T / 4;
  ctx.beginPath();
  ctx.moveTo(cx, top - 2 * m * hq);
  ctx.lineTo(cx + (size + 2 * m) * hw, top + size * hq);
  ctx.lineTo(cx, top + (2 * size + 2 * m) * hq);
  ctx.lineTo(cx - (size + 2 * m) * hw, top + size * hq);
  ctx.closePath();
  ctx.fillStyle = tint(GRASS[1]);
  ctx.fill();
}

// A sprite painted directly at tile width T (past the game's largest bucket), its anchor at
// screen (x, y), in the current light: the day picture with the night one over it as it darkens.
const direct = new Map<string, Sprite>();
function drawDirect(look: number, x: number, y: number, T: number, night: number, light = LIGHT_LIT): void {
  const B = Math.round(T * dpr);
  for (const [lt, alpha] of [[0, night < 0.999 ? 1 : 0], [light, night > 0.001 ? Math.min(1, night) : 0]] as const) {
    if (alpha <= 0) continue;
    const key = viewSprite(viewKey(look, state.rot), lt), id = `${key}:${B}`;
    let s = direct.get(id);
    if (!s) { s = paintFarmSprite(key, B); direct.set(id, s); }
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.canvas as HTMLCanvasElement, x - s.ax / dpr, y - s.ay / dpr, s.canvas.width / dpr, s.canvas.height / dpr);
    ctx.globalAlpha = 1;
  }
}

function drawGallery(night: number): void {
  drawSky(night);
  setScreen();
  const art = farmArt(state.art), cols = Math.max(3, art.looks.length);
  const left = 296, right = W - 258, aw = Math.max(480, right - left), cw = aw / cols;
  const sizes = [2, 3, 4], tall = sizes.map((s) => s / 2 + art.height(s) * ZK + 0.3);
  const sheepRow = 230, labels = 30 * sizes.length;
  const T = Math.max(24, Math.min(cw / 4.7, (H - 30 - sheepRow - labels) / tall.reduce((a, b) => a + b, 0)));
  let y = 18;
  for (let k = 0; k < sizes.length; k++) {
    const s = sizes[k];
    for (let stage = 0; stage < art.looks.length; stage++) {
      const cx = left + cw * (stage + 0.5), top = y + (tall[k] - s / 2 - 0.15) * T;
      groundDiamond(cx, top, s, T);
      drawDirect(farmLook(art.art, s, stage, 0), cx, top, T, night);
      label(`${art.name}, ${s}x${s}${art.looks.length > 1 ? `, ${art.looks[stage].toLowerCase()}` : ''}`, cx, top + s * T / 2 + 22);
    }
    y += tall[k] * T + 30;
  }
  // The flock's sprites, large: each direction trotting, and the lead sheep with the item picked
  // under Trade for (the fiddle if none).
  const frame = Math.floor(state.clock * 8) & 3, ST = Math.min(420, sheepRow * 1.9), base = H - 46;
  const slots = 7, sw = aw / slots, shown = state.item > 0 ? state.item : ITEM_ART.SECONDHAND_FIDDLE;
  const names = ['Trotting away, up right', 'Trotting down right', 'Trotting down left', 'Trotting away, up left'];
  for (let dir = 0; dir < 4; dir++) {
    const cx = left + sw * (dir + 0.5);
    drawDirect(sheepLook(dir, frame, 0), cx, base - 10 - ST / 4 - trotBob(frame) * ZK * ST, ST, night, LIGHT_DARK);
    label(names[(dir + state.rot) & 3], cx, base + 24, 11);
  }
  const cx5 = left + sw * 4.5;
  drawDirect(sheepLook(1, frame, shown), cx5, base - 10 - ST / 4 - trotBob(frame) * ZK * ST, ST, night, LIGHT_DARK);
  label('Lead sheep, coming home', cx5, base + 24, 11);
  // The same flock at the game's normal zoom.
  const cx6 = left + sw * 5.5;
  list.clear();
  for (let k = 0; k < 6; k++) {
    const f = (frame + k * 3) & 3;
    list.sprite(viewKey(sheepLook(1, f, k === 0 ? shown : 0), state.rot), LIGHT_DARK, 0.6 + 1.5 * SPACING - k * SPACING, 0, trotBob(f), 0, 1);
  }
  const nv: View = { ox: cx6, oy: base - 40, hw: 20, hq: 10, zk: ZK * 40 };
  backend.begin(backCtx, sprites, nv, W, H, pickBucket(40 * dpr), 40 / pickBucket(40 * dpr), night, dpr);
  backend.flush(list);
  setScreen();
  label('The flock at normal zoom', cx6, base + 24, 11);
  const cx7 = left + sw * 6.5;
  ctx.drawImage(itemIcon(shown, 200), cx7 - 55, base - 120, 110, 110);
  label('Trade pop-up picture', cx7, base + 24, 11);
}

// ---- The items page: each item's pictures, a group of buildings at a time ----------------------

const icons = new Map<string, HTMLCanvasElement>();
function iconAt(art: number, css: number): HTMLCanvasElement {
  const px = Math.round(css * dpr), id = `${art}:${px}`;
  let c = icons.get(id);
  if (!c) { c = itemIcon(art, px); icons.set(id, c); }
  return c;
}

function text(t: string, x: number, y: number, size: number, weight = 600, align: CanvasTextAlign = 'left', muted = false): void {
  const dark = state.night > 0.5;
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = muted ? (dark ? '#8fa3b5' : '#5f707e') : (dark ? '#dfe8f0' : '#26333f');
  ctx.fillText(t, x, y);
}

// Each item on the page: the pop-up picture at the pop-up's size and the barn list's, and the lead
// sheep carrying it close up and at the game's normal zoom, facing each way in turn (or the way
// set by the itemDir hook).
function drawItems(night: number): void {
  drawSky(night);
  setScreen();
  const page = ITEM_PAGES[clamp(state.page, 0, ITEM_PAGES.length - 1)];
  const items = CATALOG_ITEMS.filter((c) => page.buildings.includes(c.building));
  const left = 300, right = W - 262, top = 40, cols = 4, rows = Math.ceil(items.length / cols);
  const cw = (right - left) / cols, ch = (H - top - 12) / rows;
  text(page.title, left + 6, 27, 14);
  const dir = state.itemDir >= 0 ? state.itemDir & 3 : Math.floor(state.clock / 2) & 3;
  // A sheep fills little of its one-tile sprite, so the close-up's tile is wider than the card.
  const big = clamp(Math.min(cw * 1.6, (ch - 150) * 2.6), 200, 480);
  items.forEach((it, i) => {
    const x0 = left + (i % cols) * cw, y0 = top + Math.floor(i / cols) * ch;
    ctx.fillStyle = night > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.roundRect(x0 + 4, y0 + 4, cw - 8, ch - 8, 10);
    ctx.fill();
    text(it.name, x0 + 14, y0 + 24, 12.5);
    text(`${buildingName(it.building)}, ${it.lean}`, x0 + 14, y0 + 40, 11, 500, 'left', true);
    // The pictures on the pop-up's and barn's dark panel, at their sizes there.
    ctx.fillStyle = 'rgba(19,27,39,0.92)';
    ctx.beginPath();
    ctx.roundRect(x0 + 8, y0 + 44, 140, 92, 8);
    ctx.fill();
    ctx.drawImage(iconAt(it.art, 84), x0 + 12, y0 + 48, 84, 84);
    ctx.drawImage(iconAt(it.art, 28), x0 + 110, y0 + 104, 28, 28);
    text('pop-up', x0 + 54, y0 + 146, 10, 500, 'center', true);
    text('barn', x0 + 124, y0 + 146, 10, 500, 'center', true);
    // The close-up fits the card below the pictures: a tall item (a balloon on its string) gets a
    // smaller sheep.
    const reach = (BACK_Z + itemHeight(it.art) + 0.03) * FLOCK_SCALE * ZK, T = Math.min(big, (ch - 160) / (reach + 0.12 * FLOCK_SCALE));
    const sx = x0 + cw * 0.5, sy = y0 + 152 + reach * T;
    drawDirect(sheepLook(dir, 0, it.art), sx, sy - T / 4, T, night, LIGHT_DARK);
    const nx = x0 + cw - 34, ny = y0 + 118;
    drawDirect(sheepLook(dir, 0, it.art), nx, ny - 10, 40, night, LIGHT_DARK);
    text('normal zoom', nx, ny + 28, 10, 500, 'center', true);
  });
}

// ---- Interface -------------------------------------------------------------------------------

function seg(id: string, onPick: (v: string) => void): (v: string) => void {
  const el = document.getElementById(id)!;
  const set = (v: string) => { for (const b of el.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === v); };
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || !b.dataset.v) return;
    set(b.dataset.v);
    onPick(b.dataset.v);
  });
  return set;
}

const setMode = seg('mode', (v) => { state.mode = v as 'town' | 'gallery' | 'items'; showModeRows(); });
function showModeRows(): void { document.getElementById('pageRow')!.classList.toggle('hidden', state.mode !== 'items'); }
const setPage = seg('page', (v) => { state.page = Number(v); direct.clear(); });

// The item the flock trades for: each in turn, or one picked from the list by building.
const tradeFor = document.getElementById('tradeFor') as HTMLSelectElement;
tradeFor.innerHTML = '<option value="-1">Each item in turn</option>' + [...new Set(CATALOG_ITEMS.map((c) => c.building))].map((type) =>
  `<optgroup label="${buildingName(type)}">${CATALOG_ITEMS.filter((c) => c.building === type).map((c) => `<option value="${c.art}">${c.name}</option>`).join('')}</optgroup>`).join('');
tradeFor.addEventListener('change', () => { state.item = Number(tradeFor.value); sendLabel(); });

// The building in the farm's plot, and the looks it can be shown in.
function chooseArt(art: number): void {
  state.art = art;
  trip = null;
  farm.type = art;
  const fa = farmArt(art), looks = fa.looks;
  // Looks driven by an event (a launch) aren't picked by hand.
  const picks = fa.eventStage ? [] : art === ART.SHEEP_FARM ? looks.slice(0, 3) : looks;
  if (state.stage >= picks.length) state.stage = Math.max(0, picks.length - 1);
  const stageSeg = document.getElementById('stage')!;
  stageSeg.innerHTML = picks.map((name, i) => `<button data-v="${i}"${i === state.stage ? ' class="on"' : ''}>${name}</button>`).join('');
  document.getElementById('stageRow')!.classList.toggle('hidden', picks.length < 2);
  (document.getElementById('send') as HTMLButtonElement).disabled = art !== ART.SHEEP_FARM;
  (document.getElementById('transform') as HTMLButtonElement).disabled = art !== ART.SHEEP_FARM;
  const ev = document.getElementById('event') as HTMLButtonElement;
  ev.classList.toggle('hidden', !fa.event);
  ev.textContent = fa.event ? fa.event.label : '';
  eventStart = -Infinity;
  nextEvent = fa.event ? state.clock + 2.5 : Infinity;
  setArt(String(art));
  renderBarn();
}
document.getElementById('art')!.innerHTML = FARM_ARTS.map((a) => `<button data-v="${a.art}">${SHORT[a.art] || a.name}</button>`).join('');
const setArt = seg('art', (v) => {
  change = null;
  if (Number(v) === ART.SHEEP_FARM && state.art !== ART.SHEEP_FARM) state.stage = STAGE.GROWN;
  chooseArt(Number(v));
  dustOver(farm.x, farm.y, farm.size, 12 * farm.size, false, farm);
});
// The buildings a sheep farm can turn into, and the button that does it.
const OUTCOMES = FARM_ARTS.filter((a) => a.art >= ART.WOOL_MILL);
document.getElementById('becomes')!.innerHTML = OUTCOMES.map((a) => `<button data-v="${a.art}"${a.art === state.becomes ? ' class="on"' : ''}>${SHORT[a.art] || a.name}</button>`).join('');
seg('becomes', (v) => { state.becomes = Number(v); });
document.getElementById('transform')!.addEventListener('click', startChange);
document.getElementById('event')!.addEventListener('click', startEvent);
seg('size', (v) => {
  const [x, y] = centerPoint();
  state.size = Number(v);
  trip = null;
  change = null;
  buildTown(state.size);
  centerOn(x, y);
  dustOver(farm.x, farm.y, farm.size, 12 * farm.size, false, farm);
  renderBarn();
});
seg('stage', (v) => {
  state.stage = Number(v);
  trip = null;
  change = null;
  dustOver(farm.x, farm.y, farm.size, 12 * farm.size, false, farm);
  renderBarn();
});
const setTod = seg('tod', (v) => { state.night = Number(v); (document.getElementById('night') as HTMLInputElement).value = v; });
const setZoom = seg('zoom', (v) => { state.targetZoom = Number(v); });
seg('speed', (v) => { state.speed = Number(v); });
document.getElementById('send')!.addEventListener('click', startTrip);
document.getElementById('auto')!.addEventListener('change', (e) => { state.auto = (e.target as HTMLInputElement).checked; autoWait = 0.5; });
document.getElementById('night')!.addEventListener('input', (e) => { state.night = Number((e.target as HTMLInputElement).value); setTod(''); });
document.getElementById('rotL')!.addEventListener('click', () => turn(-1));
document.getElementById('rotR')!.addEventListener('click', () => turn(1));

function zoomBy(f: number): void {
  state.targetZoom = clamp(state.targetZoom * f, 10, 150);
  setZoom(String(state.targetZoom));
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'q') turn(-1);
  else if (k === 'e') turn(1);
  else if (k === '+' || k === '=') zoomBy(1.25);
  else if (k === '-') zoomBy(0.8);
  else if (k === 'f') startTrip();
  else if (k === 'g') { state.mode = state.mode === 'gallery' ? 'town' : 'gallery'; setMode(state.mode); showModeRows(); }
  else if (k === 'i') { state.mode = state.mode === 'items' ? 'town' : 'items'; setMode(state.mode); showModeRows(); }
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 0.87); }, { passive: false });
let drag: { x: number; y: number } | null = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  state.camU -= (e.clientX - drag.x) / state.zoom;
  state.camV -= (e.clientY - drag.y) / state.zoom;
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('resize', resize);

// Test hooks for scripted screenshots: tileburyPreview.set({...}), .send(), .transform(), .times(),
// .items() (the catalog's items and their pages) and .leadAt() (where the lead sheep is now).
(window as unknown as { tileburyPreview: object }).tileburyPreview = {
  set(o: Partial<typeof state> & { tripTime?: number; changeTime?: number; since?: number; center?: [number, number] }) {
    if (o.art !== undefined) state.art = o.art;
    if (o.size !== undefined && o.size !== state.size) { state.size = o.size; buildTown(o.size); }
    Object.assign(state, o);
    if (o.art !== undefined || o.stage !== undefined) chooseArt(state.art);
    if (o.since !== undefined) eventStart = state.clock - o.since;
    if (o.mode) { setMode(o.mode); showModeRows(); }
    if (o.page !== undefined) { setPage(String(o.page)); direct.clear(); }
    if (o.item !== undefined) { tradeFor.value = String(o.item); sendLabel(); }
    if (o.zoom !== undefined) state.targetZoom = o.zoom;
    if (o.center) centerOn(o.center[0], o.center[1]);
    if (o.tripTime !== undefined && trip) { tripT = o.tripTime; dealt = tripT >= dealTime(trip); }
    if (o.changeTime !== undefined && change) {
      change.t = o.changeTime;
      if (change.swapped) farmBorn = state.clock - (change.t - CHANGE.SWAP);
    }
    renderBarn();
  },
  send: startTrip,
  transform: startChange,
  event: startEvent,
  info: () => { const a = farmArt(state.art); return { fx: !!a.fx, event: a.event ? a.event.label : null, length: a.event ? a.event.length : 0 }; },
  looks: () => farmArt(state.art).looks.slice(),
  times: () => (trip ? { arrive: trip.arrive, deal: dealTime(trip), total: tripDuration(trip), door: trip.door } : null),
  items: () => CATALOG_ITEMS.map((c) => ({ art: c.art, name: c.name, building: buildingName(c.building), page: ITEM_PAGES.findIndex((p) => p.buildings.includes(c.building)) })),
  leadAt: () => (trip && sampleTrip(trip, tripT, flock) ? [flock[0].x, flock[0].y] : null),
  // For each item, how many pixels its carried form adds to the lead sheep's sprite at bucket B (80
  // is the game's normal zoom on a 2x screen), facing each of the four ways, and the longest side
  // of those pixels' box against the sheep's: for sizing items (items.ts CARRY_BOOST).
  carryPixels: (B = 80) => CATALOG_ITEMS.map((c) => ({ art: c.art, name: c.name, px: [0, 1, 2, 3].map((d) => itemPixels(c.art, d, B)) })),
};

// Pixels that differ between the lead sheep's sprite with an item and without (anchors aligned),
// and the longest sides of their box and of the bare sheep's.
function itemPixels(art: number, dir: number, B: number): { n: number; item: number; sheep: number } {
  const side = 3 * B;
  const pixels = (look: number) => {
    const s = paintFarmSprite(viewSprite(viewKey(look, 0), LIGHT_DAY), B), c = document.createElement('canvas');
    c.width = c.height = side;
    const g = c.getContext('2d')!;
    g.drawImage(s.canvas as CanvasImageSource, side / 2 - s.ax, side * 0.7 - s.ay);
    return g.getImageData(0, 0, side, side).data;
  };
  const a = pixels(sheepLook(dir, 0, art)), b = pixels(sheepLook(dir, 0, 0));
  const box = () => ({ x0: side, y0: side, x1: -1, y1: -1 }), grow = (r: ReturnType<typeof box>, x: number, y: number) => {
    r.x0 = Math.min(r.x0, x); r.y0 = Math.min(r.y0, y); r.x1 = Math.max(r.x1, x); r.y1 = Math.max(r.y1, y);
  };
  const ib = box(), sb = box();
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    const x = (i / 4) % side, y = Math.floor(i / 4 / side);
    if (b[i + 3] > 128) grow(sb, x, y);
    const da = Math.abs(a[i + 3] - b[i + 3]), dc = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    if (da > 96 || (a[i + 3] > 128 && dc > 90)) { n++; grow(ib, x, y); }
  }
  const long = (r: ReturnType<typeof box>) => (r.x1 < 0 ? 0 : Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1);
  return { n, item: long(ib), sheep: long(sb) };
}

// ---- Main loop -----------------------------------------------------------------------------

resize();
buildTown(state.size);
centerOn(9, 11.8);
chooseArt(state.art);
sendLabel();
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  update(dt);
  mix = Math.round(NIGHT_MIX * state.night * 64) / 64;
  if (state.mode === 'town') drawTown(state.night);
  else if (state.mode === 'items') drawItems(state.night);
  else drawGallery(state.night);
  setScreen();
  const dusk = Math.sin(Math.PI * clamp(state.night, 0, 1));
  if (dusk > 0.02) { ctx.fillStyle = `rgba(255,140,70,${(0.12 * dusk).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  document.getElementById('zoomVal')!.textContent = `(${Math.round(state.zoom)})`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
