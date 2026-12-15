import type {
  LanguageCode,
  NaqiBreakpoint,
  NaqiCategory,
  NaqiResult,
  PollutantKey,
  PollutantReadings,
  PollutantSubIndex,
} from '../types/airQuality';

export const MIN_NAQI_SCORE = 0;
export const MAX_NAQI_SCORE = 500;
const POLLUTANT_KEYS: readonly PollutantKey[] = ['pm25', 'pm10', 'no2', 'co', 'o3'];

/**
 * Official Central Pollution Control Board (CPCB) Indian National AQI (NAQI)
 * concentration breakpoints.
 * Units: PM2.5 (µg/m³), PM10 (µg/m³), NO2 (µg/m³), O3 (µg/m³), CO (mg/m³).
 */
export const NAQI_BREAKPOINTS: Record<PollutantKey, readonly NaqiBreakpoint[]> = {
  pm25: [
    { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
    { cLow: 30, cHigh: 60, iLow: 51, iHigh: 100 },
    { cLow: 60, cHigh: 90, iLow: 101, iHigh: 200 },
    { cLow: 90, cHigh: 120, iLow: 201, iHigh: 300 },
    { cLow: 120, cHigh: 250, iLow: 301, iHigh: 400 },
    { cLow: 250, cHigh: 380, iLow: 401, iHigh: 500 },
  ],
  pm10: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100, cHigh: 250, iLow: 101, iHigh: 200 },
    { cLow: 250, cHigh: 350, iLow: 201, iHigh: 300 },
    { cLow: 350, cHigh: 430, iLow: 301, iHigh: 400 },
    { cLow: 430, cHigh: 510, iLow: 401, iHigh: 500 },
  ],
  no2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80, cHigh: 180, iLow: 101, iHigh: 200 },
    { cLow: 180, cHigh: 280, iLow: 201, iHigh: 300 },
    { cLow: 280, cHigh: 400, iLow: 301, iHigh: 400 },
    { cLow: 400, cHigh: 520, iLow: 401, iHigh: 500 },
  ],
  co: [
    { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
    { cLow: 1.0, cHigh: 2.0, iLow: 51, iHigh: 100 },
    { cLow: 2.0, cHigh: 10.0, iLow: 101, iHigh: 200 },
    { cLow: 10.0, cHigh: 17.0, iLow: 201, iHigh: 300 },
    { cLow: 17.0, cHigh: 34.0, iLow: 301, iHigh: 400 },
    { cLow: 34.0, cHigh: 50.0, iLow: 401, iHigh: 500 },
  ],
  o3: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100, cHigh: 168, iLow: 101, iHigh: 200 },
    { cLow: 168, cHigh: 208, iLow: 201, iHigh: 300 },
    { cLow: 208, cHigh: 748, iLow: 301, iHigh: 400 },
    { cLow: 748, cHigh: 900, iLow: 401, iHigh: 500 },
  ],
};

export const POLLUTANT_META: Record<
  PollutantKey,
  { label: string; unit: string; whoGuideline: string }
> = {
  pm25: { label: 'PM2.5', unit: 'µg/m³', whoGuideline: '15 µg/m³ (24h WHO)' },
  pm10: { label: 'PM10', unit: 'µg/m³', whoGuideline: '45 µg/m³ (24h WHO)' },
  no2: { label: 'NO₂', unit: 'µg/m³', whoGuideline: '25 µg/m³ (24h WHO)' },
  co: { label: 'CO', unit: 'mg/m³', whoGuideline: '4 mg/m³ (24h WHO)' },
  o3: { label: 'O₃', unit: 'µg/m³', whoGuideline: '100 µg/m³ (8h WHO)' },
};

/**
 * Returns the official Indian NAQI category for a numeric AQI value (0–500).
 */
export function getNaqiCategory(aqi: number): NaqiCategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

/**
 * Returns localized display text for an Indian NAQI category.
 */
export function getNaqiCategoryLabel(
  category: NaqiCategory,
  language: LanguageCode,
): string {
  if (language === 'en') return category;
  const labelsHi: Record<NaqiCategory, string> = {
    Good: 'अच्छा (Good)',
    Satisfactory: 'संतोषजनक (Satisfactory)',
    Moderate: 'मध्यम (Moderate)',
    Poor: 'खराब (Poor)',
    'Very Poor': 'बहुत खराब (Very Poor)',
    Severe: 'गंभीर (Severe)',
  };
  return labelsHi[category];
}

/**
 * Returns CPCB official health impact summary for a NAQI category.
 */
export function getNaqiHealthNote(
  category: NaqiCategory,
  language: LanguageCode,
): string {
  const notesEn: Record<NaqiCategory, string> = {
    Good: 'Minimal health impact. Safe for normal outdoor routines.',
    Satisfactory: 'Minor breathing discomfort to sensitive people.',
    Moderate:
      'Breathing discomfort to people with asthma, lung or heart conditions, children, and older adults.',
    Poor: 'Breathing discomfort to most people on prolonged exposure; limit strenuous outdoor exertion.',
    'Very Poor':
      'Respiratory illness on prolonged exposure; avoid morning/evening outdoor workouts and wear N95 outdoors.',
    Severe:
      'Affects healthy people and seriously impacts those with existing respiratory or cardiac conditions. Stay indoors.',
  };

  const notesHi: Record<NaqiCategory, string> = {
    Good: 'न्यूनतम स्वास्थ्य प्रभाव। सामान्य बाहरी गतिविधियों के लिए सुरक्षित।',
    Satisfactory: 'संवेदनशील लोगों को हल्की सांस लेने में असुविधा हो सकती है।',
    Moderate: 'अस्थमा, फेफड़ों या हृदय रोगियों, बच्चों और बुजुर्गों को सांस लेने में तकलीफ।',
    Poor: 'लंबे समय तक बाहर रहने पर अधिकांश लोगों को सांस में तकलीफ; भारी व्यायाम सीमित करें।',
    'Very Poor': 'लंबे संपर्क से श्वसन रोग का खतरा; सुबह-शाम बाहर व्यायाम से बचें और N95 मास्क पहनें।',
    Severe: 'स्वस्थ लोगों को भी गंभीर प्रभाव। घर के अंदर रहें और खिड़कियाँ बंद रखें।',
  };

  return language === 'hi' ? notesHi[category] : notesEn[category];
}

/**
 * Computes the official CPCB sub-index for a single pollutant using linear interpolation.
 * Returns null if the concentration is missing or not a valid finite non-negative number.
 */
export function calculatePollutantSubIndex(
  pollutant: PollutantKey,
  concentration: number | null | undefined,
): number | null {
  if (
    concentration === null ||
    concentration === undefined ||
    !Number.isFinite(concentration) ||
    concentration < 0
  ) {
    return null;
  }

  const breakpoints = NAQI_BREAKPOINTS[pollutant];
  if (concentration === 0) {
    return 0;
  }

  for (const bp of breakpoints) {
    if (concentration <= bp.cHigh) {
      const spanC = bp.cHigh - bp.cLow;
      const spanI = bp.iHigh - bp.iLow;
      const interpolated = ((concentration - bp.cLow) / spanC) * spanI + bp.iLow;
      return Math.min(MAX_NAQI_SCORE, Math.max(MIN_NAQI_SCORE, Math.round(interpolated)));
    }
  }

  return MAX_NAQI_SCORE;
}

/**
 * Computes the overall Indian NAQI score, category, dominant pollutant,
 * availability flag, and per-pollutant sub-indices from live pollutant readings.
 */
export function calculateIndianNaqi(readings: PollutantReadings): NaqiResult {
  const subIndices: PollutantSubIndex[] = POLLUTANT_KEYS.map((key) => {
    const concentration = readings[key];
    const subIndex = calculatePollutantSubIndex(key, concentration);
    return {
      pollutant: key,
      label: POLLUTANT_META[key].label,
      unit: POLLUTANT_META[key].unit,
      concentration,
      subIndex,
      category: subIndex !== null ? getNaqiCategory(subIndex) : null,
    };
  });

  let maxSubIndex = -1;
  let dominant: PollutantKey = 'pm25';

  for (const item of subIndices) {
    if (item.subIndex !== null && item.subIndex > maxSubIndex) {
      maxSubIndex = item.subIndex;
      dominant = item.pollutant;
    }
  }

  const hasValidReading = maxSubIndex >= 0;
  const finalAqi = hasValidReading ? maxSubIndex : MIN_NAQI_SCORE;

  return {
    aqi: finalAqi,
    hasValidReading,
    category: getNaqiCategory(finalAqi),
    dominantPollutant: dominant,
    dominantLabel: POLLUTANT_META[dominant].label,
    subIndices,
  };
}

/**
 * High-contrast WCAG AA semantic color tokens paired with textual category indicators.
 */
export interface NaqiVisualTokens {
  textClass: string;
  bgTintClass: string;
  borderClass: string;
  barClass: string;
  rangeLabel: string;
}

export function getNaqiVisualTokens(category: NaqiCategory): NaqiVisualTokens {
  switch (category) {
    case 'Good':
      return {
        textClass: 'text-naqi-good-ink',
        bgTintClass: 'bg-naqi-good-tint',
        borderClass: 'border-naqi-good-border',
        barClass: 'bg-naqi-good-bar',
        rangeLabel: '0–50',
      };
    case 'Satisfactory':
      return {
        textClass: 'text-naqi-satisfactory-ink',
        bgTintClass: 'bg-naqi-satisfactory-tint',
        borderClass: 'border-naqi-satisfactory-border',
        barClass: 'bg-naqi-satisfactory-bar',
        rangeLabel: '51–100',
      };
    case 'Moderate':
      return {
        textClass: 'text-naqi-moderate-ink',
        bgTintClass: 'bg-naqi-moderate-tint',
        borderClass: 'border-naqi-moderate-border',
        barClass: 'bg-naqi-moderate-bar',
        rangeLabel: '101–200',
      };
    case 'Poor':
      return {
        textClass: 'text-naqi-poor-ink',
        bgTintClass: 'bg-naqi-poor-tint',
        borderClass: 'border-naqi-poor-border',
        barClass: 'bg-naqi-poor-bar',
        rangeLabel: '201–300',
      };
    case 'Very Poor':
      return {
        textClass: 'text-naqi-verypoor-ink',
        bgTintClass: 'bg-naqi-verypoor-tint',
        borderClass: 'border-naqi-verypoor-border',
        barClass: 'bg-naqi-verypoor-bar',
        rangeLabel: '301–400',
      };
    case 'Severe':
      return {
        textClass: 'text-naqi-severe-ink',
        bgTintClass: 'bg-naqi-severe-tint',
        borderClass: 'border-naqi-severe-border',
        barClass: 'bg-naqi-severe-bar',
        rangeLabel: '401–500',
      };
  }
}
