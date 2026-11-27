import type {
  AirQualityData,
  HourlyAqiPoint,
  IndianCity,
  PollutantReadings,
} from '../types/airQuality';
import { calculateIndianNaqi } from '../utils/naqiCalculator';
import { formatIstHour } from '../utils/formatters';
import { fetchSafeJson } from '../utils/safeFetchJson';

export const AQI_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 50;

interface CacheEntry {
  data: AirQualityData;
  expiresAt: number;
}

const aqiCache = new Map<string, CacheEntry>();

export function clearAqiCache(): void {
  aqiCache.clear();
}

function setBoundedAqiCache(key: string, entry: CacheEntry): void {
  if (!aqiCache.has(key) && aqiCache.size >= MAX_CACHE_ENTRIES) {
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

  return rawHourly.slice(0, 12).map((entry) => {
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

/**
 * Fetches live real-time air quality telemetry through VayuMitra's server-side
 * /api/air-quality endpoint (Open-Meteo primary + optional server-only OpenAQ v3).
 *
 * No API keys or third-party credentials ever touch the browser bundle.
 * Results are cached per city in memory for 15 minutes.
 */
export async function fetchLiveAirQuality(
  city: IndianCity,
  options: FetchAqiOptions = {},
): Promise<AirQualityData> {
  const { signal, forceRefresh = false, fetchImpl = fetch } = options;

  const now = Date.now();
  const cached = aqiCache.get(city.id);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return { ...cached.data, fromCache: true };
  }

  const params = new URLSearchParams({
    lat: city.latitude.toString(),
    lon: city.longitude.toString(),
    city: city.name,
  });

  const payload = await fetchSafeJson<ApiAirQualityResponse>(
    `/api/air-quality?${params.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    {
      fetchImpl,
      signal,
      retryOnHtml: true,
      serviceLabel: 'Live air quality service',
    },
  );
  if (!payload?.readings) {
    throw new Error('Air quality response did not include pollutant readings.');
  }

  const naqi = calculateIndianNaqi(payload.readings);
  const hourlyForecast = buildHourlyTrajectory(payload.hourly);

  const result: AirQualityData = {
    city,
    readings: payload.readings,
    naqi,
    hourlyForecast,
    source: payload.source || 'Open-Meteo Air Quality',
    stationName: payload.stationName,
    fetchedAtIso: payload.fetchedAtIso || new Date().toISOString(),
    measurementTimeIso: normalizeIstIsoString(payload.measurementTimeIso),
    fromCache: false,
  };

  setBoundedAqiCache(city.id, {
    data: result,
    expiresAt: now + AQI_CACHE_TTL_MS,
  });

  return result;
}
