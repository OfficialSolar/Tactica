import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  RotateCcw,
  Star,
} from 'lucide-react';
import { BoardStyle, PromotionPiece, Side } from '../../types/chess';
import { LearnProgressState, OpeningLineLesson } from '../../types/learn';
import { ALL_OPENINGS, buildOpeningPgn } from '../../data/learnCurriculum';
import { soundEngine } from '../../utils/sound';
import { BoardStage } from '../BoardStage';
import { ChessBoard } from '../ChessBoard';

interface OpeningTrainerProps {
  initialOpening: OpeningLineLesson;
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  progress: LearnProgressState;
  startInDrill?: boolean;
  isDailyReview?: boolean;
  onBack: () => void;
  onLearned: (openingId: string) => void;
  onDrillComplete: (
    openingId: string,
    mistakes: number,
    hintsUsed: number,
    isDailyReview: boolean
  ) => void;
  onOpenInAnalysis: (pgn: string) => void;
}

export const OpeningTrainer: React.FC<OpeningTrainerProps> = ({
  initialOpening,
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  progress,
  startInDrill = false,
  isDailyReview = false,
  onBack,
  onLearned,
  onDrillComplete,
  onOpenInAnalysis,
}) => {
  const [sideFilter, setSideFilter] = useState<'all' | Side>('all');
  const [selectedOpening, setSelectedOpening] = useState<OpeningLineLesson>(initialOpening);
  const [mode, setMode] = useState<'learn' | 'drill'>(startInDrill ? 'drill' : 'learn');

  const [ply, setPly] = useState(0); // 0..moves.length
  const [drillMistakes, setDrillMistakes] = useState(0);
  const [drillHints, setDrillHints] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ from: string; to: string; type: 'correct' | 'wrong' } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [drillMsg, setDrillMsg] = useState<string | null>(null);
  const [drillDone, setDrillDone] = useState(false);
  const [reviewConsumed, setReviewConsumed] = useState(false);

  const timersRef = useRef<Set<number>>(new Set());
  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current.clear();
  }, []);
  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Precompute all FENs & move metadata for the active opening
  const frames = useMemo(() => {
    const chess = new Chess();
    const out: Array<{
      fen: string;
      lastMove: { from: string; to: string } | null;
      san: string | null;
    }> = [{ fen: chess.fen(), lastMove: null, san: null }];

    for (const m of selectedOpening.moves) {
      try {
        const applied = chess.move(m.san);
        if (!applied) break;
        out.push({
          fen: chess.fen(),
          lastMove: { from: applied.from, to: applied.to },
          san: applied.san,
        });
      } catch {
        break;
      }
    }
    return out;
  }, [selectedOpening]);

  const currentFrame = frames[ply] ?? frames[0];
  const currentTurn: Side = (currentFrame.fen.split(' ')[1] as Side) || 'w';
  const filteredOpenings = useMemo(
    () => ALL_OPENINGS.filter((o) => sideFilter === 'all' || o.side === sideFilter),
    [sideFilter]
  );

  // Reset cleanly when switching opening or mode
  const resetSession = useCallback(
    (opening: OpeningLineLesson, nextMode: 'learn' | 'drill') => {
      clearTimers();
      if (opening.id !== selectedOpening.id) {
        setReviewConsumed(true);
      }
      setSelectedOpening(opening);
      setMode(nextMode);
      setPly(0);
      setDrillMistakes(0);
      setDrillHints(0);
      setShowHint(false);
      setFeedback(null);
      setShaking(false);
      setDrillMsg(null);
      setDrillDone(false);
    },
    [clearTimers, selectedOpening.id]
  );

  // Auto-play opponent moves in Drill mode whenever it's the opponent's turn
  useEffect(() => {
    if (mode !== 'drill' || drillDone) return;
    if (ply >= selectedOpening.moves.length) {
      setDrillDone(true);
      const countAsDailyReview = isDailyReview && !reviewConsumed && selectedOpening.id === initialOpening.id;
      if (countAsDailyReview) setReviewConsumed(true);
      onDrillComplete(selectedOpening.id, drillMistakes, drillHints, countAsDailyReview);
      soundEngine.playLessonPass();
      return;
    }

    if (currentTurn !== selectedOpening.side) {
      schedule(() => {
        const nextFrame = frames[ply + 1];
        if (!nextFrame) return;
        setPly(ply + 1);
        soundEngine.playMoveOpponent();
      }, 420);
    }
  }, [
    mode,
    drillDone,
    ply,
    currentTurn,
    selectedOpening,
    initialOpening.id,
    frames,
    drillMistakes,
    drillHints,
    isDailyReview,
    reviewConsumed,
    onDrillComplete,
    schedule,
  ]);

  // Mark opening learned when user walks to the end in Learn mode
  useEffect(() => {
    if (mode === 'learn' && ply === selectedOpening.moves.length) {
      onLearned(selectedOpening.id);
    }
  }, [mode, ply, selectedOpening.id, selectedOpening.moves.length, onLearned]);

  const hintCoords = useMemo(() => {
    if (mode !== 'drill' || !showHint || ply >= selectedOpening.moves.length) {
      return { from: null, to: null };
    }
    try {
      const sim = new Chess(currentFrame.fen);
      const m = sim.move(selectedOpening.moves[ply].san);
      return m ? { from: m.from, to: m.to } : { from: null, to: null };
    } catch {
      return { from: null, to: null };
    }
  }, [mode, showHint, ply, currentFrame.fen, selectedOpening]);

  const handleDrillMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      if (mode !== 'drill' || drillDone || currentTurn !== selectedOpening.side) return;
      const expectedSan = selectedOpening.moves[ply]?.san;
      if (!expectedSan) return;

      let played;
      let expected;
      try {
        const sim = new Chess(currentFrame.fen);
        played = sim.move({ from, to, promotion });
        const exp = new Chess(currentFrame.fen);
        expected = exp.move(expectedSan);
      } catch {
        return;
      }
      if (!played || !expected) return;

      if (played.from === expected.from && played.to === expected.to) {
        if (played.captured) soundEngine.playCapture();
        else if (played.flags.includes('k') || played.flags.includes('q')) soundEngine.playCastle();
        else soundEngine.playMove();
        setPly(ply + 1);
        setShowHint(false);
        setFeedback({ from, to, type: 'correct' });
        setDrillMsg(selectedOpening.moves[ply].note);
        schedule(() => setFeedback(null), 500);
      } else {
        soundEngine.playWrong();
        setDrillMistakes((m) => m + 1);
        setShaking(true);
        setFeedback({ from, to, type: 'wrong' });
        setDrillMsg(`Not the repertoire move (${played.san}). Try again or tap Hint.`);
        schedule(() => setShaking(false), 260);
        schedule(() => setFeedback(null), 600);
      }
    },
    [mode, drillDone, currentTurn, selectedOpening, ply, currentFrame.fen, schedule]
  );

  // Active annotation shown in Learn mode
  const activeAnnotation =
    mode === 'learn' && ply > 0 ? selectedOpening.moves[ply - 1] : null;
  const upcomingAnnotation =
    mode === 'learn' && ply < selectedOpening.moves.length ? selectedOpening.moves[ply] : null;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,calc(100dvh-210px),var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left: Centered BoardStage */}
      <div className="w-full min-w-0 flex flex-col items-center">
        <BoardStage showEvalBar={false} isActive={true}>
          <ChessBoard
            fen={currentFrame.fen}
            puzzleKey={`opening-${selectedOpening.id}-${mode}`}
            orientation={selectedOpening.side}
            boardStyle={boardStyle}
            confirmPromotion={confirmPromotion}
            autoQueen={autoQueen}
            interactive={
              mode === 'drill' && !drillDone && currentTurn === selectedOpening.side
            }
            playerSide={selectedOpening.side}
            lastMove={currentFrame.lastMove}
            feedback={feedback}
            hintFrom={hintCoords.from}
            hintTo={hintCoords.to}
            engineArrows={
              mode === 'learn'
                ? upcomingAnnotation?.arrows ?? activeAnnotation?.arrows
                : undefined
            }
            squareHighlights={
              mode === 'learn'
                ? upcomingAnnotation?.squareHighlights ?? activeAnnotation?.squareHighlights
                : undefined
            }
            shaking={shaking}
            onMoveAttempt={handleDrillMove}
          />
        </BoardStage>
      </div>

      {/* Right: Repertoire Selector + Coach Panel */}
      <aside className="w-full rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECEEEB] dark:border-[#242B35]">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenInAnalysis(buildOpeningPgn(selectedOpening))}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#2F6F4E] dark:text-emerald-400 hover:underline cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open in Analysis</span>
          </button>
        </div>

        {/* Mode Switch: Learn | Drill */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]">
          <button
            type="button"
            onClick={() => resetSession(selectedOpening, 'learn')}
            className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              mode === 'learn'
                ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                : 'text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            Learn Mode
          </button>
          <button
            type="button"
            onClick={() => resetSession(selectedOpening, 'drill')}
            className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
              mode === 'drill'
                ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                : 'text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            Drill Mode
          </button>
        </div>

        {/* Opening Line Header */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
              {selectedOpening.openingName}
            </h2>
            <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E]">
              {selectedOpening.side === 'w' ? 'White' : 'Black'}
            </span>
          </div>
          <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
            {selectedOpening.variationName} · {selectedOpening.summary}
          </p>
        </div>

        {/* Learn Walkthrough Explanation */}
        {mode === 'learn' && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#ECEEEB] dark:border-[#242B35] text-xs leading-relaxed text-[#374151] dark:text-[#C9D1D9] min-h-[72px]">
              {activeAnnotation ? (
                <>
                  <div className="font-semibold text-[#111827] dark:text-[#F0F3F7] mb-1 tabular-nums">
                    Move {Math.ceil(ply / 2)}
                    {ply % 2 === 1 ? '.' : '…'} {activeAnnotation.san}
                  </div>
                  <p>{activeAnnotation.note}</p>
                </>
              ) : (
                <p>
                  Step through the line with Next to learn the strategic idea behind every move.
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={ply === 0}
                onClick={() => {
                  if (ply > 0) {
                    setPly(ply - 1);
                  }
                }}
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] disabled:opacity-35 inline-flex items-center justify-center gap-1 text-xs font-medium cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={ply === 0}
                onClick={() => setPly(0)}
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] disabled:opacity-35 inline-flex items-center justify-center gap-1 text-xs font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                disabled={ply >= selectedOpening.moves.length}
                onClick={() => {
                  const next = ply + 1;
                  if (next <= selectedOpening.moves.length) {
                    setPly(next);
                    soundEngine.playMove();
                  }
                }}
                className="h-9 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white disabled:opacity-35 inline-flex items-center justify-center gap-1 text-xs font-medium cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Drill Mode Feedback */}
        {mode === 'drill' && (
          <div className="space-y-3">
            {drillDone ? (
              <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-2 text-center">
                <div className="flex items-center justify-center gap-1 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Line Complete!</span>
                </div>
                <p className="text-[11px] text-[#374151] dark:text-[#C9D1D9] tabular-nums">
                  {drillMistakes} {drillMistakes === 1 ? 'mistake' : 'mistakes'} · {drillHints}{' '}
                  {drillHints === 1 ? 'hint' : 'hints'} · Scheduled in Daily Review
                </p>
                <button
                  type="button"
                  onClick={() => resetSession(selectedOpening, 'drill')}
                  className="h-8 px-3 rounded-lg bg-[#2F6F4E] text-white text-xs font-medium cursor-pointer"
                >
                  Drill Again
                </button>
              </div>
            ) : (
              <>
                <div className="p-3 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#ECEEEB] dark:border-[#242B35] text-xs text-[#374151] dark:text-[#C9D1D9] min-h-[58px]">
                  {drillMsg ??
                    (currentTurn === selectedOpening.side
                      ? `Your turn — play move ${Math.ceil((ply + 1) / 2)} for ${
                          selectedOpening.side === 'w' ? 'White' : 'Black'
                        }.`
                      : 'Playing opponent response…')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={showHint || currentTurn !== selectedOpening.side}
                    onClick={() => {
                      setShowHint(true);
                      setDrillHints((h) => h + 1);
                    }}
                    className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] disabled:opacity-45 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                    <span>Hint</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => resetSession(selectedOpening, 'drill')}
                    className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restart</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Repertoire List with Side Filter */}
        <div className="pt-3 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E]">
              Repertoire Lines
            </span>
            <div className="flex items-center gap-1 text-[11px]">
              {(['all', 'w', 'b'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSideFilter(s)}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                    sideFilter === s
                      ? 'bg-[#111827] dark:bg-[#F0F3F7] text-white dark:text-[#0E1116] font-medium'
                      : 'text-[#6B7280] dark:text-[#8B949E] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                  }`}
                >
                  {s === 'all' ? 'All' : s === 'w' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[190px] overflow-y-auto divide-y divide-[#F0F2F0] dark:divide-[#21262D]">
            {filteredOpenings.map((op) => {
              const active = op.id === selectedOpening.id;
              const rec = progress.openings[op.id];
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => resetSession(op, mode)}
                  className={`w-full py-2 px-1.5 text-left flex items-center justify-between gap-2 rounded-md transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2F6F4E]/8 dark:bg-emerald-500/12'
                      : 'hover:bg-[#F6F7F5] dark:hover:bg-[#1F2630]'
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium truncate ${
                        active
                          ? 'text-[#2F6F4E] dark:text-emerald-300'
                          : 'text-[#111827] dark:text-[#F0F3F7]'
                      }`}
                    >
                      {op.openingName}
                    </div>
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] truncate">
                      {op.side === 'w' ? 'White' : 'Black'} · {op.variationName}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-3 h-3 ${
                          n <= (rec?.stars ?? 0)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-[#D1D5DB] dark:text-[#30363D]'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
};
