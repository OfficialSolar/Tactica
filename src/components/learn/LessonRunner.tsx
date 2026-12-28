import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Star,
  Swords,
  Undo2,
  XCircle,
} from 'lucide-react';
import { BoardStyle, Difficulty, PromotionPiece, Side } from '../../types/chess';
import {
  DrillStep,
  ExplainStep,
  LearnLesson,
  LessonStep,
  SparStep,
} from '../../types/learn';
import { stockfishService } from '../../engine/stockfishService';
import { computeMaterialDiff } from '../../utils/fenHelpers';
import { getBotProfile } from '../../utils/gameConfig';
import { computeLessonAccuracy, computeStarRating } from '../../utils/learnProgress';
import { soundEngine } from '../../utils/sound';
import { BoardStage } from '../BoardStage';
import { ChessBoard } from '../ChessBoard';
import { EvalBar } from '../EvalBar';
import { ToggleSwitch } from '../ToggleSwitch';

interface LessonRunnerProps {
  lesson: LearnLesson;
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  isActive?: boolean;
  isDailyReview?: boolean;
  onBack: () => void;
  onStepComplete: (lessonId: string, stepId: string) => void;
  onLessonComplete: (
    lessonId: string,
    allStepIds: string[],
    mistakes: number,
    hintsUsed: number,
    isDailyReview: boolean
  ) => void;
  onPracticeMotif?: (motifKey: string, label: string, difficulty: Difficulty) => void;
  onNextLesson?: () => void;
}

const SF_OWNER = 'learn-spar';

function applyFlexibleMove(chess: Chess, moveStr: string) {
  try {
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moveStr)) {
      return chess.move({
        from: moveStr.slice(0, 2),
        to: moveStr.slice(2, 4),
        promotion: moveStr.length === 5 ? (moveStr[4] as PromotionPiece) : undefined,
      });
    }
    return chess.move(moveStr);
  } catch {
    return null;
  }
}

function playMoveSound(applied: { captured?: string; san: string; flags: string; promotion?: string }) {
  if (applied.san.includes('#') || applied.san.includes('+')) soundEngine.playCheck();
  else if (applied.promotion) soundEngine.playPromote();
  else if (applied.flags.includes('k') || applied.flags.includes('q')) soundEngine.playCastle();
  else if (applied.captured) soundEngine.playCapture();
  else soundEngine.playMove();
}

export const LessonRunner: React.FC<LessonRunnerProps> = ({
  lesson,
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  isActive = true,
  isDailyReview = false,
  onBack,
  onStepComplete,
  onLessonComplete,
  onPracticeMotif,
  onNextLesson,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [maxUnlockedStepIdx, setMaxUnlockedStepIdx] = useState(0);
  const [completedAll, setCompletedAll] = useState(false);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [totalHints, setTotalHints] = useState(0);

  // Per-step state
  const step: LessonStep = lesson.steps[stepIdx] ?? lesson.steps[0];
  const [boardFen, setBoardFen] = useState(step.fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [feedback, setFeedback] = useState<{
    from: string;
    to: string;
    type: 'correct' | 'wrong';
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [coachMsg, setCoachMsg] = useState<string | null>(null);
  const [coachTone, setCoachTone] = useState<'neutral' | 'good' | 'bad'>('neutral');
  const [stepSolved, setStepSolved] = useState(false);
  const [hintStage, setHintStage] = useState<0 | 1 | 2>(0);

  // Drill state
  const [drillPly, setDrillPly] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(false);

  // Sparring state (Stockfish 19 lite)
  const [sparHistory, setSparHistory] = useState<string[]>([]);
  const [sparMovesPlayed, setSparMovesPlayed] = useState(0);
  const [sparPliesPlayed, setSparPliesPlayed] = useState(0);
  const [sparThinking, setSparThinking] = useState(false);
  const [sparEvalOn, setSparEvalOn] = useState(false);
  const [sparEvalCp, setSparEvalCp] = useState<number>(0);
  const [sparMateIn, setSparMateIn] = useState<number | null>(null);
  const [sparStatus, setSparStatus] = useState<'loading' | 'active' | 'won' | 'failed'>('active');
  const [sfReady, setSfReady] = useState(false);
  const [sfRetryCount, setSfRetryCount] = useState(0);

  const timersRef = useRef<Set<number>>(new Set());
  const feedbackTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const sparAbortRef = useRef(0);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current.clear();
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  // Reset per-step state whenever lesson or step changes
  useEffect(() => {
    clearTimers();
    sparAbortRef.current++;
    setBoardFen(step.fen);
    setLastMove(null);
    setFeedback(null);
    setShaking(false);
    setCoachMsg(null);
    setCoachTone('neutral');
    setStepSolved(false);
    setHintStage(0);
    setDrillPly(0);
    setDemoPlaying(false);
    setSparHistory([step.fen]);
    setSparMovesPlayed(0);
    setSparPliesPlayed(0);
    setSparThinking(false);
    setSparStatus(step.type === 'spar' ? 'loading' : 'active');
    setSparEvalCp(0);
    setSparMateIn(null);
  }, [lesson.id, step.id, step.fen, step.type, clearTimers]);

  // Clean up Stockfish & timers on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      sparAbortRef.current++;
      stockfishService.release(SF_OWNER);
    };
  }, [clearTimers]);

  // Acquire Stockfish lite lazily only when entering a sparring step
  useEffect(() => {
    if (step.type !== 'spar') {
      stockfishService.release(SF_OWNER);
      setSfReady(false);
      return;
    }

    let cancelled = false;
    setSparStatus('loading');
    void stockfishService
      .acquire(
        SF_OWNER,
        {
          onStatus: (status) => {
            if (cancelled) return;
            if (status === 'ready') setSfReady(true);
          },
        },
        'lite'
      )
      .then(() => {
        if (!cancelled) {
          setSfReady(true);
          setSparStatus('active');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCoachMsg('Could not load local Stockfish engine. You can skip or retry.');
          setCoachTone('bad');
          setSparStatus('failed');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [step.id, step.type, sfRetryCount]);

  // Update optional eval bar during sparring
  useEffect(() => {
    if (step.type !== 'spar' || !sparEvalOn || !sfReady || sparThinking || sparStatus !== 'active') {
      return;
    }
    const token = sparAbortRef.current;
    void stockfishService.evaluateSinglePosition(SF_OWNER, boardFen, 8, 1).then((res) => {
      if (!res || sparAbortRef.current !== token) return;
      setSparEvalCp(res.scoreCp);
      setSparMateIn(res.mateIn);
    });
  }, [step.type, sparEvalOn, sfReady, sparThinking, sparStatus, boardFen]);

  // Expected drill move hint coordinates
  const drillHintCoords = useMemo(() => {
    if (step.type !== 'drill' || hintStage === 0) return { from: null, to: null };
    const expected = step.solution[drillPly];
    if (!expected) return { from: null, to: null };
    try {
      const sim = new Chess(boardFen);
      const applied = applyFlexibleMove(sim, expected);
      if (!applied) return { from: null, to: null };
      return {
        from: applied.from,
        to: hintStage >= 2 ? applied.to : null,
      };
    } catch {
      return { from: null, to: null };
    }
  }, [step, boardFen, drillPly, hintStage]);

  // Play animated concept walkthrough demo line
  const handlePlayDemo = () => {
    if (step.type !== 'explain' || !step.demoLine?.length || demoPlaying) return;
    clearTimers();
    setDemoPlaying(true);
    setBoardFen(step.fen);
    setLastMove(null);

    const sim = new Chess(step.fen);
    step.demoLine.forEach((mv, idx) => {
      schedule(() => {
        const applied = applyFlexibleMove(sim, mv);
        if (!applied) return;
        setBoardFen(sim.fen());
        setLastMove({ from: applied.from, to: applied.to });
        playMoveSound(applied);
        if (idx === step.demoLine!.length - 1) {
          schedule(() => setDemoPlaying(false), 500);
        }
      }, 450 + idx * 750);
    });
  };

  const handleResetDemo = () => {
    clearTimers();
    setDemoPlaying(false);
    setBoardFen(step.fen);
    setLastMove(null);
  };

  const finishStepSuccess = useCallback(
    (message?: string) => {
      setStepSolved(true);
      setMaxUnlockedStepIdx((prev) => Math.max(prev, Math.min(lesson.steps.length - 1, stepIdx + 1)));
      onStepComplete(lesson.id, step.id);
      if (message) {
        setCoachMsg(message);
        setCoachTone('good');
      }
      schedule(() => {
        soundEngine.playLessonPass();
      }, 380);
    },
    [lesson.id, lesson.steps.length, step.id, stepIdx, onStepComplete, schedule]
  );

  const advanceOrFinishLesson = () => {
    if (stepIdx < lesson.steps.length - 1) {
      const next = stepIdx + 1;
      setMaxUnlockedStepIdx((prev) => Math.max(prev, next));
      setStepIdx(next);
    } else {
      setCompletedAll(true);
      onLessonComplete(
        lesson.id,
        lesson.steps.map((s) => s.id),
        totalMistakes,
        totalHints,
        isDailyReview
      );
      soundEngine.playAchievement();
    }
  };

  const checkSparObjective = useCallback(
    (
      chess: Chess,
      movesPlayed: number,
      pliesPlayed: number,
      spar: SparStep,
      didPromote = false
    ): 'won' | 'failed' | 'active' => {
      const obj = spar.objective;
      if (chess.isCheckmate()) {
        // Side to move is checkmated -> opposite side won
        const winner = chess.turn() === 'w' ? 'b' : 'w';
        return winner === spar.playerSide ? 'won' : 'failed';
      }
      if (chess.isStalemate() || chess.isDraw()) {
        return obj.kind === 'survive_plies' ? 'won' : 'failed';
      }

      if (obj.kind === 'checkmate') {
        return movesPlayed >= obj.maxMoves ? 'failed' : 'active';
      }
      if (obj.kind === 'promote') {
        if (didPromote) return 'won';
        const board = chess.board();
        for (let r = 0; r < 8; r++) {
          for (let f = 0; f < 8; f++) {
            const p = board[r][f];
            if (p && p.color === spar.playerSide && p.type === 'q') return 'won';
          }
        }
        return movesPlayed >= obj.maxMoves ? 'failed' : 'active';
      }
      if (obj.kind === 'survive_plies') {
        return pliesPlayed >= obj.plies ? 'won' : 'active';
      }
      if (obj.kind === 'win_material') {
        const sign = spar.playerSide === 'w' ? 1 : -1;
        const startLead = computeMaterialDiff(spar.fen).whiteLead * sign;
        const currLead = computeMaterialDiff(chess.fen()).whiteLead * sign;
        if ((currLead - startLead) * 100 >= obj.minCpAdvantage) return 'won';
        return movesPlayed >= obj.maxMoves ? 'failed' : 'active';
      }
      return 'active';
    },
    []
  );

  const handleMoveAttempt = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      if (stepSolved) return;

      // ---------- DRILL ----------
      if (step.type === 'drill') {
        const drill = step as DrillStep;
        const expectedStr = drill.solution[drillPly];
        if (!expectedStr) return;

        const sim = new Chess(boardFen);
        let applied;
        try {
          applied = sim.move({ from, to, promotion });
        } catch {
          return;
        }
        if (!applied) return;

        const expChess = new Chess(boardFen);
        const expectedApplied = applyFlexibleMove(expChess, expectedStr);
        if (!expectedApplied) return;

        let matches =
          applied.from === expectedApplied.from &&
          applied.to === expectedApplied.to &&
          (applied.promotion ?? '') === (expectedApplied.promotion ?? '');

        let matchedAltFirst = false;
        if (!matches && drillPly === 0 && drill.acceptedFirstMoves?.length) {
          for (const altStr of drill.acceptedFirstMoves) {
            const altChess = new Chess(boardFen);
            const altApplied = applyFlexibleMove(altChess, altStr);
            if (
              altApplied &&
              applied.from === altApplied.from &&
              applied.to === altApplied.to &&
              (applied.promotion ?? '') === (altApplied.promotion ?? '')
            ) {
              matches = true;
              matchedAltFirst = true;
              break;
            }
          }
        }

        // Honor any legal checkmate on the final ply when isCheckmate is set
        if (
          !matches &&
          drill.isCheckmate &&
          drillPly + 1 >= drill.solution.length &&
          sim.isCheckmate()
        ) {
          matches = true;
        }

        if (matches) {
          playMoveSound(applied);
          setBoardFen(sim.fen());
          setLastMove({ from: applied.from, to: applied.to });
          setFeedback({ from: applied.from, to: applied.to, type: 'correct' });
          setHintStage(0);

          const nextPly = drillPly + 1;
          if (nextPly >= drill.solution.length || (matchedAltFirst && drill.solution.length === 1)) {
            finishStepSuccess(drill.successNote ?? 'Spot on!');
            return;
          }

          setDrillPly(nextPly);
          setCoachMsg('Good move — keep going!');
          setCoachTone('good');

          // Play opponent reply automatically after short pause
          const replyStr = drill.solution[nextPly];
          schedule(() => {
            const replyApplied = applyFlexibleMove(sim, replyStr);
            if (!replyApplied) return;
            playMoveSound(replyApplied);
            setBoardFen(sim.fen());
            setLastMove({ from: replyApplied.from, to: replyApplied.to });
            setFeedback(null);

            const afterReplyPly = nextPly + 1;
            if (afterReplyPly >= drill.solution.length) {
              finishStepSuccess(drill.successNote ?? 'Solved!');
            } else {
              setDrillPly(afterReplyPly);
            }
          }, 420);
        } else {
          // Wrong move: check mistakeHints by UCI or SAN (strip +/#)
          const uci = from + to + (promotion ?? '');
          const bareSan = applied.san.replace(/[+#]$/, '');
          const customHint =
            drill.mistakeHints?.[uci] ??
            drill.mistakeHints?.[applied.san] ??
            drill.mistakeHints?.[bareSan];

          soundEngine.playWrong();
          setTotalMistakes((m) => m + 1);
          setShaking(true);
          setFeedback({ from, to, type: 'wrong' });
          setCoachMsg(customHint ?? `${applied.san} isn't best here. Look for a more forcing move.`);
          setCoachTone('bad');

          if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
          shakeTimerRef.current = window.setTimeout(() => {
            shakeTimerRef.current = null;
            setShaking(false);
          }, 280);
          if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = window.setTimeout(() => {
            feedbackTimerRef.current = null;
            setFeedback(null);
          }, 650);
        }
        return;
      }

      // ---------- SPARRING ----------
      if (step.type === 'spar' && sparStatus === 'active' && !sparThinking && sfReady) {
        const spar = step as SparStep;
        const sim = new Chess(boardFen);
        if (sim.turn() !== spar.playerSide) return;
        let applied;
        try {
          applied = sim.move({ from, to, promotion });
        } catch {
          return;
        }
        if (!applied) return;

        playMoveSound(applied);
        const prevFenBeforeMove = boardFen;
        const prevHistoryLen = sparHistory.length;
        const nextFen = sim.fen();
        const nextMoves = sparMovesPlayed + 1;
        const nextPlies = sparPliesPlayed + 1;

        setBoardFen(nextFen);
        setLastMove({ from: applied.from, to: applied.to });
        setSparHistory((prev) => [...prev, nextFen]);
        setSparMovesPlayed(nextMoves);
        setSparPliesPlayed(nextPlies);

        const outcome = checkSparObjective(sim, nextMoves, nextPlies, spar, Boolean(applied.promotion));
        if (outcome === 'won') {
          setSparStatus('won');
          finishStepSuccess('Objective achieved against Stockfish!');
          return;
        }
        if (outcome === 'failed') {
          setSparStatus('failed');
          setCoachMsg(
            sim.isStalemate()
              ? 'Stalemate! Restart and leave the king one legal square.'
              : 'Objective missed — give it another try!'
          );
          setCoachTone('bad');
          soundEngine.playLessonFail();
          return;
        }

        // Request Stockfish reply
        setSparThinking(true);
        const token = ++sparAbortRef.current;
        const baseProfile = getBotProfile(Math.max(1, Math.min(25, spar.engineLevel)));
        const profile =
          spar.searchDepth !== undefined
            ? { ...baseProfile, searchDepth: spar.searchDepth }
            : baseProfile;

        const rollbackWithError = () => {
          setBoardFen(prevFenBeforeMove);
          setLastMove(null);
          setSparHistory((prev) => prev.slice(0, prevHistoryLen));
          setSparMovesPlayed((m) => Math.max(0, m - 1));
          setSparPliesPlayed((p) => Math.max(0, p - 1));
          setCoachMsg('Stockfish could not respond — please try your move again.');
          setCoachTone('bad');
        };

        void stockfishService
          .findBotMove(SF_OWNER, nextFen, profile)
          .then((botMove) => {
            if (sparAbortRef.current !== token) return;
            setSparThinking(false);
            if (!botMove) {
              rollbackWithError();
              return;
            }

            const replyChess = new Chess(nextFen);
            let reply;
            try {
              reply = replyChess.move({
                from: botMove.from,
                to: botMove.to,
                promotion: botMove.promotion,
              });
            } catch {
              rollbackWithError();
              return;
            }
            if (!reply) {
              rollbackWithError();
              return;
            }

            playMoveSound(reply);
            const replyFen = replyChess.fen();
            const replyPlies = nextPlies + 1;
            setBoardFen(replyFen);
            setLastMove({ from: reply.from, to: reply.to });
            setSparHistory((prev) => [...prev, replyFen]);
            setSparPliesPlayed(replyPlies);

            const afterOutcome = checkSparObjective(replyChess, nextMoves, replyPlies, spar);
            if (afterOutcome === 'won') {
              setSparStatus('won');
              finishStepSuccess('Objective achieved against Stockfish!');
            } else if (afterOutcome === 'failed') {
              setSparStatus('failed');
              setCoachMsg('Stockfish held on or won — restart to try a cleaner plan!');
              setCoachTone('bad');
              soundEngine.playLessonFail();
            }
          })
          .catch(() => {
            if (sparAbortRef.current !== token) return;
            setSparThinking(false);
            rollbackWithError();
          });
      }
    },
    [
      step,
      stepSolved,
      drillPly,
      boardFen,
      sparHistory.length,
      sparStatus,
      sparThinking,
      sfReady,
      sparMovesPlayed,
      sparPliesPlayed,
      checkSparObjective,
      finishStepSuccess,
      schedule,
    ]
  );

  const handleSparTakeback = () => {
    if (step.type !== 'spar' || sparThinking || stepSolved) return;
    const currentTurn = (boardFen.split(' ')[1] as Side) || 'w';
    const pliesToPop = currentTurn === step.playerSide ? 2 : 1;
    if (sparHistory.length <= pliesToPop) return;

    sparAbortRef.current++;
    const nextHist = sparHistory.slice(0, -pliesToPop);
    const prevFen = nextHist[nextHist.length - 1];
    setSparHistory(nextHist);
    setBoardFen(prevFen);
    setLastMove(null);
    setSparMovesPlayed((m) => Math.max(0, m - 1));
    setSparPliesPlayed((p) => Math.max(0, p - pliesToPop));
    setSparStatus('active');
    setStepSolved(false);
    setCoachMsg(null);
  };

  const handleSparRestart = () => {
    sparAbortRef.current++;
    setBoardFen(step.fen);
    setLastMove(null);
    setSparHistory([step.fen]);
    setSparMovesPlayed(0);
    setSparPliesPlayed(0);
    setSparThinking(false);
    setCoachMsg(null);
    setStepSolved(false);
    if (sfReady) {
      setSparStatus('active');
    } else {
      setSparStatus('loading');
      setSfRetryCount((c) => c + 1);
    }
  };

  const handleHint = () => {
    if (step.type !== 'drill' || stepSolved) return;
    const playerSide = (step.fen.split(' ')[1] as Side) || step.orientation;
    if (boardFen.split(' ')[1] !== playerSide) return;
    if (hintStage === 0) {
      setTotalHints((h) => h + 1);
      setHintStage(1);
    } else if (hintStage === 1) {
      setHintStage(2);
      setCoachMsg(step.hintText);
      setCoachTone('neutral');
    }
  };

  // Fresh callback refs so the scoped keyboard listener never uses stale closures
  const keyStateRef = useRef({
    completedAll,
    step,
    stepIdx,
    maxUnlockedStepIdx,
    stepSolved,
    hintStage,
    demoPlaying,
    hasLastMove: Boolean(lastMove),
    isPlayerTurn:
      boardFen.split(' ')[1] === ((step.fen.split(' ')[1] as Side) || step.orientation),
    canSparTakeback:
      step.type === 'spar' &&
      !stepSolved &&
      !sparThinking &&
      sparHistory.length >
        (((boardFen.split(' ')[1] as Side) || 'w') === step.playerSide ? 2 : 1),
    onBack,
    onNextLesson,
    onStepComplete,
    advanceOrFinishLesson,
    handlePlayDemo,
    handleResetDemo,
    handleHint,
    handleSparRestart,
    handleSparTakeback,
  });
  keyStateRef.current = {
    completedAll,
    step,
    stepIdx,
    maxUnlockedStepIdx,
    stepSolved,
    hintStage,
    demoPlaying,
    hasLastMove: Boolean(lastMove),
    isPlayerTurn:
      boardFen.split(' ')[1] === ((step.fen.split(' ')[1] as Side) || step.orientation),
    canSparTakeback:
      step.type === 'spar' &&
      !stepSolved &&
      !sparThinking &&
      sparHistory.length >
        (((boardFen.split(' ')[1] as Side) || 'w') === step.playerSide ? 2 : 1),
    onBack,
    onNextLesson,
    onStepComplete,
    advanceOrFinishLesson,
    handlePlayDemo,
    handleResetDemo,
    handleHint,
    handleSparRestart,
    handleSparTakeback,
  };

  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const s = keyStateRef.current;

      if (e.key === 'Escape') {
        e.preventDefault();
        s.onBack();
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (!s.completedAll && s.stepIdx > 0) {
          e.preventDefault();
          setStepIdx((i) => Math.max(0, i - 1));
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        if (!s.completedAll && s.stepIdx < s.maxUnlockedStepIdx) {
          e.preventDefault();
          setStepIdx((i) => Math.min(s.maxUnlockedStepIdx, i + 1));
        }
        return;
      }

      if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
        if (s.completedAll) {
          e.preventDefault();
          if (s.onNextLesson) s.onNextLesson();
          else s.onBack();
          return;
        }
        if (s.step.type === 'explain') {
          e.preventDefault();
          s.onStepComplete(lesson.id, s.step.id);
          s.advanceOrFinishLesson();
          return;
        }
        if (s.stepSolved) {
          e.preventDefault();
          s.advanceOrFinishLesson();
        }
        return;
      }

      if (s.completedAll) return;
      const key = e.key.toLowerCase();

      if (key === 'p' && s.step.type === 'explain' && s.step.demoLine?.length && !s.demoPlaying) {
        e.preventDefault();
        s.handlePlayDemo();
      } else if (
        key === 'h' &&
        s.step.type === 'drill' &&
        !s.stepSolved &&
        s.hintStage < 2 &&
        s.isPlayerTurn
      ) {
        e.preventDefault();
        s.handleHint();
      } else if (key === 'r') {
        if (s.step.type === 'explain' && s.hasLastMove && !s.demoPlaying) {
          e.preventDefault();
          s.handleResetDemo();
        } else if (s.step.type === 'spar') {
          e.preventDefault();
          s.handleSparRestart();
        }
      } else if (
        (key === 'u' || key === 'z' || e.key === 'Backspace') &&
        s.canSparTakeback
      ) {
        e.preventDefault();
        s.handleSparTakeback();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, lesson.id]);

  // ==================== LESSON COMPLETE SUMMARY ====================
  if (completedAll) {
    const stars = computeStarRating(totalMistakes, totalHints);
    const accuracy = computeLessonAccuracy(totalMistakes, totalHints);

    return (
      <div className="w-full max-w-[540px] mx-auto p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] shadow-sm text-center space-y-5">
        <div className="flex items-center justify-center gap-1.5" aria-label={`${stars} out of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={`w-8 h-8 ${
                n <= stars ? 'fill-amber-400 text-amber-400' : 'text-[#D1D5DB] dark:text-[#30363D]'
              }`}
            />
          ))}
        </div>

        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            {lesson.title} Mastered
          </h2>
          <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] tabular-nums">
            {accuracy}% accuracy · {totalMistakes} {totalMistakes === 1 ? 'mistake' : 'mistakes'} ·{' '}
            {totalHints} {totalHints === 1 ? 'hint' : 'hints'} · Added to spaced-repetition review
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          {lesson.linkedMotifKey && onPracticeMotif && (
            <button
              type="button"
              onClick={() =>
                onPracticeMotif(
                  lesson.linkedMotifKey!,
                  lesson.linkedMotifLabel ?? lesson.title,
                  lesson.difficulty
                )
              }
              className="h-10 w-full rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>Practice this motif in Puzzles</span>
            </button>
          )}

          {onNextLesson && (
            <button
              type="button"
              onClick={onNextLesson}
              className="h-10 w-full rounded-lg bg-[#111827] hover:bg-[#1F2937] dark:bg-[#F0F3F7] dark:hover:bg-white text-white dark:text-[#0E1116] text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Next Lesson</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onBack}
            className="h-10 w-full rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] text-sm font-medium transition-colors cursor-pointer"
          >
            Back to Learn
          </button>
        </div>
      </div>
    );
  }

  const sparProgress =
    step.type === 'spar'
      ? step.objective.kind === 'survive_plies'
        ? { current: sparPliesPlayed, target: step.objective.plies, label: 'plies defended' }
        : { current: sparMovesPlayed, target: step.objective.maxMoves, label: 'moves used' }
      : null;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,calc(100dvh-210px),var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left: Centered BoardStage */}
      <div className="w-full min-w-0 flex flex-col items-center">
        <BoardStage
          showEvalBar={step.type === 'spar' && sparEvalOn}
          isActive={true}
          evalBar={<EvalBar scoreCp={sparEvalCp} mateIn={sparMateIn} orientation={step.orientation} />}
        >
          <ChessBoard
            fen={boardFen}
            puzzleKey={`${lesson.id}-${step.id}`}
            orientation={step.orientation}
            boardStyle={boardStyle}
            confirmPromotion={confirmPromotion}
            autoQueen={autoQueen}
            interactive={
              (step.type === 'drill' && !stepSolved) ||
              (step.type === 'spar' && sparStatus === 'active' && !sparThinking && sfReady)
            }
            playerSide={
              step.type === 'spar'
                ? step.playerSide
                : (step.fen.split(' ')[1] as Side) || step.orientation
            }
            lastMove={lastMove}
            feedback={feedback}
            hintFrom={drillHintCoords.from}
            hintTo={drillHintCoords.to}
            engineArrows={step.type === 'explain' ? step.arrows : step.type === 'drill' && hintStage >= 2 ? step.arrows : undefined}
            squareHighlights={step.type !== 'spar' ? step.squareHighlights : undefined}
            shaking={shaking}
            onMoveAttempt={handleMoveAttempt}
          />
        </BoardStage>
      </div>

      {/* Right: Coaching Panel */}
      <aside className="w-full rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] shadow-xs p-5 space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECEEEB] dark:border-[#242B35]">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E] tabular-nums">
            Step {stepIdx + 1} of {lesson.steps.length}
          </span>
        </div>

        {/* Step Progress Dots */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {lesson.steps.map((s, idx) => (
            <div
              key={s.id}
              className={`h-1 flex-1 rounded-full transition-colors ${
                idx < stepIdx || (idx === stepIdx && stepSolved)
                  ? 'bg-[#2F6F4E] dark:bg-emerald-400'
                  : idx === stepIdx
                  ? 'bg-[#2F6F4E]/45 dark:bg-emerald-400/45'
                  : 'bg-[#ECEEEB] dark:bg-[#242B35]'
              }`}
            />
          ))}
        </div>

        {/* Step Heading & Copy */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400 uppercase tracking-wider">
            {step.type === 'explain'
              ? 'Concept'
              : step.type === 'drill'
              ? 'Guided Drill'
              : 'Live Sparring'}
          </div>
          <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            {step.title}
          </h2>
          <p className="text-sm text-[#374151] dark:text-[#C9D1D9] leading-relaxed">
            {step.type === 'explain' ? (step as ExplainStep).coaching : step.prompt}
          </p>
        </div>

        {/* Feedback / Mistake Hint Callout */}
        {coachMsg && (
          <div
            role="status"
            className={`px-3 py-2.5 rounded-lg border text-xs leading-relaxed flex items-start gap-2 ${
              coachTone === 'good'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-[#1F5137] dark:text-emerald-300'
                : coachTone === 'bad'
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9]'
            }`}
          >
            {coachTone === 'good' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : coachTone === 'bad' ? (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            )}
            <span>{coachMsg}</span>
          </div>
        )}

        {/* Sparring HUD */}
        {step.type === 'spar' && sparProgress && (
          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[#525866] dark:text-[#8B949E] tabular-nums">
                <span>
                  {sparStatus === 'loading' ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Loading Stockfish 19…
                    </span>
                  ) : sparThinking ? (
                    'Stockfish thinking…'
                  ) : sparStatus === 'won' ? (
                    'Completed!'
                  ) : sparStatus === 'failed' ? (
                    'Try again'
                  ) : (
                    'Your move'
                  )}
                </span>
                <span>
                  {sparProgress.current}/{sparProgress.target} {sparProgress.label}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#ECEEEB] dark:bg-[#21262D] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-400 transition-all duration-200"
                  style={{
                    width: `${Math.min(100, Math.round((sparProgress.current / Math.max(1, sparProgress.target)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <ToggleSwitch
              label="Evaluation Bar"
              checked={sparEvalOn}
              onChange={() => setSparEvalOn((v) => !v)}
              compact
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSparTakeback}
                disabled={
                  stepSolved ||
                  sparThinking ||
                  sparHistory.length <= (((boardFen.split(' ')[1] as Side) || 'w') === step.playerSide ? 2 : 1)
                }
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Take back</span>
              </button>
              <button
                type="button"
                onClick={handleSparRestart}
                className="h-9 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        )}

        {/* Primary Actions */}
        <div className="pt-2 space-y-2">
          {step.type === 'explain' && (
            <>
              {(step as ExplainStep).demoLine && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handlePlayDemo}
                    disabled={demoPlaying}
                    className="h-9 flex-1 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{demoPlaying ? 'Playing…' : 'Play Idea'}</span>
                  </button>
                  {lastMove && !demoPlaying && (
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      aria-label="Reset demo"
                      className="h-9 px-3 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs text-[#525866] dark:text-[#8B949E] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  onStepComplete(lesson.id, step.id);
                  advanceOrFinishLesson();
                }}
                className="h-10 w-full rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>{stepIdx < lesson.steps.length - 1 ? 'Continue' : 'Finish Lesson'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          {step.type === 'drill' && !stepSolved && (
            <button
              type="button"
              onClick={handleHint}
              disabled={hintStage >= 2 || boardFen.split(' ')[1] !== ((step.fen.split(' ')[1] as Side) || step.orientation)}
              className="h-9 w-full rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>{hintStage === 0 ? 'Hint' : hintStage === 1 ? 'Show target & clue' : 'Hint shown'}</span>
            </button>
          )}

          {(step.type === 'drill' || step.type === 'spar') && stepSolved && (
            <button
              type="button"
              onClick={advanceOrFinishLesson}
              className="h-10 w-full rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{stepIdx < lesson.steps.length - 1 ? 'Next Step' : 'Complete Lesson'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
