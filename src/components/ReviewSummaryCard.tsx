import React from 'react';
import { GameReviewSummary, MoveClassification } from '../types/chess';
import { CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../utils/moveClassification';
import { MoveIcon } from './MoveIcon';

interface ReviewSummaryCardProps {
  summary: GameReviewSummary;
  whiteLabel?: string;
  blackLabel?: string;
  compact?: boolean;
}

export const MoveBadgeGlyph: React.FC<{
  classification: MoveClassification;
  sizeClass?: string;
}> = React.memo(({ classification, sizeClass = 'w-4 h-4' }) => {
  return (
    <MoveIcon
      classification={classification}
      className={`${sizeClass} shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]`}
    />
  );
});

MoveBadgeGlyph.displayName = 'MoveBadgeGlyph';

export const ReviewSummaryCard: React.FC<ReviewSummaryCardProps> = React.memo(({
  summary,
  whiteLabel = 'White',
  blackLabel = 'Black',
  compact = false,
}) => {
  const formatAcc = (val: number | null) =>
    val === null ? '—' : `${val.toFixed(1)}%`;

  // Always show core classes, and show zero rows lightly so layout is predictable and scannable
  const visibleClasses = compact
    ? CLASSIFICATION_ORDER.filter(
        (cls) =>
          cls === 'brilliant' ||
          cls === 'great' ||
          cls === 'best' ||
          cls === 'book' ||
          cls === 'inaccuracy' ||
          cls === 'mistake' ||
          cls === 'miss' ||
          cls === 'blunder' ||
          summary.counts.w[cls] > 0 ||
          summary.counts.b[cls] > 0
      )
    : CLASSIFICATION_ORDER;

  return (
    <div className="space-y-3">
      {/* Accuracy Header */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-[#F6F7F5] dark:bg-[#0E1116] px-3 py-2.5 border border-[#E9ECEF] dark:border-[#242B35]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-[2px] bg-white border border-slate-400 shrink-0"
            />
            <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E] truncate">
              {whiteLabel}
            </span>
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] mt-0.5">
            {formatAcc(summary.whiteAccuracy)}
          </div>
        </div>

        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#6E7681]">
          Accuracy
        </span>

        <div className="min-w-0 text-right">
          <div className="flex items-center justify-end gap-1.5">
            <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E] truncate">
              {blackLabel}
            </span>
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-[2px] bg-[#1E242B] border border-slate-600 shrink-0"
            />
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] mt-0.5">
            {formatAcc(summary.blackAccuracy)}
          </div>
        </div>
      </div>

      {/* Classification Breakdown Rows */}
      <div className="divide-y divide-[#F0F2F0] dark:divide-[#1F2630] border border-[#E9ECEF] dark:border-[#242B35] rounded-xl overflow-hidden">
        {visibleClasses.map((cls) => {
          const meta = CLASSIFICATION_META[cls];
          const wCount = summary.counts.w[cls] ?? 0;
          const bCount = summary.counts.b[cls] ?? 0;
          const muted = wCount === 0 && bCount === 0;

          return (
            <div
              key={cls}
              className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-1.5 text-xs ${
                muted
                  ? 'opacity-45 bg-transparent'
                  : 'bg-white dark:bg-[#161B22]'
              }`}
            >
              <span className="font-mono font-semibold tabular-nums text-[#111827] dark:text-[#E6EDF3]">
                {wCount}
              </span>

              <span className="inline-flex items-center justify-center gap-1.5 min-w-[108px]">
                <MoveBadgeGlyph classification={cls} sizeClass="w-4 h-4 text-[9px]" />
                <span className="text-[11px] font-medium text-[#374151] dark:text-[#C9D1D9]">
                  {meta.label}
                </span>
              </span>

              <span className="text-right font-mono font-semibold tabular-nums text-[#111827] dark:text-[#E6EDF3]">
                {bCount}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

ReviewSummaryCard.displayName = 'ReviewSummaryCard';
