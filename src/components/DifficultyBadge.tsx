import React, { useState, useRef, useEffect } from 'react';
import { Difficulty } from '../types/chess';

interface DifficultyBadgeProps {
  difficulty: Difficulty;
  elo: number;
  depthLabel: string;
  align?: 'left' | 'right' | 'center';
}

const BADGE_STYLES: Record<Difficulty, { label: string; classes: string }> = {
  easy: {
    label: 'Easy',
    classes:
      'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-600/20 dark:border-emerald-400/25',
  },
  medium: {
    label: 'Medium',
    classes:
      'bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300 border-amber-600/20 dark:border-amber-400/25',
  },
  hard: {
    label: 'Hard',
    classes:
      'bg-rose-500/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300 border-rose-600/20 dark:border-rose-400/25',
  },
};

export const DifficultyBadge: React.FC<DifficultyBadgeProps> = ({
  difficulty,
  elo,
  depthLabel,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const style = BADGE_STYLES[difficulty];

  const alignClass =
    align === 'left'
      ? 'left-0 origin-top-left'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2 origin-top'
      : 'right-0 origin-top-right';

  const caretClass =
    align === 'left'
      ? 'left-4'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'right-4';

  // Close mobile tap tooltip when tapping outside
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-describedby="difficulty-elo-tooltip"
        aria-expanded={open}
        className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold tracking-tight rounded-md border transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:focus-visible:ring-emerald-400/50 whitespace-nowrap shrink-0 ${style.classes}`}
      >
        {style.label}
      </button>

      <div
        id="difficulty-elo-tooltip"
        role="tooltip"
        className={`pointer-events-none absolute top-full mt-2 z-50 w-max min-w-[156px] max-w-[calc(100vw-24px)] rounded-lg bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#111827] px-3 py-2 shadow-lg transition-all duration-150 ease-out ${alignClass} ${
          open
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 -translate-y-1 scale-95'
        }`}
      >
        <div className="text-xs font-semibold tabular-nums leading-snug">
          Approx. {elo} Elo
        </div>
        <div className="text-[11px] text-slate-300 dark:text-slate-600 mt-0.5 leading-snug">
          {depthLabel}
        </div>
        {/* Subtle upward caret */}
        <span
          aria-hidden="true"
          className={`absolute -top-1 h-2 w-2 rotate-45 bg-[#111827] dark:bg-[#F3F4F6] ${caretClass}`}
        />
      </div>
    </div>
  );
};
