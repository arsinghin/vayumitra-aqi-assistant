import type {
  AirQualityData,
  HourlyAqiPoint,
  IndianCity,
  PollutantReadings,
} from '../types/airQuality';
import { calculateIndianNaqi } from '../utils/naqiCalculator';
import { formatIstHour } from '../utils/formatters';
import { fetchSafeJson, ServiceError } from '../utils/safeFetchJson';
import { isRecord, LruTtlCache, normalizeIstIso } from '../../shared/primitives';

export const AQI_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 50;
const HOURLY_FORECAST_LIMIT = 12;
const API_AIR_QUALITY_PATH = '/api/air-quality';

interface InFlightAqiEntry {
  promise: Promise<AirQualityData>;
  controller: AbortController;
  waiters: number;
}

const aqiCache = new LruTtlCache<string, AirQualityData>(
  MAX_CACHE_ENTRIES,
  AQI_CACHE_TTL_MS,
);
const inFlightAqi = new Map<string, InFlightAqiEntry>();

export function clearAqiCache(): void {
  aqiCache.clear();
  inFlightAqi.clear();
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

function readNullableMetric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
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
  return normalizeIstIso(timeStr);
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

function attachAbortableWaiter<T>(
  entry: { promise: Promise<T>; controller: AbortController; waiters: number },
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }

  entry.waiters += 1;
  return new Promise<T>((resolve, reject) => {
    let settled = false;

    const cleanup = (): void => {
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      entry.waiters -= 1;
      if (entry.waiters <= 0) {
        entry.controller.abort();
      }
      reject(new DOMException('Aborted', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    entry.promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        entry.waiters -= 1;
        resolve(value);
      },
      (err: unknown) => {
        if (settled) return;
        settled = true;
        cleanup();
        entry.waiters -= 1;
        reject(err);
      },
    );
  });
}

async function requestCityAirQuality(
  city: IndianCity,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<AirQualityData> {
  const params = new URLSearchParams({
    lat: Number(city.latitude.toFixed(3)).toString(),
    lon: Number(city.longitude.toFixed(3)).toString(),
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
  aqiCache.set(city.id, result);
  return result;
}

/**
 * Fetches live real-time air quality telemetry through VayuMitra's server-side
 * /api/air-quality endpoint (Open-Meteo primary + optional server-only OpenAQ v3).
 *
 * Results are cached per city in memory with a 15-minute TTL and bounded LRU cap,
 * with concurrent identical requests coalesced cleanly.
 */
export async function fetchLiveAirQuality(
  city: IndianCity,
  options: FetchAqiOptions = {},
): Promise<AirQualityData> {
  const { signal, forceRefresh = false, fetchImpl = fetch } = options;

  if (!forceRefresh) {
    const cached = aqiCache.get(city.id);
    if (cached) {
      return { ...cached, fromCache: true };
    }
  }

  if (forceRefresh || fetchImpl !== fetch) {
    return requestCityAirQuality(city, fetchImpl, signal);
  }

  let entry = inFlightAqi.get(city.id);
  if (!entry) {
    const controller = new AbortController();
    const promise = requestCityAirQuality(city, fetchImpl, controller.signal).finally(
      () => {
        if (inFlightAqi.get(city.id)?.controller === controller) {
          inFlightAqi.delete(city.id);
        }
      },
    );
    entry = { promise, controller, waiters: 0 };
    inFlightAqi.set(city.id, entry);
  }

  return attachAbortableWaiter(entry, signal);
}
