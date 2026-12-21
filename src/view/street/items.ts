/* What the street art draws in one frame: items shaped like the playtest's Street.items
   (scripts/factory-row/motion.js at a091941), so its motion and route sampling can feed the
   production painters unchanged. The behavior side decides where and when; these records only
   say what to draw. Reuse the objects from frame to frame (see ItemPool): the emitter copies
   what it needs and keeps no reference past the frame. */
import type { Role } from './looks.ts';

export type StreetKind =
  | 'form' | 'sheet' | 'neighbor' | 'artist' | 'rioter' | 'fan'
  | 'truck' | 'paper' | 'line' | 'heat' | 'dust' | 'fire' | 'tomato' | 'squirrel';

export interface StreetItem {
  kind: StreetKind;
  x: number;           // world tile coordinates, continuous (x east, y south)
  y: number;
  z: number;           // height above the ground at (x, y), in world units
  heading: number;     // world angle atan2(dy, dx): the way a person faces or walks, a truck's cab
                       // points, a clothesline's house front faces, or a furnace wall faces out
  raise: number;       // 0-1: a form or sheet lifted to the window, a thrower's windup (1 releases),
                       // a fan's FAN_PROP / 3
  stride: number;      // a walker's step phase in radians (the playtest used distance x 14)
  seed: number;        // stable per person: the costume is seed & 7; a squirrel's coat is seed & 1
  role?: Role;         // rioters: ROLE.FIST, TORCH, FORK, SIGN or THROW
  pose?: number;       // rioters: chant pose 0-3 (beat, between, beat, between); fans: FAN_HOP, or
                       // undefined to step with their stride; squirrels: SQUIRREL_POSE
  load?: number;       // truck: 0-1 forms in the bed
  tilt?: number;       // truck: bed angle in radians, 0 to TILT_MAX
  beacon?: boolean;    // truck: the beacon's flash is on
  stain?: number;      // line: 0 clean to 1 mustard
  taken?: boolean;     // line: the sheet has been taken down
  intensity?: number;  // heat and fire: 0-1
  age?: number;        // dust: seconds since the move-in puff began (gone after 1.4)
  angle?: number;      // paper and tomato: spin in radians
  truck?: StreetItem | null;  // paper: drawn just after this truck, so sheets pass over the tailgate
  alpha?: number;      // 0-1 fade; read for every kind, so clear it when reusing an item
}

// A pool of items that are reused each frame, as the playtest's Street.add did.
export class ItemPool {
  readonly items: StreetItem[] = [];
  count = 0;

  begin(): void { this.count = 0; }

  add(kind: StreetKind, x: number, y: number, z = 0): StreetItem {
    const i = this.count++;
    const item = this.items[i] ??= { kind, x, y, z, heading: 0, raise: 0, stride: 0, seed: 0 };
    item.kind = kind;
    item.x = x;
    item.y = y;
    item.z = z;
    item.heading = item.raise = item.stride = item.seed = 0;
    item.role = item.pose = item.truck = item.alpha = undefined;
    item.load = item.tilt = item.beacon = item.stain = item.taken = item.intensity = item.age = item.angle = undefined;
    return item;
  }
}
