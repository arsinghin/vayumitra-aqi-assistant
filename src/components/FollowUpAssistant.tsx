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
      className="scroll-mt-20 bg-card border border-line rounded-xl p-6 space-y-5 transition-colors"
    >
      <div className="space-y-1">
        <h2 id="qa-heading" className="text-lg font-bold tracking-tight text-ink">
          {copy.qaSectionTitle}
        </h2>
        <p className="text-sm text-ink-secondary">{copy.qaSectionSubtitle}</p>
      </div>

      {/* Quick question starters */}
      <div className="flex flex-wrap gap-2">
        {copy.quickQuestions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={asking || disabled}
            onClick={() => handleQuickAsk(q)}
            className="text-left text-xs font-medium text-ink-secondary bg-subtle/70 hover:bg-subtle hover:text-ink border border-line rounded-lg px-3 py-2 transition-colors disabled:opacity-50 cursor-pointer"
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
          <p className="text-xs text-ink-muted py-2">{copy.qaEmptyPrompt}</p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg px-4 py-3 text-sm leading-relaxed ${
              msg.role === 'user'
                ? 'bg-subtle text-ink ml-6 sm:ml-16'
                : 'bg-selected border border-line-selected text-ink mr-2 sm:mr-10'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted mb-1">
              <span className="font-semibold text-ink-secondary">
                {msg.role === 'user' ? copy.userRoleLabel : copy.brand}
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
            className="rounded-lg bg-subtle/70 border border-line px-4 py-3 text-xs text-ink-secondary"
          >
            {copy.qaThinking}
          </div>
        )}

        {askError && (
          <p role="alert" className="text-xs text-naqi-verypoor-ink font-medium">
            {askError}
          </p>
        )}
      </div>

      {/* Question Input Form */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="qa-question-input"
            className="text-xs font-semibold text-ink-secondary"
          >
            {copy.qaInputLabel}
          </label>
          <span className="text-[11px] font-mono tabular-nums text-ink-muted">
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
            className="flex-1 px-3.5 py-2.5 text-sm bg-canvas border border-line-strong rounded-lg text-ink placeholder:text-ink-muted focus:bg-card focus:border-accent-border transition-colors disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={asking || disabled || question.trim().length < MIN_QUESTION_LEN}
            aria-busy={asking}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-action-ink bg-action hover:bg-action-hover disabled:bg-action-disabled disabled:text-action-disabled-ink disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
