import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Lightbulb,
  Loader2,
  Microscope,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import {
  BoardStyle,
  DifficultyMode,
  Puzzle,
  PuzzleCategoryFilter,
  PuzzleDeckFilter,
  RefutationResult,
  SessionStats,
  Side,
} from '../types/chess';
import { getPostSolveCoachingBlurb } from '../data/motifBlurbs';
import { getDailyProgress } from '../utils/stats';
import { DifficultyBadge } from './DifficultyBadge';
import { PlayPhase } from './ControlPanel';
import { ShareExportMenu } from './ShareExportMenu';

interface ActiveDrill {
  motifKey: string;
  label: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

interface MobilePuzzleTopStripProps {
  mode: DifficultyMode;
  onModeChange: (mode: DifficultyMode) => void;
  categoryFilter: PuzzleCategoryFilter;
  onCategoryFilterChange: (category: PuzzleCategoryFilter) => void;
  deckFilter: PuzzleDeckFilter;
  savedCount: number;
  missedCount: number;
  dueReviewCount: number;
  isBookmarked: boolean;
  deckEmpty: boolean;
  onDeckFilterChange: (filter: PuzzleDeckFilter) => void;
  onToggleBookmark: () => void;
  boardStyle: BoardStyle;
  boardFen: string;
  orientation: Side;
  lastMove?: { from: string; to: string } | null;
  activeDrill: ActiveDrill | null;
  onExitDrill: () => void;
  puzzle: Puzzle | null;
  phase: PlayPhase;
  stats: SessionStats;
}

const MODE_OPTIONS: Array<{ value: DifficultyMode; short: string; label: string }> = [
  { value: 'easy', short: 'Easy', label: 'Easy' },
  { value: 'medium', short: 'Med', label: 'Medium' },
  { value: 'hard', short: 'Hard', label: 'Hard' },
  { value: 'adaptive', short: 'Auto', label: 'Adaptive' },
];

const CATEGORY_OPTIONS: Array<{ value: PuzzleCategoryFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'blunders', label: 'Blunders' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'forks', label: 'Forks' },
  { value: 'pins', label: 'Pins' },
  { value: 'mates', label: 'Mates' },
  { value: 'endgames', label: 'Endgames' },
  { value: 'saves', label: 'Saves' },
];

export const MobilePuzzleTopStrip: React.FC<MobilePuzzleTopStripProps> = ({
  mode,
  onModeChange,
  categoryFilter,
  onCategoryFilterChange,
  deckFilter,
  savedCount,
  missedCount,
  dueReviewCount,
  isBookmarked,
  deckEmpty,
  onDeckFilterChange,
  onToggleBookmark,
  boardStyle,
  boardFen,
  orientation,
  lastMove,
  activeDrill,
  onExitDrill,
  puzzle,
  phase,
  stats,
}) => {
  const daily = getDailyProgress(stats);
  const turnLabel = puzzle
    ? puzzle.turn === 'w'
      ? 'White to move'
      : 'Black to move'
    : deckEmpty && deckFilter !== 'all'
    ? deckFilter === 'review'
      ? 'All caught up'
      : deckFilter === 'saved'
      ? 'No saved puzzles'
      : 'No missed puzzles'
    : 'Loading...';

  return (
    <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px),var(--tactica-board-max,656px))] mx-auto mb-2 flex flex-col gap-1.5">
      {/* Row 1: Turn indicator + Daily Goal + Streak + Difficulty badge (right-aligned so Elo tooltip never clips) */}
      <div className="flex items-center justify-between gap-2 px-0.5 min-h-[28px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-3 h-3 rounded-[3px] border shrink-0 ${
              puzzle?.turn === 'b'
                ? 'bg-[#1E242B] border-slate-600'
                : 'bg-white border-slate-400'
            }`}
          />
          <span className="text-[13px] font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] truncate">
            {phase === 'loading' ? 'Loading puzzle...' : turnLabel}
          </span>
          {puzzle?.goal === 'draw-save' && phase !== 'loading' && (
            <span className="text-[11px] text-[#525866] dark:text-[#8B949E] truncate hidden xs:inline">
              · Saving move
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
              daily.completedToday
                ? 'bg-emerald-500/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300'
                : 'bg-[#ECEEEB] dark:bg-[#1F2630] text-[#525866] dark:text-[#9CA3AF]'
            }`}
            title={
              daily.streak > 0
                ? `Daily goal: ${daily.solvedToday}/${daily.goal} · ${daily.streak}d streak`
                : `Daily goal: ${daily.solvedToday}/${daily.goal}`
            }
          >
            {daily.completedToday && <CheckCircle2 className="w-3 h-3 shrink-0" />}
            <span>
              {daily.solvedToday}/{daily.goal}
            </span>
          </span>
          <span
            className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-[#374151] dark:text-[#C9D1D9]"
            title="Current streak"
          >
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            {stats.currentStreak}
          </span>
          {puzzle && (
            <>
              <ShareExportMenu
                fen={boardFen || puzzle.fen}
                orientation={orientation}
                boardStyle={boardStyle}
                lastMove={lastMove}
                filenamePrefix={`tactica-puzzle-${puzzle.motifKey}`}
                compact
                align="right"
              />
              <button
                type="button"
                onClick={onToggleBookmark}
                aria-pressed={isBookmarked}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark puzzle'}
                className={`min-w-[36px] h-9 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isBookmarked
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12'
                    : 'text-[#6B7280] dark:text-[#8B949E] hover:bg-[#ECEEEB] dark:hover:bg-[#1F2630]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>
              <DifficultyBadge
                difficulty={puzzle.difficulty}
                elo={puzzle.elo}
                depthLabel={puzzle.depthLabel}
                align="right"
              />
            </>
          )}
        </div>
      </div>

      {/* Row 2: Compact Difficulty Switcher OR Active Weakness Drill */}
      {activeDrill ? (
        <div className="flex items-center justify-between gap-2 px-2.5 h-10 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#242B35]">
          <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
            Drill: {activeDrill.label}
          </span>
          <button
            type="button"
            onClick={onExitDrill}
            aria-label="Exit weakness drill"
            className="w-9 h-9 -mr-1 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div
            role="radiogroup"
            aria-label="Puzzle difficulty"
            className="grid grid-cols-4 p-0.5 rounded-xl bg-[#ECEEEB]/80 dark:bg-[#161B22] border border-[#E4E7EC]/80 dark:border-[#242B35]"
          >
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={opt.label}
                  onClick={() => onModeChange(opt.value)}
                  className={`h-9 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#242B35] text-[#111827] dark:text-[#F0F3F7] shadow-xs font-semibold'
                      : 'text-[#525866] dark:text-[#8B949E]'
                  }`}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>

          <div
            role="radiogroup"
            aria-label="Puzzle deck filter"
            className="grid grid-cols-4 p-0.5 rounded-xl bg-[#ECEEEB]/80 dark:bg-[#161B22] border border-[#E4E7EC]/80 dark:border-[#242B35]"
          >
            {([
              { value: 'all', label: 'All', count: null, highlight: false },
              { value: 'review', label: 'Review', count: dueReviewCount, highlight: dueReviewCount > 0 },
              { value: 'saved', label: 'Saved', count: savedCount, highlight: false },
              { value: 'missed', label: 'Missed', count: missedCount, highlight: false },
            ] as const).map((item) => {
              const active = deckFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onDeckFilterChange(item.value)}
                  className={`h-9 px-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 ${
                    active
                      ? 'bg-white dark:bg-[#242B35] text-[#111827] dark:text-[#F0F3F7] shadow-xs font-semibold'
                      : 'text-[#525866] dark:text-[#8B949E]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.count !== null && item.count > 0 && (
                    <span
                      className={`text-[10px] font-mono tabular-nums px-1 rounded-full ${
                        item.highlight
                          ? 'bg-[#2F6F4E]/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300 font-semibold'
                          : 'opacity-75'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {deckFilter === 'all' && (
            <div
              role="radiogroup"
              aria-label="Puzzle category filter"
              className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {CATEGORY_OPTIONS.map((opt) => {
                const active = categoryFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onCategoryFilterChange(opt.value)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[#2F6F4E] text-white border-[#2F6F4E] dark:bg-emerald-600 dark:border-emerald-500'
                        : 'bg-white dark:bg-[#161B22] border-[#E4E7EC] dark:border-[#242B35] text-[#525866] dark:text-[#8B949E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface MobilePuzzleDockProps {
  phase: PlayPhase;
  puzzle: Puzzle | null;
  hintStage: 0 | 1 | 2;
  deckFilter?: PuzzleDeckFilter;
  deckEmpty?: boolean;
  hasPlayedMoves?: boolean;
  onDeckFilterChange?: (filter: PuzzleDeckFilter) => void;
  onHint: () => void;
  onRetry: () => void;
  onShowSolution: () => void;
  onNextPuzzle: () => void;
}

export const MobilePuzzleDock: React.FC<MobilePuzzleDockProps> = ({
  phase,
  puzzle,
  hintStage,
  deckFilter = 'all',
  deckEmpty = false,
  hasPlayedMoves = false,
  onDeckFilterChange,
  onHint,
  onRetry,
  onShowSolution,
  onNextPuzzle,
}) => {
  const isSolvedOrShown = phase === 'solved' || phase === 'solution-shown';
  const isBusy = phase === 'loading' || phase === 'showing-solution';
  const canHint = Boolean(puzzle) && (phase === 'solving' || phase === 'wrong') && hintStage < 2;
  const canRetry =
    Boolean(puzzle) &&
    phase !== 'loading' &&
    phase !== 'setup-animating' &&
    (hasPlayedMoves ||
      phase === 'wrong' ||
      phase === 'refuting' ||
      phase === 'solved' ||
      phase === 'solution-shown');
  const canShowSolution =
    Boolean(puzzle) && !isBusy && !isSolvedOrShown && phase !== 'opponent-replying';

  if (deckEmpty && deckFilter !== 'all' && onDeckFilterChange) {
    return (
      <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mt-2.5">
        <button
          type="button"
          onClick={() => onDeckFilterChange('all')}
          className="w-full h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
        >
          <span>Back to All Puzzles</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    );
  }

  return (
    <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mt-2.5 grid grid-cols-4 gap-1.5">
      <button
        type="button"
        onClick={onHint}
        disabled={!canHint || isBusy}
        className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] inline-flex items-center justify-center gap-1 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer"
      >
        <Lightbulb className="w-3.5 h-3.5 text-sky-500 shrink-0" />
        <span>{hintStage === 1 ? 'Target' : 'Hint'}</span>
      </button>
      <button
        type="button"
        onClick={onRetry}
        disabled={!canRetry || isBusy}
        className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] inline-flex items-center justify-center gap-1 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        <span>Retry</span>
      </button>
      <button
        type="button"
        onClick={onShowSolution}
        disabled={!canShowSolution}
        className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] inline-flex items-center justify-center gap-1 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5 shrink-0" />
        <span>Solve</span>
      </button>
      <button
        type="button"
        onClick={onNextPuzzle}
        disabled={phase === 'loading'}
        className={`h-11 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 active:scale-[0.98] transition cursor-pointer ${
          isSolvedOrShown
            ? 'bg-[#2F6F4E] text-white'
            : 'border border-[#2F6F4E]/35 bg-[#2F6F4E]/10 text-[#2F6F4E] dark:text-emerald-300 dark:border-emerald-500/35 dark:bg-emerald-500/12'
        }`}
      >
        <span>Next</span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
      </button>
    </div>
  );
};

interface MobilePuzzlePopupsProps {
  puzzle: Puzzle | null;
  phase: PlayPhase;
  statusMessage: string;
  lastPuzzleEloDelta: number | null;
  canScrub: boolean;
  viewPly: number;
  totalPlies: number;
  onScrubPly: (ply: number) => void;
  canSeeWhy: boolean;
  isAnalyzingRefutation: boolean;
  activeRefutation: RefutationResult | null;
  refutationPly: number;
  onSeeWhy: () => void;
  onExitRefutation: () => void;
  onRefutationScrub: (ply: number) => void;
  hintStage: 0 | 1 | 2;
  wrongAttemptCount?: number;
  onRetry: () => void;
  onNextPuzzle: () => void;
}

export const MobilePuzzlePopups: React.FC<MobilePuzzlePopupsProps> = ({
  puzzle,
  phase,
  statusMessage,
  lastPuzzleEloDelta,
  canScrub,
  viewPly,
  totalPlies,
  onScrubPly,
  canSeeWhy,
  isAnalyzingRefutation,
  activeRefutation,
  refutationPly,
  onSeeWhy,
  onExitRefutation,
  onRefutationScrub,
  hintStage,
  wrongAttemptCount = 0,
  onRetry,
  onNextPuzzle,
}) => {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const currentPopupKey = `${puzzle?.id ?? ''}-${phase}-${phase === 'wrong' ? wrongAttemptCount : 0}`;
  const isDismissed = dismissedKey === currentPopupKey;

  // Reset dismissal when moving to a new puzzle or phase
  useEffect(() => {
    if (dismissedKey && dismissedKey !== currentPopupKey) {
      setDismissedKey(null);
    }
  }, [currentPopupKey, dismissedKey]);

  const showHintPill = phase === 'solving' && hintStage >= 1 && Boolean(statusMessage);
  const showSolvedCard =
    (phase === 'solved' || phase === 'solution-shown') && !isDismissed && Boolean(puzzle);
  const showWrongCard = phase === 'wrong' && !isDismissed;
  const showRefutingCard = phase === 'refuting' && Boolean(activeRefutation);

  if (!showHintPill && !showSolvedCard && !showWrongCard && !showRefutingCard) {
    return null;
  }

  // Slim Hint Banner (in normal flow directly below the board so no squares are covered)
  if (showHintPill) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="lg:hidden w-full mt-2.5 flex justify-center animate-sheet-up"
      >
        <div className="w-full inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#111827]/95 dark:bg-[#F3F4F6]/95 text-white dark:text-[#111827] shadow-sm text-xs font-medium">
          <Lightbulb className="w-3.5 h-3.5 text-sky-400 dark:text-sky-600 shrink-0" />
          <span className="leading-snug">{statusMessage}</span>
        </div>
      </div>
    );
  }

  // Refutation ("See why") Card — rendered BELOW the board in normal flow so every square & arrow stays visible
  if (showRefutingCard && activeRefutation) {
    const evalLabel = activeRefutation.evalLabel;
    const refutationMoves = [activeRefutation.wrongMove, ...activeRefutation.replyLine];
    const totalRefPlies = refutationMoves.length;
    const isPositiveEval = activeRefutation.evalScore >= 0;
    const activePlyCaption =
      refutationPly >= 1
        ? activeRefutation.plyExplanations?.[refutationPly - 1] ?? activeRefutation.summary
        : activeRefutation.summary;

    return (
      <div className="lg:hidden w-full mt-2.5 animate-sheet-up">
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-rose-500/30 dark:border-rose-400/30 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Microscope className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                  Why {activeRefutation.wrongMove.san} fails
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tabular-nums shrink-0 ${
                    isPositiveEval
                      ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                      : 'bg-rose-500/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  }`}
                >
                  {evalLabel}
                </span>
              </div>
              {activeRefutation.headline && (
                <p className="mt-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  {activeRefutation.headline}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onExitRefutation}
              aria-label="Close refutation"
              className="w-9 h-9 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-[#374151] dark:text-[#C9D1D9] leading-relaxed">
            {activePlyCaption}
          </p>

          {activeRefutation.details && activeRefutation.details.length > 0 && refutationPly <= 1 && (
            <ul className="space-y-1 pl-3.5 list-disc text-[11px] text-[#525866] dark:text-[#9CA3AF] leading-relaxed">
              {activeRefutation.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}

          {/* Interactive move chips */}
          <div className="flex items-center flex-wrap gap-1 pt-2 border-t border-[#E4E7EC] dark:border-[#2A323E] font-mono text-[11px] tabular-nums">
            {refutationMoves.map((m, idx) => {
              const ply = idx + 1;
              const active = refutationPly === ply;
              return (
                <button
                  key={`${m.uci}-${idx}`}
                  type="button"
                  onClick={() => onRefutationScrub(ply)}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-rose-500/20 text-rose-900 dark:bg-rose-400/25 dark:text-rose-100 font-semibold'
                      : 'bg-[#F3F4F2] dark:bg-[#1F2630] text-[#4B5563] dark:text-[#9CA3AF]'
                  }`}
                >
                  {idx === 0 ? `${m.san}?` : m.san}
                </button>
              );
            })}
          </div>

          {activeRefutation.comparisonTip && (
            <p className="text-[11px] text-[#525866] dark:text-[#8B949E] italic leading-snug">
              Tip: {activeRefutation.comparisonTip}
            </p>
          )}

          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onRefutationScrub(Math.max(0, refutationPly - 1))}
                disabled={refutationPly <= 0}
                aria-label="Previous refutation move"
                className="w-10 h-10 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono tabular-nums text-[#525866] dark:text-[#8B949E] min-w-[34px] text-center">
                {refutationPly}/{totalRefPlies}
              </span>
              <button
                type="button"
                onClick={() => onRefutationScrub(Math.min(totalRefPlies, refutationPly + 1))}
                disabled={refutationPly >= totalRefPlies}
                aria-label="Next refutation move"
                className="w-10 h-10 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={onExitRefutation}
              className="flex-1 h-10 rounded-xl bg-[#2F6F4E] text-white text-xs font-semibold cursor-pointer"
            >
              Back to Puzzle
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Wrong Move Card (in normal flow below the board so nothing hides pieces)
  if (showWrongCard) {
    return (
      <div className="lg:hidden w-full mt-2.5 animate-sheet-up">
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-rose-500/30 dark:border-rose-400/30 shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                {statusMessage || 'Not the best move — try again'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedKey(currentPopupKey)}
              aria-label="Dismiss message"
              className="w-9 h-9 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] text-[#111827] dark:text-[#F0F3F7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              disabled={!canSeeWhy || isAnalyzingRefutation}
              onClick={onSeeWhy}
              className="h-11 rounded-xl bg-[#111827] dark:bg-[#F0F3F7] text-white dark:text-[#0E1116] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              {isAnalyzingRefutation ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Microscope className="w-3.5 h-3.5" />
                  See why
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Solved / Solution Shown Card (in normal flow below the board)
  if (showSolvedCard && puzzle) {
    const isSolved = phase === 'solved';
    const postSolveBlurb = getPostSolveCoachingBlurb(puzzle);
    return (
      <div className="lg:hidden w-full mt-2.5 animate-sheet-up">
        <div className="rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A323E] shadow-sm p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              {isSolved ? (
                <CheckCircle2 className="w-5 h-5 text-[#2F6F4E] dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Eye className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7]">
                    {isSolved ? 'Solved' : 'Solution Shown'}
                  </span>
                  {lastPuzzleEloDelta !== null && lastPuzzleEloDelta !== 0 && (
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        lastPuzzleEloDelta > 0
                          ? 'text-[#2F6F4E] dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {lastPuzzleEloDelta > 0 ? `+${lastPuzzleEloDelta}` : `−${Math.abs(lastPuzzleEloDelta)}`} Elo
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#525866] dark:text-[#8B949E] truncate">
                  {puzzle.motif} · {puzzle.depthLabel}
                </p>
                {postSolveBlurb && (
                  <p className="mt-1 text-[11px] text-[#525866] dark:text-[#9CA3AF] leading-snug">
                    {postSolveBlurb}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDismissedKey(currentPopupKey)}
              aria-label="Inspect board"
              className="w-9 h-9 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canScrub && totalPlies > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onScrubPly(Math.max(0, viewPly - 1))}
                  disabled={viewPly <= 0}
                  aria-label="Previous move"
                  className="w-10 h-11 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono tabular-nums text-[#525866] dark:text-[#8B949E] min-w-[34px] text-center">
                  {viewPly}/{totalPlies}
                </span>
                <button
                  type="button"
                  onClick={() => onScrubPly(Math.min(totalPlies, viewPly + 1))}
                  disabled={viewPly >= totalPlies}
                  aria-label="Next move"
                  className="w-10 h-11 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onNextPuzzle}
              className="flex-1 h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Next Puzzle</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
