/* The browser shell: the page and its canvas, the renderer, the interface, sound and music,
   particles, settings, the saved city in the browser's storage, and the frame loop. The town
   itself (src/core/town.ts) runs without a browser: the shell draws it, passes the player's
   actions to it, and turns what it reports into toasts, sounds and particles. */
import { clamp, smoothstep } from './core/util.js';
import { BUILDINGS, GAME_TITLE, OVERLAYS, SPEEDS, TOOL_BY_ID } from './core/config.js';
import { Town } from './core/town.ts';
import { Renderer } from './view/render.js';
import { Particles } from './view/particles.js';
import { Music, Sfx, volumeGain } from './ui/audio.js';
import { Input } from './ui/input.js';
import { UI } from './ui/ui.js';

// Storage keys of this version. The original Tilebury keeps its city under 'tilebury.save.v1'.
// The two are published on different sites, but these keys never touch the original's, so that
// no change of address can read or overwrite its city.
const SAVE_KEY = 'tilebury-next.save.v1';
const SETTINGS_KEY = 'tilebury-next.settings.v1';

function loadSettings() {
  const defaults = { sound: true, sfxLevel: 75, music: true, musicLevel: 50, musicTrack: 0, grid: false, dayNight: true, minimap: true, fires: true };
  try {
    return Object.assign(defaults, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch (e) {
    return defaults;
  }
}

class Game {
  constructor() {
    this.settings = loadSettings();
    this.canvas = document.getElementById('view');
    // The town reads its settings (fires, day and night) from this same object.
    this.town = new Town({ settings: this.settings });
    this.town.on((e) => this.onTownEvent(e));
    this.tool = 'inspect';
    this.groupTool = { homes: 'house', work: 'shop', services: 'park', land: 'trees' };
    this.overlay = 'none';
    this.drag = null;
    this.hoverWorld = null;
    this.hoverScreen = null;
    this.speedIndex = 1;
    this.selectedId = 0;
    this.modalOpen = false;
    this.unsaved = false;
    this.saveTimer = 0;
    this.uiTimer = 0;

    this.particles = new Particles(this);
    this.sfx = new Sfx();
    this.sfx.enabled = this.settings.sound;
    this.sfx.volume = volumeGain(this.settings.sfxLevel);
    this.music = new Music(this);
    this.renderer = new Renderer(this.canvas, this);

    const loaded = this.loadGame();
    if (!loaded) this.newCity({ name: GAME_TITLE, size: 'medium', style: 'river', relief: 'rolling', mode: 'sandbox', seed: Math.floor(Math.random() * 1e6) });
    this.ui = new UI(this);
    this.input = new Input(this, this.canvas);
    this.ui.onToolChanged();
    this.ui.onSpeedChanged();
    this.ui.update();
    if (!loaded) this.ui.openModal('welcome');

    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.saveGame(); });
    window.addEventListener('pagehide', () => this.saveGame());

    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---- The town --------------------------------------------------------------

  // The town's state, for the renderer, the interface, and the tests and benchmarks (which reach
  // the game only through window.tilebury).
  get world() { return this.town.world; }
  get sim() { return this.town.sim; }
  get cars() { return this.town.cars; }
  get fires() { return this.town.fires; }
  get cityName() { return this.town.name; }
  get mode() { return this.town.mode; }
  get funds() { return this.town.funds; }
  get month() { return this.town.month; }
  get year() { return this.town.year; }
  get timeOfDay() { return this.town.timeOfDay; }
  set timeOfDay(t) { this.town.timeOfDay = t; }
  get milestone() { return this.town.milestone; }
  get clock() { return this.town.clock; }
  get undoStack() { return this.town.undoStack; }
  get redoStack() { return this.town.redoStack; }
  get variantSalt() { return this.town.variantSalt; }

  plan(d, hover) { return this.town.plan(d, hover); }
  pushUndo() { this.town.pushUndo(); }
  afterChange() { this.town.afterChange(); }
  undo() { this.town.undo(); }
  redo() { this.town.redo(); }

  // What the town reports, shown and played at once: a burst of dust has to come exactly where it
  // happens, since particles and the simulation share Math.random (until round F6).
  onTownEvent(e) {
    switch (e.type) {
      case 'toast': if (this.ui) this.ui.toast(e.text, e.kind); break;
      case 'sound': this.sfx.play(e.name); break;
      case 'burst': this.particles.burst(e.building, e.count, e.kind); break;
      case 'burstTile': this.particles.burstTile(e.x, e.y, e.count); break;
      case 'burned': if (this.selectedId === e.building.id) this.select(e.ruins.id); break;
      case 'undo': case 'redo': this.drag = null; break;
      case 'changed':
        this.unsaved = true;
        this.saveTimer = Math.min(this.saveTimer, 3);
        this.planCache = null;
        if (this.selectedId && !this.world.buildings.has(this.selectedId)) this.select(0);
        if (this.ui) this.ui.update();
        break;
    }
  }

  // ---- City lifecycle ---------------------------------------------------

  newCity(opts) {
    this.town.newCity(opts);
    this.particles.clear();
    this.selectedId = 0;
    this.drag = null;
    const r = this.renderer, n = this.world.n;
    r.resize();
    r.rot = 0;
    r.setZoomNow(clamp(r.fitZoom() * 1.7, 22, 56));
    r.centerOn(n / 2, n / 2);
    if (this.ui) {
      this.ui.showInspector(null);
      this.ui.onViewRotated();
      this.ui.update();
    }
    this.saveGame();
  }

  saveGame() {
    if (!this.world) return false;
    try {
      const r = this.renderer, { world, ...saved } = this.town.toSave();
      // The camera is saved too, ahead of the map.
      const data = { ...saved, camera: { u: r.camU, v: r.camV, zoom: r.targetZoom, rot: r.rot }, world };
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      this.unsaved = false;
      return true;
    } catch (e) {
      console.warn('Save failed', e);
      return false;
    }
  }

  loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!this.town.fromSave(d)) return false;
      this.particles.clear();
      // Reopening a save runs one simulation tick, as it always has (to be fixed in round F8).
      this.sim.step();
      const r = this.renderer;
      r.resize();
      if (d.camera) {
        r.rot = (d.camera.rot | 0) & 3;
        r.setZoomNow(d.camera.zoom || 40);
        r.camU = +d.camera.u || 0;
        r.camV = +d.camera.v || 0;
        r.clampCamera();
      } else {
        r.setZoomNow(40);
        r.centerOn(this.world.n / 2, this.world.n / 2);
      }
      return true;
    } catch (e) {
      console.warn('Could not load the saved city; starting a new one.', e);
      return false;
    }
  }

  screenshot() {
    const r = this.renderer;
    r.hideOverlays = true;
    r.render(0);
    r.hideOverlays = false;
    this.canvas.toBlob((blob) => {
      if (!blob) { this.ui.toast('Screenshot failed', 'bad'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${this.cityName.replace(/[^\w-]+/g, '_') || 'city'}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.ui.toast('Screenshot saved');
    }, 'image/png');
  }

  // ---- Settings, speed, time, view --------------------------------------------

  setSetting(key, value) {
    this.settings[key] = value;
    this.saveSettings();
    if (key === 'sound') this.sfx.enabled = value;
    if (key === 'music') this.music.setEnabled(value);
    if (key === 'fires' && !value) this.fires.extinguishAll();
    this.ui.applySettings();
    this.ui.update();
  }

  saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) { /* storage unavailable */ }
  }

  toggleSetting(key) { this.setSetting(key, !this.settings[key]); }

  toggleMusic() {
    this.toggleSetting('music');
    this.ui.toast(this.settings.music ? `Music on: ${this.music.name}` : 'Music off');
  }

  // key: 'sfxLevel' or 'musicLevel'; percent: 0 to 100 (see volumeGain).
  setVolume(key, percent, save) {
    const p = clamp(Math.round(+percent) || 0, 0, 100);
    this.settings[key] = p;
    if (key === 'sfxLevel') this.sfx.setVolume(volumeGain(p));
    else this.music.setVolume(volumeGain(p));
    if (save) this.saveSettings();
  }

  setSpeed(i) {
    this.speedIndex = clamp(i, 0, SPEEDS.length - 1);
    if (this.speedIndex > 0) this.lastSpeed = this.speedIndex;
    this.ui.onSpeedChanged();
  }

  togglePause() { this.setSpeed(this.speedIndex === 0 ? (this.lastSpeed || 1) : 0); }

  rotate(step) {
    this.renderer.rotate(step);
    this.ui.onViewRotated();
    this.refreshCursor();
  }

  setOverlay(id) {
    this.overlay = id;
    this.ui.onOverlayChanged();
  }

  cycleOverlay() {
    const ids = OVERLAYS.map(o => o.id);
    this.setOverlay(ids[(ids.indexOf(this.overlay) + 1) % ids.length]);
  }

  nightFactor() {
    if (!this.settings.dayNight) return 0;
    const t = this.timeOfDay;
    return Math.max(1 - smoothstep(0.2, 0.3, t), smoothstep(0.72, 0.82, t));
  }

  // ---- Tools ---------------------------------------------------------------

  setTool(id) {
    const t = TOOL_BY_ID[id];
    if (!t) return;
    this.drag = null;
    this.tool = id;
    if (this.groupTool[t.group]) this.groupTool[t.group] = id;
    if (id !== 'inspect') this.select(0);
    this.ui.onToolChanged();
    this.refreshCursor();
  }

  escape() {
    if (this.ui.closePopups()) return;
    if (this.drag) { this.cancelDrag(); return; }
    if (this.selectedId) { this.select(0); return; }
    this.setTool('inspect');
  }

  // Top-left tile of the footprint centred under the pointer.
  anchor(t, w) {
    const off = ((t.building ? BUILDINGS[t.building].size : 1) - 1) / 2;
    return { x: Math.floor(w.x - off), y: Math.floor(w.y - off) };
  }

  setHover(w, screen) {
    this.hoverWorld = w;
    this.hoverScreen = screen;
    this.refreshCursor();
  }

  beginDrag(w) {
    const t = TOOL_BY_ID[this.tool];
    if (t.mode === 'pan') return;
    const a = this.anchor(t, w);
    this.drag = { tool: t.id, sx: a.x, sy: a.y, ex: a.x, ey: a.y };
    this.refreshCursor();
  }

  updateDrag(w) {
    if (!this.drag) return;
    const a = this.anchor(TOOL_BY_ID[this.drag.tool], w);
    if (a.x !== this.drag.ex || a.y !== this.drag.ey) {
      this.drag.ex = a.x;
      this.drag.ey = a.y;
      this.refreshCursor();
    }
  }

  endDrag() {
    if (!this.drag) return;
    const d = this.drag;
    this.drag = null;
    this.town.commit(d);
    this.refreshCursor();
  }

  cancelDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.refreshCursor();
  }

  refreshCursor() {
    if (!this.ui) return;
    this.planCache = null;
    this.ui.updateCursor(this.currentPlan(), this.hoverScreen);
  }

  // Plan for the drag in progress, or for a single click at the hovered tile.
  currentPlan() {
    if (this.planCache && this.planCache.version === this.world.version) return this.planCache.plan;
    let plan = null;
    const t = TOOL_BY_ID[this.tool];
    if (this.drag) plan = this.plan(this.drag);
    else if (this.hoverWorld && t.mode !== 'pan') {
      const a = this.anchor(t, this.hoverWorld);
      plan = this.plan({ tool: t.id, sx: a.x, sy: a.y, ex: a.x, ey: a.y }, true);
    }
    this.planCache = { version: this.world.version, plan };
    return plan;
  }

  getPreview() {
    const plan = this.currentPlan();
    if (!plan) return null;
    if (plan.kind === 'rect' && !this.drag && !TOOL_BY_ID[this.tool].building) {
      return { kind: 'hover', x: plan.x0, y: plan.y0, size: 1, ok: true };
    }
    return plan;
  }

  // ---- Selection -----------------------------------------------------------

  clickAt(screen, w) {
    let b = this.renderer.pickBuilding(screen.x, screen.y);
    if (!b) b = this.world.buildingAt(Math.floor(w.x), Math.floor(w.y));
    this.select(b ? b.id : 0);
    if (b) this.sfx.play('click');
  }

  select(id) {
    this.selectedId = id;
    if (this.ui) this.ui.showInspector(id ? this.world.buildings.get(id) : null);
  }

  selectedBuilding() {
    return this.selectedId ? this.world.buildings.get(this.selectedId) || null : null;
  }

  demolishSelected() {
    const b = this.selectedBuilding();
    if (b) this.town.demolish(b.id);
  }

  // ---- Loop ----------------------------------------------------------------

  // Particles come last, after the town's traffic and fires, as they always have: they share
  // Math.random with the simulation (until round F6).
  update(dt) {
    this.input.update(dt);
    this.music.update(dt);
    const speed = this.modalOpen ? 0 : SPEEDS[this.speedIndex];
    this.town.update(dt, speed);
    this.particles.fireEffects(dt);
    this.particles.update(dt, dt * speed);
    this.uiTimer -= dt;
    if (this.uiTimer <= 0) { this.uiTimer = 0.25; this.ui.update(); }
    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 20;
      if (this.unsaved || speed > 0) this.saveGame();
    }
  }

  frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    try {
      this.update(dt);
      this.renderer.render(dt);
    } catch (e) {
      console.error(e);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.tilebury = new Game();
});
