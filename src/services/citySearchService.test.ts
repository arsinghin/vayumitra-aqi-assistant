import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCitySearchCache, searchIndianCitiesLive } from './citySearchService';
import { INDIAN_CITIES, resolveCityFromCoords } from '../data/indianCities';

describe('citySearchService & indianCities helpers', () => {
  afterEach(() => {
    clearCitySearchCache();
  });

  it('returns empty array for short queries without dispatching network calls', async () => {
    const fetchMock = vi.fn();
    const results = await searchIndianCitiesLive('a', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(results).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches, validates, filters malformed records, and caches pan-India search results', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          cities: [
            {
              id: 'jaipur-in',
              name: 'Jaipur',
              nameHi: 'जयपुर',
              state: 'Rajasthan',
              latitude: 26.9124,
              longitude: 75.7873,
            },
            { id: 'bad-row', name: 'Broken', latitude: 'NaN' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const first = await searchIndianCitiesLive('  Jaipur  ', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const second = await searchIndianCitiesLive('jaipur', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(first).toHaveLength(1);
    expect(first[0]?.name).toBe('Jaipur');
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('resolves nearby coordinates to a pre-listed metro and far coordinates to a GPS city', () => {
    const nearDelhi = resolveCityFromCoords(28.62, 77.21);
    expect(nearDelhi.id).toBe('delhi');
    expect(INDIAN_CITIES.some((c) => c.id === nearDelhi.id)).toBe(true);

    const remoteTown = resolveCityFromCoords(31.1, 77.17);
    expect(remoteTown.id).toBe('geo-31.10-77.17');
    expect(remoteTown.state).toBe('India (GPS)');
    expect(remoteTown.name).toContain('31.10');
  });
});
