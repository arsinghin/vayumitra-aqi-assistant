import type { IndianCity } from '../types/airQuality';
import { sanitizeUserInput } from '../utils/formatters';
import { fetchSafeJson } from '../utils/safeFetchJson';

const MAX_SEARCH_CACHE_ENTRIES = 50;
const MAX_SEARCH_QUERY_LEN = 60;
const MIN_SEARCH_QUERY_LEN = 2;
const API_CITIES_PATH = '/api/cities';

const citySearchCache = new Map<string, IndianCity[]>();

export function clearCitySearchCache(): void {
  citySearchCache.clear();
}

function getCachedCitySearch(key: string): IndianCity[] | null {
  const cached = citySearchCache.get(key);
  if (!cached) {
    return null;
  }
  citySearchCache.delete(key);
  citySearchCache.set(key, cached);
  return cached;
}

function setBoundedCitySearchCache(key: string, results: IndianCity[]): void {
  if (citySearchCache.has(key)) {
    citySearchCache.delete(key);
  } else if (citySearchCache.size >= MAX_SEARCH_CACHE_ENTRIES) {
    const oldestKey = citySearchCache.keys().next().value;
    if (oldestKey !== undefined) {
      citySearchCache.delete(oldestKey);
    }
  }
  citySearchCache.set(key, results);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndianCity(value: unknown): value is IndianCity {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.nameHi === 'string' &&
    typeof value.state === 'string' &&
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude)
  );
}

function validateCitySearchResponse(parsed: unknown): IndianCity[] {
  if (!isRecord(parsed) || !Array.isArray(parsed.cities)) {
    return [];
  }
  return parsed.cities.filter(isIndianCity);
}

export interface SearchCitiesOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * Searches all Indian cities and towns through VayuMitra's server-side /api/cities
 * endpoint (same-origin, zero browser API keys, bounded LRU in-memory cache).
 */
export async function searchIndianCitiesLive(
  rawQuery: string,
  options: SearchCitiesOptions = {},
): Promise<IndianCity[]> {
  const { signal, fetchImpl = fetch } = options;
  const query = sanitizeUserInput(rawQuery, MAX_SEARCH_QUERY_LEN);

  if (query.length < MIN_SEARCH_QUERY_LEN) {
    return [];
  }

  const cacheKey = query.toLowerCase();
  const cached = getCachedCitySearch(cacheKey);
  if (cached) {
    return cached;
  }

  const params = new URLSearchParams({ q: query });
  const results = await fetchSafeJson<IndianCity[]>(
    `${API_CITIES_PATH}?${params.toString()}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'City search',
      validate: validateCitySearchResponse,
    },
  );

  setBoundedCitySearchCache(cacheKey, results);
  return results;
}
