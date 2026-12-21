/* The Stadium on match days, for the building appearance (appearance.ts): the look a frame draws,
   the light it is drawn in at night, and the floodlights' glow. It reads the town's own fixture
   (Town.matches) and the Stadium's operation (Sim.operations: open, busy while fans arrive, event
   while the match is played, closed without staff). It changes nothing, saves nothing and draws
   no random number; time is the town's, so the picture stops with the clock.

   - The stands fill as fans are admitted (the fixture's attendance), hold the crowd through the
     match, and empty over the first seconds after full time.
   - The teams are on the pitch only during play. The home crowd stands up for each home goal:
     two in a win and one in a loss, as core/matches.ts homeResult settles it at full time.
   - At night the Stadium is floodlit (LIGHT_LIT) only during play. On any other night it stands
     dark, closed or open. Its resting look, and so its silhouette, shadow and picking, is the
     plain Stadium's throughout: only the drawn look's stage and level change (arena/stands.ts). */
import { BT, HEIGHT_STEP, LAND_Z, SIM_STEP, TICKS_PER_MONTH } from '../../core/config.js';
import { LIGHT_DARK, LIGHT_LIT, LOOK_BUILDING, buildingLook, lookFacing, lookSize, lookType, lookVariant, makeLook } from '../../core/look.ts';
import { homeResult, type MatchDay } from '../../core/matches.ts';
import type { SiteOperation } from '../../core/operations.ts';
import type { Building } from '../../core/town.ts';
import { hash01, rotRectX, rotRectY, rotX, rotY } from '../../core/util.js';
import type { ViewRange } from '../farms/farm-driver.ts';
import { GLOW, type FrameList } from '../frame.ts';
import { PLAY, STANDS } from './stands.ts';

export const MATCH_SECONDS = TICKS_PER_MONTH * SIM_STEP;
export const EMPTYING = 3.5;   // seconds after full time for the stands to empty
export const CHEER = 1.6;      // seconds the crowd stays on its feet after a home goal
// The floodlights' lamp heads on the Stadium's lot (sprites.js modelStadium), and the middle of
// the pitch the light pours onto.
const LAMPS = [[0.3, 0.3], [3.7, 0.3], [0.3, 3.7], [3.7, 3.7]] as const;
const LAMP_Z = 1.8, PITCH_Z = 0.45;

export interface StadiumHost {
  readonly world: {
    readonly seed: number; readonly version: number; readonly buildings: ReadonlyMap<number, Building>;
    idx(x: number, y: number): number;
  };
  readonly sim?: { readonly operations?: ReadonlyMap<number, SiteOperation> };
  // The town, for its fixtures and clock. A preview without one shows the Stadium idle.
  readonly town?: { readonly matches: ReadonlyMap<number, MatchDay>; readonly sim: { readonly tick: number }; readonly simAcc: number };
}

// How full the stands look for a crowd of `fans` (a fixture books at most MAX_FANS).
export function standsFor(fans: number): number {
  return fans <= 0 ? STANDS.EMPTY : fans < 8 ? STANDS.SPARSE : fans < 20 ? STANDS.HALF : STANDS.FULL;
}

// Seconds into the match at which the home side scores: twice in a win, once in a loss (the second
// is then Infinity).
export function homeGoal(seed: number, tile: number, kickoff: number, which: 0 | 1): number {
  if (which === 0) return (0.16 + 0.24 * hash01(tile, kickoff, 0x474f4131)) * MATCH_SECONDS;
  return homeResult(seed, tile, kickoff) === 'win' ? (0.58 + 0.24 * hash01(tile, kickoff, 0x474f4132)) * MATCH_SECONDS : Infinity;
}

// A Stadium look with the match day's stage (STANDS) and level (PLAY), made by look.ts like any other.
export function matchLook(look: number, stands: number, play: number): number {
  return makeLook(LOOK_BUILDING, lookType(look), lookVariant(look), lookSize(look), play, stands, lookFacing(look));
}

export class StadiumDriver {
  private readonly host: StadiumHost;
  private readonly stadiums: Building[] = [];
  private buildings: ReadonlyMap<number, Building> | null = null;
  private version = -1;
  private readonly lit: Building[] = [];
  private readonly fronts: number[] = [];
  private nLit = 0;
  private N = 0;
  private rot = 0;
  private night = 0;
  // The reading of one Stadium, reused for every call.
  private readonly use = { stands: 0, play: 1, playing: false };

  constructor(host: StadiumHost) { this.host = host; }

  // Town seconds, including the fractional tick: stops while the game is paused.
  time(): number {
    const town = this.host.town;
    return town ? town.sim.tick * SIM_STEP + town.simAcc : 0;
  }

  // What Stadium b shows now: how full its stands are, what is on the pitch and whether it plays.
  read(b: Building): Readonly<{ stands: number; play: number; playing: boolean }> {
    const r = this.use;
    r.stands = STANDS.EMPTY; r.play = PLAY.NONE; r.playing = false;
    const op = this.host.sim?.operations?.get(b.id), day = this.host.town?.matches.get(b.id);
    if (!op || !day || op.state === 'closed' || b.fire > 0) return r;
    const game = day.current, time = this.time();
    if (game && op.state === 'busy' && game.tickets) {
      r.stands = standsFor(game.attendance);
    } else if (game && op.state === 'event' && !game.tickets) {
      r.stands = standsFor(game.attendance);
      r.playing = true;
      const t = time - game.kickoff * SIM_STEP, { seed } = this.host.world, tile = this.host.world.idx(b.x, b.y);
      const first = homeGoal(seed, tile, game.kickoff, 0), second = homeGoal(seed, tile, game.kickoff, 1);
      r.play = (t >= first && t < first + CHEER) || (t >= second && t < second + CHEER) ? PLAY.GOAL : PLAY.MATCH;
    } else if (!game && day.last) {
      const t = time - (day.last.kickoff + TICKS_PER_MONTH) * SIM_STEP;
      if (t >= 0 && t < EMPTYING) r.stands = standsFor(Math.round(day.last.attendance * (1 - t / EMPTYING)));
    }
    return r;
  }

  // The look a frame draws for Stadium b: the plain Stadium unless fans or players are there.
  look(b: Building): number {
    const base = buildingLook(b), { stands, play } = this.read(b);
    return stands === STANDS.EMPTY && play === PLAY.NONE ? base : matchLook(base, stands, play);
  }

  // Floodlit only while a match is played.
  light(b: Building): number { return this.read(b).playing ? LIGHT_LIT : LIGHT_DARK; }

  // Finds the floodlit Stadiums in range at night, for emit. Call once a frame.
  prepare(N: number, rot: number, range: ViewRange, night: number): void {
    this.N = N; this.rot = rot; this.night = night; this.nLit = 0;
    const world = this.host.world;
    if (world.buildings !== this.buildings || world.version !== this.version) {
      this.buildings = world.buildings;
      this.version = world.version;
      this.stadiums.length = this.lit.length = this.fronts.length = 0;
      for (const b of world.buildings.values()) if (b.type === BT.STADIUM) this.stadiums.push(b);
    }
    if (night <= 0.02) return;
    for (let i = 0; i < this.stadiums.length; i++) {
      const b = this.stadiums[i];
      if (!this.read(b).playing) continue;
      const s = b.size, a = rotRectX(rot, N, b.x, b.y, s), bb = rotRectY(rot, N, b.x, b.y, s);
      if (a + s <= range.a0 - 2 || a > range.a1 + 2 || bb + s <= range.b0 - 2 || bb > range.b1 + 2) continue;
      this.lit[this.nLit] = b;
      this.fronts[this.nLit++] = a + bb + 2 * (s - 1);
    }
  }

  // The floodlights' glow over a floodlit Stadium, after its frontmost slice on diagonal d.
  emit(list: FrameList, d: number): void {
    for (let i = 0; i < this.nLit; i++) {
      if (this.fronts[i] !== d) continue;
      const b = this.lit[i], z0 = LAND_Z + b.base * HEIGHT_STEP, night = Math.min(1, this.night);
      for (let k = 0; k < LAMPS.length; k++) this.glow(list, b.x + LAMPS[k][0], b.y + LAMPS[k][1], z0 + LAMP_Z, d, 0.9 * night, 0.42);
      this.glow(list, b.x + 2, b.y + 2, z0 + PITCH_Z, d, 0.38 * night, 1.75);
    }
  }

  private glow(list: FrameList, x: number, y: number, z: number, d: number, alpha: number, radius: number): void {
    list.effect(GLOW, rotX(this.rot, this.N, x, y), rotY(this.rot, this.N, x, y), z, d, alpha, radius);
  }
}
