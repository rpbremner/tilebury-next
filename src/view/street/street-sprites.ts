/* The street art's interface for the sprite cache, mirroring farm-sprites.ts: whether a look is
   street art, the height its sprite needs, and the sprite of a key. Both renderers draw street
   records like any other sprite, by day, at dusk and at night, in every rotation. */
import { ZK } from '../../core/config.js';
import { LIGHT_DAY, LIGHT_LIT, lookFamily, lookStage, lookType, spriteLight, spriteLook } from '../../core/look.ts';
import { renderSprite } from '../sprites.js';
import { drawSquirrel, SQUIRREL_HEADROOM } from './critters.ts';
import { drawFigure, figureHeadroom } from './figures.ts';
import {
  billowFields, isPerson, laundryFields, LOOK_STREET, personFields, spinAngle, squirrelFields, THING, truckFields,
  BILLOW_LIFT, BILLOW_MAX, type Role,
} from './looks.ts';
import { drawBillow, drawLaundry, drawPaper, drawTomato, drawTrashFire, LINE_HEIGHT } from './props.ts';
import { drawTruck, TRUCK_HEADROOM } from './truck.ts';

export type StreetSprite = ReturnType<typeof renderSprite>;

export function ownsStreetLook(look: number): boolean { return lookFamily(look) === LOOK_STREET; }

// Every street sprite is painted round the middle of a one-tile canvas. A canvas of height h has
// room for art up to h + 1/(4 ZK) above that middle (spriteLayout in sprites.js).
function canvasHeight(reach: number): number {
  return Math.max(0.1, reach - 0.25 / ZK + 0.05);
}

const HEIGHTS = new Map<number, number>([
  [THING.TRUCK, canvasHeight(TRUCK_HEADROOM + 0.07)],
  [THING.PAPER, 0.1],
  [THING.LAUNDRY, canvasHeight(LINE_HEIGHT + 0.2)],
  [THING.BILLOW, canvasHeight(BILLOW_LIFT + 0.71 * BILLOW_MAX / ZK)],
  [THING.TRASH_FIRE, canvasHeight(0.7)],
  [THING.TOMATO, 0.1],
  [THING.SQUIRREL, canvasHeight(SQUIRREL_HEADROOM)],
]);

// The height in world units of a street look's sprite, as sprite-cache.ts's spriteHeight gives
// for the other families: spriteBounds needs it to lay out a sprite without painting it.
export function streetSpriteHeight(look: number): number {
  const type = lookType(look);
  if (isPerson(type)) return canvasHeight(figureHeadroom(type as Role));
  const h = HEIGHTS.get(type);
  if (h === undefined) throw new RangeError(`no street sprite has the look ${look}`);
  return h;
}

// The sprite of a street sprite key at size bucket B, as sprite-cache.ts paints the others. The
// key alone decides the picture: nothing here reads the town, the clock or a random number.
export function paintStreetSprite(key: number, B: number): StreetSprite {
  const look = spriteLook(key), light = spriteLight(key), night = light !== LIGHT_DAY, lit = light === LIGHT_LIT;
  const type = lookType(look), h = streetSpriteHeight(look);
  const paint = (draw: Parameters<typeof renderSprite>[3]) => renderSprite(B, 1, h, draw, night, lit, type * 31 + (look & 511), 0);
  if (isPerson(type)) {
    const f = personFields(look);
    return paint((p) => drawFigure(p, 0.5, 0.5, 0, f.role, f.costume, f.raise, f.pose, f.view));
  }
  switch (type) {
    case THING.TRUCK: {
      const f = truckFields(look);
      return paint((p) => drawTruck(p, f.view, f.load, f.tilt, f.beacon));
    }
    case THING.PAPER: return paint((p) => drawPaper(p, spinAngle(look, Math.PI)));
    case THING.LAUNDRY: {
      const f = laundryFields(look);
      return paint((p) => drawLaundry(p, f.view, f.stain, f.taken, f.sway));
    }
    case THING.BILLOW: {
      const f = billowFields(look);
      return paint((p) => drawBillow(p, f.radius, f.mustard, f.tint));
    }
    case THING.TRASH_FIRE: return paint((p) => drawTrashFire(p, lookStage(look)));
    case THING.TOMATO: return paint((p) => drawTomato(p, spinAngle(look, 2 * Math.PI)));
    case THING.SQUIRREL: {
      const f = squirrelFields(look);
      return paint((p) => drawSquirrel(p, f.view, f.pose, f.coat));
    }
  }
  throw new RangeError(`no street sprite has the key ${key}`);
}
