import type {
  AirQualityData,
  AirQualityGuidance,
  CommunityBulletin,
  IndoorHack,
  RiskLevel,
  RoutineWindowGuidance,
  SustainableAlternative,
  UserProfile,
} from '../types/airQuality';
import {
  buildRecommendationCacheKey,
  DEFAULT_MAX_INPUT_LENGTH,
  formatIstTimestamp,
  sanitizeUserInput,
} from '../utils/formatters';
import { fetchSafeJson, ServiceError } from '../utils/safeFetchJson';

export const RECOMMENDATION_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 50;
const MAX_CITY_NAME_LEN = 80;
const MAX_STATE_NAME_LEN = 60;
const HOURLY_CONTEXT_LIMIT = 12;
const MIN_QUESTION_LEN = 3;
const MAX_ROUTINE_ITEMS = 3;
const MAX_INDOOR_HACKS = 5;
const MAX_SUSTAINABLE_ALTS = 4;
const API_RECOMMENDATIONS_PATH = '/api/recommendations';
const API_ASK_PATH = '/api/ask';

interface RecommendationCacheEntry {
  data: AirQualityGuidance;
  expiresAt: number;
}

const recommendationCache = new Map<string, RecommendationCacheEntry>();

export function clearRecommendationCache(): void {
  recommendationCache.clear();
}

function getFreshRecommendationCache(
  key: string,
  now: number,
): AirQualityGuidance | null {
  const hit = recommendationCache.get(key);
  if (!hit) {
    return null;
  }
  if (hit.expiresAt <= now) {
    recommendationCache.delete(key);
    return null;
  }
  // Refresh LRU recency on hit
  recommendationCache.delete(key);
  recommendationCache.set(key, hit);
  return { ...hit.data, fromCache: true };
}

function setBoundedRecommendationCache(
  key: string,
  value: AirQualityGuidance,
  now = Date.now(),
): void {
  if (recommendationCache.has(key)) {
    recommendationCache.delete(key);
  } else if (recommendationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = recommendationCache.keys().next().value;
    if (oldestKey !== undefined) {
      recommendationCache.delete(oldestKey);
    }
  }
  recommendationCache.set(key, {
    data: value,
    expiresAt: now + RECOMMENDATION_CACHE_TTL_MS,
  });
}

export function getCachedRecommendation(
  aqiData: AirQualityData,
  profile: UserProfile,
  now = Date.now(),
): AirQualityGuidance | null {
  const key = buildRecommendationCacheKey(
    aqiData.city.id,
    aqiData.naqi.category,
    profile,
    aqiData.naqi.aqi,
  );
  return getFreshRecommendationCache(key, now);
}

export interface StructuredAiContextPayload {
  city: {
    name: string;
    state: string;
  };
  readings: {
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    co: number | null;
    o3: number | null;
  };
  naqi: {
    aqi: number;
    category: AirQualityData['naqi']['category'];
    dominantLabel: string;
  };
  source: string;
  measurementTimeIst: string;
  hourlyForecast: Array<{
    hourLabelIst: string;
    aqi: number;
    category: AirQualityData['naqi']['category'];
  }>;
}

/**
 * Builds the strictly structured telemetry payload sent to the server.
 * All AI prompt construction happens exclusively on the backend.
 */
export function buildStructuredContextPayload(
  aqiData: AirQualityData,
): StructuredAiContextPayload {
  return {
    city: {
      name: sanitizeUserInput(aqiData.city.name, MAX_CITY_NAME_LEN),
      state: sanitizeUserInput(aqiData.city.state, MAX_STATE_NAME_LEN),
    },
    readings: {
      pm25: aqiData.readings.pm25,
      pm10: aqiData.readings.pm10,
      no2: aqiData.readings.no2,
      co: aqiData.readings.co,
      o3: aqiData.readings.o3,
    },
    naqi: {
      aqi: aqiData.naqi.aqi,
      category: aqiData.naqi.category,
      dominantLabel: aqiData.naqi.dominantLabel,
    },
    source: aqiData.source,
    measurementTimeIst: formatIstTimestamp(aqiData.measurementTimeIso),
    hourlyForecast: aqiData.hourlyForecast.slice(0, HOURLY_CONTEXT_LIMIT).map((pt) => ({
      hourLabelIst: pt.hourLabelIst,
      aqi: pt.aqi,
      category: pt.category,
    })),
  };
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function readString(
  obj: Record<string, unknown>,
  key: string,
  fallback = '',
): string {
  const value = obj[key];
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : fallback;
}

function normalizeRiskLevel(val: unknown): RiskLevel {
  if (val === 'safe' || val === 'caution' || val === 'high_risk') {
    return val;
  }
  return 'caution';
}

function normalizePeriod(
  val: unknown,
  index: number,
): 'Morning' | 'Afternoon' | 'Evening' {
  if (val === 'Morning' || val === 'Afternoon' || val === 'Evening') {
    return val;
  }
  const fallbackOrder: ReadonlyArray<'Morning' | 'Afternoon' | 'Evening'> = [
    'Morning',
    'Afternoon',
    'Evening',
  ];
  return fallbackOrder[index % fallbackOrder.length];
}

function parseRoutinePlan(raw: unknown): RoutineWindowGuidance[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .filter(isRecord)
    .slice(0, MAX_ROUTINE_ITEMS)
    .map((item, idx) => ({
      period: normalizePeriod(item.period, idx),
      timeWindow: readString(item, 'timeWindow', 'Flexible IST window'),
      riskLevel: normalizeRiskLevel(item.riskLevel),
      riskLabel: readString(item, 'riskLabel', 'Moderate Caution'),
      headline: readString(item, 'headline', 'Adjust outdoor exposure'),
      outdoorGuidance: readString(item, 'outdoorGuidance', ''),
      commuteAction: readString(item, 'commuteAction', ''),
      tripChainingTip: readString(item, 'tripChainingTip', ''),
      whyItMatters: readString(item, 'whyItMatters', ''),
      estimatedImpact: readString(item, 'estimatedImpact', ''),
    }));
}

function parseIndoorHacks(raw: unknown): IndoorHack[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .filter(isRecord)
    .slice(0, MAX_INDOOR_HACKS)
    .map((item) => ({
      title: readString(item, 'title', 'Indoor Air Protection'),
      action: readString(item, 'action', ''),
      timing: readString(item, 'timing', 'Daily'),
      whyItMatters: readString(item, 'whyItMatters', ''),
      estimatedImpact: readString(item, 'estimatedImpact', ''),
    }));
}

function parseSustainableAlternatives(raw: unknown): SustainableAlternative[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .filter(isRecord)
    .slice(0, MAX_SUSTAINABLE_ALTS)
    .map((item) => ({
      currentHabit: readString(item, 'currentHabit', ''),
      cleanerSwap: readString(item, 'cleanerSwap', ''),
      whyItMatters: readString(item, 'whyItMatters', ''),
      estimatedImpact: readString(item, 'estimatedImpact', ''),
    }));
}

function parseCommunityBulletin(
  raw: unknown,
  executiveSummary: string,
): CommunityBulletin {
  const obj = isRecord(raw) ? raw : {};
  const title = readString(obj, 'title', 'Neighborhood Air Quality Bulletin');
  const communityActions = Array.isArray(obj.communityActions)
    ? obj.communityActions.filter(
        (a): a is string => typeof a === 'string' && a.trim().length > 0,
      )
    : [];

  return {
    title,
    safeWindowSummary: readString(obj, 'safeWindowSummary', ''),
    advisorySummary: readString(obj, 'advisorySummary', executiveSummary),
    communityActions,
    shareText: readString(obj, 'shareText', `${title}\n${executiveSummary}`),
  };
}

/**
 * Safely parses and validates structured JSON returned by the AI guidance engine.
 * Throws typed ServiceError instances for empty, malformed, or incomplete payloads.
 */
export function parseGuidanceJson(rawText: string): AirQualityGuidance {
  if (!rawText || typeof rawText !== 'string') {
    throw new ServiceError(
      'Received empty response from AI guidance engine.',
      'INVALID_JSON',
      { retryable: true },
    );
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new ServiceError(
      'Malformed JSON received from AI guidance engine.',
      'INVALID_JSON',
      { retryable: true },
    );
  }

  if (!isRecord(parsed)) {
    throw new ServiceError(
      'AI guidance payload must be a JSON object.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }

  const executiveSummary = readString(parsed, 'executiveSummary');
  if (!executiveSummary) {
    throw new ServiceError(
      'AI guidance response is missing required executiveSummary.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }

  const routinePlan = parseRoutinePlan(parsed.routinePlan);
  if (routinePlan.length === 0) {
    throw new ServiceError(
      'AI guidance response is missing required routinePlan entries.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }

  return {
    executiveSummary,
    healthAlertNote: readString(parsed, 'healthAlertNote', ''),
    routinePlan,
    indoorHacks: parseIndoorHacks(parsed.indoorHacks),
    sustainableAlternatives: parseSustainableAlternatives(
      parsed.sustainableAlternatives,
    ),
    communityBulletin: parseCommunityBulletin(
      parsed.communityBulletin,
      executiveSummary,
    ),
    generatedAtIso: new Date().toISOString(),
    fromCache: false,
  };
}

function validateRecommendationsEnvelope(parsed: unknown): string {
  if (!isRecord(parsed)) {
    throw new ServiceError(
      'Guidance service returned an invalid payload.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }
  if (typeof parsed.rawJson === 'string') {
    return parsed.rawJson;
  }
  if (parsed.guidance !== undefined) {
    return JSON.stringify(parsed.guidance);
  }
  return '{}';
}

function validateAskEnvelope(parsed: unknown): string {
  if (isRecord(parsed) && typeof parsed.answer === 'string' && parsed.answer.trim().length > 0) {
    return parsed.answer.trim();
  }
  throw new ServiceError(
    'Assistant returned an empty response. Please try again.',
    'VALIDATION_ERROR',
    { retryable: true },
  );
}

export interface GeminiRequestOptions {
  signal?: AbortSignal;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches structured actionable guidance via the server-side /api/recommendations
 * endpoint using strictly structured telemetry + household profile.
 */
export async function generateAirQualityGuidance(
  aqiData: AirQualityData,
  profile: UserProfile,
  options: GeminiRequestOptions = {},
): Promise<AirQualityGuidance> {
  const { signal, forceRefresh = false, fetchImpl = fetch } = options;
  const now = Date.now();
  const cacheKey = buildRecommendationCacheKey(
    aqiData.city.id,
    aqiData.naqi.category,
    profile,
    aqiData.naqi.aqi,
  );

  if (!forceRefresh) {
    const cached = getFreshRecommendationCache(cacheKey, now);
    if (cached) {
      return cached;
    }
  }

  const rawJson = await fetchSafeJson<string>(
    API_RECOMMENDATIONS_PATH,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        context: buildStructuredContextPayload(aqiData),
        profile,
      }),
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Guidance service',
      validate: validateRecommendationsEnvelope,
    },
  );

  const validated = parseGuidanceJson(rawJson);
  setBoundedRecommendationCache(cacheKey, validated, now);
  return validated;
}

/**
 * Sends a sanitized follow-up question along with structured live city telemetry & profile
 * to /api/ask so the server builds and isolates the final prompt.
 */
export async function askAirQualityFollowUp(
  aqiData: AirQualityData,
  profile: UserProfile,
  rawQuestion: string,
  options: Pick<GeminiRequestOptions, 'signal' | 'fetchImpl'> = {},
): Promise<string> {
  const { signal, fetchImpl = fetch } = options;
  const sanitized = sanitizeUserInput(rawQuestion, DEFAULT_MAX_INPUT_LENGTH);

  if (sanitized.length < MIN_QUESTION_LEN) {
    throw new ServiceError(
      `Please enter a question with at least ${MIN_QUESTION_LEN} characters.`,
      'VALIDATION_ERROR',
      { retryable: false },
    );
  }

  return fetchSafeJson<string>(
    API_ASK_PATH,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        context: buildStructuredContextPayload(aqiData),
        profile,
        question: sanitized,
      }),
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Assistant service',
      validate: validateAskEnvelope,
    },
  );
}
