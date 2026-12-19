/* Trade items (3.3): the art of what a flock brings home. Each item has two pictures:
   - carry(): the item on the lead sheep's back as the flock trots home, painted with the sprite
     painter into the sheep's sprite (a small 3D object in the sheep's local coordinates);
   - icon(): the picture on the trade pop-up and in the farm's barn list, a flat 2D drawing.

   ITEM_ART numbers are provisional art IDs: a trotting sheep's look holds its item in `variant`
   (6 bits, 1-63; 0 is no item). They follow the approved starter catalog
   (sheep-trading-content.md), whose records keep the text; each record would name its art.

   Shared here, so the item files don't import items.ts (which imports them): the IDs, the
   interface and a small kit for the common shapes. */
import type { Painter } from './model.ts';

export const ITEM_ART = {
  NONE: 0,
  SECONDHAND_FIDDLE: 1,
  // House
  HALF_A_DUET_SONGBOOK: 2, EMPTIED_RENT_ENVELOPE: 3, BACKYARD_TELESCOPE: 4, HOA_COVENANT_BINDER: 5,
  // Apartments
  HALLWAY_PRACTICE_PAD: 6, LANDLORDS_RENT_LEDGER: 7, TENANT_HANDBOOK: 8,
  // Tower Block (the game's High-Rise)
  PENTHOUSE_NOISE_WAIVER: 9, ROOFTOP_SATELLITE_DISH: 10, DENIED_FLOOR_LEASE_RIDER: 11,
  // Shop (and the fiddle above)
  BACK_ROOM_DECK_OF_CARDS: 12, ASTRONAUT_GARDEN_GNOME: 13, RECALLED_SODA_SIX_PACK: 14,
  // Office Tower
  OFFICE_DRUM_MACHINE: 15, STOCK_CERTIFICATES: 16, GRAZING_NON_COMPETE: 17, LUNAR_ACREAGE_DEED: 18, CRACKED_LAPTOP: 19,
  // Shopping Mall
  DESIGNER_HANDBAG: 20, KIDDIE_ROCKET_RIDE: 21, MANNEQUIN_OCCUPANCY_PERMIT: 22,
  // Factory
  BREAK_ROOM_TURNTABLE: 23, UNION_DUES_JAR: 24, REJECTED_SATELLITE_PANEL: 25, SEALED_LOADING_DOCK_BARREL: 26,
  // Park
  BUSKERS_GUITAR_CASE: 27, UNLISTED_DONOR_PLAQUE: 28, DRAINED_POND_INVENTORY: 29,
  // Town Hall
  UNMARKED_ZONING_ENVELOPE: 30, CIVIC_FANFARE_SCORE: 31, LAUNCH_CORRIDOR_EASEMENT: 32, REDACTED_COUNCIL_MINUTES: 33,
  // Police Station
  EVIDENCE_CASH_BAG: 34, SHEEP_WITNESS_STATEMENT: 35, FILED_LIGHTS_COMPLAINT: 36, INTERROGATION_ROOM_CASSETTE: 37,
  // Fire Station
  PANCAKE_FUNDRAISER_CASHBOX: 38, STATION_KARAOKE_MACHINE: 39, RESCUED_WEATHER_BALLOON: 40, TABBED_BLOCK_PHOTO: 41,
  // Stadium
  STADIUM_ORGAN_CARTRIDGE: 42, NAMING_RIGHTS_DRAFT: 43, DUD_HALFTIME_ROCKET: 44,
} as const;

// The art of each trade item by the game's permanent item ID (src/core/trade-items.ts on the
// sheep logic branch, scout/sheep-core): a trade receipt's itemId gives the number a sheep's look
// carries and itemIcon() draws.
const I = ITEM_ART;
export const ITEM_ART_BY_ID: Readonly<Record<string, number>> = {
  'half-duet': I.HALF_A_DUET_SONGBOOK, 'rent-envelope': I.EMPTIED_RENT_ENVELOPE,
  'backyard-telescope': I.BACKYARD_TELESCOPE, 'hoa-binder': I.HOA_COVENANT_BINDER,
  'practice-pad': I.HALLWAY_PRACTICE_PAD, 'rent-ledger': I.LANDLORDS_RENT_LEDGER, 'tenant-handbook': I.TENANT_HANDBOOK,
  'noise-waiver': I.PENTHOUSE_NOISE_WAIVER, 'satellite-dish': I.ROOFTOP_SATELLITE_DISH, 'lease-rider': I.DENIED_FLOOR_LEASE_RIDER,
  'secondhand-fiddle': I.SECONDHAND_FIDDLE, 'back-room-deck': I.BACK_ROOM_DECK_OF_CARDS,
  'astronaut-gnome': I.ASTRONAUT_GARDEN_GNOME, 'recalled-soda': I.RECALLED_SODA_SIX_PACK,
  'drum-machine': I.OFFICE_DRUM_MACHINE, 'stock-certificates': I.STOCK_CERTIFICATES,
  'grazing-non-compete': I.GRAZING_NON_COMPETE, 'lunar-deed': I.LUNAR_ACREAGE_DEED, 'cracked-laptop': I.CRACKED_LAPTOP,
  'designer-handbag': I.DESIGNER_HANDBAG, 'rocket-ride': I.KIDDIE_ROCKET_RIDE, 'mannequin-permit': I.MANNEQUIN_OCCUPANCY_PERMIT,
  'turntable': I.BREAK_ROOM_TURNTABLE, 'union-dues': I.UNION_DUES_JAR,
  'satellite-panel': I.REJECTED_SATELLITE_PANEL, 'sealed-barrel': I.SEALED_LOADING_DOCK_BARREL,
  'guitar-case': I.BUSKERS_GUITAR_CASE, 'donor-plaque': I.UNLISTED_DONOR_PLAQUE, 'pond-inventory': I.DRAINED_POND_INVENTORY,
  'zoning-envelope': I.UNMARKED_ZONING_ENVELOPE, 'civic-fanfare': I.CIVIC_FANFARE_SCORE,
  'launch-easement': I.LAUNCH_CORRIDOR_EASEMENT, 'council-minutes': I.REDACTED_COUNCIL_MINUTES,
  'evidence-cash': I.EVIDENCE_CASH_BAG, 'witness-statement': I.SHEEP_WITNESS_STATEMENT,
  'lights-complaint': I.FILED_LIGHTS_COMPLAINT, 'interrogation-cassette': I.INTERROGATION_ROOM_CASSETTE,
  'pancake-cashbox': I.PANCAKE_FUNDRAISER_CASHBOX, 'karaoke-machine': I.STATION_KARAOKE_MACHINE,
  'weather-balloon': I.RESCUED_WEATHER_BALLOON, 'tabbed-photo': I.TABBED_BLOCK_PHOTO,
  'organ-cartridge': I.STADIUM_ORGAN_CARTRIDGE, 'naming-rights': I.NAMING_RIGHTS_DRAFT, 'halftime-rocket': I.DUD_HALFTIME_ROCKET,
};

// The two pictures of one item.
export interface ItemArt {
  readonly art: number;
  // How far the item reaches above the sheep's back at full scale, in world units (a sheep is
  // about 0.15 tall). The sheep's sprite grows to fit; leave it out for anything under 0.1.
  readonly height?: number;
  // On the lead sheep's back. (x, y, z) is the top of the back in the sprite's local coordinates,
  // angle the direction of travel, and k the sheep's scale (1 for the flock). Draw in the frame
  // from onBack(), and draw nothing finer than a pixel: p.B * k is the sprite's pixels per tile.
  carry(p: Painter, x: number, y: number, z: number, angle: number, k: number): void;
  // The picture, drawn into a 100 by 100 box: g is already scaled, and px is the real size in
  // pixels (28 to 168 in the preview), for leaving out detail too fine to see.
  icon(g: CanvasRenderingContext2D, px: number): void;
}

// ---- Carrying -----------------------------------------------------------------------------

// The sheep's back as a frame: u along the direction of travel (forward is +), v across it,
// both scaled by k. Returns the local (x, y) for (u, v).
export function onBack(x: number, y: number, angle: number, k: number): (u: number, v: number) => [number, number] {
  const fx = Math.cos(angle), fy = Math.sin(angle), sx = -fy, sy = fx;
  return (u, v) => [x + (fx * u + sx * v) * k, y + (fy * u + sy * v) * k];
}

// A flat four-sided shape lying at height z: corners (u0, v0) to (u1, v1) in the back's frame.
export function flatQuad(p: Painter, at: (u: number, v: number) => [number, number], z: number,
  u0: number, v0: number, u1: number, v1: number, fill: string): void {
  const [ax, ay] = at(u0, v0), [bx, by] = at(u1, v0), [cx, cy] = at(u1, v1), [dx, dy] = at(u0, v1);
  p.poly([ax, ay, z, bx, by, z, cx, cy, z, dx, dy, z], fill);
}

// ---- Icons ----------------------------------------------------------------------------------

// The icons' shared look, set by the Secondhand Fiddle: light from the upper left, a dark warm
// outline, soft gradients, and a shadow on the ground below.
export const INK = '#3a2516';
export const PAPER = '#f6efdc';
export const PAPER_EDGE = '#b9ab8c';

// The soft shadow under an item.
export function iconShadow(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  g.fillStyle = 'rgba(30,20,10,0.18)';
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

// Printed text with no words: bars of ink of uneven length, one per line, from (x, y) down.
export function textLines(g: CanvasRenderingContext2D, x: number, y: number, w: number, lines: number, gap: number,
  color = 'rgba(70,60,50,0.55)', weight = 1.4, seed = 1): void {
  g.fillStyle = color;
  for (let i = 0; i < lines; i++) {
    const r = (((Math.sin((i + 1) * 12.9898 * seed) * 43758.5453) % 1) + 1) % 1, f = 0.55 + 0.45 * r;
    g.fillRect(x, y + i * gap - weight / 2, w * (i === lines - 1 ? f * 0.6 : f), weight);
  }
}

// Handwriting with no words: a looping line from (x, y) to (x + w, y).
export function scribble(g: CanvasRenderingContext2D, x: number, y: number, w: number, color = '#2d3b6b', weight = 1.1, height = 2.2): void {
  g.strokeStyle = color;
  g.lineWidth = weight;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x, y);
  const n = Math.max(3, Math.round(w / 3.2));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    g.quadraticCurveTo(x + w * (t - 0.5 / n), y - height * (i % 2 ? 1 : -0.6), x + w * t, y + (i % 3 === 0 ? 0.6 : 0));
  }
  g.stroke();
}

// A rubber stamp with no words: an inked frame with a bar or two inside, at an angle.
export function stamp(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, angle: number, color = 'rgba(190,40,40,0.75)'): void {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.strokeStyle = color;
  g.lineWidth = Math.max(1, h * 0.12);
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.fillStyle = color;
  g.fillRect(-w * 0.36, -h * 0.12, w * 0.72, h * 0.24);
  g.restore();
}

// ---- Stand-ins -----------------------------------------------------------------------------

// A parcel in a color of its own, for items not drawn yet.
export function standIn(art: number): ItemArt {
  const hue = (art * 47) % 360, body = `hsl(${hue},45%,62%)`, band = `hsl(${hue},55%,38%)`;
  return {
    art,
    carry(p, x, y, z, angle, k) {
      const at = onBack(x, y, angle, k);
      flatQuad(p, at, z, -0.05, -0.035, 0.05, 0.035, p.col('#8a6a45'));
      flatQuad(p, at, z + 0.01, -0.045, -0.03, 0.045, 0.03, p.rgba('#d9c39a', 1));
      flatQuad(p, at, z + 0.011, -0.01, -0.03, 0.01, 0.03, body);
    },
    icon(g) {
      iconShadow(g, 50, 78, 30, 8);
      g.fillStyle = '#c9a877';
      g.strokeStyle = INK;
      g.lineWidth = 1.6;
      g.beginPath();
      g.roundRect(22, 30, 56, 46, 4);
      g.fill();
      g.stroke();
      g.fillStyle = body;
      g.fillRect(44, 30, 12, 46);
      g.fillStyle = band;
      g.fillRect(22, 48, 56, 8);
      g.strokeRect(22, 30, 56, 46);
    },
  };
}
