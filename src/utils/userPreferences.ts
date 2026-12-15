import type { IndianCity, UserProfile } from '../types/airQuality';
import { EVALUATOR_PRESETS } from '../data/indianCities';
import { sanitizeUserInput } from './formatters';
import {
  ALLOWED_COMMUTES,
  ALLOWED_LANGUAGES,
  ALLOWED_PERSONAS,
  ALLOWED_ROUTINES,
  isAllowedValue,
  isRecord,
} from '../../shared/primitives';

export const USER_PREFERENCES_STORAGE_KEY = 'vayumitra.preferences.v1';
const STORAGE_SCHEMA_VERSION = 1;
const MAX_ID_LEN = 80;
const MAX_LABEL_LEN = 80;
const MIN_LAT = -90;
const MAX_LAT = 90;
const MIN_LON = -180;
const MAX_LON = 180;

const VALID_PRESET_IDS: ReadonlySet<string> = new Set<string>(
  EVALUATOR_PRESETS.map((preset) => preset.id),
);

export interface StoredUserPreferences {
  version: 1;
  city: IndianCity;
  profile: UserProfile;
  activePresetId: string | null;
}

function parseStoredCity(raw: unknown): IndianCity | null {
  if (!isRecord(raw)) {
    return null;
  }
  const id = typeof raw.id === 'string' ? sanitizeUserInput(raw.id, MAX_ID_LEN) : '';
  const name =
    typeof raw.name === 'string' ? sanitizeUserInput(raw.name, MAX_LABEL_LEN) : '';
  const nameHi =
    typeof raw.nameHi === 'string' ? sanitizeUserInput(raw.nameHi, MAX_LABEL_LEN) : '';
  const state =
    typeof raw.state === 'string' ? sanitizeUserInput(raw.state, MAX_LABEL_LEN) : '';
  const latitude = raw.latitude;
  const longitude = raw.longitude;

  if (!id || !name || !state) {
    return null;
  }
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < MIN_LAT ||
    latitude > MAX_LAT ||
    longitude < MIN_LON ||
    longitude > MAX_LON
  ) {
    return null;
  }

  return {
    id,
    name,
    nameHi: nameHi || name,
    state,
    latitude,
    longitude,
  };
}

function parseStoredProfile(raw: unknown): UserProfile | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { persona, commuteMode, routineFocus, hasAirPurifier, language } = raw;

  if (
    !isAllowedValue(ALLOWED_PERSONAS, persona) ||
    !isAllowedValue(ALLOWED_COMMUTES, commuteMode) ||
    !isAllowedValue(ALLOWED_ROUTINES, routineFocus) ||
    typeof hasAirPurifier !== 'boolean' ||
    !isAllowedValue(ALLOWED_LANGUAGES, language)
  ) {
    return null;
  }

  return {
    persona,
    commuteMode,
    routineFocus,
    hasAirPurifier,
    language,
  };
}

function parsePreferencesPayload(parsed: unknown): StoredUserPreferences | null {
  if (!isRecord(parsed) || parsed.version !== STORAGE_SCHEMA_VERSION) {
    return null;
  }

  const city = parseStoredCity(parsed.city);
  const profile = parseStoredProfile(parsed.profile);
  if (!city || !profile) {
    return null;
  }

  const rawPresetId = parsed.activePresetId;
  const activePresetId =
    typeof rawPresetId === 'string' && VALID_PRESET_IDS.has(rawPresetId)
      ? rawPresetId
      : null;

  return {
    version: STORAGE_SCHEMA_VERSION,
    city,
    profile,
    activePresetId,
  };
}

/**
 * Safely reads and validates non-sensitive user preferences (city, profile, language)
 * from localStorage, returning null if unavailable or corrupted.
 */
export function loadUserPreferences(storage?: Storage): StoredUserPreferences | null {
  try {
    const target =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) {
      return null;
    }
    const raw = target.getItem(USER_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return parsePreferencesPayload(parsed);
  } catch {
    return null;
  }
}

/**
 * Safely persists non-sensitive user preferences (city, household profile, language)
 * to localStorage without ever throwing in restricted browsing contexts.
 */
export function saveUserPreferences(
  city: IndianCity,
  profile: UserProfile,
  activePresetId: string | null,
  storage?: Storage,
): void {
  try {
    const target =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!target) {
      return;
    }
    const payload: StoredUserPreferences = {
      version: STORAGE_SCHEMA_VERSION,
      city,
      profile,
      activePresetId:
        activePresetId && VALID_PRESET_IDS.has(activePresetId) ? activePresetId : null,
    };
    target.setItem(USER_PREFERENCES_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode security errors gracefully.
  }
}

/**
 * Removes saved user preferences from localStorage.
 */
export function clearUserPreferences(storage?: Storage): void {
  try {
    const target =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    target?.removeItem(USER_PREFERENCES_STORAGE_KEY);
  } catch {
    // Ignore storage access errors gracefully.
  }
}
