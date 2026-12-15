// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AirQualityData, UserProfile } from '../types/airQuality';
import { clearRecommendationCache } from '../services/geminiService';
import {
  buildActiveContextKey,
  canGenerateGuidanceForCity,
  useRecommendations,
} from './useRecommendations';

const BASE_PROFILE: UserProfile = {
  persona: 'parents_young_children',
  commuteMode: 'car',
  routineFocus: 'morning',
  hasAirPurifier: true,
  language: 'en',
};

const VALID_GUIDANCE_RESPONSE = {
  executiveSummary: 'Keep morning play indoors while PM2.5 remains high.',
  healthAlertNote: 'Wear an N95 mask on arterial roads.',
  routinePlan: [
    {
      period: 'Morning',
      timeWindow: '6:00 AM – 10:00 AM',
      riskLevel: 'high_risk',
      riskLabel: 'High Risk',
      headline: 'Skip outdoor morning play',
      outdoorGuidance: 'Stay indoors during inversion peak.',
      commuteAction: 'Use recirculated cabin air.',
      tripChainingTip: 'Combine school drop-off with errands.',
      whyItMatters: 'PM2.5 spikes near rush-hour corridors.',
      estimatedImpact: '~35% lower exposure',
    },
  ],
  indoorHacks: [],
  sustainableAlternatives: [],
  communityBulletin: {
    title: 'RWA Advisory',
    safeWindowSummary: '2 PM – 4 PM IST',
    advisorySummary: 'Reduce open dust.',
    communityActions: [],
    shareText: 'RWA Advisory',
  },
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

describe('useRecommendations on-demand guards, context keys & hook lifecycle', () => {
  afterEach(() => {
    clearRecommendationCache();
    vi.restoreAllMocks();
  });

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

  it('generates a plan on demand, serves cached plans on repeat generatePlan, forces refresh on regenerate, and handles Q&A', async () => {
    const delhiAqi = createSampleAqi('delhi', 245, true);
    let recCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/recommendations')) {
        recCalls += 1;
        return new Response(JSON.stringify({ guidance: VALID_GUIDANCE_RESPONSE }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/ask')) {
        return new Response(
          JSON.stringify({ answer: 'Avoid outdoor play until 2 PM IST.' }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
    });

    const { result } = renderHook(() =>
      useRecommendations('delhi', delhiAqi, false, BASE_PROFILE),
    );

    expect(result.current.guidance).toBeNull();
    expect(result.current.canGenerate).toBe(true);

    act(() => {
      result.current.generatePlan();
    });

    await waitFor(() => {
      expect(result.current.guidance?.executiveSummary).toContain('Keep morning play');
    });
    expect(recCalls).toBe(1);

    // Repeat generatePlan hits cache without an extra network call
    act(() => {
      result.current.generatePlan();
    });
    expect(recCalls).toBe(1);
    expect(result.current.guidance?.fromCache).toBe(true);

    // regenerate bypasses cache
    act(() => {
      result.current.regenerate();
    });
    await waitFor(() => {
      expect(recCalls).toBe(2);
    });

    // Short question sets validation error without calling /api/ask
    await act(async () => {
      await result.current.askQuestion('hi');
    });
    expect(result.current.askError).toMatch(/at least 3 characters/i);

    // Valid follow-up appends user + assistant messages with unique IDs
    await act(async () => {
      await result.current.askQuestion('Can kids play cricket at 5 PM?');
    });
    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[0]?.id).not.toBe(result.current.messages[1]?.id);
    expect(result.current.messages[1]?.text).toContain('Avoid outdoor play');

    act(() => {
      result.current.clearConversation();
    });
    expect(result.current.messages).toHaveLength(0);
  });

  it('surfaces backend error cleanly when recommendation or follow-up request fails', async () => {
    const delhiAqi = createSampleAqi('delhi', 245, true);
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ error: 'Provider temporarily overloaded' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    const { result } = renderHook(() =>
      useRecommendations('delhi', delhiAqi, false, BASE_PROFILE),
    );

    act(() => {
      result.current.generatePlan();
    });
    await waitFor(() => {
      expect(result.current.error).toContain('Provider temporarily overloaded');
    });

    await act(async () => {
      await result.current.askQuestion('Is evening walk safe?');
    });
    expect(result.current.askError).toContain('Provider temporarily overloaded');
  });
});
