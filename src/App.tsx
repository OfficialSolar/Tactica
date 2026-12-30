import { lazy, Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Chess } from 'chess.js';
import {
  AppMode,
  BoardScaleMode,
  BoardStyle,
  DailyGoalOption,
  Difficulty,
  DifficultyMode,
  PieceSet,
  PromotionPiece,
  Puzzle,
  PuzzleCategoryFilter,
  PuzzleDeckFilter,
  PuzzleMove,
  RefutationResult,
  RushDuration,
  SavedGameRecord,
  SessionStats,
  VolumeSettings,
  WorkerRequest,
  WorkerResponse,
} from './types/chess';
import { AppHeader } from './components/AppHeader';
import { BoardStage, EvalBarTransitionHint } from './components/BoardStage';
import { ChessBoard } from './components/ChessBoard';
import { PieceSetProvider } from './components/ChessPieces';
import { ControlPanel, PlayPhase } from './components/ControlPanel';
import { ChallengePanel, ChallengePhase, RunHistoryItem } from './components/ChallengePanel';
import {
  MobilePuzzleDock,
  MobilePuzzlePopups,
  MobilePuzzleTopStrip,
} from './components/MobilePuzzleOverlays';
import {
  MobileChallengePopups,
  MobileChallengeTopStrip,
} from './components/MobileChallengeOverlays';
import { StatsDrawer } from './components/StatsDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { DesktopUpdateBanner } from './components/DesktopUpdateBanner';
import { useDesktopUpdater } from './hooks/useDesktopUpdater';
import { usePuzzleLibraryState } from './hooks/usePuzzleLibraryState';
import { pickNextDeckPuzzle } from './utils/puzzleLibrary';
import { parseShareUrl } from './utils/exportShare';
import { soundEngine } from './utils/sound';
import { loadHapticsEnabled, saveHapticsEnabled, syncHapticsState } from './utils/haptics';
import {
  appendSavedGame,
  clearSavedGames,
  deleteSavedGame,
  loadSavedGames,
  saveGamesArchive,
} from './utils/gameArchive';
import {
  eloToAdaptiveDifficulty,
  exportBackupJson,
  getDailyProgress,
  hasNotifiedDailyStreakToday,
  loadAutoQueen,
  loadBoardScaleMode,
  loadBoardStyle,
  loadConfirmPromotion,
  loadDifficultyMode,
  loadPieceSet,
  loadPremovesEnabled,
  loadShowDailyGoal,
  loadStats,
  loadTheme,
  loadVictoryAnimations,
  loadVolumeSettings,
  markDailyStreakNotifiedToday,
  parseAndSanitizeBackup,
  recordChallengeBestScore,
  recordPuzzleOutcome,
  saveAutoQueen,
  saveBoardScaleMode,
  saveBoardStyle,
  saveConfirmPromotion,
  saveDifficultyMode,
  savePieceSet,
  savePremovesEnabled,
  saveShowDailyGoal,
  saveStats,
  saveTheme,
  saveVictoryAnimations,
  saveVolumeSettings,
  setDailyGoal,
} from './utils/stats';

import {
  loadLearnProgress,
  saveLearnProgress,
} from './utils/learnProgress';
import { LearnProgressState } from './types/learn';

const AnalysisWorkspace = lazy(() =>
  import('./components/AnalysisWorkspace').then((m) => ({ default: m.AnalysisWorkspace }))
);
const PlayWorkspace = lazy(() =>
  import('./components/PlayWorkspace').then((m) => ({ default: m.PlayWorkspace }))
);
const LearnWorkspace = lazy(() =>
  import('./components/LearnWorkspace').then((m) => ({ default: m.LearnWorkspace }))
);

function WorkspaceSkeleton() {
  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center animate-pulse">
      <div className="w-full max-w-[min(100%,var(--tactica-board-max,656px))] mx-auto">
        <div className="aspect-square w-full rounded-xl bg-[#E4E7EC]/75 dark:bg-[#1C2128]" />
      </div>
      <div className="hidden lg:block w-full h-[420px] rounded-xl bg-[#E4E7EC]/60 dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#21262D]" />
    </div>
  );
}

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
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => loadHapticsEnabled());
  const [confirmPromotion, setConfirmPromotion] = useState<boolean>(() => loadConfirmPromotion());
  const [autoQueen, setAutoQueen] = useState<boolean>(() => loadAutoQueen());
  const [premovesEnabled, setPremovesEnabled] = useState<boolean>(() => loadPremovesEnabled());
  const [victoryAnimations, setVictoryAnimations] = useState<boolean>(() => loadVictoryAnimations());
  const [boardScaleMode, setBoardScaleMode] = useState<BoardScaleMode>(() => loadBoardScaleMode());
  const [showDailyGoal, setShowDailyGoal] = useState<boolean>(() => loadShowDailyGoal());
  const [deckFilter, setDeckFilter] = useState<PuzzleDeckFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<PuzzleCategoryFilter>('all');
  const {
    library: puzzleLibrary,
    libraryRef: puzzleLibraryRef,
    savedCount,
    missedCount,
    isSaved: isPuzzleSaved,
    toggleBookmark,
    recordMiss,
    clearMissOnCleanSolve,
    replaceLibrary,
  } = usePuzzleLibraryState();
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>(() => loadSavedGames());
  const savedGamesRef = useRef<SavedGameRecord[]>(savedGames);
  savedGamesRef.current = savedGames;
  const [appMode, setAppMode] = useState<AppMode>('practice');
  const [mode, setMode] = useState<DifficultyMode>(() => loadDifficultyMode());
  const modeRef = useRef<DifficultyMode>(mode);
  modeRef.current = mode;
  const [boardStyle, setBoardStyle] = useState<BoardStyle>(() => loadBoardStyle());
  const [pieceSet, setPieceSet] = useState<PieceSet>(() => loadPieceSet());
  const [stats, setStats] = useState<SessionStats>(() => loadStats());
  const [statsDrawerOpen, setStatsDrawerOpen] = useState<boolean>(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState<boolean>(false);
  const [pendingAnalysisPgn, setPendingAnalysisPgn] = useState<string | null>(null);
  const [pendingAnalysisFen, setPendingAnalysisFen] = useState<string | null>(null);
  const [pendingBotFen, setPendingBotFen] = useState<string | null>(null);
  const [analysisResetNonce, setAnalysisResetNonce] = useState<number>(0);
  const [learnResetNonce, setLearnResetNonce] = useState<number>(0);
  const [learnProgress, setLearnProgress] = useState<LearnProgressState>(() => loadLearnProgress());

  useEffect(() => {
    syncHapticsState(hapticsEnabled, volumeSettings.muted);
  }, [hapticsEnabled, volumeSettings.muted]);

  const mainRef = useRef<HTMLElement | null>(null);
  const [streakToastDays, setStreakToastDays] = useState<number | null>(null);

  // Notify "{x} Day Streak!" exactly ONCE per day when the daily goal is completed, then auto-dismiss
  useEffect(() => {
    if (!showDailyGoal) return;
    const daily = getDailyProgress(stats);
    if (!daily.completedToday || daily.streak <= 0) return;
    if (hasNotifiedDailyStreakToday()) return;
    markDailyStreakNotifiedToday();
    setStreakToastDays(daily.streak);
    const t = window.setTimeout(() => setStreakToastDays(null), 3300);
    return () => window.clearTimeout(t);
  }, [stats, showDailyGoal]);

  // Measured viewport-aware board scaling (guarantees zero outer right-side scrollbar on desktop)
  useEffect(() => {
    const computeBoardMax = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isDesktop = vw >= 1024;
      const headerEl = document.querySelector('header');
      const headerH = headerEl ? headerEl.getBoundingClientRect().height : vw >= 640 ? 49 : 45;
      const mainEl = mainRef.current;
      let mainPadV = isDesktop ? 32 : 26;
      if (mainEl) {
        const cs = window.getComputedStyle(mainEl);
        mainPadV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      }
      const safetyPx = isDesktop ? (boardScaleMode === 'max' ? 4 : 10) : 254;
      const availH = Math.max(260, vh - headerH - mainPadV - safetyPx);
      const availW = isDesktop ? Math.max(320, vw - 48 - 380 - 32) : Math.max(260, vw - 20);
      const baseFit = Math.min(availH, availW);
      const factor =
        boardScaleMode === 'compact'
          ? 0.78
          : boardScaleMode === 'balanced'
            ? 0.9
            : 1.0;
      const px = Math.floor(Math.max(260, Math.min(1400, baseFit * factor)));
      document.documentElement.style.setProperty('--tactica-board-max', `${px}px`);
    };

    computeBoardMax();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(computeBoardMax) : null;
    const headerEl = document.querySelector('header');
    if (ro && headerEl) ro.observe(headerEl);
    if (ro && mainRef.current) ro.observe(mainRef.current);
    window.addEventListener('resize', computeBoardMax);
    window.addEventListener('orientationchange', computeBoardMax);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', computeBoardMax);
      window.removeEventListener('orientationchange', computeBoardMax);
    };
  }, [boardScaleMode]);

  const handleBoardScaleModeChange = useCallback((nextMode: BoardScaleMode) => {
    setBoardScaleMode(nextMode);
    saveBoardScaleMode(nextMode);
  }, []);

  const handleShowDailyGoalChange = useCallback((show: boolean) => {
    setShowDailyGoal(show);
    saveShowDailyGoal(show);
  }, []);

  const handleHapticsChange = useCallback((enabled: boolean) => {
    setHapticsEnabled(enabled);
    saveHapticsEnabled(enabled);
  }, []);

  const handleConfirmPromotionChange = useCallback((enabled: boolean) => {
    setConfirmPromotion(enabled);
    saveConfirmPromotion(enabled);
  }, []);

  const handleAutoQueenChange = useCallback((enabled: boolean) => {
    setAutoQueen(enabled);
    saveAutoQueen(enabled);
  }, []);

  const handlePremovesChange = useCallback((enabled: boolean) => {
    setPremovesEnabled(enabled);
    savePremovesEnabled(enabled);
  }, []);

  const handleVictoryAnimationsChange = useCallback((enabled: boolean) => {
    setVictoryAnimations(enabled);
    saveVictoryAnimations(enabled);
  }, []);

  const handleDailyGoalChange = useCallback((goal: DailyGoalOption) => {
    const updated = setDailyGoal(statsRef.current, goal);
    statsRef.current = updated;
    setStats(updated);
    saveStats(updated);
  }, []);

  const handleGameFinished = useCallback(
    (record: Omit<SavedGameRecord, 'id' | 'playedAt'>) => {
      const next = appendSavedGame(record, savedGamesRef.current);
      savedGamesRef.current = next;
      setSavedGames(next);
    },
    []
  );

  const handleDeleteSavedGame = useCallback((id: string) => {
    const next = deleteSavedGame(id, savedGamesRef.current);
    savedGamesRef.current = next;
    setSavedGames(next);
  }, []);

  const handleClearSavedGames = useCallback(() => {
    const next = clearSavedGames();
    savedGamesRef.current = next;
    setSavedGames(next);
  }, []);
  const [mountedTabs, setMountedTabs] = useState<{
    local: boolean;
    bot: boolean;
    analysis: boolean;
    learn: boolean;
  }>({ local: false, bot: false, analysis: false, learn: false });

  // Track EvalBar visibility per workspace so cross-tab switches animate the board smoothly
  const hadEvalBarRef = useRef<boolean>(false);
  const evalBarVisibleByTabRef = useRef<{ local: boolean; bot: boolean; analysis: boolean }>({
    local: false,
    bot: false,
    analysis: true,
  });
  const [evalBarTransition, setEvalBarTransition] = useState<{
    hint: EvalBarTransitionHint;
    seq: number;
  }>({ hint: 'none', seq: 0 });
  const desktopUpdater = useDesktopUpdater();

  const transitionEvalBarForMode = useCallback((nextAppMode: AppMode) => {
    const prevHadEvalBar = hadEvalBarRef.current;
    const nextHasEvalBar =
      nextAppMode === 'analysis'
        ? evalBarVisibleByTabRef.current.analysis
        : nextAppMode === 'local'
        ? evalBarVisibleByTabRef.current.local
        : nextAppMode === 'bot'
        ? evalBarVisibleByTabRef.current.bot
        : false;
    const hint: EvalBarTransitionHint =
      !prevHadEvalBar && nextHasEvalBar
        ? 'enter'
        : prevHadEvalBar && !nextHasEvalBar
        ? 'exit'
        : 'none';
    hadEvalBarRef.current = nextHasEvalBar;
    setEvalBarTransition((prev) => ({ hint, seq: prev.seq + 1 }));
  }, []);

  const handleWorkspaceEvalBarChange = useCallback(
    (tab: 'local' | 'bot' | 'analysis', visible: boolean) => {
      evalBarVisibleByTabRef.current[tab] = visible;
      if (appModeRef.current === tab) {
        hadEvalBarRef.current = visible;
      }
    },
    []
  );

  const onAnalysisEvalBarChange = useCallback(
    (visible: boolean) => handleWorkspaceEvalBarChange('analysis', visible),
    [handleWorkspaceEvalBarChange]
  );
  const onLocalEvalBarChange = useCallback(
    (visible: boolean) => handleWorkspaceEvalBarChange('local', visible),
    [handleWorkspaceEvalBarChange]
  );
  const onBotEvalBarChange = useCallback(
    (visible: boolean) => handleWorkspaceEvalBarChange('bot', visible),
    [handleWorkspaceEvalBarChange]
  );
  const onInitialPgnConsumed = useCallback(() => setPendingAnalysisPgn(null), []);
  const onInitialFenConsumed = useCallback(() => setPendingAnalysisFen(null), []);
  const onCloseStats = useCallback(() => setStatsDrawerOpen(false), []);
  const onCloseSettings = useCallback(() => setSettingsDrawerOpen(false), []);

  // Load shared analysis links (#analyze?fen=... or #analyze?pgn=...) once on startup
  useEffect(() => {
    const shared = parseShareUrl();
    if (!shared) return;
    if (shared.pgn) {
      setPendingAnalysisPgn(shared.pgn);
    } else if (shared.fen) {
      setPendingAnalysisFen(shared.fen);
    } else {
      return;
    }
    setMountedTabs((prev) => (prev.analysis ? prev : { ...prev, analysis: true }));
    transitionEvalBarForMode('analysis');
    setAppMode('analysis');
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      // Ignore history errors
    }
  }, [transitionEvalBarForMode]);

  // Track which heavy workspaces have been opened so switching tabs keeps games & analysis alive
  useEffect(() => {
    if (
      appMode === 'local' ||
      appMode === 'bot' ||
      appMode === 'analysis' ||
      appMode === 'learn'
    ) {
      setMountedTabs((prev) => (prev[appMode] ? prev : { ...prev, [appMode]: true }));
    }
  }, [appMode]);

  const handleExportBackup = useCallback(
    () =>
      exportBackupJson(
        statsRef.current,
        {
          theme,
          boardStyle,
          pieceSet,
          difficultyMode: mode,
          volumeSettings,
          hapticsEnabled,
          confirmPromotion,
          autoQueen,
          premovesEnabled,
          victoryAnimations,
          boardScaleMode,
          showDailyGoal,
        },
        savedGames,
        learnProgress,
        puzzleLibraryRef.current
      ),
    [
      theme,
      boardStyle,
      pieceSet,
      mode,
      volumeSettings,
      hapticsEnabled,
      confirmPromotion,
      autoQueen,
      premovesEnabled,
      victoryAnimations,
      boardScaleMode,
      showDailyGoal,
      savedGames,
      learnProgress,
      puzzleLibraryRef,
    ]
  );

  const handleImportBackup = useCallback(
    (rawJson: string) => {
      const backup = parseAndSanitizeBackup(rawJson);
      saveStats(backup.stats);
      setStats(backup.stats);
      statsRef.current = backup.stats;
      setTheme(backup.preferences.theme);
      saveTheme(backup.preferences.theme);
      setBoardStyle(backup.preferences.boardStyle);
      saveBoardStyle(backup.preferences.boardStyle);
      if (backup.preferences.pieceSet) {
        setPieceSet(backup.preferences.pieceSet);
        savePieceSet(backup.preferences.pieceSet);
      }
      setMode(backup.preferences.difficultyMode);
      saveDifficultyMode(backup.preferences.difficultyMode);
      setVolumeSettings(backup.preferences.volumeSettings);
      saveVolumeSettings(backup.preferences.volumeSettings);
      soundEngine.setVolumeSettings(backup.preferences.volumeSettings);
      if (typeof backup.preferences.hapticsEnabled === 'boolean') {
        setHapticsEnabled(backup.preferences.hapticsEnabled);
        saveHapticsEnabled(backup.preferences.hapticsEnabled);
      }
      if (typeof backup.preferences.confirmPromotion === 'boolean') {
        setConfirmPromotion(backup.preferences.confirmPromotion);
        saveConfirmPromotion(backup.preferences.confirmPromotion);
      }
      if (typeof backup.preferences.autoQueen === 'boolean') {
        setAutoQueen(backup.preferences.autoQueen);
        saveAutoQueen(backup.preferences.autoQueen);
      }
      if (typeof backup.preferences.premovesEnabled === 'boolean') {
        setPremovesEnabled(backup.preferences.premovesEnabled);
        savePremovesEnabled(backup.preferences.premovesEnabled);
      }
      if (typeof backup.preferences.victoryAnimations === 'boolean') {
        setVictoryAnimations(backup.preferences.victoryAnimations);
        saveVictoryAnimations(backup.preferences.victoryAnimations);
      }
      if (backup.preferences.boardScaleMode) {
        setBoardScaleMode(backup.preferences.boardScaleMode);
        saveBoardScaleMode(backup.preferences.boardScaleMode);
      }
      if (typeof backup.preferences.showDailyGoal === 'boolean') {
        setShowDailyGoal(backup.preferences.showDailyGoal);
        saveShowDailyGoal(backup.preferences.showDailyGoal);
      }
      if (backup.savedGames) {
        savedGamesRef.current = backup.savedGames;
        setSavedGames(backup.savedGames);
        saveGamesArchive(backup.savedGames);
      }
      if (backup.learnProgress) {
        setLearnProgress(backup.learnProgress);
        saveLearnProgress(backup.learnProgress);
      }
      if (backup.savedPuzzles !== undefined || backup.missedPuzzles !== undefined) {
        replaceLibrary({
          saved: backup.savedPuzzles ?? puzzleLibraryRef.current.saved,
          missed: backup.missedPuzzles ?? puzzleLibraryRef.current.missed,
        });
      }
    },
    [replaceLibrary, puzzleLibraryRef]
  );

  // Active Weakness Drill (Practice mode)
  const [activeDrill, setActiveDrill] = useState<{
    motifKey: string;
    label: string;
    difficulty: Difficulty;
  } | null>(null);

  // Active puzzle state (shared board driver)
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [boardFen, setBoardFen] = useState<string | null>(null);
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
  const [wrongAttemptCount, setWrongAttemptCount] = useState<number>(0);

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
  const successSoundTimersRef = useRef<number[]>([]);
  const feedbackTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const rushEndTimeMsRef = useRef<number>(0);
  const tenSecondWarnedRef = useRef<boolean>(false);
  const appModeRef = useRef<AppMode>(appMode);
  const challengePhaseRef = useRef<ChallengePhase>(challengePhase);
  const challengeScoreRef = useRef<number>(challengeScore);
  const runHistoryRef = useRef<RunHistoryItem[]>(runHistory);
  const rushDurationRef = useRef<RushDuration>(rushDuration);
  const statsRef = useRef<SessionStats>(stats);
  const deckFilterRef = useRef<PuzzleDeckFilter>(deckFilter);
  const categoryFilterRef = useRef<PuzzleCategoryFilter>(categoryFilter);

  appModeRef.current = appMode;
  challengePhaseRef.current = challengePhase;
  challengeScoreRef.current = challengeScore;
  runHistoryRef.current = runHistory;
  rushDurationRef.current = rushDuration;
  statsRef.current = stats;
  deckFilterRef.current = deckFilter;
  categoryFilterRef.current = categoryFilter;

  const clearFeedbackTimers = useCallback(() => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearFeedbackTimers();
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, [clearFeedbackTimers]);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Puzzle Complete chime runs independently of clearAllTimers() so fast switching never cuts it off
  const scheduleSuccessSound = useCallback((ms = 100) => {
    const id = window.setTimeout(() => {
      successSoundTimersRef.current = successSoundTimersRef.current.filter((t) => t !== id);
      soundEngine.playSuccess();
    }, ms);
    successSoundTimersRef.current.push(id);
  }, []);

  const hasMountedThemeRef = useRef<boolean>(false);
  const themeTransitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      for (const id of successSoundTimersRef.current) {
        window.clearTimeout(id);
      }
      successSoundTimersRef.current = [];
      if (themeTransitionTimerRef.current !== null) {
        window.cancelAnimationFrame(themeTransitionTimerRef.current);
      }
    };
  }, []);

  // Sync theme with <html> and <meta name="theme-color"> (instant snap with no laggy color fade)
  useEffect(() => {
    const root = document.documentElement;
    if (hasMountedThemeRef.current) {
      root.classList.add('theme-instant');
      if (themeTransitionTimerRef.current !== null) {
        window.cancelAnimationFrame(themeTransitionTimerRef.current);
      }
      if (theme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      // Force style recalc before removing theme-instant on next paint
      void document.body.offsetHeight;
      themeTransitionTimerRef.current = window.requestAnimationFrame(() => {
        themeTransitionTimerRef.current = window.requestAnimationFrame(() => {
          root.classList.remove('theme-instant');
          themeTransitionTimerRef.current = null;
        });
      });
    } else {
      hasMountedThemeRef.current = true;
      if (theme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
    const themeColor = theme === 'dark' ? '#0E1116' : '#F6F7F5';
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', themeColor);
    });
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
      setWrongAttemptCount(0);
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

      const isDrawSave = nextPuzzle.goal === 'draw-save';
      const solvingPrompt = isDrawSave
        ? isChallengeActive
          ? 'Find the saving move'
          : 'Your turn — find the saving move'
        : isChallengeActive
          ? 'Find the winning move'
          : 'Your turn — find the best move';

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
          setStatusMessage(solvingPrompt);
        }, 320);
      } else {
        setBoardFen(nextPuzzle.fen);
        setLastMove(initialLast);
        setPhase('solving');
        setStatusMessage(solvingPrompt);
      }
    },
    [clearAllTimers, scheduleTimer]
  );

  // Request next puzzle from Web Worker
  const requestPuzzle = useCallback(
    (
      targetDifficulty: Difficulty,
      forcedMotifKey?: string,
      categoryOverride?: PuzzleCategoryFilter
    ) => {
      const worker = workerRef.current;
      if (!worker) return;

      clearAllTimers();
      activeRefuteIdRef.current = '';
      const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeRequestIdRef.current = requestId;

      setFeedback(null);
      setHintStage(0);
      setLastWrongAttempt(null);
      setActiveRefutation(null);
      setIsAnalyzingRefutation(false);

      // Delay loading spinner briefly so instant preloaded queue hits swap with zero flash
      scheduleTimer(() => {
        if (activeRequestIdRef.current === requestId) {
          setPhase('loading');
          setStatusMessage('Generating verified puzzle...');
        }
      }, 90);

      const effectiveCategory =
        forcedMotifKey || appModeRef.current !== 'practice'
          ? undefined
          : (categoryOverride ?? categoryFilterRef.current);

      const req: WorkerRequest = {
        type: 'REQUEST_PUZZLE',
        difficulty: targetDifficulty,
        requestId,
        forcedMotifKey,
        category: effectiveCategory && effectiveCategory !== 'all' ? effectiveCategory : undefined,
      };
      worker.postMessage(req);
    },
    [clearAllTimers, scheduleTimer]
  );

  // Keep the worker's category-aware preload queue warm for the active Practice filter
  useEffect(() => {
    const worker = workerRef.current;
    if (!worker || appMode !== 'practice') return;
    const targetDifficulty = resolveTargetDifficulty(mode, statsRef.current.elo);
    const req: WorkerRequest = {
      type: 'PRELOAD_CATEGORY',
      difficulty: targetDifficulty,
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
    };
    worker.postMessage(req);
  }, [appMode, mode, categoryFilter, resolveTargetDifficulty]);

  // Select a puzzle from a completed Rush/Survival run for post-run review
  const handleSelectReviewPuzzle = useCallback(
    (idx: number, sourceHistory?: RunHistoryItem[]) => {
      const list = sourceHistory ?? runHistoryRef.current;
      const item = list[idx];
      if (!item) return;
      const p = item.puzzle;
      const initialLast = p.setupMove ? { from: p.setupMove.from, to: p.setupMove.to } : null;
      const timeline = buildTimelineFromMoves(p.fen, initialLast, p.solution);
      setReviewIndex(idx);
      setReviewTimeline(timeline);
      setReviewPly(0);
    },
    []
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
        const nextStats = recordChallengeBestScore(statsRef.current, bestKey, finalScore);
        statsRef.current = nextStats;
        setStats(nextStats);
        saveStats(nextStats);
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

  // Rush countdown clock effect driven by monotonic deadline so ticks never drift
  useEffect(() => {
    if (appMode !== 'rush' || challengePhase !== 'active') return;
    if (rushEndTimeMsRef.current <= 0) {
      rushEndTimeMsRef.current = performance.now() + rushDurationRef.current * 1000;
    }

    const tick = () => {
      const remainingMs = rushEndTimeMsRef.current - performance.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
      setTimeRemainingSec(remainingSec);

      if (!tenSecondWarnedRef.current && remainingSec <= 10 && remainingSec > 0) {
        tenSecondWarnedRef.current = true;
        soundEngine.playTenSeconds();
      }

      if (remainingMs <= 0) {
        window.clearInterval(interval);
        finishChallengeRun(challengeScoreRef.current, runHistoryRef.current);
      }
    };

    const interval = window.setInterval(tick, 250);
    tick();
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

    worker.onerror = () => {
      activeRequestIdRef.current = '';
      activeRefuteIdRef.current = '';
      setIsAnalyzingRefutation(false);
      setPhase('solving');
      setStatusMessage('Puzzle engine encountered an error. Tap Next Puzzle to retry.');
    };

    const initMsg: WorkerRequest = { type: 'INIT' };
    worker.postMessage(initMsg);

    const initialDiff = resolveTargetDifficulty(modeRef.current, statsRef.current.elo);
    requestPuzzle(initialDiff);

    return () => {
      clearAllTimers();
      worker.terminate();
      workerRef.current = null;
    };
  }, [clearAllTimers, requestPuzzle, resolveTargetDifficulty, startPuzzle]);

  // Switch top-level app mode (Practice | Rush | Survival | Local | Bot | Analyze)
  const handleAppModeChange = useCallback(
    (nextAppMode: AppMode) => {
      if (nextAppMode === appMode) return;
      transitionEvalBarForMode(nextAppMode);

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
        if (deckFilterRef.current !== 'all' && !activeDrill) {
          const picked = pickNextDeckPuzzle(deckFilterRef.current, puzzleLibraryRef.current);
          if (picked) {
            startPuzzle(picked);
          } else {
            activeRequestIdRef.current = '';
            setPuzzle(null);
            setBoardFen(null);
            setPhase('solving');
            setStatusMessage(
              deckFilterRef.current === 'saved'
                ? 'No saved puzzles yet.'
                : 'No missed puzzles yet.'
            );
          }
        } else {
          const target = activeDrill
            ? activeDrill.difficulty
            : resolveTargetDifficulty(mode, statsRef.current.elo);
          requestPuzzle(target, activeDrill?.motifKey);
        }
      } else if (
        nextAppMode === 'analysis' ||
        nextAppMode === 'local' ||
        nextAppMode === 'bot' ||
        nextAppMode === 'learn'
      ) {
        activeRequestIdRef.current = '';
        setChallengePhase('ready');
        setReviewIndex(null);
        setReviewTimeline([]);
      } else {
        activeRequestIdRef.current = '';
        setChallengePhase('ready');
        setChallengeScore(0);
        setChallengeStrikes(0);
        setChallengeIsNewBest(false);
        setRunHistory([]);
        runHistoryRef.current = [];
        setReviewIndex(null);
        setReviewTimeline([]);
        setTimeRemainingSec(rushDuration);
      }
    },
    [
      appMode,
      transitionEvalBarForMode,
      clearAllTimers,
      activeDrill,
      mode,
      resolveTargetDifficulty,
      requestPuzzle,
      rushDuration,
      puzzleLibraryRef,
      startPuzzle,
    ]
  );

  const handleOpenInAnalysis = useCallback(
    (pgn: string) => {
      transitionEvalBarForMode('analysis');
      clearAllTimers();
      activeRequestIdRef.current = '';
      setPendingAnalysisPgn(pgn);
      setAppMode('analysis');
    },
    [transitionEvalBarForMode, clearAllTimers]
  );

  const handlePlayFromFen = useCallback(
    (fen: string) => {
      transitionEvalBarForMode('bot');
      clearAllTimers();
      activeRequestIdRef.current = '';
      setPendingBotFen(fen);
      setAppMode('bot');
    },
    [transitionEvalBarForMode, clearAllTimers]
  );

  const onInitialBotFenConsumed = useCallback(() => {
    setPendingBotFen(null);
  }, []);

  const handleResetTab = useCallback(
    (tab: 'puzzle' | 'learn' | 'analysis') => {
      if (tab === 'puzzle') {
        handleAppModeChange('practice');
      } else if (tab === 'learn') {
        setLearnResetNonce((n) => n + 1);
      } else if (tab === 'analysis') {
        setAnalysisResetNonce((n) => n + 1);
      }
    },
    [handleAppModeChange]
  );

  // Start a Rush or Survival run
  const handleStartChallengeRun = useCallback(() => {
    clearAllTimers();
    setChallengeScore(0);
    setChallengeStrikes(0);
    setChallengeIsNewBest(false);
    setRunHistory([]);
    runHistoryRef.current = [];
    setReviewIndex(null);
    setReviewTimeline([]);
    setReviewPly(0);
    rushEndTimeMsRef.current = performance.now() + rushDuration * 1000;
    tenSecondWarnedRef.current = false;
    setTimeRemainingSec(rushDuration);
    setChallengePhase('active');
    challengePhaseRef.current = 'active';
    soundEngine.playGameStart();
    requestPuzzle('easy');
  }, [clearAllTimers, rushDuration, requestPuzzle]);

  // End an active run early
  const handleEndChallengeRun = useCallback(() => {
    finishChallengeRun(challengeScoreRef.current, runHistoryRef.current);
  }, [finishChallengeRun]);

  // Launch a 1-click Weakness Drill from the Stats drawer
  const handleStartWeaknessDrill = useCallback(
    (motifKey: string, label: string, difficulty: Difficulty) => {
      transitionEvalBarForMode('practice');
      clearAllTimers();
      setAppMode('practice');
      setChallengePhase('ready');
      setDeckFilter('all');
      deckFilterRef.current = 'all';
      setActiveDrill({ motifKey, label, difficulty });
      requestPuzzle(difficulty, motifKey);
    },
    [transitionEvalBarForMode, clearAllTimers, requestPuzzle]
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

  const handlePieceSetChange = useCallback((nextSet: PieceSet) => {
    setPieceSet(nextSet);
    savePieceSet(nextSet);
  }, []);

  // Handle Practice deck filter switch (All | Saved | Missed)
  const handleDeckFilterChange = useCallback(
    (nextFilter: PuzzleDeckFilter) => {
      if (nextFilter === deckFilterRef.current) return;
      clearAllTimers();
      activeRefuteIdRef.current = '';
      setActiveDrill(null);
      setDeckFilter(nextFilter);
      deckFilterRef.current = nextFilter;

      if (nextFilter === 'all') {
        const target = resolveTargetDifficulty(mode, statsRef.current.elo);
        requestPuzzle(target);
        return;
      }

      activeRequestIdRef.current = '';
      const picked = pickNextDeckPuzzle(nextFilter, puzzleLibraryRef.current);
      if (picked) {
        startPuzzle(picked);
      } else {
        setPuzzle(null);
        setBoardFen(null);
        setPlayedSans([]);
        setPlyHistory([]);
        setViewPly(0);
        setLastMove(null);
        setFeedback(null);
        setHintStage(0);
        setLastWrongAttempt(null);
        setActiveRefutation(null);
        setIsAnalyzingRefutation(false);
        setPhase('solving');
        setStatusMessage(
          nextFilter === 'saved'
            ? 'No saved puzzles yet.'
            : 'No missed puzzles yet.'
        );
      }
    },
    [clearAllTimers, mode, resolveTargetDifficulty, requestPuzzle, puzzleLibraryRef, startPuzzle]
  );

  const handleToggleBookmark = useCallback(() => {
    if (!puzzle) return;
    toggleBookmark(puzzle);
  }, [puzzle, toggleBookmark]);

  // Handle Practice category filter switch (All | Blunders | Advanced | Forks | Pins | Mates | Endgames | Saves)
  const handleCategoryFilterChange = useCallback(
    (nextCategory: PuzzleCategoryFilter) => {
      if (nextCategory === categoryFilterRef.current && deckFilterRef.current === 'all' && !activeDrill) {
        return;
      }
      clearAllTimers();
      activeRefuteIdRef.current = '';
      setActiveDrill(null);
      setDeckFilter('all');
      deckFilterRef.current = 'all';
      setCategoryFilter(nextCategory);
      categoryFilterRef.current = nextCategory;
      const target = resolveTargetDifficulty(mode, statsRef.current.elo);
      requestPuzzle(target, undefined, nextCategory);
    },
    [clearAllTimers, activeDrill, mode, resolveTargetDifficulty, requestPuzzle]
  );

  // Handle Practice difficulty mode switch
  const handleModeChange = useCallback(
    (nextMode: DifficultyMode) => {
      if (nextMode === mode && !activeDrill && deckFilterRef.current === 'all') return;
      setActiveDrill(null);
      setDeckFilter('all');
      deckFilterRef.current = 'all';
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
      if (!puzzle || !boardFen || (phase !== 'solving' && phase !== 'wrong')) return;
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
      const isAltStalemate = puzzle.goal === 'draw-save' && chess.isStalemate();

      // Valid legal move entered: cancel any pending "See why" refutation and stale feedback/shake timers
      activeRefuteIdRef.current = '';
      setIsAnalyzingRefutation(false);
      clearFeedbackTimers();

      if (isExpectedMove || isAltCheckmate || isAltStalemate) {
        const nextFen = chess.fen();
        const moveCoords = { from, to };
        setBoardFen(nextFen);
        setLastMove(moveCoords);
        setFeedback({ from, to, type: 'correct' });
        setShaking(false);
        setHintStage(0);
        setLastWrongAttempt(null);
        setPlayedSans((prev) => [...prev, applied.san]);
        setPlyHistory((prev) => {
          const next = [...prev, { fen: nextFen, lastMove: moveCoords }];
          setViewPly(next.length - 1);
          return next;
        });

        const nextIdx = solutionIndex + 1;
        const isFinished = isAltCheckmate || isAltStalemate || nextIdx >= puzzle.solution.length;

        if (isFinished) {
          // Play the move sound first so check/capture impact registers before the solve chime
          if (chess.inCheck()) soundEngine.playCheck();
          else if (applied.promotion) soundEngine.playPromote();
          else if (applied.san.startsWith('O-O')) soundEngine.playCastle();
          else if (applied.captured) soundEngine.playCapture();
          else soundEngine.playMove();

          if (appMode !== 'practice') {
            // Challenge Mode: score +1, wait 400ms for move sound + solve chime, then advance
            const nextScore = challengeScore + 1;
            const nextHistory = [...runHistoryRef.current, { puzzle, solved: true }];
            runHistoryRef.current = nextHistory;
            setChallengeScore(nextScore);
            setRunHistory(nextHistory);
            setPhase('solved');
            setStatusMessage('Solved!');

            scheduleSuccessSound(100);
            scheduleTimer(() => {
              if (
                (appModeRef.current === 'rush' || appModeRef.current === 'survival') &&
                challengePhaseRef.current === 'active'
              ) {
                requestPuzzle(challengeDifficultyForScore(nextScore));
              }
            }, 300);
            return;
          }

          // Practice Mode: update Personal Elo & motif accuracy, then play solve chime quickly
          setPhase('solved');
          setStatusMessage(
            chess.isCheckmate()
              ? 'Checkmate! Puzzle solved.'
              : puzzle.goal === 'draw-save'
                ? 'Draw saved! Puzzle solved.'
                : 'Brilliant! Puzzle solved.'
          );

          scheduleSuccessSound(100);

          if (!outcomeRecordedRef.current) {
            outcomeRecordedRef.current = true;
            const outcome = puzzleTaintedRef.current ? 'assisted-solve' : 'clean-solve';
            if (outcome === 'clean-solve' && deckFilterRef.current === 'missed') {
              clearMissOnCleanSolve(puzzle.fenHash);
            }
            const { stats: updated, eloDelta } = recordPuzzleOutcome(statsRef.current, {
              difficulty: puzzle.difficulty,
              puzzleElo: puzzle.elo,
              motifKey: puzzle.motifKey,
              motifLabel: puzzle.motif,
              outcome,
              rated: true,
            });
            statsRef.current = updated;
            setStats(updated);
            saveStats(updated);
            setLastPuzzleEloDelta(eloDelta);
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
          const nextHistory = [...runHistoryRef.current, { puzzle, solved: false }];
          runHistoryRef.current = nextHistory;
          setRunHistory(nextHistory);
          setPhase('wrong');
          setStatusMessage(`${applied.san} — Skipping to next...`);

          shakeTimerRef.current = window.setTimeout(() => {
            shakeTimerRef.current = null;
            setShaking(false);
          }, 320);
          feedbackTimerRef.current = window.setTimeout(() => {
            feedbackTimerRef.current = null;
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
          const nextHistory = [...runHistoryRef.current, { puzzle, solved: false }];
          runHistoryRef.current = nextHistory;
          setChallengeStrikes(nextStrikes);
          setRunHistory(nextHistory);
          setPhase('wrong');
          setStatusMessage(`${applied.san} — Strike ${nextStrikes}/${MAX_STRIKES}`);

          shakeTimerRef.current = window.setTimeout(() => {
            shakeTimerRef.current = null;
            setShaking(false);
          }, 340);
          feedbackTimerRef.current = window.setTimeout(() => {
            feedbackTimerRef.current = null;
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

        // Practice Mode: auto-capture first-attempt miss & save wrong move for "See why"
        if (!puzzleTaintedRef.current) {
          recordMiss(puzzle);
        }
        puzzleTaintedRef.current = true;
        setWrongAttemptCount((c) => c + 1);
        setPhase('wrong');
        setStatusMessage(`${applied.san} isn't the best move. Try again.`);
        setLastWrongAttempt({
          fenBefore: boardFen,
          wrongMoveUci: playedUci,
          wrongMoveSan: applied.san,
        });

        shakeTimerRef.current = window.setTimeout(() => {
          shakeTimerRef.current = null;
          setShaking(false);
        }, 300);

        feedbackTimerRef.current = window.setTimeout(() => {
          feedbackTimerRef.current = null;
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
      clearFeedbackTimers,
      scheduleTimer,
      scheduleSuccessSound,
      requestPuzzle,
      finishChallengeRun,
      clearMissOnCleanSolve,
      recordMiss,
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
    setStatusMessage(
      puzzle?.goal === 'draw-save'
        ? 'Back at the position — find the saving move'
        : 'Back at the position — find the winning move'
    );
  }, [puzzle]);

  // Two-stage hint (Practice only)
  const handleHint = useCallback(() => {
    if (appMode !== 'practice') return;
    if (!puzzle || (phase !== 'solving' && phase !== 'wrong')) return;
    const expected = puzzle.solution[solutionIndex];
    if (!expected) return;

    puzzleTaintedRef.current = true;
    if (phase === 'wrong') {
      clearFeedbackTimers();
      setFeedback(null);
      setShaking(false);
      setPhase('solving');
    }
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
  }, [appMode, puzzle, phase, solutionIndex, clearFeedbackTimers]);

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
    setWrongAttemptCount(0);
    setLastWrongAttempt(null);
    setIsAnalyzingRefutation(false);
    setActiveRefutation(null);
    setRefutationTimeline([]);
    setRefutationPly(0);
    setLastMove(initialLast);
    setPhase('solving');
    setStatusMessage(
      puzzle.goal === 'draw-save'
        ? 'Reset — try finding the saving move'
        : 'Reset — try finding the winning line'
    );
  }, [appMode, puzzle, phase, clearAllTimers]);

  // Animate the full winning/saving solution step-by-step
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
      recordMiss(puzzle);
      const { stats: updated, eloDelta } = recordPuzzleOutcome(statsRef.current, {
        difficulty: puzzle.difficulty,
        puzzleElo: puzzle.elo,
        motifKey: puzzle.motifKey,
        motifLabel: puzzle.motif,
        outcome: 'failed',
        rated: true,
      });
      statsRef.current = updated;
      setStats(updated);
      saveStats(updated);
      setLastPuzzleEloDelta(eloDelta);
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
    setStatusMessage(
      puzzle.goal === 'draw-save' ? 'Playing saving line...' : 'Playing winning line...'
    );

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

          if (sim.inCheck()) soundEngine.playCheck();
          else if (applied.promotion) soundEngine.playPromote();
          else if (applied.san.startsWith('O-O')) soundEngine.playCastle();
          else if (applied.captured) soundEngine.playCapture();
          else soundEngine.playMove();

          if (idx === total - 1) {
            scheduleSuccessSound(100);
          }
        }
      } catch {
        // Stop cleanly
      }

      scheduleTimer(() => stepMove(idx + 1), idx === total - 1 ? 650 : 580);
    };

    scheduleTimer(() => stepMove(0), 240);
  }, [
    appMode,
    puzzle,
    phase,
    clearAllTimers,
    scheduleTimer,
    scheduleSuccessSound,
    recordMiss,
  ]);

  // Next Puzzle handler (Practice)
  const handleNextPuzzle = useCallback(() => {
    if (activeDrill) {
      requestPuzzle(activeDrill.difficulty, activeDrill.motifKey);
      return;
    }
    if (deckFilterRef.current !== 'all') {
      const picked = pickNextDeckPuzzle(
        deckFilterRef.current,
        puzzleLibraryRef.current,
        puzzle?.fenHash
      );
      if (picked) {
        startPuzzle(picked);
      } else {
        setPuzzle(null);
        setBoardFen(null);
        setPhase('solving');
        setStatusMessage(
          deckFilterRef.current === 'saved'
            ? 'No saved puzzles yet.'
            : 'No missed puzzles yet.'
        );
      }
      return;
    }
    const target = resolveTargetDifficulty(mode, statsRef.current.elo);
    requestPuzzle(target);
  }, [activeDrill, mode, resolveTargetDifficulty, requestPuzzle, puzzleLibraryRef, puzzle, startPuzzle]);

  const canScrubPractice =
    appMode === 'practice' &&
    (phase === 'solved' || phase === 'solution-shown') &&
    plyHistory.length > 1;

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (
        statsDrawerOpen ||
        settingsDrawerOpen ||
        appMode === 'analysis' ||
        appMode === 'local' ||
        appMode === 'bot' ||
        appMode === 'learn'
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
          loading: false,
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
          fen: puzzle?.fen ?? null,
          loading: false,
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
        fen: puzzle ? boardFen : null,
        loading: phase === 'loading' || !puzzle,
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
        loading: false,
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
        loading: false,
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

    // Standard Practice Live Board (keep an already-loaded puzzle playable if user unbookmarks it)
    const expectedMove = puzzle?.solution[solutionIndex];
    const isEmptyDeckView =
      !puzzle &&
      appMode === 'practice' &&
      !activeDrill &&
      deckFilter !== 'all' &&
      (deckFilter === 'saved'
        ? puzzleLibrary.saved.length === 0
        : puzzleLibrary.missed.length === 0);
    return {
      fen: puzzle ? boardFen : null,
      loading: !isEmptyDeckView && (phase === 'loading' || !puzzle),
      puzzleKey: puzzle?.id ?? 'practice',
      orientation: puzzle?.turn ?? ('w' as const),
      playerSide: puzzle?.turn ?? ('w' as const),
      interactive: !isEmptyDeckView && (phase === 'solving' || phase === 'wrong'),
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
    activeDrill,
    deckFilter,
    puzzleLibrary.saved.length,
    puzzleLibrary.missed.length,
  ]);

  const isDeckEmpty =
    !puzzle &&
    !activeDrill &&
    deckFilter !== 'all' &&
    (deckFilter === 'saved' ? savedCount === 0 : missedCount === 0);
  const isCurrentBookmarked = isPuzzleSaved(puzzle?.fenHash);

  const handleOpenStats = useCallback(() => setStatsDrawerOpen(true), []);
  const handleOpenSettings = useCallback(() => setSettingsDrawerOpen(true), []);
  const handleRushDurationChange = useCallback((dur: RushDuration) => {
    setRushDuration(dur);
    setTimeRemainingSec(dur);
  }, []);
  const handleSelectReviewPuzzleClick = useCallback(
    (idx: number) => handleSelectReviewPuzzle(idx),
    [handleSelectReviewPuzzle]
  );
  const handleOpenSavedGameInAnalysis = useCallback(
    (pgn: string) => {
      setStatsDrawerOpen(false);
      handleOpenInAnalysis(pgn);
    },
    [handleOpenInAnalysis]
  );

  return (
    <PieceSetProvider value={pieceSet}>
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[#F6F7F5] dark:bg-[#0E1116] text-[#111827] dark:text-[#F0F3F7]">
      <AppHeader
        appMode={appMode}
        elo={stats.elo}
        onSelectMode={handleAppModeChange}
        onResetTab={handleResetTab}
        onOpenStats={handleOpenStats}
        onOpenSettings={handleOpenSettings}
      />

      {/* Main Centered Two-Column Workspace (hidden mounted tabs preserve active games & analysis) */}
      <main
        ref={mainRef}
        className="flex-1 lg:min-h-0 lg:overflow-hidden w-full max-w-[min(96vw,calc(var(--tactica-board-max,656px)+464px))] mx-auto px-4 sm:px-6 pt-3 pb-4 sm:py-4 flex items-start justify-center"
      >
        {mountedTabs.analysis && (
          <div className={appMode === 'analysis' ? 'w-full' : 'hidden'}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <AnalysisWorkspace
                boardStyle={boardStyle}
                confirmPromotion={confirmPromotion}
                autoQueen={autoQueen}
                isActive={appMode === 'analysis'}
                resetNonce={analysisResetNonce}
                evalBarTransitionHint={appMode === 'analysis' ? evalBarTransition.hint : 'none'}
                evalBarTransitionSeq={evalBarTransition.seq}
                onEvalBarStateChange={onAnalysisEvalBarChange}
                initialPgn={pendingAnalysisPgn}
                onInitialPgnConsumed={onInitialPgnConsumed}
                initialFen={pendingAnalysisFen}
                onInitialFenConsumed={onInitialFenConsumed}
                onPlayFromFen={handlePlayFromFen}
              />
            </Suspense>
          </div>
        )}

        {mountedTabs.local && (
          <div className={appMode === 'local' ? 'w-full' : 'hidden'}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <PlayWorkspace
                mode="local"
                boardStyle={boardStyle}
                confirmPromotion={confirmPromotion}
                autoQueen={autoQueen}
                premovesEnabled={premovesEnabled}
                victoryAnimations={victoryAnimations}
                isActive={appMode === 'local'}
                evalBarTransitionHint={appMode === 'local' ? evalBarTransition.hint : 'none'}
                evalBarTransitionSeq={evalBarTransition.seq}
                onEvalBarStateChange={onLocalEvalBarChange}
                onGameFinished={handleGameFinished}
                onOpenInAnalysis={handleOpenInAnalysis}
              />
            </Suspense>
          </div>
        )}

        {mountedTabs.bot && (
          <div className={appMode === 'bot' ? 'w-full' : 'hidden'}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <PlayWorkspace
                mode="bot"
                boardStyle={boardStyle}
                confirmPromotion={confirmPromotion}
                autoQueen={autoQueen}
                premovesEnabled={premovesEnabled}
                victoryAnimations={victoryAnimations}
                isActive={appMode === 'bot'}
                evalBarTransitionHint={appMode === 'bot' ? evalBarTransition.hint : 'none'}
                evalBarTransitionSeq={evalBarTransition.seq}
                onEvalBarStateChange={onBotEvalBarChange}
                onGameFinished={handleGameFinished}
                onOpenInAnalysis={handleOpenInAnalysis}
                initialFen={pendingBotFen}
                onInitialFenConsumed={onInitialBotFenConsumed}
              />
            </Suspense>
          </div>
        )}

        {mountedTabs.learn && (
          <div className={appMode === 'learn' ? 'w-full' : 'hidden'}>
            <Suspense fallback={<WorkspaceSkeleton />}>
              <LearnWorkspace
                boardStyle={boardStyle}
                confirmPromotion={confirmPromotion}
                autoQueen={autoQueen}
                isActive={appMode === 'learn' && !settingsDrawerOpen && !statsDrawerOpen}
                resetNonce={learnResetNonce}
                stats={stats}
                progress={learnProgress}
                onProgressChange={setLearnProgress}
                onPracticeMotif={handleStartWeaknessDrill}
                onOpenInAnalysis={handleOpenInAnalysis}
              />
            </Suspense>
          </div>
        )}

        {appMode !== 'analysis' && appMode !== 'local' && appMode !== 'bot' && appMode !== 'learn' && (
          <div className="w-full lg:max-h-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center animate-mode-fade">
            {/* Left Column: Mobile strip + Mathematically Centered BoardStage + Mobile dock */}
            <div className="w-full min-w-0 flex flex-col items-center">
              {appMode === 'practice' ? (
                <MobilePuzzleTopStrip
                  mode={mode}
                  onModeChange={handleModeChange}
                  categoryFilter={categoryFilter}
                  onCategoryFilterChange={handleCategoryFilterChange}
                  deckFilter={deckFilter}
                  savedCount={savedCount}
                  missedCount={missedCount}
                  isBookmarked={isCurrentBookmarked}
                  deckEmpty={isDeckEmpty}
                  onDeckFilterChange={handleDeckFilterChange}
                  onToggleBookmark={handleToggleBookmark}
                  onOpenInAnalysis={handleOpenInAnalysis}
                  boardStyle={boardStyle}
                  boardFen={boardFen ?? ''}
                  orientation={puzzle?.turn ?? 'w'}
                  lastMove={lastMove}
                  activeDrill={activeDrill}
                  onExitDrill={handleExitDrill}
                  puzzle={puzzle}
                  phase={phase}
                  stats={stats}
                  showDailyGoal={showDailyGoal}
                />
              ) : (
                <MobileChallengeTopStrip
                  mode={appMode}
                  challengePhase={challengePhase}
                  timeRemainingSec={timeRemainingSec}
                  score={challengeScore}
                  strikes={challengeStrikes}
                  maxStrikes={MAX_STRIKES}
                  puzzle={puzzle}
                  onEndRun={handleEndChallengeRun}
                />
              )}

              <BoardStage
                showEvalBar={false}
                isActive={true}
                transitionHint={evalBarTransition.hint}
                transitionSeq={evalBarTransition.seq}
                solvedGlow={phase === 'solved'}
              >
                <ChessBoard
                  fen={boardDisplay.fen}
                  loading={boardDisplay.loading}
                  puzzleKey={boardDisplay.puzzleKey}
                  orientation={boardDisplay.orientation}
                  boardStyle={boardStyle}
                  confirmPromotion={confirmPromotion}
                  autoQueen={autoQueen}
                  interactive={boardDisplay.interactive}
                  isActive={appMode === 'practice' || appMode === 'rush' || appMode === 'survival'}
                  playerSide={boardDisplay.playerSide}
                  lastMove={boardDisplay.lastMove}
                  feedback={boardDisplay.feedback}
                  hintFrom={boardDisplay.hintFrom}
                  hintTo={boardDisplay.hintTo}
                  refutationArrow={boardDisplay.refutationArrow}
                  shaking={shaking}
                  onMoveAttempt={handleMoveAttempt}
                />
              </BoardStage>

              {appMode === 'practice' && (
                <>
                  <MobilePuzzleDock
                    phase={phase}
                    puzzle={puzzle}
                    hintStage={hintStage}
                    deckFilter={deckFilter}
                    deckEmpty={isDeckEmpty}
                    hasPlayedMoves={playedSans.length > 0}
                    onDeckFilterChange={handleDeckFilterChange}
                    onHint={handleHint}
                    onRetry={handleRetry}
                    onShowSolution={handleShowSolution}
                    onNextPuzzle={handleNextPuzzle}
                  />
                  <MobilePuzzlePopups
                    puzzle={puzzle}
                    phase={phase}
                    statusMessage={statusMessage}
                    lastPuzzleEloDelta={lastPuzzleEloDelta}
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
                    wrongAttemptCount={wrongAttemptCount}
                    onRetry={handleRetry}
                    onNextPuzzle={handleNextPuzzle}
                  />
                </>
              )}

              {appMode !== 'practice' && (
                <MobileChallengePopups
                  mode={appMode}
                  challengePhase={challengePhase}
                  rushDuration={rushDuration}
                  onRushDurationChange={handleRushDurationChange}
                  timeRemainingSec={timeRemainingSec}
                  score={challengeScore}
                  strikes={challengeStrikes}
                  maxStrikes={MAX_STRIKES}
                  isNewBest={challengeIsNewBest}
                  stats={stats}
                  puzzle={puzzle}
                  runHistory={runHistory}
                  reviewIndex={reviewIndex}
                  reviewPly={reviewPly}
                  reviewTotalPlies={Math.max(0, reviewTimeline.length - 1)}
                  onStartRun={handleStartChallengeRun}
                  onEndRun={handleEndChallengeRun}
                  onSelectReviewPuzzle={handleSelectReviewPuzzleClick}
                  onReviewScrub={setReviewPly}
                />
              )}
            </div>

            {/* Right Column: Desktop Mode-Aware Control Panel (hidden on mobile in favor of floating pop-ups) */}
            <div className="hidden lg:block w-full">
              {appMode === 'practice' ? (
                <ControlPanel
                  mode={mode}
                  onModeChange={handleModeChange}
                  categoryFilter={categoryFilter}
                  onCategoryFilterChange={handleCategoryFilterChange}
                  deckFilter={deckFilter}
                  savedCount={savedCount}
                  missedCount={missedCount}
                  isBookmarked={isCurrentBookmarked}
                  deckEmpty={isDeckEmpty}
                  onDeckFilterChange={handleDeckFilterChange}
                  onToggleBookmark={handleToggleBookmark}
                  onOpenInAnalysis={handleOpenInAnalysis}
                  onPlayFromFen={handlePlayFromFen}
                  boardStyle={boardStyle}
                  boardFen={boardFen ?? ''}
                  orientation={puzzle?.turn ?? 'w'}
                  lastMove={lastMove}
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
                  showDailyGoal={showDailyGoal}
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
                  onRushDurationChange={handleRushDurationChange}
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
                  onSelectReviewPuzzle={handleSelectReviewPuzzleClick}
                  onReviewScrub={setReviewPly}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Slide-Over Progress, Weakness & Game History Drawer */}
      <StatsDrawer
        open={statsDrawerOpen}
        stats={stats}
        savedGames={savedGames}
        activeDrillMotifKey={activeDrill?.motifKey ?? null}
        onClose={onCloseStats}
        onStartWeaknessDrill={handleStartWeaknessDrill}
        onOpenSavedGameInAnalysis={handleOpenSavedGameInAnalysis}
        onDeleteSavedGame={handleDeleteSavedGame}
        onClearSavedGames={handleClearSavedGames}
      />

      {/* Slide-Over Settings Drawer (Theme, Board Style, Scaling, Goals, Volume Mixer, Haptics, Data & Backup) */}
      <SettingsDrawer
        open={settingsDrawerOpen}
        theme={theme}
        boardStyle={boardStyle}
        pieceSet={pieceSet}
        boardScaleMode={boardScaleMode}
        showDailyGoal={showDailyGoal}
        dailyGoal={getDailyProgress(stats).goal}
        volumeSettings={volumeSettings}
        hapticsEnabled={hapticsEnabled}
        confirmPromotion={confirmPromotion}
        autoQueen={autoQueen}
        premovesEnabled={premovesEnabled}
        victoryAnimations={victoryAnimations}
        onClose={onCloseSettings}
        onThemeChange={setTheme}
        onBoardStyleChange={handleBoardStyleChange}
        onPieceSetChange={handlePieceSetChange}
        onBoardScaleModeChange={handleBoardScaleModeChange}
        onShowDailyGoalChange={handleShowDailyGoalChange}
        onDailyGoalChange={handleDailyGoalChange}
        onVolumeChange={setVolumeSettings}
        onHapticsChange={handleHapticsChange}
        onConfirmPromotionChange={handleConfirmPromotionChange}
        onAutoQueenChange={handleAutoQueenChange}
        onPremovesChange={handlePremovesChange}
        onVictoryAnimationsChange={handleVictoryAnimationsChange}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        updater={desktopUpdater}
      />

      {/* One-time daily goal streak toast (appears once when hitting daily goal, then fades out) */}
      {streakToastDays !== null && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#10B981] text-[#052E1D] font-semibold text-sm shadow-[0_12px_32px_-8px_rgba(16,185,129,0.55)] ring-1 ring-emerald-300/60 flex items-center gap-1.5 whitespace-nowrap animate-streak-toast"
        >
          <span>{streakToastDays} Day Streak!</span>
        </div>
      )}

      {/* Non-intrusive update prompt (desktop updater in Tauri, SW updater on web/PWA) */}
      {desktopUpdater.isDesktop ? (
        <DesktopUpdateBanner updater={desktopUpdater} />
      ) : (
        <PWAUpdateBanner />
      )}
    </div>
    </PieceSetProvider>
  );
}
