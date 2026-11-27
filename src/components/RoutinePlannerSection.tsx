import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type {
  AirQualityGuidance,
  RiskLevel,
  RoutineWindowGuidance,
} from '../types/airQuality';
import type { UiCopy } from '../data/i18n';

export interface RoutinePlannerSectionProps {
  guidance: AirQualityGuidance | null;
  loading: boolean;
  error: string | null;
  copy: UiCopy;
  onRetry: () => void;
}

function getRiskVisuals(risk: RiskLevel): {
  textClass: string;
  bgClass: string;
  borderClass: string;
  icon: typeof CheckCircle2;
} {
  switch (risk) {
    case 'safe':
      return {
        textClass: 'text-emerald-800',
        bgClass: 'bg-emerald-50',
        borderClass: 'border-emerald-200',
        icon: CheckCircle2,
      };
    case 'caution':
      return {
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50',
        borderClass: 'border-amber-200',
        icon: AlertTriangle,
      };
    case 'high_risk':
      return {
        textClass: 'text-rose-800',
        bgClass: 'bg-rose-50',
        borderClass: 'border-rose-200',
        icon: ShieldAlert,
      };
  }
}

function renderPeriodIcon(period: RoutineWindowGuidance['period']) {
  switch (period) {
    case 'Morning':
      return <Sunrise className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />;
    case 'Afternoon':
      return <Sun className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />;
    case 'Evening':
      return <Sunset className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />;
  }
}

/**
 * Displays Gemini-generated executive summary and Morning / Afternoon / Evening
 * low-emission routine guidance with safe/high-risk indicators and quantified impact.
 */
export function RoutinePlannerSection({
  guidance,
  loading,
  error,
  copy,
  onRetry,
}: RoutinePlannerSectionProps) {
  return (
    <section
      id="daily-plan"
      aria-labelledby="routine-plan-heading"
      aria-live="polite"
      className="space-y-4"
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
            {Array.from({ length: 3 }).map((_, idx) => (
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

      {!loading && !error && guidance && (
        <div className="space-y-4">
          {/* Executive Summary Banner */}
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

          {/* 3-Period Routine Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {guidance.routinePlan.map((windowItem) => {
              const riskStyle = getRiskVisuals(windowItem.riskLevel);
              const RiskIcon = riskStyle.icon;

              return (
                <article
                  key={windowItem.period}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2 min-w-0">
                        {renderPeriodIcon(windowItem.period)}
                        <h3 className="text-base font-bold text-slate-900">
                          {windowItem.period}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border ${riskStyle.bgClass} ${riskStyle.textClass} ${riskStyle.borderClass} shrink-0`}
                      >
                        <RiskIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{windowItem.riskLabel}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-500">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{windowItem.timeWindow}</span>
                    </div>

                    <p className="text-sm font-semibold text-slate-900 leading-snug">
                      {windowItem.headline}
                    </p>

                    <p className="text-sm text-slate-600 leading-relaxed">
                      {windowItem.outdoorGuidance}
                    </p>

                    <dl className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                      <div>
                        <dt className="font-semibold text-slate-800">
                          {copy.commuteShiftLabel}
                        </dt>
                        <dd className="text-slate-600 mt-0.5 leading-relaxed">
                          {windowItem.commuteAction}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-slate-800">
                          {copy.tripChainingLabel}
                        </dt>
                        <dd className="text-slate-600 mt-0.5 leading-relaxed">
                          {windowItem.tripChainingTip}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Quantified Why & Direct Impact Footer */}
                  <div className="pt-3 border-t border-slate-100 space-y-1">
                    <p className="text-xs font-semibold text-teal-800">
                      {copy.whyAndImpactLabel}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {windowItem.whyItMatters}
                    </p>
                    <p className="text-xs font-mono font-semibold text-slate-900 pt-0.5">
                      {windowItem.estimatedImpact}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
