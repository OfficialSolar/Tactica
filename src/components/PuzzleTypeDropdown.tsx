import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Crown,
  Filter,
  Flag,
  GitFork,
  Pin,
  Shield,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { PuzzleCategoryFilter } from '../types/chess';

export const PUZZLE_CATEGORY_OPTIONS: Array<{
  value: PuzzleCategoryFilter;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'all', label: 'All Types', shortLabel: 'All', icon: Filter },
  { value: 'blunders', label: 'Blunders', shortLabel: 'Blunders', icon: Zap },
  { value: 'advanced', label: 'Advanced', shortLabel: 'Advanced', icon: Sparkles },
  { value: 'forks', label: 'Forks', shortLabel: 'Forks', icon: GitFork },
  { value: 'pins', label: 'Pins & X-Rays', shortLabel: 'Pins', icon: Pin },
  { value: 'mates', label: 'Checkmates', shortLabel: 'Mates', icon: Crown },
  { value: 'endgames', label: 'Endgames', shortLabel: 'Endgames', icon: Flag },
  { value: 'saves', label: 'Draw Saves', shortLabel: 'Saves', icon: Shield },
];

interface PuzzleTypeDropdownProps {
  value: PuzzleCategoryFilter;
  onChange: (next: PuzzleCategoryFilter) => void;
  compact?: boolean;
  fullWidth?: boolean;
  align?: 'left' | 'right';
}

export const PuzzleTypeDropdown: React.FC<PuzzleTypeDropdownProps> = React.memo(
  ({ value, onChange, compact = false, fullWidth = false, align = 'right' }) => {
    const [open, setOpen] = useState(false);
    const wrapRef = useRef<HTMLDivElement | null>(null);

    const activeOpt =
      PUZZLE_CATEGORY_OPTIONS.find((o) => o.value === value) ?? PUZZLE_CATEGORY_OPTIONS[0];
    const ActiveIcon = activeOpt.icon;
    const isFiltered = value !== 'all';

    useEffect(() => {
      if (!open) return;
      const handlePointer = (e: PointerEvent) => {
        if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
          setOpen(false);
        }
      };
      const handleKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          setOpen(false);
        }
      };
      document.addEventListener('pointerdown', handlePointer);
      document.addEventListener('keydown', handleKey, true);
      return () => {
        document.removeEventListener('pointerdown', handlePointer);
        document.removeEventListener('keydown', handleKey, true);
      };
    }, [open]);

    return (
      <div ref={wrapRef} className={`relative ${fullWidth ? 'w-full' : 'shrink-0'}`}>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`Puzzle type filter: ${activeOpt.label}`}
          onClick={(e) => {
            e.currentTarget.blur();
            setOpen((v) => !v);
          }}
          className={`inline-flex items-center justify-between gap-1.5 rounded-lg border font-medium transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
            fullWidth ? 'w-full px-3 ' : ''
          }${
            compact ? 'h-8 px-2.5 text-[11px]' : 'h-[34px] px-2.5 text-xs'
          } ${
            isFiltered
              ? 'border-[#2F6F4E]/45 bg-[#2F6F4E]/10 text-[#1F4F37] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-[#E4E7EC] dark:border-[#262C36] bg-[#F4F5F4] dark:bg-[#0E1116] text-[#374151] dark:text-[#C9D1D9] hover:border-[#C5CBD3] dark:hover:border-[#3A424E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <ActiveIcon
              className={`w-3.5 h-3.5 shrink-0 ${
                isFiltered ? 'text-[#2F6F4E] dark:text-emerald-400' : 'opacity-70'
              }`}
            />
            {(!compact || fullWidth) && (
              <span className="text-[#6B7280] dark:text-[#8B949E] font-normal">
                {fullWidth ? 'Puzzle type:' : 'Type:'}
              </span>
            )}
            <span className="font-semibold truncate">
              {fullWidth ? activeOpt.label : activeOpt.shortLabel}
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 opacity-65 shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label="Puzzle type"
            className={`absolute top-full mt-1.5 z-50 ${
              fullWidth ? 'w-full min-w-[200px]' : 'min-w-[184px]'
            } rounded-xl bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A313C] shadow-[0_14px_36px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.65)] p-1.5 animate-dropdown-in ${
              align === 'left' ? 'left-0 origin-top-left' : 'right-0 origin-top-right'
            }`}
          >
            {PUZZLE_CATEGORY_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setOpen(false);
                    onChange(opt.value);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2F6F4E]/10 dark:bg-emerald-500/15 text-[#1F4F37] dark:text-emerald-200 font-semibold'
                      : 'text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#21262D]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-[#2F6F4E] dark:text-emerald-400' : 'opacity-65'
                      }`}
                    />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {active && (
                    <Check className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
            {isFiltered && (
              <div className="mt-1 pt-1 border-t border-[#ECEEEB] dark:border-[#262C36]">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onChange('all');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#21262D] transition-colors cursor-pointer"
                >
                  <Target className="w-3 h-3" />
                  <span>Reset to All Types</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);

PuzzleTypeDropdown.displayName = 'PuzzleTypeDropdown';
