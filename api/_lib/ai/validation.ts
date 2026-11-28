const ALLOWED_PERSONAS = new Set([
  'parents_young_children',
  'senior_citizens',
  'working_commuter',
  'student_athlete',
  'rwa_coordinator',
] as const);

const ALLOWED_COMMUTES = new Set([
  'car',
  'two_wheeler',
  'metro_transit',
  'walk_cycle',
] as const);

const ALLOWED_ROUTINES = new Set(['morning', 'afternoon', 'evening'] as const);
const ALLOWED_LANGUAGES = new Set(['en', 'hi'] as const);
const ALLOWED_NAQI_CATEGORIES = new Set([
  'Good',
  'Satisfactory',
  'Moderate',
  'Poor',
  'Very Poor',
  'Severe',
] as const);
const ALLOWED_DOMINANT_LABELS = new Set(['PM2.5', 'PM10', 'NO₂', 'CO', 'O₃'] as const);

export type AllowedPersona =
  | 'parents_young_children'
  | 'senior_citizens'
  | 'working_commuter'
  | 'student_athlete'
  | 'rwa_coordinator';

export type AllowedCommute = 'car' | 'two_wheeler' | 'metro_transit' | 'walk_cycle';
export type AllowedRoutine = 'morning' | 'afternoon' | 'evening';
export type AllowedLanguage = 'en' | 'hi';

export interface ValidatedAiContext {
  cityName: string;
  cityState: string;
  aqi: number;
  category: string;
  dominantLabel: string;
  readings: {
    pm25: number | null;
    pm10: number | null;
    no2: number | null;
    co: number | null;
    o3: number | null;
  };
  source: string;
  measurementTimeIst: string;
  hourlySummary: string;
  profile: {
    persona: AllowedPersona;
    commuteMode: AllowedCommute;
    routineFocus: AllowedRoutine;
    hasAirPurifier: boolean;
    language: AllowedLanguage;
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAllowedValue<T extends string>(
  allowed: ReadonlySet<T>,
  value: unknown,
): value is T {
  return typeof value === 'string' && (allowed as ReadonlySet<string>).has(value);
}

export function sanitizeServerText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function readBoundedNumber(value: unknown, min: number, max: number): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

export function formatMetric(value: number | null, isCo = false): string {
  if (value === null) return 'N/A';
  return isCo ? value.toFixed(2) : Math.round(value).toString();
}

function parseJsonBody(rawBody: unknown): Record<string, unknown> {
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      if (isRecord(parsed)) {
        return parsed;
      }
    } catch {
      return {};
    }
  }
  if (isRecord(rawBody)) {
    return rawBody;
  }
  return {};
}

/**
 * Strictly validates structured telemetry + user profile fields sent from the client.
 * Rejects any arbitrary raw prompt strings, unknown enum values, or out-of-range AQI metrics.
 */
export function validateStructuredAiContext(
  rawBody: unknown,
):
  | { ok: true; data: ValidatedAiContext; body: Record<string, unknown> }
  | { ok: false; error: string } {
  const body = parseJsonBody(rawBody);

  // Explicitly block legacy / proxy raw prompt fields
  if ('prompt' in body) {
    return {
      ok: false,
      error:
        'Raw prompt submissions are not accepted. Send structured air quality context.',
    };
  }

  const context = body.context;
  const profile = body.profile;
  if (!isRecord(context) || !isRecord(profile)) {
    return {
      ok: false,
      error: 'Missing required structured context or household profile.',
    };
  }

  const cityObj = isRecord(context.city) ? context.city : null;
  const naqiObj = isRecord(context.naqi) ? context.naqi : null;
  const readingsObj = isRecord(context.readings) ? context.readings : null;

  if (!cityObj || !naqiObj || !readingsObj) {
    return {
      ok: false,
      error: 'Structured context must include city, readings, and NAQI summary.',
    };
  }

  const cityName = sanitizeServerText(cityObj.name, 80);
  const cityState = sanitizeServerText(cityObj.state, 60) || 'India';
  if (cityName.length < 2) {
    return { ok: false, error: 'Valid city name is required.' };
  }

  const aqi = readBoundedNumber(naqiObj.aqi, 0, 500);
  if (aqi === null) {
    return { ok: false, error: 'NAQI value must be a number between 0 and 500.' };
  }

  const category = naqiObj.category;
  if (!isAllowedValue(ALLOWED_NAQI_CATEGORIES, category)) {
    return { ok: false, error: 'Invalid Indian NAQI category.' };
  }

  const dominantLabel = isAllowedValue(ALLOWED_DOMINANT_LABELS, naqiObj.dominantLabel)
    ? naqiObj.dominantLabel
    : 'PM2.5';

  const persona = profile.persona;
  const commuteMode = profile.commuteMode;
  const routineFocus = profile.routineFocus;
  const language = profile.language;

  if (
    !isAllowedValue(ALLOWED_PERSONAS, persona) ||
    !isAllowedValue(ALLOWED_COMMUTES, commuteMode) ||
    !isAllowedValue(ALLOWED_ROUTINES, routineFocus) ||
    !isAllowedValue(ALLOWED_LANGUAGES, language) ||
    typeof profile.hasAirPurifier !== 'boolean'
  ) {
    return { ok: false, error: 'Invalid household profile parameters.' };
  }

  const readings = {
    pm25: readBoundedNumber(readingsObj.pm25, 0, 2000),
    pm10: readBoundedNumber(readingsObj.pm10, 0, 3000),
    no2: readBoundedNumber(readingsObj.no2, 0, 2000),
    co: readBoundedNumber(readingsObj.co, 0, 100),
    o3: readBoundedNumber(readingsObj.o3, 0, 2000),
  };

  const allowedSource =
    context.source === 'OpenAQ v3 + Open-Meteo'
      ? 'OpenAQ v3 + Open-Meteo'
      : 'Open-Meteo Air Quality';

  const measurementTimeIst =
    sanitizeServerText(context.measurementTimeIst, 40) || 'Current IST';

  const rawHourly = Array.isArray(context.hourlyForecast)
    ? context.hourlyForecast.slice(0, 12)
    : [];

  const hourlyParts: string[] = [];
  for (const pt of rawHourly) {
    if (!isRecord(pt)) continue;
    const hourLabel = sanitizeServerText(pt.hourLabelIst, 16);
    const ptAqi = readBoundedNumber(pt.aqi, 0, 500);
    const ptCat = isAllowedValue(ALLOWED_NAQI_CATEGORIES, pt.category) ? pt.category : '';
    if (hourLabel && ptAqi !== null && ptCat) {
      hourlyParts.push(`${hourLabel}: NAQI ${Math.round(ptAqi)} (${ptCat})`);
    }
  }

  return {
    ok: true,
    body,
    data: {
      cityName,
      cityState,
      aqi: Math.round(aqi),
      category,
      dominantLabel,
      readings,
      source: allowedSource,
      measurementTimeIst,
      hourlySummary: hourlyParts.join(', '),
      profile: {
        persona,
        commuteMode,
        routineFocus,
        hasAirPurifier: profile.hasAirPurifier,
        language,
      },
    },
  };
}
