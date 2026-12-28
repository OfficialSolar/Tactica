import React from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  RotateCcw,
  Shield,
  X,
  XCircle,
} from 'lucide-react';
import { Puzzle, RushDuration, SessionStats } from '../types/chess';
import { ChallengePhase, RunHistoryItem } from './ChallengePanel';
import { DifficultyBadge } from './DifficultyBadge';

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface MobileChallengeProps {
  mode: 'rush' | 'survival';
  challengePhase: ChallengePhase;
  rushDuration: RushDuration;
  onRushDurationChange: (dur: RushDuration) => void;
  timeRemainingSec: number;
  score: number;
  strikes: number;
  maxStrikes: number;
  isNewBest: boolean;
  stats: SessionStats;
  puzzle: Puzzle | null;
  runHistory: RunHistoryItem[];
  reviewIndex: number | null;
  reviewPly: number;
  reviewTotalPlies: number;
  onStartRun: () => void;
  onEndRun: () => void;
  onSelectReviewPuzzle: (idx: number) => void;
  onReviewScrub: (ply: number) => void;
}

export const MobileChallengeTopStrip: React.FC<
  Pick<
    MobileChallengeProps,
    | 'mode'
    | 'challengePhase'
    | 'timeRemainingSec'
    | 'score'
    | 'strikes'
    | 'maxStrikes'
    | 'puzzle'
    | 'onEndRun'
  >
> = ({
  mode,
  challengePhase,
  timeRemainingSec,
  score,
  strikes,
  maxStrikes,
  puzzle,
  onEndRun,
}) => {
  if (challengePhase !== 'active') {
    return (
      <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mb-2 flex items-center justify-between px-0.5 min-h-[28px]">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#111827] dark:text-[#F0F3F7]">
          {mode === 'rush' ? (
            <Clock className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400" />
          ) : (
            <Shield className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400" />
          )}
          <span>{mode === 'rush' ? 'Puzzle Rush' : 'Survival'}</span>
        </div>
        {challengePhase === 'summary' && (
          <span className="text-xs font-mono font-semibold tabular-nums text-[#525866] dark:text-[#8B949E]">
            Score {score}
          </span>
        )}
      </div>
    );
  }

  const isUrgent = mode === 'rush' && timeRemainingSec <= 15;

  return (
    <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mb-2 flex items-center justify-between gap-2 px-1 min-h-[40px]">
      {/* Left: Score + Turn/Badge */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-baseline gap-1">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280] dark:text-[#8B949E]">
            Score
          </span>
          <span className="text-lg font-mono font-bold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
            {score}
          </span>
        </div>
        {puzzle && (
          <DifficultyBadge
            difficulty={puzzle.difficulty}
            elo={puzzle.elo}
            depthLabel={puzzle.depthLabel}
            align="left"
          />
        )}
      </div>

      {/* Right: Countdown Clock or Strikes + End */}
      <div className="flex items-center gap-2 shrink-0">
        {mode === 'rush' ? (
          <span
            className={`font-mono text-lg font-bold tabular-nums px-2 py-0.5 rounded-lg ${
              isUrgent
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'text-[#111827] dark:text-[#F0F3F7]'
            }`}
          >
            {formatClock(timeRemainingSec)}
          </span>
        ) : (
          <div className="flex items-center gap-1" aria-label={`${strikes} of ${maxStrikes} strikes`}>
            {Array.from({ length: maxStrikes }).map((_, idx) => {
              const used = idx < strikes;
              return (
                <span
                  key={idx}
                  className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                    used
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                      : 'bg-white dark:bg-[#161B22] border-[#E4E7EC] dark:border-[#2A323E] text-[#9CA3AF]/40'
                  }`}
                >
                  <X className="w-3.5 h-3.5" />
                </span>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={onEndRun}
          className="h-8 px-2.5 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] bg-white dark:bg-[#161B22] text-xs font-medium text-[#525866] dark:text-[#C9D1D9] cursor-pointer"
        >
          End
        </button>
      </div>
    </div>
  );
};

export const MobileChallengePopups: React.FC<MobileChallengeProps> = ({
  mode,
  challengePhase,
  rushDuration,
  onRushDurationChange,
  score,
  isNewBest,
  stats,
  runHistory,
  reviewIndex,
  reviewPly,
  reviewTotalPlies,
  onStartRun,
  onSelectReviewPuzzle,
  onReviewScrub,
}) => {
  if (challengePhase === 'ready') {
    const personalBest =
      mode === 'rush'
        ? rushDuration === 180
          ? stats.bestScores.rush3
          : stats.bestScores.rush5
        : stats.bestScores.survival;

    return (
      <div className="lg:hidden fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 animate-sheet-up">
        <div className="rounded-2xl bg-white/98 dark:bg-[#161B22]/98 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A323E] shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7]">
                {mode === 'rush' ? 'Puzzle Rush' : 'Survival'}
              </h2>
              <p className="text-xs text-[#525866] dark:text-[#8B949E]">
                {mode === 'rush'
                  ? 'Solve as many puzzles before time runs out'
                  : 'Keep solving with 3 strikes max'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                Best
              </div>
              <div className="text-base font-mono font-bold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                {personalBest}
              </div>
            </div>
          </div>

          {mode === 'rush' && (
            <div className="grid grid-cols-2 p-0.5 rounded-xl bg-[#F2F4F1] dark:bg-[#0E1116]">
              {([180, 300] as RushDuration[]).map((dur) => {
                const active = rushDuration === dur;
                return (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => onRushDurationChange(dur)}
                    className={`h-9 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                        : 'text-[#525866] dark:text-[#8B949E]'
                    }`}
                  >
                    {dur === 180 ? '3 min' : '5 min'}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={onStartRun}
            className="w-full h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start {mode === 'rush' ? 'Rush' : 'Survival'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (challengePhase === 'summary') {
    const activeReview = reviewIndex !== null ? runHistory[reviewIndex] : null;
    return (
      <div className="lg:hidden fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 animate-sheet-up">
        <div className="rounded-2xl bg-white/98 dark:bg-[#161B22]/98 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A323E] shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                Run Complete{isNewBest ? ' · New Best' : ''}
              </div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                {score} solved
              </div>
            </div>
            <button
              type="button"
              onClick={onStartRun}
              className="h-10 px-3.5 rounded-xl bg-[#2F6F4E] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Play Again
            </button>
          </div>

          {runHistory.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {runHistory.map((item, idx) => {
                  const selected = reviewIndex === idx;
                  return (
                    <button
                      key={`${item.puzzle.id}-${idx}`}
                      type="button"
                      onClick={() => onSelectReviewPuzzle(idx)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-mono font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                          : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] bg-white dark:bg-[#0E1116]'
                      }`}
                    >
                      {item.solved ? (
                        <CheckCircle2 className={`w-3 h-3 ${selected ? 'text-white' : 'text-emerald-500'}`} />
                      ) : (
                        <XCircle className={`w-3 h-3 ${selected ? 'text-white' : 'text-rose-500'}`} />
                      )}
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {activeReview && reviewTotalPlies > 0 && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECEEEB] dark:border-[#242B35]">
                  <span className="text-xs text-[#525866] dark:text-[#8B949E] truncate">
                    {activeReview.puzzle.motif}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReviewScrub(Math.max(0, reviewPly - 1))}
                      disabled={reviewPly <= 0}
                      aria-label="Previous review move"
                      className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] font-mono tabular-nums text-[#525866] dark:text-[#8B949E] min-w-[32px] text-center">
                      {reviewPly}/{reviewTotalPlies}
                    </span>
                    <button
                      type="button"
                      onClick={() => onReviewScrub(Math.min(reviewTotalPlies, reviewPly + 1))}
                      disabled={reviewPly >= reviewTotalPlies}
                      aria-label="Next review move"
                      className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};
