/* The words for the Guide (How to play and the Encyclopedia) and for City Statistics, with the
   structure the dialogs follow. It imports nothing, so the interface, tests and previews can all
   read it, and it draws nothing: public/css/guide.css and public/css/city-statistics.css style
   the dialogs that use it.

   Rules for this text:
   - Concise American English, short sections, no em dashes and fictional names only.
   - Never show odds or chance meters, and never explain a surprise. An entry the player hasn't
     found or seen yet says how it comes about, not what it does on screen.
   - Describe only what the game does today. A planned feature stays out until it ships.
   - One word per thing: call a menu, building, chip, button or data view what the game calls it.
   - Numbers and names that can change come from the game's data. A {token} is filled in by
     fillGuide() and a slot (GuideSlot) is built from the catalogs. Never type a price, radius,
     count or category name into a sentence here.
   - The demand bars only show information. Nothing here tells the player to use a bar to build.
   - Taxes are Budget-only. Keep {taxResident} and {taxWorker} in sections about Budget mode,
     which the Guide can leave out in Sandbox, and keep anything Sandbox needs elsewhere. Tax
     figures follow the rate on the current bill, as in the inspector and City Statistics.
   - Locked, missing, not applicable and zero are different. Say which one a reading is.

   Two small markups, both safe to show as plain text:
   - {token}: a fact (GuideToken), filled in by fillGuide(), which throws if it is missing.
   - [Key]: a key cap. keyParts() splits text into keys and plain text, so "[Ctrl]+[Z]" becomes
     two key caps joined by a plus sign. Search should match the text without the brackets. */

// ---- Shared types -----------------------------------------------------------------------------

// Icons the interface already draws (ICONS in src/ui/ui.js).
export type GuideIcon =
  | 'bulldoze' | 'cursor' | 'happy' | 'help' | 'home' | 'jobs' | 'land' | 'layers' | 'lock' | 'money'
  | 'news' | 'note' | 'people' | 'play' | 'plus' | 'raise' | 'road' | 'rotr' | 'save' | 'shield' | 'trees';

// A picture the game already draws: an interface icon, or a building's thumbnail by its catalog
// key (BuildingDef.key, such as 'park' or 'sheep_farm_3').
export type GuideArt = { readonly icon: GuideIcon } | { readonly building: string };

// Facts filled into the text. Format them first: money with fmtMoney (or taxText for cents),
// counts with fmtInt.
export type GuideToken =
  // Menu names, from CATEGORIES in src/core/catalog.ts, so the text follows any renaming.
  | 'homesMenu' | 'commerceMenu' | 'industryMenu' | 'farmsMenu' | 'servicesMenu' | 'landscapeMenu'
  // Town-wide facts.
  | 'baseHappiness'   // BASE_HAPPINESS in src/core/effects.ts
  | 'bridgeUpkeep'    // BRIDGE_UPKEEP, a month per tile
  | 'dataViews'       // OVERLAYS names except Off, in lower case: "traffic, crime, ... and happiness"
  | 'earnedSongs'     // MUSIC_TRACKS with an unlock rule
  | 'farmSizes'       // FARM_SIZES as a phrase: "three sizes: Small 2x2, Medium 3x3 and Large 4x4" (with the times sign)
  | 'firstHarvest' | 'fullHarvest' | 'tradeWindow'
  | 'freeSongs'       // MUSIC_TRACKS without an unlock rule
  | 'gameTitle'       // GAME_TITLE
  | 'laborShare'      // LABOR_SHARE in src/core/economy.ts, as a percentage
  | 'newsLimit'       // NEWS_LIMIT in src/core/news.ts
  | 'roadUpkeep'      // ROAD_UPKEEP, a month per tile
  | 'sheepSource'     // SHEEP_SOURCE.build (filled with farmsMenu) while Sheep Farms have a tool, else SHEEP_SOURCE.livestock
  | 'startFunds'      // START_FUNDS
  | 'taxRate'
  | 'taxResident'     // TAX_PER_RESIDENT, scaled by the current rate
  | 'taxWorker'       // TAX_PER_WORKER, scaled by the current rate
  | 'viewReach'       // VIEW_REACH in src/core/effects.ts
  // Values for one view: counts, names, the search query and so on.
  | 'count' | 'found' | 'seen' | 'total' | 'unlocked' | 'high' | 'low' | 'letter' | 'menu' | 'name'
  | 'place' | 'query' | 'residents' | 'homes' | 'state' | 'value';

export type GuideFacts = Readonly<Partial<Record<GuideToken, string>>>;

// Fills each {token}. A token missing from facts throws, so a test catches it before a player
// sees "{startFunds}".
export function fillGuide(text: string, facts: GuideFacts): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = (facts as Readonly<Record<string, string | undefined>>)[key];
    if (value === undefined) throw new Error(`Guide text needs {${key}}: ${text}`);
    return value;
  });
}

// Splits "[Ctrl]+[Z] to undo" into key caps and plain text, in order.
export function keyParts(text: string): readonly { readonly key: boolean; readonly text: string }[] {
  const parts: { key: boolean; text: string }[] = [];
  let at = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]/g)) {
    if (match.index > at) parts.push({ key: false, text: text.slice(at, match.index) });
    parts.push({ key: true, text: match[1] });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ key: false, text: text.slice(at) });
  return parts;
}

// Words for counts: counted('12', 12, NOUNS.home) is "12 homes".
export const NOUNS = {
  building: ['building', 'buildings'],
  entry: ['entry', 'entries'],
  home: ['home', 'homes'],
  job: ['job', 'jobs'],
  jobSeeker: ['job seeker', 'job seekers'],
  resident: ['resident', 'residents'],
  worker: ['worker', 'workers'],
} as const satisfies Readonly<Record<string, readonly [string, string]>>;

export function counted(shown: string, n: number, noun: readonly [string, string]): string {
  return `${shown} ${n === 1 ? noun[0] : noun[1]}`;
}

// ---- How to play ------------------------------------------------------------------------------

export type GuideTopicId =
  | 'start' | 'camera' | 'building'
  | 'demand' | 'jobs' | 'homes' | 'titles' | 'happiness' | 'money' | 'safety' | 'traffic' | 'land'
  | 'farms' | 'music'
  | 'industry' | 'commerce' | 'services' | 'art'
  | 'views' | 'statistics' | 'news' | 'saving' | 'controls';

export type EncyclopediaCategoryId = 'buildings' | 'tools' | 'levels' | 'goods' | 'outcomes' | 'songs' | 'effects';

export type StatsTabId = 'population' | 'jobs' | 'residents' | 'finances' | 'demand';

// A "See also" link. An entry is named by its key in that category: a building's catalog key,
// a tool or data view ID (TOOLS, OVERLAYS), a trade item ID, a song ID or an effect key.
export type GuideLink =
  | { readonly topic: GuideTopicId }
  | { readonly category: EncyclopediaCategoryId; readonly entry?: string }
  | { readonly stats: StatsTabId };

// Live blocks built from the game's own data, so they stay true when the catalogs change.
export type GuideSlot =
  // One row per demand bar, in bar order: the letter in its color, the menu name and
  // demandInfo(bar, figures).meaning from src/ui/build-info.ts.
  | 'demand-bars'
  // The House levels: housePicture() at each level in one style, HOUSE_LEVEL_NAMES, the room
  // (HOUSE_LEVELS capacity) and, in Budget mode only, the tax per resident.
  | 'house-levels'
  // houseHelp() from src/ui/house-inspector.ts: the growth and decline rules, read from the checklist.
  | 'house-rules'
  // Every tool in TOOLS with a key, as "[R] Road".
  | 'tool-keys';

export interface GuideKeyRow {
  readonly action: string;
  readonly how: string;
}

// A short section. A slot with `more` sits behind a toggle with that label.
export type GuideSection =
  | { readonly kind: 'text'; readonly heading?: string; readonly text: string }
  | { readonly kind: 'keys'; readonly heading?: string; readonly rows: readonly GuideKeyRow[] }
  | { readonly kind: 'slot'; readonly heading?: string; readonly slot: GuideSlot; readonly more?: string };

export interface GuideTopic {
  readonly id: GuideTopicId;
  readonly title: string;
  readonly icon: GuideIcon;
  readonly summary: string;            // one line in the index
  readonly keywords: readonly string[]; // other words a player might search for
  readonly sections: readonly GuideSection[];
  readonly links: readonly GuideLink[];
}

export interface GuideGroup {
  readonly id: string;
  readonly title: string;
  readonly topics: readonly GuideTopic[];
}

// The index, in order. Each topic is a page of short sections.
export const HELP_GROUPS: readonly GuideGroup[] = [
  {
    id: 'basics',
    title: 'Basics',
    topics: [
      {
        id: 'start',
        title: 'First steps',
        icon: 'help',
        summary: 'Roads, homes and jobs in the first few minutes.',
        keywords: ['start', 'begin', 'beginner', 'tutorial', 'new player'],
        sections: [
          { kind: 'text', heading: 'Roads first', text: 'Lay roads, then homes and workplaces along them. People only work on their own road network.' },
          { kind: 'text', heading: 'Watch it grow', text: 'Homes fill up when residents are happy and have work. Houses and farms grow on their own.' },
          { kind: 'text', heading: 'It runs itself', text: 'Fire engines, patrol cars and flocks find their own way, and alerts say what would help.' },
        ],
        links: [{ category: 'tools', entry: 'road' }, { topic: 'jobs' }, { topic: 'homes' }],
      },
      {
        id: 'camera',
        title: 'Moving around',
        icon: 'rotr',
        summary: 'Move, zoom and turn the view.',
        keywords: ['camera', 'pan', 'scroll', 'zoom', 'rotate', 'turn', 'pinch', 'speed'],
        sections: [
          { kind: 'text', heading: 'Move and zoom', text: 'Drag with the Select tool or the right mouse button to move the map. On a touch screen, drag one finger with the Select tool, or two fingers with any tool. Scroll or pinch to zoom.' },
          { kind: 'text', heading: 'Turn and pause', text: 'The buttons at the top right turn the view and set the speed: pause, normal, 2\u00d7 or 4\u00d7.' },
        ],
        links: [{ topic: 'controls' }],
      },
      {
        id: 'building',
        title: 'Building',
        icon: 'plus',
        summary: 'Place, cancel, undo and bulldoze.',
        keywords: ['build', 'place', 'menu', 'card', 'undo', 'redo', 'bulldoze', 'demolish', 'cancel', 'touch'],
        sections: [
          { kind: 'text', heading: 'Place', text: 'Choose a building, then click or tap the map. Drag to fill an area with one-tile buildings; a larger building, a Fireworks Plant or a Metro Station goes where the drag ends. Press [Esc] or right-click to cancel.' },
          { kind: 'text', heading: 'Read first', text: 'Point at or tap a building in its menu to read its card. On a touch screen, tap the map once to close the menu, then again to build.' },
          { kind: 'text', heading: 'Undo and clear', text: 'Undo takes back your last edit and refunds it, without turning back time. Bulldoze and Demolish are free, even in debt.' },
        ],
        links: [{ category: 'buildings' }, { topic: 'money' }],
      },
    ],
  },
  {
    id: 'town',
    title: 'Your town',
    topics: [
      {
        id: 'demand',
        title: 'Demand',
        icon: 'raise',
        summary: 'What the demand bars at the top measure.',
        keywords: ['demand bars', 'RCI', 'RACI', 'bars', 'wants more', 'red bar'],
        sections: [
          { kind: 'text', heading: 'Reading the bars', text: 'Each bar compares what the town has with what it needs. Above the middle line the town wants more, and below it the bar turns red.' },
          { kind: 'slot', heading: 'Each bar', slot: 'demand-bars' },
          { kind: 'text', heading: 'The numbers', text: 'The bars only show information. Select one for its numbers in City Statistics. If Commerce needs shops, open Residents to find the homes without a store.' },
          { kind: 'text', heading: 'No bar', text: '{servicesMenu}, including Public Art, have no demand bar.' },
        ],
        links: [{ stats: 'demand' }, { topic: 'jobs' }],
      },
      {
        id: 'jobs',
        title: 'Jobs and roads',
        icon: 'jobs',
        summary: 'Who works where, and why connected roads matter.',
        keywords: ['work', 'workers', 'job seekers', 'unemployment', 'commute', 'road network'],
        sections: [
          { kind: 'text', heading: 'Your own roads', text: 'People only take jobs on their own road network. Roads that don\u2019t connect make separate job markets.' },
          { kind: 'text', heading: 'Job seekers', text: 'Job seekers are {laborShare} of the residents in homes with a road. Most buildings other than homes, parks and Public Art offer jobs.' },
          { kind: 'text', heading: 'Short of work', text: 'If homes show Unemployment, add workplaces on their roads, connect them to the rest of town, or give a Coach Station a road to the edge of the map. Select a building to see the jobs on its roads.' },
        ],
        links: [{ topic: 'demand' }, { stats: 'jobs' }],
      },
      {
        id: 'homes',
        title: 'Homes',
        icon: 'home',
        summary: 'How homes fill up and Houses grow.',
        keywords: ['houses', 'house levels', 'grow', 'growth', 'residents', 'occupancy', 'apartments', 'storefront', 'courtyard', 'families', 'retirement', 'retired', 'waterfront', 'commuter', 'penthouse', 'empty'],
        sections: [
          { kind: 'text', heading: 'Filling up', text: 'Residents move in once a home has a road, and happier homes fill up more. Of all homes, only Houses grow.' },
          { kind: 'slot', heading: 'House levels', slot: 'house-levels' },
          { kind: 'text', heading: 'What growth needs', text: 'It takes a run of good months: lived in and happy, with a working shop nearby and enough work on its roads. Office Towers and idle shops don\u2019t count. The top level also needs a park, plus police and fire cover.' },
          { kind: 'text', heading: 'Dropping a level', text: 'After a long run of poor conditions, a House drops a level. Its inspector warns you first.' },
          { kind: 'text', heading: 'Homes for particular people', text: 'Other homes open with new titles, and some wait for something before they fill: families for a school and a library, retired people for a doctor, people without cars for a ride and the very rich for a very good life. Retired people don\u2019t look for work, so they need no jobs.' },
          { kind: 'slot', slot: 'house-rules', more: 'Exact rules' },
        ],
        links: [{ category: 'levels' }, { topic: 'happiness' }],
      },
      {
        id: 'titles',
        title: 'Town titles',
        icon: 'raise',
        summary: 'From Hamlet to Metropolis, and what a new title opens.',
        keywords: ['title', 'titles', 'hamlet', 'village', 'city', 'metropolis', 'rank', 'progress', 'unlock', 'unlocks'],
        sections: [
          { kind: 'text', heading: 'Earning a title', text: 'Your town\u2019s title follows the most residents it has ever had, from Hamlet up to Metropolis. It never drops when people move away.' },
          { kind: 'text', heading: 'What it opens', text: 'In Budget mode, some buildings open with a new title. Until then they stay in their menus with a lock and say what they need. Sandbox opens every building in the menus except Public Art, which needs earned Culture in both modes.' },
        ],
        links: [{ category: 'buildings' }, { topic: 'art' }, { stats: 'population' }],
      },
      {
        id: 'happiness',
        title: 'Happiness',
        icon: 'happy',
        summary: 'What lifts a home, what drags it down and when riots start.',
        keywords: ['happy', 'unhappy', 'mood', 'chips', 'points', 'pollution', 'views', 'smoke', 'factory', 'cement', 'idle', 'complaints', 'artists', 'lofts', 'riot', 'riots', 'taxes', 'tax rate', 'stadium', 'match'],
        sections: [
          { kind: 'text', heading: 'The score', text: 'Each home scores 0 to 100, worked out from a baseline of {baseHappiness}. The figure at the top is the town\u2019s average. Select a home to see each effect in points, or that figure for Residents in City Statistics.' },
          { kind: 'text', heading: 'What changes it', text: 'Parks, working shops, civic pride, nice views, and police and fire cover add points. Pollution, crime, traffic and unemployment take them away. Shopping comes from staffed Shops, Shopping Malls and Supermarkets, and from Storefront Apartments while people live there.' },
          { kind: 'text', heading: 'Across town', text: 'In Budget mode, Low taxes make every home happier and High taxes less happy. A Stadium win lifts happiness across town for a while, and a loss dents it.' },
          { kind: 'text', heading: 'Smoke', text: 'Every Factory spreads smoke over the land around it, even with no workers, and a Cement Works does too while it works. Homes in smoke lose points, or half as many in reach of a working General Hospital. The Smoke data view shows where it reaches.' },
          { kind: 'text', heading: 'Smoke you can see', text: 'Drifting smoke shows only over lived-in homes near a working Factory. After many months, artists may move in. If a smoky home and a working Office Tower share the Factory\u2019s roads, residents may also line up there to complain.' },
          { kind: 'text', heading: 'Riots', text: 'Residents riot while city happiness at the top is below 10%. They stop once it recovers.' },
        ],
        links: [{ category: 'effects' }, { stats: 'residents' }],
      },
      {
        id: 'money',
        title: 'Money',
        icon: 'money',
        summary: 'Budget mode, taxes, upkeep and income.',
        keywords: ['budget', 'sandbox', 'funds', 'cash', 'taxes', 'tax rate', 'town hall', 'upkeep', 'debt', 'income', 'tickets'],
        sections: [
          { kind: 'text', heading: 'Two modes', text: 'Sandbox has unlimited money. Budget starts with {startFunds} and charges for what you build.' },
          { kind: 'text', heading: 'The monthly bill', text: 'In Budget mode, at the {taxRate} tax rate, residents pay {taxResident} a month each, more as Houses grow and in homes for richer people, and workers pay {taxWorker}. Roads cost {roadUpkeep} a tile, bridges {bridgeUpkeep} and buildings their listed upkeep.' },
          { kind: 'text', heading: 'Tax rate', text: 'Select a working Town Hall to set taxes Low, Normal or High for residents and workers. Low lifts happiness and High lowers it. Taxes return to Normal while all Town Halls are closed. Your choice resumes when one reopens. Removing the last Town Hall clears it.' },
          { kind: 'text', heading: 'Operating income', text: 'In Budget mode, industry earns more with a fuller shift, and a staffed Casino earns a set amount. Diners, theaters, hotels and other businesses earn from their customers, farms such as Vineyards from what they grow, and services such as pools, museums and the Stadium from tickets. Finances in City Statistics lists each source.' },
          { kind: 'text', heading: 'In the red', text: 'The figure beside your funds is the monthly change. You can\u2019t buy what you can\u2019t afford, and News warns you about debt.' },
        ],
        links: [{ stats: 'finances' }, { topic: 'homes' }],
      },
      {
        id: 'safety',
        title: 'Crime and fires',
        icon: 'shield',
        summary: 'Police, fire engines and what a fire leaves behind.',
        keywords: ['crime', 'police', 'patrol', 'fire', 'fires', 'fire engine', 'ruins', 'safety'],
        sections: [
          { kind: 'text', heading: 'Crime', text: 'Crime rises with crowding, joblessness and unhappiness. A staffed Police Station cuts it nearby and sends patrol cars to buildings within its reach on its own roads, most often where crime is worst.' },
          { kind: 'text', heading: 'Fires', text: 'Fires break out now and then, far less often near a staffed Fire Station. Engines come from the nearest staffed stations that can reach the fire by road. Left burning, a fire can spread and bring the building down.' },
          { kind: 'text', heading: 'Afterward', text: 'Stations need a road and workers. Ruins clear for free, and the menu can turn fires off.' },
        ],
        links: [{ category: 'buildings', entry: 'police' }, { category: 'buildings', entry: 'fire' }, { topic: 'views' }],
      },
      {
        id: 'traffic',
        title: 'Traffic',
        icon: 'road',
        summary: 'Rush hours, jams and odd events.',
        keywords: ['jam', 'jams', 'rush hour', 'cars', 'commute', 'congestion', 'day and night', 'odd events', 'slow', 'park', 'metro', 'bus'],
        sections: [
          { kind: 'text', heading: 'Rush hour', text: 'Residents drive to work, shops, parks and public buildings by the quickest route. With the day and night cycle on, traffic peaks in the morning and evening rush; with it off, traffic stays steady.' },
          { kind: 'text', heading: 'Jams', text: 'Busy roads back up, and homes beside jammed streets are less happy. Give traffic more than one way through.' },
          { kind: 'text', heading: 'Leaving the car at home', text: 'A Bus Depot takes commuters off the road. Two or more Metro Stations on the same roads carry trips between their neighborhoods underground. Nobody in a Commuter High-Rise drives at all.' },
          { kind: 'text', heading: 'Odd events', text: 'With Odd events on in the menu, something odd now and then slows ordinary traffic on the road by a park for a while. Roads stay open, emergency vehicles aren\u2019t slowed, and nearby homes are a little less happy until it ends.' },
        ],
        links: [{ category: 'tools', entry: 'traffic' }, { category: 'tools', entry: 'road' }],
      },
      {
        id: 'land',
        title: 'Landscape',
        icon: 'land',
        summary: 'Hills, water, bridges and trees.',
        keywords: ['terrain', 'hills', 'slope', 'raise', 'lower', 'level', 'water', 'sand', 'beach', 'trees', 'bridge', 'bridges'],
        sections: [
          { kind: 'text', heading: 'Shape the ground', text: 'Raise, Lower and Level reshape the land, and nearby ground slopes to meet it. Roads follow slopes, but buildings need fairly level ground.' },
          { kind: 'text', heading: 'Water and trees', text: 'Dig water on low ground and fill it in with Land. Roads over water become bridges, and homes near trees or water enjoy the view.' },
        ],
        links: [{ category: 'tools' }],
      },
    ],
  },
  {
    id: 'farms',
    title: '{farmsMenu} and music',
    topics: [
      {
        id: 'farms',
        title: '{farmsMenu}',
        icon: 'trees',
        summary: 'Farms, food, traveling flocks and what they bring back.',
        keywords: ['farm', 'farms', 'agriculture', 'crop', 'livestock', 'sheep', 'flock', 'barn', 'trade', 'trades', 'food', 'imports', 'surplus', 'orchard', 'bees', 'bee yard', 'beekeeper', 'fish', 'vineyard', 'wine', 'corn maze', 'greenhouse', 'seasons', 'harvest'],
        sections: [
          { kind: 'text', heading: 'Growing', text: 'Build Crop and Livestock Farms in {farmSizes} from the {farmsMenu} menu. They start producing after {firstHarvest} working months and reach full output after {fullHarvest}. They need a road and workers. When work stops, progress holds.' },
          { kind: 'text', heading: 'Other farms', text: 'Orchards, Bee Yards, Fish Farms, Vineyards, Corn Mazes and Greenhouses come in one size each and open with new titles. They grow at the same pace, follow the seasons and earn the city money, more on the right site.' },
          { kind: 'text', heading: 'Food', text: 'The {farmsMenu} bar compares food from working farms with what residents eat. Crop and Livestock Farms of the same size feed the same number of people. A Fish Farm or a Greenhouse feeds far more from the same ground.' },
          { kind: 'text', heading: 'Imports', text: 'Grocers cover any shortfall automatically, at no cost, and any surplus leaves town. Neither one holds your town back. A Supermarket does earn more when more of the town\u2019s food is grown here.' },
          { kind: 'text', heading: 'Sheep Farms', text: '{sheepSource} Grown Sheep Farms still grow food.' },
          { kind: 'text', heading: 'Finds', text: 'A grown Sheep Farm is ready to trade every {tradeWindow} working months. The flock waits for a partner on its roads: an occupied home, a park or a staffed business, station, Town Hall or Stadium. Each trade brings home a find.' },
          { kind: 'text', heading: 'A new use', text: 'After a few trades, a Sheep Farm becomes something else and stops growing food. What\u2019s in its barn can tip the result but never decides it.' },
        ],
        links: [{ category: 'goods' }, { category: 'outcomes' }, { category: 'levels' }],
      },
      {
        id: 'music',
        title: 'Music',
        icon: 'note',
        summary: 'Free songs, earned songs and the music controls.',
        keywords: ['songs', 'soundtrack', 'studio', 'unlock', 'locked', 'volume'],
        sections: [
          { kind: 'text', heading: 'Earning songs', text: 'The first {freeSongs} songs are free. Each Music Production Studio unlocks the next locked one of the other {earnedSongs}, one song at a time, even with the music off. Studios can\u2019t be built: a Sheep Farm can turn into one.' },
          { kind: 'text', heading: 'One song per spot', text: 'A Studio earns a song once for its spot on the map. Rebuilding there, or a new city with the same seed and size, won\u2019t earn it again.' },
          { kind: 'text', heading: 'Kept for good', text: 'Earned songs stay unlocked in this browser, even in a new city. Reloading never earns a song twice, and Sandbox doesn\u2019t skip the locks.' },
          { kind: 'text', heading: 'Listening', text: 'Press [M] or use the Music switch in the menu. With music on, use the arrows to step through available tracks. New songs join the rotation as you earn them.' },
          { kind: 'text', heading: 'Song catalog', text: 'The Encyclopedia lists every song and explains how to earn the next one.' },
        ],
        links: [{ category: 'songs' }, { category: 'outcomes' }],
      },
    ],
  },
  {
    id: 'works',
    title: '{commerceMenu}, {industryMenu} and {servicesMenu}',
    topics: [
      {
        id: 'commerce',
        title: '{commerceMenu}',
        icon: 'money',
        summary: 'Each kind of business, and who its customers are.',
        keywords: ['commerce', 'commercial', 'business', 'shop', 'mall', 'office', 'gas station', 'diner', 'supermarket', 'groceries', 'movie theater', 'nightclub', 'hotel', 'broadcast', 'headquarters', 'customers', 'rivals', 'tickets', 'operating income'],
        sections: [
          { kind: 'text', heading: 'Customers', text: 'Every business needs a road and workers. Most of the newer ones also live on customers, and in Budget mode they earn more the more they get. The preview counts who\u2019s in reach before you build.' },
          { kind: 'text', heading: 'Rivals', text: 'Two of a kind that reach the same people share them. Spread them out, or build something different.' },
          {
            kind: 'keys',
            heading: 'Each kind',
            rows: [
              { action: 'Shop and Shopping Mall', how: 'Somewhere to shop, so homes nearby are happier and Houses can grow.' },
              { action: 'Supermarket', how: 'Shopping too, and a buyer for the food your farms grow.' },
              { action: 'Office Tower', how: 'Lots of clean jobs, but no shopping.' },
              { action: 'Gas Station', how: 'Lives on the traffic at its door.' },
              { action: 'Diner', how: 'Feeds people at work a short walk away.' },
              { action: 'Movie Theater', how: 'Takes its audience from the homes around it, and calms the streets.' },
              { action: 'Nightclub', how: 'Earns more than a theater, and brings crime.' },
              { action: 'Hotel', how: 'Counts the different attractions its guests can reach.' },
              { action: 'Broadcast Center', how: 'Reaches more homes from higher ground.' },
              { action: 'Corporate Headquarters', how: 'Pays for each thing its staff want that the city has.' },
            ],
          },
        ],
        links: [{ category: 'buildings', entry: 'shop' }, { topic: 'demand' }, { stats: 'finances' }],
      },
      {
        id: 'industry',
        title: '{industryMenu}',
        icon: 'jobs',
        summary: 'Each kind of industry, where it goes and what it needs.',
        keywords: ['industry', 'industrial', 'factory', 'machine shop', 'wrecking yard', 'cannery', 'fireworks', 'cement', 'freight', 'shipyard', 'optics', 'operating income', 'site bonus', 'shift', 'shore', 'water', 'staff', 'workers'],
        sections: [
          { kind: 'text', heading: 'Your choice', text: 'Industry adds jobs. Your town can grow without it. There\u2019s no supply chain to keep running: each kind does its own job on its own kind of site.' },
          { kind: 'text', heading: 'Workers', text: 'Each one needs a road and workers from homes on the same roads. In Budget mode, it earns operating income each month, more with a fuller shift and, for some kinds, on the right site.' },
          {
            kind: 'keys',
            heading: 'Each kind',
            rows: [
              { action: 'Factory', how: 'Smoke over nearby land, even with no workers. High fire risk.' },
              { action: 'Machine Shop', how: 'A few clean jobs on a one-tile lot between homes.' },
              { action: 'Wrecking Yard', how: 'A small crew on a big lot of spare land.' },
              { action: 'Cannery', how: 'Optional. Does best paired with its own nearby farm.' },
              { action: 'Fireworks Plant', how: 'Placed one per drag, clear of buildings and trees, in fire cover.' },
              { action: 'Cement Works', how: 'Smoke while it works. Does best backed against rising ground.' },
              { action: 'Freight Yard', how: 'No smoke. Does best with a road to the edge of the map.' },
              { action: 'Shipyard', how: 'Needs a whole side on open water, without bridges, to build and earn.' },
              { action: 'Optics Plant', how: 'A small, clean crew for a busy town with few spare workers.' },
            ],
          },
          { kind: 'text', heading: 'Food', text: 'A Cannery pairs with one working Crop, Livestock or Fish Farm, Orchard or Greenhouse on its roads and never uses the food your residents eat. No farm needs one.' },
        ],
        links: [{ category: 'buildings', entry: 'factory' }, { category: 'buildings', entry: 'shipyard' }, { topic: 'jobs' }, { stats: 'jobs' }],
      },
      {
        id: 'services',
        title: '{servicesMenu}',
        icon: 'shield',
        summary: 'Safety, transit, parks, culture and learning in one menu.',
        keywords: ['services', 'shelf', 'shelves', 'police', 'fire station', 'clinic', 'hospital', 'ambulance', 'pool', 'bus depot', 'bus', 'coach', 'metro', 'transit', 'museum', 'amphitheater', 'opera', 'observatory', 'boardwalk', 'library', 'school', 'university', 'market', 'plaza', 'sports field', 'woodland', 'parks', 'town hall', 'stadium', 'match', 'fans', 'kickoff', 'tickets'],
        sections: [
          { kind: 'text', heading: 'One button', text: 'Every service, park and piece of Public Art is under the {servicesMenu} button, sorted onto shelves by purpose. Public Art has a shelf of its own.' },
          { kind: 'text', heading: 'No demand bar', text: 'Services have no demand bar. Each card says what the building does, where it works best and whether it needs a road and workers. Parks and Public Art need neither.' },
          { kind: 'text', heading: 'Who they serve', text: 'Most serve the occupied homes within reach, by road or, for parks, on foot. Metro Stations on the same roads put each other\u2019s neighborhoods in reach. Before you build, the preview shows who a site would serve and what helps it.' },
          { kind: 'text', heading: 'Match days', text: 'While staffed, a Stadium hosts home matches. Fans drive in from homes on its roads and must arrive by kickoff, nearby working shops get busy, and each result lifts or dents happiness across town for a while.' },
        ],
        links: [{ category: 'buildings' }, { category: 'buildings', entry: 'stadium' }, { topic: 'safety' }, { topic: 'art' }],
      },
      {
        id: 'art',
        title: 'Public Art',
        icon: 'people',
        summary: 'Culture from artists, and the art it unlocks.',
        keywords: ['culture', 'public art', 'art', 'artists', 'lofts', 'art school', 'opera', 'sculpture', 'sculpture garden', 'monument', 'fountain', 'wind sculpture', 'field of light', 'unlock'],
        sections: [
          { kind: 'text', heading: 'Culture', text: 'Artists who move into smoky homes near a working Factory earn Culture each month their loft stays lived in and the Factory keeps working. An Art School at least half full earns some every three months, and an Opera House every month it sells at least half its seats.' },
          { kind: 'text', heading: 'Placing art', text: 'Culture unlocks Public Art on its own shelf of the {servicesMenu} menu, from street sculptures up to whole fields of light. Placing art spends no Culture and needs no road or workers.' },
          { kind: 'text', heading: 'Next unlock', text: 'Select Culture or Population at the top to see which work of art comes next. On small screens the palette beside Population shows Culture. Finished art doesn\u2019t clear the smoke.' },
        ],
        links: [{ topic: 'happiness' }, { topic: 'services' }, { category: 'buildings', entry: 'street_sculpture' }],
      },
    ],
  },
  {
    id: 'reference',
    title: 'Reference',
    topics: [
      {
        id: 'views',
        title: 'Data views',
        icon: 'layers',
        summary: 'Color the map to see what\u2019s happening where.',
        keywords: ['overlay', 'overlays', 'map colors', 'legend', 'data'],
        sections: [
          { kind: 'text', heading: 'Color the map', text: 'Data views color the map by {dataViews}. Press [V] to step through them, or use the Data button.' },
          { kind: 'text', heading: 'Reading them', text: 'The legend shows what the colors mean. Select a building for its own numbers.' },
        ],
        links: [{ category: 'tools' }],
      },
      {
        id: 'statistics',
        title: 'City Statistics',
        icon: 'people',
        summary: 'The numbers behind your town.',
        keywords: ['statistics', 'stats', 'population', 'finances', 'residents', 'details'],
        sections: [
          { kind: 'text', heading: 'Opening it', text: 'Select population, jobs, happiness, Culture, funds or a demand bar at the top. Culture opens the Population page with your next Public Art unlock.' },
          { kind: 'text', heading: 'What it shows', text: 'Pages for Population, Jobs, Residents, Finances and Demand. A locked reading, or one with no data yet, says so instead of showing zero.' },
        ],
        links: [{ stats: 'population' }, { topic: 'demand' }],
      },
      {
        id: 'news',
        title: 'News',
        icon: 'news',
        summary: 'The news dock, its two channels and Show on map.',
        keywords: ['reports', 'headlines', 'notifications', 'alerts', 'milestones', 'channel 3', 'channel 6', 'feed', 'show on map', 'previous view', 'keys', 'shortcuts'],
        sections: [
          { kind: 'text', heading: 'The news dock', text: 'News sits at the top right and shows how many reports are new. Select it to read one report at a time, step through newer and older ones or open the full feed of the last {newsLimit}.' },
          { kind: 'text', heading: 'Headlines and notifications', text: 'New headlines appear briefly without marking the story read. Use Sound effects to control the chime. Open Notifications beside News for recent notices from this session.' },
          { kind: 'text', heading: 'Two channels', text: 'Channel 3 and Channel 6 report the same events from opposite sides. Switch between them at any time. Anything neither station covers appears as a plain town record.' },
          { kind: 'text', heading: 'Show on map', text: 'Reports with a place offer Show on map, even if the building is gone. Previous view takes you back.' },
          { kind: 'text', heading: 'Keys', text: 'Press [C] to switch channels. [Left bracket] opens News or shows a newer report, [Right bracket] opens it or shows an older one, and [J] shows the open report on the map.' },
        ],
        links: [{ topic: 'money' }, { topic: 'farms' }],
      },
      {
        id: 'saving',
        title: 'Saving',
        icon: 'save',
        summary: 'Autosave, new cities and screenshots.',
        keywords: ['save', 'autosave', 'load', 'new city', 'seed', 'screenshot'],
        sections: [
          { kind: 'text', heading: 'Autosave', text: 'Your city saves itself in this browser. Save now in the menu saves at once.' },
          { kind: 'text', heading: 'New city', text: 'New city replaces the current one. The same seed and choices make the same map.' },
          { kind: 'text', heading: 'Screenshots', text: 'Screenshot in the menu saves a picture of the town.' },
        ],
        links: [{ topic: 'music' }],
      },
      {
        id: 'controls',
        title: 'Keys and settings',
        icon: 'cursor',
        summary: 'Every shortcut, and the switches in the menu.',
        keywords: ['keyboard', 'shortcuts', 'keys', 'hotkeys', 'settings', 'options', 'grid', 'day and night', 'odd events', 'minimap', 'sound', 'news', 'channel', 'search'],
        sections: [
          {
            kind: 'keys',
            rows: [
              { action: 'Move the map', how: '[W] [A] [S] [D] or the arrow keys' },
              { action: 'Zoom', how: '[+] and [\u2212]' },
              { action: 'Turn the view', how: '[Q] and [E]' },
              { action: 'Pause', how: '[Space]' },
              { action: 'Undo', how: '[Ctrl]+[Z]' },
              { action: 'Redo', how: '[Ctrl]+[Y] or [Ctrl]+[Shift]+[Z]' },
              { action: 'Cancel or close', how: '[Esc]' },
              { action: 'Demolish selected', how: '[Delete] or [Backspace]' },
              { action: 'Data views', how: '[V]' },
              { action: 'Grid lines', how: '[G]' },
              { action: 'Music on or off', how: '[M]' },
              { action: 'How to play', how: '[H] or [?]' },
              { action: 'Search', how: '[/] in How to play or the Encyclopedia' },
              { action: 'News channel', how: '[C]' },
              { action: 'Newer report', how: '[Left bracket], opening News if needed' },
              { action: 'Older report', how: '[Right bracket], opening News if needed' },
              { action: 'Report on the map', how: '[J] with a report open' },
            ],
          },
          { kind: 'slot', heading: 'Tool keys', slot: 'tool-keys' },
          { kind: 'text', heading: 'Menu switches', text: 'The menu turns grid lines, the day and night cycle, fires, odd events, sound effects, music and the minimap on or off.' },
        ],
        links: [{ topic: 'camera' }],
      },
    ],
  },
];

export const HELP_TOPICS: readonly GuideTopic[] = HELP_GROUPS.flatMap(group => group.topics);

// Two ways to come by a Sheep Farm. Use build while the catalog has a Sheep Farm tool, and
// livestock once only Crop and Livestock Farms are placed. Livestock is shown as it is, unfilled,
// so it takes no {token}. A Livestock Farm can turn out to be a Sheep Farm only as it finishes
// growing; never name the odds.
export const SHEEP_SOURCE = {
  build: 'Build Sheep Farms from the {farmsMenu} menu.',
  livestock: 'Sheep Farms can\u2019t be built. Some Livestock Farms become one as they finish growing, and the rest stay Livestock Farms for good. The same spot always turns out the same way.',
} as const;

// The welcome on a first visit. Its tips are the First steps sections, so the two never differ.
// The welcome may show only each section's first sentence, unfilled, so make that sentence a
// whole tip with no {token}. Lead and footer are shown unfilled too.
export const WELCOME = {
  title: 'Welcome to {gameTitle}',
  lead: 'A small city-building sandbox. Shape the hills, lay roads and fill your town with homes, farms, shops and workplaces.',
  tips: 'start' as GuideTopicId,
  footer: 'Drag with the Select tool or the right mouse button to move, and scroll or pinch to zoom. [Q] and [E], or the buttons at the top right, turn the view. How to play in the menu, or [H], explains the rest.',
  start: 'Start building',
} as const;

// ---- The Guide's own controls ----------------------------------------------------------------

export const GUIDE_UI = {
  help: 'How to play',                // menu item and tab
  encyclopedia: 'Encyclopedia',       // menu item and tab
  dialog: 'How to play and the Encyclopedia', // the dialog's accessible name
  close: 'Close',
  back: 'Back',
  backTo: 'Back to {place}',
  topics: 'Topics',
  categories: 'Categories',
  search: 'Search',
  searchLabel: 'Search How to play and the Encyclopedia',
  results: 'Results',
  noResults: 'No matches for {query}.',
  noResultsHint: 'Try a building, a tool, or a word like pollution.',
  seeAlso: 'See also',
  statsLink: 'City Statistics: {name}',
  encyclopediaIntro: 'What everything in {gameTitle} does, and how to get it.',
  empty: 'Nothing here yet.',
} as const;

// ---- Encyclopedia -----------------------------------------------------------------------------

export interface EncyclopediaCategory {
  readonly id: EncyclopediaCategoryId;
  readonly title: string;
  readonly art: GuideArt;
  readonly intro: string;
  readonly count: string;               // caption on its tile
  readonly keywords: readonly string[];
}

export const ENCYCLOPEDIA_CATEGORIES: readonly EncyclopediaCategory[] = [
  {
    id: 'buildings',
    title: 'Buildings',
    art: { building: 'shop' },
    intro: 'What each building does, what it costs and where it works best.',
    count: '{count} buildings',
    keywords: ['homes', 'shops', 'commerce', 'industry', 'services', 'farms', 'agriculture', 'public art', 'cards'],
  },
  {
    id: 'tools',
    title: 'Tools',
    art: { icon: 'bulldoze' },
    intro: 'The toolbar, landscaping and data views.',
    count: '{count} tools',
    keywords: ['road', 'bulldoze', 'select', 'landscape', 'data views', 'overlays'],
  },
  {
    id: 'levels',
    title: 'Levels',
    art: { icon: 'raise' },
    intro: 'How Houses grow and how farms mature.',
    count: '{count} stages',
    keywords: ['house levels', 'grow', 'growth', 'farm growth', 'stages'],
  },
  {
    id: 'goods',
    title: 'Trade goods',
    art: { building: 'sheep_farm_3' },
    intro: 'Everything a flock can bring back, by the building it comes from.',
    count: '{found} of {total} found',
    keywords: ['items', 'farm goods', 'barn', 'finds', 'sheep', 'trades'],
  },
  {
    id: 'outcomes',
    title: 'Transformations',
    art: { building: 'wool_mill_3' },
    intro: 'What a Sheep Farm can turn into. None of them can be built.',
    count: '{seen} of {total} seen',
    keywords: ['transform', 'change of use', 'specials', 'sheep farm'],
  },
  {
    id: 'songs',
    title: 'Songs',
    art: { icon: 'note' },
    intro: 'Every song, in the order Studios earn them.',
    count: '{unlocked} of {total} unlocked',
    keywords: ['music', 'soundtrack', 'unlock', 'studio'],
  },
  // Name reactions in this title and intro once the game registers one (REACTION_TEXT).
  {
    id: 'effects',
    title: 'Happiness effects',
    art: { icon: 'happy' },
    intro: 'Happiness is worked out from a baseline of {baseHappiness}. These effects raise or lower it.',
    count: '{count} effects',
    keywords: ['happiness', 'pollution', 'crime', 'traffic', 'views', 'shops'],
  },
];

// Headings inside a category. Buildings are grouped under their menu names from the catalog.
export const ENCYCLOPEDIA_GROUPS = {
  buildings: { notBuilt: 'Not built' },
  tools: { toolbar: 'Toolbar', landscape: '{landscapeMenu}', views: 'Data views' },
  levels: { house: 'House levels', farm: 'Farm growth' },
  effects: { raise: 'Raise happiness', lower: 'Lower happiness', reactions: 'Reactions' },
} as const;

// Labels for an entry's facts. A building's own card (buildingCard) supplies the values.
export const ENCYCLOPEDIA_LABELS = {
  menu: 'Menu',
  size: 'Size',
  price: 'Price',
  upkeep: 'Upkeep',
  key: 'Key',
  colors: 'Colors',          // a data view's legend ends
  from: 'From',              // the building a trade good comes from
  genre: 'Genre',
  room: 'Room',
  taxes: 'Taxes',            // Budget mode only, as in the inspector
  toReach: 'To reach it',
  toKeep: 'To keep it',
  upTo: 'Up to',             // an effect's most points, as a happiness chip
  comesFrom: 'Comes from',
  howToGet: 'How to get it',
  realLife: 'In real life',  // one true thing about places like it
  play: 'Play',
} as const;

// Status words, shown on a badge and read out with the entry.
export const ENCYCLOPEDIA_STATUS = {
  locked: 'Locked',
  found: 'Found',
  notFound: 'Not found yet',
  seen: 'Seen',
  notSeen: 'Not seen yet',
  free: 'Free',
  unlocked: 'Unlocked',
  next: 'Next to unlock',
  playing: 'Playing now',
  notBuilt: 'Can\u2019t be built',
} as const;

// How an entry comes about. Locks use lockText() from src/core/catalog.ts and songs their own
// unlock text from MUSIC_TRACKS, so neither is repeated here. good is followed by the road
// instruction for its building, so it doesn't mention roads.
export const HOW_TO_GET = {
  building: 'Build it from the {menu} menu.',
  ruins: 'Left behind when a fire burns a building down.',
  outcome: 'A Sheep Farm can turn into this after a few trades.',
  good: 'A grown Sheep Farm\u2019s flock can bring this back from a building of this kind.',
  goodLater: 'Turns up once the town has more residents.',
} as const;

// A trade good not found yet keeps its name and note hidden, in the list and in search, and shows
// this name over a silhouette of its picture. The building it comes from stays visible, since
// that is how to find it. A retired good appears only once found.
export const GOODS_TEXT = {
  unknownName: 'Unknown find',
} as const;

// The six farm outcomes (FarmOutcome in src/core/catalog.ts). Until one has been seen, its entry
// shows its name over a silhouette and gives only what it keeps or earns, below. Once seen, use
// its catalog description and notice.
export type OutcomeId = 'wool_mill' | 'petting_farm' | 'casino' | 'studio' | 'space_center' | 'lab';

export const OUTCOME_TEXT: Readonly<Record<OutcomeId, string>> = {
  wool_mill: 'Keeps the farm\u2019s jobs.',
  petting_farm: 'Keeps the farm\u2019s jobs.',
  casino: 'Keeps the farm\u2019s jobs and, in Budget mode, earns operating income each month it has workers.',
  studio: 'Keeps the farm\u2019s jobs and unlocks the next locked song, if one is left. Each spot on a map earns a song only once.',
  space_center: 'Keeps the farm\u2019s jobs.',
  lab: 'Keeps the farm\u2019s jobs, with no effect on money, happiness or growth.',
};

// House levels by number (HOUSE_LEVELS). Names, room and taxes come from the catalog.
export const HOUSE_LEVEL_TEXT: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Every House starts here.',
  2: 'More room, and more taxes in Budget mode.',
  3: 'The top level, which needs the most from its street.',
};

// A farm's growth stages, 0 to 2 (FarmState.stage). The inspector's growth steps use these names.
export const FARM_STAGES = [
  { name: 'New plot', text: 'Just placed. It starts growing once it has a road and workers.' },
  { name: 'Growing', text: 'On its way. Sheep Farms don\u2019t trade yet.' },
  { name: 'Grown', text: 'Fully grown. Some Livestock Farms turn out to be Sheep Farms here, the same way every time on the same spot, and a grown Livestock Farm never changes later. A staffed Sheep Farm trades on its roads with the buildings listed under Trade goods.' },
] as const;

// Data views by OVERLAYS ID. Their legend ends are OVERLAY_ENDS in src/ui/ui.js.
export type DataViewId = 'traffic' | 'crime' | 'police' | 'fire' | 'happy' | 'smoke';

export const DATA_VIEW_TEXT: Readonly<Record<DataViewId, string>> = {
  traffic: 'Colors roads from quiet to jammed.',
  crime: 'Colors buildings and roads by the crime around them.',
  police: 'Colors the land by police cover from staffed stations.',
  fire: 'Colors the land by fire cover from staffed stations.',
  happy: 'Colors the homes themselves. Red marks low happiness and blue marks the happiest homes. Select a home to see what affects it.',
  smoke: 'Shows the smoke over the land from every Factory, even one with no workers, and from each Cement Works while it works. Each home shows the smoke it gets, and darker red means more.',
};

// Happiness effects by POINTS key (src/core/effects.ts). Name each with its happiness chip label
// (FACTORS and happinessChips in src/ui/inspector.ts) and show its most points from POINTS; No road
// shows POINTS.noRoad + POINTS.jobless, as its chip does. List sources from the catalog: buildings
// whose effects.map or cover matches, and NATURE_SOURCES for views.
export type EffectKey =
  | 'park' | 'shop' | 'civic' | 'nature' | 'police' | 'fire'
  | 'poll' | 'crime' | 'traffic' | 'jobless' | 'noRoad' | 'onFire';

export const EFFECTS: readonly { readonly key: EffectKey; readonly art: GuideArt; readonly text: string }[] = [
  { key: 'park', art: { building: 'park' }, text: 'Parks make the homes around them happier, and nearby parks add up.' },
  { key: 'shop', art: { building: 'shop' }, text: 'Working Shops, Shopping Malls and Supermarkets, and Storefront Apartments with people in them, make nearby homes happier and help Houses grow. An Office Tower offers jobs but no shopping.' },
  { key: 'civic', art: { building: 'townhall' }, text: 'Civic buildings nearby make residents proud of their town.' },
  { key: 'nature', art: { icon: 'trees' }, text: 'Trees, orchards or water within {viewReach} tiles give a home a nice view.' },
  { key: 'police', art: { building: 'police' }, text: 'Homes covered by a staffed Police Station feel safer.' },
  { key: 'fire', art: { building: 'fire' }, text: 'Homes covered by a staffed Fire Station feel safer, and fires break out less often there.' },
  { key: 'poll', art: { building: 'factory' }, text: 'Every Factory pollutes the homes around it, even with no workers, and so does a Cement Works while it works. Pollution fades with distance and adds up where sources overlap. Homes in reach of a working General Hospital suffer half as much.' },
  { key: 'crime', art: { icon: 'shield' }, text: 'Crime in the neighborhood makes homes less happy. Crowding, joblessness, unhappiness and Nightclubs raise it. Police cover and busy Movie Theaters cut it.' },
  { key: 'traffic', art: { icon: 'road' }, text: 'Heavy traffic on the road beside a home makes it less happy.' },
  { key: 'jobless', art: { icon: 'jobs' }, text: 'When job seekers on a home\u2019s roads can\u2019t find work, the home is less happy.' },
  { key: 'noRoad', art: { icon: 'road' }, text: 'A home with no road alongside can\u2019t fill up, and its residents can\u2019t get to work.' },
  { key: 'onFire', art: { building: 'ruins' }, text: 'A burning home is much less happy until the fire is out.' },
];

export const NATURE_SOURCES = 'Trees, orchards and water';

// City reactions arrive with their features; show the Reactions group only once the game has
// one. Until a reaction has been seen, its entry keeps its name and picture hidden and shows this.
export const REACTION_TEXT = {
  notSeenName: 'Not seen yet',
  notSeenText: 'It shows up here once you\u2019ve seen it happen.',
  none: 'Reactions show up here once you\u2019ve seen them.',
} as const;

// ---- City Statistics --------------------------------------------------------------------------

// Residents topics (approved names). short labels the lines of "What shapes it".
export type ResidentsTopicId = 'jobs' | 'smoke' | 'parks' | 'shops' | 'safety' | 'roads';

export const CITY_STATISTICS = {
  title: 'City Statistics',
  close: 'Close',
  // The top bar opens the corresponding statistics page.
  opens: '{name}: {value}. Opens City Statistics.',
  showOnMap: 'Show on map',
  // Page tabs. Each icon is an interface icon, except demand: the demand bars' own look, drawn
  // by .stats-glyph-demand in city-statistics.css.
  tabs: [
    { id: 'population', label: 'Population', icon: 'people', intro: 'Residents, room in homes and how Houses are growing.' },
    { id: 'jobs', label: 'Jobs', icon: 'jobs', intro: 'Jobs, workers and job seekers on each road network.' },
    { id: 'residents', label: 'Residents', icon: 'happy', intro: 'How residents live, and what shapes their happiness.' },
    { id: 'finances', label: 'Finances', icon: 'money', intro: 'This month\u2019s taxes, upkeep and balance.' },
    { id: 'demand', label: 'Demand', icon: 'demand', intro: 'The numbers behind each demand bar.' },
  ],
  // Locked, not modeled, not applicable, none and zero are different: never show one as another.
  // Each matches a .stats-value[data-state] tag in city-statistics.css: locked is "locked",
  // notModeled "unmodeled", notApplicable and firesOff "na", noData and noHistory "empty".
  // A locked reading can add its unlock instruction (lockText) after the word.
  states: {
    none: 'None',
    noData: 'No data yet',
    noHistory: 'No history yet',
    notModeled: 'Not modeled yet',
    notApplicable: 'Not applicable',
    firesOff: 'Fires are off',
    locked: 'Locked',
  },
  population: {
    residents: 'Residents',
    room: 'Room in homes',
    full: 'Homes full',
    homes: 'Homes by type',
    houseLevels: 'House levels',
    milestone: 'Next milestone',
    milestoneValue: '{count} residents',
    allMilestones: 'Every milestone reached',
    history: 'Population over time',
    empty: 'No one lives here yet. Homes need a road before anyone moves in.',
  },
  jobs: {
    jobs: 'Jobs',
    workers: 'Workers',
    seekers: 'Job seekers',
    withoutWork: 'Without work',
    byKind: 'Jobs by kind',
    kind: '{menu} jobs',
    otherJobs: 'Other jobs',
    open: 'Open jobs',
    networks: 'Road networks',
    network: 'Road network {count}',
    empty: 'No jobs yet. Shops, workplaces and services bring them.',
  },
  residents: {
    happiness: 'City happiness',
    levels: { good: 'Good', fair: 'Fair', poor: 'Poor' },  // the HUD's bands: 65 and up, 45 and up, below 45
    why: 'What shapes it',
    whyNote: 'The average effect on homes, in points, from a baseline of {baseHappiness}.',
    civic: 'Civic buildings',
    changed: 'What changed',
    nothingChanged: 'Nothing new this month.',
    topics: 'Topics',
    topicsTotal: '{residents} in {homes}',
    topicList: [
      { id: 'jobs', name: 'Jobs on these roads', short: 'Jobs', about: 'Job seekers whose roads don\u2019t have enough work.' },
      { id: 'smoke', name: 'Factory smoke', short: 'Factory smoke', about: 'Homes in smoke from any Factory, or from a Cement Works while it works.' },
      { id: 'parks', name: 'Parks nearby', short: 'Parks and views', about: 'Homes with a park in reach. Trees and water count separately.' },
      { id: 'shops', name: 'Working shops nearby', short: 'Shops', about: 'Homes in reach of a working shop.' },
      { id: 'safety', name: 'Crime and fire', short: 'Crime and fire', about: 'Homes with high crime, no fire cover, or a fire now.' },
      { id: 'roads', name: 'Roads and traffic', short: 'Roads and traffic', about: 'Homes with no road, on a separate network, or on a street that is often jammed.' },
    ] satisfies readonly { id: ResidentsTopicId; name: string; short: string; about: string }[],
    jobsCount: '{count} of {total} job seekers have no work',
    highCrime: 'High crime',
    noFireCover: 'No fire cover',
    burning: 'Burning',
    noRoad: 'No road',
    separateNetwork: 'Separate network',
    oftenJammed: 'Often jammed',
    overlaps: 'Overlapping problems',
    noOverlaps: 'No homes face several of these at once.',
    thisYear: 'This year',
    lostToFire: 'Homes lost to fire',
    livedThere: '{residents} lived there',
    occupancyLosses: 'Drop in occupancy, not counting fires',
    levelsGained: 'House levels gained',
    levelsLost: 'House levels lost',
    compare: 'Compare',
    byHomeType: 'By home type',
    byNetwork: 'By road network',
    history: 'History',
  },
  finances: {
    sandbox: 'Sandbox mode: unlimited funds. Taxes and upkeep count only in Budget mode.',
    funds: 'Funds',
    change: 'Monthly change',
    income: 'Income',
    upkeep: 'Upkeep',
    residentTaxes: 'Taxes from residents',
    workerTaxes: 'Taxes from workers',
    operating: 'Operating income',
    buildings: 'Buildings',
    roads: 'Roads',
    bridges: 'Bridges',
    rates: 'Tax rates',
    perResident: 'Per resident',
    perWorker: 'Per worker',
    range: '{low} to {high} a month',
    rate: '{value} a month',
    forecast: 'This month\u2019s forecast. The bill is paid at the end of the month.',
    history: 'Funds over time',
  },
  demand: {
    // The rest comes from demandInfo() in src/ui/build-info.ts: state, numbers, meaning, advice and split.
    barLabel: '{letter}, {name}: {state}. Opens demand details.',
  },
} as const;
