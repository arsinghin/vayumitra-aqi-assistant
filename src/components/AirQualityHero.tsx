import { memo, type ReactNode } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import type { AirQualityData, LanguageCode, NaqiCategory } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import {
  getNaqiCategoryLabel,
  getNaqiHealthNote,
  getNaqiVisualTokens,
} from '../utils/naqiCalculator';
import { formatIstTimestamp } from '../utils/formatters';
import { PollutantBreakdownGrid } from './PollutantBreakdownGrid';
import { HourlyTrajectoryChart } from './HourlyTrajectoryChart';

const SKELETON_POLLUTANT_SLOTS = 5;

export interface AirQualityHeroProps {
  aqiData: AirQualityData | null;
  loading: boolean;
  error: string | null;
  language: LanguageCode;
  copy: UiCopy;
  onRetry: () => void;
}

function renderCategoryIcon(category: NaqiCategory): ReactNode {
  switch (category) {
    case 'Good':
      return <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />;
    case 'Satisfactory':
      return <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />;
    case 'Moderate':
      return <Wind className="w-5 h-5 shrink-0" aria-hidden="true" />;
    case 'Poor':
      return <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />;
    case 'Very Poor':
      return <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />;
    case 'Severe':
      return <AlertOctagon className="w-5 h-5 shrink-0" aria-hidden="true" />;
  }
}

function formatProvenanceLocation(aqiData: AirQualityData): string {
  if (aqiData.stationName) {
    return aqiData.stationName;
  }
  const latDir = aqiData.city.latitude >= 0 ? 'N' : 'S';
  const lonDir = aqiData.city.longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(aqiData.city.latitude).toFixed(2)}°${latDir}, ${Math.abs(aqiData.city.longitude).toFixed(2)}°${lonDir}`;
}

/**
 * Primary telemetry panel presenting real-time Indian NAQI score (or explicit
 * Sensor Unavailable status when all sensors are offline), exact source,
 * station/coordinates & IST timestamp, 5 pollutant sub-indices, and 12-hour trajectory.
 */
function AirQualityHeroComponent({
  aqiData,
  loading,
  error,
  language,
  copy,
  onRetry,
}: AirQualityHeroProps): ReactNode {
  if (loading && !aqiData) {
    return (
      <section
        id="air-quality"
        role="status"
        aria-busy="true"
        aria-label="Loading live air quality readings"
        className="scroll-mt-20 bg-card border border-line rounded-xl p-6 space-y-6 animate-pulse"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-36 bg-subtle rounded" />
            <div className="h-9 w-56 bg-subtle rounded" />
            <div className="h-3.5 w-72 bg-subtle/70 rounded" />
          </div>
          <div className="h-20 w-40 bg-subtle/70 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-line">
          {Array.from({ length: SKELETON_POLLUTANT_SLOTS }).map((_, idx) => (
            <div key={idx} className="h-20 bg-subtle/70 rounded-lg" />
          ))}
        </div>
      </section>
    );
  }

  if (error && !aqiData) {
    return (
      <section
        id="air-quality"
        role="alert"
        className="scroll-mt-20 bg-card border border-naqi-verypoor-border rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 text-naqi-verypoor-ink">
          <AlertOctagon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-bold">{copy.liveAqiUnavailableTitle}</h1>
        </div>
        <p className="text-sm text-ink-secondary">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-action-ink bg-action hover:bg-action-hover rounded-lg transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>{copy.retryBtn}</span>
        </button>
      </section>
    );
  }

  if (!aqiData) {
    return null;
  }

  const hasValidReading = aqiData.naqi.hasValidReading;
  const tokens = getNaqiVisualTokens(aqiData.naqi.category);
  const categoryLabel = hasValidReading
    ? getNaqiCategoryLabel(aqiData.naqi.category, language)
    : copy.sensorUnavailableLabel;
  const healthNote = hasValidReading
    ? getNaqiHealthNote(aqiData.naqi.category, language)
    : copy.sensorUnavailableNote;
  const cityDisplay =
    language === 'hi'
      ? `${aqiData.city.nameHi} (${aqiData.city.name})`
      : aqiData.city.name;

  return (
    <section
      id="air-quality"
      aria-labelledby="aqi-city-heading"
      aria-live="polite"
      aria-busy={loading}
      className="scroll-mt-20 bg-card border border-line rounded-xl p-6 space-y-6 transition-colors"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-2.5 min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-muted">
            {copy.naqiLabel}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{aqiData.city.state}</span>
          </p>

          <h1
            id="aqi-city-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-ink"
          >
            {cityDisplay}
          </h1>

          <p className="text-sm text-ink-secondary leading-relaxed max-w-2xl">
            {healthNote}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted pt-1">
            <span>
              {copy.dataSourceLabel}:{' '}
              <strong className="font-semibold text-ink-secondary">
                {aqiData.source} ({formatProvenanceLocation(aqiData)})
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {copy.lastUpdatedLabel}: {formatIstTimestamp(aqiData.measurementTimeIso)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{aqiData.fromCache ? copy.cachedLabel : copy.liveFeedLabel}</span>
          </div>
        </div>

        <div
          className={`shrink-0 rounded-xl border px-5 py-4 min-w-[220px] ${
            hasValidReading
              ? `${tokens.bgTintClass} ${tokens.borderClass}`
              : 'bg-subtle border-line-strong'
          }`}
        >
          <div className="flex items-baseline justify-between gap-4">
            <span
              data-testid="live-naqi-score"
              className={`text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight ${
                hasValidReading ? tokens.textClass : 'text-ink-secondary'
              }`}
            >
              {hasValidReading ? aqiData.naqi.aqi : '—'}
            </span>
            <span className="text-xs font-mono tabular-nums text-ink-secondary">
              {hasValidReading ? `NAQI (${tokens.rangeLabel})` : 'NAQI (N/A)'}
            </span>
          </div>

          <div
            className={`mt-2.5 flex items-center gap-2 text-sm font-bold ${
              hasValidReading ? tokens.textClass : 'text-ink'
            }`}
          >
            {hasValidReading ? (
              renderCategoryIcon(aqiData.naqi.category)
            ) : (
              <CloudOff className="w-5 h-5 shrink-0 text-ink-muted" aria-hidden="true" />
            )}
            <span data-testid="live-naqi-category">{categoryLabel}</span>
          </div>

          <p className="mt-1.5 text-xs text-ink-secondary">
            {copy.dominantPollutant}:{' '}
            <span className="font-mono font-semibold text-ink">
              {hasValidReading ? aqiData.naqi.dominantLabel : 'N/A'}
            </span>
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-xs text-naqi-moderate-ink bg-naqi-moderate-tint border border-naqi-moderate-border rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <span>
            {copy.showingCachedRefreshFailed} {error}
          </span>
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            {copy.retryBtn}
          </button>
        </div>
      )}

      <PollutantBreakdownGrid
        title={copy.pollutantBreakdownTitle}
        subIndices={aqiData.naqi.subIndices}
        dominantPollutant={aqiData.naqi.dominantPollutant}
        hasValidReading={hasValidReading}
        language={language}
        notReportedLabel={copy.notReported}
      />

      <HourlyTrajectoryChart
        title={copy.hourlyOutlookTitle}
        hourlyForecast={aqiData.hourlyForecast}
        attribution={copy.hourlyModelAttribution}
      />
    </section>
  );
}

export const AirQualityHero = memo(AirQualityHeroComponent);
