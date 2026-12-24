import type { Town } from '../src/core/town.ts';
import type { Renderer } from '../src/view/render.js';
import type { WebGLScene } from '../src/view/webgl-sprites.ts';

type Parts = Record<string, number>;
type Frame = { now: number; js: number; parts: Parts; batches: number };
type SpriteQueue = 'required' | 'late' | 'next-light' | 'turn' | 'unknown';
interface Atlas {
  bucket: number;
  bytes: number;
  imageBytes: number;
  late?: object[];
  ahead: object[];
  turns: object[];
  missing: object[];
  fill(): boolean;
  upload(image: object): void;
}
interface SpriteUpload {
  bucket: number;
  target: 'active' | 'destination';
  queue: SpriteQueue;
}
interface Batch {
  active?: Atlas | null;
  spare?: Atlas | null;
  layers?: { bytes: number; stars: (HTMLCanvasElement | null)[] | null; toolWidth: number; toolHeight: number };
}
type Scene = Pick<WebGLScene, 'gl' | 'draw' | 'reservedBytes' | 'imageBytes' | 'tileBytes'> & Batch & { batch?: Batch | null };
type GameWindow = typeof window & {
  tilebury: Pick<Town, 'world' | 'cars' | 'sim' | 'timeOfDay'> & {
    renderer: Omit<Renderer, 'webgl' | 'ctx'> & { webgl: Scene | null; ctx: CanvasRenderingContext2D };
    particles: { list: unknown[] }; ui: object; town: Town;
    frame(now: number): void; rotate(step: number): void; nightFactor?(): number;
  };
};
interface Completion {
  status: 'pending' | 'signaled' | 'unavailable' | 'failed' | 'lost';
  observedAfterFrames?: number;
  observedAfterMs?: number;
}

export type Action = 'rotate-default' | 'rotate-whole' | 'place-house' | 'zoom-in' | 'zoom-out' | 'dusk' | 'pan';

// Playwright sends this function to the page as source. Keep all runtime dependencies inside it.
export function installProfiler(detailed: boolean) {
  const g = (window as GameWindow).tilebury, r = g.renderer;
  const gl = r.webgl?.gl;
  const batch = () => r.webgl?.batch ?? r.webgl; // G2 owns its atlases directly.
  const frames: Frame[] = [];
  let cur: Parts = {}, calls: Parts = {}, on = false, count = false, countFrames = 0;
  let pan = 0, batches = 0, presented = false, tracing = false;

  function memory() {
    const seen = new Set<HTMLCanvasElement>(), MiB = 1 / 1048576;
    function bytes(c?: HTMLCanvasElement | null) {
      if (!c || seen.has(c)) return 0;
      seen.add(c);
      return c.width * c.height * 4;
    }
    function tiles(set: typeof r.ground) {
      let total = 0;
      if (set) for (const t of set.map.values()) for (const look of t.looks) if (look) for (const c of look) total += bytes(c);
      return total;
    }
    const current = tiles(r.ground), previous = tiles(r.groundPrev), overlay = tiles(r.overlayTiles);
    let spriteBytes = 0, sprites = 0;
    for (const e of r.sprites?.byBucket?.values() ?? []) for (const s of e.map.values()) {
      sprites++;
      spriteBytes += bytes(s.canvas);
    }
    const legacy = {
      groundMiB: +((current + previous + overlay) * MiB).toFixed(1), spriteMiB: +(spriteBytes * MiB).toFixed(1), sprites,
      tileTextureMiB: +((r.webgl?.tileBytes ?? 0) * MiB).toFixed(1),
      atlasReservedMiB: +((r.webgl?.reservedBytes ?? 0) * MiB).toFixed(1),
      atlasImageMiB: +((r.webgl?.imageBytes ?? 0) * MiB).toFixed(1),
    };
    if (!detailed) return legacy;
    let pool = 0;
    for (const c of r.tilePool ?? []) pool += bytes(c);
    const b = batch(), layers = b?.layers;
    const atlas = (a?: Atlas | null) => a ? { bucket: a.bucket, reservedBytes: a.bytes, imageBytes: a.imageBytes } : null;
    return { ...legacy,
      canvasBytes: { current, previous, overlay, pool, sprites: spriteBytes, stars: bytes(layers?.stars?.[0]), tools: bytes(r.toolImage?.canvas) },
      textures: { tilePageBytes: layers?.bytes ?? 0, toolBytes: layers ? layers.toolWidth * layers.toolHeight * 4 : 0,
        active: atlas(b?.active), spare: atlas(b?.spare) },
    };
  }

  // Capture the native poll before instrumenting the game's own clientWaitSync.
  // A signal bounds completion from above; this is not a GPU execution timer.
  const poll = gl?.clientWaitSync?.bind(gl);
  const pending: { sync: WebGLSync; index: number; at: number; result: Completion }[] = [];
  function pollFences() {
    if (!gl || !poll) return;
    while (pending.length) {
      const oldest = pending[0], status = poll(oldest.sync, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) break;
      if (status === gl.WAIT_FAILED) oldest.result.status = 'failed';
      else {
        oldest.result.status = 'signaled';
        oldest.result.observedAfterFrames = frames.length - oldest.index;
        oldest.result.observedAfterMs = performance.now() - oldest.at;
      }
      gl.deleteSync(oldest.sync);
      pending.shift();
    }
  }
  function fence(): Completion | null {
    // A fallback can still have queued uploads before abandoning its GL draw.
    if (!gl || (!presented && !batches && !events.some(e => e.op.startsWith('tex')))) return null;
    if (gl.isContextLost()) return { status: 'lost' };
    if (!poll || !gl.fenceSync) return { status: 'unavailable' };
    const at = performance.now(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return { status: 'failed' };
    const result: Completion = { status: 'pending' };
    pending.push({ sync, index: frames.length, at, result });
    return result;
  }

  let sprite: SpriteUpload | null = null, boundArray: WebGLTexture | null = null;
  let newArrays = new WeakSet<WebGLTexture>();
  function traceAtlas() {
    if (!gl) return;
    gl.canvas.addEventListener('webglcontextlost', () => {
      boundArray = null;
      for (const p of pending) p.result.status = 'lost';
      pending.length = 0;
    });
    const bind = gl.bindTexture;
    gl.bindTexture = function (target, texture) {
      if (target === this.TEXTURE_2D_ARRAY) boundArray = texture;
      return bind.call(this, target, texture);
    };
    // fill pops speculative entries before calling upload. Snapshot the two queues
    // at entry, but let a newly visible image (including a repack) take precedence.
    const active = batch()?.active ?? batch()?.spare;
    // Older builds without these queues still report the raw GL call, with sprite: null.
    if (!active?.fill || !active.upload || !active.missing || !active.ahead || !active.turns) return;
    const proto: Atlas = Object.getPrototypeOf(active), { fill, upload } = proto;
    const queued = new Map<object, SpriteQueue>();
    proto.fill = function () {
      if (!on) return fill.call(this);
      for (const s of this.late ?? []) queued.set(s, 'late');
      for (const s of this.ahead) queued.set(s, 'next-light');
      for (const s of this.turns) queued.set(s, 'turn');
      try { return fill.call(this); } finally { queued.clear(); }
    };
    proto.upload = function (s) {
      if (!on) return upload.call(this, s);
      sprite = { bucket: this.bucket, target: this === batch()?.active ? 'active' : 'destination',
        queue: this.missing.includes(s) ? 'required' : queued.get(s) ?? 'unknown' };
      try { return upload.call(this, s); } finally { sprite = null; }
    };
  }

  let phase = '', frameStart = 0, actionStart = 0, actionMs = 0;
  function event(op: string, args: unknown[], result: unknown, start: number, ms: number) {
    const entry = { op, atMs: start - frameStart, ms };
    if (op === 'renderTile' && Array.isArray(result)) {
      const pixels = (c: HTMLCanvasElement | null) => c ? c.width * c.height : 0;
      return { ...entry, light: args[2] ? 'night' : 'day', lowerPixels: pixels(result[0]), upperPixels: pixels(result[1]) };
    }
    if (op === 'texStorage3D' || op === 'texStorage2D') {
      if (op === 'texStorage3D' && boundArray) newArrays.add(boundArray);
      const width = Number(args[3]), height = Number(args[4]), depth = Number(args[5] ?? 1);
      return { ...entry, width, height, depth, bucket: op === 'texStorage3D' ? r.backend.bucket : null,
        reservedBytes: args[1] === 1 && args[2] === gl?.RGBA8 ? width * height * depth * 4 : null };
    }
    if (op === 'texSubImage3D') {
      return { ...entry, width: Number(args[5]), height: Number(args[6]), depth: Number(args[7]),
        firstAfterStorage: boundArray ? newArrays.delete(boundArray) : null, sprite };
    }
    if (op === 'texImage2D' || op === 'texSubImage2D') {
      const c = args.at(-1);
      const source = c && c === r.toolImage?.canvas ? 'tools' : phase || 'unknown';
      const i = op === 'texImage2D' ? 3 : 4;
      return { ...entry, source, width: c instanceof HTMLCanvasElement ? c.width : Number(args[i]),
        height: c instanceof HTMLCanvasElement ? c.height : Number(args[i + 1]) };
    }
    return { ...entry, result: typeof result === 'number' ? result : null };
  }
  let events: ReturnType<typeof event>[] = [];

  function wrap(obj: object, name: string, record = false, label = name) {
    const f = Reflect.get(obj, name);
    if (typeof f !== 'function') throw new Error(`Cannot instrument ${label}`);
    Reflect.set(obj, name, function (this: object, ...args: unknown[]) {
      if (record && on) calls[label] = (calls[label] ?? 0) + 1;
      const previous = phase;
      if (!record) phase = label;
      const start = performance.now();
      let result: unknown;
      try { return result = f.apply(this, args); } finally {
        const ms = performance.now() - start;
        cur[label] = (cur[label] ?? 0) + ms;
        if (record && tracing && on) events.push(event(name, args, result, start, ms));
        phase = previous;
      }
    });
  }
  for (const n of ['drawSky', 'drawGround', 'drawOverlay', 'drawStreetLights', 'drawObjects', 'drawStatusIcons']) wrap(r, n);
  if ('syncGround' in r) wrap(r, 'syncGround');
  wrap(r, 'renderTile', true);
  wrap(g.sim, 'step', false, 'sim.step');
  wrap(g.sim, 'recompute', false, 'sim.recompute');
  wrap(g.cars, 'update', false, 'cars.update');
  wrap(g.particles, 'update', false, 'particles.update');
  wrap(g.ui, 'update', false, 'ui.update');
  if (r.webgl) {
    const gl = r.webgl.gl;
    const compose = r.webgl.draw;
    r.webgl.draw = function (...args) {
      const t = performance.now();
      presented = compose.apply(this, args);
      cur['webgl.draw'] = performance.now() - t;
      return presented;
    };
    const draw = gl.drawArraysInstanced;
    gl.drawArraysInstanced = function (mode, first, n, instances) {
      batches++;
      draw.call(this, mode, first, n, instances);
    };
  }

  let previousNow: number | undefined;
  function sample(now: number, js: number) {
    const b = batch();
    return { index: frames.length, startMs: frameStart - actionStart, intervalMs: previousNow === undefined ? null : now - previousNow,
      jsMs: js, parts: cur, draws: batches, renderer: presented ? 'webgl2' : gl ? 'fallback' : 'canvas',
      rotation: r.rot, zoom: r.zoom, targetBucket: r.backend.bucket, activeBucket: b?.active?.bucket ?? null,
      spareBucket: b?.spare?.bucket ?? null, tilePageBytes: r.webgl?.tileBytes ?? 0, atlasReservedBytes: r.webgl?.reservedBytes ?? 0,
      events, completion: fence() };
  }
  let timeline: ReturnType<typeof sample>[] = [];
  const orig = g.frame;
  g.frame = function (now: number) {
    if (tracing && on) { pollFences(); events = []; }
    if (pan) r.pan(pan, 0);
    cur = {};
    batches = 0;
    presented = false;
    frameStart = performance.now();
    orig.call(this, now);
    const js = performance.now() - frameStart;
    if (on) {
      if (tracing) timeline.push(sample(now, js));
      frames.push({ now, js, parts: cur, batches: presented ? batches : 0 });
    }
    previousNow = now;
    if (count) countFrames++;
  };

  function startView() { frames.length = 0; on = true; }
  function stats() {
    on = false;
    const F = frames, iv: number[] = [];
    for (let i = 1; i < F.length; i++) iv.push(F[i].now - F[i - 1].now);
    const js = F.slice(1).map(f => f.js);
    const q = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(f * s.length))].toFixed(1) : 0; };
    const avg = (a: number[]) => a.length ? +(a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)).toFixed(2) : 0;
    const parts: Parts = {};
    for (const f of F.slice(1)) for (const k in f.parts) parts[k] = (parts[k] || 0) + f.parts[k];
    for (const k in parts) parts[k] = +(parts[k] / Math.max(1, F.length - 1)).toFixed(2);
    return {
      fps: +(iv.length / (iv.reduce((s, v) => s + v, 0) / 1000 || 1)).toFixed(1), meanMs: avg(iv), p95: q(iv, 0.95), worst: q(iv, 1),
      over33: iv.filter(v => v > 33).length, jsMean: avg(js), jsP95: q(js, 0.95), parts,
      cars: g.cars.list.length, particles: g.particles.list.length, zoom: +r.zoom.toFixed(1), pop: g.sim.stats.pop,
      frames: F.length, batched: F.filter(f => f.batches === 1).length, memory: memory(),
    };
  }
  const methods = ['drawImage', 'fill', 'fillRect', 'stroke'] as const;
  function countOn() {
    calls = {}; countFrames = 0;
    for (const m of methods) {
      const f = CanvasRenderingContext2D.prototype[m];
      Reflect.set(r.ctx, m, function (this: CanvasRenderingContext2D, ...a: unknown[]) {
        calls[m] = (calls[m] || 0) + 1;
        return Reflect.apply(f, this, a);
      });
    }
    count = true;
  }
  function countOff() {
    for (const m of methods) Reflect.deleteProperty(r.ctx, m);
    count = false;
    const out: Parts = {};
    for (const k in calls) out[k] = Math.round(calls[k] / Math.max(1, countFrames));
    return out;
  }

  function trace() {
    tracing = detailed;
    if (!gl) return;
    if (detailed) traceAtlas();
    for (const method of ['texImage2D', 'texStorage2D', 'texSubImage2D', 'texStorage3D', 'texSubImage3D', 'clientWaitSync', 'getError']) {
      wrap(gl, method, true);
    }
    // Only the copy that presents the GL surface, not individual Canvas sprites.
    const draw = r.ctx.drawImage, surface = gl.canvas;
    r.ctx.drawImage = function (...args: unknown[]) {
      if (!on || args[0] !== surface) return Reflect.apply(draw, this, args);
      const t = performance.now();
      Reflect.apply(draw, this, args);
      cur.present = (cur.present || 0) + performance.now() - t;
      calls.present = (calls.present || 0) + 1;
    };
  }
  let before: ReturnType<typeof memory> | undefined;
  function startHitch(key: Action) {
    frames.length = 0;
    calls = {};
    if (tracing) { before = memory(); newArrays = new WeakSet(); }
    // Arm and trigger in the same page task so no idle frame precedes the action.
    on = true;
    actionStart = performance.now();
    switch (key) {
      case 'rotate-default': case 'rotate-whole': g.rotate(1); break;
      case 'place-house': {
        const w = g.world, n = w.n;
        let placed = false;
        for (let y = n >> 2; !placed && y < n; y++) for (let x = n >> 2; x < n; x++) {
          if (w.canPlace(1, x, y, 1) === null && w.hasRoadAccess({ x, y, size: 1 })) {
            r.centerOn(x, y);
            if (!g.town.commit({ tool: 'house', sx: x, sy: y, ex: x, ey: y })) throw new Error('House placement failed');
            placed = true;
            break;
          }
        }
        if (!placed) throw new Error('No accessible house site in the benchmark city');
        break;
      }
      case 'zoom-in': r.zoomBy(1.6, r.w / 2, r.h / 2); break;
      case 'zoom-out': r.zoomBy(r.fitZoom() / r.zoom, r.w / 2, r.h / 2); break;
      case 'dusk': g.timeOfDay = 0.72; delete g.nightFactor; break;
      case 'pan': pan = 8; break;
    }
    actionMs = performance.now() - actionStart;
  }
  function finishHitch() {
    on = false;
    pan = 0;
    // Leave the tail explicitly pending rather than waiting for the last draw.
    if (gl) for (const p of pending) gl.deleteSync(p.sync);
    pending.length = 0;
    if (frames.length < 2) throw new Error('Not enough frames to measure an action');
    const iv = frames.slice(1).map((f, i) => +(f.now - frames[i].now).toFixed(1));
    const slow = frames.reduce((m, f) => f.js > m.js ? f : m);
    const parts: Parts = {};
    for (const k in slow.parts) parts[k] = +slow.parts[k].toFixed(1);
    const result = { worstInterval: Math.max(...iv), over33: iv.filter(v => v > 33).length, frames: frames.length, calls,
      batched: frames.filter(f => f.batches === 1).length, maxJs: +slow.js.toFixed(1), slowestParts: parts,
      ...(tracing && { diagnostics: { actionMs, before, after: memory(), timeline } }) };
    timeline = [];
    events = [];
    return result;
  }
  return { startView, stats, countOn, countOff, trace, startHitch, finishHitch };
}
