/* The numbers of the street art's looks (src/core/look.ts): the people of Factory Row and of a riot,
   the dump truck, the flying forms, the clothesline, the drifting billows and the riot's props.

   Every street look is in family LOOK_STREET, which docs/status.md lists as free ("Families 6 and
   7 remain free"). look.ts makes and checks every key; this module only chooses field values.
   Coordination owns look.ts: when it adds the family there, import the constant from it instead.

     type     what it is: a person's role (ROLE) or a thing (THING)
     variant  person: costume (0-7) + 8 x raise step (0-3), the form or sheet lifted, or an arm
              truck: load step (0-7) + 8 x tilt step (0-7); laundry: stain step (0-15) + 16 when
              the sheet is taken; billow: radius step (0-23) + 32 for the mustard cloud;
              paper and tomato: spin step
     size     1: every street sprite is painted on a one-tile canvas round the tile's middle
     level    truck: 2 with the beacon lit, else 1
     stage    person: pose (walkers 0-2, rioters 0-3); laundry: sway frame; billow: night tint
              (0 day to 3 night); trash fire: flicker frame
     facing   the world direction it faces or moves (0 north, 1 east, 2 south, 3 west), as cars'

   Facing and camera rotation combine into the view, so a painter draws one of four screen
   directions: 0 up-right, 1 down-right, 2 down-left, 3 up-left. People seen going up the screen
   (views 0 and 3) show their backs. */
import { clamp } from '../../core/util.js';
import { lookFacing, lookLevel, lookStage, lookType, lookVariant, makeLook } from '../../core/look.ts';

export const LOOK_STREET = 6;

// People. A role fixes the costume family and what the person carries.
export const ROLE = {
  NEIGHBOR: 0,   // a complainer walking home, empty-handed
  FORM: 1,       // in line with a mustard complaint form; raise lifts it to the window
  SHEET: 2,      // carrying the stained bedsheet to the line; raise lifts it
  ARTIST: 3,     // hippie artist, carrying nothing
  FIST: 4,       // rioter with a pumping fist
  TORCH: 5,      // rioter with a burning torch (draw it LIGHT_LIT so it glows at night)
  FORK: 6,       // rioter with a pitchfork
  SIGN: 7,       // rioter with a placard
  THROW: 8,      // rioter winding up to throw a tomato
} as const;
export type Role = (typeof ROLE)[keyof typeof ROLE];
export const RIOT_ROLES: readonly Role[] = [ROLE.FIST, ROLE.TORCH, ROLE.FORK, ROLE.SIGN, ROLE.THROW];
export const COSTUMES = 8;

// Things.
export const THING = {
  TRUCK: 16, PAPER: 17, LAUNDRY: 18, BILLOW: 19, TRASH_FIRE: 20, TOMATO: 21,
} as const;

export const TILT_MAX = 1.07;            // radians the dump bed lifts, as in the playtest
export const BILLOW_STEPS = 24;
export const BILLOW_MIN = 0.08, BILLOW_MAX = 0.62;   // radius in tile widths
export const BILLOW_LIFT = 0.15;         // the billow's middle sits this far above its anchor
export const NIGHT_TINTS = 4;
const SPIN_STEPS = 8;

export function isPerson(type: number): boolean { return type <= ROLE.THROW; }
export function isRioter(type: number): boolean { return type >= ROLE.FIST && type <= ROLE.THROW; }

function step(v: number, steps: number): number { return Math.round(clamp(v, 0, 1) * (steps - 1)); }

// The world direction (0 north, 1 east, 2 south, 3 west) nearest a heading: atan2(dy, dx) with
// x east and y south, as Path.pose and the farm trips give it.
export function headingFacing(heading: number): number {
  return (Math.round(heading / (Math.PI / 2)) + 1) & 3;
}

// A walker's pose from its stride (radians of the step cycle): left foot forward, together, right
// foot forward, together. Frames 1 and 3 draw the same sprite.
export function walkPose(stride: number): number {
  return [0, 1, 2, 1][Math.floor(stride / (Math.PI / 2)) & 3];
}

export function personLook(role: Role, costume: number, raise: number, pose: number, facing: number): number {
  return makeLook(LOOK_STREET, role, (costume & 7) | (step(raise, 4) << 3), 1, 1, pose & 3, facing & 3);
}

export function truckLook(load: number, tilt: number, beacon: boolean, facing: number): number {
  return makeLook(LOOK_STREET, THING.TRUCK, step(load, 8) | (step(tilt / TILT_MAX, 8) << 3), 1, beacon ? 2 : 1, 0, facing & 3);
}

// A flying form, by its spin angle (radians; a sheet repeats every half turn).
export function paperLook(angle: number): number {
  const turns = ((angle / Math.PI) % 1 + 1) % 1;
  return makeLook(LOOK_STREET, THING.PAPER, Math.floor(turns * SPIN_STEPS) % SPIN_STEPS, 1, 1, 0, 0);
}

// The clothesline in the yard: the sheet's stain (0 clean to 1 mustard), whether it has been
// taken down, the sway frame (0-3) and the facing of the house front it stands before.
export function laundryLook(stain: number, taken: boolean, sway: number, facing: number): number {
  return makeLook(LOOK_STREET, THING.LAUNDRY, step(stain, 16) | (taken ? 16 : 0), 1, 1, sway & 3, facing & 3);
}

export function billowStep(radius: number): number {
  return Math.round(clamp((radius - BILLOW_MIN) / (BILLOW_MAX - BILLOW_MIN), 0, 1) * (BILLOW_STEPS - 1));
}

export function billowRadius(stepIndex: number): number {
  return BILLOW_MIN + (BILLOW_MAX - BILLOW_MIN) * stepIndex / (BILLOW_STEPS - 1);
}

// A billow of smoke (radius in tile widths) or of the mustard cloud. The night tint is chosen by
// the caller from the night factor: the sprite's day and night images are the same picture.
export function billowLook(radius: number, mustard: boolean, tint: number): number {
  return makeLook(LOOK_STREET, THING.BILLOW, billowStep(radius) | (mustard ? 32 : 0), 1, 1, clamp(tint, 0, NIGHT_TINTS - 1) | 0, 0);
}

export function trashFireLook(frame: number): number {
  return makeLook(LOOK_STREET, THING.TRASH_FIRE, 0, 1, 1, frame & 3, 0);
}

export function tomatoLook(angle: number): number {
  const turns = ((angle / (2 * Math.PI)) % 1 + 1) % 1;
  return makeLook(LOOK_STREET, THING.TOMATO, Math.floor(turns * SPIN_STEPS) % SPIN_STEPS, 1, 1, 0, 0);
}

// ---- Decoding, for the painters -----------------------------------------------------------

export interface PersonFields { role: Role; costume: number; raise: number; pose: number; view: number }

export function personFields(look: number): PersonFields {
  const v = lookVariant(look);
  return { role: lookType(look) as Role, costume: v & 7, raise: (v >> 3 & 3) / 3, pose: lookStage(look), view: lookFacing(look) };
}

export function truckFields(look: number) {
  const v = lookVariant(look);
  return { load: (v & 7) / 7, tilt: (v >> 3 & 7) / 7 * TILT_MAX, beacon: lookLevel(look) === 2, view: lookFacing(look) };
}

export function laundryFields(look: number) {
  const v = lookVariant(look);
  return { stain: (v & 15) / 15, taken: (v & 16) !== 0, sway: lookStage(look), view: lookFacing(look) };
}

export function billowFields(look: number) {
  const v = lookVariant(look);
  return { radius: billowRadius(v & 31), mustard: (v & 32) !== 0, tint: lookStage(look) };
}

export function spinAngle(look: number, period: number): number {
  return lookVariant(look) / SPIN_STEPS * period;
}
