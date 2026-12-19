// A single illustrated lot. Use the same pictures for the map, inspector and nine choices.
import { BT, ZK } from '../../src/core/config.js';
import { buildingLook, decoLook, LIGHT_DAY, LIGHT_LIT, spriteKey, vehicleLook } from '../../src/core/look.ts';
import { hash01, hexRgb, mixRgb, rgbCss } from '../../src/core/util.js';
import { GRASS_COLORS, SAND_COLORS, WATER_COLORS } from '../../src/view/render.js';
import { paintSprite } from '../../src/view/sprite-cache.ts';
import { CAR_COLORS, makeGlowSprite, NIGHT_MIX, NIGHT_RGB } from '../../src/view/sprites.js';
import { farmLook, ownsLook, paintFarmSprite } from 'farm-art/farm-sprites.ts';
import { dealTime, gateTiles, planTrip, sampleTrip, tripDuration, SPEED, VISIT, type SheepState, type Trip } from 'farm-art/flock.ts';
import { ITEM_ART, itemIcon } from 'farm-art/items.ts';
import { ART, STAGE } from 'farm-art/model.ts';
import { flockSize } from 'farm-art/sheep-farm.ts';
import { sheepLook } from 'farm-art/sheep.ts';
import { CHANGE, planChange, sampleChange, type Change } from 'farm-art/transform.ts';
import { tripMs, type Plot, type Scene, type Size } from './examples.ts';

const models = {
  crop: ART.CROP_FARM, livestock: ART.LIVESTOCK_FARM, sheep: ART.SHEEP_FARM,
  mill: ART.WOOL_MILL, petting: ART.PETTING_FARM,
};
type Model = keyof typeof models;
const glow = makeGlowSprite();
const map = document.getElementById('map')!;
const field = document.getElementById('field')!;
const background = document.querySelector<HTMLCanvasElement>('#village')!.getContext('2d')!;
const foreground = document.querySelector<HTMLCanvasElement>('#motion')!.getContext('2d')!;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const swapMs = CHANGE.SWAP * 1000;

function picture(look: number, night: boolean, width: number) {
  const key = spriteKey(look, 0, night ? LIGHT_LIT : LIGHT_DAY);
  return ownsLook(look) ? paintFarmSprite(key, width) : paintSprite(key, width);
}

function stamp(look: number, tile: number, w: number, h: number, top: number) {
  const s = picture(look, false, tile);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(s.canvas, w / 2 - s.ax, top - s.ay);
  c.setAttribute('aria-hidden', 'true');
  return c;
}

export function thumbnail(kind: Model, size: Size, stage = 2) {
  const tile = Math.floor(196 / size);
  return stamp(farmLook(models[kind], size, stage, 0), tile, 208, 136, 34);
}

export function mascot() {
  return stamp(sheepLook(1, 1, 0), 620, 112, 100, -68);
}

const symbols: Record<string, string> = {
  'back-room-deck': '<rect x="8" y="8" width="21" height="28" rx="3" transform="rotate(-23 20 22)"/><rect x="19" y="12" width="21" height="28" rx="3" transform="rotate(12 30 26)"/><path d="m30 19 4 7-7 6-3-7z"/>',
  'backyard-telescope': '<path d="m7 23 28-14 5 11-30 10zM6 26l-3 1m19-1 2 4m0 0-10 12m10-12 1 12m-1-12 12 11M29 13l4 9"/>',
  studio: '<path d="M15 34V13l23-5v21M15 20l23-5"/><ellipse cx="10" cy="35" rx="5" ry="4"/><ellipse cx="33" cy="30" rx="5" ry="4"/>',
  casino: '<rect x="8" y="8" width="32" height="32" rx="7"/><path stroke-width="5" d="M16 16h.1M32 16h.1M24 24h.1M16 32h.1M32 32h.1"/>',
  space: '<path d="M16 25q8-19 25-19 0 17-19 25zm-2 5-6 6m10-2-7 7m6-18H7l8-8h7m3 14v11l8-8v-7"/><circle cx="30" cy="17" r="3"/>',
  lab: '<path d="M17 7h14m-11 0v13L8 37q-2 4 4 4h24q6 0 4-4L28 20V7M15 29q5-4 10 0t9 0"/><circle cx="22" cy="34" r="1"/>',
};

export function illustration(id: string, size: Size) {
  const box = document.createElement('span');
  box.className = 'illustration';
  box.setAttribute('aria-hidden', 'true');
  if (id === 'secondhand-fiddle') box.append(itemIcon(ITEM_ART.SECONDHAND_FIDDLE, 144));
  else if (id === 'mill' || id === 'petting') box.append(thumbnail(id, size, 0));
  else box.innerHTML = `<svg class="icon" viewBox="0 0 48 48">${symbols[id]}</svg>`;
  return box;
}

// The postcard has a short street to keep both ends of a trip in view on a phone.
const shopX = 7, houseX = 8;
let tile = 0, ox = 0, oy = 0, dark = false;
const xAt = (x: number, y: number) => ox + (x - y) * tile / 2;
const yAt = (x: number, y: number) => oy + (x + y) * tile / 4;
const sprites = new Map<number, ReturnType<typeof paintSprite>>();
function draw(g: CanvasRenderingContext2D, look: number, x: number, y: number, z = 0) {
  let s = sprites.get(look);
  if (!s) {
    s = picture(look, dark, 224);
    sprites.set(look, s);
  }
  const k = tile / s.B;
  g.drawImage(s.canvas, xAt(x, y) - s.ax * k, yAt(x, y) - s.ay * k - z * tile * ZK,
    s.canvas.width * k, s.canvas.height * k);
}

function tint(hex: string) {
  return dark ? rgbCss(mixRgb(hexRgb(hex), NIGHT_RGB, NIGHT_MIX)) : hex;
}

function street() {
  const g = background;
  g.save();
  g.translate(ox, oy);
  g.transform(tile / 2, tile / 4, -tile / 2, tile / 4, 0, 0);
  g.fillStyle = tint(GRASS_COLORS[0]);
  g.fillRect(-100, -100, 200, 200);
  g.fillStyle = tint(GRASS_COLORS[2]);
  for (let i = 0; i < 2800; i++) {
    const x = hash01(i, 5, 4) * 24 - 6, y = hash01(i, 4, 5) * 24 - 4;
    g.fillRect(x, y, 0.024, 0.024);
  }
  // Stream, bank and verge. The gate is on the north side of the one street.
  for (const [width, color] of [[1.7, SAND_COLORS[0]], [1.5, WATER_COLORS[0]], [1.1, WATER_COLORS[1]]] as const) {
    g.strokeStyle = tint(color);
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(-18, 4);
    g.bezierCurveTo(3, 2, 5, 6, 11, 3);
    g.lineTo(45, 3);
    g.stroke();
  }
  g.fillStyle = tint(SAND_COLORS[0]);
  g.fillRect(-80, 10.07, 160, 0.86);
  g.fillStyle = rgbCss(dark ? mixRgb(asphalt, NIGHT_RGB, NIGHT_MIX) : asphalt);
  g.fillRect(-80, 10.16, 160, 0.68);
  g.setLineDash([0.13, 0.13]);
  g.strokeStyle = tint(SAND_COLORS[0]);
  g.lineWidth = 0.025;
  g.beginPath();
  g.moveTo(-80, 10.5);
  g.lineTo(80, 10.5);
  g.stroke();
  g.restore();
  if (dark) {
    for (let x = -5; x < 22; x += 3) {
      g.drawImage(glow, xAt(x, 10.5) - tile / 2, yAt(x, 10.5) - tile / 2, tile, tile);
    }
  }
}

const asphalt = mixRgb(hexRgb(CAR_COLORS[3]), hexRgb(CAR_COLORS[7]), 0.42);

function village() {
  street();
  const g = background;
  const building = (type: number, x: number, y: number, variant = 0) =>
    draw(g, buildingLook({ type, variant }), x, y);
  for (let y = -10; y <= 23; y++) {
    for (let x = -14; x <= 25; x++) {
      if (y === 10 || (y >= 2 && y < 5) || (x >= 2 && x < 6 && y >= 6 && y < 10)) continue;
      if (xAt(x, y) < -tile || xAt(x, y) > map.clientWidth + tile ||
          yAt(x, y) < -tile || yAt(x, y) > map.clientHeight + tile) continue;
      if (y === 9 && x === 6) building(BT.PARK, x, y);
      else if (y === 9 && x === shopX) building(BT.SHOP, x, y, 0);
      else if (y === 9 && x === houseX) building(BT.HOUSE, x, y, 3);
      else if ((y === 11 && x >= 3 && x < 11) || (y === 9 && (x < 2 || x > 8))) {
        if (x !== 5) building(BT.HOUSE, x, y, Math.abs(x + y) % 6);
      } else if (x >= 7 && x < 10 && y >= 6 && y < 9) {
        if (x === 7 && y === 6) draw(g, farmLook(ART.CROP_FARM, 3, STAGE.GROWN, 0), x, y);
      } else if (hash01(x, y, 7) < 0.44) {
        draw(g, decoLook(1 + Math.floor(hash01(x, y, 9) * 32)), x, y);
      }
    }
  }
  draw(g, vehicleLook('car', 1, false, 1), 0.6, 10.13);
  draw(g, vehicleLook('car', 4, false, 3), 8.4, 9.85);
}

let trip: Trip | undefined, change: Change | undefined;
let flightRate = 0, lotSize: Size = 3, swapPending = false;
const flock: SheepState[] = [];
const puff = document.createElement('canvas');
puff.width = puff.height = 96;
const puffContext = puff.getContext('2d')!;
const haze = puffContext.createRadialGradient(48, 48, 0, 48, 48, 48);
haze.addColorStop(0, SAND_COLORS[0]);
haze.addColorStop(0.48, rgbCss(hexRgb(SAND_COLORS[1]), 0.8));
haze.addColorStop(1, rgbCss(hexRgb(SAND_COLORS[2]), 0));
puffContext.fillStyle = haze;
puffContext.fillRect(0, 0, 96, 96);
const dust = Array.from({ length: 44 }, (_, i) => ({
  x: hash01(i, 6, 21), y: hash01(i, 4, 22), lift: hash01(i, 19, 23) + 0.4,
}));

function lot(model: Model, stage: number) {
  draw(background, farmLook(models[model], lotSize, stage, 0), 6 - lotSize, 10 - lotSize);
}

export function showLot(plot: Plot, scene: Scene | null, empty: boolean, night: boolean, elapsed: number) {
  const { width, height } = field.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio, 2);
  const span = Math.max(30, Math.min(width / 5.1, height / 3.9, 230));
  const { size, kind } = plot;
  const x = field.offsetLeft + width / 2 + span * 2;
  const y = field.offsetTop + height * 0.51 - span * (16 - size) / 4;
  const w = Math.round(map.clientWidth * dpr), h = Math.round(map.clientHeight * dpr);
  if (dark !== night || tile !== span || x !== ox || y !== oy || background.canvas.width !== w || background.canvas.height !== h) {
    if (dark !== night) sprites.clear();
    tile = span; ox = x; oy = y; dark = night;
    for (const g of [background, foreground]) {
      g.canvas.width = w;
      g.canvas.height = h;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  village();
  lotSize = size;
  field.style.setProperty('--plot-width', `${size * tile}px`);
  const farm = { x: 6 - size, y: 10 - size, size, facing: 0 };
  change = trip = undefined;
  swapPending = false;
  foreground.clearRect(0, 0, map.clientWidth, map.clientHeight);
  if (empty) return;
  if (scene?.result) {
    if (!reduced.matches) change = planChange(farm, 22);
    swapPending = !!change && elapsed < swapMs;
    if (swapPending) lot('sheep', STAGE.GROWN);
    else lot('mill', 0);
  } else {
    const receipt = scene?.farm.receipts.at(-1);
    if (receipt && !reduced.matches && elapsed < tripMs) {
      const x = receipt.partnerType === BT.SHOP ? shopX : houseX;
      const start = gateTiles(farm).at(-1)![0];
      const route = Array.from({ length: x - start + 1 }, (_, i) => [start + i, 10] as const);
      trip = planTrip({ farm, partner: { x, y: 9, size: 1 }, route, count: flockSize(size),
        item: receipt.itemId === 'secondhand-fiddle' ? ITEM_ART.SECONDHAND_FIDDLE : ITEM_ART.NONE });
      flightRate = tripDuration(trip) / tripMs;
    }
    lot(kind, trip ? STAGE.FLOCK_AWAY : scene?.farm.stage ?? STAGE.GROWN);
  }
  animateLot(elapsed);
}

export function animateLot(elapsed: number) {
  if (!trip && !change) return;
  const g = foreground;
  g.clearRect(0, 0, map.clientWidth, map.clientHeight);
  let n = 0;
  if (trip) {
    if (elapsed >= tripMs) {
      village();
      lot('sheep', STAGE.GROWN);
      trip = undefined;
      return;
    }
    n = sampleTrip(trip, elapsed * flightRate, flock);
  }
  if (change) {
    if (swapPending && elapsed >= swapMs) {
      village();
      lot('mill', 0);
      swapPending = false;
    }
    const t = elapsed / 1000;
    if (t >= CHANGE.END) { change = undefined; return; }
    n = sampleChange(change, t, flock);
    if (t < 1.5) {
      const rise = Math.min(1, t / CHANGE.SWAP);
      g.globalAlpha = rise * (1 - t / 1.5) * (dark ? 0.55 : 1);
      const span = (0.38 + rise * 0.5 + t * 0.23) * tile;
      for (const d of dust) {
        const x = 6 - lotSize * d.x, y = 10 - lotSize * d.y;
        g.drawImage(puff, xAt(x, y) - span / 2, yAt(x, y) - d.lift * t * tile - span / 2, span, span);
      }
    }
  }
  for (let i = 0; i < n; i++) {
    const s = flock[i];
    g.globalAlpha = s.alpha;
    draw(g, sheepLook(s.dir, s.frame, s.carry), s.x - 0.5, s.y - 0.5, s.z);
    // The art preview supplies the fiddle. Use a tiny wrapped parcel for the cards.
    if (i === 0 && trip?.item === ITEM_ART.NONE &&
        elapsed * flightRate >= dealTime(trip) && elapsed * flightRate < trip.total / SPEED + VISIT) {
      g.save();
      g.translate(xAt(s.x, s.y), yAt(s.x, s.y) - (s.z + 0.13) * tile * ZK);
      g.rotate(0.45);
      g.fillStyle = tint(CAR_COLORS[0]);
      g.fillRect(-tile * 0.05, -tile * 0.025, tile * 0.1, tile * 0.05);
      g.fillStyle = tint(SAND_COLORS[0]);
      g.fillRect(-tile * 0.01, -tile * 0.025, tile * 0.02, tile * 0.05);
      g.restore();
    }
  }
  g.globalAlpha = 1;
}
