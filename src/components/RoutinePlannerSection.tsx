import { memo, type ReactNode } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';
import type {
  AirQualityData,
  AirQualityGuidance,
  IndianCity,
  UserProfile,
} from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { ActionPlanReadyCard } from './ActionPlanReadyCard';
import { RoutineWindowCard } from './RoutineWindowCard';

const SKELETON_PERIOD_CARDS = 3;

export interface RoutinePlannerSectionProps {
  selectedCity: IndianCity;
  aqiData: AirQualityData | null;
  aqiLoading: boolean;
  aqiError: string | null;
  profile: UserProfile;
  guidance: AirQualityGuidance | null;
  loading: boolean;
  error: string | null;
  canGenerate: boolean;
  copy: UiCopy;
  onGenerate: () => void;
  onRetry: () => void;
}

/**
 * Displays the on-demand Action Plan prompt before generation, or the
 * AI-generated executive summary and Morning / Afternoon / Evening cards
 * with accessible loading and error states once requested by the user.
 */
function RoutinePlannerSectionComponent({
  selectedCity,
  aqiData,
  aqiLoading,
  aqiError,
  profile,
  guidance,
  loading,
  error,
  canGenerate,
  copy,
  onGenerate,
  onRetry,
}: RoutinePlannerSectionProps): ReactNode {
  return (
    <section
      id="daily-plan"
      aria-labelledby="routine-plan-heading"
      aria-live="polite"
      aria-busy={loading}
      className="scroll-mt-20 space-y-4"
    >
      <div className="space-y-1">
        <h2
          id="routine-plan-heading"
          className="text-xl font-bold tracking-tight text-slate-900"
        >
          {copy.routineSectionTitle}
        </h2>
        <p className="text-sm text-slate-600">{copy.routineSectionSubtitle}</p>
      </div>

      {loading && (
        <div
          role="status"
          aria-label="Generating personalized daily routine plan"
          className="space-y-4 animate-pulse"
        >
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
            <div className="h-4 w-3/4 bg-slate-200 rounded" />
            <div className="h-4 w-1/2 bg-slate-100 rounded" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: SKELETON_PERIOD_CARDS }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-xl p-5 h-72 space-y-3"
              >
                <div className="h-5 w-24 bg-slate-200 rounded" />
                <div className="h-4 w-40 bg-slate-100 rounded" />
                <div className="h-16 w-full bg-slate-100 rounded" />
                <div className="h-16 w-full bg-slate-100 rounded" />
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="bg-white border border-rose-200 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Action Plan Generation Failed</span>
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
        </div>
      )}

      {!loading && !error && !guidance && (
        <ActionPlanReadyCard
          selectedCity={selectedCity}
          aqiData={aqiData}
          aqiLoading={aqiLoading}
          aqiError={aqiError}
          profile={profile}
          canGenerate={canGenerate}
          copy={copy}
          onGenerate={onGenerate}
        />
      )}

      {!loading && !error && guidance && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <p className="text-base font-medium text-slate-900 leading-relaxed">
              {guidance.executiveSummary}
            </p>
            {guidance.healthAlertNote && (
              <p className="text-sm text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                {guidance.healthAlertNote}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {guidance.routinePlan.map((windowItem) => (
              <RoutineWindowCard
                key={windowItem.period}
                windowItem={windowItem}
                copy={copy}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export const RoutinePlannerSection = memo(RoutinePlannerSectionComponent);
