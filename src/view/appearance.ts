import { DISTRICT_TYPES } from '../core/catalog.ts';
import { BT, BUILDINGS, isTreeDeco } from '../core/config.js';
import type { TownFigures } from '../core/economy.ts';
import { LIGHT_DARK, LIGHT_LIT, buildingLook, lookFacing, lookType } from '../core/look.ts';
import type { SiteOperation } from '../core/operations.ts';
import type { Building } from '../core/town.ts';
import type { World } from '../core/world.js';
import { ordinaryArt, treatedArt, withArt, type BuildingArt, type BuildingTreatment } from './building-art.ts';
import { DistrictDriver } from './districts/driver.ts';
import { groveArt, makeGrove } from './districts/groves.ts';
import { districtBuildingArt, frontFacing, STAGE, type DistrictKey } from './districts/index.ts';
import { catalogArt, type FarmDriver, type ViewRange } from './farms/farm-driver.ts';
import { farmBuildingArt, ownsLook } from './farms/farm-sprites.ts';
import { growth, type FrameList } from './frame.ts';
import { houseArt, ownsHouseLook, type HouseDriver } from './houses/house-sprites.ts';
import { PARK_WOODED } from './sprites.js';

export const districtArt = districtBuildingArt(DISTRICT_TYPES satisfies Record<DistrictKey, number>);
const DISTRICT_KEY = new Map<number, DistrictKey>((Object.keys(DISTRICT_TYPES) as DistrictKey[]).map(key => [DISTRICT_TYPES[key], key]));
// A Park's look with its wooded art variant (sprites.js modelPark).
const WOODED = PARK_WOODED << 9;
// Woodland groves (districts/groves.ts) take at most this many art types, leaving the rest of the
// free slots to treatments. A grove past them is drawn as the plain woods.
const GROVE_CAP = 64;

export function stockArt(look: number): BuildingArt {
  if (ownsHouseLook(look)) return houseArt;
  if (districtArt.owns(look)) return districtArt;
  return ownsLook(look) ? farmBuildingArt : ordinaryArt;
}

interface Host {
  readonly world: Pick<World, 'districtFront' | 'version' | 'n' | 'deco'> & { readonly buildings: ReadonlyMap<number, Building> };
  readonly clock: number;
  readonly houses: HouseDriver;
  readonly farms: FarmDriver;
  // The town's simulation: each district site's operation (src/core/operations.ts) and the job
  // markets that staff it. Previews without one show every district site open.
  readonly sim?: { readonly operations?: ReadonlyMap<number, SiteOperation>; readonly figures?: TownFigures };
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
  private readonly groves = new Map<string, number>();   // a woodland's kept trees and facing: its art type, or 0
  private readonly preview = { type: 0, x: 0, y: 0, variant: 0, look: 0 };
  private readonly changed = new Set<Building>();
  private buildings: Host['world']['buildings'] | null = null;
  private version = -1;

  constructor(game: Host) {
    this.game = game;
    this.operated = new DistrictDriver(game, {
      keyOf: type => DISTRICT_KEY.get(type),
      look: (b, key) => {
        const look = this.districtLook(key, b.x, b.y, b.variant);
        return key === 'woodland_park' ? this.groveLook(b, look) : look;
      },
    }, b => this.changed.add(b));
  }

  readonly artFor = (look: number): BuildingArt => this.models.get(lookType(look)) ?? stockArt(look);

  // Use free slots at the high end of the look's type field. No catalog IDs are
  // reserved, and a slot is never reassigned while a cached sprite can refer to it.
  private claim(art: BuildingArt): number {
    let id = 255;
    while (id && (BUILDINGS[id] || this.models.has(id))) id--;
    if (id) this.models.set(id, art);
    return id;
  }

  private modelID(b: Building, t: BuildingTreatment): number {
    const known = this.modelIDs.get(t);
    if (known !== undefined) return known;
    const art = this.claim(treatedArt(stockArt(buildingLook(b)), Object.freeze(t)));
    if (!art) throw new RangeError('no free building art IDs');
    this.modelIDs.set(t, art);
    return art;
  }

  // A Woodland Park over wild trees shows them where they stood (districts/groves.ts). One art
  // type for each pattern of trees and facing, kept for the session and shared by reloads.
  private groveLook(b: Building, look: number): number {
    const world = this.game.world, n = world.n, s = b.size;
    let wooded: [number, number, number][] | null = null;
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const deco = world.deco[(b.y + j) * n + b.x + i];
        if (isTreeDeco(deco)) (wooded ??= []).push([i, j, deco]);
      }
    }
    if (!wooded) return look;
    const facing = lookFacing(look), key = `${facing}:${wooded.join(';')}`;
    let art = this.groves.get(key);
    if (art === undefined) {
      art = this.groves.size < GROVE_CAP ? this.claim(groveArt(makeGrove(wooded, facing, s), districtArt)) : 0;
      this.groves.set(key, art);
    }
    return art ? withArt(look, art) : look;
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
  }

  private districtLook(key: DistrictKey, x: number, y: number, variant: number): number {
    const side = this.game.world.districtFront(DISTRICT_TYPES[key], x, y);
    return districtArt.look(key, variant, STAGE.OPEN, side < 0 ? 0 : frontFacing(side));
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
    const look = this.driver(b.type)?.look(b) || this.stockLook(b, false);
    return this.treatments.size ? this.apply(b, look, false) : look;
  }

  restingLook(b: Building): number {
    const look = this.driver(b.type)?.restingLook(b) || this.stockLook(b, true);
    return this.treatments.size ? this.apply(b, look, true) : look;
  }

  // The light a building is drawn in at night: a district site's from its operation, and
  // otherwise lit while anyone lives or works there.
  frameLight(b: Building): number {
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
    p.look = key ? this.districtLook(key, x, y, variant) : type === BT.PARK && this.wooded(x, y) ? base + WOODED : base;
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
    this.game.farms.prepare(n, rot, range);
    this.operated.prepare(n, rot, range, this.game.nightFactor?.() ?? 0);
  }

  emit(list: FrameList, d: number): void {
    this.game.farms.emit(list, d);
    this.operated.emit(list, d);
  }

  streetLight(a: number, b: number, rot: number, n: number): number {
    return this.game.farms.streetLight(a, b, rot, n);
  }
}
