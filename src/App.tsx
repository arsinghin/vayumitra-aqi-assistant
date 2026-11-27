import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { EvaluatorPreset, LanguageCode, UserProfile } from './types/airQuality';
import { EVALUATOR_PRESETS, INDIAN_CITIES } from './data/indianCities';
import { getUiCopy } from './data/i18n';
import { useAirQuality } from './hooks/useAirQuality';
import { useRecommendations } from './hooks/useRecommendations';
import { loadUserPreferences, saveUserPreferences } from './utils/userPreferences';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { EvaluatorPresetsBar } from './components/EvaluatorPresetsBar';
import { ProfileControls } from './components/ProfileControls';
import { AirQualityHero } from './components/AirQualityHero';
import { RoutinePlannerSection } from './components/RoutinePlannerSection';
import { IndoorAndAlternativesSection } from './components/IndoorAndAlternativesSection';
import { CommunityBulletinCard } from './components/CommunityBulletinCard';
import { FollowUpAssistant } from './components/FollowUpAssistant';

const INITIAL_PRESET = EVALUATOR_PRESETS[0];

function VayuMitraWorkspace(): ReactNode {
  const [initialPrefs] = useState(() => loadUserPreferences());
  const [activePresetId, setActivePresetId] = useState<string | null>(() =>
    initialPrefs ? initialPrefs.activePresetId : INITIAL_PRESET.id,
  );
  const [profile, setProfile] = useState<UserProfile>(() =>
    initialPrefs
      ? initialPrefs.profile
      : {
          ...INITIAL_PRESET.profile,
          language: 'en',
        },
  );

  const {
    selectedCity,
    aqiData,
    loading: aqiLoading,
    locating,
    error: aqiError,
    geoError,
    selectCity,
    refresh: refreshAqi,
    detectLocation,
  } = useAirQuality(initialPrefs ? initialPrefs.city : INITIAL_PRESET.cityId);

  useEffect(() => {
    saveUserPreferences(selectedCity, profile, activePresetId);
  }, [selectedCity, profile, activePresetId]);

  const {
    guidance,
    loading: guidanceLoading,
    error: guidanceError,
    canGenerate,
    generatePlan,
    regenerate,
    messages,
    asking,
    askError,
    askQuestion,
  } = useRecommendations(selectedCity.id, aqiData, aqiLoading, profile);

  const copy = getUiCopy(profile.language);

  const liveAnnouncement = useMemo(() => {
    if (guidance && aqiData) {
      return `Action plan ready for ${aqiData.city.name}. ${guidance.executiveSummary}`;
    }
    if (aqiData) {
      return aqiData.naqi.hasValidReading
        ? `Updated live air quality for ${aqiData.city.name}: Indian NAQI ${aqiData.naqi.aqi}, category ${aqiData.naqi.category}.`
        : `Live pollutant sensors are currently unavailable for ${aqiData.city.name}.`;
    }
    return '';
  }, [guidance, aqiData]);

  const handleSelectPreset = useCallback(
    (preset: EvaluatorPreset) => {
      const targetCity = INDIAN_CITIES.find((c) => c.id === preset.cityId);
      setActivePresetId(preset.id);
      setProfile((prev) => ({
        ...preset.profile,
        language: prev.language,
      }));
      if (targetCity) {
        selectCity(targetCity);
      }
    },
    [selectCity],
  );

  const handleLanguageChange = useCallback((language: LanguageCode) => {
    setProfile((prev) => ({ ...prev, language }));
  }, []);

  const handleUpdateProfile = useCallback((patch: Partial<UserProfile>) => {
    setActivePresetId(null);
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCity = useCallback(
    (city: (typeof INDIAN_CITIES)[number]) => {
      setActivePresetId(null);
      selectCity(city);
    },
    [selectCity],
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-700 focus:text-white focus:rounded-lg focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Accessible screen-reader announcement region for live telemetry & AI updates */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <Header
        copy={copy}
        refreshing={aqiLoading}
        showIndoorCare={guidance !== null}
        onRefresh={refreshAqi}
      />

      <EvaluatorPresetsBar
        presets={EVALUATOR_PRESETS}
        activePresetId={activePresetId}
        language={profile.language}
        copy={copy}
        onSelectPreset={handleSelectPreset}
        onLanguageChange={handleLanguageChange}
      />

      <main
        id="main-content"
        className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Household & City Configuration */}
          <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20">
            <ProfileControls
              cities={INDIAN_CITIES}
              selectedCity={selectedCity}
              profile={profile}
              copy={copy}
              locating={locating}
              geoError={geoError}
              generating={guidanceLoading}
              canGenerate={canGenerate}
              hasPlan={guidance !== null}
              onSelectCity={handleSelectCity}
              onDetectLocation={detectLocation}
              onUpdateProfile={handleUpdateProfile}
              onTriggerPlan={guidance ? regenerate : generatePlan}
            />
          </div>

          {/* Right Workspace: Live NAQI Telemetry & On-Demand AI Action Plan */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-6 min-w-0">
            <AirQualityHero
              aqiData={aqiData}
              loading={aqiLoading}
              error={aqiError}
              language={profile.language}
              copy={copy}
              onRetry={refreshAqi}
            />

            <RoutinePlannerSection
              selectedCity={selectedCity}
              aqiData={aqiData}
              aqiLoading={aqiLoading}
              aqiError={aqiError}
              profile={profile}
              guidance={guidance}
              loading={guidanceLoading}
              error={guidanceError}
              canGenerate={canGenerate}
              copy={copy}
              onGenerate={generatePlan}
              onRetry={regenerate}
            />

            <IndoorAndAlternativesSection
              guidance={guidance}
              loading={guidanceLoading}
              copy={copy}
            />

            <CommunityBulletinCard
              bulletin={guidance?.communityBulletin ?? null}
              loading={guidanceLoading}
              copy={copy}
            />

            <FollowUpAssistant
              messages={messages}
              asking={asking}
              askError={askError}
              disabled={!canGenerate}
              copy={copy}
              onAsk={askQuestion}
            />
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200 mt-10">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <p className="max-w-3xl leading-relaxed">{copy.footerNote}</p>
          <span className="font-medium text-slate-600 whitespace-nowrap shrink-0">
            VayuMitra · India NAQI
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App(): ReactNode {
  return (
    <ErrorBoundary>
      <VayuMitraWorkspace />
    </ErrorBoundary>
  );
}
