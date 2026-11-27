/**
 * Server-side pan-India city search powered by Open-Meteo's zero-key Geocoding API.
 *
 * Security boundary:
 * - Sanitizes and length-bounds the query string (2..60 chars).
 * - Calls only the hardcoded HTTPS Open-Meteo Geocoding origin filtered strictly to India (IN).
 * - Validates returned coordinates before passing cities to the client.
 */

export interface ServerIndianCity {
  id: string;
  name: string;
  nameHi: string;
  state: string;
  latitude: number;
  longitude: number;
}

export interface CitySearchOptions {
  fetchImpl?: typeof fetch;
}

const GEOCODING_API_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const GEOCODING_TIMEOUT_MS = 6_000;
const GEOCODING_FETCH_COUNT = '12';
const MAX_CITY_RESULTS = 8;
const MAX_QUERY_LEN = 60;
const MIN_QUERY_LEN = 2;
const MAX_CITY_NAME_LEN = 80;
const MAX_STATE_NAME_LEN = 60;
const MIN_LAT = -90;
const MAX_LAT = 90;
const MIN_LON = -180;
const MAX_LON = 180;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeDisplayField(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeCitySearchQuery(raw: string | undefined): string {
  return sanitizeDisplayField(raw, MAX_QUERY_LEN);
}

function parseIndianGeocodingItem(
  item: unknown,
  seenKeys: Set<string>,
): ServerIndianCity | null {
  if (!isRecord(item)) return null;
  if (typeof item.country_code !== 'string' || item.country_code.toUpperCase() !== 'IN') {
    return null;
  }

  const lat = item.latitude;
  const lon = item.longitude;
  if (
    typeof lat !== 'number' ||
    typeof lon !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < MIN_LAT ||
    lat > MAX_LAT ||
    lon < MIN_LON ||
    lon > MAX_LON
  ) {
    return null;
  }

  const name = sanitizeDisplayField(item.name, MAX_CITY_NAME_LEN);
  if (name.length < MIN_QUERY_LEN) return null;

  const state =
    sanitizeDisplayField(item.admin1, MAX_STATE_NAME_LEN) ||
    sanitizeDisplayField(item.admin2, MAX_STATE_NAME_LEN) ||
    'India';

  const dedupeKey = `${name.toLowerCase()}|${state.toLowerCase()}`;
  if (seenKeys.has(dedupeKey)) return null;
  seenKeys.add(dedupeKey);

  const stableId =
    typeof item.id === 'number' && Number.isInteger(item.id)
      ? `in-${item.id}`
      : `in-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${lat.toFixed(2)}`;

  return {
    id: stableId,
    name,
    nameHi: name,
    state,
    latitude: Number(lat.toFixed(4)),
    longitude: Number(lon.toFixed(4)),
  };
}

/**
 * Searches Indian cities and towns matching a query string via Open-Meteo Geocoding.
 * Returns up to 8 deduplicated Indian locations with validated coordinates.
 */
export async function searchIndianCities(
  rawQuery: string,
  options: CitySearchOptions = {},
): Promise<ServerIndianCity[]> {
  const query = sanitizeCitySearchQuery(rawQuery);
  if (query.length < MIN_QUERY_LEN) {
    return [];
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const params = new URLSearchParams({
    name: query,
    count: GEOCODING_FETCH_COUNT,
    language: 'en',
    format: 'json',
    countryCode: 'IN',
  });

  const response = await fetchImpl(`${GEOCODING_API_URL}?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(GEOCODING_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Indian city lookup service returned HTTP ${response.status}`);
  }

  const rawPayload: unknown = await response.json();
  const rawResults =
    isRecord(rawPayload) && Array.isArray(rawPayload.results)
      ? rawPayload.results
      : [];

  const seenKeys = new Set<string>();
  const cities: ServerIndianCity[] = [];

  for (const item of rawResults) {
    const parsed = parseIndianGeocodingItem(item, seenKeys);
    if (!parsed) continue;
    cities.push(parsed);
    if (cities.length >= MAX_CITY_RESULTS) break;
  }

  return cities;
}
