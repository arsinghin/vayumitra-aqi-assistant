import { memo, useState, type FormEvent, type ReactNode } from 'react';
import { Send } from 'lucide-react';
import type { FollowUpMessage } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';
import { DEFAULT_MAX_INPUT_LENGTH, formatIstTimestamp } from '../utils/formatters';

export interface FollowUpAssistantProps {
  messages: FollowUpMessage[];
  asking: boolean;
  askError: string | null;
  disabled: boolean;
  copy: UiCopy;
  onAsk: (question: string) => Promise<void>;
}

const MAX_QUESTION_LEN = DEFAULT_MAX_INPUT_LENGTH;
const MIN_QUESTION_LEN = 3;

/**
 * Interactive context-aware Q&A assistant grounded in live city AQI readings
 * and household profile. Renders responses strictly as safe React text nodes.
 */
function FollowUpAssistantComponent({
  messages,
  asking,
  askError,
  disabled,
  copy,
  onAsk,
}: FollowUpAssistantProps): ReactNode {
  const [question, setQuestion] = useState('');

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || asking || disabled) return;
    setQuestion('');
    void onAsk(trimmed);
  };

  const handleQuickAsk = (promptText: string): void => {
    if (asking || disabled) return;
    void onAsk(promptText);
  };

  return (
    <section
      id="ask-assistant"
      aria-labelledby="qa-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="space-y-1">
        <h2
          id="qa-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          {copy.qaSectionTitle}
        </h2>
        <p className="text-sm text-slate-600">{copy.qaSectionSubtitle}</p>
      </div>

      {/* Quick question starters */}
      <div className="flex flex-wrap gap-2">
        {copy.quickQuestions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={asking || disabled}
            onClick={() => handleQuickAsk(q)}
            className="text-left text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation history */}
      <div
        aria-live="polite"
        aria-atomic="false"
        aria-busy={asking}
        className="space-y-3"
      >
        {messages.length === 0 && !asking && (
          <p className="text-xs text-slate-500 py-2">{copy.qaEmptyPrompt}</p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg px-4 py-3 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'bg-slate-100 text-slate-900 ml-6 sm:ml-16'
                : 'bg-teal-50/70 border border-teal-200/80 text-slate-900 mr-2 sm:mr-10'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
              <span className="font-semibold text-slate-700">
                {msg.role === 'user' ? 'You' : copy.brand}
              </span>
              <span className="font-mono tabular-nums">
                {formatIstTimestamp(msg.timestampIso)}
              </span>
            </div>
            <p className="whitespace-pre-line">{msg.text}</p>
          </div>
        ))}

        {asking && (
          <div
            role="status"
            className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-600"
          >
            {copy.qaThinking}
          </div>
        )}

        {askError && (
          <p role="alert" className="text-xs text-rose-700 font-medium">
            {askError}
          </p>
        )}
      </div>

      {/* Question Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="qa-question-input"
            className="text-xs font-semibold text-slate-700"
          >
            {copy.qaInputLabel}
          </label>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {question.length}/{MAX_QUESTION_LEN}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="qa-question-input"
            type="text"
            value={question}
            maxLength={MAX_QUESTION_LEN}
            disabled={asking || disabled}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={copy.qaInputPlaceholder}
            className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 transition-colors disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={asking || disabled || question.trim().length < MIN_QUESTION_LEN}
            aria-busy={asking}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{copy.qaSubmitBtn}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

export const FollowUpAssistant = memo(FollowUpAssistantComponent);
