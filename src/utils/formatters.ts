import type { PollutantKey, UserProfile } from '../types/airQuality';

const IST_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_MAX_INPUT_LENGTH = 300;
export const AQI_CACHE_BUCKET_SIZE = 10;
const MIN_NAQI_BUCKET_SCORE = 0;
const MAX_NAQI_BUCKET_SCORE = 500;
const SMALL_CONCENTRATION_THRESHOLD = 10;

/**
 * Formats an ISO timestamp string or Date into a human-readable Indian Standard Time (IST) string.
 * Example: "24 Nov 2026, 10:36 AM IST"
 */
export function formatIstTimestamp(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return 'Unavailable (IST)';
  }

  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${formatted.replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM')} IST`;
}

/**
 * Formats an ISO timestamp into a compact IST hour label (e.g., "06 AM", "04 PM").
 */
export function formatIstHour(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '--';
  }
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    hour12: true,
  }).format(date);

  return formatted.replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM');
}

/**
 * Formats a pollutant concentration with appropriate precision.
 */
export function formatPollutantValue(
  pollutant: PollutantKey,
  value: number | null,
): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  if (pollutant === 'co') {
    return value.toFixed(2);
  }
  return value < SMALL_CONCENTRATION_THRESHOLD
    ? value.toFixed(1)
    : Math.round(value).toString();
}

/**
 * Sanitizes user text inputs before sending to backend/AI:
 * - Strips ASCII control characters and XML/HTML angle-bracket delimiters (<, >)
 * - Collapses excessive whitespace
 * - Enforces a strict maximum character length
 */
export function sanitizeUserInput(
  raw: string,
  maxLength = DEFAULT_MAX_INPUT_LENGTH,
): string {
  const withoutControl = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '');
  const normalized = withoutControl.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLength);
}

/**
 * Builds a deterministic hash key for user profile attributes to deduplicate
 * identical AI recommendation requests.
 */
export function buildProfileHash(profile: UserProfile): string {
  return [
    profile.persona,
    profile.commuteMode,
    profile.routineFocus,
    profile.hasAirPurifier ? 'purifier_yes' : 'purifier_no',
  ].join('|');
}

/**
 * Computes the 10-point NAQI bucket label for stable cache deduplication.
 */
export function getAqiCacheBucket(aqiScore?: number): number | 'any' {
  if (typeof aqiScore !== 'number' || !Number.isFinite(aqiScore)) {
    return 'any';
  }
  const clamped = Math.max(
    MIN_NAQI_BUCKET_SCORE,
    Math.min(MAX_NAQI_BUCKET_SCORE, aqiScore),
  );
  return Math.floor(clamped / AQI_CACHE_BUCKET_SIZE) * AQI_CACHE_BUCKET_SIZE;
}

/**
 * Builds the recommendation cache key:
 * city + AQI_category + 10-point AQI bucket + persona_hash + language.
 */
export function buildRecommendationCacheKey(
  cityId: string,
  aqiCategory: string,
  profile: UserProfile,
  aqiScore?: number,
): string {
  const aqiBucket = getAqiCacheBucket(aqiScore);
  return `${cityId}::${aqiCategory}::b${aqiBucket}::${buildProfileHash(profile)}::${profile.language}`;
}
