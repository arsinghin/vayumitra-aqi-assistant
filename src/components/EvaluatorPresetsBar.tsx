import { memo, type ReactNode } from 'react';
import type { EvaluatorPreset, LanguageCode } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';

export interface EvaluatorPresetsBarProps {
  presets: readonly EvaluatorPreset[];
  activePresetId: string | null;
  language: LanguageCode;
  copy: UiCopy;
  onSelectPreset: (preset: EvaluatorPreset) => void;
  onLanguageChange: (language: LanguageCode) => void;
}

/**
 * Top workspace bar containing the 4 one-click Evaluator Sample Scenarios and
 * the bilingual English / Hindi segmented switch.
 */
function EvaluatorPresetsBarComponent({
  presets,
  activePresetId,
  language,
  copy,
  onSelectPreset,
  onLanguageChange,
}: EvaluatorPresetsBarProps): ReactNode {
  return (
    <section
      aria-label={copy.presetsHeading}
      className="bg-card border-b border-line transition-colors"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2.5 items-center">
        <h2 className="col-start-1 row-start-1 text-xs font-semibold text-ink-muted">
          {copy.presetsHeading}
        </h2>

        <div className="col-start-2 row-start-1 lg:row-span-2 flex flex-col items-end justify-center gap-1.5 shrink-0 lg:pl-4 lg:border-l lg:border-line">
          <span className="hidden lg:inline text-xs font-semibold text-ink-muted">
            {copy.languageLabel}
          </span>
          <div
            role="group"
            aria-label={copy.languageLabel}
            className="inline-flex items-center p-1 bg-subtle rounded-lg shrink-0"
          >
            <button
              type="button"
              aria-pressed={language === 'en'}
              onClick={() => onLanguageChange('en')}
              className={`px-3 lg:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'en'
                  ? 'bg-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              English
            </button>
            <button
              type="button"
              aria-pressed={language === 'hi'}
              onClick={() => onLanguageChange('hi')}
              className={`px-3 lg:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'hi'
                  ? 'bg-card text-ink shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 lg:col-start-1 row-start-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 min-w-0">
          {presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset)}
                className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-selected border-accent-border text-ink'
                    : 'bg-subtle/70 border-line text-ink hover:border-line-strong hover:bg-subtle'
                }`}
              >
                <span className="block text-sm font-semibold leading-snug truncate">
                  {language === 'hi' ? preset.titleHi : preset.titleEn}
                </span>
                <span className="block text-xs text-ink-muted mt-0.5 truncate">
                  {language === 'hi' ? preset.subtitleHi : preset.subtitleEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export const EvaluatorPresetsBar = memo(EvaluatorPresetsBarComponent);
