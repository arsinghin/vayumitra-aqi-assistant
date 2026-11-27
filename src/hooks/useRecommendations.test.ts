import { describe, expect, it } from 'vitest';
import type { AirQualityData, UserProfile } from '../types/airQuality';
import {
  buildActiveContextKey,
  canGenerateGuidanceForCity,
} from './useRecommendations';

const BASE_PROFILE: UserProfile = {
  persona: 'parents_young_children',
  commuteMode: 'car',
  routineFocus: 'morning',
  hasAirPurifier: true,
  language: 'en',
};

function createSampleAqi(
  cityId: string,
  aqi: number,
  hasValidReading = true,
): AirQualityData {
  return {
    city: {
      id: cityId,
      name: cityId === 'delhi' ? 'Delhi' : 'Kochi',
      nameHi: cityId === 'delhi' ? 'दिल्ली' : 'कोच्चि',
      state: cityId === 'delhi' ? 'Delhi NCT' : 'Kerala',
      latitude: 28.6139,
      longitude: 77.209,
    },
    naqi: {
      aqi,
      category: aqi > 200 ? 'Poor' : 'Satisfactory',
      dominantPollutant: 'pm25',
      dominantLabel: hasValidReading ? 'PM2.5' : 'Unavailable',
      hasValidReading,
      subIndices: [],
    },
    readings: {
      pm25: hasValidReading ? 110 : null,
      pm10: hasValidReading ? 180 : null,
      no2: 40,
      o3: 30,
      co: 1.1,
    },
    hourlyForecast: [],
    source: 'Open-Meteo Air Quality',
    fetchedAtIso: '2026-11-27T10:00:00.000Z',
    measurementTimeIso: '2026-11-27T10:00:00.000Z',
    fromCache: false,
  };
}

describe('useRecommendations on-demand guards & context keys', () => {
  it('blocks action plan generation while loading, missing data, city mismatch, or offline sensors', () => {
    const delhiAqi = createSampleAqi('delhi', 245, true);
    const offlineAqi = createSampleAqi('delhi', 0, false);

    expect(canGenerateGuidanceForCity(null, 'delhi', false)).toBe(false);
    expect(canGenerateGuidanceForCity(delhiAqi, 'delhi', true)).toBe(false);
    expect(canGenerateGuidanceForCity(delhiAqi, 'kochi', false)).toBe(false);
    expect(canGenerateGuidanceForCity(offlineAqi, 'delhi', false)).toBe(false);
    expect(canGenerateGuidanceForCity(delhiAqi, 'delhi', false)).toBe(true);
  });

  it('produces a new context key whenever city, profile, or language changes so previous plans reset', () => {
    const delhiAqi = createSampleAqi('delhi', 245, true);
    const kochiAqi = createSampleAqi('kochi', 72, true);

    const baseKey = buildActiveContextKey('delhi', delhiAqi, BASE_PROFILE);
    const switchedCityBeforeLoad = buildActiveContextKey('kochi', delhiAqi, BASE_PROFILE);
    const switchedCityLoaded = buildActiveContextKey('kochi', kochiAqi, BASE_PROFILE);
    const switchedLanguage = buildActiveContextKey('delhi', delhiAqi, {
      ...BASE_PROFILE,
      language: 'hi',
    });
    const switchedPurifier = buildActiveContextKey('delhi', delhiAqi, {
      ...BASE_PROFILE,
      hasAirPurifier: false,
    });
    const switchedCommute = buildActiveContextKey('delhi', delhiAqi, {
      ...BASE_PROFILE,
      commuteMode: 'metro_transit',
    });

    expect(switchedCityBeforeLoad).not.toBe(baseKey);
    expect(switchedCityLoaded).not.toBe(baseKey);
    expect(switchedLanguage).not.toBe(baseKey);
    expect(switchedPurifier).not.toBe(baseKey);
    expect(switchedCommute).not.toBe(baseKey);
  });
});
