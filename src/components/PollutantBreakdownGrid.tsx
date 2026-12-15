import { memo, type ReactNode } from 'react';
import type { LanguageCode, PollutantKey, PollutantSubIndex } from '../types/airQuality';
import {
  getNaqiCategoryLabel,
  getNaqiVisualTokens,
  MAX_NAQI_SCORE,
} from '../utils/naqiCalculator';
import { formatPollutantValue } from '../utils/formatters';

const MIN_BAR_WIDTH_PCT = 4;
const MAX_BAR_WIDTH_PCT = 100;

export interface PollutantBreakdownGridProps {
  title: string;
  subIndices: readonly PollutantSubIndex[];
  dominantPollutant: PollutantKey;
  hasValidReading: boolean;
  language: LanguageCode;
  notReportedLabel?: string;
}

/**
 * Displays the 5 Indian NAQI pollutant cards (PM2.5, PM10, NO₂, CO, O₃) with
 * concentration readouts, sub-indices, and null-safe "Not reported" states.
 */
function PollutantBreakdownGridComponent({
  title,
  subIndices,
  dominantPollutant,
  hasValidReading,
  language,
  notReportedLabel = 'Not reported',
}: PollutantBreakdownGridProps): ReactNode {
  return (
    <div className="pt-5 border-t border-line space-y-3">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {subIndices.map((item) => {
          const isDominant =
            hasValidReading &&
            item.pollutant === dominantPollutant &&
            item.subIndex !== null;
          const itemTokens = item.category ? getNaqiVisualTokens(item.category) : null;
          const pct =
            item.subIndex !== null
              ? Math.min(
                  MAX_BAR_WIDTH_PCT,
                  Math.max(
                    MIN_BAR_WIDTH_PCT,
                    Math.round((item.subIndex / MAX_NAQI_SCORE) * MAX_BAR_WIDTH_PCT),
                  ),
                )
              : 0;

          return (
            <div
              key={item.pollutant}
              className={`rounded-lg border p-3.5 space-y-2 ${
                isDominant
                  ? 'border-line-selected bg-selected/80'
                  : 'border-line bg-canvas/70'
              }`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-xs font-bold text-ink">{item.label}</span>
                <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                  {item.subIndex !== null ? `SI ${item.subIndex}` : 'N/A'}
                </span>
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-xl font-bold font-mono tabular-nums text-ink">
                  {formatPollutantValue(item.pollutant, item.concentration)}
                </span>
                <span className="text-[11px] text-ink-muted">{item.unit}</span>
              </div>

              <div
                className="h-1.5 w-full bg-subtle rounded-full overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-full ${
                    itemTokens ? itemTokens.barClass : 'bg-line-strong'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <p className="text-[11px] text-ink-secondary truncate">
                {item.category
                  ? getNaqiCategoryLabel(item.category, language)
                  : notReportedLabel}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const PollutantBreakdownGrid = memo(PollutantBreakdownGridComponent);
