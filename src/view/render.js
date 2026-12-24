/* WebGL2 renderer with Canvas fallback. The camera looks at the map from one of four sides. "View" coordinates (a, b)
   are world coordinates turned by the view rotation, so the screen always shows +a toward the
   lower right and +b toward the lower left. Under the isometric canvas transform a point at
   height z is drawn at view position (a - K2 z, b - K2 z).

   Ground is drawn first in batches (map sides, water, banks, what lies under bridges, sloped land,
   roads, shadows, foundations); slopes never hide what is behind them (see HEIGHT_STEP). Then
   sprites go in depth order, diagonal by diagonal: buildings wider than one tile are cut into
   half-tile columns, each drawn at the depth of the front-most footprint tile in that column, so
   any footprint size sorts correctly against its neighbours. Bridge railings are sprites too, on
   either side of the cars (bridges.ts). Overlays and previews go last, except the happiness
   view's wash, which goes with each home (washOf). */
import { clamp, convexHull, hash01, hexRgb, mixRgb, mulberry32, pointInPoly, rgbCss, rotRectX, rotRectY, rotX, rotY, scaleRgb, unrotX, unrotY } from '../core/util.js';
import { BASE_Z, BT, BUILDINGS, HEIGHT_STEP, LAND_Z, MAX_HEIGHT, SEABED_Z, TERRAIN, WATER_Z, ZK, isTreeDeco } from '../core/config.js';
import { DIRS } from '../core/world.js';
import { footprintRange, groundZ, surfaceZ } from '../core/terrain.js';
import { FACE_LEFT, FACE_RIGHT, FACE_TOP, NIGHT_MIX, NIGHT_RGB, PARK_LAWN, makeCanvas, makeFireIcon, makeFlameSprite, makeGlowSprite, makeNoRoadIcon } from './sprites.js';
import { SpriteCache, pickBucket } from './sprite-cache.ts';
import { MAX_BUILDING_HEIGHT } from './building-geometry.ts';
import { CanvasBackend, FrameList, GLOW, PaintedSilhouettes } from './frame.ts';
import { WebGLScene } from './webgl-sprites.ts';
import { GROUND_TILE } from './webgl-layers.ts';
import { Scene } from './scene.ts';
import { LIGHT_DAY, spriteKey } from '../core/look.ts';
import { ABUTMENT, BridgeRails, DECK, FASCIA, PIER_STONE, SHADE, addBridgeTile, bridgeArms } from './bridges.ts';

const K2 = 2 * ZK;
export const GRASS_COLORS = ['#9dd068', '#95cb62', '#8dc55d', '#86bf58', '#7eb853', '#77b14f'];
const FOREST_COLORS = ['#80b657', '#79b052', '#72a94e', '#6ca34a', '#659c46', '#5e9542'];
export const SAND_COLORS = ['#ecdca5', '#e6d49b', '#dfcc92'];
const LAND_COLORS = GRASS_COLORS.concat(FOREST_COLORS, SAND_COLORS);
export const WATER_COLORS = ['#76c8db', '#5fb4d4', '#4ea1c9', '#4291be'];
const SKY_DAY = ['#b9dff1', '#e9f4ef'];
const SKY_NIGHT = ['#0a1330', '#1b2848'];
const WALL_COLORS = {
  turf: ['#619c47', '#4b7d37'],
  topsoil: ['#7a5a3c', '#5e442d'],
  earth: ['#a3825c', '#856849'],
  rock: ['#8a7e72', '#6d635a'],
  water: ['#4aa0cd', '#3b87b6'],
  sand: ['#dac68e', '#bea875'],
  sea: ['#6cc0d8', '#5fb4d0'],
};
// These paint their own stretch of water along the front, so the lake comes right up to it.
const OWN_WATER = new Set([BT.WATERFRONT, BT.FISH_FARM, BT.BOARDWALK]);
const FOUNDATION_COLOR = '#a49a8d';
// The ground under each kind of park lot, as its art paints it: the name of its outline in the
// cached ground and its colour (see drawParkGrounds).
const PARK_GROUNDS = {
  [BT.PARK]: ['parkLawn', PARK_LAWN],
  [BT.SPORTS_FIELD]: ['fieldLawn', '#7cc768'],
  [BT.WOODLAND_PARK]: ['woodsFloor', '#6fa856'],
  [BT.TOWN_PLAZA]: ['plazaPaving', '#cfcbc2'],
};
const SHALLOWS = ['shallows', WALL_COLORS.sea[0]];
const PARK_GROUND_LIST = [...Object.values(PARK_GROUNDS), SHALLOWS];
// Tiles a rectangle tool changes, by tool ('build' for any building).
const PREVIEW_COLORS = {
  bulldoze: 'rgba(235,80,60,0.38)',
  trees: 'rgba(70,170,80,0.42)',
  water: 'rgba(70,150,230,0.45)',
  grass: 'rgba(130,200,90,0.45)',
  sand: 'rgba(240,210,120,0.5)',
  raise: 'rgba(250,200,90,0.45)',
  lower: 'rgba(170,120,80,0.45)',
  level: 'rgba(120,170,240,0.45)',
  build: 'rgba(80,220,130,0.3)',
};
// Data view colours from low to high values: "bad" views go green to red, "good" ones red to blue.
export const OVERLAY_PALETTES = {
  bad: ['rgba(90,200,120,0.4)', 'rgba(170,215,90,0.45)', 'rgba(240,215,80,0.48)', 'rgba(245,160,60,0.52)', 'rgba(235,90,60,0.56)', 'rgba(200,40,50,0.6)'],
  good: ['rgba(200,60,60,0.42)', 'rgba(235,140,70,0.42)', 'rgba(235,210,90,0.42)', 'rgba(150,210,110,0.45)', 'rgba(80,190,130,0.48)', 'rgba(50,160,200,0.52)'],
};
OVERLAY_PALETTES.traffic = OVERLAY_PALETTES.bad;
OVERLAY_PALETTES.crime = OVERLAY_PALETTES.bad;
OVERLAY_PALETTES.smoke = OVERLAY_PALETTES.bad;
// The happiness view also washes each home in the legend's colors (the palette without its
// alpha), since the home covers the ground's tint under it (see washOf).
const WASH_COLORS = OVERLAY_PALETTES.good.map(c => c.slice(c.indexOf('(') + 1).split(',').slice(0, 3).map(Number));
const MIN_ZOOM = 10, MAX_ZOOM = 150;
// Sunlight in view space (from the left of the screen, high up), for shading slopes.
const SUN_DIR = [-0.5 / 1.1874, 0.4 / 1.1874, 1 / 1.1874];
const SHADE_LEVELS = 16;   // shading steps per land colour; index 8 is flat ground
const GROUND_CHUNK = 32;  // view tiles per side of a block of cached ground outlines
const GROUND_BUDGET = 2;  // ground images per frame before deferring optional work
const OVERLAY_BUDGET = 4; // data-view tiles brought up to date per frame
const NIGHT_FULL = Math.round(NIGHT_MIX * 64) / 64;  // night tint at full night, as render() rounds it
// Homes marked on the map (see drawHighlights): those a building about to be placed would reach,
// those it would reach for the first time, and those a City Statistics map link lists. At most
// HIGHLIGHT_CAP are marked.
export const MARK = { REACHED: 1, FIRST: 2, LISTED: 3 };
export const HIGHLIGHT_CAP = 400;
const HIGHLIGHT_STYLES = [null,
  { fill: 'rgba(80,180,255,0.26)', stroke: 'rgba(130,210,255,0.95)', width: 2.2 },
  { fill: 'rgba(255,255,255,0.36)', stroke: 'rgba(255,255,255,1)', width: 3 },
  { fill: 'rgba(255,255,255,0.3)', stroke: 'rgba(255,255,255,0.95)', width: 2.6 },
];

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.game = game;
    this.sprites = new SpriteCache(game.appearance.artFor);
    this.scene = new Scene();
    this.bridges = new BridgeRails();
    this.wtileOf = (a, b) => this.wtile(a, b);
    this.frameList = new FrameList();
    const glow = makeGlowSprite(), flame = makeFlameSprite();
    this.backend = new CanvasBackend(glow, flame, new PaintedSilhouettes(WASH_COLORS));
    this.noRoadIcon = makeNoRoadIcon();
    this.fireIcon = makeFireIcon();
    this.webgl = new URLSearchParams(window.location.search).get('renderer') === 'canvas'
      ? null : WebGLScene.create(this.sprites, { glow, flame, fireIcon: this.fireIcon, noRoadIcon: this.noRoadIcon });
    this.sprites.forTexture = !!this.webgl;
    this.toolImage = null;
    this.toolVersion = 0;
    this.dpr = 1; this.w = 1; this.h = 1;
    this.rot = 0;
    this.camU = 0; this.camV = 0;
    this.zoom = 40; this.targetZoom = 40; this.zoomFocus = null;
    this.gesture = false;
    this.v = null;
    this.N = 1;
    this.lists = [];
    this.landStyles = [];         // land fill colours by colour and shading key, for the current tint
    this.landCache = null;
    this.landOrder = null;        // shape slots of the land being drawn, sorted by key
    this.staticCache = null;
    this.overlayTiles = null;     // image tiles of the data view's tint (see drawOverlay)
    this.highlightTiles = null;   // image tiles of the homes marked on the map (see drawHighlights)
    // The marked homes: building IDs and their MARK, what they came from, and a stamp that
    // changes with them.
    this.marks = { n: 0, listed: 0, ids: new Int32Array(HIGHLIGHT_CAP), kinds: new Uint8Array(HIGHLIGHT_CAP), effect: null, stats: null, stamp: 0 };
    this.ground = null;           // image tiles of the ground at the current zoom (see drawGround)
    this.groundPrev = null;       // tiles at the zoom before, shown scaled until the new ones are drawn
    this.groundSnap = null;       // the map as the tiles show it, to find what a change touched
    this.tilePool = [];
    this.tintSets = [{ tints: new Map(), land: [] }, { tints: new Map(), land: [] }];
    this.frameNo = 0;
    this.viewNo = 0;              // changes with each frame and each ground tile drawn, for culling
    this.roadList = [];
    this.foam = [];
    this.shoreEnds = [];
    this.tints = new Map();
    this.nightMix = -1;
    this.rp = { a: 0, b: 0, h0: 0, h1: 0, h2: 0, h3: 0, dz: 0, oa: 0, ob: 0 };
    this.q = new Float64Array(8);
    const rnd = mulberry32(99);
    this.stars = Array.from({ length: 150 }, () => [rnd(), rnd() * 0.75, rnd() * 6.28, 0.6 + rnd()]);
    this.lastEvict = 0;
    this.hideOverlays = false;
    this.washing = false;         // whether this frame washes homes in their happiness (washOf)
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  // ---- View rotation and camera ----------------------------------------------

  // World tile index of view tile (a, b).
  wtile(a, b) {
    const n = this.N;
    switch (this.rot) {
      case 1: return (n - 1 - a) * n + b;
      case 2: return (n - 1 - b) * n + (n - 1 - a);
      case 3: return a * n + (n - 1 - b);
      default: return b * n + a;
    }
  }

  // Height in steps of view corner (a, b).
  vh(a, b) {
    const n = this.N, m = n + 1, h = this.game.world.h;
    switch (this.rot) {
      case 1: return h[(n - a) * m + b];
      case 2: return h[(n - b) * m + (n - a)];
      case 3: return h[a * m + (n - b)];
      default: return h[b * m + a];
    }
  }

  centerOn(x, y, z) {
    const world = this.game.world, n = world.n;
    if (z === undefined) z = surfaceZ(world, x, y);
    const a = rotX(this.rot, n, x, y), b = rotY(this.rot, n, x, y);
    this.camU = (a - b) / 2;
    this.camV = (a + b) / 4 - z * ZK;
  }

  // Turns the camera a quarter turn around the point at the centre of the screen.
  rotate(step) {
    const n = this.game.world.n;
    const c = this.pickGround(this.w / 2, this.h / 2) || this.planePoint(this.w / 2, this.h / 2, LAND_Z);
    this.rot = (this.rot + step + 4) & 3;
    this.centerOn(clamp(c.x, 0, n), clamp(c.y, 0, n), c.z);
    this.clampCamera();
  }

  fitZoom() {
    const n = this.game.world.n;
    return clamp(Math.min(this.w / n, (2 * this.h) / n) * 0.92, MIN_ZOOM, MAX_ZOOM);
  }

  // World point where the ray through screen point (sx, sy) is at height z.
  planePoint(sx, sy, z) {
    const T = this.zoom, n = this.game.world.n;
    const U = (sx - this.w / 2) / T + this.camU;
    const V = (sy - this.h / 2) / T + this.camV + z * ZK;
    const a = U + 2 * V, b = 2 * V - U;
    return { x: unrotX(this.rot, n, a, b), y: unrotY(this.rot, n, a, b), z };
  }

  // The front-most point of the visible surface under a screen point, or null off the map.
  pickGround(sx, sy) {
    const world = this.game.world, n = world.n;
    const zTop = LAND_Z + MAX_HEIGHT * HEIGHT_STEP + 0.05, zBot = WATER_Z - 0.01, steps = 32;
    const hit = (z) => {
      const p = this.planePoint(sx, sy, z);
      return p.x >= 0 && p.y >= 0 && p.x <= n && p.y <= n && surfaceZ(world, p.x, p.y) >= z;
    };
    let above = zTop;
    for (let k = 1; k <= steps; k++) {
      const z = zTop - (zTop - zBot) * k / steps;
      if (!hit(z)) { above = z; continue; }
      let below = z;
      for (let it = 0; it < 12; it++) {
        const mid = (above + below) / 2;
        if (hit(mid)) below = mid; else above = mid;
      }
      const p = this.planePoint(sx, sy, below);
      return { x: clamp(p.x, 0, n - 1e-6), y: clamp(p.y, 0, n - 1e-6), z: below };
    }
    return null;
  }

  // Screen (CSS px) to world coordinates: on the ground, or on the land plane off the map.
  toWorld(sx, sy) {
    return this.pickGround(sx, sy) || this.planePoint(sx, sy, LAND_Z);
  }

  toScreen(x, y, z) {
    const T = this.zoom, n = this.game.world.n;
    const a = rotX(this.rot, n, x, y), b = rotY(this.rot, n, x, y);
    return [this.w / 2 + ((a - b) / 2 - this.camU) * T, this.h / 2 + ((a + b) / 4 - z * ZK - this.camV) * T];
  }

  pan(dx, dy) {
    this.camU -= dx / this.zoom;
    this.camV -= dy / this.zoom;
    this.clampCamera();
  }

  zoomBy(factor, sx, sy) {
    this.targetZoom = clamp(this.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.zoomFocus = { sx, sy };
    this.gesture = true;
  }

  setZoomNow(z) {
    this.zoom = this.targetZoom = clamp(z, MIN_ZOOM, MAX_ZOOM);
    this.gesture = false;
  }

  // Immediate zoom (pinch gestures), keeping the point under (sx, sy) fixed.
  zoomAtNow(factor, sx, sy) {
    const U = (sx - this.w / 2) / this.zoom + this.camU, V = (sy - this.h / 2) / this.zoom + this.camV;
    this.zoom = this.targetZoom = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.gesture = true;
    this.camU = U - (sx - this.w / 2) / this.zoom;
    this.camV = V - (sy - this.h / 2) / this.zoom;
    this.clampCamera();
  }

  clampCamera() {
    const n = this.game.world.n;
    this.camU = clamp(this.camU, -n / 2 - 2, n / 2 + 2);
    this.camV = clamp(this.camV, -2 - MAX_HEIGHT * HEIGHT_STEP * ZK, n / 2 + 2);
  }

  updateCamera(dt) {
    if (Math.abs(this.zoom - this.targetZoom) > 0.001) {
      const f = this.zoomFocus || { sx: this.w / 2, sy: this.h / 2 };
      const U = (f.sx - this.w / 2) / this.zoom + this.camU;
      const V = (f.sy - this.h / 2) / this.zoom + this.camV;
      const k = 1 - Math.exp(-dt * 16);
      this.zoom += (this.targetZoom - this.zoom) * k;
      if (Math.abs(this.zoom - this.targetZoom) < 0.01) this.zoom = this.targetZoom;
      this.camU = U - (f.sx - this.w / 2) / this.zoom;
      this.camV = V - (f.sy - this.h / 2) / this.zoom;
      this.clampCamera();
    }
  }

  // ---- Transforms and helpers ------------------------------------------

  setIso(z) {
    const v = this.v, d = this.dpr;
    this.ctx.setTransform(v.hw * d, v.hq * d, -v.hw * d, v.hq * d, v.ox * d, (v.oy - z * v.zk) * d);
  }

  setScreen() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  // Screen position of view point (a, b) at height z.
  P(a, b, z) {
    const v = this.v;
    return [v.ox + (a - b) * v.hw, v.oy + (a + b) * v.hq - z * v.zk];
  }

  // Ground colour with a shading factor and the current night tint, cached.
  tint(hex, f) {
    const key = f === 1 ? hex : hex + f;
    let c = this.tints.get(key);
    if (c === undefined) {
      let rgb = hexRgb(hex);
      if (f !== 1) rgb = scaleRgb(rgb, f);
      if (this.nightMix > 0) rgb = mixRgb(rgb, NIGHT_RGB, this.nightMix);
      c = rgbCss(rgb);
      this.tints.set(key, c);
    }
    return c;
  }

  list(i) {
    while (this.lists.length <= i) this.lists.push([]);
    return this.lists[i];
  }
  clearLists(count) {
    for (let i = 0; i < count; i++) this.list(i).length = 0;
  }

  onScreen(a, b, below) {
    const v = this.v;
    const sx = v.ox + (a - b) * v.hw, sy = v.oy + (a + b) * v.hq;
    return sx > -v.T && sx < this.w + v.T && sy > -v.T - v.zk && sy < this.h + v.T + below + this.liftPx;
  }

  // View tiles that can show in a w × h (CSS px) area drawn with view v, or null.
  rangeFor(v, w, h) {
    const n = this.N, T = v.T, m = T;
    const zTop = LAND_Z + MAX_HEIGHT * HEIGHT_STEP + 0.2, extra = (MAX_BUILDING_HEIGHT + 0.5) * ZK * T;
    const pts = [[-m, -m, BASE_Z], [w + m, -m, BASE_Z], [-m, h + m + extra, zTop], [w + m, h + m + extra, zTop]];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [sx, sy, z] of pts) {
      const U = (sx - v.ox) / T, V = (sy - v.oy) / T + z * ZK;
      const a = U + 2 * V, b = 2 * V - U;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const r = {
      a0: Math.max(0, Math.floor(a0) - 1), a1: Math.min(n - 1, Math.ceil(a1) + 1),
      b0: Math.max(0, Math.floor(b0) - 1), b1: Math.min(n - 1, Math.ceil(b1) + 1),
    };
    return r.a0 <= r.a1 && r.b0 <= r.b1 ? r : null;
  }

  visibleRange() { return this.rangeFor(this.v, this.w, this.h); }

  // ---- Frame -----------------------------------------------------------

  render(dt) {
    const game = this.game, ctx = this.ctx;
    this.updateCamera(dt);
    this.N = game.world.n;
    const T = this.zoom, d = this.dpr;
    // A pinch can set a different size every frame. Reuse the settled
    // images during input, then warm just the destination, not each size
    // the animation passes through. Projection always uses the live zoom.
    this.rasterZoom = T;
    if (this.webgl && !this.hideOverlays && this.ground?.world === game.world && this.ground.rot === this.rot) {
      const next = this.gesture ? this.ground.T : this.targetZoom;
      if (next >= T / 2 && next <= 2 * T) this.rasterZoom = next;
    }
    this.gesture = false;
    // The screen origin is kept to whole device pixels, so that ground tiles sit on the pixel grid.
    const ox = Math.round((this.w / 2 - this.camU * T) * d) / d, oy = Math.round((this.h / 2 - this.camV * T) * d) / d;
    this.v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox, oy };
    this.liftPx = (MAX_HEIGHT * HEIGHT_STEP + LAND_Z) * this.v.zk;
    const night = game.nightFactor();
    const mix = Math.round(NIGHT_MIX * night * 64) / 64;
    if (mix !== this.nightMix) { this.nightMix = mix; this.tints.clear(); this.landStyles.length = 0; }
    this.frameNo++;
    this.groundBudget = GROUND_BUDGET; // shared by WebGL and any Canvas replay of this frame
    this.viewNo++;
    this.setScreen();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.frameList.clear();
    const r = this.visibleRange();
    if (r) {
      this.syncGround();
      if (night > 0.05) this.drawStreetLights(night);
    }
    this.syncMarks();
    this.washing = !this.hideOverlays && game.overlay === 'happy';
    this.drawObjects(r, night);
    // Nothing is consumed until the entire GL frame is ready. Canvas can
    // therefore replay the same list, even after a loss during submission.
    if (this.webgl && this.webgl.draw(this.frameList, this.backend, ctx, gpu => this.compose(r, night, gpu))) {
      this.backend.drawn = this.frameList.count;
    } else this.compose(r, night, null);
    const now = performance.now();
    if (now - this.lastEvict > 2000) {
      if (this.webgl) this.webgl.evict(now);
      else this.sprites.evict(now);
      this.lastEvict = now;
    }
  }

  compose(r, night, gpu) {
    const ctx = this.ctx;
    this.drawSky(night, gpu);
    if (r) {
      this.drawGround(r, gpu);
      if (!this.hideOverlays) {
        this.drawOverlay(gpu);
        this.drawHighlights(gpu);
      }
      if (gpu) gpu.objects = gpu.end;
      else {
        this.setScreen();
        this.backend.flush(this.frameList);
      }
      if (!this.hideOverlays) {
        this.drawStatusIcons(r, gpu);
        const preview = this.game.getPreview(), selected = this.game.selectedBuilding();
        if (gpu) this.toolTexture(gpu, preview, selected);
        else {
          this.drawPreview(preview);
          this.drawSelection(selected);
        }
      }
    }
    if (!gpu) this.setScreen();
    const dusk = Math.sin(Math.PI * clamp(night, 0, 1));
    if (dusk > 0.02) {
      const alpha = (0.12 * dusk).toFixed(3);
      if (gpu) gpu.tint(this.w, this.h, +alpha);
      else {
        ctx.fillStyle = `rgba(255,140,70,${alpha})`;
        ctx.fillRect(0, 0, this.w, this.h);
      }
    }
  }

  drawSky(night, gpu) {
    const ctx = this.ctx;
    const top = mixRgb(hexRgb(SKY_DAY[0]), hexRgb(SKY_NIGHT[0]), night);
    const bottom = mixRgb(hexRgb(SKY_DAY[1]), hexRgb(SKY_NIGHT[1]), night);
    if (gpu) gpu.sky(this.w, this.h, top, bottom);
    else {
      const grad = ctx.createLinearGradient(0, 0, 0, this.h);
      grad.addColorStop(0, rgbCss(top));
      grad.addColorStop(1, rgbCss(bottom));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (night > 0.3) {
      const t = this.game.clock, a = (night - 0.3) / 0.7;
      if (gpu) return gpu.starlight(this.stars, this.w, this.h, t, a);
      ctx.fillStyle = '#ffffff';
      for (const [sx, sy, ph, s] of this.stars) {
        ctx.globalAlpha = a * (0.45 + 0.35 * Math.sin(t * 1.7 + ph));
        ctx.fillRect(sx * this.w, sy * this.h, s * 1.3, s * 1.3);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---- Ground image tiles ----------------------------------------------------------

  // The ground changes only with the map, the view rotation and the zoom, yet filling its outlines
  // takes most of a frame on the GPU. So it is drawn into image tiles of GROUND_TILE device pixels,
  // which are copied to the screen: a lower layer (the sides of the map block and the water) and
  // an upper one (shore banks, bridge piers and decks, land, grid lines, roads, shadows and
  // foundations), with the ripples and foam drawn live between them. A tile is drawn by day and,
  // once needed, at night (tinted, without shadows), and the two are blended at dawn and dusk.
  // After a map change only the tiles around the change are drawn again, in all required lights
  // before either is shown. During a zoom, unchanged tiles of the zoom before stand in while the
  // new ones are drawn a few a frame.
  drawGround(r, gpu) {
    const g = this.groundTiles(), prev = g.temp ? null : this.groundPrev, ctx = this.ctx, v = this.v;
    const look = Math.min(1, this.nightMix / NIGHT_FULL), want = [look < 1, look > 0];
    const vis = this.tilesInView(g, true), holes = [], later = [];
    for (const t of vis) {
      t.used = this.frameNo;
      if ((!want[0] || t.looks[0]) && (!want[1] || t.looks[1])) continue;
      // Decide for the tile, not each light. A just-invalidated dusk tile
      // must never spend a frame in daylight while its night image waits.
      const empty = !t.looks[0] && !t.looks[1];
      const rect = empty && prev ? this.tileRect(g, t) : null;
      if (this.hideOverlays || (empty && !(rect && this.coveredBy(prev, rect)))) {
        this.paintNeeded(g, t, want, true);
      } else {
        later.push(t);
        if (empty) holes.push(rect);
      }
    }
    const old = holes.length ? this.tilesInView(prev, false) : null;
    if (!gpu) ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let layer = 0; layer < 2; layer++) {
      if (holes.length && gpu) {
        for (const t of old) {
          const q = this.tileRect(prev, t);
          for (const clip of holes) {
            if (q.x >= clip.x + clip.w || q.y >= clip.y + clip.h || q.x + q.w <= clip.x || q.y + q.h <= clip.y) continue;
            this.blitTile(prev, t, layer, want, look, gpu, clip);
          }
        }
      } else if (holes.length) {
        ctx.save();
        ctx.beginPath();
        for (const q of holes) ctx.rect(q.x, q.y, q.w, q.h);
        ctx.clip();
        for (const t of old) this.blitTile(prev, t, layer, want, look);
        ctx.restore();
      }
      for (const t of vis) this.blitTile(g, t, layer, want, look, gpu);
      if (layer === 0) {
        this.drawRipples(r, gpu);
        this.drawShore(r, 'foam', gpu);
        if (!gpu) ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    if (g.temp) { this.freeTiles(g); return; }
    // Work ahead: tiles still shown scaled or in the other light, nearest the middle first, then
    // the ring of tiles just off screen, for panning.
    if (this.groundBudget > 0 && later.length) {
      const cx = this.w / 2, cy = this.h / 2, s = g.s * v.T;
      const dist = (t) => Math.abs(v.ox + (t.i + 0.5) * s - cx) + Math.abs(v.oy + (t.j + 0.5) * s - cy);
      later.sort((p, q) => dist(p) - dist(q));
      for (const t of later) if (!this.paintNeeded(g, t, want)) break;
    } else if (this.groundBudget > 0) {
      for (const t of this.tilesInView(g, true, 1)) {
        if (t.used === this.frameNo || t.looks[0] || t.looks[1]) continue;
        if (!this.paintNeeded(g, t, want)) break;
        t.used = this.frameNo - 1;
      }
    }
    if (prev && !holes.length) { this.freeTiles(prev); this.groundPrev = null; }
    if ((this.frameNo & 15) === 0) this.evictTiles(g, vis, want);
  }

  // Lets go of the tiles of set c longest out of use, beyond those on screen (vis) and a ring of
  // tiles around them, and of a light (want) not needed for a couple of seconds.
  evictTiles(c, vis, want) {
    let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity;
    for (const t of vis) { i0 = Math.min(i0, t.i); i1 = Math.max(i1, t.i); j0 = Math.min(j0, t.j); j1 = Math.max(j1, t.j); }
    const keep = vis.length ? (i1 - i0 + 3) * (j1 - j0 + 3) : 0, all = [...c.map.values()];
    if (want) {
      for (const t of all) {
        for (let k = 0; k < 2; k++) if (!want[k] && t.looks[k] && this.frameNo - t.seen[k] > 120) { this.freeLook(t.looks[k]); t.looks[k] = null; }
      }
    }
    if (all.length <= keep) return;
    all.sort((p, q) => p.used - q.used);
    for (let k = 0; k < all.length - keep; k++) {
      if (all[k].used === this.frameNo) break;
      this.freeLook(all[k].looks[0]);
      this.freeLook(all[k].looks[1]);
      c.map.delete(this.tileKey(all[k].i, all[k].j));
    }
  }

  // Update once before street lights can request the road outlines. Both
  // renderers (including a replay after context loss) see the same change.
  syncGround() {
    const world = this.game.world, snap = this.groundSnap;
    if (!snap || snap.world !== world) {
      this.groundSnap = this.snapGround(world);
      return;
    }
    if (snap.version === world.version && !this.game.appearance.pendingShapes) return;
    const previous = snap.version, box = this.diffGround(snap, world);
    const land = this.landCache, paths = this.staticCache;
    if (!box) {
      if (land?.world === world && land.version === previous) land.version = world.version;
      if (paths?.world === world && paths.version === previous && paths.rot === this.rot) paths.version = world.version;
      return;
    }
    if (this.ground) this.dropTiles(this.ground, box);
    if (this.groundPrev) this.dropTiles(this.groundPrev, box);

    if (!box.landChanged && land?.world === world && land.version === previous) land.version = world.version;
    // A view-only reshape can leave world.version unchanged.
    if (!box.added) this.staticCache = null;
    else if (paths?.world === world && paths.version === previous && paths.rot === this.rot) {
      if (box.added.length) this.addBuildingPaths(paths, box.added);
      paths.version = world.version;
    }
  }

  // The current set of ground tiles, kept up to date with the view and the zoom.
  groundTiles() {
    const world = this.game.world, T = this.rasterZoom, grid = !!this.game.settings.grid && !this.hideOverlays;
    let g = this.ground;
    // A screenshot without the grid lines gets tiles of its own, so the cache is kept.
    if (g && this.hideOverlays && (grid !== g.grid || g.T !== T)) return Object.assign(this.newTileSet(world, T, grid), { temp: true });
    if (!g || g.world !== world || g.rot !== this.rot || g.dpr !== this.dpr || g.grid !== grid) {
      if (g) this.freeTiles(g);
      if (this.groundPrev) this.freeTiles(this.groundPrev);
      this.groundPrev = null;
      g = this.ground = this.newTileSet(world, T, grid);
    } else if (g.T !== T) {
      const off = Math.abs(Math.log2(T / g.T));
      if (this.webgl || this.zoom === this.targetZoom || off > 0.25) {
        // If the gesture reverses, the older set can still be complete
        // while the current one contains mostly placeholders.
        if (this.webgl && this.groundPrev && Math.abs(Math.log2(T / this.groundPrev.T)) <= 1) {
          this.freeTiles(g);
          if (this.groundPrev.T === T) {
            this.ground = this.groundPrev;
            this.groundPrev = null;
            return this.ground;
          }
        } else {
          if (this.groundPrev) this.freeTiles(this.groundPrev);
          this.groundPrev = off <= 1 && g.map.size ? g : null;
          if (!this.groundPrev) this.freeTiles(g);
        }
        g = this.ground = this.newTileSet(world, T, grid);
      }
    }
    return g;
  }

  newTileSet(world, T, grid) {
    return { world, rot: this.rot, dpr: this.dpr, grid, T, s: GROUND_TILE / (T * this.dpr), map: new Map(), temp: false };
  }

  tileKey(i, j) { return (i + 32768) * 65536 + (j + 32768); }

  // Tiles of set c on screen (or that far beyond its edges), made as placeholders when missing.
  tilesInView(c, make, ring) {
    const out = [];
    if (!c) return out;
    const v = this.v, s = c.s * v.T, e = ring || 0;
    const i0 = Math.floor(-v.ox / s) - e, i1 = Math.floor((this.w - v.ox) / s) + e;
    const j0 = Math.floor(-v.oy / s) - e, j1 = Math.floor((this.h - v.oy) / s) + e;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = this.tileKey(i, j);
        let t = c.map.get(key);
        if (!t && make) c.map.set(key, t = { i, j, looks: [null, null], seen: [0, 0], used: 0, rect: {} });
        if (t) out.push(t);
      }
    }
    return out;
  }

  // Where tile t of set c goes on screen, in whole device pixels, so that tiles meet exactly.
  tileRect(c, t) {
    const v = this.v, d = this.dpr, s = c.s * v.T;
    const x0 = Math.round((v.ox + t.i * s) * d), x1 = Math.round((v.ox + (t.i + 1) * s) * d);
    const y0 = Math.round((v.oy + t.j * s) * d), y1 = Math.round((v.oy + (t.j + 1) * s) * d);
    const q = t.rect;
    q.x = x0; q.y = y0; q.w = x1 - x0; q.h = y1 - y0;
    return q;
  }

  // Whether every tile of set c under device-pixel rectangle q has been drawn.
  coveredBy(c, q) {
    const v = this.v, d = this.dpr, s = c.s * v.T;
    // Only require the part of the old image actually visible on screen.
    const i0 = Math.floor(((Math.max(0, q.x) + 0.5) / d - v.ox) / s);
    const i1 = Math.floor(((Math.min(this.canvas.width, q.x + q.w) - 0.5) / d - v.ox) / s);
    const j0 = Math.floor(((Math.max(0, q.y) + 0.5) / d - v.oy) / s);
    const j1 = Math.floor(((Math.min(this.canvas.height, q.y + q.h) - 0.5) / d - v.oy) / s);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const t = c.map.get(this.tileKey(i, j));
        if (!t || (!t.looks[0] && !t.looks[1])) return false;
      }
    }
    return true;
  }

  // Copies one layer of tile t to the screen: by day, at night, or the two blended at dusk. A
  // tile drawn in only one light stands in for the other until that is drawn too.
  blitTile(c, t, layer, want, look, gpu, clip) {
    const l0 = t.looks[0], l1 = t.looks[1];
    if (!l0 && !l1) return;
    const ctx = this.ctx, q = this.tileRect(c, t), day = l0 && (want[0] || !l1);
    if (day) {
      if (l0[layer]) {
        if (gpu) gpu.tile(l0, layer, q, 1, clip);
        else ctx.drawImage(l0[layer], q.x, q.y, q.w, q.h);
      }
      t.seen[0] = this.frameNo;
    }
    if (l1 && (want[1] || !day)) {
      if (gpu && l1[layer]) gpu.tile(l1, layer, q, day ? look : 1, clip);
      else if (l1[layer]) {
        ctx.globalAlpha = day ? look : 1;
        ctx.drawImage(l1[layer], q.x, q.y, q.w, q.h);
        ctx.globalAlpha = 1;
      }
      t.seen[1] = this.frameNo;
    }
  }

  // Charge both lights together. A visible hole can't wait, but its work replaces
  // prefetching. Both paints share the projection, culling and sorted land outlines.
  paintNeeded(c, t, want, required = false) {
    const day = want[0] && !t.looks[0], night = want[1] && !t.looks[1];
    const cost = Number(day) + Number(night);
    if (!required && cost > this.groundBudget) return false;
    this.groundBudget -= cost;
    const css = GROUND_TILE / c.dpr, T = c.T;
    const keep = [this.ctx, this.v, this.w, this.h, this.liftPx, this.nightMix, this.tints, this.landStyles];
    const v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox: -t.i * css, oy: -t.j * css };
    this.v = v;
    this.w = this.h = css;
    this.liftPx = (MAX_HEIGHT * HEIGHT_STEP + LAND_Z) * v.zk;
    this.viewNo++;
    const r = this.rangeFor(v, css, css), has = r && this.groundContent(r);
    const land = has?.upper ? this.visibleLand(r) : null;
    if (day) t.looks[0] = this.renderTile(c, r, 0, has?.lower, land);
    if (night) t.looks[1] = this.renderTile(c, r, 1, has?.lower, land);
    [this.ctx, this.v, this.w, this.h, this.liftPx, this.nightMix, this.tints, this.landStyles] = keep;
    this.viewNo++;
    return true;
  }

  // One lighting state: [lower layer, upper layer], either left out when empty.
  renderTile(c, r, k, lower, land) {
    this.nightMix = k ? NIGHT_FULL : 0;
    this.tints = this.tintSets[k].tints;
    this.landStyles = this.tintSets[k].land;
    const out = [null, null];
    if (lower) {
      out[0] = this.tileCanvas();
      this.ctx = out[0].getContext('2d');
      this.drawWalls(r);
      this.drawWater(r);
    }
    if (land) {
      out[1] = this.tileCanvas();
      this.ctx = out[1].getContext('2d');
      this.drawShore(r, 'banks');
      this.drawBridgeWorks();
      this.drawLand(land);
      this.drawParkGrounds();
      if (c.grid) this.drawGrid(r);
      this.drawRoads();
      if (!k) this.drawShadows(r, 0);
      this.drawFoundations();
    }
    return out;
  }

  // Which layers a tile showing view range r has anything in.
  groundContent(r) {
    const world = this.game.world, N = this.N;
    let lower = false, upper = false;
    const below = (LAND_Z - BASE_Z) * this.v.zk;
    for (let b = r.b0; b <= r.b1 && !(lower && upper); b++) {
      for (let a = r.a0; a <= r.a1; a++) {
        const i = this.wtile(a, b);
        if (!lower && (a === N - 1 || b === N - 1) && this.onScreen(a, b, below)) lower = true;
        if (world.terrain[i] === TERRAIN.WATER) {
          if (!lower && this.onScreen(a, b, 0)) lower = true;
          if (world.road[i]) upper = true;
        }
        else upper = true;
        if (lower && upper) break;
      }
    }
    return { lower, upper };
  }

  tileCanvas() {
    const c = this.tilePool.pop() || makeCanvas(GROUND_TILE, GROUND_TILE), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, GROUND_TILE, GROUND_TILE);
    return c;
  }

  freeLook(look) {
    if (!look) return;
    this.webgl?.release(look);
    for (const c of look) if (c && this.tilePool.length < 16) this.tilePool.push(c);
  }

  freeTiles(c) {
    for (const t of c.map.values()) { this.freeLook(t.looks[0]); this.freeLook(t.looks[1]); }
    c.map.clear();
  }

  // The map as the ground tiles show it.
  snapGround(world) {
    this.game.appearance.beginGround();
    return {
      world, version: world.version, terrain: world.terrain.slice(), deco: world.deco.slice(), road: world.road.slice(),
      bld: world.bld.slice(), waterDist: world.waterDist.slice(), shade: world.shade.slice(), h: world.h.slice(),
    };
  }

  // The world tiles that changed since snapshot s (which is brought up to date), as a box, or null.
  diffGround(s, world) {
    const n = world.n, m = n + 1;
    let x0 = n, y0 = n, x1 = -1, y1 = -1;
    let landChanged = false, added = [];
    if (s.version !== world.version) {
      for (const key of ['terrain', 'deco', 'road', 'bld', 'waterDist', 'shade']) {
        const was = s[key], now = world[key];
        for (let i = 0; i < was.length; i++) {
          if (was[i] === now[i]) continue;
          const x = i % n, y = (i / n) | 0;
          if (key === 'terrain' || key === 'shade' || (key === 'deco' && isTreeDeco(was[i]) !== isTreeDeco(now[i]))) landChanged = true;
          // Only additions can extend existing paths. Changed road connections,
          // removals, replacements and terraforming need a full retrace.
          if (key === 'terrain' || key === 'road' || (key === 'bld' && was[i])) added = null;
          if (key === 'bld' && added) {
            const b = world.buildings.get(now[i]);
            if (b.x === x && b.y === y) added.push(b);
          }
          was[i] = now[i];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      for (let i = 0; i < s.h.length; i++) {
        if (s.h[i] === world.h[i]) continue;
        landChanged = true;
        added = null;
        s.h[i] = world.h[i];
        const x = i % m, y = (i / m) | 0;
        x0 = Math.min(x0, Math.max(0, x - 1)); x1 = Math.max(x1, Math.min(n - 1, x));
        y0 = Math.min(y0, Math.max(0, y - 1)); y1 = Math.max(y1, Math.min(n - 1, y));
      }
    }
    if (this.game.appearance.consumeReshapes(s.version, b => {
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.size - 1); y1 = Math.max(y1, b.y + b.size - 1);
    })) added = null;
    s.version = world.version;
    return x1 < 0 ? null : { x0, y0, x1, y1, landChanged, added };
  }

  // Forgets the tiles of set c that can show world tiles in box (plus room for shadows, banks,
  // the sides of the map and the shading of neighbouring tiles).
  dropTiles(c, box) {
    const n = this.game.world.n, rot = this.rot, M = 4;
    const x0 = Math.max(0, box.x0 - M), y0 = Math.max(0, box.y0 - M), x1 = Math.min(n, box.x1 + 1 + M), y1 = Math.min(n, box.y1 + 1 + M);
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const a = rotX(rot, n, x, y), b = rotY(rot, n, x, y);
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const zTop = LAND_Z + MAX_HEIGHT * HEIGHT_STEP + 0.2;
    const mx0 = (a0 - b1) / 2, mx1 = (a1 - b0) / 2, my0 = (a0 + b0) / 4 - zTop * ZK, my1 = (a1 + b1) / 4 - BASE_Z * ZK;
    const i0 = Math.floor(mx0 / c.s), i1 = Math.floor(mx1 / c.s), j0 = Math.floor(my0 / c.s), j1 = Math.floor(my1 / c.s);
    for (const [key, t] of c.map) {
      if (t.i < i0 || t.i > i1 || t.j < j0 || t.j > j1) continue;
      this.freeLook(t.looks[0]);
      this.freeLook(t.looks[1]);
      c.map.delete(key);
    }
  }

  // Sides of the map block facing the camera, as layered soil, rock and water bands.
  drawWalls(r) {
    const N = this.N, world = this.game.world, ctx = this.ctx;
    const showRight = r.a1 >= N - 1, showLeft = r.b1 >= N - 1;
    if (!showRight && !showLeft) return;
    const below = (LAND_Z - BASE_Z) * this.v.zk;
    const order = ['turf', 'topsoil', 'sand', 'water', 'earth', 'rock'];
    const paths = {};
    // A band between heights top (at both ends, following the ground) and bottom.
    const band = (name, side, a0, b0, a1, b1, t0, t1, u0, u1) => {
      const key = name + side;
      const p = paths[key] || (paths[key] = new Path2D());
      p.moveTo(a0 - K2 * t0, b0 - K2 * t0);
      p.lineTo(a1 - K2 * t1, b1 - K2 * t1);
      p.lineTo(a1 - K2 * u1, b1 - K2 * u1);
      p.lineTo(a0 - K2 * u0, b0 - K2 * u0);
      p.closePath();
    };
    const lap = 0.015;
    const segment = (side, a0, b0, a1, b1, i, h0, h1) => {
      const t = world.terrain[i];
      if (t === TERRAIN.WATER) {
        band('water', side, a0, b0, a1, b1, WATER_Z, WATER_Z, SEABED_Z - lap, SEABED_Z - lap);
        band('earth', side, a0, b0, a1, b1, SEABED_Z, SEABED_Z, -0.5 - lap, -0.5 - lap);
      } else {
        const z0 = LAND_Z + h0 * HEIGHT_STEP, z1 = LAND_Z + h1 * HEIGHT_STEP;
        if (t === TERRAIN.SAND) band('sand', side, a0, b0, a1, b1, z0, z1, -0.14 - lap, -0.14 - lap);
        else {
          band('turf', side, a0, b0, a1, b1, z0, z1, z0 - 0.04 - lap, z1 - 0.04 - lap);
          band('topsoil', side, a0, b0, a1, b1, z0 - 0.04, z1 - 0.04, -0.14 - lap, -0.14 - lap);
        }
        band('earth', side, a0, b0, a1, b1, -0.14, -0.14, -0.5 - lap, -0.5 - lap);
      }
      band('rock', side, a0, b0, a1, b1, -0.5, -0.5, BASE_Z, BASE_Z);
    };
    if (showRight) {
      for (let b = r.b0; b <= r.b1; b++) {
        if (!this.onScreen(N - 1, b, below)) continue;
        segment(1, N, b, N, b + 1, this.wtile(N - 1, b), this.vh(N, b), this.vh(N, b + 1));
      }
    }
    if (showLeft) {
      for (let a = r.a0; a <= r.a1; a++) {
        if (!this.onScreen(a, N - 1, below)) continue;
        segment(0, a, N, a + 1, N, this.wtile(a, N - 1), this.vh(a, N), this.vh(a + 1, N));
      }
    }
    this.setIso(0);
    for (const name of order) {
      for (const side of [0, 1]) {
        const p = paths[name + side];
        if (!p) continue;
        ctx.fillStyle = this.tint(WALL_COLORS[name][side], 1);
        ctx.fill(p);
      }
    }
  }

  drawWater(r) {
    const world = this.game.world, ctx = this.ctx, v = this.v;
    this.clearLists(4);
    for (let b = r.b0; b <= r.b1; b++) {
      for (let a = r.a0; a <= r.a1; a++) {
        const i = this.wtile(a, b);
        if (world.terrain[i] !== TERRAIN.WATER || !this.onScreen(a, b, 0)) continue;
        this.list(Math.min(3, Math.max(0, world.waterDist[i] - 1))).push(a, b);
      }
    }
    this.setIso(WATER_Z);
    const e = 0.7 / v.T;
    for (let l = 0; l < 4; l++) {
      const L = this.list(l);
      if (!L.length) continue;
      ctx.beginPath();
      for (let k = 0; k < L.length; k += 2) ctx.rect(L[k] - e, L[k + 1] - e, 1 + 2 * e, 1 + 2 * e);
      ctx.fillStyle = this.tint(WATER_COLORS[l], 1);
      ctx.fill();
    }
  }

  // Drifting ripples on the water, drawn every frame over the cached ground's water.
  drawRipples(r, gpu) {
    const world = this.game.world, ctx = this.ctx, v = this.v;
    if (v.T < 16) return;
    const t = this.game.clock;
    let any = false;
    const alpha = (0.28 * (1 - this.nightMix)).toFixed(3);
    if (!gpu) {
      this.setIso(WATER_Z);
      ctx.beginPath();
    }
    for (let b = r.b0; b <= r.b1; b++) {
      for (let a = r.a0; a <= r.a1; a++) {
        if (world.terrain[this.wtile(a, b)] !== TERRAIN.WATER || !this.onScreen(a, b, 0)) continue;
        any = true;
        for (let j = 0; j < 2; j++) {
          const h = hash01(a * 2 + j, b, 7);
          const ph = (t * 0.06 + h) % 1;
          const len = 0.24 * Math.sin(ph * Math.PI);
          const wa = a + 0.12 + ((h * 13.7) % 0.62), wb = b + ph;
          if (gpu) this.waterStroke(gpu, wa, wb, len, -len * 0.25, 2.8 / v.T, +alpha, j === 1);
          else {
            ctx.moveTo(wa, wb);
            ctx.lineTo(wa + len, wb - len * 0.25);
          }
        }
      }
    }
    if (!any || gpu) return;
    ctx.lineWidth = 2.8 / v.T;
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.stroke();
  }

  waterStroke(gpu, a, b, da, db, width, alpha, second = false) {
    const v = this.v;
    gpu.stroke(v.ox + (a - b) * v.hw, v.oy + (a + b) * v.hq - WATER_Z * v.zk, v.T, da, db, width, alpha, second);
  }

  // Low banks where land meets water in front of it ('banks', in the cached ground), or the foam
  // along their base ('foam', drawn every frame, under the banks).
  drawShore(r, part, gpu) {
    const world = this.game.world, ctx = this.ctx, N = this.N, terrain = world.terrain, banks = part === 'banks';
    const paths = {};
    const foam = this.foam, ends = this.shoreEnds;
    foam.length = ends.length = 0;
    const face = (name, side, a0, b0, a1, b1, t0, t1, u0, u1) => {
      const key = name + side;
      const p = paths[key] || (paths[key] = new Path2D());
      p.moveTo(a0 - K2 * t0, b0 - K2 * t0);
      p.lineTo(a1 - K2 * t1, b1 - K2 * t1);
      p.lineTo(a1 - K2 * u1, b1 - K2 * u1);
      p.lineTo(a0 - K2 * u0, b0 - K2 * u0);
      p.closePath();
    };
    const bank = (side, sand, a0, b0, a1, b1, h0, h1, sea) => {
      const z0 = LAND_Z + h0 * HEIGHT_STEP, z1 = LAND_Z + h1 * HEIGHT_STEP, wz = WATER_Z - 0.02;
      if (sea || sand) face(sea ? 'sea' : 'sand', side, a0, b0, a1, b1, z0, z1, wz, wz);
      else {
        face('turf', side, a0, b0, a1, b1, z0, z1, z0 - 0.05, z1 - 0.05);
        face('topsoil', side, a0, b0, a1, b1, z0 - 0.04, z1 - 0.04, wz, wz);
      }
    };
    for (let b = r.b0; b <= r.b1; b++) {
      let leftEnd = -1;
      for (let a = r.a0; a <= r.a1; a++) {
        const i = this.wtile(a, b), t = terrain[i];
        if (t === TERRAIN.WATER || !this.onScreen(a, b, 0)) continue;
        const right = a < N - 1 && terrain[this.wtile(a + 1, b)] === TERRAIN.WATER;
        const left = b < N - 1 && terrain[this.wtile(a, b + 1)] === TERRAIN.WATER;
        if (!right && !left) continue;
        const sand = t === TERRAIN.SAND, own = this.ownWater(i);
        if (right) {
          if (banks) bank(1, sand, a + 1, b, a + 1, b + 1, this.vh(a + 1, b), this.vh(a + 1, b + 1), own);
          // Join continuous runs so adjacent GPU caps don't brighten twice.
          if (own) ends[a] = -1;
          else if (gpu && foam[ends[a]] === b) foam[ends[a]]++;
          else {
            foam.push(a + 1.05, b, a + 1.05, b + 1);
            ends[a] = foam.length - 1;
          }
        }
        if (left) {
          if (banks) bank(0, sand, a, b + 1, a + 1, b + 1, this.vh(a, b + 1), this.vh(a + 1, b + 1), own);
          if (own) leftEnd = -1;
          else if (gpu && foam[leftEnd] === a) foam[leftEnd]++;
          else {
            foam.push(a, b + 1.05, a + 1, b + 1.05);
            leftEnd = foam.length - 2;
          }
        }
      }
    }
    if (!banks) {
      if (!foam.length) return;
      const alpha = ((0.35 + 0.12 * Math.sin(this.game.clock * 1.6)) * (1 - this.nightMix)).toFixed(3);
      if (gpu) {
        for (let k = 0; k < foam.length; k += 4) {
          const a = foam[k], b = foam[k + 1];
          this.waterStroke(gpu, a, b, foam[k + 2] - a, foam[k + 3] - b, 0.07, +alpha);
        }
        return;
      }
      this.setIso(WATER_Z);
      ctx.beginPath();
      for (let k = 0; k < foam.length; k += 4) { ctx.moveTo(foam[k], foam[k + 1]); ctx.lineTo(foam[k + 2], foam[k + 3]); }
      ctx.lineWidth = 0.07;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
      ctx.stroke();
      return;
    }
    this.setIso(0);
    for (const name of ['turf', 'topsoil', 'sand', 'sea']) {
      for (const side of [0, 1]) {
        const p = paths[name + side];
        if (!p) continue;
        ctx.fillStyle = this.tint(WALL_COLORS[name][side], 1);
        ctx.fill(p);
      }
    }
  }

  // ---- Cached ground outlines -------------------------------------------------

  // An empty cache of ground outlines for the current map and view: blocks of GROUND_CHUNK view
  // tiles, each with bounds in iso units at height 0 for culling. The bounds leave room for high
  // ground, which is drawn further up the screen, and for shadows and big buildings that reach
  // past the block.
  newGround(world, band) {
    const N = this.N, cn = Math.ceil(N / GROUND_CHUNK), lift = K2 * (LAND_Z + MAX_HEIGHT * HEIGHT_STEP), m = 7;
    const chunks = [];
    for (let cb = 0; cb < cn; cb++) {
      for (let ca = 0; ca < cn; ca++) {
        const a0 = ca * GROUND_CHUNK, b0 = cb * GROUND_CHUNK;
        const a1 = Math.min(N, a0 + GROUND_CHUNK), b1 = Math.min(N, b0 + GROUND_CHUNK);
        chunks.push({ p0: a0 - lift - m, p1: a1 + m, q0: b0 - lift - m, q1: b1 + m, vis: false });
      }
    }
    return { world, version: world.version, rot: this.rot, band, cn, chunks };
  }

  chunkAt(g, a, b) {
    const last = this.N - 1;
    return g.chunks[((clamp(b, 0, last) / GROUND_CHUNK) | 0) * g.cn + ((clamp(a, 0, last) / GROUND_CHUNK) | 0)];
  }

  // Marks the blocks of a cache that can show on screen this frame.
  cullChunks(g) {
    if (g.view === this.viewNo) return;
    g.view = this.viewNo;
    const v = this.v;
    for (const c of g.chunks) {
      const x0 = v.ox + (c.p0 - c.q1) * v.hw, x1 = v.ox + (c.p1 - c.q0) * v.hw;
      const y0 = v.oy + (c.p0 + c.q0) * v.hq, y1 = v.oy + (c.p1 + c.q1) * v.hq;
      c.vis = x1 >= 0 && x0 <= this.w && y1 >= 0 && y0 <= this.h;
    }
  }

  // Land outlines for each view tile: a flat quad, or two sloped triangles, each with a colour and
  // shading key. Tiles are drawn about 1.4 screen pixels oversized to hide seams between colours,
  // so the outlines also depend on a zoom band (half an octave wide). Each quad and triangle is
  // filled on its own: the canvas draws many small convex shapes far faster than a few large
  // outlines made of many parts.
  landCacheFor() {
    const world = this.game.world, band = Math.floor(Math.log2(this.v.T) * 2), old = this.landCache;
    if (old && old.world === world && old.version === world.version && old.rot === this.rot && old.band === band) return old;
    const N = this.N, ex = 1.4 / Math.pow(2, band / 2);
    // Two shape slots per view tile: key[s] (-1 when empty), quad[2s..2s+3] (x, y, w, h of a flat
    // tile in iso units) or tri[s] (a sloped triangle).
    const g = { world, version: world.version, rot: this.rot, band, key: new Int16Array(N * N * 2).fill(-1), quad: new Float64Array(N * N * 4), tri: new Array(N * N * 2).fill(null) };
    for (let b = 0; b < N; b++) {
      for (let a = 0; a < N; a++) {
        const i = this.wtile(a, b), t = world.terrain[i], s = (b * N + a) * 2;
        if (t === TERRAIN.WATER) continue;
        const base = t === TERRAIN.SAND ? 12 + (world.shade[i] % 3) : (isTreeDeco(world.deco[i]) ? 6 : 0) + world.shade[i];
        const h0 = this.vh(a, b), h1 = this.vh(a + 1, b), h2 = this.vh(a + 1, b + 1), h3 = this.vh(a, b + 1);
        if (h0 === h1 && h1 === h2 && h2 === h3) {
          const z = K2 * (LAND_Z + h0 * HEIGHT_STEP);
          g.key[s] = base * SHADE_LEVELS + 8;
          g.quad[s * 2] = a - z - ex;
          g.quad[s * 2 + 1] = b - z - ex;
          g.quad[s * 2 + 2] = g.quad[s * 2 + 3] = 1 + 2 * ex;
        } else if (h0 === h2) {
          this.landTri(g, s, base, a, b, h0, a + 1, b, h1, a + 1, b + 1, h2, ex);
          this.landTri(g, s + 1, base, a, b, h0, a + 1, b + 1, h2, a, b + 1, h3, ex);
        } else {
          this.landTri(g, s, base, a, b, h0, a + 1, b, h1, a, b + 1, h3, ex);
          this.landTri(g, s + 1, base, a + 1, b, h1, a + 1, b + 1, h2, a, b + 1, h3, ex);
        }
      }
    }
    this.landCache = g;
    return g;
  }

  landTri(g, s, base, a0, b0, h0, a1, b1, h1, a2, b2, h2, ex) {
    const z0 = LAND_Z + h0 * HEIGHT_STEP, z1 = LAND_Z + h1 * HEIGHT_STEP, z2 = LAND_Z + h2 * HEIGHT_STEP;
    const ux = a1 - a0, uy = b1 - b0, uz = z1 - z0, wx = a2 - a0, wy = b2 - b0, wz = z2 - z0;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const d = (nx * SUN_DIR[0] + ny * SUN_DIR[1] + nz * SUN_DIR[2]) / Math.hypot(nx, ny, nz) - SUN_DIR[2];
    g.key[s] = base * SHADE_LEVELS + 8 + clamp(Math.round(d * 36), -8, 7);
    const p = g.tri[s] = new Path2D();
    const p0a = a0 - K2 * z0, p0b = b0 - K2 * z0, p1a = a1 - K2 * z1, p1b = b1 - K2 * z1, p2a = a2 - K2 * z2, p2b = b2 - K2 * z2;
    const ca = (p0a + p1a + p2a) / 3, cb = (p0b + p1b + p2b) / 3, f = 1 + ex * 2.2;
    p.moveTo(ca + (p0a - ca) * f, cb + (p0b - cb) * f);
    p.lineTo(ca + (p1a - ca) * f, cb + (p1b - cb) * f);
    p.lineTo(ca + (p2a - ca) * f, cb + (p2b - cb) * f);
    p.closePath();
  }

  // Fill colour of a land colour and shading key, tinted for the time of day.
  landStyle(k) {
    let s = this.landStyles[k];
    if (s === undefined) s = this.landStyles[k] = this.tint(LAND_COLORS[(k / SHADE_LEVELS) | 0], 1 + ((k % SHADE_LEVELS) - 8) * 0.025);
    return s;
  }

  // Roads, building shadows, foundations and street lights: outlines that change only with the
  // map and the view rotation. Speckles on the land are added the first time they are needed.
  staticCacheFor() {
    const world = this.game.world, old = this.staticCache;
    if (old && old.world === world && old.version === world.version && old.rot === this.rot) return old;
    const g = this.newGround(world, 0), N = this.N, rot = this.rot, list = this.roadList, q = this.q;
    const P = (c, name) => c[name] || (c[name] = new Path2D());
    g.roads = false;
    g.bridges = false;
    g.speckles = false;
    g.lights = [];
    list.length = 0;
    for (let b = 0; b < N; b++) {
      for (let a = 0; a < N; a++) {
        const i = this.wtile(a, b);
        if (!world.road[i]) continue;
        const x = i % N, y = (i / N) | 0, m = world.roadMask(x, y);
        let vm = 0;
        for (let d = 0; d < 4; d++) if (m & (1 << d)) vm |= 1 << ((d + rot) & 3);
        const h0 = this.vh(a, b), h1 = this.vh(a + 1, b), h2 = this.vh(a + 1, b + 1), h3 = this.vh(a, b + 1);
        list.push(a, b, vm, world.terrain[i] === TERRAIN.WATER ? 1 : 0, h0, h1, h2, h3);
        if ((x * 7 + y * 13) % 3 === 0) g.lights.push(a, b, LAND_Z + HEIGHT_STEP * (h0 + h1 + h2 + h3) / 4);
      }
    }
    for (let k = 0; k < list.length; k += 8) {
      const a = list[k], b = list[k + 1], m = list[k + 2], c = this.chunkAt(g, a, b);
      const cnt = (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
      g.roads = true;
      if (list[k + 3]) {
        g.bridges = true;
        const land = bridgeArms(world, rot, N, a, b, this.wtileOf, DIRS)[1];
        addBridgeTile((name) => P(c, name), a, b, m, land);
      }
      this.roadShape(P(c, 'kerb'), k, 0.42, 0, 0, 0);
      this.roadShape(P(c, 'asphalt'), k, 0.32, 0.001, 0, 0);
      if (cnt === 1 || cnt === 2) {
        // Dashed centre lines on straight roads, bends and dead ends.
        const p = P(c, 'dashes');
        this.roadSetup(k, 0.002, 0, 0);
        if (m === 5 || m === 10) {
          this.roadPt(q, 0, m === 5 ? 0.5 : 0, m === 5 ? 0 : 0.5);
          this.roadPt(q, 2, m === 5 ? 0.5 : 1, m === 5 ? 1 : 0.5);
          this.dashes(p, q[0], q[1], q[2], q[3]);
        } else {
          for (let d = 0; d < 4; d++) {
            if (!(m & (1 << d))) continue;
            this.roadPt(q, 0, 0.5 + DIRS[d][0] * 0.5, 0.5 + DIRS[d][1] * 0.5);
            this.roadPt(q, 2, 0.5, 0.5);
            this.dashes(p, q[0], q[1], q[2], q[3]);
          }
        }
      } else if (cnt >= 3) {
        // Zebra crossings at junctions (always on flat ground).
        const p = P(c, 'zebra'), s = K2 * (LAND_Z + 0.002 + list[k + 4] * HEIGHT_STEP);
        const cx = a + 0.5 - s, cy = b + 0.5 - s;
        for (let d = 0; d < 4; d++) {
          if (!(m & (1 << d))) continue;
          const dx = DIRS[d][0], dy = DIRS[d][1], px = -dy, py = dx;
          for (let t = -2.5; t <= 2.5; t++) {
            const off = t * 0.075;
            p.moveTo(cx + dx * 0.33 + px * off, cy + dy * 0.33 + py * off);
            p.lineTo(cx + dx * 0.46 + px * off, cy + dy * 0.46 + py * off);
          }
        }
      }
    }

    this.addBuildingPaths(g, world.buildings.values());
    this.staticCache = g;
    return g;
  }

  // Whether tile i is a building's own stretch of water, which meets the lake on every side.
  ownWater(i) {
    const { world } = this.game, b = world.bld[i] ? world.buildings.get(world.bld[i]) : null;
    if (!b || !OWN_WATER.has(b.type)) return false;
    const dir = DIRS[world.waterSide(b.x, b.y, b.size)];
    return !!dir && world.bld[i + dir[0] + dir[1] * world.n] !== b.id;
  }

  // Shadows, the ground under park lots and the two visible sides of foundations on sloping ground.
  addBuildingPaths(g, buildings) {
    const gz = (a, b) => K2 * (LAND_Z + this.vh(a, b) * HEIGHT_STEP);
    for (const bl of buildings) {
      const s = bl.size, va = this.bva(bl), vb = this.bvb(bl), c = this.chunkAt(g, va, vb);
      const top = K2 * (LAND_Z + bl.base * HEIGHT_STEP);
      for (const hull of this.game.appearance.shadowShapes(bl, g.rot)) {
        const p = c.shadow ||= new Path2D();
        p.moveTo(va + hull[0][0] - top, vb + hull[0][1] - top);
        for (let i = 1; i < hull.length; i++) p.lineTo(va + hull[i][0] - top, vb + hull[i][1] - top);
        p.closePath();
      }
      // A park's lawn (or paving) under its sprite, so that neighboring parks join without seams.
      // Under a building's own stretch of water, more water, so that no grass shows round it.
      const own = OWN_WATER.has(bl.type), lawn = own ? SHALLOWS : PARK_GROUNDS[bl.type];
      if (lawn) {
        const p = c[lawn[0]] ||= new Path2D();
        for (let j = 0; j < s; j++) {
          for (let i = 0; i < s; i++) {
            const a = va + i, b = vb + j;
            if (own && !this.ownWater(this.wtile(a, b))) continue;
            p.moveTo(a - gz(a, b), b - gz(a, b));
            p.lineTo(a + 1 - gz(a + 1, b), b - gz(a + 1, b));
            p.lineTo(a + 1 - gz(a + 1, b + 1), b + 1 - gz(a + 1, b + 1));
            p.lineTo(a - gz(a, b + 1), b + 1 - gz(a, b + 1));
            p.closePath();
          }
        }
      }
      let low = false;
      for (let j = 0; j <= s && !low; j++) if (this.vh(va + s, vb + j) < bl.base || this.vh(va + j, vb + s) < bl.base) low = true;
      if (!low) continue;
      const right = c.foundRight ||= new Path2D(), left = c.foundLeft ||= new Path2D();
      right.moveTo(va + s - top, vb - top);
      right.lineTo(va + s - top, vb + s - top);
      for (let j = s; j >= 0; j--) right.lineTo(va + s - gz(va + s, vb + j), vb + j - gz(va + s, vb + j));
      right.closePath();
      left.moveTo(va - top, vb + s - top);
      left.lineTo(va + s - top, vb + s - top);
      for (let i = s; i >= 0; i--) left.lineTo(va + i - gz(va + i, vb + s), vb + s - gz(va + i, vb + s));
      left.closePath();
    }
  }

  // Dashes of 0.125 iso units with equal gaps along a segment, starting with a dash at its start
  // (as a dashed stroke draws each subpath).
  dashes(p, x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) return;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let s = 0; s < len; s += 0.25) {
      const e = Math.min(len, s + 0.125);
      p.moveTo(x0 + ux * s, y0 + uy * s);
      p.lineTo(x0 + ux * e, y0 + uy * e);
    }
  }

  // Speckled texture on grass and sand, three flecks a tile.
  addSpeckles(g) {
    const world = this.game.world, N = this.N;
    for (let b = 0; b < N; b++) {
      for (let a = 0; a < N; a++) {
        const i = this.wtile(a, b), t = world.terrain[i];
        if (t === TERRAIN.WATER) continue;
        const sand = t === TERRAIN.SAND, c = this.chunkAt(g, a, b);
        const p = sand ? (c.sand || (c.sand = new Path2D())) : (c.grass || (c.grass = new Path2D()));
        const s = K2 * (LAND_Z + HEIGHT_STEP * (this.vh(a, b) + this.vh(a + 1, b) + this.vh(a + 1, b + 1) + this.vh(a, b + 1)) / 4);
        for (let k = 0; k < 3; k++) {
          const h = hash01(i * 3 + k, sand ? 0x99 : 0x77, 5);
          p.rect(a + 0.08 + h * 0.84 - s, b + 0.08 + ((h * 91.3) % 0.84) - s, 0.035, 0.035);
        }
      }
    }
    g.speckles = true;
  }

  // Land in view range r: the quads and triangles in order of key, so that neighbouring fills
  // overlap along the seams the same way everywhere.
  visibleLand(r) {
    const N = this.N, key = this.landCacheFor().key;
    if (!this.landOrder || this.landOrder.length < N * N * 2) this.landOrder = new Uint32Array(N * N * 2);
    let m = 0;
    for (let b = r.b0; b <= r.b1; b++) {
      // The view range includes room for tall buildings. Don't sort and
      // submit all those off-tile fills again for every ground image.
      for (let a = r.a0; a <= r.a1; a++) {
        if (!this.onScreen(a, b, 0)) continue;
        const s = (b * N + a) * 2;
        if (key[s] >= 0) this.landOrder[m++] = key[s] * 65536 + s;
        if (key[s + 1] >= 0) this.landOrder[m++] = key[s + 1] * 65536 + s + 1;
      }
    }
    return this.landOrder.subarray(0, m).sort();
  }

  drawLand(order) {
    const ctx = this.ctx, { quad, tri } = this.landCache;
    this.setIso(0);
    let last = -1;
    for (let j = 0; j < order.length; j++) {
      const k = order[j] >>> 16, s = order[j] & 0xffff, p = tri[s];
      if (k !== last) { ctx.fillStyle = this.landStyle(k); last = k; }
      if (p) ctx.fill(p);
      else ctx.fillRect(quad[s * 2], quad[s * 2 + 1], quad[s * 2 + 2], quad[s * 2 + 3]);
    }
    if (this.v.T < 30) return;
    const s = this.staticCacheFor();
    if (!s.speckles) this.addSpeckles(s);
    this.cullChunks(s);
    ctx.fillStyle = 'rgba(40,90,30,0.16)';
    for (const c of s.chunks) if (c.vis && c.grass) ctx.fill(c.grass);
    ctx.fillStyle = 'rgba(150,120,60,0.22)';
    for (const c of s.chunks) if (c.vis && c.sand) ctx.fill(c.sand);
  }

  drawGrid(r) {
    const ctx = this.ctx;
    const z = (a, b) => K2 * (LAND_Z + this.vh(a, b) * HEIGHT_STEP);
    this.setIso(0);
    ctx.beginPath();
    for (let b = r.b0; b <= r.b1 + 1; b++) {
      ctx.moveTo(r.a0 - z(r.a0, b), b - z(r.a0, b));
      for (let a = r.a0 + 1; a <= r.a1 + 1; a++) ctx.lineTo(a - z(a, b), b - z(a, b));
    }
    for (let a = r.a0; a <= r.a1 + 1; a++) {
      ctx.moveTo(a - z(a, r.b0), r.b0 - z(a, r.b0));
      for (let b = r.b0 + 1; b <= r.b1 + 1; b++) ctx.lineTo(a - z(a, b), b - z(a, b));
    }
    ctx.lineWidth = 2.2 / this.v.T;
    ctx.lineCap = 'butt'; // a pooled tile may have drawn round-ended roads
    ctx.strokeStyle = 'rgba(20,40,20,0.14)';
    ctx.stroke();
  }

  // ---- Roads ---------------------------------------------------------------

  // Road entry k of roadList: [a, b, viewMask, water, h0, h1, h2, h3] (view corner heights).
  roadSetup(k, dz, oa, ob) {
    const L = this.roadList, rp = this.rp;
    rp.a = L[k]; rp.b = L[k + 1];
    rp.h0 = L[k + 4]; rp.h1 = L[k + 5]; rp.h2 = L[k + 6]; rp.h3 = L[k + 7];
    rp.dz = dz; rp.oa = oa; rp.ob = ob;
  }

  // Iso position of the road surface at fraction (fa, fb) across the tile set up last.
  roadPt(out, j, fa, fb) {
    const rp = this.rp;
    const z = LAND_Z + rp.dz + HEIGHT_STEP * ((rp.h0 * (1 - fa) + rp.h1 * fa) * (1 - fb) + (rp.h3 * (1 - fa) + rp.h2 * fa) * fb);
    out[j] = rp.a + fa - K2 * z + rp.oa;
    out[j + 1] = rp.b + fb - K2 * z + rp.ob;
  }

  // Adds a road's surface (half-width `half`) to path p: an arm from the centre to each
  // connected edge, and a disc at the centre where the road bends, joins or ends.
  roadShape(p, k, half, dz, oa, ob) {
    const q = this.q, vm = this.roadList[k + 2];
    this.roadSetup(k, dz, oa, ob);
    for (let d = 0; d < 4; d++) {
      if (!(vm & (1 << d))) continue;
      const dx = DIRS[d][0], dy = DIRS[d][1], px = -dy * half, py = dx * half;
      this.roadPt(q, 0, 0.5 + px, 0.5 + py);
      this.roadPt(q, 2, 0.5 + dx * 0.5 + px, 0.5 + dy * 0.5 + py);
      this.roadPt(q, 4, 0.5 + dx * 0.5 - px, 0.5 + dy * 0.5 - py);
      this.roadPt(q, 6, 0.5 - px, 0.5 - py);
      const area = (q[0] * q[3] - q[2] * q[1]) + (q[2] * q[5] - q[4] * q[3]) + (q[4] * q[7] - q[6] * q[5]) + (q[6] * q[1] - q[0] * q[7]);
      if (area >= 0) { p.moveTo(q[0], q[1]); p.lineTo(q[2], q[3]); p.lineTo(q[4], q[5]); p.lineTo(q[6], q[7]); }
      else { p.moveTo(q[6], q[7]); p.lineTo(q[4], q[5]); p.lineTo(q[2], q[3]); p.lineTo(q[0], q[1]); }
      p.closePath();
    }
    if (vm !== 5 && vm !== 10) {
      this.roadPt(q, 0, 0.5, 0.5);
      p.moveTo(q[0] + half, q[1]);
      p.arc(q[0], q[1], half, 0, Math.PI * 2);
    }
  }

  drawRoads() {
    const g = this.staticCacheFor(), ctx = this.ctx;
    if (!g.roads) return;
    this.cullChunks(g);
    this.setIso(0);
    const fill = (name, style) => {
      ctx.fillStyle = style;
      for (const c of g.chunks) if (c.vis && c[name]) ctx.fill(c[name]);
    };
    const stroke = (name, width, style) => {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      for (const c of g.chunks) if (c.vis && c[name]) ctx.stroke(c[name]);
    };
    if (g.bridges) fill('deck', this.tint(DECK, 1));
    fill('kerb', this.tint('#d4cfc5', 1));
    fill('asphalt', this.tint('#596069', 1));
    ctx.lineCap = 'butt';
    stroke('dashes', 0.035, this.tint('#f3e7bf', 1));
    stroke('zebra', 0.045, this.tint('#eeeeea', 1));
    ctx.lineCap = 'round';
  }

  // What lies under a bridge's road (bridges.ts), before the land, so that a bank in front covers
  // it: the deck's shadow and the shade under its edges on the water, the piers, the deck's
  // visible sides and the stone abutments at the banks.
  drawBridgeWorks() {
    const g = this.staticCacheFor(), ctx = this.ctx;
    if (!g.bridges) return;
    this.cullChunks(g);
    this.setIso(0);
    const fill = (name, style) => {
      ctx.fillStyle = style;
      for (const c of g.chunks) if (c.vis && c[name]) ctx.fill(c[name]);
    };
    this.fillUnion(g, 'deckShadow', `rgba(10,45,70,${(0.25 * (1 - this.nightMix)).toFixed(3)})`);
    this.fillUnion(g, 'bridgeShade', SHADE);
    this.fillUnion(g, 'pierFoam', `rgba(255,255,255,${(0.4 * (1 - this.nightMix)).toFixed(3)})`);
    fill('pierRight', this.tint(PIER_STONE, FACE_RIGHT));
    fill('pierLeft', this.tint(PIER_STONE, FACE_LEFT));
    fill('pierTop', this.tint(PIER_STONE, FACE_TOP));
    fill('fasciaRight', this.tint(FASCIA, FACE_RIGHT));
    fill('fasciaLeft', this.tint(FASCIA, FACE_LEFT));
    fill('abutmentRight', this.tint(ABUTMENT, FACE_RIGHT));
    fill('abutmentLeft', this.tint(ABUTMENT, FACE_LEFT));
    fill('abutmentTop', this.tint(ABUTMENT, FACE_TOP));
  }

  // ---- Shadows, foundations, lights ---------------------------------------------

  // View origin of a building's footprint.
  bva(b) { return rotRectX(this.rot, this.N, b.x, b.y, b.size); }
  bvb(b) { return rotRectY(this.rot, this.N, b.x, b.y, b.size); }

  // Fills one layer of translucent outlines from all visible blocks at once, so that outlines
  // from different blocks that overlap don't darken twice.
  fillUnion(g, name, style) {
    let one = null, all = null;
    for (const c of g.chunks) {
      const p = c.vis ? c[name] : null;
      if (!p) continue;
      if (!one) one = p;
      else {
        if (!all) { all = new Path2D(); all.addPath(one); }
        all.addPath(p);
      }
    }
    if (!one) return;
    this.ctx.fillStyle = style;
    this.ctx.fill(all || one);
  }

  drawShadows(r, night) {
    if (night > 0.97) return;
    const g = this.staticCacheFor();
    this.cullChunks(g);
    this.setIso(0);
    this.fillUnion(g, 'shadow', `rgba(22,34,48,${(0.2 * (1 - night)).toFixed(3)})`);
  }

  drawFoundations() {
    const g = this.staticCacheFor(), ctx = this.ctx;
    this.cullChunks(g);
    this.setIso(0);
    ctx.fillStyle = this.tint(FOUNDATION_COLOR, FACE_LEFT);
    for (const c of g.chunks) if (c.vis && c.foundLeft) ctx.fill(c.foundLeft);
    ctx.fillStyle = this.tint(FOUNDATION_COLOR, FACE_RIGHT);
    for (const c of g.chunks) if (c.vis && c.foundRight) ctx.fill(c.foundRight);
  }

  // The lawn or paving of each kind of park under its lots, one outline per kind of ground.
  drawParkGrounds() {
    const g = this.staticCacheFor(), ctx = this.ctx;
    this.cullChunks(g);
    this.setIso(0);
    for (const [name, hex] of PARK_GROUND_LIST) {
      ctx.fillStyle = ctx.strokeStyle = this.tint(hex, 1);
      ctx.lineWidth = 0.05;
      for (const c of g.chunks) if (c.vis && c[name]) {
        ctx.fill(c[name]);
        if (name === SHALLOWS[0]) ctx.stroke(c[name]); // The grass under it runs a hair past its tile.
      }
    }
  }

  drawStreetLights(night) {
    const L = this.staticCacheFor().lights, v = this.v;
    const alpha = Math.min(1, night) * 0.55, radius = 0.475, w = v.T * (2 * radius);
    for (let k = 0; k < L.length; k += 3) {
      const a = L[k] + 0.5, b = L[k + 1] + 0.5;
      const x = v.ox + (a - b) * v.hw, y = v.oy + (a + b) * v.hq - L[k + 2] * v.zk;
      if (x < -w || x > this.w + w || y < -w || y > this.h + w) continue;
      this.frameList.effect(GLOW, a, b, L[k + 2], -1, alpha * this.game.appearance.streetLight(a, b, this.rot, this.N), radius);
    }
  }

  // Data views (traffic, crime, services) tint the ground under the city. Like the ground, the tint
  // is kept in image tiles (see drawGround), which are drawn again a few a frame when the values
  // change: police and fire cover change every 8 ticks and crime every 4, and no tile is drawn
  // more than four times a second. While the zoom changes, the tiles are shown scaled. Homes
  // cover their own tiles, so the happiness view washes the homes themselves too (washOf).
  drawOverlay(gpu) {
    const game = this.game, mode = game.overlay, sim = game.sim, world = game.world;
    let c = this.overlayTiles;
    if (!mode || mode === 'none' || !sim.maps) {
      if (c) { this.freeTiles(c); this.overlayTiles = null; }
      return;
    }
    const T = this.rasterZoom;
    if (!c || c.world !== world || c.rot !== this.rot || c.dpr !== this.dpr || c.mode !== mode ||
        (c.T !== T && (this.webgl || this.zoom === this.targetZoom || Math.abs(Math.log2(T / c.T)) > 0.25))) {
      if (c) this.freeTiles(c);
      c = this.overlayTiles = Object.assign(this.newTileSet(world, T, false), { mode });
    }
    const stamp = mode === 'smoke' ? sim.smokeVersion :
      mode === 'happy' ? sim.tick * 2 + Number(!!sim.town.squirrels) :
      mode === 'police' || mode === 'fire' ? sim.tick >> 3 : (mode === 'crime' ? sim.tick >> 2 : sim.tick);
    const now = performance.now(), vis = this.tilesInView(c, true), stale = [];
    for (const t of vis) {
      t.used = this.frameNo;
      if (!t.looks[0]) this.renderOverlayTile(c, t, stamp, now);
      else if ((t.stamp !== stamp || t.version !== world.version || t.maps !== sim.maps) && now - t.built >= 250) stale.push(t);
    }
    if (stale.length) {
      const v = this.v, cx = this.w / 2, cy = this.h / 2, s = c.s * v.T;
      const dist = (t) => Math.abs(v.ox + (t.i + 0.5) * s - cx) + Math.abs(v.oy + (t.j + 0.5) * s - cy);
      stale.sort((p, q) => dist(p) - dist(q));
      for (let k = 0; k < Math.min(OVERLAY_BUDGET, stale.length); k++) this.renderOverlayTile(c, stale[k], stamp, now);
    }
    const ctx = this.ctx;
    if (!gpu) ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const t of vis) {
      const img = t.looks[0][0];
      if (!img) continue;
      const q = this.tileRect(c, t);
      if (gpu) gpu.tile(t.looks[0], 0, q, 1);
      else ctx.drawImage(img, q.x, q.y, q.w, q.h);
    }
    if ((this.frameNo & 15) === 0) this.evictTiles(c, vis, null);
  }

  // Draws the tint of tile t of data-view tile set c: one outline per colour, so that translucent
  // neighbours of the same colour show no seams.
  renderOverlayTile(c, t, stamp, now) {
    const css = GROUND_TILE / c.dpr, T = c.T, game = this.game, sim = game.sim, N = this.N, cols = 6;
    const keep = [this.ctx, this.v, this.w, this.h, this.liftPx];
    const v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox: -t.i * css, oy: -t.j * css };
    this.v = v;
    this.w = this.h = css;
    this.liftPx = (MAX_HEIGHT * HEIGHT_STEP + LAND_Z) * v.zk;
    const r = this.rangeFor(v, css, css), paths = [null, null, null, null, null, null];
    let any = false, img = null;
    if (r) {
      for (let b = r.b0; b <= r.b1; b++) {
        for (let a = r.a0; a <= r.a1; a++) {
          const i = this.wtile(a, b), val = sim.overlayValue(c.mode, i);
          if (val < 0) continue;
          const col = Math.min(cols - 1, Math.floor(val * cols));
          this.tilePath(i % N, (i / N) | 0, 0.004, paths[col] || (paths[col] = new Path2D()));
          any = true;
        }
      }
    }
    if (any) {
      img = this.tileCanvas();
      this.ctx = img.getContext('2d');
      this.setIso(0);
      const palette = OVERLAY_PALETTES[c.mode] || OVERLAY_PALETTES.good;
      for (let col = 0; col < cols; col++) {
        if (!paths[col]) continue;
        this.ctx.fillStyle = palette[col];
        this.ctx.fill(paths[col]);
      }
    }
    [this.ctx, this.v, this.w, this.h, this.liftPx] = keep;
    if (t.looks[0]) this.freeLook(t.looks[0]);
    t.looks[0] = [img];
    t.stamp = stamp;
    t.version = game.world.version;
    t.maps = sim.maps;
    t.built = now;
  }

  // The happiness view's wash over building b (see the scene walk): a home's happiness now, in
  // the color its ground tile gets (sim.overlayValue), so it follows each tick, a paused edit and a
  // squirrel visit at once. -1 for anything else or with the view off.
  washOf(b) {
    if (!this.washing || BUILDINGS[b.type].kind !== 'res') return -1;
    const happy = clamp(this.game.sim.happiness(b) / 100, 0, 0.999);
    return Math.floor(happy * WASH_COLORS.length);
  }

  // ---- Marked homes ------------------------------------------------------------------------

  // Brings the marked homes up to date with the interface: the homes a building about to be placed
  // would reach (game.ui.placementEffect), marking those it would reach first, and the homes a
  // City Statistics map link lists (game.ui.statisticsMap). The interface makes a new placement
  // reach on every move of the pointer, usually for the same homes: the marks change, and their
  // tiles are drawn again, only when the homes do. Nothing is allocated unless a map link opens.
  syncMarks() {
    const ui = this.game.ui, world = this.game.world, m = this.marks;
    const effect = ui?.placementEffect ?? null;
    let stats = ui?.statisticsMap ?? null;
    if (stats && (stats.world !== world || stats.version !== world.version)) stats = null;
    if (effect === m.effect && stats === m.stats) return;
    let changed = stats !== m.stats, n = 0;
    if (changed) {
      if (stats) {
        for (const id of stats.homeIds) {
          if (n === HIGHLIGHT_CAP) break;
          m.ids[n] = id;
          m.kinds[n++] = MARK.LISTED;
        }
      }
      m.listed = n;
    } else n = m.listed;
    if (effect) {
      const homes = effect.homeIds, firsts = effect.firstIds;
      for (let k = 0; k < homes.length && n < HIGHLIGHT_CAP; k++, n++) {
        const id = homes[k], kind = firsts.length && firsts.includes(id) ? MARK.FIRST : MARK.REACHED;
        if (n >= m.n || m.ids[n] !== id || m.kinds[n] !== kind) changed = true;
        m.ids[n] = id;
        m.kinds[n] = kind;
      }
    }
    if (n !== m.n) changed = true;
    m.n = n;
    m.effect = effect;
    m.stats = stats;
    if (changed) m.stamp++;
  }

  // Marks the homes under the city, as the data views tint it: an outline round each footprint
  // and a wash inside it, kept in image tiles of their own that are drawn again only when the
  // marks or the map change. Picking, the selection and the ground's day and night images (and
  // their blend at dusk) are untouched; the marks stay as bright at night as a data view's tint.
  drawHighlights(gpu) {
    const m = this.marks, world = this.game.world;
    let c = this.highlightTiles;
    if (!m.n) {
      if (c) { this.freeTiles(c); this.highlightTiles = null; }
      return;
    }
    const T = this.rasterZoom;
    if (!c || c.world !== world || c.rot !== this.rot || c.dpr !== this.dpr ||
        (c.T !== T && (this.webgl || this.zoom === this.targetZoom || Math.abs(Math.log2(T / c.T)) > 0.25))) {
      if (c) this.freeTiles(c);
      c = this.highlightTiles = this.newTileSet(world, T, false);
    }
    const vis = this.tilesInView(c, true), ctx = this.ctx;
    for (const t of vis) {
      t.used = this.frameNo;
      if (!t.looks[0] || t.stamp !== m.stamp || t.version !== world.version) this.renderHighlightTile(c, t);
    }
    if (!gpu) ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const t of vis) {
      const img = t.looks[0][0];
      if (!img) continue;
      const q = this.tileRect(c, t);
      if (gpu) gpu.tile(t.looks[0], 0, q, 1);
      else ctx.drawImage(img, q.x, q.y, q.w, q.h);
    }
    if ((this.frameNo & 15) === 0) this.evictTiles(c, vis, null);
  }

  // Draws the marks in tile t of set c: one outline for each kind of mark.
  renderHighlightTile(c, t) {
    const css = GROUND_TILE / c.dpr, T = c.T, m = this.marks, world = this.game.world;
    const keep = [this.ctx, this.v, this.w, this.h, this.liftPx];
    const v = { T, hw: T / 2, hq: T / 4, zk: ZK * T, ox: -t.i * css, oy: -t.j * css };
    this.v = v;
    this.w = this.h = css;
    this.liftPx = (MAX_HEIGHT * HEIGHT_STEP + LAND_Z) * v.zk;
    const r = this.rangeFor(v, css, css), paths = [null, null, null, null];
    let img = null;
    if (r) {
      for (let k = 0; k < m.n; k++) {
        const b = world.buildings.get(m.ids[k]);
        if (!b) continue;
        const va = this.bva(b), vb = this.bvb(b), s = b.size;
        if (va + s <= r.a0 || va > r.a1 || vb + s <= r.b0 || vb > r.b1) continue;
        this.footprintPath(b, paths[m.kinds[k]] ||= new Path2D());
      }
      if (paths[MARK.REACHED] || paths[MARK.FIRST] || paths[MARK.LISTED]) {
        img = this.tileCanvas();
        const g = this.ctx = img.getContext('2d');
        this.setIso(0);
        g.lineJoin = 'round';
        for (let kind = 1; kind < paths.length; kind++) {
          const p = paths[kind], style = HIGHLIGHT_STYLES[kind];
          if (!p) continue;
          g.fillStyle = style.fill;
          g.fill(p);
          g.lineWidth = style.width / T;
          g.strokeStyle = style.stroke;
          g.stroke(p);
        }
      }
    }
    [this.ctx, this.v, this.w, this.h, this.liftPx] = keep;
    if (t.looks[0]) this.freeLook(t.looks[0]);
    t.looks[0] = [img];
    t.stamp = m.stamp;
    t.version = world.version;
  }

  // Adds the outline of building b's footprint on the ground to path p (iso transform at z = 0):
  // along its north edge, down the east, back along the south and up the west.
  footprintPath(b, p) {
    const s = b.size, N = this.N, h = this.game.world.h;
    for (let k = 0; k < 4 * s; k++) {
      const side = (k / s) | 0, i = k % s;
      const x = side === 0 ? b.x + i : side === 1 ? b.x + s : side === 2 ? b.x + s - i : b.x;
      const y = side === 0 ? b.y : side === 1 ? b.y + i : side === 2 ? b.y + s : b.y + s - i;
      const z = K2 * (LAND_Z + h[y * (N + 1) + x] * HEIGHT_STEP + 0.01);
      const a = rotX(this.rot, N, x, y) - z, bb = rotY(this.rot, N, x, y) - z;
      if (k === 0) p.moveTo(a, bb); else p.lineTo(a, bb);
    }
    p.closePath();
  }

  // ---- Objects ---------------------------------------------------------------

  drawObjects(r, night) {
    const v = this.v, bucket = pickBucket(this.rasterZoom * this.dpr);
    if (r) {
      this.bridges.sync(this.game.world, this.rot, this.wtileOf, DIRS);
      this.scene.emit(this, r, this.frameList);
    }
    this.backend.begin(this.ctx, this.sprites, v, this.w, this.h, bucket, v.T / bucket, night, this.dpr);
  }

  // ---- Status icons, previews, selection -------------------------------------------

  // Like a building, the tool artwork is a texture. Keep the exact original
  // path joins and day ghosts, but upload only its bounds, only on a change.
  toolTexture(gpu, pv, selected) {
    if (!pv && !selected) { this.toolImage = null; return; }
    const v = this.v, d = this.dpr, world = this.game.world, old = this.toolImage;
    const shape = selected ? this.game.appearance.restingLook(selected) : 0;
    const sameHover = pv?.kind === 'hover' && old?.pv?.kind === 'hover' && pv.x === old.pv.x && pv.y === old.pv.y &&
      pv.size === old.pv.size && pv.type === old.pv.type && pv.ok === old.pv.ok && pv.variant === old.pv.variant;
    if (old && (old.pv === pv || sameHover) && old.selected === selected && old.shape === shape && old.world === world &&
        old.version === world.version && old.rot === this.rot && old.T === v.T && old.d === d &&
        old.ox === v.ox && old.oy === v.oy && old.w === this.w && old.h === this.h) {
      if (old.visible) gpu.tools(old.canvas, old.x, old.y, this.toolVersion);
      return;
    }
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    const include = (x, y, size, height) => {
      const a = rotRectX(this.rot, this.N, x, y, size), b = rotRectY(this.rot, this.N, x, y, size);
      const px = v.ox + (a - b) * v.hw, py = v.oy + (a + b) * v.hq;
      left = Math.min(left, px - size * v.hw);
      right = Math.max(right, px + size * v.hw);
      top = Math.min(top, py - this.liftPx - height * v.zk);
      bottom = Math.max(bottom, py + size * v.hw);
    };
    if (selected) include(selected.x, selected.y, selected.size, this.game.appearance.top(selected));
    if (pv?.kind === 'road') {
      for (const [x, y] of pv.path) include(x, y, 1, 0);
    } else if (pv?.kind === 'rect') {
      const height = pv.type ? BUILDINGS[pv.type].height : 0;
      for (const x of [pv.x0, pv.x1]) for (const y of [pv.y0, pv.y1]) include(x, y, 1, height);
      // Terraforming can also change tiles beyond the drag rectangle.
      for (const [x, y] of pv.tiles) include(x, y, 1, height);
    } else if (pv) {
      include(clamp(pv.x, 0, this.N - 1), clamp(pv.y, 0, this.N - 1), pv.size, pv.type ? BUILDINGS[pv.type].height : 0);
    }
    const pad = v.T * 0.25 + 5;
    const x = Math.max(0, Math.floor((left - pad) * d)), y = Math.max(0, Math.floor((top - pad) * d));
    const width = Math.min(this.canvas.width, Math.ceil((right + pad) * d)) - x;
    const height = Math.min(this.canvas.height, Math.ceil((bottom + pad) * d)) - y;
    const visible = width > 0 && height > 0, canvas = old?.canvas || makeCanvas(1, 1);
    const { ox, oy, T } = v;
    this.toolImage = { pv, selected, shape, world, version: world.version, rot: this.rot, T, d, ox, oy,
      w: this.w, h: this.h, canvas, visible, x, y };
    if (!visible) return;
    const ctx = this.ctx, paint = canvas.getContext('2d');
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    else { paint.resetTransform(); paint.clearRect(0, 0, width, height); }
    paint.lineJoin = ctx.lineJoin;
    paint.lineCap = ctx.lineCap;
    try {
      this.ctx = this.backend.ctx = paint;
      v.ox -= x / d; v.oy -= y / d;
      this.drawPreview(pv);
      this.drawSelection(selected);
    } finally {
      this.ctx = this.backend.ctx = ctx;
      v.ox = ox; v.oy = oy;
    }
    gpu.tools(canvas, x, y, ++this.toolVersion);
  }

  drawStatusIcons(r, gpu) {
    const world = this.game.world, ctx = this.ctx, v = this.v;
    if (v.T < 14) return;
    const size = clamp(v.T * 0.38, 12, 30);
    const bob = Math.sin(this.game.clock * 3) * 0.04;
    const pulse = 0.85 + 0.15 * Math.sin(this.game.clock * 5);
    for (const b of world.buildings.values()) {
      const burning = b.fire > 0;
      if (!burning && (b.road || !BUILDINGS[b.type].needsRoad)) continue;
      const s = b.size, va = this.bva(b), vb = this.bvb(b);
      if (va > r.a1 + 1 || vb > r.b1 + 1 || va + s < r.a0 || vb + s < r.b0) continue;
      const top = this.game.appearance.top(b);
      const p = this.P(va + s / 2, vb + s / 2, LAND_Z + b.base * HEIGHT_STEP + top + 0.3 + bob);
      if (gpu) gpu.icon(burning, p[0] - size / 2, p[1] - size / 2, size, pulse);
      else {
        ctx.globalAlpha = pulse;
        ctx.drawImage(burning ? this.fireIcon : this.noRoadIcon, p[0] - size / 2, p[1] - size / 2, size, size);
      }
    }
    if (!gpu) ctx.globalAlpha = 1;
  }

  // Adds world tile (x, y) at its ground height to path p, or to the current path (iso transform
  // at z = 0).
  tilePath(x, y, dz, p) {
    const ctx = p || this.ctx, N = this.N, h = this.game.world.h, m = N + 1;
    for (let k = 0; k < 4; k++) {
      const cx = x + (k === 1 || k === 2 ? 1 : 0), cy = y + (k >> 1);
      const s = K2 * (LAND_Z + h[cy * m + cx] * HEIGHT_STEP + (dz || 0));
      const a = rotX(this.rot, N, cx, cy) - s, b = rotY(this.rot, N, cx, cy) - s;
      if (k === 0) ctx.moveTo(a, b); else ctx.lineTo(a, b);
    }
    ctx.closePath();
  }

  // Outline of the world rectangle of tiles x0..x1, y0..y1 following the ground.
  rectOutline(x0, y0, x1, y1) {
    const ctx = this.ctx, N = this.N, h = this.game.world.h, m = N + 1;
    const pts = [];
    for (let x = x0; x <= x1 + 1; x++) pts.push([x, y0]);
    for (let y = y0 + 1; y <= y1 + 1; y++) pts.push([x1 + 1, y]);
    for (let x = x1; x >= x0; x--) pts.push([x, y1 + 1]);
    for (let y = y1; y > y0; y--) pts.push([x0, y]);
    pts.forEach(([x, y], i) => {
      const s = K2 * (LAND_Z + h[y * m + x] * HEIGHT_STEP + 0.01);
      const a = rotX(this.rot, N, x, y) - s, b = rotY(this.rot, N, x, y) - s;
      if (i === 0) ctx.moveTo(a, b); else ctx.lineTo(a, b);
    });
    ctx.closePath();
  }

  drawGhost(type, x, y, variant, alpha) {
    const world = this.game.world, def = BUILDINGS[type];
    const base = footprintRange(world, x, y, def.size)[1];
    this.setScreen();
    const ghost = this.game.appearance.ghostLook(type, x, y, variant);
    const key = spriteKey(ghost, this.rot, LIGHT_DAY);
    const a = rotRectX(this.rot, this.N, x, y, def.size), b = rotRectY(this.rot, this.N, x, y, def.size);
    this.backend.blit(this.sprites.get(key, this.backend.bucket), a, b, LAND_Z + base * HEIGHT_STEP, alpha);
  }

  drawPreview(pv) {
    if (!pv) return;
    const ctx = this.ctx, world = this.game.world, N = this.N;
    const ok = 'rgba(80,220,130,0.38)', bad = 'rgba(235,70,60,0.45)';
    this.setIso(0);
    if (pv.kind === 'road') {
      ctx.beginPath();
      pv.path.forEach(([x, y], i) => {
        const s = K2 * (groundZ(world, x + 0.5, y + 0.5) + 0.01);
        const a = rotX(this.rot, N, x + 0.5, y + 0.5) - s, b = rotY(this.rot, N, x + 0.5, y + 0.5) - s;
        if (i === 0) ctx.moveTo(a, b); else ctx.lineTo(a, b);
        if (pv.path.length === 1) ctx.lineTo(a + 0.001, b);
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.66;
      ctx.strokeStyle = 'rgba(60,66,78,0.62)';
      ctx.stroke();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.stroke();
      if (pv.blocked.length) {
        ctx.beginPath();
        for (const [x, y] of pv.blocked) this.tilePath(x, y, 0.01);
        ctx.fillStyle = bad;
        ctx.fill();
      }
      return;
    }
    if (pv.kind === 'rect') {
      ctx.beginPath();
      for (const t of pv.tiles) if (t[2]) this.tilePath(t[0], t[1], 0.01);
      ctx.fillStyle = PREVIEW_COLORS[pv.type ? 'build' : pv.tool];
      ctx.fill();
      ctx.beginPath();
      for (const t of pv.tiles) if (!t[2]) this.tilePath(t[0], t[1], 0.01);
      ctx.fillStyle = bad;
      ctx.fill();
      ctx.beginPath();
      this.rectOutline(pv.x0, pv.y0, pv.x1, pv.y1);
      ctx.lineWidth = 2.4 / this.v.T;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
      if (pv.ghosts) {
        const key = (g) => rotRectX(this.rot, N, g.x, g.y, 1) + rotRectY(this.rot, N, g.x, g.y, 1);
        const sorted = pv.ghosts.slice(0, 400).sort((p, q) => key(p) - key(q));
        for (const g of sorted) this.drawGhost(g.type, g.x, g.y, g.variant, 0.62);
      }
      return;
    }
    if (pv.kind === 'single' || pv.kind === 'hover') {
      ctx.beginPath();
      for (let j = 0; j < pv.size; j++) for (let i = 0; i < pv.size; i++) {
        if (world.inside(pv.x + i, pv.y + j)) this.tilePath(pv.x + i, pv.y + j, 0.01);
      }
      if (pv.kind === 'single' || pv.type) {
        ctx.fillStyle = pv.ok ? ok : bad;
        ctx.fill();
      }
      ctx.beginPath();
      this.rectOutline(clamp(pv.x, 0, N - 1), clamp(pv.y, 0, N - 1), clamp(pv.x + pv.size - 1, 0, N - 1), clamp(pv.y + pv.size - 1, 0, N - 1));
      ctx.lineWidth = 2.4 / this.v.T;
      ctx.strokeStyle = pv.ok === false ? 'rgba(255,120,110,0.95)' : 'rgba(255,255,255,0.9)';
      ctx.stroke();
      if (pv.type && pv.ok !== false) this.drawGhost(pv.type, pv.x, pv.y, pv.variant, 0.62);
    }
  }

  // Screen-space outline of a building, from its massing boxes.
  silhouette(b) {
    const va = this.bva(b), vb = this.bvb(b), z0 = LAND_Z + b.base * HEIGHT_STEP;
    let boxes = this.game.appearance.viewBoxes(b, this.rot);
    if (!boxes.length) boxes = [[0, 0, b.size, b.size, 0.15]];
    const pts = [];
    for (const [a0, b0, a1, b1, h] of boxes) {
      for (const [ca, cb] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]) {
        pts.push(this.P(va + ca, vb + cb, z0));
        pts.push(this.P(va + ca, vb + cb, z0 + h));
      }
    }
    return convexHull(pts);
  }

  // View diagonal (a + b) of the front-most footprint tile of building b in the screen column
  // through view a - b = u, or -1 if the footprint does not reach it. Matches the draw order.
  depthAt(b, u) {
    const s = b.size, va = this.bva(b), vb = this.bvb(b), k0 = Math.floor(u);
    let d = -1;
    for (let k = k0; k <= k0 + 1; k++) {
      if (k >= u + 1) continue;
      const a = Math.min(va + s - 1, vb + s - 1 + k);
      if (a >= va && a - k >= vb && 2 * a - k > d) d = 2 * a - k;
    }
    return d;
  }

  pickBuilding(sx, sy) {
    if (!this.v) return null;
    const u = (sx - this.v.ox) / this.v.hw;
    let best = null, bestDepth = -Infinity;
    for (const b of this.game.world.buildings.values()) {
      const depth = this.depthAt(b, u);
      if (depth <= bestDepth) continue;
      if (pointInPoly(sx, sy, this.silhouette(b))) { best = b; bestDepth = depth; }
    }
    return best;
  }

  drawSelection(b) {
    if (!b) return;
    const ctx = this.ctx;
    this.setScreen();
    const hull = this.silhouette(b);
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
}
