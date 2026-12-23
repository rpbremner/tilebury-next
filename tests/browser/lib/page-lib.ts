// The page side of the characterization harness. Playwright copies installHarness() into the page
// as source text, so everything it uses is defined inside it. It reaches the game only through
// window.tilebury; when the game's structure changes, only state() and the calls in the scenarios
// change with it.
export function installHarness(): void {
  const W = window as any;

  function state() {
    const game = W.tilebury;
    return { game, world: game.world, sim: game.sim, cars: game.cars, fires: game.fires, particles: game.particles, renderer: game.renderer };
  }

  // ---- Hashing (cyrb53, over bytes) -----------------------------------------------------------

  class Hash {
    h1 = 0xdeadbeef ^ 0x9e3779b9;
    h2 = 0x41c6ce57;
    f64 = new Float64Array(1);
    b64 = new Uint8Array(this.f64.buffer);
    byte(x: number) {
      this.h1 = Math.imul(this.h1 ^ x, 2654435761);
      this.h2 = Math.imul(this.h2 ^ x, 1597334677);
    }
    bytes(a: ArrayLike<number>) {
      for (let i = 0; i < a.length; i++) this.byte(a[i]);
    }
    num(x: number) {
      this.f64[0] = x;
      this.bytes(this.b64);
    }
    str(s: string) {
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        this.byte(c & 255);
        this.byte(c >> 8);
      }
      this.byte(0);
    }
    typed(a: ArrayBufferView) {
      this.num(a.byteLength);
      this.bytes(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
    any(v: unknown) {
      if (typeof v === 'number') { this.byte(1); this.num(v); }
      else if (typeof v === 'string') { this.byte(2); this.str(v); }
      else if (typeof v === 'boolean') { this.byte(3); this.byte(v ? 1 : 0); }
      else if (v === null || v === undefined) this.byte(v === null ? 4 : 5);
      else if (ArrayBuffer.isView(v)) { this.byte(6); this.typed(v); }
      else if (Array.isArray(v)) { this.byte(7); this.num(v.length); for (const x of v) this.any(x); }
      else if (typeof v === 'object') {
        this.byte(8);
        const o = v as Record<string, unknown>;
        for (const k of Object.keys(o).sort()) { this.str(k); this.any(o[k]); }
      } else this.str(String(v));
    }
    hex() {
      let h1 = this.h1, h2 = this.h2;
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    }
  }

  const hashOf = (fill: (h: Hash) => void) => { const h = new Hash(); fill(h); return h.hex(); };

  // ---- Digest: one hash per part of the game's state, plus readable figures ----------------------

  const BUILDING_FIELDS = ['id', 'type', 'x', 'y', 'size', 'variant', 'occ', 'happy', 'base', 'fire', 'burn', 'crime', 'born', 'road'];
  const CAR_FIELDS = ['id', 'kind', 'color', 'x', 'y', 'z', 'dir', 'state', 'alpha', 'k', 't', 'speed', 'dest'];
  const MAPS = ['park', 'shop', 'civic', 'poll', 'nature', 'police', 'fire', 'crime', 'traffic'];
  const RUINS = 13;

  function digest() {
    const { game, world: w, sim: s, cars, fires, particles } = state();
    const blds = [...w.buildings.values()].sort((a: any, b: any) => a.id - b.id);
    let burning = 0, ruins = 0;
    for (const b of blds) { if (b.fire > 0) burning++; if (b.type === RUINS) ruins++; }
    return {
      map: hashOf((h) => {
        h.any([w.n, w.seed, w.style, w.relief]);
        for (const a of [w.terrain, w.deco, w.road, w.bld, w.h, w.waterDist]) h.typed(a);
      }),
      buildings: hashOf((h) => { for (const b of blds) for (const k of BUILDING_FIELDS) h.any(b[k]); }),
      town: hashOf((h) => {
        const saved = game.town.toSave();
        h.any([saved.street, saved.culture, saved.cityHistory, saved.news, saved.taxRate, saved.matches, saved.squirrels]);
        for (const b of blds) h.any([b.house, b.farm, b.tradeHistory, s.operations.get(b.id)]);
      }),
      economy: hashOf((h) => h.any([game.mode, game.funds, game.month, game.year, game.milestone, s.tick, game.timeOfDay, game.clock])),
      stats: hashOf((h) => h.any(s.stats)),
      maps: hashOf((h) => { if (s.maps) for (const k of MAPS) h.typed(s.maps[k]); }),
      cars: hashOf((h) => {
        h.any([cars.list.length, cars.nextId, cars.civilians, cars.gaveUp]);
        for (const c of cars.list) for (const k of CAR_FIELDS) h.any(c[k]);
      }),
      fires: hashOf((h) => {
        h.any([fires.acc, fires.time]);
        for (const k of [...fires.trees.keys()].sort((a: number, b: number) => a - b)) h.any([k, fires.trees.get(k)]);
      }),
      particles: hashOf((h) => {
        h.num(particles.list.length);
        for (const p of particles.list) h.any([p.kind, p.x, p.y, p.z, p.life]);
      }),
      undo: hashOf((h) => h.any([game.undoStack.length, game.redoStack.length, game.variantSalt])),
      info: {
        pop: s.stats.pop, funds: Math.round(game.funds), buildings: w.buildings.size, burning, ruins,
        roads: s.stats.roads, cars: cars.list.length, particles: particles.list.length,
        month: game.month, year: game.year, tick: s.tick,
      },
    };
  }

  // ---- Rules that must always hold ---------------------------------------------------------------

  const MAX_HEIGHT = 8, WATER = 2;

  function invariants(): string[] {
    const { game, world: w, sim: s } = state();
    const n = w.n, m = n + 1, out: string[] = [];
    const covered = new Map<number, number>();
    for (let i = 0; i < n * n; i++) {
      const id = w.bld[i];
      if (!id) continue;
      const b = w.buildings.get(id), x = i % n, y = (i / n) | 0;
      if (!b) { out.push(`tile ${x},${y} holds missing building ${id}`); continue; }
      if (x < b.x || y < b.y || x >= b.x + b.size || y >= b.y + b.size) out.push(`tile ${x},${y} holds building ${id} outside its footprint`);
      if (w.road[i]) out.push(`road under building ${id} at ${x},${y}`);
      covered.set(id, (covered.get(id) || 0) + 1);
    }
    for (const b of w.buildings.values()) {
      if ((covered.get(b.id) || 0) !== b.size * b.size) out.push(`building ${b.id} covers ${covered.get(b.id) || 0} tiles, not ${b.size * b.size}`);
      if (!(b.occ >= 0)) out.push(`building ${b.id} has occupancy ${b.occ}`);
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const c = [w.h[y * m + x], w.h[y * m + x + 1], w.h[(y + 1) * m + x + 1], w.h[(y + 1) * m + x]];
        const lo = Math.min(...c), hi = Math.max(...c);
        if (hi > MAX_HEIGHT) out.push(`corner above ${MAX_HEIGHT} at tile ${x},${y}`);
        if (hi - lo > 1) out.push(`tile ${x},${y} corners differ by ${hi - lo} steps`);
        if (w.terrain[y * n + x] === WATER && hi > 0) out.push(`water tile ${x},${y} is raised`);
      }
    }
    if (s.stats.pop > s.stats.cap) out.push(`population ${s.stats.pop} above capacity ${s.stats.cap}`);
    if (!Number.isFinite(game.funds)) out.push(`funds are ${game.funds}`);
    if (!(game.month >= 0 && game.month < 12)) out.push(`month is ${game.month}`);
    return out;
  }

  // ---- Driving the game through its tools ---------------------------------------------------------

  const log: Array<[string, number, number, number, number, boolean]> = [];

  function sizeOf(tool: string): number {
    const p = state().game.plan({ tool, sx: 0, sy: 0, ex: 0, ey: 0 });
    return p && p.size ? p.size : 1;
  }

  // Drags tool from tile (x0, y0) to (x1, y1), as the player would. For buildings, (x, y) is the
  // footprint's top-left tile. True when the map changed.
  function use(tool: string, x0: number, y0: number, x1 = x0, y1 = y0): boolean {
    const { game } = state();
    game.setTool(tool);
    const off = (sizeOf(tool) - 1) / 2;
    const before = game.world.version;
    game.beginDrag({ x: x0 + off + 0.5, y: y0 + off + 0.5 });
    game.updateDrag({ x: x1 + off + 0.5, y: y1 + off + 0.5 });
    game.endDrag();
    const changed = game.world.version !== before;
    log.push([tool, x0, y0, x1, y1, changed]);
    return changed;
  }

  function roadBeside(x: number, y: number, s: number): boolean {
    const w = state().world;
    for (let i = 0; i < s; i++) {
      if (w.hasRoad(x + i, y - 1) || w.hasRoad(x + i, y + s) || w.hasRoad(x - 1, y + i) || w.hasRoad(x + s, y + i)) return true;
    }
    return false;
  }

  // Places a building with the first free spot beside a road in the area, scanning row by row.
  function placeIn(tool: string, x0: number, y0: number, x1: number, y1: number): boolean {
    const { game } = state();
    const s = sizeOf(tool);
    for (let y = y0; y + s - 1 <= y1; y++) {
      for (let x = x0; x + s - 1 <= x1; x++) {
        const p = game.plan({ tool, sx: x, sy: y, ex: x, ey: y });
        if (p && p.count > 0 && roadBeside(x, y, s)) return use(tool, x, y);
      }
    }
    log.push([tool, x0, y0, x1, y1, false]);
    return false;
  }

  // The dry area of w x h tiles with the least height range, nearest the middle of the map.
  function findSite(wd: number, ht: number) {
    const w = state().world, n = w.n, m = n + 1;
    let best: { x: number; y: number; score: number } | null = null;
    for (let y = 1; y + ht < n - 1; y++) {
      for (let x = 1; x + wd < n - 1; x++) {
        let wet = false;
        for (let j = 0; j < ht && !wet; j++) for (let i = 0; i < wd; i++) if (w.terrain[(y + j) * n + x + i] === WATER) { wet = true; break; }
        if (wet) continue;
        let lo = 99, hi = -1;
        for (let j = 0; j <= ht; j++) for (let i = 0; i <= wd; i++) { const v = w.h[(y + j) * m + x + i]; if (v < lo) lo = v; if (v > hi) hi = v; }
        const score = (hi - lo) * 1000 + Math.abs(x + wd / 2 - n / 2) + Math.abs(y + ht / 2 - n / 2);
        if (!best || score < best.score) best = { x, y, score };
      }
    }
    if (!best) throw new Error(`no dry ${wd}x${ht} site on this map`);
    return best;
  }

  function start() {
    const { game } = state();
    if (game.modalOpen) game.ui.closeModal();
  }

  // A small town on a budget: levelling, roads (a long one over hills and water), homes, shops,
  // services, landscaping, a bulldozed corner, and undo and redo.
  function budgetTown() {
    const { game } = state();
    log.length = 0;
    game.newCity({ name: 'Harness Budget', size: 'small', style: 'river', relief: 'rolling', mode: 'budget', seed: 4242 });
    game.town.funds = 40_000; // enough for all of it before the clock starts
    const n = game.world.n, W = 24, H = 16, { x, y } = findSite(W, H);
    use('level', x, y, x + W - 1, y + H - 1);
    for (const r of [1, 7, 13]) use('road', x, y + r, x + W - 1, y + r);
    for (const c of [1, 12, 22]) use('road', x + c, y + 1, x + c, y + 13);
    use('house', x + 2, y + 2, x + 11, y + 2);
    use('apartment', x + 2, y + 6, x + 11, y + 6);
    use('shop', x + 2, y + 8, x + 11, y + 8);
    use('house', x + 2, y + 12, x + 11, y + 12);
    use('park', x + 2, y + 14, x + 5, y + 14);
    for (const t of ['office', 'factory', 'police', 'fire', 'townhall']) placeIn(t, x + 13, y + 2, x + 21, y + 12);
    use('road', x + 22, y + 10, n - 2, y + 10);
    use('trees', x + 6, y + 15, x + 11, y + 15);
    use('sand', x + 13, y + 14, x + 15, y + 15);
    use('grass', x + 14, y + 14, x + 15, y + 15);
    if (x >= 4) use('raise', x - 3, y + 2, x - 2, y + 4);
    if (x + W + 3 < n) use('lower', x + W + 1, y + 2, x + W + 2, y + 3);
    if (x + W + 4 < n) use('water', x + W + 1, y + 12, x + W + 3, y + 14);
    use('bulldoze', x + 5, y + 12, x + 6, y + 13);
    game.undo();
    game.undo();
    game.redo();
    game.setTool('inspect');
    return { site: [x, y], log: log.slice() };
  }

  // A larger sandbox town on hilly ground with every building type.
  function sandboxTown() {
    const { game } = state();
    log.length = 0;
    game.newCity({ name: 'Harness Sandbox', size: 'medium', style: 'coast', relief: 'hilly', mode: 'sandbox', seed: 780 });
    const n = game.world.n, W = 34, H = 26, { x, y } = findSite(W, H);
    use('level', x, y, x + W - 1, y + H - 1);
    for (const r of [1, 8, 15, 22]) use('road', x, y + r, x + W - 1, y + r);
    for (const c of [1, 12, 23, 32]) use('road', x + c, y + 1, x + c, y + 22);
    use('house', x + 2, y + 2, x + 11, y + 2);
    use('apartment', x + 2, y + 7, x + 11, y + 7);
    use('shop', x + 2, y + 9, x + 11, y + 9);
    use('house', x + 2, y + 14, x + 11, y + 14);
    use('apartment', x + 2, y + 16, x + 11, y + 16);
    use('park', x + 2, y + 21, x + 5, y + 21);
    use('house', x + 6, y + 21, x + 11, y + 21);
    for (const t of ['tower', 'mall', 'office', 'office', 'factory', 'factory']) placeIn(t, x + 13, y + 2, x + 22, y + 21);
    for (const t of ['stadium', 'police', 'police', 'fire', 'fire', 'townhall']) placeIn(t, x + 24, y + 2, x + 31, y + 21);
    use('road', x + 32, y + 4, n - 2, y + 4);
    use('road', x, y + 18, 1, y + 18);
    use('trees', x + 2, y + 24, x + 20, y + 25);
    if (y >= 4) use('raise', x + 4, y - 3, x + 6, y - 2);
    if (x + W + 3 < n) use('lower', x + W + 1, y + 8, x + W + 2, y + 10);
    if (x + W + 4 < n) use('water', x + W + 1, y + 14, x + W + 3, y + 16);
    use('bulldoze', x + 8, y + 14, x + 9, y + 15);
    game.setTool('inspect');
    return { site: [x, y], log: log.slice() };
  }

  // Sets the view for a picture: the site's middle in the middle of the screen, at the zoom a new
  // city starts with, at a time of day and with a data view.
  function frameView(cx: number, cy: number, timeOfDay: number, overlay: string) {
    const { game, renderer: r } = state();
    game.setSpeed(0);
    game.timeOfDay = timeOfDay;
    game.setOverlay(overlay);
    r.setZoomNow(Math.min(56, Math.max(22, r.fitZoom() * 1.7)));
    r.centerOn(cx, cy);
  }

  function capture(): string {
    return (document.getElementById('view') as HTMLCanvasElement).toDataURL('image/png');
  }

  W.__harness = { digest, invariants, use, placeIn, findSite, start, budgetTown, sandboxTown, frameView, capture };
}

// Runs in a page without the game: compares two PNGs (base64) pixel by pixel.
export async function diffPngs(pair: [string, string]) {
  const load = (b64: string) => new Promise<HTMLImageElement>((ok, fail) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => fail(new Error('bad PNG'));
    im.src = 'data:image/png;base64,' + b64;
  });
  const [a, b] = await Promise.all([load(pair[0]), load(pair[1])]);
  if (a.width !== b.width || a.height !== b.height) return { size: `${a.width}x${a.height} vs ${b.width}x${b.height}`, pixels: -1, max: 255, box: null };
  const pixels = (im: HTMLImageElement) => {
    const c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  const pa = pixels(a), pb = pixels(b), w = a.width;
  let count = 0, max = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let i = 0; i < pa.length; i += 4) {
    const d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2]));
    if (!d) continue;
    count++;
    if (d > max) max = d;
    const p = i / 4, x = p % w, y = (p / w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { size: '', pixels: count, max, box: count ? [x0, y0, x1, y1] : null };
}
