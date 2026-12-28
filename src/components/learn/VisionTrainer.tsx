import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  ChevronLeft,
  Crosshair,
  Eye,
  Play,
  RotateCcw,
  Timer,
  Trophy,
} from 'lucide-react';
import { BoardStyle, Side } from '../../types/chess';
import { LearnProgressState, VisionBestScores } from '../../types/learn';
import { VISION_HANGING_POSITIONS } from '../../data/learnCurriculum';
import { soundEngine } from '../../utils/sound';
import { BoardStage } from '../BoardStage';
import { AnnotationColor, ChessBoard } from '../ChessBoard';
import { ToggleSwitch } from '../ToggleSwitch';

interface VisionTrainerProps {
  boardStyle: BoardStyle;
  progress: LearnProgressState;
  onBack: () => void;
  onRecordBest: (key: keyof VisionBestScores, score: number) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const EMPTY_FEN = '8/8/8/8/8/8/8/8 w - - 0 1';

function randomSquare(exclude?: string): string {
  for (let i = 0; i < 8; i++) {
    const sq = `${FILES[Math.floor(Math.random() * 8)]}${RANKS[Math.floor(Math.random() * 8)]}`;
    if (sq !== exclude) return sq;
  }
  return 'e4';
}

function resolveOrientation(pref: 'w' | 'b' | 'random'): Side {
  if (pref === 'random') return Math.random() < 0.5 ? 'w' : 'b';
  return pref;
}

/** Find every non-king piece that is attacked by the opponent and has zero same-color defenders */
function computeHangingSquares(fen: string): string[] {
  try {
    const chess = new Chess(fen);
    const hanging: string[] = [];
    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        const opp: Side = cell.color === 'w' ? 'b' : 'w';
        const attacked = chess.attackers(cell.square, opp).length > 0;
        const defended = chess.attackers(cell.square, cell.color).length > 0;
        if (attacked && !defended) {
          hanging.push(cell.square);
        }
      }
    }
    return hanging;
  } catch {
    return [];
  }
}

export const VisionTrainer: React.FC<VisionTrainerProps> = ({
  boardStyle,
  progress,
  onBack,
  onRecordBest,
}) => {
  const [subMode, setSubMode] = useState<'coords' | 'hanging'>('coords');

  // ==================== COORDINATE FINDER STATE ====================
  const [duration, setDuration] = useState<30 | 60>(30);
  const [orientPref, setOrientPref] = useState<'w' | 'b' | 'random'>('w');
  const [hideCoords, setHideCoords] = useState(true);
  const [coordOrientation, setCoordOrientation] = useState<Side>('w');
  const [coordPhase, setCoordPhase] = useState<'ready' | 'active' | 'done'>('ready');
  const [timeLeft, setTimeLeft] = useState(30);
  const [targetSq, setTargetSq] = useState<string>('e4');
  const [coordScore, setCoordScore] = useState(0);
  const [coordMisses, setCoordMisses] = useState(0);
  const [coordStreak, setCoordStreak] = useState(0);
  const [coordIsNewBest, setCoordIsNewBest] = useState(false);
  const [coordFlash, setCoordFlash] = useState<{ square: string; color: AnnotationColor } | null>(
    null
  );

  // ==================== HANGING PIECES STATE ====================
  const [hangIdx, setHangIdx] = useState(0);
  const [foundSquares, setFoundSquares] = useState<string[]>([]);
  const [wrongTap, setWrongTap] = useState<string | null>(null);
  const [hangScore, setHangScore] = useState(0);
  const [hangStreak, setHangStreak] = useState(0);
  const [hangPosDone, setHangPosDone] = useState(false);
  const [showHangHint, setShowHangHint] = useState(false);

  const flashTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const playedTenSecRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Countdown timer for Coordinate Finder
  useEffect(() => {
    if (subMode !== 'coords' || coordPhase !== 'active') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [subMode, coordPhase]);

  // Play 10-second warning outside state updater
  useEffect(() => {
    if (subMode === 'coords' && coordPhase === 'active' && timeLeft === 10 && !playedTenSecRef.current) {
      playedTenSecRef.current = true;
      soundEngine.playTenSeconds();
    }
  }, [subMode, coordPhase, timeLeft]);

  // Finish round when timer hits 0
  useEffect(() => {
    if (subMode === 'coords' && coordPhase === 'active' && timeLeft === 0) {
      setCoordPhase('done');
      setCoordFlash(null);
      const key: keyof VisionBestScores = duration === 30 ? 'coord30' : 'coord60';
      const prevBest = progress.visionBest[key];
      if (coordScore > prevBest) {
        setCoordIsNewBest(true);
        onRecordBest(key, coordScore);
        soundEngine.playAchievement();
      } else {
        soundEngine.playGameEnd();
      }
    }
  }, [subMode, coordPhase, timeLeft, duration, coordScore, progress.visionBest, onRecordBest]);

  const startCoordRound = () => {
    clearTimers();
    playedTenSecRef.current = false;
    const nextSide = resolveOrientation(orientPref);
    setCoordOrientation(nextSide);
    setTargetSq(randomSquare());
    setCoordScore(0);
    setCoordMisses(0);
    setCoordStreak(0);
    setCoordIsNewBest(false);
    setCoordFlash(null);
    setTimeLeft(duration);
    setCoordPhase('active');
    soundEngine.playGameStart();
  };

  const handleCoordSquareClick = useCallback(
    (sq: string) => {
      if (coordPhase !== 'active') return;
      clearTimers();

      if (sq === targetSq) {
        soundEngine.playCorrect();
        setCoordScore((s) => s + 1);
        setCoordStreak((st) => st + 1);
        setCoordFlash({ square: sq, color: 'emerald' });
        setTargetSq(randomSquare(targetSq));
        if (orientPref === 'random') {
          setCoordOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
        }
      } else {
        soundEngine.playWrong();
        setCoordMisses((m) => m + 1);
        setCoordStreak(0);
        setCoordFlash({ square: sq, color: 'rose' });
      }

      flashTimerRef.current = window.setTimeout(() => setCoordFlash(null), 260);
    },
    [coordPhase, targetSq, orientPref, clearTimers]
  );

  // Active Hanging Pieces puzzle
  const activeHangPos = VISION_HANGING_POSITIONS[hangIdx % VISION_HANGING_POSITIONS.length];
  const expectedHanging = useMemo(
    () => computeHangingSquares(activeHangPos.fen),
    [activeHangPos.fen]
  );

  const handleHangingSquareClick = useCallback(
    (sq: string) => {
      if (hangPosDone || foundSquares.includes(sq)) return;
      clearTimers();

      if (expectedHanging.includes(sq)) {
        const nextFound = [...foundSquares, sq];
        setFoundSquares(nextFound);
        setWrongTap(null);

        if (nextFound.length >= expectedHanging.length) {
          const nextScore = hangScore + expectedHanging.length;
          setHangScore(nextScore);
          setHangStreak((s) => s + 1);
          setHangPosDone(true);
          onRecordBest('hangingBest', nextScore);
          soundEngine.playLessonPass();
          advanceTimerRef.current = window.setTimeout(() => {
            setHangIdx((i) => (i + 1) % VISION_HANGING_POSITIONS.length);
            setFoundSquares([]);
            setWrongTap(null);
            setHangPosDone(false);
            setShowHangHint(false);
          }, 1250);
        } else {
          soundEngine.playCorrect();
        }
      } else {
        soundEngine.playWrong();
        setHangStreak(0);
        setWrongTap(sq);
        flashTimerRef.current = window.setTimeout(() => setWrongTap(null), 420);
      }
    },
    [hangPosDone, foundSquares, expectedHanging, hangScore, onRecordBest, clearTimers]
  );

  const handleResetHanging = () => {
    clearTimers();
    setHangIdx(0);
    setFoundSquares([]);
    setWrongTap(null);
    setHangScore(0);
    setHangStreak(0);
    setHangPosDone(false);
    setShowHangHint(false);
  };

  const boardHighlights = useMemo<Array<{ square: string; color: AnnotationColor }>>(() => {
    if (subMode === 'coords') {
      return coordFlash ? [coordFlash] : [];
    }
    const items: Array<{ square: string; color: AnnotationColor }> = foundSquares.map((sq) => ({
      square: sq,
      color: 'emerald',
    }));
    if (wrongTap) {
      items.push({ square: wrongTap, color: 'rose' });
    }
    return items;
  }, [subMode, coordFlash, foundSquares, wrongTap]);

  const coordAccuracy =
    coordScore + coordMisses > 0
      ? Math.round((coordScore / (coordScore + coordMisses)) * 100)
      : 100;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,calc(100dvh-210px),var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left: Centered BoardStage */}
      <div className="w-full min-w-0 flex flex-col items-center">
        <BoardStage showEvalBar={false} isActive={true}>
          <ChessBoard
            fen={subMode === 'coords' ? EMPTY_FEN : activeHangPos.fen}
            puzzleKey={subMode === 'coords' ? 'vision-coords' : `vision-${activeHangPos.id}`}
            orientation={subMode === 'coords' ? coordOrientation : activeHangPos.orientation}
            boardStyle={boardStyle}
            interactive={false}
            playerSide="w"
            hideCoordinates={subMode === 'coords' ? hideCoords : false}
            squareHighlights={boardHighlights}
            onSquareClick={subMode === 'coords' ? handleCoordSquareClick : handleHangingSquareClick}
            onMoveAttempt={() => {}}
          />

          {/* Big translucent target square callout during active Coordinate Finder */}
          {subMode === 'coords' && coordPhase === 'active' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
              <div className="px-6 py-3 rounded-2xl bg-[#111827]/72 dark:bg-black/70 backdrop-blur-[2px] text-white text-5xl sm:text-6xl font-bold tracking-tight tabular-nums shadow-lg select-none">
                {targetSq}
              </div>
            </div>
          )}
        </BoardStage>
      </div>

      {/* Right: Vision Trainer Control Panel */}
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
          <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E]">
            Board Vision
          </span>
        </div>

        {/* Sub-mode Toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]">
          <button
            type="button"
            onClick={() => {
              clearTimers();
              if (subMode === 'hanging' && hangPosDone) {
                setHangIdx((i) => (i + 1) % VISION_HANGING_POSITIONS.length);
                setFoundSquares([]);
                setWrongTap(null);
                setHangPosDone(false);
                setShowHangHint(false);
              }
              setSubMode('coords');
              setCoordPhase('ready');
              setCoordFlash(null);
              setTimeLeft(duration);
            }}
            className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              subMode === 'coords'
                ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                : 'text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Coordinates</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearTimers();
              setCoordFlash(null);
              setSubMode('hanging');
            }}
            className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              subMode === 'hanging'
                ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                : 'text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Hanging Pieces</span>
          </button>
        </div>

        {/* ==================== COORDINATES PANEL ==================== */}
        {subMode === 'coords' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                Coordinate Finder
              </h2>
              <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
                Tap each named square as fast as you can before the clock runs out.
              </p>
            </div>

            {coordPhase === 'active' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] inline-flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      Time
                    </div>
                    <div
                      className={`text-lg font-semibold tabular-nums ${
                        timeLeft <= 10
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[#111827] dark:text-[#F0F3F7]'
                      }`}
                    >
                      {timeLeft}s
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Score</div>
                    <div className="text-lg font-semibold tabular-nums text-[#2F6F4E] dark:text-emerald-400">
                      {coordScore}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                    <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Streak</div>
                    <div className="text-lg font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                      {coordStreak}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    clearTimers();
                    setCoordPhase('ready');
                    setCoordFlash(null);
                    setTimeLeft(duration);
                  }}
                  className="h-9 w-full rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] cursor-pointer"
                >
                  End Round
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {coordPhase === 'done' && (
                  <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F5137] dark:text-emerald-300 tabular-nums">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <span>
                        {coordScore} found{coordIsNewBest ? ' · New Best!' : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#525866] dark:text-[#8B949E] tabular-nums">
                      {coordAccuracy}% accuracy · {coordMisses} {coordMisses === 1 ? 'miss' : 'misses'}
                    </div>
                  </div>
                )}

                {/* Duration selector */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#525866] dark:text-[#8B949E]">Duration</span>
                  <div className="flex gap-1">
                    {([30, 60] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setDuration(d);
                          setTimeLeft(d);
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                          duration === d
                            ? 'bg-[#111827] dark:bg-[#F0F3F7] text-white dark:text-[#0E1116]'
                            : 'bg-[#F1F3F2] dark:bg-[#0E1116] text-[#525866] dark:text-[#8B949E]'
                        }`}
                      >
                        {d}s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Orientation selector */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#525866] dark:text-[#8B949E]">Orientation</span>
                  <div className="flex gap-1">
                    {(['w', 'b', 'random'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => {
                          setOrientPref(o);
                          if (o !== 'random') setCoordOrientation(o);
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                          orientPref === o
                            ? 'bg-[#111827] dark:bg-[#F0F3F7] text-white dark:text-[#0E1116]'
                            : 'bg-[#F1F3F2] dark:bg-[#0E1116] text-[#525866] dark:text-[#8B949E]'
                        }`}
                      >
                        {o === 'w' ? 'White' : o === 'b' ? 'Black' : 'Random'}
                      </button>
                    ))}
                  </div>
                </div>

                <ToggleSwitch
                  label="Hide board coordinates"
                  checked={hideCoords}
                  onChange={() => setHideCoords((v) => !v)}
                  compact
                />

                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums pt-1 border-t border-[#F0F2F0] dark:border-[#21262D]">
                  Personal best · 30s: {progress.visionBest.coord30} · 60s:{' '}
                  {progress.visionBest.coord60}
                </div>

                <button
                  type="button"
                  onClick={startCoordRound}
                  className="h-10 w-full rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>{coordPhase === 'done' ? 'Play Again' : `Start ${duration}s Round`}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== HANGING PIECES PANEL ==================== */}
        {subMode === 'hanging' && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums">
                <span>
                  Position {hangIdx + 1} of {VISION_HANGING_POSITIONS.length}
                </span>
                <span>Best: {progress.visionBest.hangingBest}</span>
              </div>
              <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                Find All Hanging Pieces
              </h2>
              <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
                Tap every piece on either side that is attacked and completely undefended.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Found</div>
                <div className="text-lg font-semibold tabular-nums text-[#2F6F4E] dark:text-emerald-400">
                  {foundSquares.length}/{expectedHanging.length}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Score</div>
                <div className="text-lg font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                  {hangScore}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116]">
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Streak</div>
                <div className="text-lg font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                  {hangStreak}
                </div>
              </div>
            </div>

            {hangPosDone && (
              <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-[#1F5137] dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>All hanging pieces spotted! Loading next…</span>
              </div>
            )}

            {showHangHint && !hangPosDone && (
              <div className="px-3 py-2 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#242B35] text-xs text-[#374151] dark:text-[#C9D1D9]">
                {activeHangPos.hint}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setShowHangHint(true)}
                disabled={showHangHint || hangPosDone}
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-45 cursor-pointer"
              >
                Show Clue
              </button>
              <button
                type="button"
                onClick={handleResetHanging}
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
