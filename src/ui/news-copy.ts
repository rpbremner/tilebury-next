/* The words for News: Channel 3 and Channel 6, two partisan stations that report the same town
   events, and the controls of the News dock, with its notifications bell. It imports nothing at
   run time, so the interface, tests and previews can all read it, and it draws nothing:
   public/css/broadcast.css styles the dock.

   How the channels work (Rob's approved prototype and editorial approach, December 19 and 20):
   - Channel 3 is hard right and Channel 6 hard left. Both report the same fact from the news log
     (src/core/news.ts), each with a headline that makes its point on its own and a one-sentence
     desk line. Show one channel at a time, never both side by side.
   - They exaggerate motives, forecasts and blame, never facts: no invented arrests, injuries,
     deaths, damage, tax changes or penalties, and nothing about buildings the town may not have.
   - A report states only what its saved fact shows. Who lived or worked in a building that burned,
     the food balance, a Casino's income (only a staffed Casino earns any, and only in Budget mode)
     and whether anything is still there are not part of it. Everything else reads plainly as a
     station's opinion, forecast or question. Quote only the game's own notes and notices, or the
     other station's words.
   - Never present something a menu switch can change as a current condition: rush hours happen
     only with the day and night cycle on, so no story claims one. An odd event by a park slows
     ordinary traffic without closing a road, and the road may have no traffic at all, so its
     stories claim neither a closure nor drivers. A match result sways the town's mood for a
     while, but its gate is money only in Budget mode, so no story mentions takings.
   - They never explain or spoil what the player can see on the map, and they don't report every
     recurring street scene. Frequent scenes that read at a glance, such as the rush-hour jams,
     get no headline.
   - Retired material stays out: no ferry, no statues of the mayor, no roll-up crosswalk.
   - A report with no copy here, including the text-only notes of old saves, shows its plain fact
     from headline() on both channels (plainCopy), under the Town record beat.

   Text rules: concise American English, Title Case headlines, no em dashes or double hyphens,
   typographic quotes, fictional names only, and never the player's city name: use {city}.
   fillNews() fills every {token} and throws if one is missing, so a test catches it first.

   From a news log item to a subject (BUILDINGS from src/core/catalog.ts):
     milestone       { kind: 'milestone', residents: item.residents }
     debt            { kind: 'debt' }
     trade           { kind: 'trade', partner: BUILDINGS[item.receipt.partnerType].key, item: item.receipt.itemId }
     transformation  { kind: 'transformation', outcome: BUILDINGS[item.buildingType].outcome }
     fire, extinguished and burned
                     { kind: item.kind, building: BUILDINGS[item.buildingType].key }
     complaints, lofts, riot, squirrels and the later reports in NEWS_EVENT_KINDS
                     { kind: item.kind }
     match           { kind: item.result === 'win' ? 'matchWin' : 'matchLoss' }
     squirrelsGone   { kind: item.kind }, or no subject when the park or its road was removed
     note            no subject: plainCopy(headline(item, city))
   and its facts: city (game.cityName), residents (fmtInt), building (BUILDINGS[type].name),
   jobs (fmtInt of that building's jobs, said only while its fire burns), partner (the partner's
   name), item (tradeItem(itemId).name), title (the town title reached) and art (the kind of art
   unlocked). */

import type { OutcomeId } from './guide-copy.ts';

// ---- Shared types -----------------------------------------------------------------------------

export type ChannelId = 3 | 6;

// The dock's three stages in the top-right corner: the pill, one story, then the whole feed.
export type NewsStage = 'pill' | 'chyron' | 'feed';

export interface ChannelCopy {
  readonly headline: string;
  readonly desk: string; // one sentence under the headline; empty for a plain report
}

// The beat names the kind of report in the small line above a headline (NEWS_BEATS).
export type NewsBeat =
  | 'population' | 'treasury' | 'trade' | 'transformation' | 'fire'
  | 'town' | 'unrest' | 'sports' | 'culture' | 'odd' | 'record';

// One report as both stations tell it. Index it with the active channel: copy[channel].
export interface StoryCopy {
  readonly beat: NewsBeat;
  readonly 3: ChannelCopy;
  readonly 6: ChannelCopy;
}

// Facts filled into the stories and the dock's controls. Format numbers with fmtInt first.
export type NewsToken =
  | 'city'       // game.cityName
  | 'residents'  // a population milestone, such as "2,500"
  | 'building'   // the name of the building in a fire report
  | 'jobs'       // that building's jobs; only in copy for a workplace still on fire
  | 'partner'    // the name of the building a flock traded with
  | 'item'       // the trade item's name
  | 'title'      // the town title just reached
  | 'art'        // the kind of public art just unlocked
  | 'count' | 'index' | 'total';

export type NewsFacts = Readonly<Partial<Record<NewsToken, string>>>;

export function fillNews(text: string, facts: NewsFacts): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = (facts as Readonly<Record<string, string | undefined>>)[key];
    if (value === undefined) throw new Error(`News text needs {${key}}: ${text}`);
    return value;
  });
}

// A report with no copy: its plain fact on either channel, with no desk line.
export function plainCopy(fact: string): ChannelCopy {
  return { headline: fact, desk: '' };
}

// ---- The dock's own words ---------------------------------------------------------------------

export const CHANNELS: Readonly<Record<ChannelId, { readonly name: string; readonly short: string; readonly label: string }>> = {
  3: { name: 'Channel 3 News', short: 'CH 3', label: 'Channel 3' },
  6: { name: 'Channel 6 News', short: 'CH 6', label: 'Channel 6' },
};

export const NEWS_UI = {
  dock: 'News',                     // the pill's label
  region: 'News and notifications', // the corner's accessible name
  unread: '{count} new',            // beside News while reports are unread
  channels: 'Channel',              // the channel switch's accessible name
  open: 'Open News',                // the pill while closed
  close: 'Close News',              // folds the dock back to the pill
  feed: 'Full feed',                // one story to the whole feed, and back
  older: 'Older report',
  newer: 'Newer report',
  position: '{index} of {total}',
  showOnMap: 'Show on map',         // only on a report with a place
  previousView: 'Previous view',    // after Show on map, until the player moves on
  previousViewLabel: 'Go back to where you were before Show on map',
  newReport: 'New',
  empty: 'No news yet. Milestones, fires and sheep trades will show up here.',
  siteGone: 'The building in this report is gone.',
  // Notifications: the game's other messages, kept for this visit to this city and never saved.
  notifications: 'Notifications',  // the bell's label and the list's heading
  notificationsUnread: 'Notifications, {count} new', // the bell's accessible name while some are unseen
  openNotifications: 'Open notifications',
  closeNotifications: 'Close notifications',
  noNotifications: 'No notifications yet. Building warnings, saves and farm trades will show up here.',
  repeated: '\u00d7{count}',       // a message that came again, such as ×3
} as const;

export const NEWS_BEATS: Readonly<Record<NewsBeat, string>> = {
  population: 'Population',
  treasury: 'Treasury',
  trade: 'Sheep trade',
  transformation: 'Transformation',
  fire: 'Fire',
  town: 'Around town',
  unrest: 'Unrest',
  sports: 'Sports',
  culture: 'Culture',
  odd: 'Odd news',
  record: 'Town record',
};

// ---- What a report is about ------------------------------------------------------------------

export type FireKind = 'fire' | 'extinguished' | 'burned';

// Reports about the street and the whole town, by story kind. complaints, lofts and riot are the
// street's own story kinds, matchWin and matchLoss tell a Stadium result, and squirrels and
// squirrelsGone the start and end of the odd event by a park (squirrelsGone also covers the
// Odd events switch being turned off). The rest are named for planned features and wait for the
// game to report them: riotOver when calm returns, title for a new town title, artUnlocked when
// Culture unlocks a kind of art, parkCamp for the park camp, goldStreet for the first gold
// street, and independence, reconnected, war and warOver for a cut-off neighborhood.
// Report each once when it begins, not every time the scene plays.
export const NEWS_EVENT_KINDS = [
  'complaints', 'lofts', 'riot', 'riotOver',
  'title', 'matchWin', 'matchLoss', 'artUnlocked',
  'squirrels', 'squirrelsGone', 'parkCamp', 'goldStreet',
  'independence', 'reconnected', 'war', 'warOver',
] as const;

export type NewsEventKind = (typeof NEWS_EVENT_KINDS)[number];

// Buildings are named by catalog key (BuildingDef.key, such as 'office' or 'crop_farm_3') and
// trade items by ID.
export type NewsSubject =
  | { readonly kind: 'milestone'; readonly residents: number }
  | { readonly kind: 'debt' }
  | { readonly kind: 'trade'; readonly partner: string; readonly item: string }
  | { readonly kind: 'transformation'; readonly outcome: OutcomeId }
  | { readonly kind: FireKind; readonly building: string }
  | { readonly kind: NewsEventKind };

// Farm plots and their outcomes come in sizes: 'crop_farm_3' and 'casino_2' share copy.
function baseKey(key: string): string {
  return key.replace(/_[234]$/, '');
}

function own<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

// Whom the flock traded with, for the trade copy. Unknown partners use 'other'.
export type TradeGroup = 'homes' | 'business' | 'industry' | 'public' | 'leisure' | 'other';

const TRADE_GROUPS: Readonly<Record<string, TradeGroup>> = {
  house: 'homes', apartment: 'homes', tower: 'homes',
  shop: 'business', office: 'business', mall: 'business', farmers_market: 'public',
  factory: 'industry', machine_shop: 'industry', wrecking_yard: 'industry', cannery: 'industry',
  fireworks_plant: 'industry', cement_works: 'industry', freight_yard: 'industry',
  shipyard: 'industry', optics_plant: 'industry',
  townhall: 'public', police: 'public', fire: 'public', clinic: 'public', bus_depot: 'public',
  library: 'public', school: 'public',
  park: 'leisure', stadium: 'leisure', town_plaza: 'leisure', sports_field: 'leisure',
  woodland_park: 'leisure', public_pool: 'leisure', art_school: 'leisure', city_museum: 'leisure',
  amphitheater: 'leisure',
};

export function tradeGroup(partner: string): TradeGroup {
  return own(TRADE_GROUPS, baseKey(partner)) ?? 'other';
}

// What burned, for the fire copy. Home includes Apartments, so home copy never makes {building}
// the subject of a verb; the other groups' names are all singular. Unknown keys get no copy.
export type SiteGroup = 'home' | 'business' | 'industry' | 'public' | 'farm';

const SITE_GROUPS: Readonly<Record<string, SiteGroup>> = {
  house: 'home', apartment: 'home', tower: 'home',
  storefront: 'home', courtyard: 'home', retirement: 'home', waterfront: 'home', commuter_tower: 'home', penthouse: 'home',
  shop: 'business', office: 'business', mall: 'business', farmers_market: 'public',
  gas_station: 'business', diner: 'business', supermarket: 'business', movie_theater: 'business', nightclub: 'business',
  hotel: 'business', broadcast_center: 'business', headquarters: 'business',
  casino: 'business', studio: 'business', petting_farm: 'business',
  factory: 'industry', wool_mill: 'industry', space_center: 'industry', lab: 'industry',
  machine_shop: 'industry', wrecking_yard: 'industry', cannery: 'industry',
  fireworks_plant: 'industry', cement_works: 'industry', freight_yard: 'industry',
  shipyard: 'industry', optics_plant: 'industry',
  crop_farm: 'farm', livestock_farm: 'farm', sheep_farm: 'farm',
  orchard: 'farm', apiary: 'farm', fish_farm: 'farm', vineyard: 'farm', corn_maze: 'farm', greenhouse: 'business',
  park: 'public', police: 'public', fire: 'public', townhall: 'public', stadium: 'public',
  town_plaza: 'public', sports_field: 'public', woodland_park: 'public', clinic: 'public',
  public_pool: 'public', bus_depot: 'public', art_school: 'public', city_museum: 'public',
  amphitheater: 'public', library: 'public', school: 'public',
  coach_station: 'public', metro_station: 'public', hospital: 'public', boardwalk: 'public', observatory: 'public',
  opera_house: 'public', university: 'public',
  street_sculpture: 'public', sculpture_garden: 'public', monument: 'public', fountain: 'public',
  wind_sculpture: 'public', light_field: 'public',
};

export function siteGroup(building: string): SiteGroup | null {
  return own(SITE_GROUPS, baseKey(building)) ?? null;
}

// Milestones (POP_MILESTONES) in three sizes of town.
export type MilestoneTier = 'early' | 'growing' | 'big';

export function milestoneTier(residents: number): MilestoneTier {
  return residents < 1000 ? 'early' : residents < 5000 ? 'growing' : 'big';
}

// ---- Population and the treasury --------------------------------------------------------------

export const MILESTONE_COPY: Readonly<Record<MilestoneTier, StoryCopy>> = {
  early: {
    beat: 'population',
    3: {
      headline: 'Hardworking Families Build {city} to {residents} Residents Without Help From Town Hall',
      desk: 'Families built a thriving community from scratch. Enjoy it before Channel 6 shows up to call neighborliness exclusionary.',
    },
    6: {
      headline: '{city} Has Reached {residents} Residents, and Suburban Sprawl Is Already Circling',
      desk: 'Lot after lot is going to whoever builds first, and nobody has asked how to make {city} inclusive or transit-first.',
    },
  },
  growing: {
    beat: 'population',
    3: {
      headline: '{city} Hits {residents} Residents. Next, Planners Will Push Families Into Cramped Apartments.',
      desk: 'Whatever happened to a front yard and a driveway? Urbanists won\u2019t rest until every taxpayer in town is renting a shoebox.',
    },
    6: {
      headline: 'At {residents} Residents, {city} Is Already Trapped in Soul-Crushing Car Dependency',
      desk: 'Every new street is laid for cars first, and the walkable town {city} could have been slips further away with each one.',
    },
  },
  big: {
    beat: 'population',
    3: {
      headline: 'Booming {city} Tops {residents} Residents Thanks to Pro-Business Growth',
      desk: 'Private builders did this, not planners, and Channel 6 will spend all night looking for someone to blame.',
    },
    6: {
      headline: '{city} Reaches {residents} Residents, Yet Where Can Anyone Gather Without Opening a Wallet?',
      desk: 'We keep building places to shop and work, and far too few where neighbors can simply meet.',
    },
  },
};

// Budget mode only: Sandbox has unlimited money.
export const DEBT_COPY: StoryCopy = {
  beat: 'treasury',
  3: {
    headline: 'Reckless Town Hall Spending Plunges {city}\u2019s Budget Into the Red',
    desk: 'Any family that spent more than it earned would cut up the credit cards tonight, and it\u2019s time {city}\u2019s bureaucrats did the same to bloated upkeep.',
  },
  6: {
    headline: 'Don\u2019t Fall for Austerity Panic. {city}\u2019s Budget Deficit Is a Corporate Tax Problem.',
    desk: 'Channel 3 will demand cuts to parks and public services tonight rather than ask why big employers get public commuter roads on the cheap.',
  },
};

// ---- Sheep trades -----------------------------------------------------------------------------

// Every trade, by the partner's group. {item} is a name, not always singular ("Stock
// Certificates"), so it never takes an article or a verb here.
export const TRADE_COPY: Readonly<Record<TradeGroup, StoryCopy>> = {
  homes: {
    beat: 'trade',
    3: {
      headline: 'Sheep Farm Trades for {item} at the {partner}, and Not a Single Permit Was Filed',
      desk: 'Neighbors and farmers struck a deal on their own terms, the exact kind of freedom Town Hall would license out of existence if it could.',
    },
    6: {
      headline: 'Residents at the {partner} Traded {item} to a Sheep Farm. Ask Why They Needed To.',
      desk: 'Nobody parts with their belongings in a barnyard swap unless the rent, the bills or the landlord left them no choice.',
    },
  },
  business: {
    beat: 'trade',
    3: {
      headline: 'Free Market Triumphs as a Sheep Farm Lands {item} From the {partner}',
      desk: 'Local business and local agriculture found each other without one grant, task force or Channel 6 think piece.',
    },
    6: {
      headline: 'The {partner} Dumps {item} on a Sheep Farm and Calls It Commerce',
      desk: 'When businesses hand their castoffs down to the flock, call it what it is: trickle-down economics with hooves.',
    },
  },
  industry: {
    beat: 'trade',
    3: {
      headline: 'Blue-Collar Barter: The {partner} Swaps {item} With a Sheep Farm',
      desk: 'Working people trading honest goods built this country long before anyone needed a permit or a study to approve it.',
    },
    6: {
      headline: 'The {partner} Lets {item} Go to a Sheep Farm. Did the Workers Get a Say?',
      desk: 'Every deal at the plant gate is one more decision made over the heads of the people who keep the line running.',
    },
  },
  public: {
    beat: 'trade',
    3: {
      headline: 'The {partner} Hands {item} to a Sheep Farm. Taxpayers Deserve an Inventory.',
      desk: 'If a public building can give its belongings to livestock, taxpayers have every right to ask what else is missing.',
    },
    6: {
      headline: 'The {partner} Just Traded {item} to Sheep. Where Is the Public Oversight?',
      desk: 'Public property slipping out the side door to private farmland should alarm anyone who still believes in accountability.',
    },
  },
  leisure: {
    beat: 'trade',
    3: {
      headline: 'Sheep Farm Rescues {item} From the {partner} Before Bureaucrats Could Lose It',
      desk: 'Anything run by a committee eventually goes missing, so thank goodness a private farm got there first.',
    },
    6: {
      headline: 'Even the {partner} Isn\u2019t Safe: {item} Went to a Sheep Farm',
      desk: 'Shared spaces belong to everyone, which is exactly why no piece of them should end up in a private barn.',
    },
  },
  other: {
    beat: 'trade',
    3: {
      headline: 'Sheep Farm Trades for {item} at the {partner}, No Subsidy Required',
      desk: 'Two neighbors made a deal and nobody at Town Hall had to approve it, which is how every deal in {city} should work.',
    },
    6: {
      headline: 'A Sheep Farm Got {item} From the {partner}. Ask Who Really Benefits.',
      desk: 'The flock did the walking and the barn kept the goods, a familiar arrangement for anyone who works for a living.',
    },
  },
};

// Items with stories of their own, by trade item ID (src/core/trade-items.ts). Each quotes its
// item's own note, so keep them in step if a note is rewritten.
export const TRADE_ITEM_COPY: Readonly<Record<string, StoryCopy>> = {
  'secondhand-fiddle': {
    beat: 'trade',
    3: {
      headline: 'Sheep Flock Barters for a Shop\u2019s Secondhand Fiddle Without a Single Tax Collector',
      desk: 'Farm stock walked into town and closed an honest deal with zero government forms, zero regulators and zero fuss.',
    },
    6: {
      headline: 'A Shop Bartered a Pawned Fiddle to Sheep With \u201cNo Returns\u201d in {city}\u2019s Rigged Economy',
      desk: 'The pawn tag says a bride sold it the morning after, a grim snapshot of household squeeze dressed up as charming barter.',
    },
  },
  'rent-ledger': {
    beat: 'trade',
    3: {
      headline: 'Sheep Flock Acquires Apartments Rent Ledger, Blowing Up Channel 6\u2019s Anti-Landlord Myths',
      desk: 'Records from the Apartments show Unit 4B\u2019s three sheep paid early with zero complaints, proving punctual rent isn\u2019t asking the impossible.',
    },
    6: {
      headline: 'Sheep Flock Acquires Apartments Ledger Catching Greedy Landlord Plotting a Rent Hike',
      desk: 'Unit 4B\u2019s three sheep paid early with zero complaints, and the landlord\u2019s margin note still read \u201cRaise their rent.\u201d',
    },
  },
  'cracked-laptop': {
    beat: 'trade',
    3: {
      headline: 'Crushing Audits Drive {city} Office Tower to Offload Broken Laptop to Sheep',
      desk: 'A cracked computer from an audit-day mess just landed in a pasture barn, showing what happens when red tape distracts businesses from real work.',
    },
    6: {
      headline: 'Corporate Cover-Up Feared After Office Tower Trades Cracked Audit-Day Laptop to Sheep',
      desk: 'The damaged computer\u2019s IT ticket claims it \u201cfell off the roof during the audit,\u201d yet Channel 3 still expects us to trust boardroom self-policing.',
    },
  },
  'witness-statement': {
    beat: 'trade',
    3: {
      headline: 'Police Trade Witness File to Sheep Farm, Proving Law-Abiding Locals Still Back the Blue',
      desk: 'Officers closed the case and praised the sheep witness as \u201ccredible, cooperative,\u201d shaming anti-cop activists who turn routine inquiries into standoffs.',
    },
    6: {
      headline: 'Police Traded Away a Blank Sheep Witness File, Exposing Lazy Rubber-Stamp Policing',
      desk: 'A witness statement brought home from the Police Station contains zero words of testimony, revealing an accountability gap that should chill every resident.',
    },
  },
  'council-minutes': {
    beat: 'trade',
    3: {
      headline: 'Council Minutes Traded to Sheep Hide Every Word From Taxpayers Except the Free Lunch',
      desk: 'Official records carried home to a pasture barn black out every word our leaders debated except \u201cLunch was provided.\u201d',
    },
    6: {
      headline: 'Redacted Council Minutes Traded to a Sheep Farm Expose {city}\u2019s Backroom Elitism',
      desk: 'Every line is blacked out except \u201cLunch was provided,\u201d raising urgent questions about which wealthy lobbyists are dining with our leaders.',
    },
  },
};

// ---- Changes of use ---------------------------------------------------------------------------

// The six outcomes of a Sheep Farm. Each quotes only its catalog notice, never describes the
// artwork, and claims nothing the saved report can't show. The Studio's copy doesn't promise a
// song: a Studio earns one only if one is left and its plot hasn't earned one before. The Casino's
// doesn't mention money: only a staffed Casino earns any, and only in Budget mode.
export const TRANSFORMATION_COPY: Readonly<Record<OutcomeId, StoryCopy>> = {
  wool_mill: {
    beat: 'transformation',
    3: {
      headline: 'Enterprising Sheep Farm Grows Into a Wool Mill, Bringing Blue-Collar Industry Back',
      desk: 'Thrifty pasture barter built a textile mill on the same lot, proving domestic manufacturing thrives when government steps back.',
    },
    6: {
      headline: 'A Sheep Farm Became a Wool Mill, Exploiting the Very Flock That Built the Business',
      desk: 'The sheep walked every trade that led to the mill, only for the permit stamp to read \u201cSheep reassigned to inventory.\u201d',
    },
  },
  petting_farm: {
    beat: 'transformation',
    3: {
      headline: 'Sheep Farm Reopens as a Petting Farm Without a Dime of Public Money',
      desk: 'A family attraction built on private initiative, which is more than any parks committee has ever managed.',
    },
    6: {
      headline: 'A Sheep Farm Became a Petting Farm. Did Anyone Ask the Sheep?',
      desk: 'The gate sign insists the flock \u201cagreed to this in writing,\u201d so where is the contract, and who negotiated it?',
    },
  },
  casino: {
    beat: 'transformation',
    3: {
      headline: 'Sheep Farm Reopens as a Casino, Defying Nanny-State Scolds',
      desk: 'A gaming license signed with a hoofprint and notarized by the clerk is free enterprise at its finest, however loudly Channel 6 clutches its pearls.',
    },
    6: {
      headline: 'Turning a Sheep Farm Into a Predatory Casino Is No Way to Build a Community',
      desk: 'Gambling takes the most from the people who can least afford it, and no hoofprint on a license makes that harmless entertainment.',
    },
  },
  studio: {
    beat: 'transformation',
    3: {
      headline: 'Private Sheep Farm Turns Into a Music Studio, Proving {city} Can Cut Arts Handouts',
      desk: 'A working farm became a Music Production Studio without asking Town Hall for a cent, which is more than the arts lobby can say.',
    },
    6: {
      headline: 'A Sheep Farm Just Became an Indie Music Studio, Challenging Corporate Media\u2019s Monopoly',
      desk: 'Grassroots barter turned an old barn into a recording studio, proof that culture flourishes when communities control the booth.',
    },
  },
  space_center: {
    beat: 'transformation',
    3: {
      headline: 'Former Sheep Farm Launches a Private Space Center While Bureaucrats Push Paper',
      desk: 'Even the county had to approve vertical launches over a former pasture, a triumph of frontier ambition over red tape.',
    },
    6: {
      headline: 'A Sheep Farm Became a Space Center, and the County Just Handed Over {city}\u2019s Sky',
      desk: 'The county approved vertical launches and told everyone to bring in their livestock. Did anyone ask the neighbors?',
    },
  },
  lab: {
    beat: 'transformation',
    3: {
      headline: 'Creepy Research Lab Replaces Sheep Farm, and Bureaucrats Tell Taxpayers to Butt Out',
      desk: 'A night inspection memo says \u201cNo further action,\u201d keeping taxpayers in the dark about their strange new neighbor.',
    },
    6: {
      headline: 'Regulators Rubber-Stamp Mysterious Research Lab on Former Farmland Despite Eerie Night Fog',
      desk: 'Inspectors logged the fog and hum as \u201cwithin municipal tolerance\u201d and moved on, exactly how polluters get to write their own rules.',
    },
  },
};

// ---- Fires ------------------------------------------------------------------------------------

// By kind and by what burned. Fire reports name the building, never a cause, a location or a
// toll the town didn't report: whether engines came, how close a station is, or who lived or
// worked there. Only a fire still burning can put the building's jobs at risk, and the farm
// copy leaves the food balance alone.
export const FIRE_COPY: Readonly<Record<FireKind, Readonly<Record<SiteGroup, StoryCopy>>>> = {
  fire: {
    home: {
      beat: 'fire',
      3: {
        headline: 'Fire Hits the {building}, and Taxpayers Are About to Learn What Their Fire Service Is Worth',
        desk: 'Fire protection is the one service government can\u2019t afford to get wrong, and today shows whether Town Hall spent wisely.',
      },
      6: {
        headline: 'Fire at the {building} Shows How Little Stands Between {city} Families and Homelessness',
        desk: 'One spark and a household is a single fire engine away from losing everything, a margin nobody should have to live on.',
      },
    },
    business: {
      beat: 'fire',
      3: {
        headline: 'Fire Hits the {building}, Putting Up to {jobs} Jobs at Risk',
        desk: 'Business owners carry this town on their backs, and a single blaze can undo years of work while the critics change the subject.',
      },
      6: {
        headline: 'Fire at the {building}: Will the Owners Look After Their Workers or Their Insurance?',
        desk: 'When a workplace burns, the people on the payroll are always the first to hear there\u2019s nothing to come back to.',
      },
    },
    industry: {
      beat: 'fire',
      3: {
        headline: '{building} Fire Threatens Blue-Collar Jobs in {city}, and Green Radicals Will Call It Progress',
        desk: 'Up to {jobs} industrial jobs hang in the balance, and anti-growth activists will use the blaze to push job-killing rules.',
      },
      6: {
        headline: '{city}\u2019s {building} Is Burning, and It\u2019s Never the Owners Who Breathe the Smoke',
        desk: 'Communities beside industry live with its burdens every day, yet Town Hall only pays attention when flames shoot through the roof.',
      },
    },
    public: {
      beat: 'fire',
      3: {
        headline: 'Fire at the {building}: One Public Building Taxpayers Shouldn\u2019t Have to Rebuild',
        desk: 'If government can\u2019t keep its own buildings from burning, why should anyone trust it with the rest of {city}?',
      },
      6: {
        headline: 'Fire at the {building} Puts a Service {city} Can\u2019t Afford to Lose at Risk',
        desk: 'Every hour a public building burns is an hour the people who rely on it most go without.',
      },
    },
    farm: {
      beat: 'fire',
      3: {
        headline: 'Fire on the {building} Threatens a Family Farm\u2019s Livelihood',
        desk: 'Farmers feed this town with their own two hands, and they deserve a fire service that treats every field like it matters.',
      },
      6: {
        headline: 'Fire at the {building}: Who Protects the People Who Grow {city}\u2019s Food?',
        desk: 'Farmwork is already some of the most dangerous work there is, and a blaze in the fields is one more risk nobody pays farmworkers enough to take.',
      },
    },
  },
  extinguished: {
    home: {
      beat: 'fire',
      3: {
        headline: 'Hero Firefighters Save the {building} While Politicians Take Them for Granted',
        desk: 'Brave engine crews saved a home from collapse, doing the one job taxpayers actually hired government to do.',
      },
      6: {
        headline: 'Firefighters Put Out the {building} Blaze, Exposing How Precariously {city} Residents Live',
        desk: 'Everyone is cheering a narrow escape, while nobody asks why so many families live one spark away from losing their home.',
      },
    },
    business: {
      beat: 'fire',
      3: {
        headline: 'Firefighters Save the {building}, and Private Enterprise Lives to See Another Day',
        desk: 'Taxpayers funded those engines, and today they protected the businesses that fund everything else.',
      },
      6: {
        headline: 'The {building} Survives Its Fire. Now Pay the Firefighters Who Saved It.',
        desk: 'Public servants just protected private profits, and they deserve better than the budget cuts Channel 3 is already drafting.',
      },
    },
    industry: {
      beat: 'fire',
      3: {
        headline: 'Fire Crews Save the {building} and the Industry That Keeps {city} Running',
        desk: 'Industry is the backbone of this town, and the engines got there before the activists could start celebrating.',
      },
      6: {
        headline: 'The {building} Fire Is Out, but the Fire Risk Hasn\u2019t Gone Anywhere',
        desk: 'The flames are out for now, but industry that can burn like this has no business anywhere near people\u2019s homes.',
      },
    },
    public: {
      beat: 'fire',
      3: {
        headline: 'The {building} Fire Is Out. Whether Anyone Inside Answers for It Is Another Question.',
        desk: 'The engine crews did their jobs, which is more than taxpayers can say for the people who run the place.',
      },
      6: {
        headline: 'Firefighters Save the {building}, Proof That Public Services Protect Each Other',
        desk: 'A public crew saved a public building, the kind of solidarity Channel 3 would privatize if it could.',
      },
    },
    farm: {
      beat: 'fire',
      3: {
        headline: 'Fire Crews Save the {building}, and Farm Country Remembers Who Shows Up',
        desk: 'The engines made it out to the fields, and every farmer watching knows it wasn\u2019t a committee that saved the harvest.',
      },
      6: {
        headline: 'The {building} Is Saved, but {city}\u2019s Farmland Deserves More Than Luck',
        desk: 'Every farm fire is a warning, and the farms that feed us deserve a real plan, not another round of applause.',
      },
    },
  },
  burned: {
    home: {
      beat: 'fire',
      3: {
        headline: 'The {building} Burned to the Ground, and Town Hall Owes Taxpayers an Answer',
        desk: 'A home is gone, and the people who paid for fire protection deserve to know why it wasn\u2019t saved.',
      },
      6: {
        headline: 'Fire Destroyed the {building}, and {city} Can\u2019t Afford to Lose a Single Home',
        desk: 'Every home lost to fire is one fewer roof in a town that should be building more of them, not watching them burn.',
      },
    },
    business: {
      beat: 'fire',
      3: {
        headline: 'The {building} Burned to Ruins, and Hard Work Went Up in Smoke',
        desk: 'Somebody built that business from nothing, and nothing is exactly what the town\u2019s fire planning left them.',
      },
      6: {
        headline: 'Fire Wiped Out the {building}. Watch Who Gets Taken Care Of First.',
        desk: 'When a business burns, the owners have insurance, and everyone else who counted on it is left to fend for themselves.',
      },
    },
    industry: {
      beat: 'fire',
      3: {
        headline: 'The {building} Lies in Ruins, and {city}\u2019s Industrial Base Just Took a Hit',
        desk: 'Industry is what keeps this town working, and the regulators who never stop talking about it were nowhere to be found.',
      },
      6: {
        headline: 'The {building} Is Gone. Whoever Worked There Deserves More Than a Shrug.',
        desk: 'When industry burns, the owners file a claim, and nobody checks on the people who live downwind.',
      },
    },
    public: {
      beat: 'fire',
      3: {
        headline: 'The {building} Burned Down. Expect Town Hall to Ask for More Money.',
        desk: 'Taxpayers will be asked to replace a building the government couldn\u2019t protect, and nobody at Town Hall will be held accountable.',
      },
      6: {
        headline: 'Losing the {building} to Fire Leaves {city}\u2019s Most Vulnerable Without a Service',
        desk: 'Public buildings anchor whole neighborhoods, and the people who rely on them most can\u2019t wait for a rebuild that may never come.',
      },
    },
    farm: {
      beat: 'fire',
      3: {
        headline: 'Fire Destroys the {building}, and It Happened on Town Hall\u2019s Watch',
        desk: 'Farmers ask for nothing but a fair shake, and today they didn\u2019t even get that.',
      },
      6: {
        headline: 'The {building} Burned Down. Watch Who Comes Shopping for the Land.',
        desk: 'Lost farmland rarely stays farmland for long, and the developers circling it know exactly what it\u2019s worth.',
      },
    },
  },
};

// Approved stories for particular buildings, by kind and base catalog key. They replace the
// group's copy for that building.
export const FIRE_STORIES: Readonly<Record<string, StoryCopy>> = {
  'fire:mall': {
    beat: 'fire',
    3: {
      headline: 'Blaze Hits {city}\u2019s Shopping Mall as Anti-Business Radicals on Channel 6 Root Against Retail',
      desk: 'Up to {jobs} retail jobs hang in the balance while anti-capitalist pundits treat a devastating fire like an urban-planning wish list.',
    },
    6: {
      headline: 'The Shopping Mall Fire Is a Wake-Up Call on {city}\u2019s Obsession With Consumerism',
      desk: 'Watching a sprawling commercial complex go up in smoke should force us to ask why prime city land wasn\u2019t housing or public green space.',
    },
  },
  'extinguished:apartment': {
    beat: 'fire',
    3: {
      headline: 'Hero Firefighters Save Burning {city} Apartments While Politicians Take Them for Granted',
      desk: 'Brave engine crews saved an entire apartment building from collapse, doing the one job taxpayers actually hired government to fund.',
    },
    6: {
      headline: 'Firefighters Put Out the Apartments Blaze, Exposing How Precariously {city} Renters Live',
      desk: 'Everyone is cheering a narrow escape, while nobody asks why working tenants are packed into high-risk rental buildings in the first place.',
    },
  },
};

// ---- The street and the town ------------------------------------------------------------------

// Reported once when each begins. Neither station names the visual details of a scene: the
// furnace and its truck, how the artists look or what they carry, the riot's props, the stakeout
// or what happens to the gold are for the player to find. complaints, lofts, riot, the match
// results and the squirrel reports are live; the planned kinds still need checking against their
// facts when their features report them.
export const EVENT_COPY: Readonly<Record<NewsEventKind, StoryCopy>> = {
  complaints: {
    beat: 'town',
    3: {
      headline: 'Bureaucrats Waste Office Space on a Smoke Complaints Window for Suburban Whiners',
      desk: 'Give professional complainers an official counter and the line never ends, while the Factory workers actually powering {city} stay on the job.',
    },
    6: {
      headline: 'A Performative Smoke Complaints Window Won\u2019t Save {city} Families From Factory Pollution',
      desk: 'Giving downwind neighbors somewhere to complain lets leadership pretend it cares about air quality while the smokestacks pump away untouched.',
    },
  },
  lofts: {
    beat: 'town',
    3: {
      headline: 'Trust-Fund Hipsters Are Turning a Factory Block in {city} Into an Art Commune',
      desk: 'Bohemians are converting honest housing in the Factory\u2019s shadow into trendy lofts while blue-collar families do the real work.',
    },
    6: {
      headline: 'If Artists Are Moving In Under a Smokestack, Don\u2019t Tell Us {city} Has No Housing Crisis',
      desk: 'Nobody chooses to live in factory smoke unless they\u2019ve been priced out of everywhere else, and {city}\u2019s creative workers deserve better.',
    },
  },
  riot: {
    beat: 'unrest',
    3: {
      headline: 'Lawless Mobs Take to {city}\u2019s Streets as Soft-on-Crime Leaders Look the Other Way',
      desk: 'Decent residents deserve leaders who restore order, and Channel 6 is already calling it a \u201cprotest.\u201d',
    },
    6: {
      headline: '{city} Residents Took to the Streets in Protest Because Town Hall Stopped Listening Long Ago',
      desk: 'Happiness doesn\u2019t collapse overnight, and people pushed this far are showing their leaders exactly what neglect looks like.',
    },
  },
  riotOver: {
    beat: 'unrest',
    3: {
      headline: 'Order Returns to {city}\u2019s Streets, No Thanks to the Politicians Who Let It Slip',
      desk: 'The mob has gone home, and taxpayers are left wondering who, if anyone, will answer for it.',
    },
    6: {
      headline: 'The Riot in {city} Is Over. The Anger Behind It Isn\u2019t.',
      desk: 'Quiet streets are not the same as happy ones, and Channel 3 would do well to learn the difference.',
    },
  },
  title: {
    beat: 'population',
    3: {
      headline: '{city} Moves Up to {title}, and Not One Bureaucrat Can Take the Credit',
      desk: 'Families and builders earned this promotion with their own sweat, so keep Town Hall\u2019s ribbon-cutting scissors far away from it.',
    },
    6: {
      headline: '{city} Moves Up to {title}. Who Gets Left Behind as It Grows?',
      desk: 'Every new title brings bigger plans, and history says the people who were here first are rarely the ones those plans are for.',
    },
  },
  matchWin: {
    beat: 'sports',
    3: {
      headline: 'Home Side Wins at the Stadium, and {city} Remembers What Winning Feels Like',
      desk: 'Hard work and real competition delivered a result no participation trophy ever could.',
    },
    6: {
      headline: 'A Stadium Win for {city}. Imagine If Its Parks Got This Kind of Love.',
      desk: 'One home win is nice, but shared public spaces could lift the whole town every day if anyone funded them like stadiums.',
    },
  },
  matchLoss: {
    beat: 'sports',
    3: {
      headline: '{city} Loses at the Stadium, and Participation-Trophy Thinking Is to Blame',
      desk: 'Stop keeping score in the schoolyard, and don\u2019t act surprised when the home side forgets how to win.',
    },
    6: {
      headline: 'If One Stadium Loss Can Sink {city}\u2019s Mood, That Should Worry Everyone',
      desk: 'Pinning a whole town\u2019s pride on one team\u2019s results is a fragile way to build a community.',
    },
  },
  artUnlocked: {
    beat: 'culture',
    3: {
      headline: 'Arts Crowd Unlocks the {art}, and Taxpayers Should Watch Their Wallets',
      desk: 'Real culture pays its own way, and the moment it needs a public budget line, it stops being art and starts being a program.',
    },
    6: {
      headline: '{city}\u2019s Artists Have Earned the {art}. Put It Where Everyone Can See It.',
      desk: 'Public art belongs on public streets, not tucked away where only the comfortable neighborhoods get to enjoy it.',
    },
  },
  squirrels: {
    beat: 'odd',
    3: {
      headline: 'Squirrels Squat on a Public Road by a Park in {city} While Town Hall Looks the Other Way',
      desk: 'Residents need a permit for nearly everything in {city}, yet nobody at Town Hall will ask the squirrels for one.',
    },
    6: {
      headline: 'Squirrels Take a Stand on the Road by a Park in {city}. Who Are Our Streets Really For?',
      desk: 'When even the wildlife has to stand in the street to be heard, it\u2019s time {city} put neighbors ahead of pavement.',
    },
  },
  squirrelsGone: {
    beat: 'odd',
    3: {
      headline: 'Squirrels Leave the Road by a Park in {city}, and Town Hall Will Want the Credit',
      desk: 'Whatever sent them on their way, expect a Town Hall press release about decisive leadership any minute now.',
    },
    6: {
      headline: 'The Squirrels Have Left the Road by a Park in {city}, but Their Question Hasn\u2019t',
      desk: 'For a while a public street answered to a park\u2019s oldest neighbors, and Channel 3 can\u2019t wait to forget it.',
    },
  },
  parkCamp: {
    beat: 'town',
    3: {
      headline: 'Soft-on-Crime Cops Shrug at {city}\u2019s New Park Drug Camp on Your Tax Dime',
      desk: 'Taxpayers paid for manicured lawns, only to watch open-air drug dealing take over while nobody at Town Hall seems to mind.',
    },
    6: {
      headline: 'Why Refusing to Sweep {city}\u2019s New Park Camp Is a Win for Compassionate Policing',
      desk: 'Despite Channel 3\u2019s fearmongering over tents on the grass, policing that doesn\u2019t sweep unhoused neighbors away makes public space safer for everyone.',
    },
  },
  goldStreet: {
    beat: 'town',
    3: {
      headline: 'Runaway City Spending Hits Peak Insanity as {city} Paves a Street in Solid Gold',
      desk: 'When politicians run out of sensible ways to indulge civic vanity, they literally pave the commute in gold.',
    },
    6: {
      headline: 'Paving a Street in Gold Is Obscene in a City Still Shaped by Inequality',
      desk: 'Gilding one road while ordinary blocks make do with bare asphalt is a monument to out-of-touch wealth.',
    },
  },
  independence: {
    beat: 'town',
    3: {
      headline: 'Cut-Off Neighborhood Raises Its Own Flag and Runs a Stronger Border Than Town Hall',
      desk: 'Left off the municipal road grid, self-reliant homeowners proved real security starts when bureaucrats stay away.',
    },
    6: {
      headline: 'Neglected by Town Hall\u2019s Road Map, an Isolated Street Descends Into Separatism',
      desk: 'Leave a block cut off from jobs and civic life long enough and you breed the exact border nationalism Channel 3 loves to cheer.',
    },
  },
  reconnected: {
    beat: 'town',
    3: {
      headline: 'The Breakaway Block Rejoins {city}, and Town Hall Had Better Not Get Comfortable',
      desk: 'A road finally reached them and the flag came down without a fight, but those homeowners will remember who left them stranded.',
    },
    6: {
      headline: 'One Road Ends a Breakaway in {city}, Proving Connection Beats Confrontation',
      desk: 'Reconnect people to jobs and services and the barricades come down on their own, which Channel 3 will never admit.',
    },
  },
  war: {
    beat: 'unrest',
    3: {
      headline: 'Breakaway Standoff in {city} Turns to War as Town Hall Dithers',
      desk: 'Families are fleeing the fighting, and the leaders who never built that one road are nowhere to be seen.',
    },
    6: {
      headline: 'War Breaks Out Over a Missing Road, and {city}\u2019s Residents Are the Ones Fleeing',
      desk: 'Neglect left one neighborhood cut off, and now ordinary households are the ones paying for it.',
    },
  },
  warOver: {
    beat: 'town',
    3: {
      headline: 'Peace Returns to {city}, and Taxpayers Get the Bill for a War Town Hall Allowed',
      desk: 'The cleanup lands on the public, all because one road came too late.',
    },
    6: {
      headline: 'The War Over {city}\u2019s Missing Road Is Over. Never Forget Who Let It Start.',
      desk: 'Reconnection came too late for the families who already fled, and no cleanup bill can undo that.',
    },
  },
};

// ---- Choosing the words -----------------------------------------------------------------------

// The copy for a report, or null when none fits: then show plainCopy(headline(item, city)).
export function newsCopy(subject: NewsSubject): StoryCopy | null {
  switch (subject.kind) {
    case 'milestone': return MILESTONE_COPY[milestoneTier(subject.residents)];
    case 'debt': return DEBT_COPY;
    case 'trade': return own(TRADE_ITEM_COPY, subject.item) ?? TRADE_COPY[tradeGroup(subject.partner)];
    case 'transformation': return own(TRANSFORMATION_COPY, subject.outcome) ?? null;
    case 'fire':
    case 'extinguished':
    case 'burned': {
      const group = siteGroup(subject.building);
      return own(FIRE_STORIES, `${subject.kind}:${baseKey(subject.building)}`) ?? (group ? FIRE_COPY[subject.kind][group] : null);
    }
    default: return own(EVENT_COPY, subject.kind) ?? null;
  }
}

// One report on one channel, filled and ready to show. fact is the report's plain headline(),
// used as is when no copy fits; plain reports have no desk line and the Town record beat.
export function reportCopy(subject: NewsSubject | null, channel: ChannelId, facts: NewsFacts, fact: string):
  ChannelCopy & { readonly beat: NewsBeat; readonly plain: boolean } {
  const copy = subject && newsCopy(subject);
  if (!copy) return { ...plainCopy(fact), beat: 'record', plain: true };
  const words = copy[channel];
  return { headline: fillNews(words.headline, facts), desk: fillNews(words.desk, facts), beat: copy.beat, plain: false };
}
