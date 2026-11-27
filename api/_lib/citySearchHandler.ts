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

interface OpenMeteoGeocodingEntry {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  country_code?: string;
  admin1?: string;
  admin2?: string;
}

interface OpenMeteoGeocodingResponse {
  results?: OpenMeteoGeocodingEntry[];
}

export interface CitySearchOptions {
  fetchImpl?: typeof fetch;
}

const GEOCODING_API_URL = 'https://geocoding-api.open-meteo.com/v1/search';

export function sanitizeCitySearchQuery(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function sanitizeDisplayField(raw: string | undefined, maxLen: number): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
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
  if (query.length < 2) {
    return [];
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const params = new URLSearchParams({
    name: query,
    count: '12',
    language: 'en',
    format: 'json',
    countryCode: 'IN',
  });

  const response = await fetchImpl(`${GEOCODING_API_URL}?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`Indian city lookup service returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoGeocodingResponse;
  const rawResults = Array.isArray(payload.results) ? payload.results : [];

  const seenKeys = new Set<string>();
  const cities: ServerIndianCity[] = [];

  for (const item of rawResults) {
    if (item.country_code?.toUpperCase() !== 'IN') continue;

    const lat = item.latitude;
    const lon = item.longitude;
    if (
      typeof lat !== 'number' ||
      typeof lon !== 'number' ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      continue;
    }

    const name = sanitizeDisplayField(item.name, 80);
    if (name.length < 2) continue;

    const state =
      sanitizeDisplayField(item.admin1, 60) ||
      sanitizeDisplayField(item.admin2, 60) ||
      'India';

    const dedupeKey = `${name.toLowerCase()}|${state.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const stableId =
      typeof item.id === 'number' && Number.isInteger(item.id)
        ? `in-${item.id}`
        : `in-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${lat.toFixed(2)}`;

    cities.push({
      id: stableId,
      name,
      nameHi: name,
      state,
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lon.toFixed(4)),
    });

    if (cities.length >= 8) break;
  }

  return cities;
}
