import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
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
import { formatIstTimestamp, formatPollutantValue } from '../utils/formatters';

export interface AirQualityHeroProps {
  aqiData: AirQualityData | null;
  loading: boolean;
  error: string | null;
  language: LanguageCode;
  copy: UiCopy;
  onRetry: () => void;
}

function renderCategoryIcon(category: NaqiCategory) {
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

/**
 * Primary telemetry panel presenting real-time Indian NAQI score, category icon + text,
 * exact source & IST timestamp, 5 pollutant sub-indices, and 12-hour NAQI trajectory.
 */
export function AirQualityHero({
  aqiData,
  loading,
  error,
  language,
  copy,
  onRetry,
}: AirQualityHeroProps) {
  if (loading && !aqiData) {
    return (
      <section
        id="air-quality"
        role="status"
        aria-label="Loading live air quality readings"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 animate-pulse"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-36 bg-slate-200 rounded" />
            <div className="h-9 w-56 bg-slate-200 rounded" />
            <div className="h-3.5 w-72 bg-slate-100 rounded" />
          </div>
          <div className="h-20 w-40 bg-slate-100 rounded-lg" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-slate-100">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-20 bg-slate-100 rounded-lg" />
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
        className="bg-white border border-rose-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 text-rose-800">
          <AlertOctagon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h1 className="text-lg font-bold">Live Air Quality Unavailable</h1>
        </div>
        <p className="text-sm text-slate-600">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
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

  const tokens = getNaqiVisualTokens(aqiData.naqi.category);
  const categoryLabel = getNaqiCategoryLabel(aqiData.naqi.category, language);
  const healthNote = getNaqiHealthNote(aqiData.naqi.category, language);
  const cityDisplay =
    language === 'hi' ? `${aqiData.city.nameHi} (${aqiData.city.name})` : aqiData.city.name;
  const maxForecastAqi = Math.max(
    100,
    ...aqiData.hourlyForecast.map((point) => point.aqi),
  );

  return (
    <section
      id="air-quality"
      aria-labelledby="aqi-city-heading"
      aria-live="polite"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
    >
      {/* Top summary row */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="space-y-2.5 min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500">
            {copy.naqiLabel}
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{aqiData.city.state}</span>
          </p>

          <h1
            id="aqi-city-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            {cityDisplay}
          </h1>

          <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
            {healthNote}
          </p>

          {/* Unboxed clean metadata strip (Source · Updated IST · Feed mode) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 pt-1">
            <span>
              {copy.dataSourceLabel}:{' '}
              <strong className="font-semibold text-slate-700">
                {aqiData.source}
                {aqiData.stationName ? ` (${aqiData.stationName})` : ''}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {copy.lastUpdatedLabel}: {formatIstTimestamp(aqiData.measurementTimeIso)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {aqiData.fromCache ? copy.cachedLabel : copy.liveFeedLabel}
            </span>
          </div>
        </div>

        {/* Dominant NAQI readout block */}
        <div
          className={`shrink-0 rounded-xl border px-5 py-4 min-w-[220px] ${tokens.bgTintClass} ${tokens.borderClass}`}
        >
          <div className="flex items-baseline justify-between gap-4">
            <span
              data-testid="live-naqi-score"
              className={`text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight ${tokens.textClass}`}
            >
              {aqiData.naqi.aqi}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              NAQI ({tokens.rangeLabel})
            </span>
          </div>

          <div
            className={`mt-2.5 flex items-center gap-2 text-sm font-bold ${tokens.textClass}`}
          >
            {renderCategoryIcon(aqiData.naqi.category)}
            <span data-testid="live-naqi-category">{categoryLabel}</span>
          </div>

          <p className="mt-1.5 text-xs text-slate-700">
            {copy.dominantPollutant}:{' '}
            <span className="font-mono font-semibold">
              {aqiData.naqi.dominantLabel}
            </span>
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <span>Showing last cached reading. Refresh failed: {error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            {copy.retryBtn}
          </button>
        </div>
      )}

      {/* 5 Live Pollutants Breakdown */}
      <div className="pt-5 border-t border-slate-100 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          {copy.pollutantBreakdownTitle}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {aqiData.naqi.subIndices.map((item) => {
            const isDominant =
              item.pollutant === aqiData.naqi.dominantPollutant &&
              item.subIndex !== null;
            const itemTokens = item.category
              ? getNaqiVisualTokens(item.category)
              : null;
            const pct =
              item.subIndex !== null
                ? Math.min(100, Math.max(4, Math.round((item.subIndex / 500) * 100)))
                : 0;

            return (
              <div
                key={item.pollutant}
                className={`rounded-lg border p-3.5 space-y-2 ${
                  isDominant
                    ? 'border-slate-300 bg-slate-50/90'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-bold text-slate-800">
                    {item.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {item.subIndex !== null ? `SI ${item.subIndex}` : 'N/A'}
                  </span>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                    {formatPollutantValue(item.pollutant, item.concentration)}
                  </span>
                  <span className="text-[11px] text-slate-500">{item.unit}</span>
                </div>

                <div
                  className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${
                      itemTokens ? itemTokens.barClass : 'bg-slate-300'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p className="text-[11px] text-slate-600 truncate">
                  {item.category
                    ? getNaqiCategoryLabel(item.category, language)
                    : 'Not reported'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live 12-Hour NAQI Trajectory from Open-Meteo */}
      {aqiData.hourlyForecast.length > 0 && (
        <div className="pt-5 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {copy.hourlyOutlookTitle}
            </h2>
            <span className="text-xs text-slate-500">
              Open-Meteo hourly model
            </span>
          </div>

          <div
            className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end pt-2"
            role="list"
            aria-label={copy.hourlyOutlookTitle}
          >
            {aqiData.hourlyForecast.slice(0, 12).map((point) => {
              const barTokens = getNaqiVisualTokens(point.category);
              const heightPct = Math.max(
                14,
                Math.min(100, Math.round((point.aqi / maxForecastAqi) * 100)),
              );
              return (
                <div
                  key={point.timeIso}
                  role="listitem"
                  aria-label={`${point.hourLabelIst}: NAQI ${point.aqi}, ${point.category}`}
                  className="flex flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-mono tabular-nums font-medium text-slate-700">
                    {point.aqi}
                  </span>
                  <div className="w-full h-16 bg-slate-100 rounded-md flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-sm transition-all ${barTokens.barClass}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {point.hourLabelIst.replace(':00', '')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
