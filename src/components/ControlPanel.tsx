import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Eye,
  HelpCircle,
  Lightbulb,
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
import { formatNextReviewTime } from '../utils/puzzleLibrary';
import { getDailyProgress } from '../utils/stats';
import { DifficultyBadge } from './DifficultyBadge';
import { PuzzleTypeDropdown } from './PuzzleTypeDropdown';
import { ShareExportMenu } from './ShareExportMenu';

export type PlayPhase =
  | 'loading'
  | 'setup-animating'
  | 'solving'
  | 'opponent-replying'
  | 'wrong'
  | 'refuting'
  | 'solved'
  | 'showing-solution'
  | 'solution-shown';

interface ControlPanelProps {
  mode: DifficultyMode;
  onModeChange: (mode: DifficultyMode) => void;
  categoryFilter: PuzzleCategoryFilter;
  onCategoryFilterChange: (category: PuzzleCategoryFilter) => void;
  deckFilter: PuzzleDeckFilter;
  savedCount: number;
  missedCount: number;
  dueReviewCount: number;
  nextReviewDueAt: number | null;
  isBookmarked: boolean;
  deckEmpty: boolean;
  onDeckFilterChange: (filter: PuzzleDeckFilter) => void;
  onToggleBookmark: () => void;
  boardStyle: BoardStyle;
  boardFen: string;
  orientation: Side;
  lastMove?: { from: string; to: string } | null;
  activeDrill: { motifKey: string; label: string } | null;
  onExitDrill: () => void;
  puzzle: Puzzle | null;
  phase: PlayPhase;
  statusMessage: string;
  lastPuzzleEloDelta: number | null;
  playedSans: string[];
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
  stats: SessionStats;
  showDailyGoal: boolean;
  onHint: () => void;
  onRetry: () => void;
  onShowSolution: () => void;
  onNextPuzzle: () => void;
}

const MODES: Array<{ value: DifficultyMode; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'adaptive', label: 'Adaptive' },
];

export const ControlPanel = React.memo<ControlPanelProps>(({
  mode,
  onModeChange,
  categoryFilter,
  onCategoryFilterChange,
  deckFilter,
  savedCount,
  missedCount,
  dueReviewCount,
  nextReviewDueAt,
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
  statusMessage,
  lastPuzzleEloDelta,
  playedSans,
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
  stats,
  showDailyGoal,
  onHint,
  onRetry,
  onShowSolution,
  onNextPuzzle,
}) => {
  const accuracy =
    stats.totalAttempted > 0
      ? Math.round((stats.cleanSolves / stats.totalAttempted) * 100)
      : null;
  const daily = getDailyProgress(stats);
  const dailyPct = Math.min(100, Math.round((daily.solvedToday / daily.goal) * 100));
  const postSolveBlurb =
    (phase === 'solved' || phase === 'solution-shown') && puzzle
      ? getPostSolveCoachingBlurb(puzzle)
      : null;

  const isBusy = phase === 'loading' || phase === 'showing-solution';
  const isRefuting = phase === 'refuting' && activeRefutation !== null;
  const canHint = (phase === 'solving' || phase === 'wrong') && puzzle !== null && hintStage < 2;
  const canRetry =
    puzzle !== null &&
    phase !== 'loading' &&
    phase !== 'setup-animating' &&
    (playedSans.length > 0 ||
      phase === 'wrong' ||
      phase === 'refuting' ||
      phase === 'solved' ||
      phase === 'solution-shown');
  const canShowSolution =
    puzzle !== null &&
    phase !== 'loading' &&
    phase !== 'showing-solution' &&
    phase !== 'solved' &&
    phase !== 'solution-shown';

  const isSolved = phase === 'solved';
  const isWrong = phase === 'wrong';
  const spaceMeansNext = isSolved || phase === 'solution-shown';
  const spaceMeansRetry = isWrong || isRefuting;

  const refutationMoves = activeRefutation
    ? [activeRefutation.wrongMove, ...activeRefutation.replyLine]
    : [];

  const activeModeIndex = Math.max(
    0,
    MODES.findIndex((m) => m.value === mode)
  );

  return (
    <aside className="flex flex-col bg-white/95 dark:bg-[#141920]/95 backdrop-blur-sm border border-[#E4E7EC] dark:border-[#262C36] rounded-2xl shadow-[0_12px_32px_-16px_rgba(15,23,42,0.14)] dark:shadow-[0_18px_42px_-20px_rgba(0,0,0,0.65)] p-4 sm:p-5">
      {/* 1. Weakness Drill Banner OR Compact 2-Row Difficulty + Deck + Type Selector */}
      {activeDrill ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#2F6F4E]/10 dark:bg-emerald-400/12 text-[#1F4F37] dark:text-emerald-200 animate-subtle-pop">
          <div className="min-w-0">
            <div className="text-[11px] opacity-80">Weakness Drill</div>
            <div className="text-xs font-semibold truncate">{activeDrill.label}</div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onExitDrill();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium hover:bg-black/8 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <X className="w-3 h-3" />
            <span>Exit</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Row 1: Difficulty segmented control with smooth sliding indicator */}
          <div
            role="tablist"
            aria-label="Puzzle difficulty mode"
            className="relative grid grid-cols-4 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116] border border-[#E9ECEF]/80 dark:border-[#1E242E]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/4)] rounded-lg bg-white dark:bg-[#212833] shadow-xs ring-1 ring-black/5 dark:ring-white/6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: `translate3d(${activeModeIndex * 100}%, 0, 0)` }}
            />
            {MODES.map((m) => {
              const active = mode === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onModeChange(m.value);
                  }}
                  className={`relative z-10 py-1.5 px-1.5 text-xs font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                    active
                      ? 'text-[#111827] dark:text-[#F0F3F7] font-semibold'
                      : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Row 2: Full-width Deck segmented control (no short forms!) with sliding indicator */}
          {(() => {
            const deckItems = [
              { value: 'all', label: 'All', count: null, highlight: false },
              { value: 'review', label: 'Review', count: dueReviewCount, highlight: dueReviewCount > 0 },
              { value: 'saved', label: 'Saved', count: savedCount, highlight: false },
              { value: 'missed', label: 'Missed', count: missedCount, highlight: false },
            ] as const;
            const activeDeckIndex = Math.max(
              0,
              deckItems.findIndex((i) => i.value === deckFilter)
            );
            return (
              <div
                role="tablist"
                aria-label="Puzzle deck filter"
                className="relative grid grid-cols-4 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116] border border-[#E9ECEF]/80 dark:border-[#1E242E]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/4)] rounded-lg bg-white dark:bg-[#212833] shadow-xs ring-1 ring-black/5 dark:ring-white/6 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translate3d(${activeDeckIndex * 100}%, 0, 0)` }}
                />
                {deckItems.map((item) => {
                  const active = deckFilter === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onDeckFilterChange(item.value);
                      }}
                      className={`relative z-10 h-[30px] px-1 text-[11.5px] font-medium rounded-lg transition-colors duration-150 whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                        active
                          ? 'text-[#111827] dark:text-[#F0F3F7] font-semibold'
                          : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.count !== null && item.count > 0 && (
                        <span
                          className={`min-w-[16px] h-[16px] px-1 inline-flex items-center justify-center text-[10px] leading-none font-mono tabular-nums rounded-full ${
                            item.highlight
                              ? 'bg-[#2F6F4E]/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300 font-semibold'
                              : 'bg-black/6 dark:bg-white/8 text-[#525866] dark:text-[#9CA3AF]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* Row 3: Full-width Puzzle Type dropdown */}
          <PuzzleTypeDropdown
            value={categoryFilter}
            onChange={onCategoryFilterChange}
            fullWidth
            align="left"
          />
        </div>
      )}

      <div className="my-4 h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

      {/* 2. Puzzle Header: Turn to Move + Difficulty Badge with Elo Tooltip */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {puzzle ? (
            <>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`inline-block w-3.5 h-3.5 rounded-[3px] border shrink-0 ${
                    puzzle.turn === 'w'
                      ? 'bg-white border-slate-400'
                      : 'bg-[#1E242B] border-slate-600 dark:border-slate-500'
                  }`}
                />
                <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] truncate">
                  {puzzle.turn === 'w' ? 'White to move' : 'Black to move'}
                </h2>
              </div>
              <p className="text-xs text-[#525866] dark:text-[#8B949E] mt-1">
                {phase === 'solved' || phase === 'solution-shown'
                  ? `${puzzle.motif} · ${puzzle.depthLabel}`
                  : puzzle.goal === 'draw-save'
                    ? 'Find the saving move'
                    : 'Find the winning line'}
              </p>
            </>
          ) : deckEmpty && deckFilter !== 'all' ? (
            <div className="space-y-1">
              <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                {deckFilter === 'review'
                  ? 'All caught up'
                  : deckFilter === 'saved'
                  ? 'No saved puzzles'
                  : 'No missed puzzles'}
              </h2>
              <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
                {deckFilter === 'review'
                  ? formatNextReviewTime(nextReviewDueAt)
                  : deckFilter === 'saved'
                  ? 'Tap the bookmark icon on any puzzle to save it for later replay.'
                  : 'Wrong first attempts and revealed solutions are collected here automatically.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            </div>
          )}
        </div>

        {puzzle && (
          <div className="flex items-center gap-1.5 shrink-0">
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
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleBookmark();
              }}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark puzzle'}
              title={isBookmarked ? 'Remove from Saved' : 'Save puzzle'}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                isBookmarked
                  ? 'border-amber-400/60 bg-amber-500/12 text-amber-600 dark:text-amber-400'
                  : 'border-[#E4E7EC] dark:border-[#30363D] text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
            <DifficultyBadge
              difficulty={puzzle.difficulty}
              elo={puzzle.elo}
              depthLabel={puzzle.depthLabel}
            />
          </div>
        )}
      </div>

      {/* Status / Refutation Strip */}
      {isRefuting && activeRefutation ? (
        <div className="mt-4 rounded-lg bg-rose-500/10 dark:bg-rose-400/12 px-3.5 py-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-rose-800 dark:text-rose-200">
              Why {activeRefutation.wrongMove.san} fails
            </span>
            <span className="font-mono font-semibold tabular-nums text-rose-700 dark:text-rose-300">
              {activeRefutation.evalLabel}
            </span>
          </div>
          {activeRefutation.headline && (
            <p className="mt-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
              {activeRefutation.headline}
            </p>
          )}
          <p className="mt-1 text-rose-900/95 dark:text-rose-100/95 leading-relaxed">
            {refutationPly >= 1
              ? activeRefutation.plyExplanations?.[refutationPly - 1] ?? activeRefutation.summary
              : activeRefutation.summary}
          </p>
          {activeRefutation.details && activeRefutation.details.length > 0 && refutationPly <= 1 && (
            <ul className="mt-1.5 space-y-0.5 pl-3.5 list-disc text-[11px] text-rose-900/80 dark:text-rose-200/80 leading-relaxed">
              {activeRefutation.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
          {activeRefutation.comparisonTip && (
            <p className="mt-1.5 text-[11px] italic text-rose-800/75 dark:text-rose-200/75 leading-snug">
              Tip: {activeRefutation.comparisonTip}
            </p>
          )}

          {/* Refutation Ply Scrubber */}
          <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-rose-500/15">
            <div className="flex items-center flex-wrap gap-1 font-mono text-[11px] tabular-nums">
              {refutationMoves.map((m, idx) => {
                const ply = idx + 1;
                const active = refutationPly === ply;
                return (
                  <button
                    key={`${m.uci}-${idx}`}
                    type="button"
                    onClick={() => onRefutationScrub(ply)}
                    className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                      active
                        ? 'bg-rose-600/20 text-rose-900 dark:bg-rose-300/25 dark:text-rose-100 font-semibold'
                        : 'text-rose-800/75 dark:text-rose-200/75 hover:bg-rose-500/15'
                    }`}
                  >
                    {idx === 0 ? `${m.san}?` : m.san}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-0.5 shrink-0 text-rose-800 dark:text-rose-200">
              <button
                type="button"
                onClick={() => onRefutationScrub(Math.max(0, refutationPly - 1))}
                disabled={refutationPly <= 0}
                aria-label="Previous refutation ply"
                className="p-1 rounded hover:bg-rose-500/15 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onRefutationScrub(Math.min(refutationMoves.length, refutationPly + 1))
                }
                disabled={refutationPly >= refutationMoves.length}
                aria-label="Next refutation ply"
                className="p-1 rounded hover:bg-rose-500/15 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onExitRefutation();
            }}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-medium bg-white/80 dark:bg-[#161B22]/90 text-rose-900 dark:text-rose-200 border border-rose-500/25 hover:bg-white dark:hover:bg-[#21262D] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Puzzle</span>
          </button>
        </div>
      ) : (
        <div
          aria-live="polite"
          className={`mt-4 min-h-[44px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 ${
            isSolved
              ? 'bg-emerald-500/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300'
              : isWrong
              ? 'bg-rose-500/12 text-rose-800 dark:bg-rose-400/15 dark:text-rose-300'
              : 'bg-[#F6F7F5] dark:bg-[#0E1116] text-[#374151] dark:text-[#C9D1D9]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isSolved && (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            {isWrong && (
              <XCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span className="leading-snug">{statusMessage}</span>
          </div>

          {/* Inline Elo Delta after solve/fail */}
          {(phase === 'solved' || phase === 'solution-shown') &&
            lastPuzzleEloDelta !== null &&
            lastPuzzleEloDelta !== 0 && (
              <span
                className={`text-xs font-mono font-semibold tabular-nums shrink-0 animate-elo-pop ${
                  lastPuzzleEloDelta > 0
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {lastPuzzleEloDelta > 0
                  ? `+${lastPuzzleEloDelta}`
                  : `−${Math.abs(lastPuzzleEloDelta)}`}{' '}
                Elo
              </span>
            )}

          {/* On-demand local Engine Refutation trigger on wrong move */}
          {isWrong && canSeeWhy && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onSeeWhy();
              }}
              disabled={isAnalyzingRefutation}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-white/80 dark:bg-[#161B22]/85 text-rose-800 dark:text-rose-200 border border-rose-500/30 hover:bg-white dark:hover:bg-[#21262D] transition-colors shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{isAnalyzingRefutation ? 'Checking...' : 'See why'}</span>
            </button>
          )}
        </div>
      )}

      {postSolveBlurb && !isRefuting && (
        <p className="mt-2 px-1 text-xs text-[#525866] dark:text-[#9CA3AF] leading-relaxed">
          {postSolveBlurb}
        </p>
      )}

      {/* Played Moves Notation Strip + Interactive Post-Solve Move Scrubber */}
      <div className="mt-3 min-h-[30px] flex items-center justify-between gap-2">
        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1 text-xs font-mono tabular-nums text-[#525866] dark:text-[#8B949E] min-w-0">
          {playedSans.length > 0 ? (
            playedSans.map((san, idx) => {
              const plyNum = idx + 1;
              const isSelectedPly = canScrub && viewPly === plyNum;
              return (
                <span key={`${san}-${idx}`} className="inline-flex items-center gap-0.5">
                  {idx % 2 === 0 && (
                    <span className="text-[#9CA3AF] dark:text-[#6E7681]">
                      {Math.floor(idx / 2) + 1}.
                    </span>
                  )}
                  {canScrub ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onScrubPly(plyNum);
                      }}
                      className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                        isSelectedPly
                          ? 'bg-[#2F6F4E]/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300 font-semibold'
                          : idx % 2 === 0
                          ? 'font-semibold text-[#111827] dark:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#21262D]'
                          : 'text-[#525866] dark:text-[#8B949E] hover:bg-[#ECEEEB] dark:hover:bg-[#21262D]'
                      }`}
                    >
                      {san}
                    </button>
                  ) : (
                    <span
                      className={
                        idx % 2 === 0
                          ? 'font-semibold text-[#111827] dark:text-[#F0F3F7]'
                          : 'text-[#525866] dark:text-[#8B949E]'
                      }
                    >
                      {san}
                    </span>
                  )}
                </span>
              );
            })
          ) : (
            <span className="font-sans text-[#9CA3AF] dark:text-[#6E7681]">
              Drag or click a piece · Right-drag for arrows
            </span>
          )}
        </div>

        {/* Step Backward / Forward Scrubber Controls */}
        {canScrub && totalPlies > 0 && (
          <div className="inline-flex items-center gap-0.5 shrink-0 text-[#525866] dark:text-[#8B949E]">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onScrubPly(0);
              }}
              disabled={viewPly <= 0}
              aria-label="Jump to start position"
              title="Start position"
              className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-30 cursor-pointer"
            >
              <ChevronFirst className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onScrubPly(Math.max(0, viewPly - 1));
              }}
              disabled={viewPly <= 0}
              aria-label="Previous move"
              title="Previous move (Left Arrow)"
              className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onScrubPly(Math.min(totalPlies, viewPly + 1));
              }}
              disabled={viewPly >= totalPlies}
              aria-label="Next move"
              title="Next move (Right Arrow)"
              className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onScrubPly(totalPlies);
              }}
              disabled={viewPly >= totalPlies}
              aria-label="Jump to final move"
              title="Final position"
              className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLast className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 3. Action Controls */}
      <div className="mt-4 flex flex-col gap-2.5">
        {deckEmpty && deckFilter !== 'all' ? (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onDeckFilterChange('all');
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap bg-[#2F6F4E] hover:bg-[#275D41] text-white dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <span>Back to All Puzzles</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onNextPuzzle();
            }}
            disabled={phase === 'loading'}
            className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/60 disabled:opacity-50 disabled:cursor-not-allowed ${
              spaceMeansNext
                ? 'bg-[#2F6F4E] hover:bg-[#275D41] text-white dark:bg-emerald-600 dark:hover:bg-emerald-500'
                : 'bg-[#111827] hover:bg-[#1F2937] text-white dark:bg-[#F0F3F7] dark:hover:bg-white dark:text-[#0E1116]'
            }`}
          >
            <span>
              {deckFilter === 'review'
                ? 'Next Due Puzzle'
                : deckFilter === 'saved'
                ? 'Next Saved Puzzle'
                : deckFilter === 'missed'
                ? 'Next Missed Puzzle'
                : 'Next Puzzle'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onHint();
            }}
            disabled={!canHint || isBusy}
            title="Show hint"
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
          >
            <Lightbulb className="w-3.5 h-3.5 shrink-0" />
            <span>{hintStage === 1 ? 'Target' : 'Hint'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRetry();
            }}
            disabled={!canRetry || isBusy}
            title="Retry puzzle"
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
              spaceMeansRetry
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 hover:bg-rose-500/15 dark:border-rose-400/40 dark:bg-rose-400/12 dark:text-rose-200 dark:hover:bg-rose-400/20'
                : 'border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Retry</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onShowSolution();
            }}
            disabled={!canShowSolution}
            title="Animate winning line"
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Solution</span>
          </button>
        </div>
      </div>

      <div className="my-4 h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

      {/* 4. Session Stats (Clean unboxed typography, tabular numerals) */}
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-xs text-[#525866] dark:text-[#8B949E]">Streak</div>
            <div className="text-xl font-semibold tracking-tight tabular-nums text-[#111827] dark:text-[#F0F3F7] mt-0.5">
              {stats.currentStreak}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#525866] dark:text-[#8B949E]">Best</div>
            <div className="text-xl font-semibold tracking-tight tabular-nums text-[#111827] dark:text-[#F0F3F7] mt-0.5">
              {stats.bestStreak}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#525866] dark:text-[#8B949E]">Accuracy</div>
            <div className="text-xl font-semibold tracking-tight tabular-nums text-[#111827] dark:text-[#F0F3F7] mt-0.5">
              {accuracy !== null ? `${accuracy}%` : '—'}
            </div>
          </div>
        </div>

        {showDailyGoal && (
          <div className="pt-2.5 border-t border-[#E9ECEF] dark:border-[#262C36] space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-[#525866] dark:text-[#8B949E] inline-flex items-center gap-1">
                {daily.completedToday && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0 animate-subtle-pop" />
                )}
                <span className="font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] font-semibold">
                  {daily.solvedToday}/{daily.goal}
                </span>
                <span>today</span>
              </span>
              {daily.streak > 0 && (
                <span className="font-mono tabular-nums px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-[#2F6F4E] dark:bg-emerald-400/15 dark:text-emerald-300 font-semibold animate-subtle-pop">
                  {daily.streak}d goal streak
                </span>
              )}
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#ECEEEB] dark:bg-[#21262D] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-500 transition-[width] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${dailyPct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});

ControlPanel.displayName = 'ControlPanel';
