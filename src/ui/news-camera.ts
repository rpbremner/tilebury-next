import { lerp, smoothstep } from '../core/util.js';
import type { World } from '../core/world.js';
import type { Renderer } from '../view/render.js';
import type { UI } from './ui.js';

interface View {
  u: number;
  v: number;
  zoom: number;
  rot: number;
}

interface Glide {
  from: View;
  to: View;
  focus: { sx: number; sy: number };
  elapsed: number;
  u: number;
  v: number;
}

const CLOSE_ZOOM = 52, DURATION = 0.42;

export function newsCamera(ui: UI, dock: HTMLElement, sheet: MediaQueryList) {
  const game = ui.game, r: Renderer = game.renderer;
  const bar = dock.querySelector<HTMLElement>('.news-bar')!, card = dock.querySelector<HTMLElement>('.news-card')!;
  const back = dock.querySelector<HTMLButtonElement>('.news-return')!;
  const jump = dock.querySelector<HTMLButtonElement>('.news-foot .news-jump')!;
  const inspector = ui.$('inspector')!, toolbar = ui.$('toolbar')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let previous: View | null = null, glide: Glide | null = null, world: World | null = null;

  // Use the dock's insets, including a wrapped pill. On a phone leave a
  // strip of map between the pill and the inspector, not under the sheet.
  // The farm slip and toasts flow inside the dock, under the pill or story.
  // --news-pill lets a phone on its side flash a headline beside the pill.
  function layout() {
    if (!sheet.matches) {
      document.body.style.removeProperty('--news-row');
      dock.style.removeProperty('--news-bottom');
      dock.style.removeProperty('--news-pill');
      return;
    }
    const row = bar.offsetHeight + 6;
    dock.style.setProperty('--news-pill', `${bar.offsetWidth}px`);
    let scene = 0;
    if (previous && inspector.offsetHeight) {
      const room = inspector.getBoundingClientRect().bottom - dock.offsetTop - row;
      const head = inspector.querySelector<HTMLElement>('.insp-head')!;
      scene = Math.max(0, Math.min(CLOSE_ZOOM * 3, room - head.offsetHeight - 44));
    }
    if (previous && !inspector.offsetHeight && dock.dataset.stage === 'chyron') {
      // A historical tile without an inspector still needs a visible destination.
      dock.style.setProperty('--news-bottom', `${innerHeight - toolbar.offsetTop + 68}px`);
    } else dock.style.removeProperty('--news-bottom');
    document.body.style.setProperty('--news-row', `${row + scene}px`);
  }
  new ResizeObserver(layout).observe(bar);

  function view(): View {
    return { u: r.camU, v: r.camV, zoom: r.zoom, rot: r.rot };
  }

  function stop() {
    if (!glide) return;
    if (r.zoomFocus === glide.focus) {
      r.setZoomNow(r.zoom);
      r.zoomFocus = null;
    }
    glide = null;
    jump.removeAttribute('aria-busy');
  }

  function reset() {
    stop();
    previous = world = null;
    back.hidden = true;
    layout();
  }

  // Advance on the game's real-time clock, even when paused. Let the renderer
  // ease the zoom about the center and cache the destination, not every step.
  function advance(dt: number) {
    if (!glide) return;
    const { from, to, focus } = glide;
    if (game.world !== world) { reset(); return; }
    // The player took over by panning, turning, zooming or using the minimap.
    if (r.camU !== glide.u || r.camV !== glide.v || r.rot !== to.rot || r.zoomFocus !== focus ||
        r.targetZoom !== to.zoom || r.w / 2 !== focus.sx || r.h / 2 !== focus.sy) {
      stop();
      return;
    }
    glide.elapsed += dt;
    const t = smoothstep(0, DURATION, glide.elapsed);
    r.camU = glide.u = t === 1 ? to.u : lerp(from.u, to.u, t);
    r.camV = glide.v = t === 1 ? to.v : lerp(from.v, to.v, t);
    if (t === 1) {
      r.setZoomNow(to.zoom);
      stop();
    }
  }

  function start(from: View, to: View) {
    const focus = { sx: r.w / 2, sy: r.h / 2 };
    world = game.world;
    glide = { from, to, focus, elapsed: 0, u: from.u, v: from.v };
    r.camU = from.u;
    r.camV = from.v;
    r.targetZoom = to.zoom;
    r.zoomFocus = focus;
    if (reduced.matches) advance(DURATION);
  }

  function visit(x: number, y: number) {
    stop();
    const from = view(), zoom = Math.max(from.zoom, CLOSE_ZOOM);
    previous ??= from;
    back.hidden = false;
    jump.setAttribute('aria-busy', 'true');
    layout();
    // Measure the final slot, not the dock's animated right edge as it
    // slides away from a newly opened desktop inspector.
    const right = !sheet.matches && inspector.offsetWidth ? inspector.offsetLeft - 8 : r.w;
    const bottom = sheet.matches && inspector.offsetHeight ? inspector.offsetTop : toolbar.offsetTop;
    const left = right - (dock.dataset.stage === 'pill' ? bar.offsetWidth : dock.offsetWidth) - 12;
    // The pill or the story, not a passing headline, slip or toast under them.
    const below = dock.offsetTop + Math.max(bar.offsetTop + bar.offsetHeight,
      dock.dataset.stage === 'pill' ? 0 : card.offsetTop + card.offsetHeight);
    const underneath = sheet.matches ? bottom - below >= 44 : left < zoom * 4 && bottom - below >= zoom * 4;
    const sx = underneath ? right / 2 : Math.max(0, left) / 2;
    const sy = underneath ? below + (bottom - below) * 0.6 : (dock.offsetTop + bottom) / 2;
    r.centerOn(x, y);
    r.camU += (r.w / 2 - sx) / zoom;
    r.camV += (r.h / 2 - sy) / zoom;
    r.clampCamera();
    start(from, { ...view(), zoom });
  }

  function restore() {
    const to = previous;
    if (!to || world !== game.world) { reset(); return; }
    reset();
    game.select(0);
    if (to.rot !== r.rot) game.rotate(to.rot - r.rot);
    start(view(), to);
  }

  return { visit, restore, advance, stop, reset, layout };
}
