/* The inspector's House pictures: one for each level, in the House's own style, drawn by the
   House level artwork. */
import type { HouseLevel } from '../core/catalog.ts';
import { lookVariant } from '../core/look.ts';
import { houseIcon, type HouseDriver, type HouseSite } from '../view/houses/house-sprites.ts';

// The art variant of the House's look under the current style rollout.
export function houseStyle(b: HouseSite, game: { readonly houses: HouseDriver }): number {
  return lookVariant(game.houses.look(b));
}

export function housePicture(px: number, level: HouseLevel, style: number): HTMLCanvasElement {
  return houseIcon(px, level, style);
}
