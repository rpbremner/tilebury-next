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
interface Applied { record: Building; definition: BuildingTreatment; art: number }

// Site state lives here and in the drivers. Painters and both sprite caches only
// see a numeric look, so two identical buildings still share one set of sprites.
export class BuildingAppearance {
  private readonly game: Host;
  private readonly models = new Map<number, BuildingArt>();
  private readonly modelIDs = new Map<BuildingTreatment, number>();
  private readonly treatments = new Map<number, Applied>();
  private readonly changed = new Set<Building>();
  private buildings: Host['world']['buildings'] | null = null;
  private version = -1;

  constructor(game: Host) { this.game = game; }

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
    if (world.buildings !== this.buildings) {
      this.buildings = world.buildings;
      this.treatments.clear();
      this.changed.clear();
    } else if (world.version !== this.version && this.treatments.size) {
      for (const [id, { record, definition }] of this.treatments) {
        if (world.buildings.get(id) === record && BUILDINGS[record.type].art === definition.base) continue;
        this.treatments.delete(id);
        if (definition.massing) this.changed.add(record);
      }
    }
    this.version = world.version;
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
    const look = this.driver(b.type)?.look(b) || buildingLook(b);
    return this.treatments.size ? this.apply(b, look, false) : look;
  }

  restingLook(b: Building): number {
    const look = this.driver(b.type)?.restingLook(b) || buildingLook(b);
    return this.treatments.size ? this.apply(b, look, true) : look;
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
