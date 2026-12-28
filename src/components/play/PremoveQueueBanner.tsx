import React from 'react';
import { X } from 'lucide-react';
import { PremoveItem } from '../../types/chess';

interface PremoveQueueBannerProps {
  queue: PremoveItem[];
  onClear: () => void;
}

export const PremoveQueueBanner: React.FC<PremoveQueueBannerProps> = React.memo(
  ({ queue, onClear }) => {
    if (queue.length === 0) return null;
    const summary = queue
      .slice(0, 3)
      .map((m) => `${m.from}-${m.to}${m.promotion ? m.promotion.toUpperCase() : ''}`)
      .join(' · ');
    const extra = queue.length > 3 ? ` +${queue.length - 3}` : '';

    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-sky-500/12 dark:bg-sky-400/14 border border-sky-500/25 text-xs text-sky-900 dark:text-sky-100"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold shrink-0 tabular-nums">
            {queue.length === 1 ? 'Premove queued' : `${queue.length} premoves queued`}
          </span>
          <span className="font-mono text-[11px] opacity-80 truncate">
            {summary}
            {extra}
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label="Cancel queued premoves"
          className="inline-flex items-center gap-1 min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-500/15 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>Clear</span>
        </button>
      </div>
    );
  }
);

PremoveQueueBanner.displayName = 'PremoveQueueBanner';
