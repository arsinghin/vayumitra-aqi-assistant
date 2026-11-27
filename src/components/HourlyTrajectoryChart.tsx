import { memo, type ReactNode } from 'react';
import type { HourlyAqiPoint } from '../types/airQuality';
import { getNaqiVisualTokens } from '../utils/naqiCalculator';

const HOURLY_BAR_LIMIT = 12;
const MIN_FORECAST_SCALE_AQI = 100;
const MIN_BAR_HEIGHT_PCT = 14;
const MAX_BAR_HEIGHT_PCT = 100;

export interface HourlyTrajectoryChartProps {
  title: string;
  hourlyForecast: readonly HourlyAqiPoint[];
}

/**
 * Renders the 12-hour IST NAQI trajectory bar chart sourced from Open-Meteo.
 */
function HourlyTrajectoryChartComponent({
  title,
  hourlyForecast,
}: HourlyTrajectoryChartProps): ReactNode {
  if (hourlyForecast.length === 0) {
    return null;
  }

  const points = hourlyForecast.slice(0, HOURLY_BAR_LIMIT);
  const maxForecastAqi = Math.max(
    MIN_FORECAST_SCALE_AQI,
    ...points.map((point) => point.aqi),
  );

  return (
    <div className="pt-5 border-t border-slate-100 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <span className="text-xs text-slate-500">Open-Meteo hourly model</span>
      </div>

      <div
        className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end pt-2"
        role="list"
        aria-label={title}
      >
        {points.map((point) => {
          const barTokens = getNaqiVisualTokens(point.category);
          const heightPct = Math.max(
            MIN_BAR_HEIGHT_PCT,
            Math.min(
              MAX_BAR_HEIGHT_PCT,
              Math.round((point.aqi / maxForecastAqi) * MAX_BAR_HEIGHT_PCT),
            ),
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
  );
}

export const HourlyTrajectoryChart = memo(HourlyTrajectoryChartComponent);
