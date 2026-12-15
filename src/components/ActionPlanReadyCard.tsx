import { memo, type ReactNode } from 'react';
import { CalendarCheck } from 'lucide-react';
import type { AirQualityData, IndianCity, UserProfile } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { getNaqiCategoryLabel } from '../utils/naqiCalculator';

export interface ActionPlanReadyCardProps {
  selectedCity: IndianCity;
  aqiData: AirQualityData | null;
  aqiLoading: boolean;
  aqiError: string | null;
  profile: UserProfile;
  canGenerate: boolean;
  copy: UiCopy;
  onGenerate: () => void;
}

/**
 * Clean on-demand Action Plan callout card rendered below the live AQI hero
 * whenever no AI plan has been requested yet for the active city and profile.
 */
function ActionPlanReadyCardComponent({
  selectedCity,
  aqiData,
  aqiLoading,
  aqiError,
  profile,
  canGenerate,
  copy,
  onGenerate,
}: ActionPlanReadyCardProps): ReactNode {
  const cityLabel =
    profile.language === 'hi' && selectedCity.nameHi !== selectedCity.name
      ? selectedCity.nameHi
      : selectedCity.name;

  const isSyncedReading =
    !aqiLoading && aqiData !== null && aqiData.city.id === selectedCity.id;
  const isSensorOffline = isSyncedReading && !aqiData.naqi.hasValidReading;

  let statusNote: string | null = null;
  if (aqiLoading) {
    statusNote = copy.actionPlanWaitingAqi;
  } else if (isSensorOffline) {
    statusNote = copy.actionPlanSensorOffline;
  } else if (aqiError && !canGenerate) {
    statusNote = copy.actionPlanAqiUnavailable;
  }

  return (
    <div className="bg-card border border-line rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-5 transition-colors">
      <div className="space-y-2 max-w-2xl">
        <h3 className="text-base font-bold text-ink">{copy.actionPlanReadyTitle}</h3>
        <p className="text-sm text-ink-secondary leading-relaxed">
          {copy.actionPlanReadyBody}
        </p>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-ink-muted">
          <span className="font-semibold text-ink-secondary">{cityLabel}</span>
          {isSyncedReading && aqiData.naqi.hasValidReading && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-semibold text-ink">
                NAQI {aqiData.naqi.aqi}
              </span>
              <span>
                ({getNaqiCategoryLabel(aqiData.naqi.category, profile.language)})
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{copy.personas[profile.persona]}</span>
          <span aria-hidden="true">·</span>
          <span>{copy.commutes[profile.commuteMode]}</span>
          <span aria-hidden="true">·</span>
          <span>{profile.hasAirPurifier ? copy.purifierYes : copy.purifierNo}</span>
        </div>

        {statusNote && (
          <p className="text-xs text-ink-muted pt-0.5" role="status">
            {statusNote}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onGenerate}
        disabled={!canGenerate}
        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-action-ink bg-action hover:bg-action-hover disabled:bg-action-disabled disabled:text-action-disabled-ink disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{copy.generatePlanBtn}</span>
      </button>
    </div>
  );
}

export const ActionPlanReadyCard = memo(ActionPlanReadyCardComponent);
