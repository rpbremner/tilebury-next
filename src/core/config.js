/* Game constants and the tool list. */
import { BT, BUILDINGS, CATEGORIES, HOUSE_LEVELS } from './catalog.ts';
export { BT, BUILDINGS };

export const GAME_TITLE = 'Tilebury';

// 2:1 dimetric projection (camera 30 degrees above the ground): one world unit of
// height is ZK x the tile width on screen.
export const ZK = 0.6124;
export const LAND_Z = 0.12;     // land at height step 0, just above the water surface
export const WATER_Z = 0;
export const SEABED_Z = -0.3;
export const BASE_Z = -0.8;     // underside of the map "diorama" block

// Terrain relief. Corner heights are whole steps and the corners of a tile differ by at most one
// step. A step must stay below 1 / (4 * ZK) = 0.41 of a tile: then no slope can hide anything
// behind it, which lets the renderer draw all of the ground before any object.
export const HEIGHT_STEP = 0.3;
export const MAX_HEIGHT = 8;
export const RELIEF = { flat: 'Flat', rolling: 'Rolling', hilly: 'Hilly' };
export const RELIEF_TOP = { flat: 0, rolling: 4, hilly: 8 };

export const TERRAIN = { GRASS: 0, SAND: 1, WATER: 2 };

// Per-tile decorations: tree clusters and rock outcrops.
export const DECO_TREE_MIN = 1, DECO_TREE_MAX = 32;
export const DECO_ROCK_MIN = 40, DECO_ROCK_MAX = 43;
export function isTreeDeco(d) { return d >= DECO_TREE_MIN && d <= DECO_TREE_MAX; }
export function isRockDeco(d) { return d >= DECO_ROCK_MIN && d <= DECO_ROCK_MAX; }

// Within a menu, what unlocks first comes first, then by footprint and price. Staffed services
// follow the amenities on their shelf.
const unlocksAt = def => def.requiredTitle?.residents ?? def.requiredCulture ?? 0;
const staffed = def => Number(def.group === 'services' && def.needsStaff);
const buildingTools = Object.values(BT).filter(type => BUILDINGS[type].group)
  .sort((a, b) => {
    const left = BUILDINGS[a], right = BUILDINGS[b];
    return unlocksAt(left) - unlocksAt(right) || staffed(left) - staffed(right) || left.size - right.size || left.cost - right.cost;
  })
  .map(building => {
    const def = BUILDINGS[building];
    const mode = def.placement ?? (def.size === 1 ? 'rect' : 'single');
    return { id: def.key, building, group: def.group, shelf: def.shelf, mode, key: def.shortcut };
  });

// mode: pan = drag moves the camera, line = drag an L-shaped path,
// rect = drag a rectangle, single = place one building at the end of the drag.
// group: tools are shown directly; the others open from a toolbar category.
/** @typedef {{id: string, name?: string, icon?: string, group: string, shelf?: import('./catalog.ts').ServiceShelf, mode: string, key: string, hint?: string, cost?: number, building?: number}} Tool */
/** @type {Tool[]} */
export const TOOLS = [
  { id: 'inspect', name: 'Select', icon: 'cursor', group: 'tools', mode: 'pan', key: 'Esc',
    hint: 'Drag to move the map. Click a building to inspect it.' },
  { id: 'road', name: 'Road', icon: 'road', group: 'tools', mode: 'line', key: 'R',
    hint: 'Drag to lay a road. It follows the slope and crosses water as a bridge.' },
  { id: 'bulldoze', name: 'Bulldoze', icon: 'bulldoze', group: 'tools', mode: 'rect', key: 'B',
    hint: 'Drag over an area to clear buildings, ruins, roads, trees and rocks.' },
  ...buildingTools,
  { id: 'trees', name: 'Plant Trees', icon: 'trees', group: 'land', mode: 'rect', cost: 5, key: 'T',
    hint: 'Drag to plant trees on open land.' },
  { id: 'raise', name: 'Raise', icon: 'raise', group: 'land', mode: 'rect', cost: 20, key: '',
    hint: 'Drag to raise the ground a step. Nearby land slopes to meet it.' },
  { id: 'lower', name: 'Lower', icon: 'lower', group: 'land', mode: 'rect', cost: 20, key: '',
    hint: 'Drag to lower the ground a step. Nearby land slopes to meet it.' },
  { id: 'level', name: 'Level', icon: 'level', group: 'land', mode: 'rect', cost: 20, key: 'L',
    hint: 'Drag to flatten an area to the height of the tile you start on.' },
  { id: 'water', name: 'Water', icon: 'water', group: 'land', mode: 'rect', cost: 50, key: '',
    hint: 'Drag to dig lakes and canals on low ground. Roads on water become bridges.' },
  { id: 'grass', name: 'Land', icon: 'land', group: 'land', mode: 'rect', cost: 50, key: '',
    hint: 'Drag to fill in water or turn sand into grass.' },
  { id: 'sand', name: 'Sand', icon: 'sand', group: 'land', mode: 'rect', cost: 20, key: '',
    hint: 'Drag to lay sandy beaches.' },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map(t => [t.id, t]));
export const TOOL_GROUPS = CATEGORIES
  .map(g => {
    const tools = TOOLS.filter(t => t.group === g.id);
    if (g.id === 'industry') tools.sort((a, b) => a.building - b.building); // Factory, then the shortlist.
    if (g.id !== 'services') return { ...g, tools };
    const shelves = g.shelves.map(s => ({ ...s, tools: tools.filter(t => t.shelf === s.id) }));
    return { ...g, tools, shelves };
  })
  .filter(g => g.tools.length);

// Economy and pacing.
export const ROAD_COST = 10;
export const FLEET_HALF_LENGTH = Object.freeze({ bus: 0.31, ambulance: 0.21, freight: 0.31 });
export const BRIDGE_COST = 40;
export const TERRAFORM_COST = 20;    // per corner step of ground moved
export const START_FUNDS = 30000;
export const TAX_PER_RESIDENT = HOUSE_LEVELS[1].taxPerResident;
export const TAX_PER_WORKER = 0.75;
export const ROAD_UPKEEP = 0.5;
export const BRIDGE_UPKEEP = 2;
export const SIM_STEP = 0.5;         // game seconds per simulation tick
export const TICKS_PER_MONTH = 16;   // one month every 8 s at 1x
export const DAY_LENGTH = 240;       // seconds per day/night cycle at 1x
export const SPEEDS = [0, 1, 2, 4];
export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const POP_MILESTONES = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];

// Cars come in this many colors (CAR_COLORS in src/view/sprites.js); each car picks one at random.
export const CAR_COLOR_COUNT = 8;

// Saved maps keep their original edge length. Two ground triangles per tile
// must still fit the renderer's 16-bit triangle index.
export const MAP_SIZES = { small: 48, medium: 64, large: 96, wide: 128, vast: 160 };
export const LANDSCAPES = {
  river: 'River valley',
  lakes: 'Lakeland',
  coast: 'Coastline',
  island: 'Island',
};

// Data views: the ground is tinted by a value from the simulation.
export const OVERLAYS = [
  { id: 'none', name: 'Off' },
  { id: 'traffic', name: 'Traffic' },
  { id: 'crime', name: 'Crime' },
  { id: 'police', name: 'Police cover' },
  { id: 'fire', name: 'Fire cover' },
  { id: 'happy', name: 'Happiness' },
  { id: 'smoke', name: 'Smoke' },
];
