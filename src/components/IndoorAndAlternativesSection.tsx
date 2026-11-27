import { memo, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AirQualityGuidance } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';

export interface IndoorAndAlternativesSectionProps {
  guidance: AirQualityGuidance | null;
  loading: boolean;
  copy: UiCopy;
}

/**
 * Displays Indoor Air Quality (IAQ) Action Hacks tailored to air purifier status
 * alongside Sustainable Alternatives with quantified "Why & Direct Impact" metrics.
 */
function IndoorAndAlternativesSectionComponent({
  guidance,
  loading,
  copy,
}: IndoorAndAlternativesSectionProps): ReactNode {
  if (loading) {
    return (
      <section
        id="indoor-care"
        role="status"
        aria-busy="true"
        aria-label="Loading indoor air quality hacks and sustainable alternatives"
        className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-2 gap-6 animate-pulse"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-80 space-y-4">
          <div className="h-5 w-48 bg-slate-200 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-80 space-y-4">
          <div className="h-5 w-56 bg-slate-200 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
          <div className="h-16 bg-slate-100 rounded" />
        </div>
      </section>
    );
  }

  if (!guidance) {
    return null;
  }

  return (
    <section
      id="indoor-care"
      aria-label={copy.indoorSectionTitle}
      aria-busy="false"
      className="scroll-mt-20 grid grid-cols-1 lg:grid-cols-2 gap-6"
    >
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">{copy.indoorSectionTitle}</h2>

        <ol className="divide-y divide-slate-100">
          {guidance.indoorHacks.map((hack, index) => (
            <li
              key={`${hack.title}-${index}`}
              className="py-4 first:pt-1 last:pb-0 space-y-2"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-bold text-slate-900">
                  {String(index + 1).padStart(2, '0')}. {hack.title}
                </h3>
                <span className="text-xs font-mono text-slate-500 shrink-0">
                  {hack.timing}
                </span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{hack.action}</p>
              <div className="text-xs text-slate-600 pt-1">
                <span className="font-semibold text-teal-800">
                  {copy.whyAndImpactLabel}:{' '}
                </span>
                <span>{hack.whyItMatters}</span>
                {hack.estimatedImpact && (
                  <>
                    <span className="mx-1.5 text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {hack.estimatedImpact}
                    </span>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          {copy.alternativesSectionTitle}
        </h2>

        <ul className="divide-y divide-slate-100">
          {guidance.sustainableAlternatives.map((alt, index) => (
            <li
              key={`${alt.cleanerSwap}-${index}`}
              className="py-4 first:pt-1 last:pb-0 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500 line-through decoration-slate-400">
                  {alt.currentHabit}
                </span>
                <ArrowRight
                  className="w-4 h-4 text-teal-700 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-bold text-slate-900">{alt.cleanerSwap}</span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-teal-800">
                  {copy.whyAndImpactLabel}:{' '}
                </span>
                {alt.whyItMatters}
              </p>

              <p className="text-xs font-mono font-semibold text-slate-900">
                {alt.estimatedImpact}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export const IndoorAndAlternativesSection = memo(IndoorAndAlternativesSectionComponent);
