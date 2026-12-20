/* The inspector's House pictures: one for each level, in the House's own style. Until the level
   artwork is merged, every level shows the starter cottage. house-pictures.patch, applied after
   the level artwork and its game wiring, switches both functions to that artwork. */
import { BT, BUILDINGS, type HouseLevel } from '../core/catalog.ts';
import { buildingIcon } from '../view/sprites.js';

// The art variant a House's look uses.
export function houseStyle(b: { readonly variant: number }, _game?: unknown): number {
  return b.variant % BUILDINGS[BT.HOUSE].variants;
}

export function housePicture(px: number, _level: HouseLevel, _style: number): HTMLCanvasElement {
  return buildingIcon(BT.HOUSE, px);
}
