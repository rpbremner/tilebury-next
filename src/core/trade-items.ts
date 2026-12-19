import { BT, type BuildingType } from './catalog.ts';

export const LEANS = ['music', 'money', 'space', 'weird'] as const;
export type Lean = (typeof LEANS)[number];

export interface TradeItem {
  readonly id: string;
  readonly partnerType: BuildingType;
  readonly name: string;
  readonly lean: Lean;
  readonly stage: 'Early' | 'Grown';
  readonly note: string;
  readonly retired?: boolean;
}

// IDs are permanent. Retire rather than delete an old offer: the barn and news
// still need its wording. The partner and lean on an earned receipt are historical.
export const TRADE_ITEMS: readonly TradeItem[] = [
  { id: 'half-duet', partnerType: BT.HOUSE, name: 'Half a Duet Songbook', lean: 'music', stage: 'Early',
    note: 'Sawed down the spine. Both halves stamped SETTLED by the family court clerk.' },
  { id: 'rent-envelope', partnerType: BT.HOUSE, name: 'Emptied Rent Envelope', lean: 'money', stage: 'Early',
    note: `Landlord's handwriting: "Collected. Do not ask the flock."` },
  { id: 'backyard-telescope', partnerType: BT.HOUSE, name: 'Backyard Telescope', lean: 'space', stage: 'Early',
    note: 'Tripod locked at window height. HOA warning letter still taped to the barrel.' },
  { id: 'hoa-binder', partnerType: BT.HOUSE, name: 'HOA Covenant Binder', lean: 'weird', stage: 'Grown',
    note: 'Page 1: no visible laundry. Page 40: no visible residents after dusk.' },

  { id: 'practice-pad', partnerType: BT.APARTMENT, name: 'Hallway Practice Pad', lean: 'music', stage: 'Early',
    note: `Super's note: "Quiet hours do not cover hooves."` },
  { id: 'rent-ledger', partnerType: BT.APARTMENT, name: `Landlord's Rent Ledger`, lean: 'money', stage: 'Early',
    note: 'Unit 4B: three sheep, rent paid early, no complaints. Margin note: "Raise their rent."' },
  { id: 'tenant-handbook', partnerType: BT.APARTMENT, name: 'Tenant Handbook', lean: 'weird', stage: 'Grown',
    note: 'Quiet hours, 10 p.m. to 6 a.m. Chanting hours, 6 a.m. to 6:15.' },

  { id: 'noise-waiver', partnerType: BT.TOWER, name: 'Penthouse Noise Waiver', lean: 'music', stage: 'Early',
    note: 'Permits drum kit after midnight. Tenant signature line is a hoof smear.' },
  { id: 'satellite-dish', partnerType: BT.TOWER, name: 'Rooftop Satellite Dish', lean: 'space', stage: 'Grown',
    note: 'Aimed at the Office Tower, not the sky. Super says it picks up "everything."' },
  { id: 'lease-rider', partnerType: BT.TOWER, name: 'Denied-Floor Lease Rider', lean: 'weird', stage: 'Grown',
    note: 'Management addendum: "Sheep may pass Floor 13. Residents may not."' },

  { id: 'secondhand-fiddle', partnerType: BT.SHOP, name: 'Secondhand Fiddle', lean: 'music', stage: 'Early',
    note: 'Pawn tag: "Sold by the bride, the morning after. No returns."' },
  { id: 'back-room-deck', partnerType: BT.SHOP, name: 'Back-Room Deck of Cards', lean: 'money', stage: 'Early',
    note: `Clerk's warning: "Don't play the dentist with it. He already knows."` },
  { id: 'astronaut-gnome', partnerType: BT.SHOP, name: 'Astronaut Garden Gnome', lean: 'space', stage: 'Grown',
    note: 'Clearance tag: "Returned from the moon." Grass stains on both knees.' },
  { id: 'recalled-soda', partnerType: BT.SHOP, name: 'Recalled Soda Six-Pack', lean: 'weird', stage: 'Grown',
    note: 'Recall notice cites "unexplained glowing." Shelf sign still says two for one.' },

  { id: 'drum-machine', partnerType: BT.OFFICE, name: 'Office Drum Machine', lean: 'music', stage: 'Early',
    note: `Found in the CFO's desk. Every saved pattern is named "Q3 Forecast."` },
  { id: 'stock-certificates', partnerType: BT.OFFICE, name: 'Stock Certificates', lean: 'money', stage: 'Early',
    note: 'Issued by Sunrise Pastures Holdings. Registered office: Parking Space 14.' },
  { id: 'grazing-non-compete', partnerType: BT.OFFICE, name: 'Grazing Non-Compete', lean: 'money', stage: 'Grown',
    note: 'Schedule A bars commercial cud-chewing within sight of this tower. Notarized.' },
  { id: 'lunar-deed', partnerType: BT.OFFICE, name: 'Lunar Acreage Deed', lean: 'space', stage: 'Grown',
    note: 'Framed boardroom deed. Brass plate reads: "Acquired via the Employee Pension Fund."' },
  { id: 'cracked-laptop', partnerType: BT.OFFICE, name: 'Cracked Laptop', lean: 'weird', stage: 'Grown',
    note: 'IT ticket: "Fell off the roof during the audit." Status: resolved.' },

  { id: 'designer-handbag', partnerType: BT.MALL, name: 'Designer Handbag', lean: 'money', stage: 'Early',
    note: 'Gold buckle. Stitched interior label reads "Genuine Leather Material Style."' },
  { id: 'rocket-ride', partnerType: BT.MALL, name: 'Kiddie Rocket Ride', lean: 'space', stage: 'Early',
    note: 'Laminated sign: "Out of order since opening day." Coin box: full.' },
  { id: 'mannequin-permit', partnerType: BT.MALL, name: 'Mannequin Occupancy Permit', lean: 'weird', stage: 'Grown',
    note: 'Fire code addendum: display mannequins count toward the retail staffing minimum.' },

  { id: 'turntable', partnerType: BT.FACTORY, name: 'Break-Room Turntable', lean: 'music', stage: 'Early',
    note: 'Shift log: unplugged during the walkout. Needle still down.' },
  { id: 'union-dues', partnerType: BT.FACTORY, name: 'Union Dues Jar', lean: 'money', stage: 'Early',
    note: 'Jar label reads "Local 12 Dues." Receipt inside is from a marina.' },
  { id: 'satellite-panel', partnerType: BT.FACTORY, name: 'Rejected Satellite Panel', lean: 'space', stage: 'Grown',
    note: `Stamped REJECT, then APPROVED, then initialed by the plant manager's brother-in-law.` },
  { id: 'sealed-barrel', partnerType: BT.FACTORY, name: 'Sealed Loading Dock Barrel', lean: 'weird', stage: 'Grown',
    note: 'Stenciled "NOT SOUP." A newer label beneath it: "STILL NOT SOUP."' },

  { id: 'guitar-case', partnerType: BT.PARK, name: `Busker's Guitar Case`, lean: 'music', stage: 'Early',
    note: 'Hand-lettered sign says "Tips." Contents: a button, a parking ticket, half a sandwich.' },
  { id: 'donor-plaque', partnerType: BT.PARK, name: 'Unlisted Donor Plaque', lean: 'money', stage: 'Grown',
    note: `Brass bench dedication. Parks clerk's sticky note: "No such person in tax rolls."` },
  { id: 'pond-inventory', partnerType: BT.PARK, name: 'Drained Pond Inventory', lean: 'weird', stage: 'Grown',
    note: 'Parks crew list: four shopping carts, a safe, a sedan, one ballot box.' },

  { id: 'zoning-envelope', partnerType: BT.TOWNHALL, name: 'Unmarked Zoning Envelope', lean: 'money', stage: 'Early',
    note: 'Stamped RECEIVED by the planning desk. No sender, no letter, very thick.' },
  { id: 'civic-fanfare', partnerType: BT.TOWNHALL, name: 'Civic Fanfare Score', lean: 'music', stage: 'Grown',
    note: `Conductor's margin note: "Play at hearings. Cut brass if the vote fails."` },
  { id: 'launch-easement', partnerType: BT.TOWNHALL, name: 'Launch Corridor Easement', lean: 'space', stage: 'Grown',
    note: 'Grants municipal overflight "as needed." Residential blocks shaded in pencil.' },
  { id: 'council-minutes', partnerType: BT.TOWNHALL, name: 'Redacted Council Minutes', lean: 'weird', stage: 'Grown',
    note: 'Every line blacked out except "Lunch was provided."' },

  { id: 'evidence-cash', partnerType: BT.POLICE, name: 'Evidence Cash Bag', lean: 'money', stage: 'Early',
    note: 'Log says "large amount, seized." Bag holds one raffle ticket and a breath mint.' },
  { id: 'witness-statement', partnerType: BT.POLICE, name: 'Sheep Witness Statement', lean: 'weird', stage: 'Early',
    note: 'Transcript blank. Investigating officer wrote "credible, cooperative" and closed the case.' },
  { id: 'lights-complaint', partnerType: BT.POLICE, name: 'Filed Lights Complaint', lean: 'space', stage: 'Early',
    note: 'Dispatch coded it as night trespass. Altitude box reads "above the roof."' },
  { id: 'interrogation-cassette', partnerType: BT.POLICE, name: 'Interrogation Room Cassette', lean: 'music', stage: 'Grown',
    note: 'Side A labeled "Soft Questions." Side B labeled "Hard Questions," all bagpipes.' },

  { id: 'pancake-cashbox', partnerType: BT.FIRE, name: 'Pancake Fundraiser Cashbox', lean: 'money', stage: 'Early',
    note: 'Lid labeled "New Hose Fund." Folded inside: one brochure for a six-person hot tub.' },
  { id: 'karaoke-machine', partnerType: BT.FIRE, name: 'Station Karaoke Machine', lean: 'music', stage: 'Early',
    note: 'Fire marshal\'s report: cause of fire, this machine. Status: kept for Fridays.' },
  { id: 'weather-balloon', partnerType: BT.FIRE, name: 'Rescued Weather Balloon', lean: 'space', stage: 'Grown',
    note: 'Ladder crew report: "Not a weather balloon." Filed as a weather balloon.' },
  { id: 'tabbed-photo', partnerType: BT.FIRE, name: 'Tabbed Block Photo', lean: 'weird', stage: 'Grown',
    note: 'Polaroid in the cabinet. Back reads "Before"; file tab reads "After."' },

  { id: 'organ-cartridge', partnerType: BT.STADIUM, name: 'Stadium Organ Cartridge', lean: 'music', stage: 'Early',
    note: `Every home cue tuned slightly off-key. Shell sticker: "Gift of the Visiting Club."` },
  { id: 'naming-rights', partnerType: BT.STADIUM, name: 'Naming-Rights Draft', lean: 'money', stage: 'Grown',
    note: 'Sponsor line filled in pencil: "The Flock."' },
  { id: 'halftime-rocket', partnerType: BT.STADIUM, name: 'Dud Halftime Rocket', lean: 'space', stage: 'Grown',
    note: 'Safety sign-off by the city inspector, written on a luxury-box napkin.' },
];

const byId = new Map(TRADE_ITEMS.map(item => [item.id, item]));

export function tradeItem(id: string): TradeItem {
  const item = byId.get(id);
  if (!item) throw new RangeError(`Unknown trade item: ${id}`);
  return item;
}

const early = new Map<number, TradeItem[]>(), grown = new Map<number, TradeItem[]>();
for (const item of TRADE_ITEMS) {
  if (item.retired) continue;
  for (const pool of item.stage === 'Early' ? [early, grown] : [grown]) {
    const items = pool.get(item.partnerType) ?? [];
    items.push(item);
    pool.set(item.partnerType, items);
  }
}

// Use an existing population milestone until town titles arrive. Early items stay in.
export function offers(reached: number): ReadonlyMap<number, readonly TradeItem[]> {
  return reached >= 250 ? grown : early;
}
