import { memo, useState, type ReactNode } from 'react';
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

  const handleCopy = async (): Promise<void> => {
    if (!bulletin) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(bulletin.shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPY_FEEDBACK_RESET_MS);
    } catch {
      // Fallback for restricted iframe clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = bulletin.shareText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const succeeded = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (succeeded) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPY_FEEDBACK_RESET_MS);
      } else {
        setCopyError('Unable to copy automatically. Please select and copy the text manually.');
      }
    }
  };

  if (loading) {
    return (
      <section
        role="status"
        aria-busy="true"
        aria-label="Loading community smog bulletin"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 animate-pulse"
      >
        <div className="h-5 w-60 bg-slate-200 rounded" />
        <div className="h-16 bg-slate-100 rounded" />
      </section>
    );
  }

  if (!bulletin) {
    return null;
  }

  return (
    <section
      aria-labelledby="bulletin-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <p className="text-xs font-semibold text-teal-800">
            {copy.bulletinSectionTitle}
          </p>
          <h2
            id="bulletin-heading"
            className="text-lg font-bold text-slate-900 mt-0.5"
          >
            {bulletin.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              <span>{copy.copiedBulletin}</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-slate-700" aria-hidden="true" />
              <span>{copy.copyBulletin}</span>
            </>
          )}
        </button>
      </div>

      <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
        {bulletin.safeWindowSummary && (
          <p className="font-semibold text-slate-900">
            {bulletin.safeWindowSummary}
          </p>
        )}
        <p>{bulletin.advisorySummary}</p>

        {bulletin.communityActions.length > 0 && (
          <ul className="space-y-1.5 pt-2 border-t border-slate-100 list-disc pl-5 text-slate-700">
            {bulletin.communityActions.map((action, idx) => (
              <li key={idx}>{action}</li>
            ))}
          </ul>
        )}
      </div>

      {copyError && (
        <p role="alert" className="text-xs text-rose-700">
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
