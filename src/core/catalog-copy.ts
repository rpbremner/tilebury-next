/* Descriptions for the expanded catalog: the eight new Industry roles, the larger parks and the
   recognizable services, and the works of public art. Each entry gives a name, a short toolbar
   label, what the building does and where to build it, in the manner of the catalog's own does
   and build lines (src/core/catalog.ts). It imports nothing and draws nothing.

   These follow the approved directions, not settled numbers or effects: the nine-role Industry
   shortlist (with the existing Factory), the Services handoff and Culture with Public Art.
   - No prices, jobs, sizes, radii, income, unlock titles or happiness effects. The catalog
     supplies numbers, and a card adds them; effects that aren't approved stay out of the words.
     A card also prints its pollution output, so a does line never claims smoke the catalog lacks.
   - Each build line is the siting that defines the role, so it holds whatever the final numbers.
     The Shipyard's doubles as the reason a shore is refused (World.canPlace), so it spells out
     the whole side its 4x4 plot needs.
   - Public Art sits on its own Services shelf and is unlocked by Culture from occupied lofts, even
     in Sandbox. Any benefit near finished art is still open, so its entries say what each work is
     and where people will see it.
   - Concise American English, no em dashes, typographic apostrophes, fictional names only.
   Labels fit a toolbar button: ten characters or fewer, like Office and Police. */

export type ExpansionKey =
  // Industry, beside the existing Factory.
  | 'machine_shop' | 'wrecking_yard' | 'cannery' | 'fireworks_plant'
  | 'cement_works' | 'freight_yard' | 'shipyard' | 'optics_plant'
  // Larger parks.
  | 'town_plaza' | 'sports_field' | 'woodland_park'
  // Services.
  | 'clinic' | 'public_pool' | 'bus_depot'
  | 'art_school' | 'city_museum' | 'amphitheater' | 'farmers_market' | 'library' | 'school'
  // Public Art (working name).
  | 'street_sculpture' | 'sculpture_garden' | 'monument' | 'fountain';

// The family each belongs to in the plans. The catalog sets the menu and the Services shelf.
export type ExpansionFamily = 'industry' | 'parks' | 'services' | 'art';

export interface CatalogCopy {
  readonly family: ExpansionFamily;
  readonly name: string;   // BuildingDef.name
  readonly label: string;  // BuildingDef.label
  readonly does: string;   // BuildingDef.does: what it does
  readonly build: string;  // BuildingDef.build: where to build it
}

export const CATALOG_COPY: Readonly<Record<ExpansionKey, CatalogCopy>> = {
  machine_shop: {
    family: 'industry', name: 'Machine Shop', label: 'Workshop',
    does: 'Smoke-free industrial jobs on a small lot. It isn\u2019t a store for nearby homes.',
    build: 'Fill a gap on a street of homes where a factory won\u2019t fit.',
  },
  wrecking_yard: {
    family: 'industry', name: 'Wrecking Yard', label: 'Wrecking',
    does: 'Presses old cars into cubes, with a small crew on a big lot.',
    build: 'Use spare land at the edge of town.',
  },
  cannery: {
    family: 'industry', name: 'Cannery', label: 'Cannery',
    does: 'Cans produce, and does best paired with a working farm of its own nearby.',
    build: 'Place it near a working Crop or Livestock Farm on the same roads, one farm per Cannery.',
  },
  fireworks_plant: {
    family: 'industry', name: 'Fireworks Plant', label: 'Fireworks',
    does: 'Makes fireworks, with an extreme fire risk.',
    build: 'A drag places just one. Keep it clear of other buildings and trees, inside fire cover.',
  },
  cement_works: {
    family: 'industry', name: 'Cement Works', label: 'Cement',
    does: 'Quarries rock and bakes it into cement in a kiln.',
    build: 'Back it against rising ground, away from homes.',
  },
  freight_yard: {
    family: 'industry', name: 'Freight Yard', label: 'Freight',
    does: 'Sends trucks to the edge of the map day and night, with no smoke.',
    build: 'Give it a road to the edge of the map that avoids homes.',
  },
  shipyard: {
    family: 'industry', name: 'Shipyard', label: 'Shipyard',
    does: 'Builds boats and launches them into open water.',
    build: 'Place it on the shore with one entire side, all four tiles, on open water. Bridges don\u2019t count.',
  },
  optics_plant: {
    family: 'industry', name: 'Optics Plant', label: 'Optics',
    does: 'Grinds precision lenses in a clean, quiet hall with a small crew.',
    build: 'Suits a busy town with few spare workers.',
  },

  town_plaza: {
    family: 'parks', name: 'Town Plaza', label: 'Plaza',
    does: 'A paved square where people meet and linger.',
    build: 'Place it beside working shops, a short walk from homes.',
  },
  sports_field: {
    family: 'parks', name: 'Sports Field', label: 'Sports',
    does: 'A playing field for neighborhood games.',
    build: 'Place it between two blocks of homes.',
  },
  woodland_park: {
    family: 'parks', name: 'Woodland Park', label: 'Woodland',
    does: 'A large park that keeps the wild trees on its plot.',
    build: 'Place it over a stand of trees.',
  },

  clinic: {
    family: 'services', name: 'Neighborhood Clinic', label: 'Clinic',
    does: 'A small clinic whose ambulance drives to homes on its roads.',
    build: 'Place it where its ambulance can reach busy or smoky blocks without long detours.',
  },
  public_pool: {
    family: 'services', name: 'Public Pool', label: 'Pool',
    does: 'An outdoor pool for public swim sessions.',
    build: 'Place it within walking distance of Apartments and Houses.',
  },
  bus_depot: {
    family: 'services', name: 'Bus Depot', label: 'Bus Depot',
    does: 'Runs buses between homes and workplaces on its roads.',
    build: 'Place it between busy homes and workplaces, away from dead ends.',
  },
  art_school: {
    family: 'services', name: 'Art School', label: 'Art School',
    does: 'Holds art classes in a courtyard studio.',
    build: 'Place it among homes, on a street students can reach.',
  },
  city_museum: {
    family: 'services', name: 'City Museum', label: 'Museum',
    does: 'Shows exhibitions to daytime visitors.',
    build: 'Place it on a central street that visitors can reach.',
  },
  amphitheater: {
    family: 'services', name: 'Amphitheater', label: 'Theater',
    does: 'An open-air stage for evening concerts.',
    build: 'Place it within reach of homes, beside working shops.',
  },
  farmers_market: {
    family: 'services', name: 'Farmers Market', label: 'Market',
    does: 'Sells local farm produce from outdoor stalls.',
    build: 'Place it near homes, on the same roads as a working farm.',
  },
  library: {
    family: 'services', name: 'Public Library', label: 'Library',
    does: 'A quiet place to read, study and meet.',
    build: 'Choose a residential street off the busy roads.',
  },
  school: {
    family: 'services', name: 'Elementary School', label: 'School',
    does: 'Teaches the neighborhood\u2019s children.',
    build: 'Keep it on a residential street, away from busy commuter roads.',
  },

  street_sculpture: {
    family: 'art', name: 'Street Sculpture', label: 'Sculpture',
    does: 'A sculpture for a street corner.',
    build: 'Put it where people pass every day.',
  },
  sculpture_garden: {
    family: 'art', name: 'Sculpture Garden', label: 'Sculptures',
    does: 'A garden of sculptures to stroll through.',
    build: 'Place it where people walk, near homes or shops.',
  },
  monument: {
    family: 'art', name: 'Monument', label: 'Monument',
    does: 'A grand, extravagant work of public art.',
    build: 'Give it a prominent site that people can see from far away.',
  },
  fountain: {
    family: 'art', name: 'Fountain', label: 'Fountain',
    does: 'An extravagant fountain that fills a plaza.',
    build: 'Place it where busy streets meet.',
  },
};
