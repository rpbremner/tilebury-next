/* The approved starter catalog's trade items (sheep-trading-content.md in the Tilebury Enhancement
   Plan folder), for the preview's stand-in gameplay: each item's name, the kind of building it
   comes from, its lean and stage, its in-world note and its art. The text is the catalog's,
   word for word; the game will keep it in its own data. */
import { BT } from '../../src/core/config.js';
import { ITEM_ART } from '../../src/view/farms/items.ts';

export interface CatalogItem {
  readonly art: number;
  readonly name: string;
  readonly building: number;   // BT
  readonly lean: 'music' | 'money' | 'space' | 'weird';
  readonly stage: 'Early' | 'Grown';
  readonly note: string;
}

const A = ITEM_ART;
export const CATALOG_ITEMS: readonly CatalogItem[] = [
  { art: A.HALF_A_DUET_SONGBOOK, name: `Half a Duet Songbook`, building: BT.HOUSE, lean: 'music', stage: 'Early', note: `Sawed down the spine. Both halves stamped SETTLED by the family court clerk.` },
  { art: A.EMPTIED_RENT_ENVELOPE, name: `Emptied Rent Envelope`, building: BT.HOUSE, lean: 'money', stage: 'Early', note: `Landlord's handwriting: "Collected. Do not ask the flock."` },
  { art: A.BACKYARD_TELESCOPE, name: `Backyard Telescope`, building: BT.HOUSE, lean: 'space', stage: 'Early', note: `Tripod locked at window height. HOA warning letter still taped to the barrel.` },
  { art: A.HOA_COVENANT_BINDER, name: `HOA Covenant Binder`, building: BT.HOUSE, lean: 'weird', stage: 'Grown', note: `Page 1: no visible laundry. Page 40: no visible residents after dusk.` },

  { art: A.HALLWAY_PRACTICE_PAD, name: `Hallway Practice Pad`, building: BT.APARTMENT, lean: 'music', stage: 'Early', note: `Super's note: "Quiet hours do not cover hooves."` },
  { art: A.LANDLORDS_RENT_LEDGER, name: `Landlord's Rent Ledger`, building: BT.APARTMENT, lean: 'money', stage: 'Early', note: `Unit 4B: three sheep, rent paid early, no complaints. Margin note: "Raise their rent."` },
  { art: A.TENANT_HANDBOOK, name: `Tenant Handbook`, building: BT.APARTMENT, lean: 'weird', stage: 'Grown', note: `Quiet hours, 10 p.m. to 6 a.m. Chanting hours, 6 a.m. to 6:15.` },

  { art: A.PENTHOUSE_NOISE_WAIVER, name: `Penthouse Noise Waiver`, building: BT.TOWER, lean: 'music', stage: 'Early', note: `Permits drum kit after midnight. Tenant signature line is a hoof smear.` },
  { art: A.ROOFTOP_SATELLITE_DISH, name: `Rooftop Satellite Dish`, building: BT.TOWER, lean: 'space', stage: 'Grown', note: `Aimed at the Office Tower, not the sky. Super says it picks up "everything."` },
  { art: A.DENIED_FLOOR_LEASE_RIDER, name: `Denied-Floor Lease Rider`, building: BT.TOWER, lean: 'weird', stage: 'Grown', note: `Management addendum: "Sheep may pass Floor 13. Residents may not."` },

  { art: A.SECONDHAND_FIDDLE, name: `Secondhand Fiddle`, building: BT.SHOP, lean: 'music', stage: 'Early', note: `Pawn tag: "Sold by the bride, the morning after. No returns."` },
  { art: A.BACK_ROOM_DECK_OF_CARDS, name: `Back-Room Deck of Cards`, building: BT.SHOP, lean: 'money', stage: 'Early', note: `Clerk's warning: "Don't play the dentist with it. He already knows."` },
  { art: A.ASTRONAUT_GARDEN_GNOME, name: `Astronaut Garden Gnome`, building: BT.SHOP, lean: 'space', stage: 'Grown', note: `Clearance tag: "Returned from the moon." Grass stains on both knees.` },
  { art: A.RECALLED_SODA_SIX_PACK, name: `Recalled Soda Six-Pack`, building: BT.SHOP, lean: 'weird', stage: 'Grown', note: `Recall notice cites "unexplained glowing." Shelf sign still says two for one.` },

  { art: A.OFFICE_DRUM_MACHINE, name: `Office Drum Machine`, building: BT.OFFICE, lean: 'music', stage: 'Early', note: `Found in the CFO's desk. Every saved pattern is named "Q3 Forecast."` },
  { art: A.STOCK_CERTIFICATES, name: `Stock Certificates`, building: BT.OFFICE, lean: 'money', stage: 'Early', note: `Issued by Sunrise Pastures Holdings. Registered office: Parking Space 14.` },
  { art: A.GRAZING_NON_COMPETE, name: `Grazing Non-Compete`, building: BT.OFFICE, lean: 'money', stage: 'Grown', note: `Schedule A bars commercial cud-chewing within sight of this tower. Notarized.` },
  { art: A.LUNAR_ACREAGE_DEED, name: `Lunar Acreage Deed`, building: BT.OFFICE, lean: 'space', stage: 'Grown', note: `Framed boardroom deed. Brass plate reads: "Acquired via the Employee Pension Fund."` },
  { art: A.CRACKED_LAPTOP, name: `Cracked Laptop`, building: BT.OFFICE, lean: 'weird', stage: 'Grown', note: `IT ticket: "Fell off the roof during the audit." Status: resolved.` },

  { art: A.DESIGNER_HANDBAG, name: `Designer Handbag`, building: BT.MALL, lean: 'money', stage: 'Early', note: `Gold buckle. Stitched interior label reads "Genuine Leather Material Style."` },
  { art: A.KIDDIE_ROCKET_RIDE, name: `Kiddie Rocket Ride`, building: BT.MALL, lean: 'space', stage: 'Early', note: `Laminated sign: "Out of order since opening day." Coin box: full.` },
  { art: A.MANNEQUIN_OCCUPANCY_PERMIT, name: `Mannequin Occupancy Permit`, building: BT.MALL, lean: 'weird', stage: 'Grown', note: `Fire code addendum: display mannequins count toward the retail staffing minimum.` },

  { art: A.BREAK_ROOM_TURNTABLE, name: `Break-Room Turntable`, building: BT.FACTORY, lean: 'music', stage: 'Early', note: `Shift log: unplugged during the walkout. Needle still down.` },
  { art: A.UNION_DUES_JAR, name: `Union Dues Jar`, building: BT.FACTORY, lean: 'money', stage: 'Early', note: `Jar label reads "Local 12 Dues." Receipt inside is from a marina.` },
  { art: A.REJECTED_SATELLITE_PANEL, name: `Rejected Satellite Panel`, building: BT.FACTORY, lean: 'space', stage: 'Grown', note: `Stamped REJECT, then APPROVED, then initialed by the plant manager's brother-in-law.` },
  { art: A.SEALED_LOADING_DOCK_BARREL, name: `Sealed Loading Dock Barrel`, building: BT.FACTORY, lean: 'weird', stage: 'Grown', note: `Stenciled "NOT SOUP." A newer label beneath it: "STILL NOT SOUP."` },

  { art: A.BUSKERS_GUITAR_CASE, name: `Busker's Guitar Case`, building: BT.PARK, lean: 'music', stage: 'Early', note: `Hand-lettered sign says "Tips." Contents: a button, a parking ticket, half a sandwich.` },
  { art: A.UNLISTED_DONOR_PLAQUE, name: `Unlisted Donor Plaque`, building: BT.PARK, lean: 'money', stage: 'Grown', note: `Brass bench dedication. Parks clerk's sticky note: "No such person in tax rolls."` },
  { art: A.DRAINED_POND_INVENTORY, name: `Drained Pond Inventory`, building: BT.PARK, lean: 'weird', stage: 'Grown', note: `Parks crew list: four shopping carts, a safe, a sedan, one ballot box.` },

  { art: A.UNMARKED_ZONING_ENVELOPE, name: `Unmarked Zoning Envelope`, building: BT.TOWNHALL, lean: 'money', stage: 'Early', note: `Stamped RECEIVED by the planning desk. No sender, no letter, very thick.` },
  { art: A.CIVIC_FANFARE_SCORE, name: `Civic Fanfare Score`, building: BT.TOWNHALL, lean: 'music', stage: 'Grown', note: `Conductor's margin note: "Play at hearings. Cut brass if the vote fails."` },
  { art: A.LAUNCH_CORRIDOR_EASEMENT, name: `Launch Corridor Easement`, building: BT.TOWNHALL, lean: 'space', stage: 'Grown', note: `Grants municipal overflight "as needed." Residential blocks shaded in pencil.` },
  { art: A.REDACTED_COUNCIL_MINUTES, name: `Redacted Council Minutes`, building: BT.TOWNHALL, lean: 'weird', stage: 'Grown', note: `Every line blacked out except "Lunch was provided."` },

  { art: A.EVIDENCE_CASH_BAG, name: `Evidence Cash Bag`, building: BT.POLICE, lean: 'money', stage: 'Early', note: `Log says "large amount, seized." Bag holds one raffle ticket and a breath mint.` },
  { art: A.SHEEP_WITNESS_STATEMENT, name: `Sheep Witness Statement`, building: BT.POLICE, lean: 'weird', stage: 'Early', note: `Transcript blank. Investigating officer wrote "credible, cooperative" and closed the case.` },
  { art: A.FILED_LIGHTS_COMPLAINT, name: `Filed Lights Complaint`, building: BT.POLICE, lean: 'space', stage: 'Early', note: `Dispatch coded it as night trespass. Altitude box reads "above the roof."` },
  { art: A.INTERROGATION_ROOM_CASSETTE, name: `Interrogation Room Cassette`, building: BT.POLICE, lean: 'music', stage: 'Grown', note: `Side A labeled "Soft Questions." Side B labeled "Hard Questions," all bagpipes.` },

  { art: A.PANCAKE_FUNDRAISER_CASHBOX, name: `Pancake Fundraiser Cashbox`, building: BT.FIRE, lean: 'money', stage: 'Early', note: `Lid labeled "New Hose Fund." Folded inside: one brochure for a six-person hot tub.` },
  { art: A.STATION_KARAOKE_MACHINE, name: `Station Karaoke Machine`, building: BT.FIRE, lean: 'music', stage: 'Early', note: `Fire marshal's report: cause of fire, this machine. Status: kept for Fridays.` },
  { art: A.RESCUED_WEATHER_BALLOON, name: `Rescued Weather Balloon`, building: BT.FIRE, lean: 'space', stage: 'Grown', note: `Ladder crew report: "Not a weather balloon." Filed as a weather balloon.` },
  { art: A.TABBED_BLOCK_PHOTO, name: `Tabbed Block Photo`, building: BT.FIRE, lean: 'weird', stage: 'Grown', note: `Polaroid in the cabinet. Back reads "Before"; file tab reads "After."` },

  { art: A.STADIUM_ORGAN_CARTRIDGE, name: `Stadium Organ Cartridge`, building: BT.STADIUM, lean: 'music', stage: 'Early', note: `Every home cue tuned slightly off-key. Shell sticker: "Gift of the Visiting Club."` },
  { art: A.NAMING_RIGHTS_DRAFT, name: `Naming-Rights Draft`, building: BT.STADIUM, lean: 'money', stage: 'Grown', note: `Sponsor line filled in pencil: "The Flock."` },
  { art: A.DUD_HALFTIME_ROCKET, name: `Dud Halftime Rocket`, building: BT.STADIUM, lean: 'space', stage: 'Grown', note: `Safety sign-off by the city inspector, written on a luxury-box napkin.` },
];

// The preview's pages of items, one per group of buildings and the file that draws them.
export const ITEM_PAGES: readonly { readonly title: string; readonly buildings: readonly number[] }[] = [
  { title: 'Homes: House, Apartments, Tower Block', buildings: [BT.HOUSE, BT.APARTMENT, BT.TOWER] },
  { title: 'Shops and offices: Shop, Office Tower, Shopping Mall', buildings: [BT.SHOP, BT.OFFICE, BT.MALL] },
  { title: 'Work and civic: Factory, Park, Town Hall', buildings: [BT.FACTORY, BT.PARK, BT.TOWNHALL] },
  { title: 'Services: Police Station, Fire Station, Stadium', buildings: [BT.POLICE, BT.FIRE, BT.STADIUM] },
];
