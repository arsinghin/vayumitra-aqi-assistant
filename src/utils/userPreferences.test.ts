// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { IndianCity, UserProfile } from '../types/airQuality';
import { EVALUATOR_PRESETS } from '../data/indianCities';
import {
  clearUserPreferences,
  loadUserPreferences,
  saveUserPreferences,
  USER_PREFERENCES_STORAGE_KEY,
} from './userPreferences';

const KOCHI_CITY: IndianCity = {
  id: 'in-kochi',
  name: 'Kochi',
  nameHi: 'कोच्चि',
  state: 'Kerala',
  latitude: 9.9312,
  longitude: 76.2673,
};

const SAMPLE_PROFILE: UserProfile = {
  persona: 'senior_citizens',
  commuteMode: 'metro_transit',
  routineFocus: 'evening',
  hasAirPurifier: false,
  language: 'hi',
};

describe('userPreferences storage utility', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('saves and restores valid city, profile, language, and preset ID', () => {
    const presetId = EVALUATOR_PRESETS[0].id;
    saveUserPreferences(KOCHI_CITY, SAMPLE_PROFILE, presetId);
    const loaded = loadUserPreferences();

    expect(loaded).toEqual({
      version: 1,
      city: KOCHI_CITY,
      profile: SAMPLE_PROFILE,
      activePresetId: presetId,
    });

    clearUserPreferences();
    expect(loadUserPreferences()).toBeNull();
  });

  it('rejects malformed JSON, out-of-bounds coordinates, and unknown profile enums', () => {
    window.localStorage.setItem(USER_PREFERENCES_STORAGE_KEY, '{broken-json');
    expect(loadUserPreferences()).toBeNull();

    window.localStorage.setItem(
      USER_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        city: { ...KOCHI_CITY, latitude: 120 },
        profile: SAMPLE_PROFILE,
        activePresetId: null,
      }),
    );
    expect(loadUserPreferences()).toBeNull();

    window.localStorage.setItem(
      USER_PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        city: KOCHI_CITY,
        profile: { ...SAMPLE_PROFILE, persona: 'unknown_role' },
        activePresetId: null,
      }),
    );
    expect(loadUserPreferences()).toBeNull();
  });

  it('sanitizes unknown preset IDs to null and degrades silently when storage throws', () => {
    saveUserPreferences(KOCHI_CITY, SAMPLE_PROFILE, 'non-existent-preset');
    expect(loadUserPreferences()?.activePresetId).toBeNull();

    const failingStorage = {
      getItem: () => {
        throw new Error('Blocked');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {
        throw new Error('Blocked');
      },
    } as unknown as Storage;

    expect(() =>
      saveUserPreferences(KOCHI_CITY, SAMPLE_PROFILE, null, failingStorage),
    ).not.toThrow();
    expect(loadUserPreferences(failingStorage)).toBeNull();
  });
});
