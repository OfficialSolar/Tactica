import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Chess } from 'chess.js';
import { BarChart3, Check, ChevronDown, Settings } from 'lucide-react';
import {
  AppMode,
  BoardStyle,
  Difficulty,
  DifficultyMode,
  PromotionPiece,
  Puzzle,
  PuzzleMove,
  RefutationResult,
  RushDuration,
  SessionStats,
  VolumeSettings,
  WorkerRequest,
  WorkerResponse,
} from './types/chess';
import { ChessBoard } from './components/ChessBoard';
import { ControlPanel, PlayPhase } from './components/ControlPanel';
import { ChallengePanel, ChallengePhase, RunHistoryItem } from './components/ChallengePanel';
import { AnalysisWorkspace } from './components/AnalysisWorkspace';
import { PlayWorkspace } from './components/PlayWorkspace';
import { StatsDrawer } from './components/StatsDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { soundEngine } from './utils/sound';
import {
  eloToAdaptiveDifficulty,
  loadBoardStyle,
  loadDifficultyMode,
  loadStats,
  loadTheme,
  loadVolumeSettings,
  recordChallengeBestScore,
  recordPuzzleOutcome,
  saveBoardStyle,
  saveDifficultyMode,
  saveTheme,
  saveVolumeSettings,
} from './utils/stats';

interface PlyFrame {
  fen: string;
  lastMove: { from: string; to: string } | null;
}

interface WrongAttemptInfo {
  fenBefore: string;
  wrongMoveUci: string;
  wrongMoveSan: string;
}

const MAX_STRIKES = 3;

function buildTimelineFromMoves(
  startFen: string,
  initialLastMove: { from: string; to: string } | null,
  moves: PuzzleMove[]
): PlyFrame[] {
  const frames: PlyFrame[] = [{ fen: startFen, lastMove: initialLastMove }];
  const sim = new Chess(startFen);
  for (const m of moves) {
    try {
      const applied = sim.move({ from: m.from, to: m.to, promotion: m.promotion });
      if (!applied) break;
      frames.push({ fen: sim.fen(), lastMove: { from: m.from, to: m.to } });
    } catch {
      break;
    }
  }
  return frames;
}

function challengeDifficultyForScore(score: number): Difficulty {
  if (score < 5) return 'easy';
  if (score < 12) return 'medium';
  return 'hard';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [volumeSettings, setVolumeSettings] = useState<VolumeSettings>(() => loadVolumeSettings());
  const [appMode, setAppMode] = useState<AppMode>('practice');
  const [mode, setMode] = useState<DifficultyMode>(() => loadDifficultyMode());
  const [boardStyle, setBoardStyle] = useState<BoardStyle>(() => loadBoardStyle());
  const [stats, setStats] = useState<SessionStats>(() => loadStats());
  const [statsDrawerOpen, setStatsDrawerOpen] = useState<boolean>(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState<boolean>(false);
  const [pendingAnalysisPgn, setPendingAnalysisPgn] = useState<string | null>(null);

  // Active Weakness Drill (Practice mode)
  const [activeDrill, setActiveDrill] = useState<{
    motifKey: string;
    label: string;
    difficulty: Difficulty;
  } | null>(null);

  // Active puzzle state (shared board driver)
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [boardFen, setBoardFen] = useState<string>(new Chess().fen());
  const [solutionIndex, setSolutionIndex] = useState<number>(0);
  const [playedSans, setPlayedSans] = useState<string[]>([]);
  const [plyHistory, setPlyHistory] = useState<PlyFrame[]>([]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [phase, setPhase] = useState<PlayPhase>('loading');
  const [statusMessage, setStatusMessage] = useState<string>('Preparing your first puzzle...');
  const [lastPuzzleEloDelta, setLastPuzzleEloDelta] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [feedback, setFeedback] = useState<{
    from: string;
    to: string;
    type: 'correct' | 'wrong';
  } | null>(null);
  const [shaking, setShaking] = useState<boolean>(false);
  const [hintStage, setHintStage] = useState<0 | 1 | 2>(0);

  // Wrong-move engine refutation state
  const [lastWrongAttempt, setLastWrongAttempt] = useState<WrongAttemptInfo | null>(null);
  const [isAnalyzingRefutation, setIsAnalyzingRefutation] = useState<boolean>(false);
  const [activeRefutation, setActiveRefutation] = useState<RefutationResult | null>(null);
  const [refutationTimeline, setRefutationTimeline] = useState<PlyFrame[]>([]);
  const [refutationPly, setRefutationPly] = useState<number>(0);

  // Puzzle Rush & Survival challenge state machine
  const [challengePhase, setChallengePhase] = useState<ChallengePhase>('ready');
  const [rushDuration, setRushDuration] = useState<RushDuration>(180);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number>(180);
  const [challengeScore, setChallengeScore] = useState<number>(0);
  const [challengeStrikes, setChallengeStrikes] = useState<number>(0);
  const [challengeIsNewBest, setChallengeIsNewBest] = useState<boolean>(false);
  const [runHistory, setRunHistory] = useState<RunHistoryItem[]>([]);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [reviewTimeline, setReviewTimeline] = useState<PlyFrame[]>([]);
  const [reviewPly, setReviewPly] = useState<number>(0);

  // Refs to keep worker callbacks and timers leak-free & fresh
  const puzzleTaintedRef = useRef<boolean>(false);
  const outcomeRecordedRef = useRef<boolean>(false);
  const workerRef = useRef<Worker | null>(null);
  const activeRequestIdRef = useRef<string>('');
  const activeRefuteIdRef = useRef<string>('');
  const timersRef = useRef<number[]>([]);
  const appModeRef = useRef<AppMode>(appMode);
  const challengePhaseRef = useRef<ChallengePhase>(challengePhase);
  const challengeScoreRef = useRef<number>(challengeScore);
  const rushDurationRef = useRef<RushDuration>(rushDuration);
  const statsRef = useRef<SessionStats>(stats);

  appModeRef.current = appMode;
  challengePhaseRef.current = challengePhase;
  challengeScoreRef.current = challengeScore;
  rushDurationRef.current = rushDuration;
  statsRef.current = stats;

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Header dropdown menu state ('play' | 'puzzle' | null)
  const [openMenu, setOpenMenu] = useState<'play' | 'puzzle' | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const menuCloseTimerRef = useRef<number | null>(null);
  const hasMountedThemeRef = useRef<boolean>(false);
  const themeTransitionTimerRef = useRef<number | null>(null);

  const openMenuImmediate = useCallback((menu: 'play' | 'puzzle') => {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
      menuCloseTimerRef.current = null;
    }
    setOpenMenu(menu);
  }, []);

  const scheduleMenuClose = useCallback(() => {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
    }
    menuCloseTimerRef.current = window.setTimeout(() => {
      menuCloseTimerRef.current = null;
      setOpenMenu(null);
    }, 120);
  }, []);

  const closeMenuImmediate = useCallback(() => {
    if (menuCloseTimerRef.current !== null) {
      window.clearTimeout(menuCloseTimerRef.current);
      menuCloseTimerRef.current = null;
    }
    setOpenMenu(null);
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        closeMenuImmediate();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenuImmediate();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu, closeMenuImmediate]);

  useEffect(() => {
    return () => {
      if (menuCloseTimerRef.current !== null) {
        window.clearTimeout(menuCloseTimerRef.current);
      }
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
    };
  }, []);

  // Sync theme with <html> (with scoped cross-fade on user toggle, never on initial mount)
  useEffect(() => {
    const root = document.documentElement;
    if (hasMountedThemeRef.current) {
      root.classList.add('theme-transitioning');
      if (themeTransitionTimerRef.current !== null) {
        window.clearTimeout(themeTransitionTimerRef.current);
      }
      themeTransitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
        themeTransitionTimerRef.current = null;
      }, 320);
    } else {
      hasMountedThemeRef.current = true;
    }
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  // Sync volume mixer settings
  useEffect(() => {
    soundEngine.setVolumeSettings(volumeSettings);
    saveVolumeSettings(volumeSettings);
  }, [volumeSettings]);

  // Helper to resolve actual target difficulty from selected mode & live Elo
  const resolveTargetDifficulty = useCallback(
    (selectedMode: DifficultyMode, currentElo: number): Difficulty => {
      if (selectedMode === 'adaptive') return eloToAdaptiveDifficulty(currentElo);
      return selectedMode;
    },
    []
  );

  // Present a newly loaded puzzle (with optional setup move animation)
  const startPuzzle = useCallback(
    (nextPuzzle: Puzzle) => {
      clearAllTimers();
      puzzleTaintedRef.current = false;
      outcomeRecordedRef.current = false;
      activeRefuteIdRef.current = '';

      setPuzzle(nextPuzzle);
      setSolutionIndex(0);
      setPlayedSans([]);
      setHintStage(0);
      setFeedback(null);
      setShaking(false);
      setLastPuzzleEloDelta(null);
      setLastWrongAttempt(null);
      setIsAnalyzingRefutation(false);
      setActiveRefutation(null);
      setRefutationTimeline([]);
      setRefutationPly(0);

      const initialLast = nextPuzzle.setupMove
        ? { from: nextPuzzle.setupMove.from, to: nextPuzzle.setupMove.to }
        : null;
      setPlyHistory([{ fen: nextPuzzle.fen, lastMove: initialLast }]);
      setViewPly(0);

      const isChallengeActive =
        (appModeRef.current === 'rush' || appModeRef.current === 'survival') &&
        challengePhaseRef.current === 'active';

      if (nextPuzzle.preSetupFen && nextPuzzle.setupMove && !isChallengeActive) {
        setBoardFen(nextPuzzle.preSetupFen);
        setLastMove(null);
        setPhase('setup-animating');
        setStatusMessage(nextPuzzle.turn === 'w' ? 'White to move' : 'Black to move');

        scheduleTimer(() => {
          setBoardFen(nextPuzzle.fen);
          setLastMove(initialLast);
          soundEngine.playMoveOpponent();
          setPhase('solving');
          setStatusMessage('Your turn — find the best move');
        }, 320);
      } else {
        setBoardFen(nextPuzzle.fen);
        setLastMove(initialLast);
        setPhase('solving');
        setStatusMessage(
          isChallengeActive ? 'Find the winning move' : 'Your turn — find the best move'
        );
      }
    },
    [clearAllTimers, scheduleTimer]
  );

  // Request next puzzle from Web Worker
  const requestPuzzle = useCallback(
    (targetDifficulty: Difficulty, forcedMotifKey?: string) => {
      const worker = workerRef.current;
      if (!worker) return;

      clearAllTimers();
      activeRefuteIdRef.current = '';
      const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeRequestIdRef.current = requestId;

      setPhase('loading');
      setStatusMessage('Generating verified puzzle...');
      setFeedback(null);
      setHintStage(0);
      setLastWrongAttempt(null);
      setActiveRefutation(null);
      setIsAnalyzingRefutation(false);

      const req: WorkerRequest = {
        type: 'REQUEST_PUZZLE',
        difficulty: targetDifficulty,
        requestId,
        forcedMotifKey,
      };
      worker.postMessage(req);
    },
    [clearAllTimers]
  );

  // Select a puzzle from a completed Rush/Survival run for post-run review
  const handleSelectReviewPuzzle = useCallback(
    (idx: number, sourceHistory?: RunHistoryItem[]) => {
      const list = sourceHistory ?? runHistory;
      const item = list[idx];
      if (!item) return;
      const p = item.puzzle;
      const initialLast = p.setupMove ? { from: p.setupMove.from, to: p.setupMove.to } : null;
      const timeline = buildTimelineFromMoves(p.fen, initialLast, p.solution);
      setReviewIndex(idx);
      setReviewTimeline(timeline);
      setReviewPly(0);
    },
    [runHistory]
  );

  // Finish an active Rush or Survival run cleanly
  const finishChallengeRun = useCallback(
    (finalScore: number, finalHistory: RunHistoryItem[]) => {
      clearAllTimers();
      activeRequestIdRef.current = '';
      setChallengePhase('summary');

      const bestKey =
        appModeRef.current === 'survival'
          ? 'survival'
          : rushDurationRef.current === 180
          ? 'rush3'
          : 'rush5';
      const prevBest = statsRef.current.bestScores[bestKey];
      const isBest = finalScore > prevBest && finalScore > 0;
      setChallengeIsNewBest(isBest);

      if (isBest) {
        setStats((prev) => recordChallengeBestScore(prev, bestKey, finalScore));
        soundEngine.playAchievement();
      } else {
        soundEngine.playGameEnd();
      }

      // Auto-select first missed puzzle (or last puzzle) for instant post-run review
      if (finalHistory.length > 0) {
        const firstMissedIdx = finalHistory.findIndex((item) => !item.solved);
        const pickIdx = firstMissedIdx !== -1 ? firstMissedIdx : finalHistory.length - 1;
        handleSelectReviewPuzzle(pickIdx, finalHistory);
      } else {
        setReviewIndex(null);
        setReviewTimeline([]);
        setReviewPly(0);
      }
    },
    [clearAllTimers, handleSelectReviewPuzzle]
  );

  // Rush countdown clock effect
  useEffect(() => {
    if (appMode !== 'rush' || challengePhase !== 'active') return;
    const interval = window.setInterval(() => {
      setTimeRemainingSec((prev) => {
        if (prev === 11) {
          soundEngine.playTenSeconds();
        }
        if (prev <= 1) {
          window.clearInterval(interval);
          queueMicrotask(() => {
            setRunHistory((latestHistory) => {
              finishChallengeRun(challengeScoreRef.current, latestHistory);
              return latestHistory;
            });
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [appMode, challengePhase, finishChallengeRun]);

  // Boot Web Worker once and clean up on unmount
  useEffect(() => {
    const worker = new Worker(new URL('./worker/puzzle.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'PUZZLE_READY') {
        if (msg.requestId !== activeRequestIdRef.current) return;
        startPuzzle(msg.puzzle);
      } else if (msg.type === 'REFUTATION_READY') {
        if (msg.requestId !== activeRefuteIdRef.current) return;
        const ref = msg.refutation;
        const moves = [ref.wrongMove, ...ref.replyLine];
        const timeline = buildTimelineFromMoves(ref.fenBefore, null, moves);
        setIsAnalyzingRefutation(false);
        setActiveRefutation(ref);
        setRefutationTimeline(timeline);
        // Jump straight to opponent's punishing reply (ply 2) if available, else ply 1
        setRefutationPly(timeline.length > 2 ? 2 : timeline.length - 1);
        setPhase('refuting');
        if (ref.replyLine.length > 0) {
          soundEngine.playMove();
        }
      } else if (msg.type === 'ERROR') {
        if (msg.requestId === activeRefuteIdRef.current) {
          setIsAnalyzingRefutation(false);
          return;
        }
        if (msg.requestId && msg.requestId !== activeRequestIdRef.current) return;
        setPhase('solving');
        setStatusMessage(msg.message);
      }
    };

    const initMsg: WorkerRequest = { type: 'INIT' };
    worker.postMessage(initMsg);

    const initialStats = loadStats();
    const initialDiff = resolveTargetDifficulty(loadDifficultyMode(), initialStats.elo);
    requestPuzzle(initialDiff);

    return () => {
      clearAllTimers();
      worker.terminate();
      workerRef.current = null;
    };
  }, [clearAllTimers, requestPuzzle, resolveTargetDifficulty, startPuzzle]);

  // Switch top-level app mode (Practice | Rush | Survival)
  const handleAppModeChange = useCallback(
    (nextAppMode: AppMode) => {
      if (nextAppMode === appMode) return;
      clearAllTimers();
      activeRefuteIdRef.current = '';
      setAppMode(nextAppMode);
      setActiveRefutation(null);
      setLastWrongAttempt(null);
      setIsAnalyzingRefutation(false);

      if (nextAppMode === 'practice') {
        setChallengePhase('ready');
        setReviewIndex(null);
        setReviewTimeline([]);
        const target = activeDrill
          ? activeDrill.difficulty
          : resolveTargetDifficulty(mode, statsRef.current.elo);
        requestPuzzle(target, activeDrill?.motifKey);
      } else if (nextAppMode === 'analysis' || nextAppMode === 'local' || nextAppMode === 'bot') {
        activeRequestIdRef.current = '';
        setChallengePhase('ready');
        setReviewIndex(null);
        setReviewTimeline([]);
      } else {
        setChallengePhase('ready');
        setChallengeScore(0);
        setChallengeStrikes(0);
        setChallengeIsNewBest(false);
        setRunHistory([]);
        setReviewIndex(null);
        setReviewTimeline([]);
        setTimeRemainingSec(rushDuration);
      }
    },
    [appMode, clearAllTimers, activeDrill, mode, resolveTargetDifficulty, requestPuzzle, rushDuration]
  );

  const handleOpenInAnalysis = useCallback(
    (pgn: string) => {
      clearAllTimers();
      activeRequestIdRef.current = '';
      setPendingAnalysisPgn(pgn);
      setAppMode('analysis');
    },
    [clearAllTimers]
  );

  // Start a Rush or Survival run
  const handleStartChallengeRun = useCallback(() => {
    clearAllTimers();
    setChallengeScore(0);
    setChallengeStrikes(0);
    setChallengeIsNewBest(false);
    setRunHistory([]);
    setReviewIndex(null);
    setReviewTimeline([]);
    setReviewPly(0);
    setTimeRemainingSec(rushDuration);
    setChallengePhase('active');
    challengePhaseRef.current = 'active';
    soundEngine.playGameStart();
    requestPuzzle('easy');
  }, [clearAllTimers, rushDuration, requestPuzzle]);

  // End an active run early
  const handleEndChallengeRun = useCallback(() => {
    finishChallengeRun(challengeScore, runHistory);
  }, [finishChallengeRun, challengeScore, runHistory]);

  // Launch a 1-click Weakness Drill from the Stats drawer
  const handleStartWeaknessDrill = useCallback(
    (motifKey: string, label: string, difficulty: Difficulty) => {
      clearAllTimers();
      setAppMode('practice');
      setChallengePhase('ready');
      setActiveDrill({ motifKey, label, difficulty });
      requestPuzzle(difficulty, motifKey);
    },
    [clearAllTimers, requestPuzzle]
  );

  const handleExitDrill = useCallback(() => {
    setActiveDrill(null);
    const target = resolveTargetDifficulty(mode, statsRef.current.elo);
    requestPuzzle(target);
  }, [mode, resolveTargetDifficulty, requestPuzzle]);

  // Handle board style switch
  const handleBoardStyleChange = useCallback((nextStyle: BoardStyle) => {
    setBoardStyle(nextStyle);
    saveBoardStyle(nextStyle);
  }, []);

  // Handle Practice difficulty mode switch
  const handleModeChange = useCallback(
    (nextMode: DifficultyMode) => {
      if (nextMode === mode && !activeDrill) return;
      setActiveDrill(null);
      setMode(nextMode);
      saveDifficultyMode(nextMode);
      const target = resolveTargetDifficulty(nextMode, statsRef.current.elo);
      requestPuzzle(target);
    },
    [mode, activeDrill, resolveTargetDifficulty, requestPuzzle]
  );

  // Handle player's move attempt on the chessboard (Practice + Rush/Survival)
  const handleMoveAttempt = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      if (!puzzle || (phase !== 'solving' && phase !== 'wrong')) return;
      if (appMode !== 'practice' && challengePhase !== 'active') return;

      const expected = puzzle.solution[solutionIndex];
      if (!expected) return;

      const chess = new Chess(boardFen);
      let applied;
      try {
        applied = chess.move({ from, to, promotion });
      } catch {
        return;
      }
      if (!applied) return;

      const playedUci = from + to + (promotion ?? '');
      const isExpectedMove = playedUci === expected.uci;
      const isAltCheckmate = chess.isCheckmate();

      if (isExpectedMove || isAltCheckmate) {
        const nextFen = chess.fen();
        const moveCoords = { from, to };
        setBoardFen(nextFen);
        setLastMove(moveCoords);
        setFeedback({ from, to, type: 'correct' });
        setHintStage(0);
        setLastWrongAttempt(null);
        setPlayedSans((prev) => [...prev, applied.san]);
        setPlyHistory((prev) => {
          const next = [...prev, { fen: nextFen, lastMove: moveCoords }];
          setViewPly(next.length - 1);
          return next;
        });

        const nextIdx = solutionIndex + 1;
        const isFinished = isAltCheckmate || nextIdx >= puzzle.solution.length;

        if (isFinished) {
          soundEngine.playSuccess();

          if (appMode !== 'practice') {
            // Challenge Mode: score +1 and immediately advance!
            const nextScore = challengeScore + 1;
            const nextHistory = [...runHistory, { puzzle, solved: true }];
            setChallengeScore(nextScore);
            setRunHistory(nextHistory);
            setPhase('solved');
            setStatusMessage('Solved!');

            scheduleTimer(() => {
              if (
                (appModeRef.current === 'rush' || appModeRef.current === 'survival') &&
                challengePhaseRef.current === 'active'
              ) {
                requestPuzzle(challengeDifficultyForScore(nextScore));
              }
            }, 240);
            return;
          }

          // Practice Mode: update Personal Elo & motif accuracy
          setPhase('solved');
          setStatusMessage(
            chess.isCheckmate() ? 'Checkmate! Puzzle solved.' : 'Brilliant! Puzzle solved.'
          );

          if (!outcomeRecordedRef.current) {
            outcomeRecordedRef.current = true;
            const outcome = puzzleTaintedRef.current ? 'assisted-solve' : 'clean-solve';
            setStats((prev) => {
              const { stats: updated, eloDelta } = recordPuzzleOutcome(prev, {
                difficulty: puzzle.difficulty,
                puzzleElo: puzzle.elo,
                motifKey: puzzle.motifKey,
                motifLabel: puzzle.motif,
                outcome,
                rated: true,
              });
              setLastPuzzleEloDelta(eloDelta);
              return updated;
            });
          }
        } else {
          // Intermediate correct move -> play opponent's strongest defensive reply
          if (chess.inCheck()) soundEngine.playCheck();
          else if (applied.promotion) soundEngine.playPromote();
          else if (applied.san.startsWith('O-O')) soundEngine.playCastle();
          else if (applied.captured) soundEngine.playCapture();
          else soundEngine.playCorrect();

          setSolutionIndex(nextIdx);
          setPhase('opponent-replying');
          setStatusMessage('Good move — opponent replying...');

          const oppMove = puzzle.solution[nextIdx];
          const replyDelay = appMode === 'practice' ? 300 : 180;
          scheduleTimer(() => {
            const replyChess = new Chess(nextFen);
            try {
              const appliedReply = replyChess.move({
                from: oppMove.from,
                to: oppMove.to,
                promotion: oppMove.promotion,
              });
              if (appliedReply) {
                const replyFen = replyChess.fen();
                const replyCoords = { from: oppMove.from, to: oppMove.to };
                setBoardFen(replyFen);
                setLastMove(replyCoords);
                setFeedback(null);
                setPlayedSans((prev) => [...prev, appliedReply.san]);
                setPlyHistory((prev) => {
                  const next = [...prev, { fen: replyFen, lastMove: replyCoords }];
                  setViewPly(next.length - 1);
                  return next;
                });
                setSolutionIndex(nextIdx + 1);
                setPhase('solving');
                setStatusMessage(
                  appModeRef.current === 'practice'
                    ? 'Keep going — find the follow-up'
                    : 'Find the follow-up'
                );

                if (replyChess.inCheck()) soundEngine.playCheck();
                else if (appliedReply.promotion) soundEngine.playPromote();
                else if (appliedReply.san.startsWith('O-O')) soundEngine.playCastle();
                else if (appliedReply.captured) soundEngine.playCapture();
                else soundEngine.playMoveOpponent();
              }
            } catch {
              setPhase('solving');
            }
          }, replyDelay);
        }
      } else {
        // Incorrect move
        soundEngine.playWrong();
        setFeedback({ from, to, type: 'wrong' });
        setShaking(true);

        if (appMode === 'rush') {
          // Time-only Rush: no strikes — log as missed and auto-advance to next puzzle
          const nextHistory = [...runHistory, { puzzle, solved: false }];
          setRunHistory(nextHistory);
          setPhase('wrong');
          setStatusMessage(`${applied.san} — Skipping to next...`);

          scheduleTimer(() => {
            setShaking(false);
            setFeedback(null);
            if (appModeRef.current === 'rush' && challengePhaseRef.current === 'active') {
              requestPuzzle(challengeDifficultyForScore(challengeScore));
            }
          }, 320);
          return;
        }

        if (appMode === 'survival') {
          // Survival Mode: immediate strike & advance (or finish run at 3 strikes)
          const nextStrikes = challengeStrikes + 1;
          const nextHistory = [...runHistory, { puzzle, solved: false }];
          setChallengeStrikes(nextStrikes);
          setRunHistory(nextHistory);
          setPhase('wrong');
          setStatusMessage(`${applied.san} — Strike ${nextStrikes}/${MAX_STRIKES}`);

          scheduleTimer(() => {
            setShaking(false);
            setFeedback(null);
            if (nextStrikes >= MAX_STRIKES) {
              finishChallengeRun(challengeScore, nextHistory);
            } else if (
              appModeRef.current === 'survival' &&
              challengePhaseRef.current === 'active'
            ) {
              requestPuzzle(challengeDifficultyForScore(challengeScore));
            }
          }, 340);
          return;
        }

        // Practice Mode: save wrong move for on-demand "See why" engine refutation
        puzzleTaintedRef.current = true;
        setPhase('wrong');
        setStatusMessage(`${applied.san} isn't the best move. Try again.`);
        setLastWrongAttempt({
          fenBefore: boardFen,
          wrongMoveUci: playedUci,
          wrongMoveSan: applied.san,
        });

        scheduleTimer(() => {
          setShaking(false);
        }, 300);

        scheduleTimer(() => {
          setFeedback(null);
        }, 700);
      }
    },
    [
      puzzle,
      phase,
      appMode,
      challengePhase,
      solutionIndex,
      boardFen,
      challengeScore,
      challengeStrikes,
      runHistory,
      scheduleTimer,
      requestPuzzle,
      finishChallengeRun,
    ]
  );

  // On-demand local Engine Refutation ("See why")
  const handleSeeWhy = useCallback(() => {
    if (!lastWrongAttempt || !workerRef.current || isAnalyzingRefutation) return;
    const reqId = `refute-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    activeRefuteIdRef.current = reqId;
    setIsAnalyzingRefutation(true);

    const req: WorkerRequest = {
      type: 'REFUTE_MOVE',
      fenBefore: lastWrongAttempt.fenBefore,
      wrongMoveUci: lastWrongAttempt.wrongMoveUci,
      requestId: reqId,
    };
    workerRef.current.postMessage(req);
  }, [lastWrongAttempt, isAnalyzingRefutation]);

  // Exit refutation viewer back to puzzle solving state
  const handleExitRefutation = useCallback(() => {
    activeRefuteIdRef.current = '';
    setIsAnalyzingRefutation(false);
    setActiveRefutation(null);
    setRefutationTimeline([]);
    setRefutationPly(0);
    setFeedback(null);
    setPhase('solving');
    setStatusMessage('Back at the position — find the winning move');
  }, []);

  // Two-stage hint (Practice only)
  const handleHint = useCallback(() => {
    if (appMode !== 'practice') return;
    if (!puzzle || (phase !== 'solving' && phase !== 'wrong')) return;
    const expected = puzzle.solution[solutionIndex];
    if (!expected) return;

    puzzleTaintedRef.current = true;
    setHintStage((prev) => {
      if (prev === 0) {
        setStatusMessage(`Look closely at the piece on ${expected.from}.`);
        return 1;
      }
      if (prev === 1) {
        setStatusMessage(`Try moving from ${expected.from} to ${expected.to}.`);
        return 2;
      }
      return prev;
    });
  }, [appMode, puzzle, phase, solutionIndex]);

  // Retry current puzzle from start
  const handleRetry = useCallback(() => {
    if (appMode !== 'practice' || !puzzle || phase === 'loading') return;
    clearAllTimers();
    activeRefuteIdRef.current = '';
    const initialLast = puzzle.setupMove
      ? { from: puzzle.setupMove.from, to: puzzle.setupMove.to }
      : null;
    setBoardFen(puzzle.fen);
    setSolutionIndex(0);
    setPlayedSans([]);
    setPlyHistory([{ fen: puzzle.fen, lastMove: initialLast }]);
    setViewPly(0);
    setHintStage(0);
    setFeedback(null);
    setShaking(false);
    setLastWrongAttempt(null);
    setIsAnalyzingRefutation(false);
    setActiveRefutation(null);
    setRefutationTimeline([]);
    setRefutationPly(0);
    setLastMove(initialLast);
    setPhase('solving');
    setStatusMessage('Reset — try finding the winning line');
  }, [appMode, puzzle, phase, clearAllTimers]);

  // Animate the full winning solution step-by-step
  const handleShowSolution = useCallback(() => {
    if (appMode !== 'practice' || !puzzle || phase === 'loading' || phase === 'showing-solution') {
      return;
    }
    clearAllTimers();
    activeRefuteIdRef.current = '';
    puzzleTaintedRef.current = true;
    setLastWrongAttempt(null);
    setActiveRefutation(null);
    setIsAnalyzingRefutation(false);

    if (!outcomeRecordedRef.current) {
      outcomeRecordedRef.current = true;
      setStats((prev) => {
        const { stats: updated, eloDelta } = recordPuzzleOutcome(prev, {
          difficulty: puzzle.difficulty,
          puzzleElo: puzzle.elo,
          motifKey: puzzle.motifKey,
          motifLabel: puzzle.motif,
          outcome: 'failed',
          rated: true,
        });
        setLastPuzzleEloDelta(eloDelta);
        return updated;
      });
    }

    const initialLast = puzzle.setupMove
      ? { from: puzzle.setupMove.from, to: puzzle.setupMove.to }
      : null;
    setBoardFen(puzzle.fen);
    setPlayedSans([]);
    setPlyHistory([{ fen: puzzle.fen, lastMove: initialLast }]);
    setViewPly(0);
    setHintStage(0);
    setFeedback(null);
    setLastMove(initialLast);
    setPhase('showing-solution');
    setStatusMessage('Playing winning line...');

    const sim = new Chess(puzzle.fen);
    const total = puzzle.solution.length;

    const stepMove = (idx: number) => {
      if (idx >= total) {
        setPhase('solution-shown');
        setStatusMessage(`Solution complete (${puzzle.depthLabel}).`);
        return;
      }

      const move = puzzle.solution[idx];
      try {
        const applied = sim.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion,
        });
        if (applied) {
          const nextFen = sim.fen();
          const coords = { from: move.from, to: move.to };
          setBoardFen(nextFen);
          setLastMove(coords);
          setFeedback(idx % 2 === 0 ? { from: move.from, to: move.to, type: 'correct' } : null);
          setPlayedSans((prev) => [...prev, applied.san]);
          setPlyHistory((prev) => {
            const next = [...prev, { fen: nextFen, lastMove: coords }];
            setViewPly(next.length - 1);
            return next;
          });

          if (sim.isCheckmate()) soundEngine.playSuccess();
          else if (sim.inCheck()) soundEngine.playCheck();
          else if (applied.captured) soundEngine.playCapture();
          else soundEngine.playMove();
        }
      } catch {
        // Stop cleanly
      }

      scheduleTimer(() => stepMove(idx + 1), 580);
    };

    scheduleTimer(() => stepMove(0), 240);
  }, [appMode, puzzle, phase, clearAllTimers, scheduleTimer]);

  // Next Puzzle handler (Practice)
  const handleNextPuzzle = useCallback(() => {
    if (activeDrill) {
      requestPuzzle(activeDrill.difficulty, activeDrill.motifKey);
      return;
    }
    const target = resolveTargetDifficulty(mode, statsRef.current.elo);
    requestPuzzle(target);
  }, [activeDrill, mode, resolveTargetDifficulty, requestPuzzle]);

  const canScrubPractice =
    appMode === 'practice' &&
    (phase === 'solved' || phase === 'solution-shown') &&
    plyHistory.length > 1;

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        statsDrawerOpen ||
        settingsDrawerOpen ||
        appMode === 'analysis' ||
        appMode === 'local' ||
        appMode === 'bot'
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      // Left / Right arrow scrubbing across Practice solution, Refutation, or Challenge Summary review
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        if (appMode === 'practice' && phase === 'refuting' && refutationTimeline.length > 0) {
          e.preventDefault();
          setRefutationPly((p) =>
            Math.max(0, Math.min(refutationTimeline.length - 1, p + delta))
          );
          return;
        }
        if (canScrubPractice) {
          e.preventDefault();
          setViewPly((p) => Math.max(0, Math.min(plyHistory.length - 1, p + delta)));
          return;
        }
        if (
          appMode !== 'practice' &&
          challengePhase === 'summary' &&
          reviewTimeline.length > 0
        ) {
          e.preventDefault();
          setReviewPly((p) => Math.max(0, Math.min(reviewTimeline.length - 1, p + delta)));
          return;
        }
      }

      // Challenge mode shortcuts (Space starts / plays again when ready or summary)
      if (appMode !== 'practice') {
        if ((e.code === 'Space' || e.key === ' ') && challengePhase !== 'active') {
          e.preventDefault();
          handleStartChallengeRun();
        }
        return;
      }

      // Practice mode Spacebar smart default
      if (e.code === 'Space' || e.key === ' ') {
        if (phase === 'refuting') {
          e.preventDefault();
          handleExitRefutation();
        } else if (phase === 'wrong') {
          e.preventDefault();
          handleRetry();
        } else if (phase === 'solved' || phase === 'solution-shown') {
          e.preventDefault();
          handleNextPuzzle();
        }
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        handleNextPuzzle();
      } else if (key === 'h') {
        e.preventDefault();
        handleHint();
      } else if (key === 'r') {
        e.preventDefault();
        handleRetry();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    statsDrawerOpen,
    settingsDrawerOpen,
    appMode,
    phase,
    canScrubPractice,
    plyHistory.length,
    refutationTimeline.length,
    challengePhase,
    reviewTimeline.length,
    handleStartChallengeRun,
    handleExitRefutation,
    handleRetry,
    handleNextPuzzle,
    handleHint,
  ]);

  // Derive active board view (handles Practice live, Practice scrub, Refutation, Challenge live, Challenge summary review)
  const boardDisplay = useMemo(() => {
    if (appMode !== 'practice') {
      if (challengePhase === 'summary' && reviewIndex !== null && runHistory[reviewIndex]) {
        const reviewed = runHistory[reviewIndex].puzzle;
        const frame = reviewTimeline[reviewPly] ?? { fen: reviewed.fen, lastMove: null };
        return {
          fen: frame.fen,
          puzzleKey: `review-${reviewed.id}`,
          orientation: reviewed.turn,
          playerSide: reviewed.turn,
          interactive: false,
          lastMove: frame.lastMove,
          feedback: null,
          hintFrom: null,
          hintTo: null,
          refutationArrow: null,
        };
      }
      if (challengePhase === 'ready') {
        return {
          fen: puzzle?.fen ?? new Chess().fen(),
          puzzleKey: 'challenge-ready',
          orientation: puzzle?.turn ?? ('w' as const),
          playerSide: puzzle?.turn ?? ('w' as const),
          interactive: false,
          lastMove: null,
          feedback: null,
          hintFrom: null,
          hintTo: null,
          refutationArrow: null,
        };
      }
      // Active Rush / Survival
      return {
        fen: boardFen,
        puzzleKey: puzzle?.id ?? 'challenge-active',
        orientation: puzzle?.turn ?? ('w' as const),
        playerSide: puzzle?.turn ?? ('w' as const),
        interactive: phase === 'solving',
        lastMove,
        feedback,
        hintFrom: null,
        hintTo: null,
        refutationArrow: null,
      };
    }

    // Practice Refutation Viewer
    if (phase === 'refuting' && activeRefutation && refutationTimeline.length > 0) {
      const frame = refutationTimeline[refutationPly] ?? refutationTimeline[0];
      const firstReply = activeRefutation.replyLine[0];
      const showRefuteArrow =
        firstReply && refutationPly >= 1
          ? { from: firstReply.from, to: firstReply.to }
          : null;
      return {
        fen: frame.fen,
        puzzleKey: `refute-${puzzle?.id ?? ''}`,
        orientation: puzzle?.turn ?? ('w' as const),
        playerSide: puzzle?.turn ?? ('w' as const),
        interactive: false,
        lastMove: frame.lastMove,
        feedback: null,
        hintFrom: null,
        hintTo: null,
        refutationArrow: showRefuteArrow,
      };
    }

    // Practice Post-Solve Scrubbing
    if (canScrubPractice && plyHistory[viewPly]) {
      const frame = plyHistory[viewPly];
      const isAtEnd = viewPly === plyHistory.length - 1;
      return {
        fen: frame.fen,
        puzzleKey: puzzle?.id ?? 'practice',
        orientation: puzzle?.turn ?? ('w' as const),
        playerSide: puzzle?.turn ?? ('w' as const),
        interactive: false,
        lastMove: frame.lastMove,
        feedback: isAtEnd ? feedback : null,
        hintFrom: null,
        hintTo: null,
        refutationArrow: null,
      };
    }

    // Standard Practice Live Board
    const expectedMove = puzzle?.solution[solutionIndex];
    return {
      fen: boardFen,
      puzzleKey: puzzle?.id ?? 'practice',
      orientation: puzzle?.turn ?? ('w' as const),
      playerSide: puzzle?.turn ?? ('w' as const),
      interactive: phase === 'solving' || phase === 'wrong',
      lastMove,
      feedback,
      hintFrom: hintStage >= 1 && expectedMove ? expectedMove.from : null,
      hintTo: hintStage >= 2 && expectedMove ? expectedMove.to : null,
      refutationArrow: null,
    };
  }, [
    appMode,
    challengePhase,
    reviewIndex,
    runHistory,
    reviewTimeline,
    reviewPly,
    puzzle,
    boardFen,
    phase,
    lastMove,
    feedback,
    activeRefutation,
    refutationTimeline,
    refutationPly,
    canScrubPractice,
    plyHistory,
    viewPly,
    solutionIndex,
    hintStage,
  ]);

  const NAV_GROUPS: Array<{
    id: 'play' | 'puzzle';
    label: string;
    items: Array<{ value: AppMode; label: string; desc: string }>;
  }> = [
    {
      id: 'play',
      label: 'Play',
      items: [
        { value: 'local', label: 'Local', desc: 'Two players on one device' },
        { value: 'bot', label: 'Bot', desc: '25 levels · 250–3200 Elo' },
      ],
    },
    {
      id: 'puzzle',
      label: 'Puzzle',
      items: [
        { value: 'practice', label: 'Practice', desc: 'Adaptive tactics & hints' },
        { value: 'rush', label: 'Rush', desc: 'Timed sprint, no strikes' },
        { value: 'survival', label: 'Survival', desc: 'Untimed, 3 strikes' },
      ],
    },
  ];

  const selectModeFromMenu = (mode: AppMode) => {
    closeMenuImmediate();
    handleAppModeChange(mode);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F5] dark:bg-[#0E1116] text-[#111827] dark:text-[#F0F3F7]">
      {/* Clean 3-Zone Top Header */}
      <header className="relative z-40 w-full border-b border-[#E4E7EC]/80 dark:border-[#21262D] bg-white/85 dark:bg-[#0E1116]/90 backdrop-blur-sm">
        <div className="max-w-[1120px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <span className="text-base sm:text-lg font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] whitespace-nowrap shrink-0">
            Tactica
          </span>

          {/* Zone 2: Grouped Primary Mode Navigation (Play ▾, Puzzle ▾, Analyze) */}
          <nav
            ref={navRef}
            aria-label="Training modes"
            className="flex items-center gap-3.5 sm:gap-7 h-full overflow-visible"
          >
            {NAV_GROUPS.map((group) => {
              const groupActive = group.items.some((i) => i.value === appMode);
              const isOpen = openMenu === group.id;
              return (
                <div
                  key={group.id}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => openMenuImmediate(group.id)}
                  onMouseLeave={scheduleMenuClose}
                >
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (isOpen) closeMenuImmediate();
                      else openMenuImmediate(group.id);
                    }}
                    className={`relative h-full inline-flex items-center gap-0.5 sm:gap-1 text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                      groupActive || isOpen
                        ? 'text-[#111827] dark:text-[#F0F3F7]'
                        : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                    {groupActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full"
                      />
                    )}
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={`${group.label} modes`}
                      className={`absolute top-full pt-1.5 z-50 ${
                        group.id === 'play'
                          ? 'left-0 sm:left-1/2 sm:-translate-x-1/2'
                          : 'left-1/2 -translate-x-1/2'
                      }`}
                    >
                      <div className="min-w-[208px] sm:min-w-[216px] max-w-[calc(100vw-24px)] rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)] p-1.5">
                        {group.items.map((item) => {
                          const active = appMode === item.value;
                          return (
                            <button
                              key={item.value}
                              role="menuitemradio"
                              aria-checked={active}
                              type="button"
                              onClick={() => selectModeFromMenu(item.value)}
                              className={`w-full flex items-start justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#2F6F4E]/8 dark:bg-emerald-500/10'
                                  : 'hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-medium leading-tight ${
                                    active
                                      ? 'text-[#2F6F4E] dark:text-emerald-300'
                                      : 'text-[#111827] dark:text-[#F0F3F7]'
                                  }`}
                                >
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] mt-0.5 leading-snug">
                                  {item.desc}
                                </div>
                              </div>
                              {active && (
                                <Check className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0 mt-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              aria-current={appMode === 'analysis' ? 'page' : undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                selectModeFromMenu('analysis');
              }}
              className={`relative h-full inline-flex items-center text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                appMode === 'analysis'
                  ? 'text-[#111827] dark:text-[#F0F3F7]'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <span>Analyze</span>
              {appMode === 'analysis' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full"
                />
              )}
            </button>
          </nav>

          {/* Zone 3: Stats Drawer Trigger + Settings Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setStatsDrawerOpen(true);
              }}
              aria-label="Open progress and Elo statistics"
              className="h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg text-xs font-semibold tabular-nums text-[#374151] dark:text-[#C9D1D9] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <BarChart3 className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
              <span>{stats.elo}</span>
              <span className="hidden sm:inline font-normal text-[#6B7280] dark:text-[#8B949E]">
                Elo
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setSettingsDrawerOpen(true);
              }}
              aria-label="Open settings"
              title="Settings"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Two-Column Workspace (items-start + reserved 24/26px gutter locks board across ALL tabs) */}
      <main className="flex-1 w-full max-w-[1120px] mx-auto px-3 sm:px-6 py-8 sm:py-10 flex items-start justify-center">
        {appMode === 'analysis' ? (
          <AnalysisWorkspace
            boardStyle={boardStyle}
            initialPgn={pendingAnalysisPgn}
            onInitialPgnConsumed={() => setPendingAnalysisPgn(null)}
          />
        ) : appMode === 'local' || appMode === 'bot' ? (
          <PlayWorkspace
            mode={appMode}
            boardStyle={boardStyle}
            onOpenInAnalysis={handleOpenInAnalysis}
          />
        ) : (
          <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,656px)_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
            {/* Left Column: Shared Responsive Gutter + Prominent Chessboard */}
            <div className="w-full max-w-[656px] mx-auto grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[24px_minmax(0,1fr)] md:grid-cols-[26px_minmax(0,1fr)] gap-1.5 sm:gap-2 items-stretch">
              <div aria-hidden="true" />
              <div className="min-w-0">
                <ChessBoard
                  fen={boardDisplay.fen}
                  puzzleKey={boardDisplay.puzzleKey}
                  orientation={boardDisplay.orientation}
                  boardStyle={boardStyle}
                  interactive={boardDisplay.interactive}
                  playerSide={boardDisplay.playerSide}
                  lastMove={boardDisplay.lastMove}
                  feedback={boardDisplay.feedback}
                  hintFrom={boardDisplay.hintFrom}
                  hintTo={boardDisplay.hintTo}
                  refutationArrow={boardDisplay.refutationArrow}
                  shaking={shaking}
                  onMoveAttempt={handleMoveAttempt}
                />
              </div>
            </div>

            {/* Right Column: Mode-Aware Control Panel */}
            <div className="w-full max-w-[656px] lg:max-w-none mx-auto">
              {appMode === 'practice' ? (
                <ControlPanel
                  mode={mode}
                  onModeChange={handleModeChange}
                  activeDrill={activeDrill}
                  onExitDrill={handleExitDrill}
                  puzzle={puzzle}
                  phase={phase}
                  statusMessage={statusMessage}
                  lastPuzzleEloDelta={lastPuzzleEloDelta}
                  playedSans={playedSans}
                  canScrub={canScrubPractice}
                  viewPly={viewPly}
                  totalPlies={Math.max(0, plyHistory.length - 1)}
                  onScrubPly={setViewPly}
                  canSeeWhy={lastWrongAttempt !== null}
                  isAnalyzingRefutation={isAnalyzingRefutation}
                  activeRefutation={activeRefutation}
                  refutationPly={refutationPly}
                  onSeeWhy={handleSeeWhy}
                  onExitRefutation={handleExitRefutation}
                  onRefutationScrub={setRefutationPly}
                  hintStage={hintStage}
                  stats={stats}
                  onHint={handleHint}
                  onRetry={handleRetry}
                  onShowSolution={handleShowSolution}
                  onNextPuzzle={handleNextPuzzle}
                />
              ) : (
                <ChallengePanel
                  mode={appMode}
                  challengePhase={challengePhase}
                  rushDuration={rushDuration}
                  onRushDurationChange={(dur) => {
                    setRushDuration(dur);
                    setTimeRemainingSec(dur);
                  }}
                  timeRemainingSec={timeRemainingSec}
                  score={challengeScore}
                  strikes={challengeStrikes}
                  maxStrikes={MAX_STRIKES}
                  isNewBest={challengeIsNewBest}
                  stats={stats}
                  puzzle={puzzle}
                  isLoadingPuzzle={phase === 'loading'}
                  statusMessage={statusMessage}
                  runHistory={runHistory}
                  reviewIndex={reviewIndex}
                  reviewPly={reviewPly}
                  reviewTotalPlies={Math.max(0, reviewTimeline.length - 1)}
                  onStartRun={handleStartChallengeRun}
                  onEndRun={handleEndChallengeRun}
                  onSelectReviewPuzzle={(idx) => handleSelectReviewPuzzle(idx)}
                  onReviewScrub={setReviewPly}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Slide-Over Progress & Weakness Drawer */}
      <StatsDrawer
        open={statsDrawerOpen}
        stats={stats}
        activeDrillMotifKey={activeDrill?.motifKey ?? null}
        onClose={() => setStatsDrawerOpen(false)}
        onStartWeaknessDrill={handleStartWeaknessDrill}
      />

      {/* Slide-Over Settings Drawer (Theme, Board Style, Volume Mixer) */}
      <SettingsDrawer
        open={settingsDrawerOpen}
        theme={theme}
        boardStyle={boardStyle}
        volumeSettings={volumeSettings}
        onClose={() => setSettingsDrawerOpen(false)}
        onThemeChange={setTheme}
        onBoardStyleChange={handleBoardStyleChange}
        onVolumeChange={setVolumeSettings}
      />
    </div>
  );
}
