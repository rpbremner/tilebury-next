import { DISTRICT_TYPES } from '../core/catalog.ts';
import { BT, BUILDINGS, isTreeDeco } from '../core/config.js';
import type { TownFigures } from '../core/economy.ts';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, lookFacing, lookType, lookVariant } from '../core/look.ts';
import type { SiteOperation } from '../core/operations.ts';
import type { Building } from '../core/town.ts';
import type { World } from '../core/world.js';
import { ordinaryArt, treatedArt, withArt, type BuildingArt, type BuildingTreatment } from './building-art.ts';
import { StadiumDriver, type StadiumHost } from './arena/stadium.ts';
import { DistrictDriver } from './districts/driver.ts';
import { FLOOR, FLOOR_LOOK, groveFor, ownsWoodsLook, woodsArt } from './districts/groves.ts';
import { DISTRICT_ART, districtBuildingArt, frontFacing, STAGE, type DistrictKey } from './districts/index.ts';
import { sceneOf } from './districts/scenes.ts';
import { catalogArt, type FarmDriver, type ViewRange } from './farms/farm-driver.ts';
import { farmBuildingArt, ownsLook } from './farms/farm-sprites.ts';
import { growth, type FrameList } from './frame.ts';
import { houseArt, ownsHouseLook, type HouseDriver } from './houses/house-sprites.ts';
import { PARK_WOODED } from './sprites.js';

export const districtArt = districtBuildingArt(DISTRICT_TYPES satisfies Record<DistrictKey, number>);
const DISTRICT_KEY = new Map<number, DistrictKey>((Object.keys(DISTRICT_TYPES) as DistrictKey[]).map(key => [DISTRICT_TYPES[key], key]));
// A Park's look with its wooded art variant (sprites.js modelPark).
const WOODED = PARK_WOODED << 9;

export function stockArt(look: number): BuildingArt {
  if (ownsHouseLook(look)) return houseArt;
  // A Woodland on wooded land: its floor and the pieces drawn over it (districts/groves.ts).
  if (ownsWoodsLook(look)) return woodsArt;
  if (districtArt.owns(look)) return districtArt;
  return ownsLook(look) ? farmBuildingArt : ordinaryArt;
}

interface Host {
  readonly world: Pick<World, 'districtFront' | 'version' | 'n' | 'deco' | 'seed' | 'idx'> & { readonly buildings: ReadonlyMap<number, Building> };
  readonly clock: number;
  readonly houses: HouseDriver;
  readonly farms: FarmDriver;
  // The town's simulation: each district site's operation (src/core/operations.ts) and the job
  // markets that staff it. Previews without one show every district site open.
  readonly sim?: { readonly operations?: ReadonlyMap<number, SiteOperation>; readonly figures?: TownFigures;
    readonly maps?: { readonly poll: Float32Array; readonly traffic: Float32Array } | null };
  // The town, for a Stadium's fixtures (arena/stadium.ts) and the time of day. Without one a Stadium stands idle.
  readonly town?: StadiumHost['town'] & { readonly timeOfDay: number; readonly settings: { readonly dayNight: boolean } };
  nightFactor?(): number;
}

type Footprint = Pick<Building, 'x' | 'y' | 'size'>;
interface Applied { record: Building; definition: BuildingTreatment; art: number }

// Site state lives here and in the drivers. Painters and both sprite caches only
// see a numeric look, so two identical buildings still share one set of sprites.
export class BuildingAppearance {
  private readonly game: Host;
  private readonly models = new Map<number, BuildingArt>();
  private readonly modelIDs = new Map<BuildingTreatment, number>();
  private readonly treatments = new Map<number, Applied>();
  private readonly operated: DistrictDriver;
  private readonly stadiums: StadiumDriver;
  private readonly preview = { type: 0, x: 0, y: 0, variant: 0, look: 0 };
  private readonly changed = new Set<Building>();
  private buildings: Host['world']['buildings'] | null = null;
  private version = -1;

  constructor(game: Host) {
    this.game = game;
    this.operated = new DistrictDriver(game, {
      keyOf: type => DISTRICT_KEY.get(type),
      look: (b, key) => {
        const look = this.districtLook(key, b, b);
        return key === 'woodland_park' && this.woodedLot(b) ? look + FLOOR_LOOK : look;
      },
      grove: (b, base, prior) => {
        const world = this.game.world;
        return b.type === BT.WOODLAND_PARK && lookVariant(base) >= FLOOR
          ? groveFor(world.deco, world.n, b.x, b.y, lookFacing(base), lookVariant(base) - FLOOR, prior) : null;
      },
    }, b => this.changed.add(b));
    this.stadiums = new StadiumDriver(game);
  }

  readonly artFor = (look: number): BuildingArt => this.models.get(lookType(look)) ?? stockArt(look);

  // Use free slots at the high end of the look's type field. No catalog IDs are
  // reserved, and a slot is never reassigned while a cached sprite can refer to it.
  private modelID(b: Building, t: BuildingTreatment): number {
    const known = this.modelIDs.get(t);
    if (known !== undefined) return known;
    let art = 255;
    while (art && (BUILDINGS[art] || this.models.has(art))) art--;
    if (!art) throw new RangeError('no free building art IDs');
    this.models.set(art, treatedArt(stockArt(buildingLook(b)), Object.freeze(t)));
    this.modelIDs.set(t, art);
    return art;
  }

  // A Woodland Park over wild trees shows them where they stood, drawn over its floor with the
  // woods' own pieces and trees from sprites every such woodland shares (districts/groves.ts).
  private woodedLot(b: Building): boolean {
    const world = this.game.world, n = world.n;
    for (let j = 0; j < b.size; j++) for (let i = 0; i < b.size; i++) if (isTreeDeco(world.deco[(b.y + j) * n + b.x + i])) return true;
    return false;
  }

  // Reuse one definition for every site with this treatment. Pass null to remove
  // it. An adaptation owner reapplies it to new records after Undo or a load.
  setTreatment(b: Building, t: BuildingTreatment | null): void {
    this.syncSites();
    if (this.game.world.buildings.get(b.id) !== b) throw new Error('not a current building');
    const prior = this.treatments.get(b.id)?.definition;
    if (t === prior) return;
    if (t) {
      if (t.base !== BUILDINGS[b.type].art) throw new RangeError('treatment does not match the building model');
      this.treatments.set(b.id, { record: b, definition: t, art: this.modelID(b, t) });
    } else this.treatments.delete(b.id);
    if (t?.massing || prior?.massing) this.changed.add(b);
  }

  private syncSites(): void {
    const world = this.game.world;
    if (world.buildings === this.buildings && world.version === this.version) return;
    this.preview.look = 0;
    if (world.buildings !== this.buildings) {
      this.buildings = world.buildings;
      this.treatments.clear();
      this.operated.reset();
      this.changed.clear();
    } else {
      for (const [id, { record, definition }] of this.treatments) {
        if (world.buildings.get(id) === record && BUILDINGS[record.type].art === definition.base) continue;
        this.treatments.delete(id);
        if (definition.massing) this.changed.add(record);
      }
      this.operated.resync();
    }
    this.version = world.version;
    // Know every district site before a frame is drawn: the driver sorts a site's smoke and a
    // Woodland's woods onto the diagonals before the scene walks them.
    for (const b of world.buildings.values()) this.operated.site(b);
  }

  private districtLook(key: DistrictKey, b: Pick<Building, 'x' | 'y' | 'variant'>, site?: Building): number {
    const side = this.game.world.districtFront(DISTRICT_TYPES[key], b.x, b.y), facing = side < 0 ? 0 : frontFacing(side);
    return districtArt.look(key, b.variant, STAGE.OPEN, facing, site ? this.scene(key, site, facing) : 0);
  }

  // What the town built around a building. Previews without a simulation show it on its own.
  private scene(key: DistrictKey, b: Building, facing: number): number {
    const { sim, world } = this.game, maps = sim?.maps;
    if (!maps || DISTRICT_ART[key].scenes === 1) return 0;
    const middle = (b.y + (b.size >> 1)) * world.n + b.x + (b.size >> 1);
    return sceneOf(key, {
      world, pop: sim.figures?.pop ?? 0, smoke: () => maps.poll[middle] ?? 0,
      traffic: () => ((b as { roads?: number[] }).roads ?? []).reduce((most, r) => Math.max(most, maps.traffic[r] ?? 0), 0),
    }, b, facing);
  }

  // A Park keeps the wild trees on its lot (world.js addBuilding). Its lawn and paths go round
  // them, and the scene draws the trees over it.
  private wooded(x: number, y: number): boolean {
    const world = this.game.world, n = world.n;
    return x >= 0 && y >= 0 && x < n && y < n && isTreeDeco(world.deco[y * n + x]);
  }

  private stockLook(b: Building, resting: boolean): number {
    this.syncSites();
    const site = this.operated.site(b);
    if (site) return resting ? site.rest : site.frame;
    const look = buildingLook(b);
    return b.type === BT.PARK && this.wooded(b.x, b.y) ? look + WOODED : look;
  }

  private driver(type: number) {
    return type === BT.HOUSE ? this.game.houses : catalogArt(type) ? this.game.farms : null;
  }

  // A farm under conversion dust can still show the old model. Don't apply
  // the new model's treatment to it or let a paint-only change move its shadow.
  private apply(b: Building, look: number, geometry: boolean): number {
    const site = this.treatments.get(b.id);
    if (site?.record !== b || site.definition.base !== lookType(look) || (geometry && !site.definition.massing)) return look;
    return withArt(look, site.art);
  }

  frameLook(b: Building): number {
    const look = this.driver(b.type)?.look(b) || (b.type === BT.STADIUM ? this.stadiums.look(b) : this.stockLook(b, false));
    return this.treatments.size ? this.apply(b, look, false) : look;
  }

  restingLook(b: Building): number {
    const look = this.driver(b.type)?.restingLook(b) || this.stockLook(b, true);
    return this.treatments.size ? this.apply(b, look, true) : look;
  }

  // The light a building is drawn in at night: a district site's from its operation, a Stadium's
  // floodlit only during play, and otherwise lit while anyone lives or works there.
  frameLight(b: Building): number {
    if (b.type === BT.STADIUM) return this.stadiums.light(b);
    this.syncSites();
    const site = this.operated.site(b);
    return site ? site.light : b.occ > 0 ? LIGHT_LIT : LIGHT_DARK;
  }

  ghostLook(type: number, x: number, y: number, variant: number): number {
    if (type === BT.HOUSE) return this.game.houses.ghostLook(type, x, y, variant);
    const farm = this.game.farms.ghostLook(type, x, y, BUILDINGS[type].size);
    if (farm) return farm;
    // Canvas can request the same ghost every frame. Recheck its site only
    // after a map edit or a change of tool, position or variant.
    this.syncSites();
    const p = this.preview;
    if (p.look && type === p.type && x === p.x && y === p.y && variant === p.variant) return p.look;
    p.type = type; p.x = x; p.y = y; p.variant = variant;
    const base = buildingLook(p), key = DISTRICT_KEY.get(type);
    p.look = key ? this.districtLook(key, p) : type === BT.PARK && this.wooded(x, y) ? base + WOODED : base;
    return p.look;
  }

  scaleY(b: Building): number {
    const driver = this.driver(b.type);
    if (driver) {
      const scale = driver.scaleY(b);
      if (scale !== 1 || driver === this.game.farms) return scale;
    }
    return growth(this.game.clock - b.born);
  }

  viewBoxes(b: Building, rot: number): number[][] {
    const look = this.restingLook(b);
    return this.artFor(look).geometry.viewBoxes(look, rot);
  }

  shadowShapes(b: Building, rot: number): number[][][] {
    const look = this.restingLook(b);
    return this.artFor(look).geometry.shadowShapes(look, rot);
  }

  top(b: Building): number {
    const look = this.restingLook(b);
    return this.artFor(look).geometry.top(look);
  }

  // A fresh snapshot already includes every treatment applied before the first draw.
  beginGround(): void {
    this.syncSites();
    this.changed.clear();
  }

  get pendingShapes(): boolean { return this.changed.size !== 0; }

  // The renderer has one ground snapshot for both zooms. Process both drivers
  // even when the first changed, plus view-only edits with no town version bump.
  consumeReshapes(version: number, visit: (b: Footprint) => void): boolean {
    this.syncSites();
    const farms = this.game.farms.reshapedSince(version, visit);
    const houses = this.game.houses.reshapedSince(version, visit);
    if (!this.changed.size) return farms || houses;
    for (const b of this.changed) visit(b);
    this.changed.clear();
    return true;
  }

  update(gameDt: number): void {
    this.syncSites();
    this.game.farms.update(gameDt);
    this.game.houses.update();
    this.operated.update(gameDt);
  }

  prepare(n: number, rot: number, range: ViewRange): void {
    this.syncSites();
    const night = this.game.nightFactor?.() ?? 0;
    this.game.farms.prepare(n, rot, range);
    this.operated.prepare(n, rot, range, night);
    this.stadiums.prepare(n, rot, range, night);
  }

  emit(list: FrameList, d: number): void {
    this.game.farms.emit(list, d);
    this.operated.emit(list, d);
    this.stadiums.emit(list, d);
  }

  streetLight(a: number, b: number, rot: number, n: number): number {
    return this.game.farms.streetLight(a, b, rot, n);
  }
}
