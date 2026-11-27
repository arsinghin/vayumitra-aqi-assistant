import { memo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import type { UiCopy } from '../data/i18n';

export interface HeaderProps {
  copy: UiCopy;
  refreshing: boolean;
  showIndoorCare: boolean;
  onRefresh: () => void;
}

/**
 * Top navigation header adhering strictly to a clean 3-zone contract:
 * Brand wordmark — concise single-line section links — 1 primary action button.
 * Conditionally reveals Indoor Care only after an Action Plan has been generated.
 */
function HeaderComponent({
  copy,
  refreshing,
  showIndoorCare,
  onRefresh,
}: HeaderProps): ReactNode {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#air-quality"
          className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {copy.brand}
        </a>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#air-quality"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navAirQuality}
          </a>
          <a
            href="#daily-plan"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navDailyPlan}
          </a>
          {showIndoorCare && (
            <a
              href="#indoor-care"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navIndoorCare}
            </a>
          )}
          <a
            href="#ask-assistant"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navAskAssistant}
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-busy={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{refreshing ? copy.refreshing : copy.refreshLiveAqi}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export const Header = memo(HeaderComponent);
