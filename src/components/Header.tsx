import { memo, type ReactNode } from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import type { UiCopy } from '../data/i18n';
import type { ThemeMode } from '../hooks/useTheme';

export const GITHUB_REPO_URL = 'https://github.com/arsinghin/vayumitra-aqi-assistant';

export interface HeaderProps {
  copy: UiCopy;
  refreshing: boolean;
  showIndoorCare: boolean;
  theme: ThemeMode;
  onRefresh: () => void;
  onToggleTheme: () => void;
}

/**
 * Top navigation header adhering strictly to a clean 3-zone contract:
 * Brand wordmark — concise single-line section links — right utility & refresh cluster.
 * Conditionally reveals Indoor Care only after an Action Plan has been generated.
 */
function HeaderComponent({
  copy,
  refreshing,
  showIndoorCare,
  theme,
  onRefresh,
  onToggleTheme,
}: HeaderProps): ReactNode {
  const isDark = theme === 'dark';
  const themeToggleLabel = isDark ? copy.switchToLightMode : copy.switchToDarkMode;

  return (
    <header className="sticky top-0 z-30 bg-card/95 backdrop-blur border-b border-line transition-colors">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#air-quality"
          className="text-xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
        >
          {copy.brand}
        </a>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-secondary"
        >
          <a
            href="#air-quality"
            className="hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navAirQuality}
          </a>
          <a
            href="#daily-plan"
            className="hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navDailyPlan}
          </a>
          {showIndoorCare && (
            <a
              href="#indoor-care"
              className="hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {copy.navIndoorCare}
            </a>
          )}
          <a
            href="#ask-assistant"
            className="hover:text-ink hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {copy.navAskAssistant}
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={copy.githubSourceLabel}
            title={copy.githubSourceLabel}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-line bg-card text-ink-secondary hover:bg-subtle hover:text-ink transition-colors shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-[18px] h-[18px]"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
              />
            </svg>
          </a>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={isDark}
            aria-label={themeToggleLabel}
            title={themeToggleLabel}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-line bg-card text-ink-secondary hover:bg-subtle hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-[18px] h-[18px] text-accent" aria-hidden="true" />
            ) : (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-line mx-0.5" />

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-busy={refreshing}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 h-10 text-sm font-medium text-action-ink bg-action hover:bg-action-hover disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
