/* Descriptions for the expanded catalog: homes, farms and businesses for particular people, the
   eight Industry roles beside the Factory, the larger parks, the recognizable services and the
   works of public art. Each entry gives a name, a short toolbar label, what the building does and
   where to build it, in the manner of the catalog's own does and build lines
   (src/core/catalog.ts). It imports nothing and draws nothing.

   - No prices, jobs, sizes, radii, income, unlock titles or happiness effects. The catalog
     supplies numbers, and a card adds them; effects that aren't approved stay out of the words.
     A card also prints its pollution output, so a does line never claims smoke the catalog lacks.
   - Each build line is the siting that defines the role, so it holds whatever the final numbers.
     Where a building needs the shore, it doubles as the reason a lot is refused (World.canPlace),
     so it spells out the whole side the plot needs.
   - A sight that depends on what's nearby is never mentioned. Finding it is the point.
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
  | 'coach_station' | 'metro_station' | 'hospital' | 'boardwalk' | 'observatory' | 'opera_house' | 'university'
  // Public Art (working name).
  | 'street_sculpture' | 'sculpture_garden' | 'monument' | 'fountain' | 'wind_sculpture' | 'light_field'
  // Homes for particular people.
  | 'storefront' | 'courtyard' | 'retirement' | 'waterfront' | 'commuter_tower' | 'penthouse'
  // Agriculture beside the Crop, Livestock and Sheep Farms.
  | 'orchard' | 'apiary' | 'fish_farm' | 'vineyard' | 'corn_maze' | 'greenhouse'
  // Businesses that live on their customers.
  | 'gas_station' | 'diner' | 'supermarket' | 'movie_theater' | 'nightclub' | 'hotel' | 'broadcast_center' | 'headquarters';

// The family each belongs to in the plans. The catalog sets the menu and the Services shelf.
export type ExpansionFamily = 'industry' | 'parks' | 'services' | 'art' | 'homes' | 'farms' | 'commerce';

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
    does: 'Cans produce, meat and fish, and does best paired with a working farm of its own nearby.',
    build: 'Place it near a working farm on the same roads, one farm per Cannery. Crop, Livestock and Fish Farms, Orchards and Greenhouses will do.',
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
    does: 'Holds art classes in a courtyard studio, and earns Culture.',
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
  wind_sculpture: {
    family: 'art', name: 'Wind Sculpture', label: 'Wind Art',
    does: 'A giant sculpture that never stops turning.',
    build: 'Put it where people will stop and look up.',
  },
  light_field: {
    family: 'art', name: 'Field of Light', label: 'Lights',
    does: 'A quiet meadow by day. After dark, waves of color roll across it.',
    build: 'Give it a dark corner, then come back at night.',
  },

  storefront: {
    family: 'homes', name: 'Storefront Apartments', label: 'Storefront',
    does: 'Homes over a shop. The families upstairs run it, so the neighbors have somewhere to buy milk.',
    build: 'Fill a gap on a street of homes with no shop nearby.',
  },
  courtyard: {
    family: 'homes', name: 'Courtyard Apartments', label: 'Courtyard',
    does: 'Big apartments for families, around a shared court. Families want a school and a library in reach before they fill the place.',
    build: 'Place it where an Elementary School and a Public Library both reach.',
  },
  retirement: {
    family: 'homes', name: 'Retirement Village', label: 'Retirement',
    does: 'Homes for people who are done with work. They don\u2019t need jobs, but most won\u2019t come without a doctor in reach.',
    build: 'Place it where a Neighborhood Clinic or General Hospital reaches.',
  },
  waterfront: {
    family: 'homes', name: 'Waterfront Homes', label: 'Waterfront',
    does: 'A few expensive homes with boats at the door. Not many people, but plenty of tax.',
    build: 'Place it on the shore with one entire side, both tiles, on open water. Bridges don\u2019t count.',
  },
  commuter_tower: {
    family: 'homes', name: 'Commuter High-Rise', label: 'Commuter',
    does: 'A tall tower with no parking. Nobody who lives here ever drives.',
    build: 'Place it where a Bus Depot, Metro Station or Coach Station reaches. Without one, most of it stays empty.',
  },
  penthouse: {
    family: 'homes', name: 'Penthouse Tower', label: 'Penthouse',
    does: 'Home to very few, very rich people. They pay a fortune in tax and expect the best of everything.',
    build: 'Find the happiest spot in the city: parks, shops, civic pride and safety, with no smoke.',
  },

  orchard: {
    family: 'farms', name: 'Orchard', label: 'Orchard',
    does: 'Grows fruit, and gives the homes around it a view of trees. In bloom every spring.',
    build: 'Place it right beside homes.',
  },
  apiary: {
    family: 'farms', name: 'Bee Yard', label: 'Bee Yard',
    does: 'Rents out bees to the fields around it, which then grow more.',
    build: 'Place it among crop farms, orchards, vineyards or corn. Each field takes bees from one Bee Yard.',
  },
  fish_farm: {
    family: 'farms', name: 'Fish Farm', label: 'Fish Farm',
    does: 'Raises fish in ponds. A small plot feeds a lot of people.',
    build: 'Place it on the shore with one entire side, both tiles, on open water. Bridges don\u2019t count.',
  },
  vineyard: {
    family: 'farms', name: 'Vineyard', label: 'Vineyard',
    does: 'Makes wine. The best grapes grow on a hillside, and smoke spoils them all.',
    build: 'Back it against rising ground, far from any smoke.',
  },
  corn_maze: {
    family: 'farms', name: 'Corn Maze', label: 'Corn Maze',
    does: 'An ordinary cornfield until fall, when people pay to get lost in it.',
    build: 'Place it where plenty of homes can reach it by road.',
  },
  greenhouse: {
    family: 'farms', name: 'Greenhouse', label: 'Greenhouse',
    does: 'Grows a mountain of food on a small plot, all year round. It glows all night.',
    build: 'Use it where land is short. Keep it away from an Observatory.',
  },

  gas_station: {
    family: 'commerce', name: 'Gas Station', label: 'Gas',
    does: 'Fills up the cars that pass its door. More traffic, more money.',
    build: 'Put it on your busiest road, well away from the next one.',
  },
  diner: {
    family: 'commerce', name: 'Diner', label: 'Diner',
    does: 'Feeds the people who work nearby.',
    build: 'Place it a short walk from factories, offices or shops. Diners close together share the lunch crowd.',
  },
  supermarket: {
    family: 'commerce', name: 'Supermarket', label: 'Groceries',
    does: 'Groceries for a wide area. It earns more when your own farms feed the town.',
    build: 'Choose a road that many homes share.',
  },
  movie_theater: {
    family: 'commerce', name: 'Movie Theater', label: 'Movies',
    does: 'Shows movies to the neighborhood. While everyone\u2019s inside, there\u2019s less crime in the streets around it.',
    build: 'Place it among homes, well away from the next one.',
  },
  nightclub: {
    family: 'commerce', name: 'Nightclub', label: 'Nightclub',
    does: 'Opens late, pays well and brings trouble.',
    build: 'Keep it away from homes and close to a Police Station.',
  },
  hotel: {
    family: 'commerce', name: 'Hotel', label: 'Hotel',
    does: 'Guests come to see the sights. Every different attraction within reach brings more of them.',
    build: 'Place it on the same roads as shows, museums, big parks and other places worth a trip.',
  },
  broadcast_center: {
    family: 'commerce', name: 'Broadcast Center', label: 'Broadcast',
    does: 'Two rival news stations on one lot. Advertisers pay for every home the signal reaches.',
    build: 'Build it on high ground. The signal carries farther.',
  },
  headquarters: {
    family: 'commerce', name: 'Corporate Headquarters', label: 'HQ',
    does: 'A huge company with hundreds of jobs and a list of demands. It pays the city more for each one you meet.',
    build: 'Put it in the thick of things. Its staff want a great city at the door.',
  },

  coach_station: {
    family: 'services', name: 'Coach Station', label: 'Coaches',
    does: 'Takes people without a job here to jobs in other towns.',
    build: 'Give it a road to the edge of the map.',
  },
  metro_station: {
    family: 'services', name: 'Metro Station', label: 'Metro',
    does: 'Two or more stations on the same roads bring neighborhoods together. Businesses and services near one can serve people near the others, who leave their cars at home.',
    build: 'Place one among homes and the next by workplaces, theaters or services.',
  },
  hospital: {
    family: 'services', name: 'General Hospital', label: 'Hospital',
    does: 'Cares for people a long way down its roads. Homes it reaches suffer only half as much from smoke.',
    build: 'Cover the homes that can\u2019t escape smoke, and any Retirement Village.',
  },
  boardwalk: {
    family: 'services', name: 'Boardwalk', label: 'Boardwalk',
    does: 'Rides, sand and snacks by the water. Packed all summer, shut all winter and spoiled by smoke.',
    build: 'Place it on the shore with one entire side, all three tiles, on open water. Bridges don\u2019t count.',
  },
  observatory: {
    family: 'services', name: 'Observatory', label: 'Telescope',
    does: 'The pride of the whole region, as long as its sky stays dark.',
    build: 'Find a lonely spot. Every lit building nearby makes it worse.',
  },
  opera_house: {
    family: 'services', name: 'Opera House', label: 'Opera',
    does: 'Grand nights out. It sells tickets and earns Culture.',
    build: 'Place it in the middle of the city, where thousands of people can reach it.',
  },
  university: {
    family: 'services', name: 'University', label: 'University',
    does: 'Trains the people who work around it, so nearby offices, hospitals, broadcasters, headquarters and optics plants pay the city more.',
    build: 'Place it on the same roads as Office Towers, an Optics Plant or a General Hospital.',
  },
};

// One true thing about each of the newer buildings, for the Encyclopedia. Checked against the
// source of each (December 2026). It's about why the place works as it does, never about a joke.
export const REAL_LIFE: Partial<Readonly<Record<ExpansionKey, string>>> = {
  storefront: 'When homes and shops share a walkable neighborhood, people tend to walk more and drive less.',
  courtyard: 'A 2012 study of the 100 largest US metro areas found that housing near high-scoring public schools cost 2.4 times as much on average as housing near low-scoring ones.',
  retirement: 'In US households headed by someone 65 or older, earnings made up only about a fifth of income in 2017.',
  waterfront: 'In a Dutch study, households that hadn\u2019t played the lottery were more likely to buy a car within six months if their next-door neighbor won.',
  commuter_tower: 'At 17 housing developments near US rail stations, weekday car trips averaged 44% below the standard estimate.',
  penthouse: 'In August 2021, 44% of the condos in seven towers on New York\u2019s Billionaires\u2019 Row were still unsold.',
  orchard: 'In Portland, Oregon, homes with street trees sold for about $8,900 more on average, and the neighbors\u2019 homes gained too.',
  apiary: 'Of the world\u2019s 115 leading food crops, 87 produce more with help from bees and other pollinators.',
  fish_farm: 'In 2022, for the first time, the world farmed more fish, shellfish and other water animals than it caught, by weight.',
  vineyard: 'Grapes can absorb smoke through their skins, and the wine can end up tasting like ash.',
  corn_maze: 'The first big modern corn maze opened in Annville, Pennsylvania, in 1993.',
  greenhouse: 'A Washington state study estimated that high-tech greenhouses could grow about six times as many pounds of tomatoes per acre as open fields.',
  gas_station: 'When choosing a spot for a gas station, one of the first things to check is how many cars pass each day.',
  diner: 'In 1872, a horse-drawn lunch wagon fed night workers outside the Providence Journal. It helped start the American diner.',
  supermarket: 'When an Oklahoma grocer introduced shopping carts in 1937, customers balked, so he reportedly hired people to pose as shoppers and push them around.',
  movie_theater: 'A study of US weekends from 1995 to 2004 found fewer assaults on days when more people went to see violent movies.',
  nightclub: 'A California study found more hospital stays for assault injuries in neighborhoods where bars made up a bigger share of the places selling alcohol.',
  hotel: 'In fiscal 2025, California cities reported 97.5% of their hotel tax as general revenue, which can include money set aside for tourism.',
  broadcast_center: 'San Francisco\u2019s hills got in the way of TV signals, so local stations built the 977-foot Sutro Tower to share.',
  headquarters: 'In 2017, Amazon received 238 proposals from cities and regions hoping to land its second headquarters.',
  coach_station: 'From 2013 to 2017, more than one in four US workers had a job outside the county where they lived.',
  metro_station: 'London\u2019s Metropolitan Railway carried about 38,000 passengers on its first day open to the public in 1863.',
  hospital: 'In 204 US urban counties, older people were hospitalized more often for heart and lung problems when fine-particle pollution rose.',
  boardwalk: 'Atlantic City built its first boardwalk in 1870 to keep beach sand out of hotel lobbies and train cars.',
  observatory: 'For decades, San Jose used yellow streetlights that astronomers at nearby Lick Observatory could more easily filter out.',
  opera_house: 'A study in Germany found a higher share of highly educated workers near historic Baroque opera houses.',
  university: 'In a study of 78 countries, regions that added universities tended to see faster growth in economic output per person.',
  wind_sculpture: 'In 1931, Marcel Duchamp gave Alexander Calder\u2019s moving sculptures their name: mobiles.',
  light_field: 'Lyon\u2019s Festival of Lights drew around two million visitors over four nights in December 2024.',
};
