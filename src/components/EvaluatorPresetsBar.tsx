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
      className="bg-white border-b border-slate-200"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xs font-semibold text-slate-600">
              {copy.presetsHeading}
            </h2>
            <div
              role="group"
              aria-label={copy.languageLabel}
              className="inline-flex lg:hidden items-center p-1 bg-slate-100 rounded-lg shrink-0"
            >
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => onLanguageChange('en')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={language === 'hi'}
                onClick={() => onLanguageChange('hi')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  language === 'hi'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिंदी
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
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
                      ? 'bg-teal-50/80 border-teal-600 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-100/80'
                  }`}
                >
                  <span className="block text-sm font-semibold leading-snug truncate">
                    {language === 'hi' ? preset.titleHi : preset.titleEn}
                  </span>
                  <span className="block text-xs text-slate-600 mt-0.5 truncate">
                    {language === 'hi' ? preset.subtitleHi : preset.subtitleEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hidden lg:flex flex-col items-end gap-1.5 shrink-0 pl-4 border-l border-slate-200">
          <span className="text-xs font-semibold text-slate-600">
            {copy.languageLabel}
          </span>
          <div
            role="group"
            aria-label={copy.languageLabel}
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              aria-pressed={language === 'en'}
              onClick={() => onLanguageChange('en')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
            <button
              type="button"
              aria-pressed={language === 'hi'}
              onClick={() => onLanguageChange('hi')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                language === 'hi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export const EvaluatorPresetsBar = memo(EvaluatorPresetsBarComponent);
