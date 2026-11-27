import type { IndianCity } from '../types/airQuality';
import { sanitizeUserInput } from '../utils/formatters';
import { fetchSafeJson } from '../utils/safeFetchJson';

const MAX_SEARCH_CACHE_ENTRIES = 50;
const citySearchCache = new Map<string, IndianCity[]>();

export function clearCitySearchCache(): void {
  citySearchCache.clear();
}

function setBoundedCitySearchCache(key: string, results: IndianCity[]): void {
  if (
    !citySearchCache.has(key) &&
    citySearchCache.size >= MAX_SEARCH_CACHE_ENTRIES
  ) {
    const oldestKey = citySearchCache.keys().next().value;
    if (oldestKey !== undefined) {
      citySearchCache.delete(oldestKey);
    }
  }
  citySearchCache.set(key, results);
}

export interface SearchCitiesOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * Searches all Indian cities and towns through VayuMitra's server-side /api/cities
 * endpoint (same-origin, zero browser API keys, bounded in-memory cache).
 */
export async function searchIndianCitiesLive(
  rawQuery: string,
  options: SearchCitiesOptions = {},
): Promise<IndianCity[]> {
  const { signal, fetchImpl = fetch } = options;
  const query = sanitizeUserInput(rawQuery, 60);

  if (query.length < 2) {
    return [];
  }

  const cacheKey = query.toLowerCase();
  const cached = citySearchCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const params = new URLSearchParams({ q: query });
  const payload = await fetchSafeJson<{ cities?: IndianCity[] }>(
    `/api/cities?${params.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'City search',
    },
  );

  const results = Array.isArray(payload?.cities) ? payload.cities : [];
  setBoundedCitySearchCache(cacheKey, results);
  return results;
}
