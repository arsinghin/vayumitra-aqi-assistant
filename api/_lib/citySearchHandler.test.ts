import { describe, expect, it, vi } from 'vitest';
import { sanitizeCitySearchQuery, searchIndianCities } from './citySearchHandler';

describe('citySearchHandler', () => {
  it('sanitizes control characters and enforces query length cap', () => {
    expect(sanitizeCitySearchQuery('  Kochi\u0000\n  Kerala  ')).toBe('Kochi Kerala');
    expect(sanitizeCitySearchQuery('a'.repeat(100)).length).toBe(60);
  });

  it('returns empty array for queries shorter than 2 characters without network calls', async () => {
    const mockFetch = vi.fn();
    const results = await searchIndianCities('k', {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(results).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('filters to India-only cities, deduplicates entries, and validates coordinates', async () => {
    const mockFetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                id: 1273874,
                name: 'Kochi',
                latitude: 9.93123,
                longitude: 76.2673,
                country_code: 'IN',
                admin1: 'Kerala',
              },
              {
                id: 9999999,
                name: 'Kochi',
                latitude: 9.931,
                longitude: 76.267,
                country_code: 'IN',
                admin1: 'Kerala',
              },
              {
                id: 1859146,
                name: 'Kochi',
                latitude: 33.5597,
                longitude: 133.5311,
                country_code: 'JP',
                admin1: 'Kochi',
              },
              {
                id: 555,
                name: 'InvalidCity',
                latitude: 999,
                longitude: 76.2,
                country_code: 'IN',
                admin1: 'Kerala',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    const results = await searchIndianCities('Kochi', {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toEqual({
      id: 'in-1273874',
      name: 'Kochi',
      nameHi: 'Kochi',
      state: 'Kerala',
      latitude: 9.9312,
      longitude: 76.2673,
    });
  });
});
