import { describe, expect, it } from 'vitest';
import { INDIAN_CITIES } from '../data/indianCities';
import { mergeCitySuggestions } from './useCitySearch';
import type { IndianCity } from '../types/airQuality';

describe('useCitySearch mergeCitySuggestions', () => {
  it('merges local and remote Indian cities without duplicating city/state pairs', () => {
    const remote: IndianCity[] = [
      {
        id: 'in-1273294',
        name: 'Delhi',
        nameHi: 'Delhi',
        state: 'Delhi NCT',
        latitude: 28.6139,
        longitude: 77.209,
      },
      {
        id: 'in-1273874',
        name: 'Kochi',
        nameHi: 'Kochi',
        state: 'Kerala',
        latitude: 9.9312,
        longitude: 76.2673,
      },
    ];

    const results = mergeCitySuggestions(INDIAN_CITIES, remote, 'kochi');
    expect(results).toHaveLength(2);
    expect(results.map((c) => c.name)).toEqual(['Delhi', 'Kochi']);

    const dedupedDelhi = mergeCitySuggestions(INDIAN_CITIES, remote, 'delhi');
    expect(dedupedDelhi.filter((c) => c.name === 'Delhi')).toHaveLength(1);
    expect(dedupedDelhi[0].id).toBe('delhi');
  });

  it('matches Hindi city names and state names and caps suggestions at 10 entries', () => {
    const hindiMatches = mergeCitySuggestions(INDIAN_CITIES, [], 'दिल्ली');
    expect(hindiMatches).toHaveLength(1);
    expect(hindiMatches[0].id).toBe('delhi');

    const stateMatches = mergeCitySuggestions(INDIAN_CITIES, [], 'maharashtra');
    expect(stateMatches.map((c) => c.id)).toEqual(['mumbai', 'pune']);

    const capped = mergeCitySuggestions(INDIAN_CITIES, [], '');
    expect(capped).toHaveLength(10);
  });
});
