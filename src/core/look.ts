/* The look interface: what a drawn object is, packed into one whole number, and the numeric keys
   of its sprites. The core says what each thing looks like (buildingLook and the others below);
   the view paints and caches sprites by these keys. Keys are numbers, so that drawing a frame
   makes no strings or objects, and they stay below 2^30: V8 keeps such whole numbers unboxed, so
   that looking a sprite up by key allocates nothing.

   A look holds, from the high bits down (26 bits):
     family   3 bits  1-7    which list the type comes from: LOOK_BUILDING (the BT ids),
                             LOOK_DECO (tree and rock values, see config.js) or LOOK_VEHICLE
                             (VEHICLE_KINDS), LOOK_ANIMAL, LOOK_PROP or LOOK_STREET
     type     8 bits  0-255
     variant  6 bits  0-63   art variant
     size     3 bits  1-7    footprint in tiles
     level    2 bits  1-4    building level, 1 for things without levels
     stage    2 bits  0-3    one of a few looks over time: a farm's growth, a siren's flash
     facing   2 bits  0-3    quarter turns of the object in the world
   Facing counts quarter turns through the directions north (-y), east (+x), south (+y) and west
   (-x), as cars' directions do: with facing f, the side of the model that faces north at facing 0
   faces direction f. Each step of the camera's rotation turns the world the same way on screen,
   so an object with facing f seen with rotation r looks just like one with facing 0 seen with
   rotation (f + r) & 3. That sum is the object's view. Sprites are keyed by the view, not by the
   facing and the rotation apart, so the pairs with the same view share one sprite.

   A sprite key (28 bits) is the look with its view in place of the facing, two bits up, and the
   light in the two bits below: day, dark, or dark with the lights on. A view key is a sprite key
   without the light, and a shape key is a look without the facing, for caches of what a model
   looks like from one side and of its shape. Fields are asserted where a look or key is made, so
   that a look out of range fails at once rather than drawing another object's sprite. */
import { BT, BUILDINGS } from './config.js';
import type { HouseLevel } from './catalog.ts';

export const LOOK_BUILDING = 1, LOOK_DECO = 2, LOOK_VEHICLE = 3;
export const LOOK_ANIMAL = 4, LOOK_PROP = 5, LOOK_STREET = 6;
export const LIGHT_DAY = 0, LIGHT_DARK = 1, LIGHT_LIT = 2;
// Vehicle types, by the kind of a car record (src/core/traffic.js). New kinds go at the end, so
// that every kind keeps its type.
export const VEHICLE_KINDS = ['car', 'police', 'fire', 'bus', 'ambulance', 'freight'];
const VEHICLE_TYPE: Readonly<Record<string, number>> = { car: 0, police: 1, fire: 2, bus: 3, ambulance: 4, freight: 5 };

export const LOOK_BITS = 26;

function check(field: string, value: number, lo: number, hi: number): void {
  if (!(Number.isInteger(value) && value >= lo && value <= hi)) throw new RangeError(`look ${field} ${value} is not a whole number from ${lo} to ${hi}`);
}

// A look's family is at least 1, so every look is at least 1 << 23.
function checkLook(look: number): void {
  if (!(Number.isInteger(look) && look >= 1 << 23 && look < 1 << LOOK_BITS)) throw new RangeError(`${look} is not a look`);
}

export function makeLook(family: number, type: number, variant: number, size: number, level: number, stage: number, facing: number): number {
  check('family', family, 1, 7);
  check('type', type, 0, 255);
  check('variant', variant, 0, 63);
  check('size', size, 1, 7);
  check('level', level, 1, 4);
  check('stage', stage, 0, 3);
  check('facing', facing, 0, 3);
  return (family << 23) | (type << 15) | (variant << 9) | (size << 6) | ((level - 1) << 4) | (stage << 2) | facing;
}

export function lookFamily(look: number): number { return (look >>> 23) & 7; }
export function lookType(look: number): number { return (look >>> 15) & 255; }
export function lookVariant(look: number): number { return (look >>> 9) & 63; }
export function lookSize(look: number): number { return (look >>> 6) & 7; }
export function lookLevel(look: number): number { return ((look >>> 4) & 3) + 1; }
export function lookStage(look: number): number { return (look >>> 2) & 3; }
export function lookFacing(look: number): number { return look & 3; }
export function lookShape(look: number): number { return look >>> 2; }

// The look as seen with camera rotation `rotation` (0-3): its view in place of its facing.
export function viewKey(look: number, rotation: number): number {
  checkLook(look);
  check('rotation', rotation, 0, 3);
  return (look & ~3) | ((look + rotation) & 3);
}

// The key of a view key's sprite in a light (LIGHT_DAY, LIGHT_DARK or LIGHT_LIT).
export function viewSprite(view: number, light: number): number {
  check('light', light, LIGHT_DAY, LIGHT_LIT);
  return (view << 2) | light;
}

export function spriteKey(look: number, rotation: number, light: number): number {
  return viewSprite(viewKey(look, rotation), light);
}

// The look a sprite key shows, turned to face the camera: its facing is the view.
export function spriteLook(key: number): number { return key >>> 2; }
export function spriteLight(key: number): number { return key & 3; }

// A building record's look. Ruins keep the burned building's type as their variant and take its
// size. The placement preview has no farm state and shows the new plot.
export function buildingLook(b: { type: number; variant: number; size?: number; house?: { level: HouseLevel }; farm?: { stage: number } }): number {
  const def = BUILDINGS[b.type];
  const variant = b.type === BT.RUINS ? b.variant & 3 : b.variant % def.variants;
  const level = b.type === BT.HOUSE ? b.house?.level ?? 1 : 1;
  return makeLook(LOOK_BUILDING, def.art, variant, b.size || def.size, level, b.farm?.stage ?? 0, 0);
}

// Trees and rocks: the tile's decoration value is the type. They look the same from every side.
export function decoLook(deco: number): number {
  return makeLook(LOOK_DECO, deco, 0, 1, 1, 0, 0);
}

// A vehicle's look: its color is the variant, its emergency lights flashing (or not) the stage,
// and its direction of travel the facing.
export function vehicleLook(kind: string, color: number, flash: boolean, dir: number): number {
  const type = VEHICLE_TYPE[kind];
  if (type === undefined) throw new RangeError(`no vehicle kind ${kind}`);
  return makeLook(LOOK_VEHICLE, type, color, 1, 1, flash ? 1 : 0, dir);
}
