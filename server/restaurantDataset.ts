import type { RestaurantUiIntent } from '../shared/restaurantIntent';

export type RestaurantDatasetSourceRecord = {
  id?: string;
  name: string;
  cuisine?: string;
  area?: string;
  neighborhood?: string;
  availability?: string;
  note?: string;
  description?: string;
  rating?: number;
  priceLevel?: string;
  address?: string;
  businessHours?: string;
  mealPeriods?: string[];
  reservationPolicy?: string;
  serviceStyle?: string;
};

export type RestaurantDatasetSourceResponse = {
  city: 'SF';
  datasetId: string;
  version: string;
  restaurants: RestaurantDatasetSourceRecord[];
};

export type RestaurantDatasetReady = {
  status: 'ready';
  city: 'SF';
  datasetId: string;
  version?: string;
  endpoint: string;
  source: 'local-source' | 'http';
  sourceRecordCount: number;
  recordCount: number;
  latencyMs: number;
  restaurants: RestaurantUiIntent['restaurants'];
  warnings: string[];
};

export type RestaurantDatasetUnavailable = {
  status: 'unavailable';
  city: string;
  endpoint?: string;
  source: 'local-source' | 'http';
  latencyMs: number;
  error: string;
  warnings: string[];
};

export type RestaurantDatasetResult = RestaurantDatasetReady | RestaurantDatasetUnavailable;

const datasetId = 'sf-restaurants.v2';
const datasetVersion = '2.0.0';
const defaultMaxRestaurants = 4;

type SfAreaSeed = {
  area: string;
  namePrefix: string;
  addressStem: string;
};

type CuisineSeed = {
  cuisine: string;
  concepts: string[];
  feature: string;
  businessHours: string;
  mealPeriods: string[];
  serviceStyle: string;
  priceLevels: string[];
};

const sfAreas: SfAreaSeed[] = [
  { area: 'Hayes Valley', namePrefix: 'Hayes Valley', addressStem: 'Gough Street' },
  { area: 'North Beach', namePrefix: 'North Beach', addressStem: 'Columbus Avenue' },
  { area: 'Mission District', namePrefix: 'Mission', addressStem: 'Valencia Street' },
  { area: 'Presidio Heights', namePrefix: 'Presidio', addressStem: 'Sacramento Street' },
  { area: 'SoMa', namePrefix: 'SoMa', addressStem: 'Folsom Street' },
  { area: 'Inner Sunset', namePrefix: 'Inner Sunset', addressStem: 'Irving Street' },
  { area: 'Lower Pacific Heights', namePrefix: 'Fillmore', addressStem: 'Fillmore Street' },
  { area: 'Castro', namePrefix: 'Castro', addressStem: '18th Street' },
  { area: 'Inner Richmond', namePrefix: 'Richmond', addressStem: 'Clement Street' },
  { area: 'Nob Hill', namePrefix: 'Nob Hill', addressStem: 'California Street' },
  { area: 'Noe Valley', namePrefix: 'Noe Valley', addressStem: '24th Street' },
  { area: 'Marina', namePrefix: 'Marina', addressStem: 'Chestnut Street' },
  { area: 'Financial District', namePrefix: 'FiDi', addressStem: 'Battery Street' },
  { area: 'Chinatown', namePrefix: 'Chinatown', addressStem: 'Grant Avenue' },
  { area: 'Outer Richmond', namePrefix: 'Outer Richmond', addressStem: 'Balboa Street' },
  { area: 'Outer Sunset', namePrefix: 'Outer Sunset', addressStem: 'Judah Street' },
  { area: 'Dogpatch', namePrefix: 'Dogpatch', addressStem: '3rd Street' },
  { area: 'Potrero Hill', namePrefix: 'Potrero', addressStem: '18th Street' },
  { area: 'Bernal Heights', namePrefix: 'Bernal', addressStem: 'Cortland Avenue' },
  { area: 'Haight-Ashbury', namePrefix: 'Haight', addressStem: 'Haight Street' },
  { area: 'Cow Hollow', namePrefix: 'Cow Hollow', addressStem: 'Union Street' },
  { area: 'Tenderloin', namePrefix: 'Tenderloin', addressStem: 'Larkin Street' },
  { area: 'Russian Hill', namePrefix: 'Russian Hill', addressStem: 'Hyde Street' },
  { area: 'West Portal', namePrefix: 'West Portal', addressStem: 'West Portal Avenue' },
  { area: 'Bayview', namePrefix: 'Bayview', addressStem: '3rd Street' },
];

const cuisineSeeds: CuisineSeed[] = [
  {
    cuisine: 'Italian',
    concepts: ['Osteria', 'Trattoria', 'Pasta Room', 'Risotto Room'],
    feature: 'handmade pasta, seasonal antipasti, and relaxed dinner pacing',
    businessHours: 'Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
    mealPeriods: ['dinner'],
    serviceStyle: 'full-service dining room',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Japanese',
    concepts: ['Izakaya', 'Sushi Counter', 'Yakitori House', 'Market Table'],
    feature: 'small plates, rice bowls, and careful counter service',
    businessHours: 'Tue-Sun 11:30 AM-2:30 PM, 5:00 PM-10:00 PM; Mon closed',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'counter and table service',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Vietnamese',
    concepts: ['Noodle House', 'Pho Kitchen', 'Banh Mi Bar', 'Herb Table'],
    feature: 'bright broths, fresh herbs, and fast casual service',
    businessHours: 'Daily 10:30 AM-9:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'fast casual dining room',
    priceLevels: ['$', '$$'],
  },
  {
    cuisine: 'French',
    concepts: ['Bistro', 'Brasserie', 'Rotisserie', 'Cafe Table'],
    feature: 'bistro plates, roast chicken, salads, and compact wine lists',
    businessHours: 'Wed-Sun 9:00 AM-2:00 PM, 5:00 PM-9:30 PM; Mon-Tue closed',
    mealPeriods: ['brunch', 'dinner'],
    serviceStyle: 'neighborhood bistro',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Mediterranean',
    concepts: ['Mezze Bar', 'Grill House', 'Olive Table', 'Seafood Mezze'],
    feature: 'vegetable-forward mezze, grilled seafood, and shareable plates',
    businessHours: 'Daily 11:30 AM-10:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'share-plate dining room',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Chinese',
    concepts: ['Dumpling Table', 'Noodle Hall', 'Wok Kitchen', 'Tea House'],
    feature: 'dumplings, noodles, wok dishes, and family-style plates',
    businessHours: 'Daily 11:00 AM-9:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'casual full-service dining room',
    priceLevels: ['$', '$$'],
  },
  {
    cuisine: 'Mexican',
    concepts: ['Taqueria', 'Cantina', 'Masa Kitchen', 'Comal Table'],
    feature: 'masa dishes, tacos, grilled vegetables, and lively counter service',
    businessHours: 'Daily 10:00 AM-10:00 PM; Fri-Sat until 11:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'counter service with limited reservations',
    priceLevels: ['$', '$$'],
  },
  {
    cuisine: 'Thai',
    concepts: ['Curry House', 'Noodle Kitchen', 'Street Table', 'Basil Room'],
    feature: 'curries, noodles, herbs, and balanced heat levels',
    businessHours: 'Tue-Sun 11:30 AM-3:00 PM, 5:00 PM-9:30 PM; Mon closed',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'casual dining room',
    priceLevels: ['$$'],
  },
  {
    cuisine: 'Indian',
    concepts: ['Saffron Kitchen', 'Tandoor Room', 'Masala Table', 'Chaat House'],
    feature: 'tandoor dishes, curries, chaat, and vegetarian options',
    businessHours: 'Daily 11:30 AM-2:30 PM, 5:00 PM-10:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'full-service dining room',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Korean',
    concepts: ['BBQ Table', 'Banchan House', 'Rice Bowl Kitchen', 'Market Grill'],
    feature: 'grilled meats, banchan, stews, and rice bowls',
    businessHours: 'Daily 11:30 AM-10:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'table service with shared plates',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Californian',
    concepts: ['Market Kitchen', 'Seasonal Table', 'Supper Room', 'Garden Bistro'],
    feature: 'seasonal California produce, lighter mains, and flexible seating',
    businessHours: 'Daily 8:00 AM-2:30 PM, 5:00 PM-9:30 PM',
    mealPeriods: ['breakfast', 'lunch', 'dinner'],
    serviceStyle: 'all-day neighborhood restaurant',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Spanish',
    concepts: ['Tapas Bar', 'Paella Room', 'Iberian Table', 'Sherry House'],
    feature: 'tapas, rice dishes, conservas, and late dinner pacing',
    businessHours: 'Tue-Sun 4:30 PM-10:30 PM; Mon closed',
    mealPeriods: ['dinner'],
    serviceStyle: 'share-plate dining room',
    priceLevels: ['$$', '$$$'],
  },
  {
    cuisine: 'Greek',
    concepts: ['Taverna', 'Souvlaki Bar', 'Aegean Table', 'Meze House'],
    feature: 'grilled skewers, salads, dips, and seafood plates',
    businessHours: 'Daily 11:00 AM-9:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'casual dining room',
    priceLevels: ['$$'],
  },
  {
    cuisine: 'Ethiopian',
    concepts: ['Injera House', 'Spice Table', 'Vegetable Platter', 'Coffee Room'],
    feature: 'injera platters, lentils, stews, and group-friendly service',
    businessHours: 'Tue-Sun 12:00 PM-9:30 PM; Mon closed',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'family-style dining room',
    priceLevels: ['$$'],
  },
  {
    cuisine: 'Peruvian',
    concepts: ['Ceviche Bar', 'Pollo Kitchen', 'Andes Table', 'Lima Grill'],
    feature: 'ceviche, roast chicken, potatoes, and bright sauces',
    businessHours: 'Daily 11:30 AM-9:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'casual full-service dining room',
    priceLevels: ['$$'],
  },
  {
    cuisine: 'Filipino',
    concepts: ['Kamayan Table', 'Adobo Kitchen', 'Rice Plate House', 'Market Cafe'],
    feature: 'rice plates, adobo, grilled skewers, and family-style sides',
    businessHours: 'Wed-Mon 11:00 AM-9:00 PM; Tue closed',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'casual dining room',
    priceLevels: ['$', '$$'],
  },
  {
    cuisine: 'Lebanese',
    concepts: ['Manoushe Bar', 'Kebab House', 'Levant Table', 'Pita Kitchen'],
    feature: 'flatbreads, dips, grilled meats, and herb-heavy salads',
    businessHours: 'Daily 10:30 AM-9:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'counter and table service',
    priceLevels: ['$', '$$'],
  },
  {
    cuisine: 'Vegan',
    concepts: ['Plant Table', 'Garden Kitchen', 'Vegan Diner', 'Harvest Room'],
    feature: 'plant-based bowls, vegetables, sauces, and allergen-aware options',
    businessHours: 'Daily 9:00 AM-9:00 PM',
    mealPeriods: ['breakfast', 'lunch', 'dinner'],
    serviceStyle: 'casual dining room',
    priceLevels: ['$$'],
  },
  {
    cuisine: 'Seafood',
    concepts: ['Oyster Bar', 'Fish House', 'Crab Kitchen', 'Harbor Table'],
    feature: 'oysters, grilled fish, chowders, and coastal plates',
    businessHours: 'Daily 11:30 AM-10:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    serviceStyle: 'full-service dining room',
    priceLevels: ['$$$', '$$$$'],
  },
  {
    cuisine: 'American',
    concepts: ['Grill', 'Diner', 'Tavern', 'Supper Club'],
    feature: 'burgers, salads, sandwiches, and familiar comfort plates',
    businessHours: 'Daily 8:00 AM-10:00 PM; Fri-Sat until 11:00 PM',
    mealPeriods: ['breakfast', 'lunch', 'dinner'],
    serviceStyle: 'neighborhood dining room',
    priceLevels: ['$$', '$$$'],
  },
];

const curatedSfRestaurants: RestaurantDatasetSourceRecord[] = [
  {
    id: 'luna-rossa-hayes',
    name: 'Luna Rossa Hayes',
    cuisine: 'Italian',
    area: 'Hayes Valley',
    availability: 'Tables at 7:00 PM',
    note: 'Pasta-focused neighborhood dining room with a relaxed dinner setting.',
    rating: 4.6,
    priceLevel: '$$$',
    address: '401 Gough Street',
    businessHours: 'Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
    mealPeriods: ['dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'full-service dining room',
  },
  {
    id: 'north-beach-osteria',
    name: 'North Beach Osteria',
    cuisine: 'Italian',
    area: 'North Beach',
    availability: 'Later seatings available',
    note: 'Classic red-sauce comfort, antipasti, and shareable seasonal mains.',
    rating: 4.5,
    priceLevel: '$$',
    address: '612 Columbus Avenue',
    businessHours: 'Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
    mealPeriods: ['dinner'],
    reservationPolicy: 'Walk-ins and reservations accepted',
    serviceStyle: 'full-service dining room',
  },
  {
    id: 'mission-pasta-room',
    name: 'Mission Pasta Room',
    cuisine: 'Italian',
    area: 'Mission District',
    availability: 'Limited 7:15 PM tables',
    note: 'Handmade pasta, low-intervention wines, and a lively room.',
    rating: 4.7,
    priceLevel: '$$$',
    address: '742 Valencia Street',
    businessHours: 'Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
    mealPeriods: ['dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'full-service dining room',
  },
  {
    id: 'presidio-supper-club',
    name: 'Presidio Supper Club',
    cuisine: 'Californian',
    area: 'Presidio Heights',
    availability: 'Available tonight',
    note: 'Seasonal California menu with quieter booths and strong vegetable plates.',
    rating: 4.4,
    priceLevel: '$$$',
    address: '367 Sacramento Street',
    businessHours: 'Daily 8:00 AM-2:30 PM, 5:00 PM-9:30 PM',
    mealPeriods: ['breakfast', 'lunch', 'dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'all-day neighborhood restaurant',
  },
  {
    id: 'rintaro-market-table',
    name: 'Rintaro Market Table',
    cuisine: 'Japanese',
    area: 'Mission District',
    availability: 'Counter seats at 6:45 PM',
    note: 'Izakaya-style skewers, small plates, and polished service.',
    rating: 4.8,
    priceLevel: '$$$',
    address: '812 Valencia Street',
    businessHours: 'Tue-Sun 11:30 AM-2:30 PM, 5:00 PM-10:00 PM; Mon closed',
    mealPeriods: ['lunch', 'dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'counter and table service',
  },
  {
    id: 'soma-sushi-corner',
    name: 'SoMa Sushi Corner',
    cuisine: 'Japanese',
    area: 'SoMa',
    availability: 'Tables at 7:30 PM',
    note: 'Compact sushi bar with omakase flights and easy transit access.',
    rating: 4.5,
    priceLevel: '$$$',
    address: '340 Folsom Street',
    businessHours: 'Tue-Sun 11:30 AM-2:30 PM, 5:00 PM-10:00 PM; Mon closed',
    mealPeriods: ['lunch', 'dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'counter and table service',
  },
  {
    id: 'sunset-noodle-house',
    name: 'Sunset Noodle House',
    cuisine: 'Vietnamese',
    area: 'Inner Sunset',
    availability: 'Walk-ins and reservations accepted',
    note: 'Bright broths, herbs, and shareable grilled plates near Golden Gate Park.',
    rating: 4.4,
    priceLevel: '$$',
    address: '701 Irving Street',
    businessHours: 'Daily 10:30 AM-9:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    reservationPolicy: 'Walk-ins and reservations accepted',
    serviceStyle: 'fast casual dining room',
  },
  {
    id: 'fillmore-bistro',
    name: 'Fillmore Bistro',
    cuisine: 'French',
    area: 'Lower Pacific Heights',
    availability: 'Early dinner available',
    note: 'Compact bistro menu with roast chicken, salads, and a calm room.',
    rating: 4.3,
    priceLevel: '$$$',
    address: '1900 Fillmore Street',
    businessHours: 'Wed-Sun 9:00 AM-2:00 PM, 5:00 PM-9:30 PM; Mon-Tue closed',
    mealPeriods: ['brunch', 'dinner'],
    reservationPolicy: 'Reservations recommended',
    serviceStyle: 'neighborhood bistro',
  },
  {
    id: 'castro-mezze',
    name: 'Castro Mezze',
    cuisine: 'Mediterranean',
    area: 'Castro',
    availability: 'Patio tables at 7:00 PM',
    note: 'Vegetable-forward mezze, grilled seafood, and a social dinner pace.',
    rating: 4.5,
    priceLevel: '$$',
    address: '407 18th Street',
    businessHours: 'Daily 11:30 AM-10:00 PM',
    mealPeriods: ['lunch', 'dinner'],
    reservationPolicy: 'Walk-ins and reservations accepted',
    serviceStyle: 'share-plate dining room',
  },
  {
    id: 'richmond-dumpling-table',
    name: 'Richmond Dumpling Table',
    cuisine: 'Chinese',
    area: 'Inner Richmond',
    availability: 'Available now',
    note: 'Dumplings, noodles, and family-style plates with fast service.',
    rating: 4.6,
    priceLevel: '$$',
    address: '522 Clement Street',
    businessHours: 'Daily 11:00 AM-9:30 PM',
    mealPeriods: ['lunch', 'dinner'],
    reservationPolicy: 'Walk-ins and reservations accepted',
    serviceStyle: 'casual full-service dining room',
  },
];

const sfRestaurants: RestaurantDatasetSourceRecord[] = createSfRestaurantDataset();

function createSfRestaurantDataset(): RestaurantDatasetSourceRecord[] {
  const curatedKeys = new Set(curatedSfRestaurants.map((restaurant) =>
    restaurantDatasetKey(restaurant.cuisine ?? '', restaurant.area ?? ''),
  ));
  const generated = sfAreas.flatMap((area, areaIndex) =>
    cuisineSeeds.map((seed, cuisineIndex) =>
      createGeneratedRestaurantRecord({
        area,
        areaIndex,
        seed,
        cuisineIndex,
      }),
    ),
  ).filter((restaurant) => !curatedKeys.has(restaurantDatasetKey(restaurant.cuisine ?? '', restaurant.area ?? '')));

  return [...curatedSfRestaurants, ...generated].slice(0, 500);
}

function createGeneratedRestaurantRecord({
  area,
  areaIndex,
  seed,
  cuisineIndex,
}: {
  area: SfAreaSeed;
  areaIndex: number;
  seed: CuisineSeed;
  cuisineIndex: number;
}): RestaurantDatasetSourceRecord {
  const concept = seed.concepts[(areaIndex + cuisineIndex) % seed.concepts.length];
  const name = `${area.namePrefix} ${concept}`;
  const priceLevel = seed.priceLevels[(areaIndex + cuisineIndex) % seed.priceLevels.length];
  const rating = Number((4.1 + ((areaIndex * 7 + cuisineIndex * 3) % 8) / 10).toFixed(1));
  const reservationPolicy = (areaIndex + cuisineIndex) % 3 === 0
    ? 'Reservations recommended'
    : (areaIndex + cuisineIndex) % 3 === 1
      ? 'Walk-ins and reservations accepted'
      : 'Limited reservations; walk-ins encouraged';

  return {
    id: slugifyRestaurantId(`${area.area}-${seed.cuisine}-${concept}`, `restaurant-${areaIndex}-${cuisineIndex}`),
    name,
    cuisine: seed.cuisine,
    area: area.area,
    availability: `Typical service: ${seed.businessHours}`,
    note: `${capitalizeSentence(seed.feature)}. Synthetic local API candidate for ${seed.cuisine.toLowerCase()} in ${area.area}.`,
    rating,
    priceLevel,
    address: `${100 + areaIndex * 20 + cuisineIndex} ${area.addressStem}`,
    businessHours: seed.businessHours,
    mealPeriods: [...seed.mealPeriods],
    reservationPolicy,
    serviceStyle: seed.serviceStyle,
  };
}

function restaurantDatasetKey(cuisine: string, area: string) {
  return `${cuisine.trim().toLowerCase()}|${area.trim().toLowerCase()}`;
}

function capitalizeSentence(value: string) {
  return value.length > 0 ? `${value[0]?.toUpperCase()}${value.slice(1)}` : value;
}

export function createRestaurantDatasetSourceResponse(city: string): RestaurantDatasetSourceResponse {
  const parsedCity = parseRestaurantDatasetCity(city);
  return {
    city: parsedCity,
    datasetId,
    version: datasetVersion,
    restaurants: sfRestaurants.map((restaurant) => ({ ...restaurant })),
  };
}

export async function loadRestaurantDataset({
  city,
  baseUrl,
  cuisineFallback,
  maxRestaurants = defaultMaxRestaurants,
  fetchImpl = fetch,
}: {
  city: string;
  baseUrl?: string;
  cuisineFallback?: string;
  maxRestaurants?: number;
  fetchImpl?: typeof fetch;
}): Promise<RestaurantDatasetResult> {
  const startedAt = performance.now();
  const source = baseUrl ? 'http' : 'local-source';
  const endpoint = createRestaurantDatasetEndpoint({ city, baseUrl });

  try {
    let sourcePayload: unknown;
    if (baseUrl) {
      const response = await fetchImpl(endpoint);
      if (!response.ok) {
        throw new Error(`Restaurant dataset API returned ${response.status}.`);
      }
      sourcePayload = await response.json();
    } else {
      sourcePayload = createRestaurantDatasetSourceResponse(city);
    }

    return {
      ...normalizeRestaurantDatasetPayload(sourcePayload, {
        city,
        endpoint,
        source,
        cuisineFallback,
        maxRestaurants,
      }),
      latencyMs: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    return {
      status: 'unavailable',
      city,
      endpoint,
      source,
      latencyMs: Math.round(performance.now() - startedAt),
      error: (error as Error).message,
      warnings: [`restaurant-dataset-unavailable: ${(error as Error).message}`],
    };
  }
}

export function normalizeRestaurantDatasetPayload(
  payload: unknown,
  {
    city,
    endpoint,
    source,
    cuisineFallback,
    maxRestaurants = defaultMaxRestaurants,
  }: {
    city: string;
    endpoint: string;
    source: RestaurantDatasetReady['source'];
    cuisineFallback?: string;
    maxRestaurants?: number;
  },
): Omit<RestaurantDatasetReady, 'latencyMs'> {
  const parsedCity = parseRestaurantDatasetCity(city);
  const record = readRecord(payload);
  const sourceRestaurants = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.restaurants)
      ? record.restaurants
      : [];
  const normalized = sourceRestaurants.flatMap((restaurant, index) =>
    normalizeRestaurantRecord(restaurant, {
      index,
      cuisineFallback,
    }),
  );
  const selected = selectRestaurantsForCuisine(normalized, cuisineFallback).slice(0, maxRestaurants);

  return {
    status: 'ready',
    city: parsedCity,
    datasetId: readString(record?.datasetId) ?? datasetId,
    version: readString(record?.version),
    endpoint,
    source,
    sourceRecordCount: normalized.length,
    recordCount: selected.length,
    restaurants: selected,
    warnings: normalized.length === 0 ? ['restaurant-dataset-empty: no valid restaurant records.'] : [],
  };
}

export function parseRestaurantDatasetCity(value: string): 'SF' {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'sf' || normalized === 'san-francisco' || normalized === 'san francisco') {
    return 'SF';
  }
  throw new Error('Unsupported restaurant dataset city. Only SF is available.');
}

function createRestaurantDatasetEndpoint({
  city,
  baseUrl,
}: {
  city: string;
  baseUrl?: string;
}) {
  if (!baseUrl) {
    return `/restaurants?city=${encodeURIComponent(city)}`;
  }

  const url = new URL('restaurants', `${baseUrl.replace(/\/+$/, '')}/`);
  url.searchParams.set('city', city);
  return url.toString();
}

function normalizeRestaurantRecord(
  value: unknown,
  {
    index,
    cuisineFallback,
  }: {
    index: number;
    cuisineFallback?: string;
  },
): RestaurantUiIntent['restaurants'] {
  const record = readRecord(value);
  const name = readString(record?.name);
  if (!record || !name) {
    return [];
  }

  const cuisine = readString(record.cuisine) ?? cuisineFallback ?? 'Restaurant';
  const area = readString(record.area) ?? readString(record.neighborhood) ?? 'San Francisco';
  const availability = readString(record.availability) ?? 'Availability not verified';
  const note = readString(record.note) ?? readString(record.description) ?? 'Local API restaurant candidate.';
  const id = slugifyRestaurantId(readString(record.id) ?? name, `restaurant-${index + 1}`);

  return [
    {
      id,
      name,
      cuisine,
      area,
      availability,
      note,
    },
  ];
}

function selectRestaurantsForCuisine(
  restaurants: RestaurantUiIntent['restaurants'],
  cuisineFallback?: string,
) {
  const cuisine = readString(cuisineFallback);
  if (!cuisine || cuisine.toLowerCase() === 'restaurant') {
    return restaurants;
  }

  const requested = cuisine.toLowerCase();
  const matches = restaurants.filter((restaurant) => {
    const candidate = restaurant.cuisine.toLowerCase();
    return candidate.includes(requested) || requested.includes(candidate);
  });

  return matches.length > 0 ? matches : restaurants;
}

function slugifyRestaurantId(value: string, fallback: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug.length > 0 ? slug : fallback;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
