import { BT, BUILDINGS } from '../core/config.js';
import { buildingLook, lookType } from '../core/look.ts';
import type { Building } from '../core/town.ts';
import { ordinaryArt, treatedArt, withArt, type BuildingArt, type BuildingTreatment } from './building-art.ts';
import { catalogArt, type FarmDriver, type ViewRange } from './farms/farm-driver.ts';
import { farmBuildingArt, ownsLook } from './farms/farm-sprites.ts';
import { growth, type FrameList } from './frame.ts';
import { houseArt, ownsHouseLook, type HouseDriver } from './houses/house-sprites.ts';

export function stockArt(look: number): BuildingArt {
  if (ownsHouseLook(look)) return houseArt;
  return ownsLook(look) ? farmBuildingArt : ordinaryArt;
}

interface Host {
  readonly world: { readonly buildings: ReadonlyMap<number, Building>; readonly version: number };
  readonly clock: number;
  readonly houses: HouseDriver;
  readonly farms: FarmDriver;
}

type Footprint = Pick<Building, 'x' | 'y' | 'size'>;

// Site state lives here and in the drivers. Painters and both sprite caches only
// see a numeric look, so two identical buildings still share one set of sprites.
export class BuildingAppearance {
  private readonly game: Host;
  private readonly models = new Map<number, { definition: BuildingTreatment; model: BuildingArt }>();
  private readonly treatments = new Map<Building, BuildingTreatment>();
  private readonly changed = new Set<Building>();
  private buildings: Host['world']['buildings'] | null = null;
  private version = -1;

  constructor(game: Host) { this.game = game; }

  readonly artFor = (look: number): BuildingArt => this.models.get(lookType(look))?.model ?? stockArt(look);

  // Keep art IDs immutable for the life of the caches, including speculative turns.
  // Sites, on the other hand, must never outlive a demolition, conversion or load.
  setTreatment(b: Building, t: BuildingTreatment | null): void {
    this.syncSites();
    if (this.game.world.buildings.get(b.id) !== b) throw new Error('not a current building');
    const prior = this.treatments.get(b);
    if (t) {
      if (t.base !== BUILDINGS[b.type].art) throw new RangeError('treatment does not match the building model');
      const old = this.models.get(t.art);
      if (BUILDINGS[t.art] || (old && old.definition !== t)) throw new RangeError(`building art ${t.art} is in use`);
      if (!old) {
        const look = buildingLook(b);
        withArt(look, t.art); // check the model ID before accepting it
        this.models.set(t.art, { definition: Object.freeze(t), model: treatedArt(stockArt(look), t) });
      }
      this.treatments.set(b, t);
    } else this.treatments.delete(b);
    if (t !== prior && (t?.massing || prior?.massing)) this.changed.add(b);
  }

  private syncSites(): void {
    const world = this.game.world;
    if (world.buildings !== this.buildings) {
      this.buildings = world.buildings;
      this.treatments.clear();
      this.changed.clear();
    } else if (world.version !== this.version && this.treatments.size) {
      for (const [b, t] of this.treatments) {
        if (world.buildings.get(b.id) === b && BUILDINGS[b.type].art === t.base) continue;
        this.treatments.delete(b);
        if (t.massing) this.changed.add(b);
      }
    }
    this.version = world.version;
  }

  private driver(type: number) {
    return type === BT.HOUSE ? this.game.houses : catalogArt(type) ? this.game.farms : null;
  }

  // The farm under conversion dust can still be the old model. Never put the
  // new building's treatment on it, or turn a transient stage into a shadow.
  frameLook(b: Building): number {
    const look = this.driver(b.type)?.look(b) || buildingLook(b);
    const t = this.treatments.size && this.treatments.get(b);
    return t && t.base === lookType(look) ? withArt(look, t.art) : look;
  }

  restingLook(b: Building): number {
    const look = this.driver(b.type)?.restingLook(b) || buildingLook(b);
    const t = this.treatments.size && this.treatments.get(b);
    return t && t.massing && t.base === lookType(look) ? withArt(look, t.art) : look;
  }

  ghostLook(type: number, x: number, y: number, variant: number): number {
    if (type === BT.HOUSE) return this.game.houses.ghostLook(type, x, y, variant);
    return this.game.farms.ghostLook(type, x, y, BUILDINGS[type].size) || buildingLook({ type, variant });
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
  }

  prepare(n: number, rot: number, range: ViewRange): void { this.game.farms.prepare(n, rot, range); }
  emit(list: FrameList, d: number): void { this.game.farms.emit(list, d); }
  streetLight(a: number, b: number, rot: number, n: number): number {
    return this.game.farms.streetLight(a, b, rot, n);
  }
}
