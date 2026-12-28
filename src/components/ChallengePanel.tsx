import React from 'react';
import {
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  RotateCcw,
  Shield,
  XCircle,
} from 'lucide-react';
import { Puzzle, RushDuration, SessionStats } from '../types/chess';
import { DifficultyBadge } from './DifficultyBadge';

export type ChallengePhase = 'ready' | 'active' | 'summary';

export interface RunHistoryItem {
  puzzle: Puzzle;
  solved: boolean;
}

interface ChallengePanelProps {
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
  isLoadingPuzzle: boolean;
  statusMessage: string;
  runHistory: RunHistoryItem[];
  reviewIndex: number | null;
  reviewPly: number;
  reviewTotalPlies: number;
  onStartRun: () => void;
  onEndRun: () => void;
  onSelectReviewPuzzle: (idx: number) => void;
  onReviewScrub: (ply: number) => void;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const ChallengePanel = React.memo<ChallengePanelProps>(({
  mode,
  challengePhase,
  rushDuration,
  onRushDurationChange,
  timeRemainingSec,
  score,
  strikes,
  maxStrikes,
  isNewBest,
  stats,
  puzzle,
  isLoadingPuzzle,
  statusMessage,
  runHistory,
  reviewIndex,
  reviewPly,
  reviewTotalPlies,
  onStartRun,
  onEndRun,
  onSelectReviewPuzzle,
  onReviewScrub,
}) => {
  const bestScore =
    mode === 'survival'
      ? stats.bestScores.survival
      : rushDuration === 180
      ? stats.bestScores.rush3
      : stats.bestScores.rush5;

  const livesLeft = Math.max(0, maxStrikes - strikes);
  const isLowTime = mode === 'rush' && challengePhase === 'active' && timeRemainingSec <= 20;
  const reviewedItem = reviewIndex !== null ? runHistory[reviewIndex] ?? null : null;

  return (
    <aside className="flex flex-col bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] rounded-xl p-5 sm:p-6">
      {/* READY STATE */}
      {challengePhase === 'ready' && (
        <div>
          <div className="flex items-center gap-2 text-[#111827] dark:text-[#F0F3F7]">
            {mode === 'rush' ? (
              <Clock className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
            ) : (
              <Shield className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
            )}
            <h2 className="text-base font-semibold tracking-tight">
              {mode === 'rush' ? 'Puzzle Rush' : 'Survival'}
            </h2>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-[#525866] dark:text-[#8B949E]">
            {mode === 'rush'
              ? 'Solve as many escalating puzzles as you can before 0:00. Wrong moves automatically skip ahead to the next puzzle.'
              : 'Untimed escalating puzzles starting from Easy into Hard. Take your time—3 strikes ends the run.'}
          </p>

          {mode === 'rush' && (
            <div className="mt-4">
              <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E] mb-2">
                Time Control
              </div>
              <div
                role="radiogroup"
                aria-label="Puzzle Rush duration"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F1F3F2] dark:bg-[#0E1116]"
              >
                {([180, 300] as RushDuration[]).map((dur) => {
                  const active = rushDuration === dur;
                  return (
                    <button
                      key={dur}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onRushDurationChange(dur);
                      }}
                      className={`py-2 px-3 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                        active
                          ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                          : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                      }`}
                    >
                      {dur === 180 ? '3 Minutes' : '5 Minutes'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="my-5 h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          <div className="flex items-baseline justify-between gap-3 mb-5 tabular-nums">
            <div>
              <div className="text-xs text-[#525866] dark:text-[#8B949E]">Personal Best</div>
              <div className="text-3xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                {bestScore}
              </div>
            </div>
            <div className="text-right text-xs text-[#6B7280] dark:text-[#8B949E]">
              <div>{mode === 'rush' ? 'Time only · No strikes' : '3 strikes allowed'}</div>
              <div className="mt-0.5">Easy → Medium → Hard</div>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartRun();
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#2F6F4E] hover:bg-[#275D41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/60"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start {mode === 'rush' ? 'Rush' : 'Survival'}</span>
          </button>
        </div>
      )}

      {/* ACTIVE RUN STATE */}
      {challengePhase === 'active' && (
        <div>
          {/* Live Run HUD */}
          <div className="flex items-center justify-between gap-3 tabular-nums">
            <div>
              <div className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                Score
              </div>
              <div className="text-3xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                {score}
              </div>
            </div>

            {mode === 'rush' && (
              <div className="text-center">
                <div className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                  {isLowTime ? 'Low time' : 'Time left'}
                </div>
                <div
                  className={`text-3xl font-mono font-semibold tracking-tight ${
                    isLowTime
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-[#111827] dark:text-[#F0F3F7]'
                  }`}
                >
                  {formatClock(timeRemainingSec)}
                </div>
              </div>
            )}

            {mode === 'rush' ? (
              <div className="text-right">
                <div className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                  Attempted
                </div>
                <div className="text-2xl font-mono font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                  {runHistory.length}
                </div>
              </div>
            ) : (
              <div className="text-right">
                <div className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                  {livesLeft} {livesLeft === 1 ? 'life' : 'lives'} left
                </div>
                <div
                  className="mt-1.5 flex items-center justify-end gap-1.5"
                  aria-label={`${strikes} of ${maxStrikes} strikes used`}
                >
                  {Array.from({ length: maxStrikes }).map((_, idx) => {
                    const isUsed = idx < strikes;
                    return (
                      <span
                        key={idx}
                        className={`w-6 h-6 inline-flex items-center justify-center rounded-md border text-xs font-bold transition-colors ${
                          isUsed
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                            : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#30363D] text-[#9CA3AF] dark:text-[#484F58]'
                        }`}
                      >
                        {isUsed ? '×' : '·'}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="my-4 h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* Active Puzzle Turn & Difficulty */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {puzzle && !isLoadingPuzzle ? (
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
                    {statusMessage}
                  </p>
                </>
              ) : (
                <div className="space-y-1.5">
                  <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  <div className="h-3.5 w-24 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
                </div>
              )}
            </div>
            {puzzle && !isLoadingPuzzle && (
              <DifficultyBadge
                difficulty={puzzle.difficulty}
                elo={puzzle.elo}
                depthLabel={puzzle.depthLabel}
              />
            )}
          </div>

          {/* Compact Run Progress Strip */}
          {runHistory.length > 0 && (
            <div className="mt-4 pt-3 border-t border-[#E9ECEF] dark:border-[#262C36]">
              <div className="flex items-center flex-wrap gap-1.5">
                {runHistory.slice(-18).map((item, idx) => (
                  <span
                    key={`${item.puzzle.id}-${idx}`}
                    title={`${item.puzzle.motif} (~${item.puzzle.elo})`}
                    className={`inline-flex items-center justify-center w-5 h-5 rounded text-[11px] ${
                      item.solved
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {item.solved ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onEndRun();
              }}
              className="w-full py-2 px-3 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#30363D] text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              End Run Early
            </button>
          </div>
        </div>
      )}

      {/* SUMMARY STATE */}
      {challengePhase === 'summary' && (
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                {mode === 'rush' ? `Rush (${rushDuration === 180 ? '3m' : '5m'}) Complete` : 'Survival Complete'}
              </div>
              <div className="mt-1 flex items-baseline gap-2.5 tabular-nums">
                <span className="text-3xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                  {score}
                </span>
                <span className="text-xs text-[#525866] dark:text-[#8B949E]">
                  {mode === 'rush'
                    ? `of ${runHistory.length} (${
                        runHistory.length > 0
                          ? Math.round((score / runHistory.length) * 100)
                          : 0
                      }%)`
                    : score === 1
                    ? 'puzzle solved'
                    : 'puzzles solved'}
                </span>
              </div>
            </div>
            <div className="text-right text-xs tabular-nums">
              {isNewBest ? (
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  New personal best
                </span>
              ) : (
                <span className="text-[#6B7280] dark:text-[#8B949E]">Best {bestScore}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartRun();
            }}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#2F6F4E] hover:bg-[#275D41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/60"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>

          {/* Post-Run Puzzle Review & Solution Scrubber */}
          {runHistory.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[#E9ECEF] dark:border-[#262C36]">
              <div className="flex items-center justify-between text-xs text-[#525866] dark:text-[#8B949E] mb-2.5">
                <span className="font-medium">Review Run Puzzles</span>
                <span>Click any item</span>
              </div>

              <div className="max-h-[168px] overflow-y-auto space-y-1 pr-1">
                {runHistory.map((item, idx) => {
                  const selected = reviewIndex === idx;
                  return (
                    <button
                      key={`${item.puzzle.id}-${idx}`}
                      type="button"
                      onClick={() => onSelectReviewPuzzle(idx)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F1F3F2] dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] font-medium'
                          : 'text-[#525866] dark:text-[#8B949E] hover:bg-[#F6F7F5] dark:hover:bg-[#1C2128]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {item.solved ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                        <span className="truncate">
                          #{idx + 1} · {item.puzzle.motif}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums shrink-0 text-[#6B7280] dark:text-[#8B949E]">
                        ~{item.puzzle.elo}
                      </span>
                    </button>
                  );
                })}
              </div>

              {reviewedItem && (
                <div className="mt-3 pt-3 border-t border-[#E9ECEF] dark:border-[#262C36]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
                      {reviewedItem.puzzle.motif} · {reviewedItem.puzzle.depthLabel}
                    </span>
                    <div className="inline-flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReviewScrub(0)}
                        disabled={reviewPly <= 0}
                        aria-label="Start of puzzle"
                        className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronFirst className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewScrub(Math.max(0, reviewPly - 1))}
                        disabled={reviewPly <= 0}
                        aria-label="Previous move"
                        className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewScrub(Math.min(reviewTotalPlies, reviewPly + 1))}
                        disabled={reviewPly >= reviewTotalPlies}
                        aria-label="Next move"
                        className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReviewScrub(reviewTotalPlies)}
                        disabled={reviewPly >= reviewTotalPlies}
                        aria-label="End of solution"
                        className="p-1 rounded hover:bg-[#ECEEEB] dark:hover:bg-[#21262D] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLast className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center flex-wrap gap-x-1.5 gap-y-1 text-xs font-mono tabular-nums">
                    {reviewedItem.puzzle.solution.map((m, mIdx) => {
                      const plyNum = mIdx + 1;
                      const isCurrent = reviewPly === plyNum;
                      return (
                        <button
                          key={`${m.uci}-${mIdx}`}
                          type="button"
                          onClick={() => onReviewScrub(plyNum)}
                          className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-[#2F6F4E]/15 text-[#2F6F4E] dark:bg-emerald-400/20 dark:text-emerald-300 font-semibold'
                              : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                          }`}
                        >
                          {mIdx % 2 === 0 ? `${Math.floor(mIdx / 2) + 1}. ` : ''}
                          {m.san}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
});

ChallengePanel.displayName = 'ChallengePanel';
