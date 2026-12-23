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
  Loader2,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Undo2,
  Users,
  Bot,
  X,
  Zap,
} from 'lucide-react';
import {
  BoardStyle,
  EngineLine,
  GameReviewSummary,
  LiveAidSettings,
  MoveClassification,
  PromotionPiece,
  PuzzleMove,
  Side,
  TimeControl,
  TimeControlCategory,
} from '../types/chess';
import { StockfishClient } from '../engine/stockfishClient';
import { START_FEN, formatEvalScore } from '../utils/analysisTree';
import {
  BOT_LEVELS,
  DEFAULT_LIVE_AIDS,
  TIME_CONTROLS,
  TIME_CONTROL_CATEGORIES,
  buildCustomTimeControl,
  formatClockMs,
  getBotProfile,
  getTimeControlsByCategory,
} from '../utils/gameConfig';
import {
  CLASSIFICATION_META,
  classifyMoveEnhanced,
  createEmptyClassificationCounts,
} from '../utils/moveClassification';
import { findOpeningForLine } from '../utils/openingBook';
import { BoardArrowOverlay, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { MoveBadgeGlyph, ReviewSummaryCard } from './ReviewSummaryCard';
import { ToggleSwitch } from './ToggleSwitch';
import { soundEngine } from '../utils/sound';

const BulletIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M2 5.5h5.2c2.5 0 4.9 1 6.8 2.5-1.9 1.5-4.3 2.5-6.8 2.5H2a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Zm1.5 1.2v2.6h.8V6.7h-.8Z" />
  </svg>
);

const LIVE_AID_ITEMS: Array<{ key: keyof LiveAidSettings; label: string }> = [
  { key: 'engine', label: 'Engine' },
  { key: 'evalBar', label: 'Evaluation Bar' },
  { key: 'threatArrows', label: 'Threat Arrows' },
  { key: 'suggestionArrows', label: 'Suggestions' },
  { key: 'moveFeedback', label: 'Move Feedback' },
];

type PlayStatus = 'setup' | 'playing' | 'ended';
type ColorChoice = 'w' | 'b' | 'random';

interface GameHistoryEntry {
  move: PuzzleMove;
  fenBefore: string;
  fenAfter: string;
  moverSide: Side;
  classification?: MoveClassification;
  accuracy?: number;
  bestMoveSan?: string;
  openingName?: string;
  scoreCp?: number;
  mateIn?: number | null;
}

interface PlayWorkspaceProps {
  mode: 'local' | 'bot';
  boardStyle: BoardStyle;
  onOpenInAnalysis: (pgn: string) => void;
}

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const REVIEW_DEPTH = 10;
const AID_ANALYSIS_DEPTH = 15;

function formatPvWithNumbers(fen: string, pvSan: string[], maxMoves = 6): string {
  const parts = fen.split(' ');
  let turn: Side = parts[1] === 'b' ? 'b' : 'w';
  let moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  const out: string[] = [];

  for (let i = 0; i < Math.min(pvSan.length, maxMoves); i++) {
    const san = pvSan[i];
    if (turn === 'w') {
      out.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      if (i === 0) out.push(`${moveNum}... ${san}`);
      else out.push(san);
      turn = 'w';
      moveNum++;
    }
  }
  return out.join(' ');
}

function computeMaterialDiff(fen: string): { whiteLead: number } {
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    let w = 0;
    let b = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const c = board[r][f];
        if (!c || c.type === 'k') continue;
        const val = PIECE_VALUES[c.type] ?? 0;
        if (c.color === 'w') w += val;
        else b += val;
      }
    }
    return { whiteLead: w - b };
  } catch {
    return { whiteLead: 0 };
  }
}

function buildPgn(
  history: GameHistoryEntry[],
  headers: { White: string; Black: string; Result: string; Event: string }
): string {
  const lines = [
    `[Event "${headers.Event}"]`,
    `[White "${headers.White}"]`,
    `[Black "${headers.Black}"]`,
    `[Result "${headers.Result}"]`,
  ];
  const tokens: string[] = [];
  for (let i = 0; i < history.length; i++) {
    if (i % 2 === 0) tokens.push(`${Math.floor(i / 2) + 1}. ${history[i].move.san}`);
    else tokens.push(history[i].move.san);
  }
  if (headers.Result !== '*') tokens.push(headers.Result);
  return `${lines.join('\n')}\n\n${tokens.join(' ')}`.trim();
}

function summarizeHistory(
  history: GameHistoryEntry[],
  reviewedMap?: Record<number, { classification: MoveClassification; accuracy: number }>
): GameReviewSummary {
  const counts = {
    w: createEmptyClassificationCounts(),
    b: createEmptyClassificationCounts(),
  };
  let wSum = 0;
  let wN = 0;
  let bSum = 0;
  let bN = 0;

  for (let i = 0; i < history.length; i++) {
    const entry = history[i];
    const override = reviewedMap?.[i];
    const cls = override?.classification ?? entry.classification;
    const acc = override?.accuracy ?? entry.accuracy;
    if (cls) {
      counts[entry.moverSide][cls] = (counts[entry.moverSide][cls] ?? 0) + 1;
    }
    if (typeof acc === 'number' && Number.isFinite(acc)) {
      if (entry.moverSide === 'w') {
        wSum += acc;
        wN++;
      } else {
        bSum += acc;
        bN++;
      }
    }
  }

  return {
    whiteAccuracy: wN > 0 ? Math.round((wSum / wN) * 10) / 10 : null,
    blackAccuracy: bN > 0 ? Math.round((bSum / bN) * 10) / 10 : null,
    counts,
  };
}

export const PlayWorkspace: React.FC<PlayWorkspaceProps> = ({
  mode,
  boardStyle,
  onOpenInAnalysis,
}) => {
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

  const clientRef = useRef<StockfishClient | null>(null);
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

  const needStockfish =
    mode === 'bot' || liveAids.engine || isReviewing;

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

  // Lazily initialize Stockfish only when needed (Bot mode, Engine aid enabled, or Quick Analysis)
  useEffect(() => {
    if (!needStockfish) {
      if (clientRef.current) {
        clientRef.current.dispose();
        clientRef.current = null;
        setEngineReady(false);
      }
      return;
    }
    if (clientRef.current) return;

    let cancelled = false;
    setEngineError(null);
    setEngineReady(false);

    const client = new StockfishClient(
      (st, msg) => {
        if (cancelled) return;
        if (st === 'ready' || st === 'searching') {
          setEngineReady(true);
          setEngineError(null);
        } else if (st === 'error') {
          setEngineError(msg || 'Stockfish failed to load.');
          setEngineReady(false);
        }
      },
      (payload) => {
        if (cancelled || botThinkingRef.current || reviewTokenRef.current === -1) return;
        if (!liveAidsRef.current.engine) return;
        const nextLines = payload.lines.slice(0, 3);
        setEngineLines(nextLines);
        setEngineDepth(payload.depth || nextLines[0]?.depth || 0);
        const top = nextLines[0];
        if (!top) return;
        setEvalState({ scoreCp: top.scoreCp, mateIn: top.mateIn });
        if (liveAidsRef.current.suggestionArrows && top.bestFrom && top.bestTo) {
          setSuggestionArrow({ from: top.bestFrom, to: top.bestTo });
        } else {
          setSuggestionArrow(null);
        }
      }
    );

    clientRef.current = client;
    client.init('lite').catch(() => {
      // surfaced via callback
    });

    return () => {
      cancelled = true;
      client.dispose();
      if (clientRef.current === client) {
        clientRef.current = null;
      }
      setEngineReady(false);
    };
  }, [needStockfish]);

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

  const endGame = useCallback(
    (label: string, result: string, sound: 'win' | 'lose' | 'draw' | 'end') => {
      botTokenRef.current++;
      aidTokenRef.current++;
      botThinkingRef.current = false;
      setIsBotThinking(false);
      clientRef.current?.stop();
      setStatus('ended');
      setResultText(label);
      setPgnResult(result);
      setDrawOfferedBy(null);
      setSuggestionArrow(null);
      setThreatArrow(null);
      setEngineLines([]);
      setEngineDepth(0);
      setHoveredLineIdx(null);

      if (sound === 'win') soundEngine.playGameWin();
      else if (sound === 'lose') soundEngine.playGameLose();
      else if (sound === 'draw') soundEngine.playGameDraw();
      else soundEngine.playGameEnd();
    },
    []
  );

  // Accurate timestamp-delta chess clocks
  useEffect(() => {
    if (status !== 'playing' || isUntimed) return;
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
  }, [status, isUntimed, history.length, mode, humanSide, endGame]);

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

      // Check end of game
      if (chess.isCheckmate()) {
        const whiteWon = moverSide === 'w';
        const sound =
          mode === 'bot' ? (moverSide === humanSide ? 'win' : 'lose') : 'win';
        endGame(
          `${whiteWon ? 'White' : 'Black'} wins by checkmate`,
          whiteWon ? '1-0' : '0-1',
          sound
        );
        return true;
      }
      if (chess.isStalemate()) {
        endGame('Draw by stalemate', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isThreefoldRepetition()) {
        endGame('Draw by repetition', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isInsufficientMaterial()) {
        endGame('Draw by insufficient material', '1/2-1/2', 'draw');
        return true;
      }
      if (chess.isDraw()) {
        endGame('Draw by fifty-move rule', '1/2-1/2', 'draw');
        return true;
      }

      // Play move sound
      if (chess.inCheck()) soundEngine.playCheck();
      else if (promo) soundEngine.playPromote();
      else if (applied.san.startsWith('O-O')) soundEngine.playCastle();
      else if (applied.captured) soundEngine.playCapture();
      else if (isBotMove) soundEngine.playMoveOpponent();
      else soundEngine.playMove();

      // Local mode auto-flip
      if (mode === 'local' && autoFlipLocal) {
        setOrientation(chess.turn() as Side);
      }

      return true;
    },
    [isUntimed, selectedTimeControl.incrementSeconds, mode, humanSide, autoFlipLocal, endGame]
  );

  // Trigger Bot move whenever it's the bot's turn in Bot mode
  useEffect(() => {
    if (mode !== 'bot' || status !== 'playing') return;
    if (!engineReady || !clientRef.current) return;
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

    clientRef.current.findBotMove(fenToPlay, botProfile).then((result) => {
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
  }, [mode, status, engineReady, activeTurn, humanSide, fen, botProfile, commitMove]);

  // Run Live Engine Aids (EvalBar, Suggestion Arrows, Threat Arrows, Move Feedback) when allowed
  useEffect(() => {
    if (status !== 'playing' || !liveAids.engine || !engineReady || !clientRef.current) {
      if (!liveAids.engine) {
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

    const client = clientRef.current;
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
            beforeEval = await client.evaluateSinglePosition(entry.fenBefore, 9, 2);
            if (cancelled || aidTokenRef.current !== token || botThinkingRef.current) return;
            if (beforeEval) evalFeedbackCacheRef.current.set(entry.fenBefore, beforeEval);
          }
          let afterEval = evalFeedbackCacheRef.current.get(entry.fenAfter) ?? null;
          if (!afterEval) {
            afterEval = await client.evaluateSinglePosition(entry.fenAfter, 9, 2);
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
            setEvalState({ scoreCp: afterEval.scoreCp, mateIn: afterEval.mateIn });
          }
        }
      }

      // 2. Threat arrow (opponent's strongest move if side-to-move passed)
      if (liveAids.threatArrows) {
        const threat = await client.findThreatMove(fenRef.current, 9);
        if (cancelled || aidTokenRef.current !== token || botThinkingRef.current) return;
        setThreatArrow(threat ? { from: threat.from, to: threat.to } : null);
      } else {
        setThreatArrow(null);
      }

      // 3. Live Top-3 Engine Lines, EvalBar & Suggestion Arrow
      client.analyzePosition(fenRef.current, AID_ANALYSIS_DEPTH, 3);
      if (!liveAids.suggestionArrows) {
        setSuggestionArrow(null);
      }
    };

    runAids();

    return () => {
      cancelled = true;
    };
  }, [
    status,
    fen,
    engineReady,
    isBotThinking,
    mode,
    activeTurn,
    humanSide,
    liveAids.engine,
    liveAids.evalBar,
    liveAids.threatArrows,
    liveAids.suggestionArrows,
    liveAids.moveFeedback,
  ]);

  // Helper to toggle live aids with smart Engine coupling
  const toggleAid = (key: keyof LiveAidSettings) => {
    setLiveAids((prev) => {
      if (key === 'engine') {
        const nextEngine = !prev.engine;
        if (!nextEngine) {
          clientRef.current?.stop();
          setSuggestionArrow(null);
          setThreatArrow(null);
          setEngineLines([]);
          setEngineDepth(0);
          setHoveredLineIdx(null);
        }
        return { ...prev, engine: nextEngine };
      }
      const nextVal = !prev[key];
      return {
        ...prev,
        [key]: nextVal,
        engine: nextVal ? true : prev.engine,
      };
    });
  };

  // Start a new game from setup
  const handleStartGame = () => {
    botTokenRef.current++;
    aidTokenRef.current++;
    reviewTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    setIsReviewing(false);
    setHasQuickReview(false);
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
    setStatus('playing');
    soundEngine.playGameStart();
  };

  const handleNewGame = () => {
    botTokenRef.current++;
    aidTokenRef.current++;
    reviewTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    setIsReviewing(false);
    clientRef.current?.stop();
    setStatus('setup');
    setSuggestionArrow(null);
    setThreatArrow(null);
    setEngineLines([]);
    setEngineDepth(0);
    setHoveredLineIdx(null);
  };

  const handleTakeback = () => {
    if (status !== 'playing' || history.length === 0) return;
    botTokenRef.current++;
    aidTokenRef.current++;
    botThinkingRef.current = false;
    setIsBotThinking(false);
    clientRef.current?.stop();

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

  const handleResign = () => {
    if (status !== 'playing') return;
    const loser: Side = mode === 'bot' ? humanSide : activeTurn;
    const winner = loser === 'w' ? 'Black' : 'White';
    endGame(
      `${winner} wins by resignation`,
      loser === 'w' ? '0-1' : '1-0',
      mode === 'bot' ? 'lose' : 'end'
    );
  };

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

  // One-click Quick Analysis at end of game
  const handleQuickAnalysis = useCallback(async () => {
    if (history.length === 0 || isReviewing) return;

    // Ensure Stockfish worker exists
    if (!clientRef.current) {
      const client = new StockfishClient();
      clientRef.current = client;
      setIsReviewing(true);
      setReviewProgress({ done: 0, total: history.length + 1 });
      try {
        await client.init('lite');
        setEngineReady(true);
      } catch {
        setIsReviewing(false);
        return;
      }
    }

    const client = clientRef.current;
    const token = ++reviewTokenRef.current;
    setIsReviewing(true);
    setHasQuickReview(false);
    setReviewProgress({ done: 0, total: history.length + 1 });

    // 1. Evaluate start FEN
    let prevEval = await client.evaluateSinglePosition(START_FEN, REVIEW_DEPTH, 2);
    if (reviewTokenRef.current !== token || !prevEval) {
      setIsReviewing(false);
      return;
    }
    setReviewProgress({ done: 1, total: history.length + 1 });

    const updated = [...history];
    let prevCls: MoveClassification | undefined;

    for (let i = 0; i < updated.length; i++) {
      if (reviewTokenRef.current !== token) return;
      const entry = updated[i];
      const nextEval = await client.evaluateSinglePosition(entry.fenAfter, REVIEW_DEPTH, 2);
      if (reviewTokenRef.current !== token || !nextEval) {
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
  }, [history, isReviewing]);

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
    if (status !== 'playing' || !isViewingLive || !liveAids.engine) return [];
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
    if (hoveredLineIdx !== null && engineLines[hoveredLineIdx]) {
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

  const showEvalBar = status === 'playing' && liveAids.engine && liveAids.evalBar;
  const displayedEval =
    displayedEntry?.scoreCp !== undefined
      ? { scoreCp: displayedEntry.scoreCp, mateIn: displayedEntry.mateIn ?? null }
      : evalState;

  const canInteractBoard =
    status === 'playing' &&
    isViewingLive &&
    (mode === 'local' || (activeTurn === humanSide && !isBotThinking && engineReady));

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,656px)_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left Column: Shared Responsive EvalBar/Spacer Gutter + ChessBoard */}
      <div className="w-full max-w-[656px] mx-auto grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[24px_minmax(0,1fr)] md:grid-cols-[26px_minmax(0,1fr)] gap-1.5 sm:gap-2 items-stretch">
        {showEvalBar ? (
          <EvalBar
            scoreCp={displayedEval.scoreCp}
            mateIn={displayedEval.mateIn}
            orientation={orientation}
          />
        ) : (
          <div aria-hidden="true" />
        )}

        <div className="min-w-0">
          <ChessBoard
            fen={displayedFen}
            puzzleKey={`${mode}-${status}`}
            orientation={orientation}
            boardStyle={boardStyle}
            interactive={canInteractBoard}
            freePlay={mode === 'local'}
            playerSide={mode === 'bot' ? humanSide : activeTurn}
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
        </div>
      </div>

      {/* Right Column: Setup / Active Play / End-of-Game Summary */}
      <aside className="w-full max-w-[656px] lg:max-w-none mx-auto bg-white dark:bg-[#161B22] rounded-2xl border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_8px_24px_-14px_rgba(15,23,42,0.12)] dark:shadow-none overflow-hidden">
        {/* ==================== SETUP VIEW ==================== */}
        {status === 'setup' && (
          <div className="p-5 space-y-5">
            <div className="flex items-center gap-2">
              {mode === 'bot' ? (
                <Bot className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
              ) : (
                <Users className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
              )}
              <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                {mode === 'bot' ? 'Play vs Bot' : 'Local Game'}
              </h2>
            </div>

            {/* Bot Elo Selector (Level 1 - 25: 250 - 3200 Elo) */}
            {mode === 'bot' && (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                    Bot Strength · Level {botProfile.level} of 25
                  </span>
                  <span className="text-sm font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
                    {botProfile.elo} Elo
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease bot level"
                    disabled={botLevel <= 1}
                    onClick={() => setBotLevel((l) => Math.max(1, l - 1))}
                    className="w-8 h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={1}
                    max={25}
                    step={1}
                    value={botLevel}
                    onChange={(e) => setBotLevel(Number(e.target.value))}
                    aria-label="Bot Elo level"
                    className="flex-1 accent-[#2F6F4E] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Increase bot level"
                    disabled={botLevel >= 25}
                    onClick={() => setBotLevel((l) => Math.min(25, l + 1))}
                    className="w-8 h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8B949E]">
                  <span>{botProfile.title}</span>
                  <span className="font-mono tabular-nums">
                    {BOT_LEVELS[0].elo}–{BOT_LEVELS[BOT_LEVELS.length - 1].elo}
                  </span>
                </div>

                {/* Play As */}
                <div className="pt-1">
                  <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E] mb-1.5">
                    Play As
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F1F3F2] dark:bg-[#0E1116]">
                    {(
                      [
                        { id: 'w', label: 'White' },
                        { id: 'b', label: 'Black' },
                        { id: 'random', label: 'Random' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setColorChoice(opt.id)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                          colorChoice === opt.id
                            ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                            : 'text-[#525866] dark:text-[#8B949E]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Time Control Selector */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                Time Control
              </div>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F1F3F2] dark:bg-[#0E1116]">
                {TIME_CONTROL_CATEGORIES.map((cat) => {
                  const active = timeCategory === cat.id;
                  const icon =
                    cat.id === 'bullet' ? (
                      <BulletIcon className="w-3.5 h-3.5 shrink-0" />
                    ) : cat.id === 'blitz' ? (
                      <Zap className="w-3.5 h-3.5 shrink-0" />
                    ) : cat.id === 'rapid' ? (
                      <Timer className="w-3.5 h-3.5 shrink-0" />
                    ) : null;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setTimeCategory(cat.id);
                        setIsCustomRapid(false);
                        const presets = getTimeControlsByCategory(cat.id);
                        if (presets.length > 0) setSelectedTimeControl(presets[0]);
                      }}
                      className={`min-h-[36px] py-1.5 px-1 text-[10.5px] sm:text-[11px] font-medium rounded-md transition-all whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                          : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                      }`}
                    >
                      {icon}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
              {timeCategory !== 'untimed' && (
                <div className="space-y-1.5 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {getTimeControlsByCategory(timeCategory).map((tc) => {
                      const active = !isCustomRapid && selectedTimeControl.id === tc.id;
                      return (
                        <button
                          key={tc.id}
                          type="button"
                          onClick={() => {
                            setIsCustomRapid(false);
                            setSelectedTimeControl(tc);
                          }}
                          className={`min-h-[36px] py-1.5 px-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                              : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                          }`}
                        >
                          {tc.label}
                        </button>
                      );
                    })}
                  </div>

                  {timeCategory === 'rapid' && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomRapid(true);
                          const mins = parseInt(customMinutes, 10) || 15;
                          const inc = parseInt(customIncrement, 10) || 0;
                          setSelectedTimeControl(buildCustomTimeControl(mins, inc));
                        }}
                        className={`w-full min-h-[36px] py-1.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          isCustomRapid
                            ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                            : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                        }`}
                      >
                        <span>Custom</span>
                        <span className="font-mono tabular-nums opacity-85">
                          {buildCustomTimeControl(
                            parseInt(customMinutes, 10) || 15,
                            parseInt(customIncrement, 10) || 0
                          ).label}
                        </span>
                      </button>

                      {isCustomRapid && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                              Minutes
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={180}
                              value={customMinutes}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setCustomMinutes(raw);
                                const parsed = parseInt(raw, 10);
                                if (Number.isFinite(parsed) && parsed >= 1) {
                                  const inc = parseInt(customIncrement, 10) || 0;
                                  setSelectedTimeControl(buildCustomTimeControl(parsed, inc));
                                }
                              }}
                              onBlur={() => {
                                const clamped = Math.max(1, Math.min(180, parseInt(customMinutes, 10) || 15));
                                const inc = Math.max(0, Math.min(180, parseInt(customIncrement, 10) || 0));
                                setCustomMinutes(String(clamped));
                                setCustomIncrement(String(inc));
                                setSelectedTimeControl(buildCustomTimeControl(clamped, inc));
                              }}
                              className="h-9 px-2.5 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                              Increment (s)
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={180}
                              placeholder="0"
                              value={customIncrement}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setCustomIncrement(raw);
                                const mins = parseInt(customMinutes, 10) || 15;
                                const inc = raw === '' ? 0 : parseInt(raw, 10);
                                if (Number.isFinite(inc) && inc >= 0) {
                                  setSelectedTimeControl(buildCustomTimeControl(mins, inc));
                                }
                              }}
                              onBlur={() => {
                                const clamped = Math.max(1, Math.min(180, parseInt(customMinutes, 10) || 15));
                                const inc = Math.max(0, Math.min(180, parseInt(customIncrement, 10) || 0));
                                setCustomMinutes(String(clamped));
                                setCustomIncrement(String(inc));
                                setSelectedTimeControl(buildCustomTimeControl(clamped, inc));
                              }}
                              className="h-9 px-2.5 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Board preference: Auto-flip (kept separate from engine aids) */}
            {mode === 'local' && (
              <div className="pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
                <ToggleSwitch
                  label="Auto-flip"
                  checked={autoFlipLocal}
                  onChange={() => setAutoFlipLocal((v) => !v)}
                />
              </div>
            )}

            {/* Engine Aids (separated with machine icon) */}
            <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-0.5">
              <div className="flex items-center gap-1.5 px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                <span>Engine Aids</span>
              </div>
              <div className="divide-y divide-[#ECEEEB]/70 dark:divide-[#242B35]/70">
                {LIVE_AID_ITEMS.map((item) => (
                  <ToggleSwitch
                    key={item.key}
                    label={item.label}
                    checked={liveAids[item.key]}
                    onChange={() => toggleAid(item.key)}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartGame}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-[#2F6F4E] hover:bg-[#275D41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Game</span>
            </button>
          </div>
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
                        onClick={() => {
                          reviewTokenRef.current++;
                          setIsReviewing(false);
                        }}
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
                    whiteLabel={mode === 'bot' ? (humanSide === 'w' ? 'You' : `Bot (${botProfile.elo})`) : 'White'}
                    blackLabel={mode === 'bot' ? (humanSide === 'b' ? 'You' : `Bot (${botProfile.elo})`) : 'Black'}
                    compact={true}
                  />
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
                  disabled={status !== 'playing'}
                  onClick={handleResign}
                  className="h-8 px-1.5 rounded-lg text-[11px] font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-rose-600 dark:text-rose-400 inline-flex items-center justify-center gap-1 hover:bg-rose-500/10 disabled:opacity-35 cursor-pointer"
                >
                  <Flag className="w-3 h-3" />
                  Resign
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
