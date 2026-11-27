/**
 * Server-side live air quality aggregator for VayuMitra.
 *
 * Security boundary:
 * - Reads OPENAQ_API_KEY exclusively from server-side process.env (never VITE_*).
 * - Strictly validates geographic coordinates before querying hardcoded HTTPS origins
 *   (Open-Meteo and OpenAQ v3), preventing SSRF.
 * - Sanitizes optional city name metadata to strip control characters.
 */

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

interface OpenMeteoAirQualityResponse {
  current?: {
    time?: string;
    pm10?: number | null;
    pm2_5?: number | null;
    carbon_monoxide?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
  };
  hourly?: {
    time?: string[];
    pm10?: Array<number | null>;
    pm2_5?: Array<number | null>;
    carbon_monoxide?: Array<number | null>;
    nitrogen_dioxide?: Array<number | null>;
    ozone?: Array<number | null>;
  };
}

interface OpenAqLocationSensor {
  id?: number;
  parameter?: {
    name?: string;
    units?: string;
  };
}

interface OpenAqLocation {
  id?: number;
  name?: string;
  sensors?: OpenAqLocationSensor[];
}

interface OpenAqLatestMeasurement {
  sensorsId?: number;
  value?: number | null;
  datetime?: {
    utc?: string;
  };
}

export interface ServerAirQualityOptions {
  openAqApiKey?: string;
  fetchImpl?: typeof fetch;
  cityName?: string;
}

function toFiniteNonNegative(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

/**
 * Strips control characters and enforces a safe display length on city labels.
 */
export function sanitizeCityLabel(raw: string | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Normalizes Open-Meteo local IST timestamps ("2026-11-24T10:00") into explicit
 * ISO 8601 strings with +05:30 offset.
 */
export function normalizeServerIstIso(timeStr: string | undefined): string {
  if (!timeStr) {
    return new Date().toISOString();
  }
  if (/[Zz]|[+-]\d{2}:\d{2}$/.test(timeStr)) {
    return timeStr;
  }
  return `${timeStr}:00+05:30`.replace(/(\d{2}:\d{2}:\d{2}):00\+05:30$/, '$1+05:30');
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
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }

  return {
    latitude: Number(latitude.toFixed(5)),
    longitude: Number(longitude.toFixed(5)),
  };
}

function extractOpenMeteoHourly(
  payload: OpenMeteoAirQualityResponse,
  referenceIso: string,
): ServerHourlyReading[] {
  const times = payload.hourly?.time ?? [];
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
  const endIndex = Math.min(times.length, startIndex + 12);

  for (let i = startIndex; i < endIndex; i++) {
    const coRaw = toFiniteNonNegative(payload.hourly?.carbon_monoxide?.[i]);
    hourly.push({
      timeIso: normalizeServerIstIso(times[i]),
      readings: {
        pm25: toFiniteNonNegative(payload.hourly?.pm2_5?.[i]),
        pm10: toFiniteNonNegative(payload.hourly?.pm10?.[i]),
        no2: toFiniteNonNegative(payload.hourly?.nitrogen_dioxide?.[i]),
        co: coRaw !== null ? Number((coRaw / 1000).toFixed(3)) : null,
        o3: toFiniteNonNegative(payload.hourly?.ozone?.[i]),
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

  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?${params.toString()}`;
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo Air Quality API returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoAirQualityResponse;
  if (!payload.current) {
    throw new Error('Open-Meteo response did not include current air quality readings.');
  }

  const coUg = toFiniteNonNegative(payload.current.carbon_monoxide);
  const readings: ServerPollutantReadings = {
    pm25: toFiniteNonNegative(payload.current.pm2_5),
    pm10: toFiniteNonNegative(payload.current.pm10),
    no2: toFiniteNonNegative(payload.current.nitrogen_dioxide),
    co: coUg !== null ? Number((coUg / 1000).toFixed(3)) : null,
    o3: toFiniteNonNegative(payload.current.ozone),
  };

  const measurementTimeIso = normalizeServerIstIso(payload.current.time);
  const hourly = extractOpenMeteoHourly(payload, measurementTimeIso);

  return { readings, hourly, measurementTimeIso };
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
  try {
    const locParams = new URLSearchParams({
      coordinates: `${latitude},${longitude}`,
      radius: '15000',
      limit: '3',
    });
    const locUrl = `https://api.openaq.org/v3/locations?${locParams.toString()}`;
    const locRes = await fetchImpl(locUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!locRes.ok) {
      return null;
    }

    const locPayload = (await locRes.json()) as { results?: OpenAqLocation[] };
    const station = locPayload.results?.[0];
    if (!station?.id || !Number.isInteger(station.id) || !station.sensors?.length) {
      return null;
    }

    const latestUrl = `https://api.openaq.org/v3/locations/${station.id}/latest`;
    const latestRes = await fetchImpl(latestUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-Key': apiKey,
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!latestRes.ok) {
      return null;
    }

    const latestPayload = (await latestRes.json()) as {
      results?: OpenAqLatestMeasurement[];
    };
    const measurements = latestPayload.results ?? [];
    if (measurements.length === 0) {
      return null;
    }

    const sensorMap = new Map<number, { name: string; units: string }>();
    for (const sensor of station.sensors) {
      if (typeof sensor.id === 'number' && sensor.parameter?.name) {
        sensorMap.set(sensor.id, {
          name: sensor.parameter.name.toLowerCase(),
          units: (sensor.parameter.units ?? '').toLowerCase(),
        });
      }
    }

    const partial: Partial<ServerPollutantReadings> = {};
    let latestUtc: string | undefined;

    for (const measurement of measurements) {
      if (typeof measurement.sensorsId !== 'number') continue;
      const meta = sensorMap.get(measurement.sensorsId);
      const val = toFiniteNonNegative(measurement.value);
      if (!meta || val === null) continue;

      if (
        measurement.datetime?.utc &&
        (!latestUtc || measurement.datetime.utc > latestUtc)
      ) {
        latestUtc = measurement.datetime.utc;
      }

      if (meta.name === 'pm25') partial.pm25 = val;
      else if (meta.name === 'pm10') partial.pm10 = val;
      else if (meta.name === 'no2') partial.no2 = val;
      else if (meta.name === 'o3') partial.o3 = val;
      else if (meta.name === 'co') {
        partial.co =
          meta.units.includes('µg') || meta.units.includes('ug')
            ? Number((val / 1000).toFixed(3))
            : val;
      }
    }

    if (Object.keys(partial).length === 0) {
      return null;
    }

    const cleanCity = sanitizeCityLabel(cityName);
    const cleanStation = sanitizeCityLabel(station.name);

    return {
      readings: partial,
      stationName: cleanStation || `${cleanCity || 'Local'} Ground Station`,
      measurementTimeIso: latestUtc,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches live outdoor pollutant readings on the server using Open-Meteo as primary
 * and optionally blending OpenAQ v3 ground-station data when OPENAQ_API_KEY is set.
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
  } = options;

  const trimmedKey =
    typeof openAqApiKey === 'string' && openAqApiKey.trim().length > 0
      ? openAqApiKey.trim()
      : '';

  const [meteoData, openAqData] = await Promise.all([
    fetchOpenMeteo(latitude, longitude, fetchImpl),
    trimmedKey
      ? tryFetchOpenAqServerStation(
          latitude,
          longitude,
          trimmedKey,
          fetchImpl,
          cityName,
        )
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
