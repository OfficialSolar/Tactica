import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  Flag,
  Handshake,
  List,
  Loader2,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Undo2,
  Users,
  Bot,
  X,
} from 'lucide-react';
import {
  BoardStyle,
  EngineLine,
  LiveAidSettings,
  MoveClassification,
  PremoveItem,
  PromotionPiece,
  PuzzleMove,
  SavedGameRecord,
  Side,
  TimeControl,
  TimeControlCategory,
} from '../types/chess';
import { useConfirmAction } from '../utils/useConfirmAction';
import { stockfishService } from '../engine/stockfishService';
import { START_FEN, formatEvalScore } from '../utils/analysisTree';
import {
  DEFAULT_LIVE_AIDS,
  TIME_CONTROLS,
  formatClockMs,
  getBotProfile,
} from '../utils/gameConfig';
import {
  CLASSIFICATION_META,
  classifyMoveEnhanced,
} from '../utils/moveClassification';
import { findOpeningForLine } from '../utils/openingBook';
import { resolveLegalPremove } from '../utils/premoves';
import { BoardStage, EvalBarTransitionHint } from './BoardStage';
import { BoardArrowOverlay, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { MoveBadgeGlyph, ReviewSummaryCard } from './ReviewSummaryCard';
import { ToggleSwitch } from './ToggleSwitch';
import { PlaySetupPanel } from './play/PlaySetupPanel';
import { PremoveQueueBanner } from './play/PremoveQueueBanner';
import {
  AID_ANALYSIS_DEPTH,
  ColorChoice,
  GameHistoryEntry,
  LIVE_AID_ITEMS,
  PlayStatus,
  REVIEW_DEPTH,
  buildPgn,
  computeMaterialDiff,
  formatPvWithNumbers,
  summarizeHistory,
} from './play/playHelpers';
import { soundEngine } from '../utils/sound';

interface PlayWorkspaceProps {
  mode: 'local' | 'bot';
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  premovesEnabled?: boolean;
  isActive?: boolean;
  evalBarTransitionHint?: EvalBarTransitionHint;
  evalBarTransitionSeq?: number;
  onEvalBarStateChange?: (visible: boolean) => void;
  onGameFinished?: (record: Omit<SavedGameRecord, 'id' | 'playedAt'>) => void;
  onOpenInAnalysis: (pgn: string) => void;
}

export const PlayWorkspace: React.FC<PlayWorkspaceProps> = ({
  mode,
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  premovesEnabled = true,
  isActive = true,
  evalBarTransitionHint = 'none',
  evalBarTransitionSeq = 0,
  onEvalBarStateChange,
  onGameFinished,
  onOpenInAnalysis,
}) => {
  const sfOwnerId = mode === 'bot' ? 'play-bot' : 'play-local';
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [mobileMovesOpen, setMobileMovesOpen] = useState(false);
  const [gameOverDismissed, setGameOverDismissed] = useState(false);
  const [endingPending, setEndingPending] = useState(false);
  const endSoundTimerRef = useRef<number | null>(null);
  const savedCurrentGameRef = useRef<boolean>(false);
  // Setup state
  const [status, setStatus] = useState<PlayStatus>('setup');
  const [timeCategory, setTimeCategory] = useState<TimeControlCategory>('untimed');
  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControl>(TIME_CONTROLS[0]);
  const [isCustomRapid, setIsCustomRapid] = useState<boolean>(false);
  const [customMinutes, setCustomMinutes] = useState<string>('15');
  const [customIncrement, setCustomIncrement] = useState<string>('0');
  const [botLevel, setBotLevel] = useState<number>(10); // Default 1350 Club Player
  const [colorChoice, setColorChoice] = useState<ColorChoice>('w');
  const [humanSide, setHumanSide] = useState<Side>('w');
  const [autoFlipLocal, setAutoFlipLocal] = useState<boolean>(false);

  // Live Engine Aids (ALL OFF by default per user choice)
  const [liveAids, setLiveAids] = useState<LiveAidSettings>({ ...DEFAULT_LIVE_AIDS });

  // Active Game state
  const [fen, setFen] = useState<string>(START_FEN);
  const [orientation, setOrientation] = useState<Side>('w');
  const [history, setHistory] = useState<GameHistoryEntry[]>([]);
  const [viewPly, setViewPly] = useState<number>(0); // 0 = start, history.length = live
  const [resultText, setResultText] = useState<string>('');
  const [pgnResult, setPgnResult] = useState<string>('*');
  const [drawOfferedBy, setDrawOfferedBy] = useState<Side | null>(null);
  const [drawNotice, setDrawNotice] = useState<string | null>(null);

  // Multi-move premove queue (enabled by default on Local & Bot games)
  const [premoveQueue, setPremoveQueue] = useState<PremoveItem[]>([]);
  const [premoveOwner, setPremoveOwner] = useState<Side | null>(null);
  const premoveQueueRef = useRef<PremoveItem[]>([]);
  const premoveOwnerRef = useRef<Side | null>(null);
  premoveQueueRef.current = premoveQueue;
  premoveOwnerRef.current = premoveOwner;

  const clearPremoves = useCallback(() => {
    premoveQueueRef.current = [];
    premoveOwnerRef.current = null;
    setPremoveQueue([]);
    setPremoveOwner(null);
  }, []);

  // Clocks (ms remaining)
  const [whiteTimeMs, setWhiteTimeMs] = useState<number>(0);
  const [blackTimeMs, setBlackTimeMs] = useState<number>(0);
  const lastTickRef = useRef<number>(0);
  const lowTimeWarnedRef = useRef<{ w: boolean; b: boolean }>({ w: false, b: false });

  // Stockfish client + live aid overlays
  const [engineReady, setEngineReady] = useState<boolean>(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [evalState, setEvalState] = useState<{ scoreCp: number; mateIn: number | null }>({
    scoreCp: 0,
    mateIn: null,
  });
  const [suggestionArrow, setSuggestionArrow] = useState<{ from: string; to: string } | null>(null);
  const [threatArrow, setThreatArrow] = useState<{ from: string; to: string } | null>(null);
  const [engineLines, setEngineLines] = useState<EngineLine[]>([]);
  const [engineDepth, setEngineDepth] = useState<number>(0);
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);

  // End-of-game Quick Analysis state
  const [isReviewing, setIsReviewing] = useState<boolean>(false);
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [hasQuickReview, setHasQuickReview] = useState<boolean>(false);

  const botThinkingRef = useRef<boolean>(false);
  const botTokenRef = useRef<number>(0);
  const aidTokenRef = useRef<number>(0);
  const reviewTokenRef = useRef<number>(0);
  const statusRef = useRef<PlayStatus>(status);
  const historyRef = useRef<GameHistoryEntry[]>(history);
  const fenRef = useRef<string>(fen);
  const liveAidsRef = useRef<LiveAidSettings>(liveAids);
  const activeMoveBtnRef = useRef<HTMLButtonElement | null>(null);
  const movesScrollRef = useRef<HTMLDivElement | null>(null);
  const evalFeedbackCacheRef = useRef<Map<string, { scoreCp: number; mateIn: number | null; bestMoveUci: string | null; bestMoveSan: string | null; secondBestScoreCp?: number | null; secondBestMateIn?: number | null }>>(new Map());

  statusRef.current = status;
  historyRef.current = history;
  fenRef.current = fen;
  liveAidsRef.current = liveAids;

  const botProfile = useMemo(() => getBotProfile(botLevel), [botLevel]);
  const isUntimed = selectedTimeControl.baseSeconds === 0;
  const activeTurn: Side = useMemo(() => {
    try {
      return new Chess(fen).turn() as Side;
    } catch {
      return 'w';
    }
  }, [fen]);

  // Premoves apply strictly to Bot games (never Local pass-and-play)
  const activePremoveSide: Side | null = useMemo(() => {
    if (
      mode !== 'bot' ||
      !premovesEnabled ||
      status !== 'playing' ||
      viewPly !== history.length ||
      endingPending
    ) {
      return null;
    }
    return humanSide;
  }, [mode, premovesEnabled, status, viewPly, history.length, endingPending, humanSide]);

  const handleQueuePremove = useCallback(
    (item: PremoveItem) => {
      if (mode !== 'bot' || !premovesEnabled || !activePremoveSide) return;
      const owner = premoveOwnerRef.current ?? activePremoveSide;
      if (owner !== activePremoveSide) {
        setPremoveOwner(activePremoveSide);
        setPremoveQueue([item]);
      } else {
        setPremoveOwner(owner);
        setPremoveQueue((prev) => [...prev, item]);
      }
      soundEngine.playPremove();
    },
    [mode, premovesEnabled, activePremoveSide]
  );

  // Clear queued premoves whenever premoves are disabled, mode is Local, or game leaves active play
  useEffect(() => {
    if (mode !== 'bot' || !premovesEnabled || status !== 'playing') {
      if (premoveQueueRef.current.length > 0) clearPremoves();
    }
  }, [mode, premovesEnabled, status, clearPremoves]);

  const anyLiveAidActive =
    liveAids.engine ||
    liveAids.evalBar ||
    liveAids.threatArrows ||
    liveAids.suggestionArrows ||
    liveAids.moveFeedback;

  const needStockfish =
    isActive && (mode === 'bot' || anyLiveAidActive || isReviewing);

  // Reset state cleanly if switching between Local and Bot mode (in case React reuses instance)
  useEffect(() => {
    botTokenRef.current++;
    aidTokenRef.current++;
    reviewTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    setIsReviewing(false);
    setStatus('setup');
    setFen(START_FEN);
    setHistory([]);
    setViewPly(0);
    setResultText('');
    setPgnResult('*');
    setHasQuickReview(false);
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);
    setDrawOfferedBy(null);
    setDrawNotice(null);
    setLiveAids({ ...DEFAULT_LIVE_AIDS });
    evalFeedbackCacheRef.current.clear();
  }, [mode]);

  // Acquire shared Stockfish only when active and needed (Bot mode, Engine aid enabled, or Quick Analysis)
  useEffect(() => {
    if (!needStockfish) {
      botTokenRef.current++;
      aidTokenRef.current++;
      if (!isActive) {
        reviewTokenRef.current++;
        setIsReviewing(false);
      }
      botThinkingRef.current = false;
      setIsBotThinking(false);
      setEngineReady(false);
      stockfishService.release(sfOwnerId);
      return;
    }

    let cancelled = false;
    setEngineError(null);
    const alreadyOwnedAndReady =
      stockfishService.isOwner(sfOwnerId) && stockfishService.isReady();
    if (!alreadyOwnedAndReady) {
      setEngineReady(false);
    }

    const callbacks = {
      onStatus: (st: 'idle' | 'loading' | 'ready' | 'searching' | 'error', msg?: string) => {
        if (cancelled) return;
        if (st === 'ready' || st === 'searching') {
          setEngineReady(true);
          setEngineError(null);
        } else if (st === 'error') {
          setEngineError(msg || 'Stockfish failed to load.');
          setEngineReady(false);
        }
      },
      onUpdate: (payload: { lines: EngineLine[]; depth: number }) => {
        if (cancelled || botThinkingRef.current || reviewTokenRef.current === -1) return;
        const aids = liveAidsRef.current;
        if (!aids.engine && !aids.evalBar && !aids.suggestionArrows) return;
        const nextLines = payload.lines.slice(0, 3);
        if (aids.engine) {
          setEngineLines(nextLines);
          setEngineDepth(payload.depth || nextLines[0]?.depth || 0);
        }
        const top = nextLines[0];
        if (!top) return;
        if (aids.evalBar || aids.engine) {
          setEvalState({ scoreCp: top.scoreCp, mateIn: top.mateIn });
        }
        if (aids.suggestionArrows && top.bestFrom && top.bestTo) {
          setSuggestionArrow({ from: top.bestFrom, to: top.bestTo });
        } else {
          setSuggestionArrow(null);
        }
      },
    };

    if (alreadyOwnedAndReady) {
      stockfishService.updateCallbacks(sfOwnerId, callbacks);
      setEngineReady(true);
    } else {
      stockfishService
        .acquire(sfOwnerId, callbacks, 'lite')
        .then(() => {
          if (!cancelled) setEngineReady(true);
        })
        .catch(() => {
          if (!cancelled) setEngineReady(false);
        });
    }

    return () => {
      cancelled = true;
      stockfishService.release(sfOwnerId);
      setEngineReady(false);
    };
  }, [needStockfish, isActive, sfOwnerId]);

  // Keep active move visible strictly inside the Moves container (never scroll the page viewport)
  useEffect(() => {
    const container = movesScrollRef.current;
    const btn = activeMoveBtnRef.current;
    if (!container || !btn) return;
    const cRect = container.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    if (bRect.top < cRect.top) {
      container.scrollTop -= cRect.top - bRect.top + 6;
    } else if (bRect.bottom > cRect.bottom) {
      container.scrollTop += bRect.bottom - cRect.bottom + 6;
    }
  }, [viewPly, history.length]);

  const clearEndSoundTimer = useCallback(() => {
    if (endSoundTimerRef.current !== null) {
      window.clearTimeout(endSoundTimerRef.current);
      endSoundTimerRef.current = null;
    }
    setEndingPending(false);
  }, []);

  useEffect(() => {
    return () => {
      if (endSoundTimerRef.current !== null) {
        window.clearTimeout(endSoundTimerRef.current);
      }
    };
  }, []);

  const endGame = useCallback(
    (label: string, result: string, sound: 'win' | 'lose' | 'draw' | 'end') => {
      clearEndSoundTimer();
      botTokenRef.current++;
      aidTokenRef.current++;
      botThinkingRef.current = false;
      setIsBotThinking(false);
      setMobileMovesOpen(false);
      setMobileOptionsOpen(false);
      stockfishService.stop(sfOwnerId);
      setStatus('ended');
      setResultText(label);
      setPgnResult(result);
      setDrawOfferedBy(null);
      setSuggestionArrow(null);
      setThreatArrow(null);
      setEngineLines([]);
      setEngineDepth(0);
      setHoveredLineIdx(null);

      // Persist completed game to local archive (once per game, if at least 1 move played)
      const finishedHistory = historyRef.current;
      if (
        !savedCurrentGameRef.current &&
        finishedHistory.length > 0 &&
        (result === '1-0' || result === '0-1' || result === '1/2-1/2') &&
        onGameFinished
      ) {
        savedCurrentGameRef.current = true;
        const wName =
          mode === 'bot' ? (humanSide === 'w' ? 'You' : `Bot (${botProfile.elo})`) : 'White';
        const bName =
          mode === 'bot' ? (humanSide === 'b' ? 'You' : `Bot (${botProfile.elo})`) : 'Black';
        const openingSlice = finishedHistory
          .slice(0, Math.min(finishedHistory.length, 16))
          .map((entry, idx) => ({ fen: entry.fenAfter, ply: idx + 1 }));
        const openingName = findOpeningForLine(openingSlice) ?? undefined;
        const pgn = buildPgn(finishedHistory, {
          Event: mode === 'bot' ? `Tactica vs Bot (${botProfile.elo})` : 'Tactica Local Game',
          White: wName,
          Black: bName,
          Result: result,
        });
        onGameFinished({
          mode,
          botElo: mode === 'bot' ? botProfile.elo : undefined,
          humanSide: mode === 'bot' ? humanSide : undefined,
          result,
          resultText: label,
          openingName,
          moveCount: finishedHistory.length,
          pgn,
        });
      }

      if (sound === 'win') soundEngine.playGameWin();
      else if (sound === 'lose') soundEngine.playGameLose();
      else if (sound === 'draw') soundEngine.playGameDraw();
      else soundEngine.playGameEnd();
    },
    [sfOwnerId, clearEndSoundTimer, onGameFinished, mode, humanSide, botProfile.elo]
  );

  // Accurate timestamp-delta chess clocks (paused cleanly while tab is hidden)
  useEffect(() => {
    if (!isActive || status !== 'playing' || isUntimed) return;
    // Start ticking once at least 1 move has been played (standard chess clock rule)
    if (history.length === 0) return;

    lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTickRef.current);
      lastTickRef.current = now;

      const currentTurn = (() => {
        try {
          return new Chess(fenRef.current).turn() as Side;
        } catch {
          return 'w' as Side;
        }
      })();

      if (currentTurn === 'w') {
        setWhiteTimeMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next <= 10_000 && !lowTimeWarnedRef.current.w && prev > 10_000) {
            lowTimeWarnedRef.current.w = true;
            soundEngine.playTenSeconds();
          }
          if (next === 0 && statusRef.current === 'playing') {
            queueMicrotask(() => {
              const winnerSound =
                mode === 'bot' ? (humanSide === 'b' ? 'win' : 'lose') : 'end';
              endGame('Black wins on time', '0-1', winnerSound);
            });
          }
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          const next = Math.max(0, prev - delta);
          if (next <= 10_000 && !lowTimeWarnedRef.current.b && prev > 10_000) {
            lowTimeWarnedRef.current.b = true;
            soundEngine.playTenSeconds();
          }
          if (next === 0 && statusRef.current === 'playing') {
            queueMicrotask(() => {
              const winnerSound =
                mode === 'bot' ? (humanSide === 'w' ? 'win' : 'lose') : 'end';
              endGame('White wins on time', '1-0', winnerSound);
            });
          }
          return next;
        });
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [isActive, status, isUntimed, history.length, mode, humanSide, endGame]);

  // Apply a validated move & check for terminal game states
  const commitMove = useCallback(
    (from: string, to: string, promotion: PromotionPiece | undefined, isBotMove = false) => {
      if (statusRef.current !== 'playing') return false;
      const curFen = fenRef.current;
      let chess: Chess;
      try {
        chess = new Chess(curFen);
      } catch {
        return false;
      }

      const moverSide = chess.turn() as Side;
      let applied;
      try {
        applied = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!applied) return false;

      const nextFen = chess.fen();
      const promo = applied.promotion as PromotionPiece | undefined;
      const moveObj: PuzzleMove = {
        uci: applied.from + applied.to + (promo ?? ''),
        from: applied.from,
        to: applied.to,
        promotion: promo,
        san: applied.san,
      };

      const entry: GameHistoryEntry = {
        move: moveObj,
        fenBefore: curFen,
        fenAfter: nextFen,
        moverSide,
      };

      const nextHistory = [...historyRef.current, entry];
      setHistory(nextHistory);
      setFen(nextFen);
      setViewPly(nextHistory.length);
      setDrawOfferedBy(null);
      setDrawNotice(null);
      setSuggestionArrow(null);
      setThreatArrow(null);
      setEngineLines([]);
      setEngineDepth(0);
      setHoveredLineIdx(null);

      // Apply increment to the player who just moved (only after move 1 starts the clock)
      if (!isUntimed && selectedTimeControl.incrementSeconds > 0 && nextHistory.length > 1) {
        const incMs = selectedTimeControl.incrementSeconds * 1000;
        if (moverSide === 'w') setWhiteTimeMs((t) => t + incMs);
        else setBlackTimeMs((t) => t + incMs);
      }

      // Play authentic move sound immediately so impact registers before any end-of-game fanfare
      if (chess.inCheck()) soundEngine.playCheck();
      else if (promo) soundEngine.playPromote();
      else if (applied.san.startsWith('O-O')) soundEngine.playCastle();
      else if (applied.captured) soundEngine.playCapture();
      else if (isBotMove) soundEngine.playMoveOpponent();
      else soundEngine.playMove();

      // Check end of game -> wait 400ms before playing win/lose/draw fanfare & showing summary
      const scheduleDelayedEnd = (
        label: string,
        result: string,
        sound: 'win' | 'lose' | 'draw' | 'end'
      ) => {
        clearEndSoundTimer();
        setEndingPending(true);
        botTokenRef.current++;
        aidTokenRef.current++;
        botThinkingRef.current = false;
        setIsBotThinking(false);
        stockfishService.stop(sfOwnerId);
        endSoundTimerRef.current = window.setTimeout(() => {
          endSoundTimerRef.current = null;
          setEndingPending(false);
          endGame(label, result, sound);
        }, 400);
      };

      if (chess.isCheckmate()) {
        clearPremoves();
        const whiteWon = moverSide === 'w';
        const sound =
          mode === 'bot' ? (moverSide === humanSide ? 'win' : 'lose') : 'win';
        scheduleDelayedEnd(
          `${whiteWon ? 'White' : 'Black'} wins by checkmate`,
          whiteWon ? '1-0' : '0-1',
          sound
        );
        return true;
      }
      if (chess.isStalemate()) {
        clearPremoves();
        scheduleDelayedEnd('Draw by stalemate', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isThreefoldRepetition()) {
        clearPremoves();
        scheduleDelayedEnd('Draw by repetition', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isInsufficientMaterial()) {
        clearPremoves();
        scheduleDelayedEnd('Draw by insufficient material', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isDraw()) {
        clearPremoves();
        scheduleDelayedEnd('Draw by fifty-move rule', '1/2-1/2', 'draw');
        return true;
      }

      // Local mode auto-flip
      if (mode === 'local' && autoFlipLocal) {
        setOrientation(chess.turn() as Side);
      }

      return true;
    },
    [
      isUntimed,
      selectedTimeControl.incrementSeconds,
      mode,
      humanSide,
      autoFlipLocal,
      endGame,
      clearEndSoundTimer,
      clearPremoves,
      sfOwnerId,
    ]
  );

  // Execute head of premove queue automatically when the player's turn arrives in Bot games
  useEffect(() => {
    if (mode !== 'bot' || !premovesEnabled || status !== 'playing' || endingPending) return;
    if (viewPly !== history.length) return;
    const queue = premoveQueueRef.current;
    const owner = premoveOwnerRef.current;
    if (queue.length === 0 || !owner || activeTurn !== owner) return;

    const [head, ...rest] = queue;
    const timer = window.setTimeout(() => {
      if (statusRef.current !== 'playing') return;
      const legal = resolveLegalPremove(fenRef.current, head, autoQueen);
      if (!legal) {
        // Head premove became illegal/blocked -> abort remaining chain safely
        clearPremoves();
        return;
      }
      premoveQueueRef.current = rest;
      setPremoveQueue(rest);
      if (rest.length === 0) {
        premoveOwnerRef.current = null;
        setPremoveOwner(null);
      }
      const ok = commitMove(legal.from, legal.to, legal.promotion, false);
      if (!ok) {
        clearPremoves();
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [
    mode,
    premovesEnabled,
    status,
    endingPending,
    viewPly,
    history.length,
    activeTurn,
    fen,
    autoQueen,
    commitMove,
    clearPremoves,
  ]);

  // Trigger Bot move whenever it's the bot's turn in Bot mode
  useEffect(() => {
    if (!isActive || mode !== 'bot' || status !== 'playing') return;
    if (!engineReady) return;
    if (activeTurn === humanSide) return;

    const token = ++botTokenRef.current;
    aidTokenRef.current++; // Pause any live aid search
    botThinkingRef.current = true;
    setIsBotThinking(true);
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);

    const startTime = Date.now();
    const minDelay = botProfile.thinkDelayMinMs;
    const maxDelay = botProfile.thinkDelayMaxMs;
    const desiredDelay = minDelay + Math.random() * Math.max(0, maxDelay - minDelay);
    const fenToPlay = fen;

    stockfishService.findBotMove(sfOwnerId, fenToPlay, botProfile).then((result) => {
      if (botTokenRef.current !== token || statusRef.current !== 'playing') return;
      const elapsed = Date.now() - startTime;
      const waitMs = Math.max(0, desiredDelay - elapsed);
      window.setTimeout(() => {
        if (botTokenRef.current !== token || statusRef.current !== 'playing') return;
        botThinkingRef.current = false;
        setIsBotThinking(false);
        if (result) {
          commitMove(result.from, result.to, result.promotion, true);
        }
      }, waitMs);
    });
  }, [isActive, mode, status, engineReady, activeTurn, humanSide, fen, botProfile, sfOwnerId, commitMove]);

  // Run Live Engine Aids independently (Chess.com style: each aid runs without toggling others)
  useEffect(() => {
    if (!isActive || status !== 'playing' || !anyLiveAidActive || !engineReady) {
      if (!anyLiveAidActive) {
        setSuggestionArrow(null);
        setThreatArrow(null);
        setEngineLines([]);
        setEngineDepth(0);
        setHoveredLineIdx(null);
      }
      return;
    }
    if (isBotThinking || (mode === 'bot' && activeTurn !== humanSide)) {
      return;
    }

    const token = ++aidTokenRef.current;
    let cancelled = false;

    const runAids = async () => {
      // 1. Live Move Feedback for the most recent move
      const latestIdx = historyRef.current.length - 1;
      if (liveAids.moveFeedback && latestIdx >= 0) {
        const entry = historyRef.current[latestIdx];
        if (!entry.classification) {
          let beforeEval = evalFeedbackCacheRef.current.get(entry.fenBefore) ?? null;
          if (!beforeEval) {
            beforeEval = await stockfishService.evaluateSinglePosition(sfOwnerId, entry.fenBefore, 9, 2);
            if (cancelled || aidTokenRef.current !== token || botThinkingRef.current) return;
            if (beforeEval) evalFeedbackCacheRef.current.set(entry.fenBefore, beforeEval);
          }
          let afterEval = evalFeedbackCacheRef.current.get(entry.fenAfter) ?? null;
          if (!afterEval) {
            afterEval = await stockfishService.evaluateSinglePosition(sfOwnerId, entry.fenAfter, 9, 2);
            if (cancelled || aidTokenRef.current !== token || botThinkingRef.current) return;
            if (afterEval) evalFeedbackCacheRef.current.set(entry.fenAfter, afterEval);
          }

          if (beforeEval && afterEval) {
            const prevCls = latestIdx > 0 ? historyRef.current[latestIdx - 1]?.classification : undefined;
            const res = classifyMoveEnhanced({
              fenBefore: entry.fenBefore,
              fenAfter: entry.fenAfter,
              ply: latestIdx + 1,
              scoreBeforeCp: beforeEval.scoreCp,
              mateBefore: beforeEval.mateIn,
              scoreAfterCp: afterEval.scoreCp,
              mateAfter: afterEval.mateIn,
              secondBestScoreCp: beforeEval.secondBestScoreCp,
              secondBestMateIn: beforeEval.secondBestMateIn,
              moverSide: entry.moverSide,
              playedUci: entry.move.uci,
              playedTo: entry.move.to,
              bestUci: beforeEval.bestMoveUci,
              prevOpponentClassification: prevCls,
              isStandardStart: true,
            });
            setHistory((prev) => {
              if (!prev[latestIdx]) return prev;
              const next = [...prev];
              next[latestIdx] = {
                ...next[latestIdx],
                classification: res.classification,
                accuracy: res.accuracy,
                openingName: res.openingName,
                bestMoveSan:
                  beforeEval?.bestMoveSan && beforeEval.bestMoveUci !== entry.move.uci
                    ? beforeEval.bestMoveSan
                    : undefined,
                scoreCp: afterEval?.scoreCp,
                mateIn: afterEval?.mateIn,
              };
              return next;
            });
            if (liveAids.evalBar || liveAids.engine) {
              setEvalState({ scoreCp: afterEval.scoreCp, mateIn: afterEval.mateIn });
            }
          }
        }
      }

      // 2. Threat arrow (opponent's strongest move if side-to-move passed)
      if (liveAids.threatArrows) {
        const threat = await stockfishService.findThreatMove(sfOwnerId, fenRef.current, 9);
        if (cancelled || aidTokenRef.current !== token || botThinkingRef.current) return;
        setThreatArrow(threat ? { from: threat.from, to: threat.to } : null);
      } else {
        setThreatArrow(null);
      }

      // 3. Live Analysis for Engine Lines (MultiPV 3), Eval Bar, and/or Suggestion Arrow (MultiPV 1)
      if (!liveAids.engine) {
        setEngineLines([]);
        setEngineDepth(0);
        setHoveredLineIdx(null);
      }
      if (!liveAids.suggestionArrows) {
        setSuggestionArrow(null);
      }
      if (liveAids.engine || liveAids.evalBar || liveAids.suggestionArrows) {
        const multiPv = liveAids.engine ? 3 : 1;
        stockfishService.analyzePosition(sfOwnerId, fenRef.current, AID_ANALYSIS_DEPTH, multiPv);
      } else if (!botThinkingRef.current) {
        stockfishService.stop(sfOwnerId);
      }
    };

    runAids();

    return () => {
      cancelled = true;
    };
  }, [
    isActive,
    status,
    fen,
    engineReady,
    isBotThinking,
    mode,
    activeTurn,
    humanSide,
    sfOwnerId,
    anyLiveAidActive,
    liveAids.engine,
    liveAids.evalBar,
    liveAids.threatArrows,
    liveAids.suggestionArrows,
    liveAids.moveFeedback,
  ]);

  // Independent Chess.com-style assist toggles (turning one aid on never forces another on)
  const toggleAid = (key: keyof LiveAidSettings) => {
    setLiveAids((prev) => {
      const nextVal = !prev[key];
      const next = { ...prev, [key]: nextVal };

      if (!nextVal) {
        if (key === 'engine') {
          setEngineLines([]);
          setEngineDepth(0);
          setHoveredLineIdx(null);
        } else if (key === 'suggestionArrows') {
          setSuggestionArrow(null);
        } else if (key === 'threatArrows') {
          setThreatArrow(null);
        }

        const stillNeedsLiveSearch = next.engine || next.evalBar || next.suggestionArrows;
        if (!stillNeedsLiveSearch && !botThinkingRef.current) {
          stockfishService.stop(sfOwnerId);
        }
      }

      return next;
    });
  };

  // Start a new game from setup
  const handleStartGame = () => {
    clearEndSoundTimer();
    savedCurrentGameRef.current = false;
    botTokenRef.current++;
    aidTokenRef.current++;
    reviewTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    setIsReviewing(false);
    setHasQuickReview(false);
    setGameOverDismissed(false);
    setMobileMovesOpen(false);
    setMobileOptionsOpen(false);
    evalFeedbackCacheRef.current.clear();

    const chosenSide: Side =
      mode === 'bot'
        ? colorChoice === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : colorChoice
        : 'w';

    setHumanSide(chosenSide);
    setOrientation(mode === 'bot' ? chosenSide : 'w');
    setFen(START_FEN);
    setHistory([]);
    setViewPly(0);
    setResultText('');
    setPgnResult('*');
    setDrawOfferedBy(null);
    setDrawNotice(null);
    setEvalState({ scoreCp: 0, mateIn: null });
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);
    setWhiteTimeMs(selectedTimeControl.baseSeconds * 1000);
    setBlackTimeMs(selectedTimeControl.baseSeconds * 1000);
    lowTimeWarnedRef.current = { w: false, b: false };
    clearPremoves();
    setStatus('playing');
    soundEngine.playGameStart();
  };

  const handleNewGame = () => {
    clearEndSoundTimer();
    clearPremoves();
    botTokenRef.current++;
    aidTokenRef.current++;
    reviewTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    setIsReviewing(false);
    setMobileMovesOpen(false);
    setMobileOptionsOpen(false);
    stockfishService.stop(sfOwnerId);
    setStatus('setup');
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);
  };

  const handleTakeback = () => {
    if (status !== 'playing' || history.length === 0) return;
    clearPremoves();
    botTokenRef.current++;
    aidTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    stockfishService.stop(sfOwnerId);

    // In Bot mode, take back both bot's reply and human's move when it's human's turn
    let removeCount = 1;
    if (mode === 'bot' && activeTurn === humanSide && history.length >= 2) {
      removeCount = 2;
    }
    const nextHistory = history.slice(0, Math.max(0, history.length - removeCount));
    const nextFen = nextHistory.length > 0 ? nextHistory[nextHistory.length - 1].fenAfter : START_FEN;
    setHistory(nextHistory);
    setFen(nextFen);
    setViewPly(nextHistory.length);
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);
    setDrawOfferedBy(null);
    if (mode === 'local' && autoFlipLocal) {
      try {
        setOrientation(new Chess(nextFen).turn() as Side);
      } catch {
        // ignore
      }
    }
  };

  const handleResign = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    const loser: Side = mode === 'bot' ? humanSide : activeTurn;
    const winner = loser === 'w' ? 'Black' : 'White';
    endGame(
      `${winner} wins by resignation`,
      loser === 'w' ? '0-1' : '1-0',
      mode === 'bot' ? 'lose' : 'end'
    );
  }, [mode, humanSide, activeTurn, endGame]);

  const resignConfirm = useConfirmAction(handleResign, 3000);

  const handleDrawAction = () => {
    if (status !== 'playing') return;
    if (mode === 'bot') {
      // Bot accepts draw only if roughly equal or worse after 16+ plies
      const sign = humanSide === 'w' ? -1 : 1;
      const botScore = evalState.scoreCp * sign;
      if (history.length >= 16 && botScore <= 40) {
        endGame('Draw by agreement', '1/2-1/2', 'draw');
      } else {
        soundEngine.playDecline();
        setDrawNotice(`Bot (${botProfile.elo}) declined the draw.`);
        window.setTimeout(() => setDrawNotice(null), 2600);
      }
      return;
    }
    if (drawOfferedBy && drawOfferedBy !== activeTurn) {
      endGame('Draw by agreement', '1/2-1/2', 'draw');
    } else {
      soundEngine.playDrawOffer();
      setDrawOfferedBy(activeTurn);
    }
  };

  const handleCancelQuickAnalysis = useCallback(() => {
    reviewTokenRef.current++;
    stockfishService.stop(sfOwnerId);
    setIsReviewing(false);
  }, [sfOwnerId]);

  // One-click Quick Analysis at end of game
  const handleQuickAnalysis = useCallback(async () => {
    const snapshot = historyRef.current;
    if (snapshot.length === 0 || isReviewing) return;

    const token = ++reviewTokenRef.current;
    setEngineError(null);
    setIsReviewing(true);
    setHasQuickReview(false);
    setReviewProgress({ done: 0, total: snapshot.length + 1 });

    // Ensure shared Stockfish service is ready and owned by this workspace
    try {
      await stockfishService.acquire(
        sfOwnerId,
        {
          onStatus: (st, msg) => {
            if (st === 'ready' || st === 'searching') {
              setEngineReady(true);
              setEngineError(null);
            } else if (st === 'error') {
              setEngineError(msg || 'Stockfish failed to load.');
              setEngineReady(false);
            }
          },
        },
        'lite'
      );
      setEngineReady(true);
    } catch {
      if (reviewTokenRef.current === token) {
        setEngineError('Stockfish failed to initialize. Please try again.');
        setIsReviewing(false);
      }
      return;
    }

    if (reviewTokenRef.current !== token) {
      return;
    }

    // 1. Evaluate start FEN
    let prevEval = await stockfishService.evaluateSinglePosition(
      sfOwnerId,
      START_FEN,
      REVIEW_DEPTH,
      2
    );
    if (reviewTokenRef.current !== token) return;
    if (!prevEval) {
      setEngineError('Engine analysis was interrupted. Please try again.');
      setIsReviewing(false);
      return;
    }
    setReviewProgress({ done: 1, total: snapshot.length + 1 });

    const updated = [...snapshot];
    let prevCls: MoveClassification | undefined;

    for (let i = 0; i < updated.length; i++) {
      if (reviewTokenRef.current !== token) return;
      const entry = updated[i];
      const nextEval = await stockfishService.evaluateSinglePosition(
        sfOwnerId,
        entry.fenAfter,
        REVIEW_DEPTH,
        2
      );
      if (reviewTokenRef.current !== token) return;
      if (!nextEval) {
        setEngineError('Engine analysis was interrupted. Please try again.');
        setIsReviewing(false);
        return;
      }

      const res = classifyMoveEnhanced({
        fenBefore: entry.fenBefore,
        fenAfter: entry.fenAfter,
        ply: i + 1,
        scoreBeforeCp: prevEval.scoreCp,
        mateBefore: prevEval.mateIn,
        scoreAfterCp: nextEval.scoreCp,
        mateAfter: nextEval.mateIn,
        secondBestScoreCp: prevEval.secondBestScoreCp,
        secondBestMateIn: prevEval.secondBestMateIn,
        moverSide: entry.moverSide,
        playedUci: entry.move.uci,
        playedTo: entry.move.to,
        bestUci: prevEval.bestMoveUci,
        prevOpponentClassification: prevCls,
        isStandardStart: true,
      });

      updated[i] = {
        ...entry,
        classification: res.classification,
        accuracy: res.accuracy,
        openingName: res.openingName,
        bestMoveSan:
          prevEval.bestMoveSan && prevEval.bestMoveUci !== entry.move.uci
            ? prevEval.bestMoveSan
            : undefined,
        scoreCp: nextEval.scoreCp,
        mateIn: nextEval.mateIn,
      };
      prevCls = res.classification;
      prevEval = nextEval;
      setHistory([...updated]);
      setReviewProgress({ done: i + 2, total: updated.length + 1 });
    }

    if (reviewTokenRef.current === token) {
      setIsReviewing(false);
      setHasQuickReview(true);
    }
  }, [isReviewing, sfOwnerId]);

  const handleOpenAnalysisTab = () => {
    const whiteName =
      mode === 'bot'
        ? humanSide === 'w'
          ? 'You'
          : `Bot (${botProfile.elo})`
        : 'White';
    const blackName =
      mode === 'bot'
        ? humanSide === 'b'
          ? 'You'
          : `Bot (${botProfile.elo})`
        : 'Black';
    const pgn = buildPgn(history, {
      Event: mode === 'bot' ? `Tactica vs Bot (${botProfile.elo})` : 'Tactica Local Game',
      White: whiteName,
      Black: blackName,
      Result: pgnResult,
    });
    onOpenInAnalysis(pgn);
  };

  // Board display state (supports scrubbing finished games & past moves)
  const displayedEntry = viewPly > 0 ? history[viewPly - 1] ?? null : null;
  const displayedFen = viewPly === 0 ? START_FEN : displayedEntry?.fenAfter ?? fen;
  const isViewingLive = viewPly === history.length;

  const { whiteLead } = useMemo(() => computeMaterialDiff(displayedFen), [displayedFen]);

  const whiteLabel =
    mode === 'bot'
      ? humanSide === 'w'
        ? 'You'
        : `Bot (${botProfile.elo})`
      : 'White';
  const blackLabel =
    mode === 'bot'
      ? humanSide === 'b'
        ? 'You'
        : `Bot (${botProfile.elo})`
      : 'Black';

  const currentOpeningName = useMemo(() => {
    if (viewPly <= 0 || history.length === 0) return null;
    const slice = history
      .slice(0, Math.min(viewPly, 16))
      .map((entry, idx) => ({ fen: entry.fenAfter, ply: idx + 1 }));
    return findOpeningForLine(slice);
  }, [history, viewPly]);

  const engineArrows = useMemo<BoardArrowOverlay[]>(() => {
    if (status !== 'playing' || !isViewingLive) return [];
    const arrows: BoardArrowOverlay[] = [];
    if (liveAids.threatArrows && threatArrow) {
      arrows.push({ from: threatArrow.from, to: threatArrow.to, color: 'rose', opacity: 0.84 });
    }
    const showTopArrow = liveAids.suggestionArrows && suggestionArrow;
    if (showTopArrow) {
      arrows.push({
        from: suggestionArrow.from,
        to: suggestionArrow.to,
        color: 'emerald',
        opacity: hoveredLineIdx !== null && hoveredLineIdx > 0 ? 0.42 : 0.86,
      });
    }
    if (liveAids.engine && hoveredLineIdx !== null && engineLines[hoveredLineIdx]) {
      const hovered = engineLines[hoveredLineIdx];
      if (hovered.bestFrom && hovered.bestTo && (hoveredLineIdx > 0 || !showTopArrow)) {
        arrows.push({
          from: hovered.bestFrom,
          to: hovered.bestTo,
          color: hoveredLineIdx === 0 ? 'emerald' : hoveredLineIdx === 1 ? 'sky' : 'amber',
          opacity: 0.88,
        });
      }
    }
    return arrows;
  }, [status, isViewingLive, liveAids, threatArrow, suggestionArrow, hoveredLineIdx, engineLines]);

  const activeBadge = useMemo(() => {
    if (!displayedEntry?.classification) return null;
    const showDuringPlay = status === 'playing' && liveAids.moveFeedback;
    const showAfterEnd = status === 'ended' && (hasQuickReview || Boolean(displayedEntry.classification));
    if (!showDuringPlay && !showAfterEnd) return null;
    return {
      square: displayedEntry.move.to,
      classification: displayedEntry.classification,
    };
  }, [displayedEntry, status, liveAids.moveFeedback, hasQuickReview]);

  const reviewSummary = useMemo(
    () => (hasQuickReview ? summarizeHistory(history) : null),
    [hasQuickReview, history]
  );

  const showEvalBar = status === 'playing' && liveAids.evalBar;

  // Report live EvalBar visibility to App for cross-tab slide animations
  useEffect(() => {
    onEvalBarStateChange?.(showEvalBar);
  }, [showEvalBar, onEvalBarStateChange]);

  // Reset mobile overlays when starting or leaving a game
  useEffect(() => {
    if (status !== 'ended') setGameOverDismissed(false);
    if (status !== 'playing') setMobileOptionsOpen(false);
  }, [status]);

  const displayedEval =
    displayedEntry?.scoreCp !== undefined
      ? { scoreCp: displayedEntry.scoreCp, mateIn: displayedEntry.mateIn ?? null }
      : evalState;

  const canInteractBoard =
    status === 'playing' &&
    !endingPending &&
    isViewingLive &&
    (mode === 'local' || (activeTurn === humanSide && !isBotThinking && engineReady));

  const renderMobilePlayerBar = (side: Side) => {
    const label = side === 'w' ? whiteLabel : blackLabel;
    const timeMs = side === 'w' ? whiteTimeMs : blackTimeMs;
    const isActiveTurn = status === 'playing' && activeTurn === side;
    const isLow = !isUntimed && timeMs <= 20_000 && status === 'playing';
    const lead = side === 'w' ? whiteLead : -whiteLead;
    return (
      <div
        className={`w-full flex items-center justify-between gap-2 px-2 h-9 rounded-xl border transition-colors ${
          isActiveTurn
            ? 'bg-white dark:bg-[#161B22] border-[#2F6F4E]/45 dark:border-emerald-500/45'
            : 'bg-transparent border-transparent'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-3.5 h-3.5 rounded-[3px] border shrink-0 ${
              side === 'w' ? 'bg-white border-slate-400' : 'bg-[#1E242B] border-slate-600'
            }`}
          />
          <span className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7] truncate">
            {label}
          </span>
          {lead > 0 && (
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#8B949E] shrink-0">
              +{lead}
            </span>
          )}
          {mode === 'bot' && side !== humanSide && isBotThinking && status === 'playing' && (
            <Loader2 className="w-3 h-3 animate-spin text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
          )}
        </div>
        {!isUntimed && (
          <span
            className={`font-mono text-sm font-semibold tabular-nums px-2 py-0.5 rounded shrink-0 ${
              isLow
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : isActiveTurn
                ? 'bg-[#111827] text-white dark:bg-[#F0F3F7] dark:text-[#0E1116]'
                : 'text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            {formatClockMs(timeMs)}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,656px)_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left Column: Mobile player bars + Centered animated BoardStage + Mobile action bar */}
      <div className="w-full min-w-0 flex flex-col items-center">
        {status !== 'setup' && (
          <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mb-1.5 space-y-1">
            {status === 'playing' && liveAids.engine && (() => {
              const top = engineLines[0] ?? null;
              const scoreStr = top ? formatEvalScore(top.scoreCp, top.mateIn) : '—';
              const whiteLead = top
                ? top.mateIn !== null
                  ? top.mateIn >= 0 && top.scoreCp >= 0
                  : top.scoreCp >= 0
                : true;
              const pvText = engineError
                ? engineError
                : endingPending
                ? 'Game finished'
                : !engineReady
                ? 'Loading engine...'
                : isBotThinking
                ? 'Waiting for bot move...'
                : top && top.pvSan.length > 0
                ? formatPvWithNumbers(fen, top.pvSan, 5)
                : 'Calculating...';
              const canPlayTop = Boolean(canInteractBoard && top && top.pvUci.length > 0);
              return (
                <button
                  type="button"
                  disabled={!canPlayTop}
                  onClick={() => {
                    if (!canPlayTop || !top) return;
                    const uci = top.pvUci[0];
                    if (!uci || uci.length < 4) return;
                    const promo = uci.length >= 5 ? (uci[4] as PromotionPiece) : undefined;
                    commitMove(uci.slice(0, 2), uci.slice(2, 4), promo, false);
                  }}
                  className="w-full h-8 px-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#242B35] flex items-center gap-2 text-left disabled:cursor-default cursor-pointer"
                >
                  <span
                    className={`min-w-[44px] px-1.5 text-center py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                      whiteLead
                        ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                        : 'bg-[#2A2D32] text-[#F3F4F1] dark:bg-[#0D1117] dark:text-[#E6EDF3]'
                    }`}
                  >
                    {scoreStr}
                  </span>
                  <span className="flex-1 min-w-0 text-[11px] font-mono text-[#374151] dark:text-[#C9D1D9] truncate">
                    {pvText}
                  </span>
                  {engineDepth > 0 && !isBotThinking && !endingPending && (
                    <span className="text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
                      d{engineDepth}
                    </span>
                  )}
                </button>
              );
            })()}
            {renderMobilePlayerBar(orientation === 'w' ? 'b' : 'w')}
            {drawOfferedBy && status === 'playing' && (
              <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/12 border border-amber-500/35 flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[#374151] dark:text-[#E6EDF3]">
                  {drawOfferedBy === 'w' ? 'White' : 'Black'} offered a draw
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => endGame('Draw by agreement', '1/2-1/2', 'draw')}
                    className="h-7 px-2.5 rounded-lg bg-[#2F6F4E] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawOfferedBy(null)}
                    className="h-7 px-2 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] text-[11px] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <BoardStage
          showEvalBar={showEvalBar}
          isActive={isActive}
          transitionHint={evalBarTransitionHint}
          transitionSeq={evalBarTransitionSeq}
          evalBar={
            <EvalBar
              scoreCp={displayedEval.scoreCp}
              mateIn={displayedEval.mateIn}
              orientation={orientation}
            />
          }
        >
          <ChessBoard
            fen={displayedFen}
            puzzleKey={`${mode}-${status}`}
            orientation={orientation}
            boardStyle={boardStyle}
            confirmPromotion={confirmPromotion}
            autoQueen={autoQueen}
            interactive={canInteractBoard}
            freePlay={mode === 'local'}
            playerSide={mode === 'bot' ? humanSide : activeTurn}
            premoveSide={mode === 'bot' ? activePremoveSide : null}
            premoveQueue={mode === 'bot' ? premoveQueue : undefined}
            onPremoveQueue={mode === 'bot' ? handleQueuePremove : undefined}
            onPremoveClear={mode === 'bot' ? clearPremoves : undefined}
            lastMove={
              displayedEntry
                ? { from: displayedEntry.move.from, to: displayedEntry.move.to }
                : null
            }
            engineArrows={engineArrows}
            moveBadge={activeBadge}
            onMoveAttempt={(from, to, promo) => {
              if (!canInteractBoard) return;
              commitMove(from, to, promo, false);
            }}
          />
        </BoardStage>

        {mode === 'bot' && status === 'playing' && premoveQueue.length > 0 && (
          <div className="w-full max-w-[min(100%,calc(100dvh-210px))] lg:max-w-[656px] mx-auto mt-1.5">
            <PremoveQueueBanner queue={premoveQueue} onClear={clearPremoves} />
          </div>
        )}

        {status !== 'setup' && (
          <div className="lg:hidden w-full max-w-[min(100%,calc(100dvh-210px))] mx-auto mt-1.5 space-y-1.5">
            {renderMobilePlayerBar(orientation)}

            {/* Mobile Action Bar: active controls during play, Rematch/Analyze/Settings/Summary after game ends */}
            {status === 'ended' ? (
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="h-11 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-[11px] font-semibold inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="leading-none">Rematch</span>
                </button>
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={handleOpenAnalysisTab}
                  className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[11px] font-medium text-[#111827] dark:text-[#F0F3F7] inline-flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="leading-none">Analyze</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewGame}
                  className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[11px] font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="leading-none">Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGameOverDismissed(false)}
                  className="h-11 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[11px] font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  {isReviewing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
                  )}
                  <span className="leading-none">{isReviewing ? 'Analyzing' : 'Summary'}</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-6 gap-1">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[10px] font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="leading-none">Flip</span>
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing' || history.length === 0 || endingPending}
                  onClick={handleTakeback}
                  className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[10px] font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="leading-none">Undo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOptionsOpen(false);
                    setMobileMovesOpen((v) => !v);
                  }}
                  aria-expanded={mobileMovesOpen}
                  className={`h-10 rounded-xl border text-[10px] font-medium inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    mobileMovesOpen
                      ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                      : 'border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#C9D1D9]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="leading-none">Moves</span>
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing' || endingPending}
                  onClick={handleDrawAction}
                  className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[10px] font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  <span className="leading-none">Draw</span>
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing' || endingPending}
                  onClick={resignConfirm.trigger}
                  onBlur={resignConfirm.disarm}
                  className={`h-10 rounded-xl border text-[10px] font-medium inline-flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 cursor-pointer transition-colors ${
                    resignConfirm.armed
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span className="leading-none">{resignConfirm.armed ? 'Confirm?' : 'Resign'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMovesOpen(false);
                    setMobileOptionsOpen((v) => !v);
                  }}
                  aria-expanded={mobileOptionsOpen}
                  className={`h-10 rounded-xl border text-[10px] font-medium inline-flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                    mobileOptionsOpen
                      ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                      : 'border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[#374151] dark:text-[#C9D1D9]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="leading-none">Aids</span>
                </button>
              </div>
            )}

            {currentOpeningName && (
              <p className="text-[11px] text-center text-[#525866] dark:text-[#8B949E] truncate px-2">
                {currentOpeningName}
              </p>
            )}
          </div>
        )}

        {/* Mobile Slide-Up Move List Sheet */}
        {status === 'playing' && mobileMovesOpen && (
          <div className="lg:hidden fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 animate-sheet-up">
            <div className="rounded-2xl bg-white/98 dark:bg-[#161B22]/98 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A323E] shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)] p-3.5 space-y-2.5">
              <div className="w-10 h-1 rounded-full bg-[#D8DCE3] dark:bg-[#30363D] mx-auto -mt-1" />
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#ECEEEB] dark:border-[#242B35]">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                    Moves
                  </div>
                  <div className="text-[11px] text-[#525866] dark:text-[#8B949E] truncate">
                    {currentOpeningName ?? (history.length > 0 ? `${history.length} plies` : 'Starting position')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMovesOpen(false)}
                  aria-label="Close move list"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#6B7280] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-[180px] overflow-y-auto pr-1 overscroll-contain">
                {history.length === 0 ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-6 text-center">
                    No moves yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-[28px_1fr_1fr] gap-y-0.5 text-xs font-mono tabular-nums">
                    {Array.from({ length: Math.ceil(history.length / 2) }).map((_, pairIdx) => {
                      const wIdx = pairIdx * 2;
                      const bIdx = wIdx + 1;
                      const wEntry = history[wIdx];
                      const bEntry = history[bIdx];
                      return (
                        <React.Fragment key={pairIdx}>
                          <span className="text-[#8A92A0] dark:text-[#6E7681] py-1">
                            {pairIdx + 1}.
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewPly(wIdx + 1)}
                            className={`text-left px-2 py-1 rounded cursor-pointer ${
                              viewPly === wIdx + 1
                                ? 'bg-[#2F6F4E] text-white font-semibold'
                                : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                            }`}
                          >
                            {wEntry.move.san}
                          </button>
                          {bEntry ? (
                            <button
                              type="button"
                              onClick={() => setViewPly(bIdx + 1)}
                              className={`text-left px-2 py-1 rounded cursor-pointer ${
                                viewPly === bIdx + 1
                                  ? 'bg-[#2F6F4E] text-white font-semibold'
                                  : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                              }`}
                            >
                              {bEntry.move.san}
                            </button>
                          ) : (
                            <span />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-[#ECEEEB] dark:border-[#242B35]">
                <button
                  type="button"
                  onClick={() => setViewPly(0)}
                  disabled={viewPly <= 0}
                  aria-label="Start"
                  className="h-9 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                  disabled={viewPly <= 0}
                  aria-label="Previous"
                  className="h-9 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.min(history.length, p + 1))}
                  disabled={viewPly >= history.length}
                  aria-label="Next"
                  className="h-9 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly(history.length)}
                  disabled={viewPly >= history.length}
                  aria-label="Latest"
                  className="h-9 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Floating Engine Aids / Options Sheet */}
        {status === 'playing' && mobileOptionsOpen && (
          <div className="lg:hidden fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 animate-sheet-up">
            <div className="rounded-2xl bg-white/98 dark:bg-[#161B22]/98 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A323E] shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#ECEEEB] dark:border-[#242B35]">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                  <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
                  <span>Options &amp; Engine Aids</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOptionsOpen(false)}
                  aria-label="Close options"
                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {mode === 'local' && (
                <div className="pb-1 border-b border-[#ECEEEB] dark:border-[#242B35]">
                  <ToggleSwitch
                    compact
                    label="Auto-flip"
                    checked={autoFlipLocal}
                    onChange={() => setAutoFlipLocal((v) => !v)}
                  />
                </div>
              )}
              <div className="divide-y divide-[#ECEEEB]/70 dark:divide-[#242B35]/70">
                {LIVE_AID_ITEMS.map((item) => (
                  <ToggleSwitch
                    key={item.key}
                    compact
                    label={item.label}
                    checked={liveAids[item.key]}
                    onChange={() => toggleAid(item.key)}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileOptionsOpen(false);
                  handleNewGame();
                }}
                className="w-full h-9 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] text-xs font-medium text-[#525866] dark:text-[#C9D1D9] cursor-pointer"
              >
                New Game Settings
              </button>
            </div>
          </div>
        )}

        {/* Mobile Floating Game Over Pop-up */}
        {status === 'ended' && !gameOverDismissed && (
          <div className="lg:hidden fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 animate-sheet-up">
            <div className="max-h-[82dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white/98 dark:bg-[#161B22]/98 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A323E] shadow-[0_16px_44px_-12px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.75)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                    Game Over · {pgnResult}
                  </div>
                  <div className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                    {resultText}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGameOverDismissed(true)}
                  aria-label="Inspect board"
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#6B7280] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isReviewing ? (
                <div className="space-y-1.5 rounded-xl bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#242B35] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                      Analyzing {reviewProgress.done}/{reviewProgress.total}...
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelQuickAnalysis}
                      className="inline-flex items-center gap-0.5 text-[11px] text-[#6B7280] hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Cancel
                    </button>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#242B35] overflow-hidden">
                    <div
                      className="h-full bg-[#2F6F4E] dark:bg-emerald-400 transition-[width] duration-150"
                      style={{
                        width: `${
                          reviewProgress.total > 0
                            ? Math.round((reviewProgress.done / reviewProgress.total) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              ) : hasQuickReview && reviewSummary ? (
                <ReviewSummaryCard
                  summary={reviewSummary}
                  whiteLabel={whiteLabel}
                  blackLabel={blackLabel}
                  compact={true}
                />
              ) : engineError ? (
                <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/8 border border-rose-500/20 rounded-xl px-3 py-2">
                  {engineError}
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="h-10 rounded-xl bg-[#2F6F4E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Play Again
                </button>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleOpenAnalysisTab}
                    className="h-10 rounded-xl border border-[#D8DCE3] dark:border-[#2D3643] text-[#111827] dark:text-[#F0F3F7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Analyze
                  </button>
                )}
              </div>

              {history.length > 0 && !isReviewing && (
                <button
                  type="button"
                  onClick={handleQuickAnalysis}
                  className="w-full h-10 rounded-xl border border-[#E4E7EC] dark:border-[#2A323E] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
                  {hasQuickReview ? 'Re-analyze Game' : 'Quick Analysis'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Setup (both viewports) / Active Play & Summary (desktop only) */}
      <aside
        className={`w-full max-w-[656px] lg:max-w-none mx-auto bg-white dark:bg-[#161B22] rounded-2xl border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_8px_24px_-14px_rgba(15,23,42,0.12)] dark:shadow-none overflow-hidden ${
          status !== 'setup' ? 'hidden lg:block' : ''
        }`}
      >
        {/* ==================== SETUP VIEW ==================== */}
        {status === 'setup' && (
          <PlaySetupPanel
            mode={mode}
            botLevel={botLevel}
            botProfile={botProfile}
            colorChoice={colorChoice}
            timeCategory={timeCategory}
            selectedTimeControl={selectedTimeControl}
            isCustomRapid={isCustomRapid}
            customMinutes={customMinutes}
            customIncrement={customIncrement}
            autoFlipLocal={autoFlipLocal}
            liveAids={liveAids}
            onSetBotLevel={setBotLevel}
            onSetColorChoice={setColorChoice}
            onSetTimeCategory={setTimeCategory}
            onSetSelectedTimeControl={setSelectedTimeControl}
            onSetIsCustomRapid={setIsCustomRapid}
            onSetCustomMinutes={setCustomMinutes}
            onSetCustomIncrement={setCustomIncrement}
            onToggleAutoFlip={() => setAutoFlipLocal((v) => !v)}
            onToggleAid={toggleAid}
            onStartGame={handleStartGame}
          />
        )}

        {/* ==================== ACTIVE PLAY & SUMMARY VIEWS ==================== */}
        {status !== 'setup' && (
          <div className="flex flex-col">
            {/* Players & Clocks */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] space-y-2">
              {(() => {
                const topSide: Side = orientation === 'w' ? 'b' : 'w';
                const bottomSide: Side = orientation;
                const renderRow = (side: Side) => {
                  const label = side === 'w' ? whiteLabel : blackLabel;
                  const timeMs = side === 'w' ? whiteTimeMs : blackTimeMs;
                  const isActiveTurn = status === 'playing' && activeTurn === side;
                  const isLow = !isUntimed && timeMs <= 20_000 && status === 'playing';
                  const lead = side === 'w' ? whiteLead : -whiteLead;
                  return (
                    <div
                      key={side}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
                        isActiveTurn
                          ? 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#2F6F4E]/45 dark:border-emerald-500/45'
                          : 'bg-transparent border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-3.5 h-3.5 rounded-[3px] border shrink-0 ${
                            side === 'w'
                              ? 'bg-white border-slate-400'
                              : 'bg-[#1E242B] border-slate-600'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7] truncate">
                          {label}
                        </span>
                        {lead > 0 && (
                          <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#8B949E] shrink-0">
                            +{lead}
                          </span>
                        )}
                      </div>
                      {!isUntimed && (
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums px-2 py-0.5 rounded shrink-0 ${
                            isLow
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : isActiveTurn
                              ? 'bg-[#111827] text-white dark:bg-[#F0F3F7] dark:text-[#0E1116]'
                              : 'text-[#525866] dark:text-[#8B949E]'
                          }`}
                        >
                          {formatClockMs(timeMs)}
                        </span>
                      )}
                    </div>
                  );
                };
                return (
                  <>
                    {renderRow(topSide)}
                    {renderRow(bottomSide)}
                  </>
                );
              })()}

              {/* Engine / Bot status line */}
              {mode === 'bot' && status === 'playing' && (
                <div className="px-2.5 text-[11px] text-[#6B7280] dark:text-[#8B949E] flex items-center gap-1.5 min-h-[18px]">
                  {engineError ? (
                    <span className="text-rose-600 dark:text-rose-400">{engineError}</span>
                  ) : !engineReady ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Loading Stockfish 19...</span>
                    </>
                  ) : isBotThinking ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                      <span>Bot ({botProfile.elo}) is thinking...</span>
                    </>
                  ) : (
                    <span>Your turn</span>
                  )}
                </div>
              )}

              {drawNotice && (
                <p className="px-2.5 text-[11px] text-amber-700 dark:text-amber-300">{drawNotice}</p>
              )}
              {drawOfferedBy && status === 'playing' && (
                <div className="mx-1 px-2.5 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#374151] dark:text-[#E6EDF3]">
                    {drawOfferedBy === 'w' ? 'White' : 'Black'} offered a draw
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => endGame('Draw by agreement', '1/2-1/2', 'draw')}
                      className="px-2 py-0.5 rounded bg-[#2F6F4E] text-white text-[11px] font-medium cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawOfferedBy(null)}
                      className="px-2 py-0.5 rounded border border-[#D8DCE3] dark:border-[#30363D] text-[11px] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* End-of-Game Summary & Quick Analysis */}
            {status === 'ended' && (
              <div className="px-4 py-3.5 border-b border-[#ECEEEB] dark:border-[#242B35] space-y-3 bg-[#FAFBFA] dark:bg-[#12161C]">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                      Game Over · {pgnResult}
                    </div>
                    <div className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                      {resultText}
                    </div>
                  </div>
                </div>

                {isReviewing ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                        Analyzing {reviewProgress.done}/{reviewProgress.total}...
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelQuickAnalysis}
                        className="inline-flex items-center gap-0.5 text-[11px] text-[#6B7280] hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#242B35] overflow-hidden">
                      <div
                        className="h-full bg-[#2F6F4E] dark:bg-emerald-400 transition-[width] duration-150"
                        style={{
                          width: `${
                            reviewProgress.total > 0
                              ? Math.round((reviewProgress.done / reviewProgress.total) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ) : hasQuickReview && reviewSummary ? (
                  <ReviewSummaryCard
                    summary={reviewSummary}
                    whiteLabel={whiteLabel}
                    blackLabel={blackLabel}
                    compact={true}
                  />
                ) : engineError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {engineError}
                  </p>
                ) : null}

                <div className="grid grid-cols-2 gap-1.5">
                  {history.length > 0 && !isReviewing && (
                    <button
                      type="button"
                      onClick={handleQuickAnalysis}
                      className="h-9 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275D41] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {hasQuickReview ? 'Re-analyze' : 'Quick Analysis'}
                    </button>
                  )}
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenAnalysisTab}
                      className="h-9 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#2D3643] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Analysis
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleStartGame}
                  className="w-full h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Play Again
                </button>
              </div>
            )}

            {/* Live Top 3 Engine Lines (when Engine aid is toggled on during play) */}
            {status === 'playing' && liveAids.engine && (
              <div className="px-4 py-2.5 border-b border-[#ECEEEB] dark:border-[#242B35] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#111827] dark:text-[#F0F3F7]">
                    <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                    <span>Stockfish 19</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E]">
                    {engineError
                      ? 'Error'
                      : endingPending
                      ? 'Game over'
                      : !engineReady
                      ? 'Loading...'
                      : isBotThinking
                      ? 'Paused (bot move)'
                      : engineDepth > 0
                      ? `Depth ${engineDepth}/${AID_ANALYSIS_DEPTH}`
                      : 'Analyzing...'}
                  </span>
                </div>

                <div className="space-y-1 min-h-[76px]">
                  {engineError ? (
                    <p className="text-xs text-rose-600 dark:text-rose-400 py-3 text-center">
                      {engineError}
                    </p>
                  ) : endingPending ? (
                    <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-4 text-center">
                      Game finished
                    </p>
                  ) : !engineReady || isBotThinking ? (
                    <div className="flex items-center justify-center gap-1.5 py-4 text-xs text-[#6B7280] dark:text-[#8B949E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                      <span>{!engineReady ? 'Loading engine...' : 'Waiting for bot move...'}</span>
                    </div>
                  ) : engineLines.length === 0 ? (
                    <div className="flex items-center justify-center gap-1.5 py-4 text-xs text-[#6B7280] dark:text-[#8B949E]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Calculating top 3 lines...</span>
                    </div>
                  ) : (
                    engineLines.slice(0, 3).map((line, idx) => {
                      const scoreStr = formatEvalScore(line.scoreCp, line.mateIn);
                      const whiteLead =
                        line.mateIn !== null
                          ? line.mateIn >= 0 && line.scoreCp >= 0
                          : line.scoreCp >= 0;
                      const pvText =
                        line.pvSan.length > 0
                          ? formatPvWithNumbers(fen, line.pvSan, 6)
                          : '';
                      const canClickLine = canInteractBoard && line.pvUci.length > 0;
                      return (
                        <button
                          key={line.multipv}
                          type="button"
                          disabled={!canClickLine}
                          onMouseEnter={() => setHoveredLineIdx(idx)}
                          onMouseLeave={() => setHoveredLineIdx(null)}
                          onClick={() => {
                            if (!canClickLine) return;
                            const uci = line.pvUci[0];
                            if (!uci || uci.length < 4) return;
                            const promo =
                              uci.length >= 5 ? (uci[4] as PromotionPiece) : undefined;
                            commitMove(uci.slice(0, 2), uci.slice(2, 4), promo, false);
                          }}
                          title={
                            canClickLine && line.pvSan[0]
                              ? `Play ${line.pvSan[0]}`
                              : undefined
                          }
                          className="w-full flex items-center gap-2 px-1.5 py-1 rounded-md text-left hover:bg-[#F2F4F1] dark:hover:bg-[#1F2630] disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default group"
                        >
                          <span
                            className={`w-11 text-center py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                              whiteLead
                                ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                                : 'bg-[#2A2D32] text-[#F3F4F1] dark:bg-[#0D1117] dark:text-[#E6EDF3] ring-1 ring-white/10'
                            }`}
                          >
                            {scoreStr}
                          </span>
                          <span className="text-[11px] font-mono text-[#374151] dark:text-[#C9D1D9] group-hover:text-[#111827] dark:group-hover:text-white truncate">
                            {pvText}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Move List */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35]">
              <div className="flex flex-col gap-0.5 mb-1.5">
                <div className="flex items-center justify-between gap-2 min-h-[18px]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                    Moves
                  </span>
                  {displayedEntry?.classification && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                      <MoveBadgeGlyph
                        classification={displayedEntry.classification}
                        sizeClass="w-3.5 h-3.5 text-[8px]"
                      />
                      <span className={CLASSIFICATION_META[displayedEntry.classification].textClass}>
                        {CLASSIFICATION_META[displayedEntry.classification].label}
                      </span>
                    </span>
                  )}
                </div>
                <p className="min-h-[16px] text-[11px] text-[#525866] dark:text-[#8B949E] truncate">
                  {currentOpeningName ?? (history.length > 0 ? '' : 'Starting position')}
                </p>
              </div>

              <div
                ref={movesScrollRef}
                className="min-h-[96px] max-h-[156px] overflow-y-auto pr-1 overscroll-contain"
              >
                {history.length === 0 ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-6 text-center">
                    No moves yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-[28px_1fr_1fr] gap-y-0.5 text-xs font-mono tabular-nums">
                    {Array.from({ length: Math.ceil(history.length / 2) }).map((_, pairIdx) => {
                      const wIdx = pairIdx * 2;
                      const bIdx = wIdx + 1;
                      const wEntry = history[wIdx];
                      const bEntry = history[bIdx];
                      return (
                        <React.Fragment key={pairIdx}>
                          <span className="text-[#8A92A0] dark:text-[#6E7681] py-0.5">
                            {pairIdx + 1}.
                          </span>
                          <button
                            ref={viewPly === wIdx + 1 ? activeMoveBtnRef : undefined}
                            type="button"
                            onClick={() => setViewPly(wIdx + 1)}
                            className={`text-left px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer ${
                              viewPly === wIdx + 1
                                ? 'bg-[#2F6F4E] text-white font-semibold'
                                : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                            }`}
                          >
                            <span>{wEntry.move.san}</span>
                            {wEntry.classification &&
                              wEntry.classification !== 'best' &&
                              wEntry.classification !== 'good' &&
                              wEntry.classification !== 'book' && (
                                <span
                                  className={`text-[10px] font-bold ${
                                    viewPly === wIdx + 1
                                      ? 'text-white/95'
                                      : CLASSIFICATION_META[wEntry.classification].textClass
                                  }`}
                                >
                                  {CLASSIFICATION_META[wEntry.classification].symbol}
                                </span>
                              )}
                          </button>
                          {bEntry ? (
                            <button
                              ref={viewPly === bIdx + 1 ? activeMoveBtnRef : undefined}
                              type="button"
                              onClick={() => setViewPly(bIdx + 1)}
                              className={`text-left px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer ${
                                viewPly === bIdx + 1
                                  ? 'bg-[#2F6F4E] text-white font-semibold'
                                  : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                              }`}
                            >
                              <span>{bEntry.move.san}</span>
                              {bEntry.classification &&
                                bEntry.classification !== 'best' &&
                                bEntry.classification !== 'good' &&
                                bEntry.classification !== 'book' && (
                                  <span
                                    className={`text-[10px] font-bold ${
                                      viewPly === bIdx + 1
                                        ? 'text-white/95'
                                        : CLASSIFICATION_META[bEntry.classification].textClass
                                    }`}
                                  >
                                    {CLASSIFICATION_META[bEntry.classification].symbol}
                                  </span>
                                )}
                            </button>
                          ) : (
                            <span />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Scrubber & Controls */}
            <div className="px-4 py-3 space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setViewPly(0)}
                  disabled={viewPly <= 0}
                  aria-label="Start"
                  className="h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                  disabled={viewPly <= 0}
                  aria-label="Previous"
                  className="h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.min(history.length, p + 1))}
                  disabled={viewPly >= history.length}
                  aria-label="Next"
                  className="h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly(history.length)}
                  disabled={viewPly >= history.length}
                  aria-label="Latest"
                  className="h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="h-8 px-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] dark:border-[#2A323E] inline-flex items-center justify-center gap-1 hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Flip
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing' || history.length === 0}
                  onClick={handleTakeback}
                  className="h-8 px-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] dark:border-[#2A323E] inline-flex items-center justify-center gap-1 hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  Undo
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={handleDrawAction}
                  className="h-8 px-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] dark:border-[#2A323E] inline-flex items-center justify-center gap-1 hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer"
                >
                  <Handshake className="w-3 h-3" />
                  Draw
                </button>
                <button
                  type="button"
                  disabled={status !== 'playing' || endingPending}
                  onClick={resignConfirm.trigger}
                  onBlur={resignConfirm.disarm}
                  className={`h-8 px-1.5 rounded-lg text-[11px] font-medium border inline-flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer transition-colors ${
                    resignConfirm.armed
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'border-[#E4E7EC] dark:border-[#2A323E] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                  }`}
                >
                  <Flag className="w-3 h-3" />
                  {resignConfirm.armed ? 'Confirm?' : 'Resign'}
                </button>
              </div>

              {/* Active Play Preferences & Engine Aids */}
              {status === 'playing' && (
                <>
                  {mode === 'local' && (
                    <div className="pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
                      <ToggleSwitch
                        compact
                        label="Auto-flip"
                        checked={autoFlipLocal}
                        onChange={() => setAutoFlipLocal((v) => !v)}
                      />
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-0.5">
                    <div className="flex items-center gap-1.5 px-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                      <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                      <span>Engine Aids</span>
                    </div>
                    <div className="divide-y divide-[#ECEEEB]/70 dark:divide-[#242B35]/70">
                      {LIVE_AID_ITEMS.map((item) => (
                        <ToggleSwitch
                          key={item.key}
                          compact
                          label={item.label}
                          checked={liveAids[item.key]}
                          onChange={() => toggleAid(item.key)}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={handleNewGame}
                className="w-full h-8 rounded-lg text-[11px] font-medium text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors cursor-pointer"
              >
                New Game Settings
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
