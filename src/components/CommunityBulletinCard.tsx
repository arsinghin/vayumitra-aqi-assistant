import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CommunityBulletin } from '../types/airQuality';
import type { UiCopy } from '../data/i18n';

const COPY_FEEDBACK_RESET_MS = 2_500;

export interface CommunityBulletinCardProps {
  bulletin: CommunityBulletin | null;
  loading: boolean;
  copy: UiCopy;
}

/**
 * Shareable Community / RWA Smog Bulletin with one-click clipboard copy
 * and polite ARIA announcement on copy confirmation.
 */
function CommunityBulletinCardComponent({
  bulletin,
  loading,
  copy,
}: CommunityBulletinCardProps): ReactNode {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleCopiedReset = (): void => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    setCopied(true);
    resetTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      resetTimerRef.current = null;
    }, COPY_FEEDBACK_RESET_MS);
  };

  const handleCopy = async (): Promise<void> => {
    if (!bulletin) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(bulletin.shareText);
      scheduleCopiedReset();
    } catch {
      // Fallback for restricted iframe clipboard contexts
      let succeeded = false;
      const textarea = document.createElement('textarea');
      textarea.value = bulletin.shareText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      try {
        textarea.select();
        succeeded =
          typeof document.execCommand === 'function' && document.execCommand('copy');
      } catch {
        succeeded = false;
      } finally {
        document.body.removeChild(textarea);
      }
      if (succeeded) {
        scheduleCopiedReset();
      } else {
        setCopyError(copy.copyManualFallbackError);
      }
    }
  };

  if (loading) {
    return (
      <section
        role="status"
        aria-busy="true"
        aria-label="Loading community smog bulletin"
        className="bg-card border border-line rounded-xl p-6 space-y-3 animate-pulse"
      >
        <div className="h-5 w-60 bg-subtle rounded" />
        <div className="h-16 bg-subtle/70 rounded" />
      </section>
    );
  }

  if (!bulletin) {
    return null;
  }

  return (
    <section
      aria-labelledby="bulletin-heading"
      className="bg-card border border-line rounded-xl p-6 space-y-4 transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
        <div>
          <p className="text-xs font-semibold text-accent">{copy.bulletinSectionTitle}</p>
          <h2 id="bulletin-heading" className="text-lg font-bold text-ink mt-0.5">
            {bulletin.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-ink bg-subtle hover:bg-selected border border-line-strong rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-naqi-good-ink" aria-hidden="true" />
              <span>{copy.copiedBulletin}</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
              <span>{copy.copyBulletin}</span>
            </>
          )}
        </button>
      </div>

      <div className="space-y-3 text-sm text-ink-secondary leading-relaxed">
        {bulletin.safeWindowSummary && (
          <p className="font-semibold text-ink">{bulletin.safeWindowSummary}</p>
        )}
        <p>{bulletin.advisorySummary}</p>

        {bulletin.communityActions.length > 0 && (
          <ul className="space-y-1.5 pt-2 border-t border-line list-disc pl-5 text-ink-secondary">
            {bulletin.communityActions.map((action, idx) => (
              <li key={idx}>{action}</li>
            ))}
          </ul>
        )}
      </div>

      {copyError && (
        <p role="alert" className="text-xs text-naqi-verypoor-ink">
          {copyError}
        </p>
      )}

      <span className="sr-only" aria-live="polite">
        {copied ? copy.copiedBulletin : ''}
      </span>
    </section>
  );
}

export const CommunityBulletinCard = memo(CommunityBulletinCardComponent);
