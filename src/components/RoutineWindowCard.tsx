import { memo, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type { RiskLevel, RoutineWindowGuidance } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';

interface RiskVisualStyle {
  textClass: string;
  bgClass: string;
  borderClass: string;
  icon: typeof CheckCircle2;
}

function getRiskVisuals(risk: RiskLevel): RiskVisualStyle {
  switch (risk) {
    case 'safe':
      return {
        textClass: 'text-naqi-good-ink',
        bgClass: 'bg-naqi-good-tint',
        borderClass: 'border-naqi-good-border',
        icon: CheckCircle2,
      };
    case 'caution':
      return {
        textClass: 'text-naqi-moderate-ink',
        bgClass: 'bg-naqi-moderate-tint',
        borderClass: 'border-naqi-moderate-border',
        icon: AlertTriangle,
      };
    case 'high_risk':
      return {
        textClass: 'text-naqi-verypoor-ink',
        bgClass: 'bg-naqi-verypoor-tint',
        borderClass: 'border-naqi-verypoor-border',
        icon: ShieldAlert,
      };
  }
}

function renderPeriodIcon(period: RoutineWindowGuidance['period']): ReactNode {
  switch (period) {
    case 'Morning':
      return <Sunrise className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />;
    case 'Afternoon':
      return <Sun className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />;
    case 'Evening':
      return <Sunset className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />;
  }
}

export interface RoutineWindowCardProps {
  windowItem: RoutineWindowGuidance;
  copy: UiCopy;
}

/**
 * Displays a single Morning / Afternoon / Evening guidance card with risk badge,
 * commute shift, trip-chaining advice, and quantified Why & Direct Impact footer.
 */
function RoutineWindowCardComponent({
  windowItem,
  copy,
}: RoutineWindowCardProps): ReactNode {
  const riskStyle = getRiskVisuals(windowItem.riskLevel);
  const RiskIcon = riskStyle.icon;

  return (
    <article className="bg-card border border-line rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
          <div className="flex items-center gap-2 min-w-0">
            {renderPeriodIcon(windowItem.period)}
            <h3 className="text-base font-bold text-ink">{windowItem.period}</h3>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border ${riskStyle.bgClass} ${riskStyle.textClass} ${riskStyle.borderClass} shrink-0`}
          >
            <RiskIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{windowItem.riskLabel}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-ink-muted">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{windowItem.timeWindow}</span>
        </div>

        <p className="text-sm font-semibold text-ink leading-snug">
          {windowItem.headline}
        </p>
        <p className="text-sm text-ink-secondary leading-relaxed">
          {windowItem.outdoorGuidance}
        </p>

        <dl className="space-y-2.5 pt-2 border-t border-line text-xs">
          <div>
            <dt className="font-semibold text-ink">{copy.commuteShiftLabel}</dt>
            <dd className="text-ink-secondary mt-0.5 leading-relaxed">
              {windowItem.commuteAction}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-ink">{copy.tripChainingLabel}</dt>
            <dd className="text-ink-secondary mt-0.5 leading-relaxed">
              {windowItem.tripChainingTip}
            </dd>
          </div>
        </dl>
      </div>

      <div className="pt-3 border-t border-line space-y-1">
        <p className="text-xs font-semibold text-accent">{copy.whyAndImpactLabel}</p>
        <p className="text-xs text-ink-secondary leading-relaxed">
          {windowItem.whyItMatters}
        </p>
        <p className="text-xs font-mono font-semibold text-ink pt-0.5">
          {windowItem.estimatedImpact}
        </p>
      </div>
    </article>
  );
}

export const RoutineWindowCard = memo(RoutineWindowCardComponent);
