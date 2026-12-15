/**
 * Server-side live air quality aggregator for VayuMitra.
 *
 * Security boundary:
 * - Reads OPENAQ_API_KEY exclusively from server-side process.env (never VITE_*).
 * - Strictly validates geographic coordinates before querying hardcoded HTTPS origins
 *   (Open-Meteo and OpenAQ v3).
 * - Sanitizes optional city name metadata to strip control & delimiter characters.
 */

import {
  isRecord,
  LruTtlCache,
  normalizeIstIso,
  sanitizeText,
} from '../../shared/primitives.ts';

const OPEN_METEO_AIR_QUALITY_URL =
  'https://air-quality-api.open-meteo.com/v1/air-quality';
const OPENAQ_LOCATIONS_URL = 'https://api.openaq.org/v3/locations';
const OPEN_METEO_TIMEOUT_MS = 8_000;
/** Shared total budget across OpenAQ locations + latest lookups so optional enrichment never stalls hero AQI. */
const OPENAQ_TOTAL_BUDGET_MS = 3_000;
const OPENAQ_SEARCH_RADIUS_METERS = '15000';
const OPENAQ_LOCATION_LIMIT = '3';
const HOURLY_FORECAST_LIMIT = 12;
const CO_UG_TO_MG_DIVISOR = 1_000;
const MAX_CITY_LABEL_LEN = 80;
const MIN_LATITUDE = -90;
const MAX_LATITUDE = 90;
const MIN_LONGITUDE = -180;
const MAX_LONGITUDE = 180;
const COORD_PRECISION_DECIMALS = 5;
const SERVER_AQI_CACHE_TTL_MS = 5 * 60 * 1000;
const SERVER_AQI_CACHE_MAX_ENTRIES = 200;

export interface ServerPollutantReadings {
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  /** Carbon monoxide normalized to mg/m³ */
  co: number | null;
  o3: number | null;
}

export interface ServerHourlyReading {
  timeIso: string;
  readings: ServerPollutantReadings;
}

export interface ServerAirQualityPayload {
  readings: ServerPollutantReadings;
  hourly: ServerHourlyReading[];
  source: 'Open-Meteo Air Quality' | 'OpenAQ v3 + Open-Meteo';
  stationName?: string;
  measurementTimeIso: string;
  fetchedAtIso: string;
}

interface OpenAqSensorMeta {
  name: string;
  units: string;
}

interface OpenAqStationCandidate {
  id: number;
  name: string;
  sensorMap: Map<number, OpenAqSensorMeta>;
}

export interface ServerAirQualityOptions {
  openAqApiKey?: string;
  fetchImpl?: typeof fetch;
  cityName?: string;
  bypassCache?: boolean;
}

const serverAqiCache = new LruTtlCache<string, ServerAirQualityPayload>(
  SERVER_AQI_CACHE_MAX_ENTRIES,
  SERVER_AQI_CACHE_TTL_MS,
);
const inFlightAqiRequests = new Map<string, Promise<ServerAirQualityPayload>>();

export function clearServerAirQualityCache(): void {
  serverAqiCache.clear();
  inFlightAqiRequests.clear();
}

function toFiniteNonNegative(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

function readArrayElement(
  record: Record<string, unknown>,
  key: string,
  index: number,
): unknown {
  const arr = record[key];
  return Array.isArray(arr) ? arr[index] : undefined;
}

function convertCoUgToMg(coUg: number | null): number | null {
  return coUg !== null ? Number((coUg / CO_UG_TO_MG_DIVISOR).toFixed(3)) : null;
}

/**
 * Strips control & angle-bracket delimiter characters and enforces a safe display length.
 */
export function sanitizeCityLabel(raw: string | undefined): string {
  return sanitizeText(raw, MAX_CITY_LABEL_LEN);
}

/**
 * Normalizes Open-Meteo local IST timestamps ("2026-11-24T10:00") into explicit
 * ISO 8601 strings with +05:30 offset.
 */
export function normalizeServerIstIso(timeStr: string | undefined): string {
  return normalizeIstIso(timeStr);
}

/**
 * Validates latitude and longitude query parameters strictly.
 */
export function validateCoordinates(
  rawLat: string,
  rawLon: string,
): { latitude: number; longitude: number } | null {
  const latitude = Number(rawLat);
  const longitude = Number(rawLon);

  if (
    rawLat.trim() === '' ||
    rawLon.trim() === '' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  if (
    latitude < MIN_LATITUDE ||
    latitude > MAX_LATITUDE ||
    longitude < MIN_LONGITUDE ||
    longitude > MAX_LONGITUDE
  ) {
    return null;
  }

  return {
    latitude: Number(latitude.toFixed(COORD_PRECISION_DECIMALS)),
    longitude: Number(longitude.toFixed(COORD_PRECISION_DECIMALS)),
  };
}

function extractOpenMeteoHourly(
  hourlyRecord: Record<string, unknown> | null,
  referenceIso: string,
): ServerHourlyReading[] {
  if (!hourlyRecord || !Array.isArray(hourlyRecord.time)) {
    return [];
  }
  const times = hourlyRecord.time.filter((t): t is string => typeof t === 'string');
  if (times.length === 0) {
    return [];
  }

  const refMs = new Date(referenceIso).getTime();
  let startIndex = 0;
  if (Number.isFinite(refMs)) {
    const found = times.findIndex(
      (t) => new Date(normalizeServerIstIso(t)).getTime() >= refMs,
    );
    if (found >= 0) {
      startIndex = found;
    }
  }

  const hourly: ServerHourlyReading[] = [];
  const endIndex = Math.min(times.length, startIndex + HOURLY_FORECAST_LIMIT);

  for (let i = startIndex; i < endIndex; i++) {
    hourly.push({
      timeIso: normalizeServerIstIso(times[i]),
      readings: {
        pm25: toFiniteNonNegative(readArrayElement(hourlyRecord, 'pm2_5', i)),
        pm10: toFiniteNonNegative(readArrayElement(hourlyRecord, 'pm10', i)),
        no2: toFiniteNonNegative(readArrayElement(hourlyRecord, 'nitrogen_dioxide', i)),
        co: convertCoUgToMg(
          toFiniteNonNegative(readArrayElement(hourlyRecord, 'carbon_monoxide', i)),
        ),
        o3: toFiniteNonNegative(readArrayElement(hourlyRecord, 'ozone', i)),
      },
    });
  }

  return hourly;
}

async function fetchOpenMeteo(
  latitude: number,
  longitude: number,
  fetchImpl: typeof fetch,
): Promise<{
  readings: ServerPollutantReadings;
  hourly: ServerHourlyReading[];
  measurementTimeIso: string;
}> {
  const params = new URLSearchParams({
    latitude: latitude.toString(),
    longitude: longitude.toString(),
    current: 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone',
    hourly: 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone',
    timezone: 'Asia/Kolkata',
    forecast_days: '2',
  });

  const response = await fetchImpl(`${OPEN_METEO_AIR_QUALITY_URL}?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(OPEN_METEO_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo Air Quality API returned HTTP ${response.status}`);
  }

  const rawPayload: unknown = await response.json();
  const payload = isRecord(rawPayload) ? rawPayload : null;
  const current = payload && isRecord(payload.current) ? payload.current : null;
  if (!current) {
    throw new Error('Open-Meteo response did not include current air quality readings.');
  }

  const readings: ServerPollutantReadings = {
    pm25: toFiniteNonNegative(current.pm2_5),
    pm10: toFiniteNonNegative(current.pm10),
    no2: toFiniteNonNegative(current.nitrogen_dioxide),
    co: convertCoUgToMg(toFiniteNonNegative(current.carbon_monoxide)),
    o3: toFiniteNonNegative(current.ozone),
  };

  const measurementTimeIso = normalizeServerIstIso(
    typeof current.time === 'string' ? current.time : undefined,
  );
  const hourlyRecord = payload && isRecord(payload.hourly) ? payload.hourly : null;
  const hourly = extractOpenMeteoHourly(hourlyRecord, measurementTimeIso);

  return { readings, hourly, measurementTimeIso };
}

function buildOpenAqSensorMap(rawSensors: unknown): Map<number, OpenAqSensorMeta> {
  const sensorMap = new Map<number, OpenAqSensorMeta>();
  if (!Array.isArray(rawSensors)) {
    return sensorMap;
  }
  for (const sensor of rawSensors) {
    if (!isRecord(sensor) || typeof sensor.id !== 'number') continue;
    const param = isRecord(sensor.parameter) ? sensor.parameter : null;
    const name = typeof param?.name === 'string' ? param.name.toLowerCase() : '';
    if (!name) continue;
    const units = typeof param?.units === 'string' ? param.units.toLowerCase() : '';
    sensorMap.set(sensor.id, { name, units });
  }
  return sensorMap;
}

async function fetchNearestOpenAqStation(
  latitude: number,
  longitude: number,
  apiKey: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal,
): Promise<OpenAqStationCandidate | null> {
  const locParams = new URLSearchParams({
    coordinates: `${latitude},${longitude}`,
    radius: OPENAQ_SEARCH_RADIUS_METERS,
    limit: OPENAQ_LOCATION_LIMIT,
  });
  const locRes = await fetchImpl(`${OPENAQ_LOCATIONS_URL}?${locParams.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json', 'X-API-Key': apiKey },
    signal,
  });
  if (!locRes.ok) {
    return null;
  }

  const rawLoc: unknown = await locRes.json();
  const results = isRecord(rawLoc) && Array.isArray(rawLoc.results) ? rawLoc.results : [];
  const station = results.length > 0 && isRecord(results[0]) ? results[0] : null;
  if (!station || typeof station.id !== 'number' || !Number.isInteger(station.id)) {
    return null;
  }

  const sensorMap = buildOpenAqSensorMap(station.sensors);
  if (sensorMap.size === 0) {
    return null;
  }

  return {
    id: station.id,
    name: typeof station.name === 'string' ? station.name : '',
    sensorMap,
  };
}

function mapOpenAqMeasurements(
  measurements: unknown[],
  sensorMap: Map<number, OpenAqSensorMeta>,
): { readings: Partial<ServerPollutantReadings>; latestUtc?: string } {
  const partial: Partial<ServerPollutantReadings> = {};
  let latestUtc: string | undefined;

  for (const item of measurements) {
    if (!isRecord(item) || typeof item.sensorsId !== 'number') continue;
    const meta = sensorMap.get(item.sensorsId);
    const val = toFiniteNonNegative(item.value);
    if (!meta || val === null) continue;

    const utc =
      isRecord(item.datetime) && typeof item.datetime.utc === 'string'
        ? item.datetime.utc
        : undefined;
    if (utc && (!latestUtc || utc > latestUtc)) {
      latestUtc = utc;
    }

    if (meta.name === 'pm25') partial.pm25 = val;
    else if (meta.name === 'pm10') partial.pm10 = val;
    else if (meta.name === 'no2') partial.no2 = val;
    else if (meta.name === 'o3') partial.o3 = val;
    else if (meta.name === 'co') {
      partial.co =
        meta.units.includes('µg') || meta.units.includes('ug')
          ? convertCoUgToMg(val)
          : val;
    }
  }

  return { readings: partial, latestUtc };
}

async function tryFetchOpenAqServerStation(
  latitude: number,
  longitude: number,
  apiKey: string,
  fetchImpl: typeof fetch,
  cityName?: string,
): Promise<{
  readings: Partial<ServerPollutantReadings>;
  stationName: string;
  measurementTimeIso?: string;
} | null> {
  const sharedSignal = AbortSignal.timeout(OPENAQ_TOTAL_BUDGET_MS);
  try {
    const station = await fetchNearestOpenAqStation(
      latitude,
      longitude,
      apiKey,
      fetchImpl,
      sharedSignal,
    );
    if (!station) {
      return null;
    }

    const latestRes = await fetchImpl(`${OPENAQ_LOCATIONS_URL}/${station.id}/latest`, {
      method: 'GET',
      headers: { Accept: 'application/json', 'X-API-Key': apiKey },
      signal: sharedSignal,
    });
    if (!latestRes.ok) {
      return null;
    }

    const rawLatest: unknown = await latestRes.json();
    const measurements =
      isRecord(rawLatest) && Array.isArray(rawLatest.results) ? rawLatest.results : [];
    if (measurements.length === 0) {
      return null;
    }

    const { readings, latestUtc } = mapOpenAqMeasurements(
      measurements,
      station.sensorMap,
    );
    if (Object.keys(readings).length === 0) {
      return null;
    }

    const cleanCity = sanitizeCityLabel(cityName);
    const cleanStation = sanitizeCityLabel(station.name);
    return {
      readings,
      stationName: cleanStation || `${cleanCity || 'Local'} Ground Station`,
      measurementTimeIso: latestUtc,
    };
  } catch {
    return null;
  }
}

async function fetchUncachedAirQuality(
  latitude: number,
  longitude: number,
  trimmedKey: string,
  fetchImpl: typeof fetch,
  cityName?: string,
): Promise<ServerAirQualityPayload> {
  const [meteoData, openAqData] = await Promise.all([
    fetchOpenMeteo(latitude, longitude, fetchImpl),
    trimmedKey
      ? tryFetchOpenAqServerStation(latitude, longitude, trimmedKey, fetchImpl, cityName)
      : Promise.resolve(null),
  ]);

  let readings: ServerPollutantReadings = { ...meteoData.readings };
  let source: ServerAirQualityPayload['source'] = 'Open-Meteo Air Quality';
  let stationName: string | undefined;
  let measurementTimeIso = meteoData.measurementTimeIso;

  if (openAqData) {
    readings = {
      pm25: openAqData.readings.pm25 ?? meteoData.readings.pm25,
      pm10: openAqData.readings.pm10 ?? meteoData.readings.pm10,
      no2: openAqData.readings.no2 ?? meteoData.readings.no2,
      co: openAqData.readings.co ?? meteoData.readings.co,
      o3: openAqData.readings.o3 ?? meteoData.readings.o3,
    };
    source = 'OpenAQ v3 + Open-Meteo';
    stationName = openAqData.stationName;
    if (openAqData.measurementTimeIso) {
      measurementTimeIso = openAqData.measurementTimeIso;
    }
  }

  return {
    readings,
    hourly: meteoData.hourly,
    source,
    stationName,
    measurementTimeIso,
    fetchedAtIso: new Date().toISOString(),
  };
}

/**
 * Fetches live outdoor pollutant readings on the server using Open-Meteo as primary
 * and optionally blending OpenAQ v3 ground-station data when OPENAQ_API_KEY is set.
 * Includes a bounded 5-minute server cache and in-flight coalescing by rounded grid coordinates.
 */
export async function fetchServerAirQuality(
  latitude: number,
  longitude: number,
  options: ServerAirQualityOptions = {},
): Promise<ServerAirQualityPayload> {
  const {
    openAqApiKey = process.env.OPENAQ_API_KEY,
    fetchImpl = fetch,
    cityName,
    bypassCache = false,
  } = options;

  const trimmedKey =
    typeof openAqApiKey === 'string' && openAqApiKey.trim().length > 0
      ? openAqApiKey.trim()
      : '';

  const useServerCache = !bypassCache && fetchImpl === fetch;
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}:${trimmedKey ? 'oaq' : 'om'}`;

  if (useServerCache) {
    const cached = serverAqiCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const existingInFlight = inFlightAqiRequests.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }
  }

  const pending = fetchUncachedAirQuality(
    latitude,
    longitude,
    trimmedKey,
    fetchImpl,
    cityName,
  );

  if (!useServerCache) {
    return pending;
  }

  inFlightAqiRequests.set(cacheKey, pending);
  try {
    const payload = await pending;
    serverAqiCache.set(cacheKey, payload);
    return payload;
  } finally {
    inFlightAqiRequests.delete(cacheKey);
  }
}
