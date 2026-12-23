/* Streets and lots for the simulated mayors. A loose street grid is laid over the real map, one
   block at a time, with the town's own tools at their real prices. Homes and shops grow away
   from the main street on one side. The other side keeps two rows of blocks for offices, farms
   and services, and only then room for smoke, so nobody builds a factory beside homes. */
import { TERRAIN } from '../../src/core/config.js';
import { footprintRange } from '../../src/core/terrain.js';
import type { Drag, Town } from '../../src/core/town.ts';

const LOTS = 12;                 // lots along one side of a block
const COL = LOTS + 1, ROW = 3;   // a street, then two rows of lots
const WORKS_ROW = 3;             // the first row of blocks where smoke stays clear of the homes

// town: homes, shops and small services. mixed: anything without smoke. works: industry.
export type Zone = 'town' | 'mixed' | 'works';

export interface Block {
  readonly i: number;
  readonly j: number;
  readonly deep: boolean;  // two rows without the street between them, for lots three or four deep
  readonly zone: Zone;
  readonly x: number;      // the lots inside the streets
  readonly y: number;
  readonly h: number;
}

export interface Lot { readonly x: number; readonly y: number; readonly block: Block }

const key = (i: number, j: number) => `${i},${j}`;
const line = (tool: string, sx: number, sy: number, ex: number, ey: number): Drag => ({ tool, sx, sy, ex, ey });

export class Ground {
  readonly town: Town;
  readonly blocks: Block[] = [];
  readonly ox: number;
  readonly oy: number;
  private readonly used = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly wet: Int32Array;    // running totals, so that a rectangle takes four reads

  // The lab can carry on with streets from an earlier copy of the same town.
  constructor(town: Town, earlier?: Pick<Ground, 'ox' | 'oy' | 'blocks'>) {
    this.town = town;
    const w = town.world, n = w.n, m = n + 1;
    this.wet = new Int32Array(m * m);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const at = Number(w.terrain[y * n + x] === TERRAIN.WATER);
      this.wet[(y + 1) * m + x + 1] = at + this.wet[y * m + x + 1] + this.wet[(y + 1) * m + x] - this.wet[y * m + x];
    }
    if (earlier) {
      this.ox = earlier.ox;
      this.oy = earlier.oy;
      for (const b of earlier.blocks) this.add(b);
      return;
    }
    let best = { x: 0, y: 0, score: -1 };
    for (let y = 12; y < n - 12; y += 2) for (let x = 14; x < n - 14; x += 2) {
      let score = 0;
      for (let i = -3; i <= 2; i++) for (let j = -14; j <= 6; j++) {
        const x0 = x + COL * i, y0 = y + ROW * j;
        if (x0 < 1 || y0 < 1 || x0 + COL > n - 2 || y0 + ROW > n - 2) continue;
        if (this.water(x0, y0, x0 + COL, y0 + ROW)) continue;
        const reach = Math.hypot((i + 0.5) * COL, (j + 0.5) * ROW);
        score += (1 + (this.uneven(x0, y0, x0 + COL, y0 + ROW) ? 0 : 0.5)) / (1 + reach / 16);
      }
      if (score > best.score) best = { x, y, score };
    }
    this.ox = best.x;
    this.oy = best.y;
  }

  private add(block: Block): void {
    this.blocks.push(block);
    this.used.add(key(block.i, block.j));
    if (block.deep) this.used.add(key(block.i, block.j + 1));
  }

  private water(x0: number, y0: number, x1: number, y1: number): number {
    const m = this.town.world.n + 1, a = this.wet;
    return a[(y1 + 1) * m + x1 + 1] - a[y0 * m + x1 + 1] - a[(y1 + 1) * m + x0] + a[y0 * m + x0];
  }

  private uneven(x0: number, y0: number, x1: number, y1: number): number {
    const { h, n } = this.town.world, m = n + 1;
    let lo = 99, hi = 0;
    for (let y = y0; y <= y1 + 1; y++) for (let x = x0; x <= x1 + 1; x++) {
      const v = h[y * m + x];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return hi - lo;
  }

  get center() { return { x: this.ox, y: this.oy - 6 }; }

  // The road network most of the town shares.
  get main(): number {
    const { sim } = this.town, sizes: number[] = sim.compSize ?? [];
    let best = -1;
    for (let c = 0; c < sizes.length; c++) if (best < 0 || sizes[c] > sizes[best]) best = c;
    return best;
  }

  // Places for a building, on any block already opened, with a street beside it if it needs one.
  lots(type: number, size: number, road: boolean, zones: readonly Zone[]): Lot[] {
    const { world } = this.town, out: Lot[] = [];
    for (const block of this.blocks) {
      if (!zones.includes(block.zone) || block.h < size) continue;
      const rows = new Set(road ? [block.y, block.y + block.h - size]
        : Array.from({ length: block.h - size + 1 }, (_, i) => block.y + i));
      for (const y of rows) for (let x = block.x; x + size <= block.x + LOTS; x += size) {
        if (!world.canPlace(type, x, y) && (!road || world.roadSides(x, y, size))) out.push({ x, y, block });
      }
    }
    return out;
  }

  // Unopened blocks beside the town, nearest first. Water and steep ground stay as they are.
  private frontier(zones: readonly Zone[], deep: boolean): Block[] {
    const { world } = this.town, n = world.n, out: (Block & { rank: number })[] = [];
    const near = this.blocks.length ? 4 : 1;
    for (let j = -30; j <= 30; j++) for (let i = -8; i <= 8; i++) {
      const zone: Zone = j >= WORKS_ROW ? 'works' : j > 0 ? 'mixed' : 'town';
      const cells = deep ? [[i, j], [i, j + 1]] : [[i, j]];
      // Deep lots for a farm or a park can also take the town's outer blocks.
      const kind: Zone = zone === 'town' && deep && !zones.includes('town') && j <= -4 ? 'mixed' : zone;
      if (!zones.includes(kind) || (deep && zone !== 'works' && j + 1 >= WORKS_ROW)) continue;
      if (deep && zone === 'town' && j === 0) continue; // keep the main street whole
      if (cells.some(([a, b]) => this.used.has(key(a, b)) || this.failed.has(`${key(a, b)}:${deep}`))) continue;
      const x0 = this.ox + COL * i, y0 = this.oy + ROW * j, y1 = y0 + ROW * cells.length;
      if (x0 < 1 || y0 < 1 || x0 + COL > n - 2 || y1 > n - 2) continue;
      if (this.water(x0 + 1, y0 + 1, x0 + COL - 1, y1 - 1)) continue;
      const cx = x0 + COL / 2 - this.center.x, cy = (y0 + y1) / 2 - (kind === 'works' ? this.oy + 12 : this.center.y);
      let rank = Math.hypot(cx, cy) + 5 * this.uneven(x0, y0, x0 + COL, y1) + 3 * this.water(x0, y0, x0 + COL, y1);
      if (kind === 'mixed' && zone === 'town') rank += 8;
      if (!this.blocks.some(b => Math.abs(b.i - i) <= near && Math.abs(b.j - j) <= 3 * near)) rank += this.blocks.length ? 40 : 0;
      out.push({ i, j, deep, zone: kind, x: x0 + 1, y: y0 + 1, h: deep ? 5 : 2, rank });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }

  // Streets a block still needs, in the order a player would drag them.
  private streets({ i, j, deep }: Block): Drag[] {
    const { world } = this.town, x0 = this.ox + COL * i, x1 = x0 + COL, y0 = this.oy + ROW * j, y1 = y0 + ROW * (deep ? 2 : 1);
    return [line('road', x0, y0, x1, y0), line('road', x0, y1, x1, y1), line('road', x0, y0, x0, y1), line('road', x1, y0, x1, y1)]
      .filter(d => {
        for (let y = d.sy; y <= d.ey; y++) for (let x = d.sx; x <= d.ex; x++) if (!world.hasRoad(x, y)) return true;
        return false;
      });
  }

  // The cheapest way from a block to the main network along the grid, as whole street segments.
  private link(block: Block): Drag[] | null {
    const { world, sim } = this.town, n = world.n, main = this.main;
    if (main < 0) return [];
    const node = (i: number, j: number) => ({ i, j, x: this.ox + COL * i, y: this.oy + ROW * j });
    const last = block.j + (block.deep ? 2 : 1);
    const start = [node(block.i, block.j), node(block.i + 1, block.j), node(block.i, last), node(block.i + 1, last)];
    const joined = (a: { x: number; y: number }) => world.hasRoad(a.x, a.y) && sim.comp![world.idx(a.x, a.y)] === main;
    const cost = new Map<string, number>(), from = new Map<string, { i: number; j: number; x: number; y: number }>();
    const open = start.map(a => ({ ...a, cost: 0 }));
    for (const a of start) cost.set(key(a.i, a.j), 0);
    while (open.length) {
      open.sort((a, b) => b.cost - a.cost);
      const a = open.pop()!;
      if (a.cost > (cost.get(key(a.i, a.j)) ?? Infinity)) continue;
      if (joined(a)) {
        const out: Drag[] = [];
        for (let b: typeof a | { i: number; j: number; x: number; y: number } = a; from.has(key(b.i, b.j)); b = from.get(key(b.i, b.j))!) {
          const p = from.get(key(b.i, b.j))!;
          out.push(line('road', p.x, p.y, b.x, b.y));
        }
        return out;
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const b = node(a.i + di, a.j + dj);
        if (b.x < 1 || b.y < 1 || b.x > n - 2 || b.y > n - 2) continue;
        let step = 0.1;
        for (let k = 1; k <= (di ? COL : ROW); k++) {
          const x = a.x + di * k, y = a.y + dj * k;
          if (world.buildingAt(x, y)) { step = Infinity; break; }
          if (!world.hasRoad(x, y)) step += world.isWater(x, y) ? 4 : 1;
        }
        const total = a.cost + step;
        if (total >= (cost.get(key(b.i, b.j)) ?? 200)) continue;
        cost.set(key(b.i, b.j), total);
        from.set(key(b.i, b.j), a);
        open.push({ ...b, cost: total });
      }
    }
    return null;
  }

  // Opens the best block for a lot this size and returns what it cost, or null if none is left.
  // Work that turns out badly is undone at its own price, as a player would.
  open(zones: readonly Zone[], size: number, limit: number): { cost: number; drags: number } | null {
    const { town } = this, { world } = town, deep = size > 2, spend = Math.min(limit, town.funds);
    for (const block of this.frontier(zones, deep).slice(0, 6)) {
      const link = this.link(block);
      if (!link) { this.failed.add(`${key(block.i, block.j)}:${deep}`); continue; }
      const before = town.funds;
      let done = 0, poor = false;
      const lay = (d: Drag) => {
        const p = town.plan(d);
        if (!p?.count) return !p?.blocked?.length;
        if (before - town.funds + p.cost > spend) { poor = true; return false; }
        if (town.commit(d)) done++;
        return !p.blocked?.length;
      };
      let ok = [...link, ...this.streets(block)].every(lay);
      const level = () => {
        let fits = 0;
        for (let x = block.x; x + size <= block.x + LOTS; x += size) {
          const [lo, hi] = footprintRange(world, x, block.y, size);
          if (hi - lo <= 1) fits++;
        }
        return fits * size / LOTS;
      };
      if (ok && level() < 0.7) {
        const xs = [block.x, block.x + LOTS - 1], ys = [block.y, block.y + block.h - 1];
        const [drag] = [0, 1, 2, 3].map(c => line('level', xs[c & 1], ys[c >> 1], xs[1 - (c & 1)], ys[1 - (c >> 1)]))
          .sort((a, b) => town.plan(a)!.cost - town.plan(b)!.cost);
        ok = lay(drag) && level() >= 0.5;
      }
      const ring = world.idx(block.x - 1, block.y - 1);
      ok &&= town.sim.comp![ring] === this.main;
      const cost = before - town.funds;
      if (ok) {
        this.add(block);
        return { cost, drags: done };
      }
      while (done--) town.undo();
      if (poor) return null; // a good block, but not at today's treasury
      this.failed.add(`${key(block.i, block.j)}:${deep}`);
    }
    return null;
  }
}
