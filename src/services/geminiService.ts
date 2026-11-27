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
  formatIstTimestamp,
  sanitizeUserInput,
} from '../utils/formatters';
import { fetchSafeJson } from '../utils/safeFetchJson';

export const RECOMMENDATION_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 50;

interface RecommendationCacheEntry {
  data: AirQualityGuidance;
  expiresAt: number;
}

const recommendationCache = new Map<string, RecommendationCacheEntry>();

export function clearRecommendationCache(): void {
  recommendationCache.clear();
}

function setBoundedRecommendationCache(
  key: string,
  value: AirQualityGuidance,
  now = Date.now(),
): void {
  if (!recommendationCache.has(key) && recommendationCache.size >= MAX_CACHE_ENTRIES) {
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
  const hit = recommendationCache.get(key);
  if (!hit) {
    return null;
  }
  if (hit.expiresAt <= now) {
    recommendationCache.delete(key);
    return null;
  }
  return { ...hit.data, fromCache: true };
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
 * All Gemini prompt construction happens exclusively on the backend.
 */
export function buildStructuredContextPayload(
  aqiData: AirQualityData,
): StructuredAiContextPayload {
  return {
    city: {
      name: sanitizeUserInput(aqiData.city.name, 80),
      state: sanitizeUserInput(aqiData.city.state, 60),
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
    hourlyForecast: aqiData.hourlyForecast.slice(0, 12).map((pt) => ({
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
  const fallbackOrder: Array<'Morning' | 'Afternoon' | 'Evening'> = [
    'Morning',
    'Afternoon',
    'Evening',
  ];
  return fallbackOrder[index % 3];
}

/**
 * Safely parses and validates structured JSON returned by Gemini.
 * Handles markdown code fences and rejects malformed payloads gracefully with clear errors.
 */
export function parseGuidanceJson(rawText: string): AirQualityGuidance {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Received empty response from AI guidance engine.');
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
    throw new Error('Malformed JSON received from AI guidance engine.');
  }

  if (!isRecord(parsed)) {
    throw new Error('AI guidance payload must be a JSON object.');
  }

  const executiveSummary = readString(parsed, 'executiveSummary');
  if (!executiveSummary) {
    throw new Error('AI guidance response is missing required executiveSummary.');
  }

  const rawRoutine = Array.isArray(parsed.routinePlan) ? parsed.routinePlan : [];
  if (rawRoutine.length === 0) {
    throw new Error('AI guidance response is missing required routinePlan entries.');
  }

  const routinePlan: RoutineWindowGuidance[] = rawRoutine
    .filter(isRecord)
    .slice(0, 3)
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

  const rawIndoor = Array.isArray(parsed.indoorHacks) ? parsed.indoorHacks : [];
  const indoorHacks: IndoorHack[] = rawIndoor
    .filter(isRecord)
    .slice(0, 5)
    .map((item) => ({
      title: readString(item, 'title', 'Indoor Air Protection'),
      action: readString(item, 'action', ''),
      timing: readString(item, 'timing', 'Daily'),
      whyItMatters: readString(item, 'whyItMatters', ''),
      estimatedImpact: readString(item, 'estimatedImpact', ''),
    }));

  const rawAlts = Array.isArray(parsed.sustainableAlternatives)
    ? parsed.sustainableAlternatives
    : [];
  const sustainableAlternatives: SustainableAlternative[] = rawAlts
    .filter(isRecord)
    .slice(0, 4)
    .map((item) => ({
      currentHabit: readString(item, 'currentHabit', ''),
      cleanerSwap: readString(item, 'cleanerSwap', ''),
      whyItMatters: readString(item, 'whyItMatters', ''),
      estimatedImpact: readString(item, 'estimatedImpact', ''),
    }));

  const rawBulletin = isRecord(parsed.communityBulletin)
    ? parsed.communityBulletin
    : {};
  const rawActions = Array.isArray(rawBulletin.communityActions)
    ? rawBulletin.communityActions.filter(
        (a): a is string => typeof a === 'string' && a.trim().length > 0,
      )
    : [];

  const communityBulletin: CommunityBulletin = {
    title: readString(rawBulletin, 'title', 'Neighborhood Air Quality Bulletin'),
    safeWindowSummary: readString(rawBulletin, 'safeWindowSummary', ''),
    advisorySummary: readString(rawBulletin, 'advisorySummary', executiveSummary),
    communityActions: rawActions,
    shareText: readString(
      rawBulletin,
      'shareText',
      `${readString(rawBulletin, 'title', 'Neighborhood Air Quality Bulletin')}\n${executiveSummary}`,
    ),
  };

  return {
    executiveSummary,
    healthAlertNote: readString(parsed, 'healthAlertNote', ''),
    routinePlan,
    indoorHacks,
    sustainableAlternatives,
    communityBulletin,
    generatedAtIso: new Date().toISOString(),
    fromCache: false,
  };
}

export interface GeminiRequestOptions {
  signal?: AbortSignal;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches structured actionable guidance via the server-side Gemini endpoint (/api/recommendations)
 * sending strictly structured telemetry + household profile (never raw prompt strings).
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
    const cached = recommendationCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return { ...cached.data, fromCache: true };
    }
    if (cached) {
      recommendationCache.delete(cacheKey);
    }
  }

  const context = buildStructuredContextPayload(aqiData);

  const data = await fetchSafeJson<{ rawJson?: string; guidance?: unknown }>(
    '/api/recommendations',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        context,
        profile,
      }),
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Guidance service',
    },
  );

  const rawJson =
    typeof data?.rawJson === 'string'
      ? data.rawJson
      : JSON.stringify(data?.guidance ?? {});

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
  const sanitized = sanitizeUserInput(rawQuestion, 300);

  if (sanitized.length < 3) {
    throw new Error('Please enter a question with at least 3 characters.');
  }

  const context = buildStructuredContextPayload(aqiData);

  const payload = await fetchSafeJson<{ answer?: string }>(
    '/api/ask',
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        context,
        profile,
        question: sanitized,
      }),
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Assistant service',
    },
  );

  if (typeof payload?.answer !== 'string' || payload.answer.trim().length === 0) {
    throw new Error('Assistant returned an empty response. Please try again.');
  }

  return payload.answer.trim();
}
