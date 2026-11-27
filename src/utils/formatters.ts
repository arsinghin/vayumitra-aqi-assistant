import type { PollutantKey, UserProfile } from '../types/airQuality';

const IST_TIMEZONE = 'Asia/Kolkata';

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
  return value < 10 ? value.toFixed(1) : Math.round(value).toString();
}

/**
 * Sanitizes user text inputs before sending to backend/Gemini:
 * - Strips ASCII control characters
 * - Collapses excessive whitespace
 * - Enforces a strict maximum character length
 */
export function sanitizeUserInput(raw: string, maxLength = 300): string {
  const withoutControl = raw.replace(/[\u0000-\u001F\u007F]/g, ' ');
  const normalized = withoutControl.replace(/\s+/g, ' ').trim();
  return normalized.slice(0, maxLength);
}

/**
 * Builds a deterministic hash key for user profile attributes to deduplicate
 * identical Gemini recommendation requests.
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
 * Builds the recommendation cache key:
 * city + AQI_category + 10-point AQI bucket + persona_hash + language.
 */
export function buildRecommendationCacheKey(
  cityId: string,
  aqiCategory: string,
  profile: UserProfile,
  aqiScore?: number,
): string {
  const aqiBucket =
    typeof aqiScore === 'number' && Number.isFinite(aqiScore)
      ? Math.floor(Math.max(0, Math.min(500, aqiScore)) / 10) * 10
      : 'any';
  return `${cityId}::${aqiCategory}::b${aqiBucket}::${buildProfileHash(profile)}::${profile.language}`;
}
