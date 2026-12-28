import React from 'react';
import { Side } from '../types/chess';
import { evalToWhiteBarPercent, formatEvalScore } from '../utils/analysisTree';

interface EvalBarProps {
  scoreCp: number; // White's perspective
  mateIn: number | null;
  orientation: Side;
  disabled?: boolean;
  labelOverride?: string;
}

/**
 * Clean Chess.com-style vertical evaluation bar matching the reference design:
 * dark charcoal (#403D39) for Black, pure white (#FFFFFF) for White, sharp minimal radius,
 * bold compact score label anchored at the winning/equal side's end, zero middle divider line.
 */
export const EvalBar: React.FC<EvalBarProps> = React.memo(({
  scoreCp,
  mateIn,
  orientation,
  disabled = false,
  labelOverride,
}) => {
  const whitePct = disabled ? 50 : evalToWhiteBarPercent(scoreCp, mateIn);
  const label = disabled ? '—' : labelOverride ?? formatEvalScore(scoreCp, mateIn);

  // Equal (0.0) or White leading -> label sits on the White section in warm grey (#5C5A57)
  const whiteAhead = disabled ? true : mateIn !== null ? mateIn >= 0 && scoreCp >= 0 : scoreCp >= 0;

  // When oriented as White: White fill is at the BOTTOM, Black fill is at the TOP.
  // When oriented as Black: White fill is at the TOP, Black fill is at the BOTTOM.
  const whiteIsBottom = orientation === 'w';
  const showLabelAtBottom = (whiteIsBottom && whiteAhead) || (!whiteIsBottom && !whiteAhead);

  return (
    <div
      role="meter"
      aria-label={`Engine evaluation ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePct)}
      className="relative self-stretch w-full h-full rounded-md overflow-hidden border border-black/15 dark:border-white/15 bg-[#403D39] select-none"
    >
      {/* White fill */}
      <div
        className={`absolute left-0 right-0 bg-[#FFFFFF] transition-[height] duration-300 ease-out ${
          whiteIsBottom ? 'bottom-0 rounded-b-[5px]' : 'top-0 rounded-t-[5px]'
        }`}
        style={{ height: `${whitePct}%` }}
      />

      {/* Crisp centered score label anchored at the winning (or White when 0.0) end */}
      <span
        className={`pointer-events-none absolute left-0 right-0 z-10 text-center text-[9px] sm:text-[10px] font-bold tabular-nums leading-none tracking-tight ${
          showLabelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${whiteAhead ? 'text-[#5C5A57]' : 'text-[#FFFFFF]'}`}
      >
        {label}
      </span>
    </div>
  );
});

EvalBar.displayName = 'EvalBar';
