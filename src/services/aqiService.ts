import type {
  AirQualityData,
  HourlyAqiPoint,
  IndianCity,
  PollutantReadings,
} from '../types/airQuality';
import { calculateIndianNaqi } from '../utils/naqiCalculator';
import { formatIstHour } from '../utils/formatters';
import { fetchSafeJson, ServiceError } from '../utils/safeFetchJson';

export const AQI_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 50;
const HOURLY_FORECAST_LIMIT = 12;
const API_AIR_QUALITY_PATH = '/api/air-quality';

interface CacheEntry {
  data: AirQualityData;
  expiresAt: number;
}

const aqiCache = new Map<string, CacheEntry>();

export function clearAqiCache(): void {
  aqiCache.clear();
}

function getFreshAqiCache(key: string, now: number): AirQualityData | null {
  const entry = aqiCache.get(key);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= now) {
    aqiCache.delete(key);
    return null;
  }
  // Refresh LRU recency on hit
  aqiCache.delete(key);
  aqiCache.set(key, entry);
  return { ...entry.data, fromCache: true };
}

function setBoundedAqiCache(key: string, entry: CacheEntry): void {
  if (aqiCache.has(key)) {
    aqiCache.delete(key);
  } else if (aqiCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = aqiCache.keys().next().value;
    if (oldestKey !== undefined) {
      aqiCache.delete(oldestKey);
    }
  }
  aqiCache.set(key, entry);
}

export interface ApiAirQualityResponse {
  readings: PollutantReadings;
  hourly?: Array<{
    timeIso: string;
    readings: PollutantReadings;
  }>;
  source: string;
  stationName?: string;
  measurementTimeIso: string;
  fetchedAtIso: string;
}

export interface FetchAqiOptions {
  signal?: AbortSignal;
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNullableMetric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function parsePollutantReadings(raw: unknown): PollutantReadings | null {
  if (!isRecord(raw)) {
    return null;
  }
  return {
    pm25: readNullableMetric(raw.pm25),
    pm10: readNullableMetric(raw.pm10),
    no2: readNullableMetric(raw.no2),
    co: readNullableMetric(raw.co),
    o3: readNullableMetric(raw.o3),
  };
}

function validateApiAirQualityResponse(parsed: unknown): ApiAirQualityResponse {
  if (!isRecord(parsed)) {
    throw new ServiceError(
      'Air quality response must be a JSON object.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }

  const readings = parsePollutantReadings(parsed.readings);
  if (!readings) {
    throw new ServiceError(
      'Air quality response did not include pollutant readings.',
      'VALIDATION_ERROR',
      { retryable: true },
    );
  }

  const rawHourly = Array.isArray(parsed.hourly) ? parsed.hourly : [];
  const hourly: Array<{ timeIso: string; readings: PollutantReadings }> = [];
  for (const item of rawHourly.slice(0, HOURLY_FORECAST_LIMIT)) {
    if (!isRecord(item) || typeof item.timeIso !== 'string') continue;
    const ptReadings = parsePollutantReadings(item.readings);
    if (ptReadings) {
      hourly.push({ timeIso: item.timeIso, readings: ptReadings });
    }
  }

  return {
    readings,
    hourly,
    source: typeof parsed.source === 'string' ? parsed.source : 'Open-Meteo Air Quality',
    stationName: typeof parsed.stationName === 'string' ? parsed.stationName : undefined,
    measurementTimeIso:
      typeof parsed.measurementTimeIso === 'string'
        ? parsed.measurementTimeIso
        : new Date().toISOString(),
    fetchedAtIso:
      typeof parsed.fetchedAtIso === 'string'
        ? parsed.fetchedAtIso
        : new Date().toISOString(),
  };
}

/**
 * Normalizes local IST timestamps ("2026-11-24T10:00") into explicit ISO 8601
 * strings with +05:30 offset so IST formatting is consistent across timezones.
 */
export function normalizeIstIsoString(timeStr: string | undefined): string {
  if (!timeStr) {
    return new Date().toISOString();
  }
  if (/[Zz]|[+-]\d{2}:\d{2}$/.test(timeStr)) {
    return timeStr;
  }
  return `${timeStr}:00+05:30`.replace(/(\d{2}:\d{2}:\d{2}):00\+05:30$/, '$1+05:30');
}

function buildHourlyTrajectory(
  rawHourly: ApiAirQualityResponse['hourly'],
): HourlyAqiPoint[] {
  if (!Array.isArray(rawHourly)) {
    return [];
  }

  return rawHourly.slice(0, HOURLY_FORECAST_LIMIT).map((entry) => {
    const naqi = calculateIndianNaqi(entry.readings);
    const timeIso = normalizeIstIsoString(entry.timeIso);
    return {
      timeIso,
      hourLabelIst: formatIstHour(timeIso),
      aqi: naqi.aqi,
      pm25: entry.readings.pm25,
      category: naqi.category,
    };
  });
}

function assembleAirQualityData(
  city: IndianCity,
  payload: ApiAirQualityResponse,
): AirQualityData {
  return {
    city,
    readings: payload.readings,
    naqi: calculateIndianNaqi(payload.readings),
    hourlyForecast: buildHourlyTrajectory(payload.hourly),
    source: payload.source || 'Open-Meteo Air Quality',
    stationName: payload.stationName,
    fetchedAtIso: payload.fetchedAtIso || new Date().toISOString(),
    measurementTimeIso: normalizeIstIsoString(payload.measurementTimeIso),
    fromCache: false,
  };
}

/**
 * Fetches live real-time air quality telemetry through VayuMitra's server-side
 * /api/air-quality endpoint (Open-Meteo primary + optional server-only OpenAQ v3).
 *
 * Results are cached per city in memory with a 15-minute TTL and bounded LRU cap.
 */
export async function fetchLiveAirQuality(
  city: IndianCity,
  options: FetchAqiOptions = {},
): Promise<AirQualityData> {
  const { signal, forceRefresh = false, fetchImpl = fetch } = options;
  const now = Date.now();

  if (!forceRefresh) {
    const cached = getFreshAqiCache(city.id, now);
    if (cached) {
      return cached;
    }
  }

  const params = new URLSearchParams({
    lat: city.latitude.toString(),
    lon: city.longitude.toString(),
    city: city.name,
  });

  const payload = await fetchSafeJson<ApiAirQualityResponse>(
    `${API_AIR_QUALITY_PATH}?${params.toString()}`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Live air quality service',
      validate: validateApiAirQualityResponse,
    },
  );

  const result = assembleAirQualityData(city, payload);
  setBoundedAqiCache(city.id, { data: result, expiresAt: now + AQI_CACHE_TTL_MS });
  return result;
}
