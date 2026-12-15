/**
 * Strict TypeScript domain models for VayuMitra Urban Air Quality Assistant.
 */

import type {
  SharedCommute,
  SharedLanguage,
  SharedNaqiCategory,
  SharedPersona,
  SharedRoutine,
} from '../../shared/primitives';

export type PollutantKey = 'pm25' | 'pm10' | 'no2' | 'co' | 'o3';

export type NaqiCategory = SharedNaqiCategory;

export type LanguageCode = SharedLanguage;

export type HouseholdPersona = SharedPersona;

export type CommuteMode = SharedCommute;

export type RoutineFocus = SharedRoutine;

export type RiskLevel = 'safe' | 'caution' | 'high_risk';

export interface IndianCity {
  id: string;
  name: string;
  nameHi: string;
  state: string;
  latitude: number;
  longitude: number;
}

export interface PollutantReadings {
  /** Fine particulate matter in µg/m³ */
  pm25: number | null;
  /** Coarse particulate matter in µg/m³ */
  pm10: number | null;
  /** Nitrogen dioxide in µg/m³ */
  no2: number | null;
  /** Carbon monoxide in mg/m³ (converted from µg/m³ when sourced from Open-Meteo) */
  co: number | null;
  /** Ozone in µg/m³ */
  o3: number | null;
}

export interface NaqiBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

export interface PollutantSubIndex {
  pollutant: PollutantKey;
  label: string;
  unit: string;
  concentration: number | null;
  subIndex: number | null;
  category: NaqiCategory | null;
}

export interface NaqiResult {
  aqi: number;
  hasValidReading: boolean;
  category: NaqiCategory;
  dominantPollutant: PollutantKey;
  dominantLabel: string;
  subIndices: PollutantSubIndex[];
}

export interface HourlyAqiPoint {
  timeIso: string;
  hourLabelIst: string;
  aqi: number;
  pm25: number | null;
  category: NaqiCategory;
}

export interface AirQualityData {
  city: IndianCity;
  readings: PollutantReadings;
  naqi: NaqiResult;
  hourlyForecast: HourlyAqiPoint[];
  source: string;
  stationName?: string;
  fetchedAtIso: string;
  measurementTimeIso: string;
  fromCache: boolean;
}

export interface UserProfile {
  persona: HouseholdPersona;
  commuteMode: CommuteMode;
  routineFocus: RoutineFocus;
  hasAirPurifier: boolean;
  language: LanguageCode;
}

export interface EvaluatorPreset {
  id: string;
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  cityId: string;
  profile: Omit<UserProfile, 'language'>;
}

export interface RoutineWindowGuidance {
  period: 'Morning' | 'Afternoon' | 'Evening';
  timeWindow: string;
  riskLevel: RiskLevel;
  riskLabel: string;
  headline: string;
  outdoorGuidance: string;
  commuteAction: string;
  tripChainingTip: string;
  whyItMatters: string;
  estimatedImpact: string;
}

export interface IndoorHack {
  title: string;
  action: string;
  timing: string;
  whyItMatters: string;
  estimatedImpact: string;
}

export interface SustainableAlternative {
  currentHabit: string;
  cleanerSwap: string;
  whyItMatters: string;
  estimatedImpact: string;
}

export interface CommunityBulletin {
  title: string;
  safeWindowSummary: string;
  advisorySummary: string;
  communityActions: string[];
  shareText: string;
}

export interface AirQualityGuidance {
  executiveSummary: string;
  healthAlertNote: string;
  routinePlan: RoutineWindowGuidance[];
  indoorHacks: IndoorHack[];
  sustainableAlternatives: SustainableAlternative[];
  communityBulletin: CommunityBulletin;
  generatedAtIso: string;
  fromCache?: boolean;
}

export interface FollowUpMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestampIso: string;
}
