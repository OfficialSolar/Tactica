import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowUp,
  Bot,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Loader2,
  Power,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  AnalysisNode,
  BoardStyle,
  EngineLine,
  MoveClassification,
  PromotionPiece,
  Side,
  StockfishVariant,
} from '../types/chess';
import { EngineStatus, SingleEvalResult } from '../engine/stockfishClient';
import { isFullEngineCached, subscribeEngineCacheChange } from '../engine/engineCache';
import { stockfishService } from '../engine/stockfishService';
import { EngineDownloadModal } from './EngineDownloadModal';
import { ShareExportMenu } from './ShareExportMenu';
import {
  AnalysisTree,
  START_FEN,
  addMoveToTree,
  createTreeFromFen,
  deleteNodeSubtree,
  exportMainLinePgn,
  formatEvalScore,
  getEndNodeFrom,
  getMainLineNodeIds,
  getPathToNode,
  parsePgnToTree,
  promoteVariation,
} from '../utils/analysisTree';
import { fenPositionKey, getFenTurn } from '../utils/fenHelpers';
import {
  CLASSIFICATION_META,
  classifyMoveEnhanced,
  computeGameReviewSummary,
} from '../utils/moveClassification';
import { findOpeningInfoForLine } from '../utils/openingBook';
import {
  CastlingRights,
  EditorGrid,
  createEmptyGrid,
  createStartingEditorState,
  editorStateToFen,
  fenToEditorState,
  getAvailableCastlingRights,
  squareToGridCoords,
  validateEditorFen,
  validateEditorPosition,
} from '../utils/boardEditor';
import { BoardStage, EvalBarTransitionHint } from './BoardStage';
import { BoardArrowOverlay, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { GameReviewGraph } from './GameReviewGraph';
import { MoveBadgeGlyph, ReviewSummaryCard } from './ReviewSummaryCard';
import { AnalysisEditorPanel, EditorTool } from './analysis/AnalysisEditorPanel';
import { AnalysisPgnPanel } from './analysis/AnalysisPgnPanel';
import { MoveTreeView } from './analysis/MoveTreeView';
import { OpeningExplorerCard } from './analysis/OpeningExplorerCard';
import { formatPvWithNumbers } from './analysis/analysisHelpers';
import { SlidingSegmentedControl } from './SlidingSegmentedControl';
import { soundEngine } from '../utils/sound';
import { useConfirmAction } from '../utils/useConfirmAction';

type PanelTab = 'analyze' | 'editor' | 'pgn';

interface EditorFenMeta {
  ep: string;
  halfmove: string;
  fullmove: string;
  turn: Side;
}

function parseEditorFenMeta(fen: string): EditorFenMeta | null {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) return null;
  const turn: Side = parts[1] === 'b' ? 'b' : 'w';
  return {
    ep: parts[3] || '-',
    halfmove: parts[4] || '0',
    fullmove: parts[5] || '1',
    turn,
  };
}

function applyEditorFenMeta(
  baseFen: string,
  turn: Side,
  meta: EditorFenMeta | null
): string {
  if (!meta) return baseFen;
  const parts = baseFen.split(/\s+/);
  const ep = meta.turn === turn ? meta.ep : '-';
  return `${parts[0]} ${parts[1]} ${parts[2]} ${ep} ${meta.halfmove} ${meta.fullmove}`;
}

interface AnalysisWorkspaceProps {
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  isActive?: boolean;
  resetNonce?: number;
  evalBarTransitionHint?: EvalBarTransitionHint;
  evalBarTransitionSeq?: number;
  onEvalBarStateChange?: (visible: boolean) => void;
  initialPgn?: string | null;
  onInitialPgnConsumed?: () => void;
  initialFen?: string | null;
  onInitialFenConsumed?: () => void;
  onPlayFromFen?: (fen: string) => void;
}

const SF_OWNER_ID = 'analysis';

const DEFAULT_DEPTH = 18;
const MAX_DEPTH = 30;
const REVIEW_DEPTH = 11;

export const AnalysisWorkspace: React.FC<AnalysisWorkspaceProps> = React.memo(({
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  isActive = true,
  resetNonce = 0,
  evalBarTransitionHint = 'none',
  evalBarTransitionSeq = 0,
  onEvalBarStateChange,
  initialPgn,
  onInitialPgnConsumed,
  initialFen,
  onInitialFenConsumed,
  onPlayFromFen,
}) => {
  // Core analysis tree & navigation state
  const [tree, setTree] = useState<AnalysisTree>(() => createTreeFromFen(START_FEN));
  const [currentNodeId, setCurrentNodeId] = useState<string>('root');
  const [orientation, setOrientation] = useState<Side>('w');
  const [panelTab, setPanelTab] = useState<PanelTab>('analyze');

  // Stockfish 19 engine state
  const [engineEnabled, setEngineEnabled] = useState<boolean>(true);
  const [variant, setVariant] = useState<StockfishVariant>('lite');
  const [downloadModalOpen, setDownloadModalOpen] = useState<boolean>(false);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('loading');
  const [engineStatusMessage, setEngineStatusMessage] = useState<string>('Loading Stockfish 19 Lite...');
  const [depthForFen, setDepthForFen] = useState<{ fen: string; depth: number }>({
    fen: START_FEN,
    depth: DEFAULT_DEPTH,
  });
  const [currentDepth, setCurrentDepth] = useState<number>(0);
  const [engineLines, setEngineLines] = useState<EngineLine[]>([]);
  const [searchFinished, setSearchFinished] = useState<boolean>(false);
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);

  // Game Review state
  const [isReviewing, setIsReviewing] = useState<boolean>(false);
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [hasCompletedReview, setHasCompletedReview] = useState<boolean>(false);

  // Board Editor state
  const [editorGrid, setEditorGrid] = useState<EditorGrid>(() => createStartingEditorState().grid);
  const [editorTurn, setEditorTurn] = useState<Side>('w');
  const [editorCastling, setEditorCastling] = useState<CastlingRights>({
    K: true,
    Q: true,
    k: true,
    q: true,
  });
  const [editorMeta, setEditorMeta] = useState<EditorFenMeta | null>(null);
  const [editorTool, setEditorTool] = useState<EditorTool>({
    kind: 'place',
    piece: { color: 'w', type: 'q' },
  });
  const [editorFenInput, setEditorFenInput] = useState<string>(START_FEN);
  const [editorFenError, setEditorFenError] = useState<string | null>(null);

  // PGN state
  const [pgnText, setPgnText] = useState<string>('');
  const [pgnError, setPgnError] = useState<string | null>(null);
  const [pgnNotice, setPgnNotice] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'fen' | 'pgn' | null>(null);

  const [sfReady, setSfReady] = useState<boolean>(false);
  const reviewTokenRef = useRef<number>(0);
  const isReviewingRef = useRef<boolean>(false);
  const copyTimerRef = useRef<number | null>(null);
  const activeMoveBtnRef = useRef<HTMLButtonElement | null>(null);
  const movesScrollRef = useRef<HTMLDivElement | null>(null);
  const lastEvalRef = useRef<{ scoreCp: number; mateIn: number | null }>({
    scoreCp: 0,
    mateIn: null,
  });

  isReviewingRef.current = isReviewing;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const currentNode = tree.nodes[currentNodeId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode.fen;
  const effectiveTargetDepth = depthForFen.fen === currentFen ? depthForFen.depth : DEFAULT_DEPTH;

  const currentOpeningName = useMemo(() => {
    const rootFen = tree.nodes[tree.rootId]?.fen ?? START_FEN;
    const isStandardStart =
      rootFen.split(' ')[0] === START_FEN.split(' ')[0] &&
      rootFen.split(' ')[1] === 'w';
    if (!isStandardStart) return null;

    const lineage: Array<{ fen: string; ply: number }> = [];
    let cursor: AnalysisNode | undefined = currentNode;
    while (cursor && cursor.ply > 0) {
      if (cursor.ply <= 20) {
        lineage.push({ fen: cursor.fen, ply: cursor.ply });
      }
      cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
    }
    if (lineage.length === 0) return null;
    lineage.reverse();
    const info = findOpeningInfoForLine(lineage);
    return info ? `${info.eco} · ${info.name}` : null;
  }, [tree, currentNode]);

  const prevResetNonceRef = useRef(resetNonce);
  useEffect(() => {
    if (resetNonce === prevResetNonceRef.current) return;
    prevResetNonceRef.current = resetNonce;
    reviewTokenRef.current++;
    setIsReviewing(false);
    setHasCompletedReview(false);
    setTree(createTreeFromFen(START_FEN));
    setCurrentNodeId('root');
    setPanelTab('analyze');
    setPgnText('');
    setPgnError(null);
    setPgnNotice(null);
    setHoveredLineIdx(null);
    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);
  }, [resetNonce]);

  // Derived board status (turn / checkmate / stalemate / draw with full path repetition tracking)
  const positionMeta = useMemo(() => {
    const nonTerminal = (turn: Side, status: string) => ({
      turn,
      status,
      isTerminal: false,
      terminalResult: null as string | null,
      terminalBadge: null as string | null,
      terminalWinner: null as Side | null,
      terminalScoreCp: 0,
      terminalMateIn: null as number | null,
    });

    const drawTerminal = (turn: Side, status: string) => ({
      turn,
      status,
      isTerminal: true,
      terminalResult: '1/2-1/2',
      terminalBadge: '½-½',
      terminalWinner: null as Side | null,
      terminalScoreCp: 0,
      terminalMateIn: null as number | null,
    });

    try {
      const c = new Chess(currentFen);
      const turn = c.turn() as Side;
      if (c.isCheckmate()) {
        const whiteWon = turn === 'b';
        return {
          turn,
          status: whiteWon ? 'Checkmate · White wins' : 'Checkmate · Black wins',
          isTerminal: true,
          terminalResult: whiteWon ? '1-0' : '0-1',
          terminalBadge: whiteWon ? '1-0' : '0-1',
          terminalWinner: (whiteWon ? 'w' : 'b') as Side | null,
          terminalScoreCp: whiteWon ? 100000 : -100000,
          terminalMateIn: whiteWon ? 0 : -0,
        };
      }
      if (c.isStalemate()) return drawTerminal(turn, 'Draw · Stalemate');
      if (c.isInsufficientMaterial()) return drawTerminal(turn, 'Draw · Insufficient material');

      const pathNodes = getPathToNode(tree, currentNode.id);
      const repCounts = new Map<string, number>();
      let isThreefold = false;
      for (const node of pathNodes) {
        const key = fenPositionKey(node.fen);
        const count = (repCounts.get(key) ?? 0) + 1;
        if (count >= 3) {
          isThreefold = true;
          break;
        }
        repCounts.set(key, count);
      }
      if (isThreefold || c.isThreefoldRepetition()) {
        return drawTerminal(turn, 'Draw · Repetition');
      }

      if (c.isDraw()) return drawTerminal(turn, 'Draw');
      if (c.inCheck()) return nonTerminal(turn, `${turn === 'w' ? 'White' : 'Black'} to move · Check`);
      return nonTerminal(turn, `${turn === 'w' ? 'White' : 'Black'} to move`);
    } catch {
      return nonTerminal('w', 'White to move');
    }
  }, [currentFen, tree, currentNode.id]);

  // Main line nodes for Game Review graph & scrubber
  const mainLineIds = useMemo(() => getMainLineNodeIds(tree), [tree]);
  const mainLineNodes = useMemo(
    () => mainLineIds.map((id) => tree.nodes[id]).filter(Boolean),
    [mainLineIds, tree]
  );

  const reviewSummary = useMemo(() => {
    if (!hasCompletedReview) return null;
    const rootFen = tree.nodes[tree.rootId]?.fen ?? START_FEN;
    const startTurn: Side = getFenTurn(rootFen);
    return computeGameReviewSummary(mainLineNodes, startTurn);
  }, [hasCompletedReview, mainLineNodes, tree]);

  // Determine whether current node is inside a side variation (not primary child[0] of its parent)
  const isCurrentVariation = useMemo(() => {
    if (!currentNode.parentId) return false;
    const parent = tree.nodes[currentNode.parentId];
    return Boolean(parent && parent.children[0] !== currentNode.id);
  }, [currentNode, tree]);

  // Acquire / switch shared Stockfish 19 worker only while Analysis tab is active
  useEffect(() => {
    if (!isActive) {
      reviewTokenRef.current++;
      setIsReviewing(false);
      setSfReady(false);
      stockfishService.release(SF_OWNER_ID);
      return;
    }

    let cancelled = false;
    // Abort any running Game Review when switching Stockfish builds
    reviewTokenRef.current++;
    setIsReviewing(false);
    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);
    setSfReady(false);

    stockfishService
      .acquire(
        SF_OWNER_ID,
        {
          onStatus: (status, message) => {
            if (cancelled) return;
            setEngineStatus(status);
            if (status === 'ready' || status === 'searching') {
              setSfReady(true);
            } else if (status === 'error' || status === 'loading') {
              setSfReady(false);
            }
            if (message) setEngineStatusMessage(message);
            else if (status === 'ready') setEngineStatusMessage('Ready');
            else if (status === 'searching') setEngineStatusMessage('Analyzing...');
          },
          onUpdate: (payload) => {
            if (cancelled || isReviewingRef.current) return;
            setEngineLines(payload.lines);
            setCurrentDepth(payload.depth);
            setSearchFinished(payload.finished);
          },
        },
        variant
      )
      .then(() => {
        if (!cancelled) setSfReady(true);
      })
      .catch(() => {
        if (!cancelled) setSfReady(false);
      });

    return () => {
      cancelled = true;
      reviewTokenRef.current++;
      stockfishService.release(SF_OWNER_ID);
    };
  }, [isActive, variant]);

  // If the user clears the cached Stockfish 19 Full binary from Settings, switch cleanly back to Lite
  useEffect(() => {
    return subscribeEngineCacheChange(() => {
      void isFullEngineCached().then((cached) => {
        if (!cached) {
          setVariant((curr) => (curr === 'full' ? 'lite' : curr));
        }
      });
    });
  }, []);

  const handleSelectVariant = useCallback((next: StockfishVariant) => {
    if (next === 'lite') {
      setVariant('lite');
      return;
    }
    void isFullEngineCached().then((cached) => {
      if (cached) {
        setVariant('full');
      } else {
        setDownloadModalOpen(true);
      }
    });
  }, []);

  // Clear hovered engine line when position changes
  useEffect(() => {
    setHoveredLineIdx(null);
  }, [currentFen]);

  // Drive live Stockfish analysis whenever position, engine toggle, depth, or tab changes
  useEffect(() => {
    if (positionMeta.isTerminal) {
      if (isActive && sfReady && !isReviewing) {
        stockfishService.stop(SF_OWNER_ID);
      }
      setEngineLines([]);
      setCurrentDepth(0);
      setSearchFinished(true);
      return;
    }

    if (!isActive || !sfReady) return;

    if (!engineEnabled || panelTab === 'editor' || isReviewing) {
      if (!isReviewing) {
        stockfishService.stop(SF_OWNER_ID);
      }
      return;
    }

    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);
    stockfishService.analyzePosition(SF_OWNER_ID, currentFen, effectiveTargetDepth, 3);
  }, [
    isActive,
    sfReady,
    currentFen,
    positionMeta.isTerminal,
    engineEnabled,
    panelTab,
    effectiveTargetDepth,
    variant,
    isReviewing,
  ]);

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
  }, [currentNodeId]);

  // Synchronize Board Editor FEN box when grid/turn/castling/meta changes
  useEffect(() => {
    const baseFen = editorStateToFen(editorGrid, editorTurn, editorCastling);
    setEditorFenInput(applyEditorFenMeta(baseFen, editorTurn, editorMeta));
    setEditorFenError(null);
  }, [editorGrid, editorTurn, editorCastling, editorMeta]);

  const editorAvailableCastling = useMemo(
    () => getAvailableCastlingRights(editorGrid),
    [editorGrid]
  );

  const editorValidation = useMemo(() => {
    const res = validateEditorPosition(editorGrid, editorTurn, editorCastling);
    if (!res.valid || !editorMeta) return res;
    const withMeta = applyEditorFenMeta(res.fen, editorTurn, editorMeta);
    try {
      const checked = new Chess(withMeta);
      return { valid: true as const, fen: checked.fen() };
    } catch {
      return res;
    }
  }, [editorGrid, editorTurn, editorCastling, editorMeta]);

  // Switch panel sub-tab cleanly
  const handleSelectPanelTab = useCallback(
    (nextTab: PanelTab) => {
      if (nextTab === 'editor' && panelTab !== 'editor') {
        if (isReviewingRef.current) {
          reviewTokenRef.current++;
          setIsReviewing(false);
          stockfishService.stop(SF_OWNER_ID);
        }
        const parsed = fenToEditorState(currentFen);
        setEditorGrid(parsed.grid);
        setEditorTurn(parsed.turn);
        setEditorCastling(parsed.castling);
        setEditorMeta(parseEditorFenMeta(currentFen));
        setEditorFenError(null);
      }
      setPanelTab(nextTab);
    },
    [panelTab, currentFen]
  );

  // Play a move in free-play Analysis mode
  const handleMoveAttempt = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      const added = addMoveToTree(tree, currentNodeId, from, to, promotion);
      if (!added) return;

      const isNewMove = added.tree !== tree;
      if (isNewMove) {
        if (isReviewingRef.current) {
          reviewTokenRef.current++;
          setIsReviewing(false);
        }
        setHasCompletedReview(false);
      }

      // Play crisp chess sound directly from SAN / move metadata (avoids extra Chess() parse)
      const san = added.move.san;
      if (san.endsWith('#')) soundEngine.playGameEnd();
      else if (san.endsWith('+')) soundEngine.playCheck();
      else if (added.move.promotion) soundEngine.playPromote();
      else if (san.startsWith('O-O')) soundEngine.playCastle();
      else if (san.includes('x')) soundEngine.playCapture();
      else soundEngine.playMove();

      if (isNewMove) {
        setTree(added.tree);
      }
      setCurrentNodeId(added.nodeId);
    },
    [tree, currentNodeId]
  );

  // Click a Stockfish PV line to execute its first move immediately
  const handlePlayEngineLine = useCallback(
    (line: EngineLine) => {
      const firstUci = line.pvUci[0];
      if (!firstUci || firstUci.length < 4) return;
      const from = firstUci.slice(0, 2);
      const to = firstUci.slice(2, 4);
      const promo = firstUci.length >= 5 ? (firstUci[4] as PromotionPiece) : undefined;
      handleMoveAttempt(from, to, promo);
    },
    [handleMoveAttempt]
  );

  // Click an Opening Explorer continuation to play it into the tree
  const handlePlayExplorerMove = useCallback(
    (san: string) => {
      try {
        const sim = new Chess(currentFen);
        const applied = sim.move(san);
        if (!applied) return;
        handleMoveAttempt(
          applied.from,
          applied.to,
          applied.promotion as PromotionPiece | undefined
        );
      } catch {
        // Ignore invalid book move for current position
      }
    },
    [currentFen, handleMoveAttempt]
  );

  const handleRestartEngine = useCallback(() => {
    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);
    setSfReady(false);
    setEngineStatus('loading');
    setEngineStatusMessage(
      variant === 'full' ? 'Restarting Stockfish 19 Full...' : 'Restarting Stockfish 19 Lite...'
    );
    stockfishService
      .restart(SF_OWNER_ID, variant)
      .then(() => {
        setSfReady(true);
      })
      .catch(() => {
        setSfReady(false);
      });
  }, [variant]);

  // Navigation helpers
  const goStart = useCallback(() => {
    setCurrentNodeId(tree.rootId);
  }, [tree.rootId]);

  const goPrev = useCallback(() => {
    if (currentNode.parentId) {
      setCurrentNodeId(currentNode.parentId);
    }
  }, [currentNode.parentId]);

  const goNext = useCallback(() => {
    if (currentNode.children.length > 0) {
      setCurrentNodeId(currentNode.children[0]);
    }
  }, [currentNode.children]);

  const goEnd = useCallback(() => {
    setCurrentNodeId(getEndNodeFrom(tree, currentNodeId));
  }, [tree, currentNodeId]);

  // Takeback: if at a leaf move, delete it and step back; otherwise step back one ply
  const handleTakeback = useCallback(() => {
    if (!currentNode.parentId) return;
    if (currentNode.children.length === 0) {
      if (isReviewingRef.current) {
        reviewTokenRef.current++;
        setIsReviewing(false);
      }
      setHasCompletedReview(false);
      const { tree: nextTree, fallbackNodeId } = deleteNodeSubtree(tree, currentNode.id);
      setTree(nextTree);
      setCurrentNodeId(fallbackNodeId);
    } else {
      setCurrentNodeId(currentNode.parentId);
    }
  }, [currentNode, tree]);

  const handleDeleteCurrentLine = useCallback(() => {
    if (!currentNode.parentId) return;
    if (isReviewingRef.current) {
      reviewTokenRef.current++;
      setIsReviewing(false);
    }
    setHasCompletedReview(false);
    const { tree: nextTree, fallbackNodeId } = deleteNodeSubtree(tree, currentNode.id);
    setTree(nextTree);
    setCurrentNodeId(fallbackNodeId);
  }, [currentNode, tree]);

  const handlePromoteCurrentVariation = useCallback(() => {
    if (!isCurrentVariation) return;
    if (isReviewingRef.current) {
      reviewTokenRef.current++;
      setIsReviewing(false);
      stockfishService.stop(SF_OWNER_ID);
    }
    setHasCompletedReview(false);
    setTree((prev) => promoteVariation(prev, currentNode.id));
  }, [isCurrentVariation, currentNode.id]);

  const handleResetToStart = useCallback(() => {
    reviewTokenRef.current++;
    setIsReviewing(false);
    setHasCompletedReview(false);
    setTree(createTreeFromFen(START_FEN));
    setCurrentNodeId('root');
    setPgnNotice(null);
  }, []);

  const resetConfirm = useConfirmAction(handleResetToStart, 3000);

  // Go Deeper (+6 depth up to MAX_DEPTH) scoped strictly to the current FEN
  const handleGoDeeper = useCallback(() => {
    if (!engineEnabled) setEngineEnabled(true);
    setDepthForFen((prev) => {
      const base =
        prev.fen === currentFen
          ? Math.max(prev.depth, currentDepth)
          : Math.max(DEFAULT_DEPTH, currentDepth);
      return { fen: currentFen, depth: Math.min(MAX_DEPTH, base + 6) };
    });
  }, [engineEnabled, currentFen, currentDepth]);

  // Optional one-click Game Review pass over the main line (FEN cache, batched functional merges)
  const handleStartGameReview = useCallback(async () => {
    if (!isActive || !sfReady || isReviewingRef.current) return;

    const snapshotTree = tree;
    const lineIds = getMainLineNodeIds(snapshotTree);
    if (lineIds.length < 2) return;

    const token = ++reviewTokenRef.current;
    isReviewingRef.current = true;
    setIsReviewing(true);
    setHasCompletedReview(false);
    setReviewProgress({ done: 0, total: lineIds.length });

    const rootFen = snapshotTree.nodes[snapshotTree.rootId]?.fen ?? START_FEN;
    const isStandardStart =
      rootFen.split(' ')[0] === START_FEN.split(' ')[0] &&
      rootFen.split(' ')[1] === 'w';

    const evalCache = new Map<string, SingleEvalResult>();
    const evalFen = async (targetFen: string): Promise<SingleEvalResult | null> => {
      const cached = evalCache.get(targetFen);
      if (cached) return cached;
      const res = await stockfishService.evaluateSinglePosition(
        SF_OWNER_ID,
        targetFen,
        REVIEW_DEPTH,
        2
      );
      if (res) evalCache.set(targetFen, res);
      return res;
    };

    const BATCH_SIZE = 4;
    let pendingPatches: Array<{
      nodeId: string;
      fen: string;
      review: NonNullable<AnalysisNode['review']>;
    }> = [];

    const flushPatches = (doneCount: number) => {
      if (pendingPatches.length === 0) return;
      const batch = pendingPatches;
      pendingPatches = [];
      setTree((prev) => {
        let changed = false;
        let nextNodes = prev.nodes;
        for (const patch of batch) {
          const existing = prev.nodes[patch.nodeId];
          if (!existing || existing.fen !== patch.fen) continue;
          if (!changed) {
            nextNodes = { ...prev.nodes };
            changed = true;
          }
          nextNodes[patch.nodeId] = {
            ...existing,
            review: patch.review,
          };
        }
        return changed ? { ...prev, nodes: nextNodes } : prev;
      });
      setReviewProgress({ done: doneCount, total: lineIds.length });
    };

    let prevEval: SingleEvalResult | null = null;
    let prevClassification: MoveClassification | undefined;

    for (let i = 0; i < lineIds.length; i++) {
      if (reviewTokenRef.current !== token) return;

      const nodeId = lineIds[i];
      const node = snapshotTree.nodes[nodeId];
      if (!node) break;

      const res = await evalFen(node.fen);
      if (reviewTokenRef.current !== token) return;
      if (!res) {
        setIsReviewing(false);
        return;
      }

      let classification: MoveClassification | undefined;
      let accuracy: number | undefined;
      let openingName: string | undefined;
      let bestMoveSan: string | undefined;

      if (i > 0 && prevEval && node.move && node.parentId) {
        const parentNode = snapshotTree.nodes[node.parentId];
        const moverSide: Side = getFenTurn(node.fen) === 'b' ? 'w' : 'b';
        const enhanced = classifyMoveEnhanced({
          fenBefore: parentNode?.fen ?? START_FEN,
          fenAfter: node.fen,
          ply: i,
          scoreBeforeCp: prevEval.scoreCp,
          mateBefore: prevEval.mateIn,
          scoreAfterCp: res.scoreCp,
          mateAfter: res.mateIn,
          secondBestScoreCp: prevEval.secondBestScoreCp,
          secondBestMateIn: prevEval.secondBestMateIn,
          moverSide,
          playedUci: node.move.uci,
          playedTo: node.move.to,
          bestUci: prevEval.bestMoveUci,
          prevOpponentClassification: prevClassification,
          isStandardStart,
        });
        classification = enhanced.classification;
        accuracy = enhanced.accuracy;
        openingName = enhanced.openingName;
        prevClassification = classification;
        if (prevEval.bestMoveSan && prevEval.bestMoveUci !== node.move.uci) {
          bestMoveSan = prevEval.bestMoveSan;
        }
      }

      pendingPatches.push({
        nodeId,
        fen: node.fen,
        review: {
          scoreCp: res.scoreCp,
          mateIn: res.mateIn,
          classification,
          bestMoveSan,
          accuracy,
          openingName,
        },
      });

      prevEval = res;

      if ((i + 1) % BATCH_SIZE === 0 || i === lineIds.length - 1) {
        flushPatches(i + 1);
      }
    }

    if (reviewTokenRef.current === token) {
      setIsReviewing(false);
      setHasCompletedReview(true);
    }
  }, [isActive, sfReady, tree]);

  const handleCancelGameReview = useCallback(() => {
    reviewTokenRef.current++;
    setIsReviewing(false);
    stockfishService.stop(SF_OWNER_ID);
  }, []);

  // Board Editor interactions (clearing EP/halfmove/fullmove whenever pieces are edited)
  const handleEditorSquareClick = useCallback(
    (sq: string) => {
      const coords = squareToGridCoords(sq);
      if (!coords) return;
      const { r, f } = coords;

      if (editorTool.kind === 'place' || editorTool.kind === 'erase') {
        setEditorMeta(null);
      }

      setEditorGrid((prev) => {
        const next = prev.map((row) => [...row]);
        if (editorTool.kind === 'erase') {
          next[r][f] = null;
        } else if (editorTool.kind === 'place') {
          const existing = next[r][f];
          if (
            existing &&
            existing.color === editorTool.piece.color &&
            existing.type === editorTool.piece.type
          ) {
            next[r][f] = null;
          } else {
            next[r][f] = { ...editorTool.piece };
          }
        }
        return next;
      });
    },
    [editorTool]
  );

  const handleEditorPieceMove = useCallback((from: string, to: string | null) => {
    const fromCoords = squareToGridCoords(from);
    if (!fromCoords) return;

    setEditorMeta(null);
    setEditorGrid((prev) => {
      const next = prev.map((row) => [...row]);
      const piece = next[fromCoords.r][fromCoords.f];
      if (!piece) return prev;
      next[fromCoords.r][fromCoords.f] = null;
      if (to) {
        const toCoords = squareToGridCoords(to);
        if (toCoords) {
          next[toCoords.r][toCoords.f] = piece;
        }
      }
      return next;
    });
  }, []);

  const handleEditorSquareErase = useCallback((sq: string) => {
    const coords = squareToGridCoords(sq);
    if (!coords) return;
    setEditorMeta(null);
    setEditorGrid((prev) => {
      if (!prev[coords.r][coords.f]) return prev;
      const next = prev.map((row) => [...row]);
      next[coords.r][coords.f] = null;
      return next;
    });
  }, []);

  const handleEditorEmptyBoard = useCallback(() => {
    setEditorMeta(null);
    setEditorGrid(createEmptyGrid());
    setEditorCastling({ K: false, Q: false, k: false, q: false });
    setEditorTurn('w');
  }, []);

  const handleEditorStartPosition = useCallback(() => {
    const start = createStartingEditorState();
    setEditorMeta(null);
    setEditorGrid(start.grid);
    setEditorTurn(start.turn);
    setEditorCastling(start.castling);
  }, []);

  const handleEditorLoadFen = useCallback(() => {
    const trimmed = editorFenInput.trim();
    const error = validateEditorFen(trimmed);
    if (error) {
      setEditorFenError(error);
      return;
    }
    const parsed = fenToEditorState(trimmed);
    setEditorGrid(parsed.grid);
    setEditorTurn(parsed.turn);
    setEditorCastling(parsed.castling);
    setEditorMeta(parseEditorFenMeta(trimmed));
    setEditorFenError(null);
  }, [editorFenInput]);

  const handleAnalyzeCustomPosition = useCallback(() => {
    if (!editorValidation.valid) return;
    reviewTokenRef.current++;
    setIsReviewing(false);
    setHasCompletedReview(false);
    setTree(createTreeFromFen(editorValidation.fen));
    setCurrentNodeId('root');
    setPgnNotice(null);
    setPanelTab('analyze');
  }, [editorValidation]);

  const handleToggleCastling = useCallback((flag: keyof CastlingRights) => {
    setEditorCastling((prev) => ({ ...prev, [flag]: !prev[flag] }));
  }, []);

  const handleFlipBoard = useCallback(() => {
    setOrientation((o) => (o === 'w' ? 'b' : 'w'));
  }, []);

  // PGN / FEN import / export handlers (auto-detects FEN vs PGN)
  const loadPgnString = useCallback((raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setPgnError('Paste a PGN or FEN string first.');
      return;
    }

    const looksLikeFen = !trimmed.includes('\n') && trimmed.split('/').length === 8;
    if (looksLikeFen) {
      try {
        new Chess(trimmed);
        const nextTree = createTreeFromFen(trimmed);
        reviewTokenRef.current++;
        setIsReviewing(false);
        setHasCompletedReview(false);
        setTree(nextTree);
        setCurrentNodeId('root');
        setPgnError(null);
        setPgnNotice('Loaded FEN position');
        setPanelTab('analyze');
        return;
      } catch {
        // Not a valid FEN — fall through to PGN parser
      }
    }

    const parsed = parsePgnToTree(trimmed);
    if ('error' in parsed) {
      setPgnError(parsed.error);
      return;
    }
    reviewTokenRef.current++;
    setIsReviewing(false);
    setHasCompletedReview(false);
    setTree(parsed.tree);
    setCurrentNodeId(parsed.endNodeId);
    setPgnError(null);
    const totalMoves = Math.max(0, getMainLineNodeIds(parsed.tree).length - 1);
    setPgnNotice(`Loaded ${totalMoves} ${totalMoves === 1 ? 'ply' : 'plies'}`);
    setPanelTab('analyze');
  }, []);

  // Load handed-off PGN from Local / Bot Game tab if supplied
  useEffect(() => {
    if (!initialPgn) return;
    setPgnText(initialPgn);
    loadPgnString(initialPgn);
    onInitialPgnConsumed?.();
  }, [initialPgn, loadPgnString, onInitialPgnConsumed]);

  useEffect(() => {
    if (!initialFen) return;
    try {
      const nextTree = createTreeFromFen(initialFen);
      reviewTokenRef.current++;
      setIsReviewing(false);
      setHasCompletedReview(false);
      setTree(nextTree);
      setCurrentNodeId('root');
      setPanelTab('analyze');
      setPgnText('');
      setPgnError(null);
      setPgnNotice(null);
    } catch {
      // Ignore invalid shared FEN
    }
    onInitialFenConsumed?.();
  }, [initialFen, onInitialFenConsumed]);

  const handlePgnFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const content = await file.text();
        setPgnText(content);
        loadPgnString(content);
      } catch {
        setPgnError('Could not read the selected file.');
      }
    },
    [loadPgnString]
  );

  const handleCopyText = useCallback(async (text: string, flag: 'fen' | 'pgn') => {
    try {
      await navigator.clipboard.writeText(text);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      setCopiedFlag(flag);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedFlag((prev) => (prev === flag ? null : prev));
      }, 1400);
    } catch {
      // Clipboard blocked in some iframe contexts — fail gracefully
    }
  }, []);

  const handleChangePgn = useCallback(
    (value: string) => {
      setPgnText(value);
      setPgnError((prev) => (prev ? null : prev));
    },
    []
  );

  const exportablePgn = useMemo(() => exportMainLinePgn(tree), [tree]);

  const handleCopyPgn = useCallback(() => {
    if (!exportablePgn) return;
    handleCopyText(exportablePgn, 'pgn');
  }, [exportablePgn, handleCopyText]);

  const handleLoadPgn = useCallback(() => {
    loadPgnString(pgnText);
  }, [loadPgnString, pgnText]);

  // Keyboard navigation inside Analysis tab (ArrowLeft/Right, Home/End, F to flip)
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (panelTab !== 'editor') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
          return;
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
          return;
        } else if (e.key === 'Home') {
          e.preventDefault();
          goStart();
          return;
        } else if (e.key === 'End') {
          e.preventDefault();
          goEnd();
          return;
        }
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, panelTab, goPrev, goNext, goStart, goEnd]);

  // Compute EvalBar values (terminal result -> live line #1 -> cached node review -> smooth previous eval fallback)
  const evalBarValues = useMemo(() => {
    if (panelTab === 'editor') {
      return {
        scoreCp: 0,
        mateIn: null as number | null,
        disabled: true,
        labelOverride: undefined as string | undefined,
      };
    }
    if (positionMeta.isTerminal) {
      const next = {
        scoreCp: positionMeta.terminalScoreCp,
        mateIn: positionMeta.terminalMateIn,
      };
      lastEvalRef.current = next;
      return {
        ...next,
        disabled: false,
        labelOverride: positionMeta.terminalBadge ?? undefined,
      };
    }
    if (engineEnabled && engineLines.length > 0) {
      const next = { scoreCp: engineLines[0].scoreCp, mateIn: engineLines[0].mateIn };
      lastEvalRef.current = next;
      return { ...next, disabled: false, labelOverride: undefined as string | undefined };
    }
    if (currentNode.review) {
      const next = { scoreCp: currentNode.review.scoreCp, mateIn: currentNode.review.mateIn };
      lastEvalRef.current = next;
      return { ...next, disabled: false, labelOverride: undefined as string | undefined };
    }
    if (!engineEnabled) {
      return {
        scoreCp: 0,
        mateIn: null as number | null,
        disabled: true,
        labelOverride: undefined as string | undefined,
      };
    }
    return {
      scoreCp: lastEvalRef.current.scoreCp,
      mateIn: lastEvalRef.current.mateIn,
      disabled: false,
      labelOverride: undefined as string | undefined,
    };
  }, [
    panelTab,
    positionMeta.isTerminal,
    positionMeta.terminalScoreCp,
    positionMeta.terminalMateIn,
    positionMeta.terminalBadge,
    engineEnabled,
    engineLines,
    currentNode.review,
  ]);

  // Compute Stockfish best-move arrows for ChessBoard
  const engineArrows = useMemo<BoardArrowOverlay[]>(() => {
    if (panelTab === 'editor' || !engineEnabled || engineLines.length === 0) return [];
    const arrows: BoardArrowOverlay[] = [];

    const top = engineLines[0];
    if (top.bestFrom && top.bestTo) {
      arrows.push({
        from: top.bestFrom,
        to: top.bestTo,
        color: 'emerald',
        opacity: hoveredLineIdx && hoveredLineIdx > 0 ? 0.42 : 0.85,
      });
    }

    if (hoveredLineIdx !== null && hoveredLineIdx > 0) {
      const hovered = engineLines[hoveredLineIdx];
      if (hovered && hovered.bestFrom && hovered.bestTo) {
        arrows.push({
          from: hovered.bestFrom,
          to: hovered.bestTo,
          color: hoveredLineIdx === 1 ? 'sky' : 'amber',
          opacity: 0.88,
        });
      }
    }

    return arrows;
  }, [panelTab, engineEnabled, engineLines, hoveredLineIdx]);

  const lastMove = useMemo(
    () =>
      panelTab !== 'editor' && currentNode.move
        ? { from: currentNode.move.from, to: currentNode.move.to }
        : null,
    [panelTab, currentNode.move]
  );

  const moveBadge = useMemo(
    () =>
      panelTab !== 'editor' &&
      currentNode.move &&
      currentNode.review?.classification
        ? {
            square: currentNode.move.to,
            classification: currentNode.review.classification,
          }
        : null,
    [panelTab, currentNode.move, currentNode.review?.classification]
  );

  const rootNode = tree.nodes[tree.rootId];
  const hasMoves = rootNode.children.length > 0;
  const headerSummary =
    tree.headers.White || tree.headers.Black
      ? `${tree.headers.White || 'White'} vs. ${tree.headers.Black || 'Black'}${
          tree.headers.Result && tree.headers.Result !== '*' ? ` · ${tree.headers.Result}` : ''
        }`
      : null;

  const canGoDeeper =
    panelTab === 'analyze' &&
    !positionMeta.isTerminal &&
    !isReviewing &&
    engineStatus !== 'loading' &&
    engineStatus !== 'error' &&
    effectiveTargetDepth < MAX_DEPTH &&
    (searchFinished || !engineEnabled);

  const hasPgnHeaders = Boolean(tree.headers.White || tree.headers.Black);
  const showEvalBar = panelTab !== 'editor';

  useEffect(() => {
    onEvalBarStateChange?.(showEvalBar);
  }, [showEvalBar, onEvalBarStateChange]);

  const topLine = engineLines[0] ?? null;
  const topScoreStr = positionMeta.isTerminal
    ? positionMeta.terminalResult ?? '—'
    : topLine
    ? formatEvalScore(topLine.scoreCp, topLine.mateIn)
    : '—';
  const topWhiteLead = positionMeta.isTerminal
    ? positionMeta.terminalWinner !== 'b'
    : topLine
    ? topLine.mateIn !== null
      ? topLine.mateIn >= 0 && topLine.scoreCp >= 0
      : topLine.scoreCp >= 0
    : true;
  const topPvText = positionMeta.isTerminal
    ? positionMeta.status
    : topLine && topLine.pvSan.length > 0
    ? formatPvWithNumbers(currentFen, topLine.pvSan, 5)
    : !engineEnabled
    ? 'Engine paused'
    : engineStatus === 'loading'
    ? 'Loading engine...'
    : engineStatus === 'error'
    ? 'Engine error'
    : 'Calculating...';

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,min(100%,var(--tactica-board-max,656px)))_minmax(340px,380px)] gap-4 lg:gap-7 items-start justify-center">
      {/* Left Column: Mobile top engine line + Centered animated BoardStage + Mobile 1-row controls */}
      <div className="w-full min-w-0 flex flex-col items-center">
        {/* Mobile slim single-line top engine bar */}
        {panelTab === 'analyze' && (
          <button
            type="button"
            disabled={positionMeta.isTerminal || !topLine || topLine.pvUci.length === 0}
            onClick={() => !positionMeta.isTerminal && topLine && handlePlayEngineLine(topLine)}
            className="lg:hidden w-full max-w-[min(100%,var(--tactica-board-max,656px))] mx-auto mb-1.5 h-9 px-3 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#242B35] flex items-center gap-2 text-left disabled:cursor-default cursor-pointer"
          >
            <span
              className={`min-w-[44px] px-2 text-center py-1 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                positionMeta.isTerminal && positionMeta.terminalWinner === null
                  ? 'bg-[#ECEEEB] text-[#374151] dark:bg-[#242B35] dark:text-[#C9D1D9]'
                  : topWhiteLead
                  ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                  : 'bg-[#2A2D32] text-[#F3F4F1] dark:bg-[#0D1117] dark:text-[#E6EDF3]'
              }`}
            >
              {topScoreStr}
            </span>
            <span className="flex-1 min-w-0 text-[11px] font-mono text-[#374151] dark:text-[#C9D1D9] truncate">
              {topPvText}
            </span>
            {!positionMeta.isTerminal && currentDepth > 0 && engineEnabled && (
              <span className="text-[10px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
                d{currentDepth}
              </span>
            )}
          </button>
        )}

        {/* Desktop top PGN header name bar (kept clean above board) */}
        {hasPgnHeaders && (() => {
          const topSide: Side = orientation === 'w' ? 'b' : 'w';
          const nameFor = (side: Side) =>
            side === 'w' ? tree.headers.White || 'White' : tree.headers.Black || 'Black';
          const resultBadge =
            tree.headers.Result && tree.headers.Result !== '*' ? tree.headers.Result : null;
          return (
            <div className="w-full max-w-[min(100%,var(--tactica-board-max,656px))] mx-auto mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-[#111827] dark:text-[#F0F3F7] px-1 select-none">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-3 h-3 rounded-[2px] border shrink-0 ${
                    topSide === 'w' ? 'bg-white border-slate-400' : 'bg-[#1E242B] border-slate-600'
                  }`}
                />
                <span className="truncate">{nameFor(topSide)}</span>
              </div>
              {resultBadge && (
                <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
                  {resultBadge}
                </span>
              )}
            </div>
          );
        })()}

        <BoardStage
          showEvalBar={showEvalBar}
          isActive={isActive}
          transitionHint={evalBarTransitionHint}
          transitionSeq={evalBarTransitionSeq}
          evalBar={
            <EvalBar
              scoreCp={evalBarValues.scoreCp}
              mateIn={evalBarValues.mateIn}
              orientation={orientation}
              disabled={evalBarValues.disabled}
              labelOverride={evalBarValues.labelOverride}
            />
          }
        >
          <ChessBoard
            fen={currentFen}
            puzzleKey={`analysis-${currentNodeId}-${panelTab}`}
            orientation={orientation}
            boardStyle={boardStyle}
            confirmPromotion={confirmPromotion}
            autoQueen={autoQueen}
            interactive={panelTab !== 'editor'}
            isActive={isActive}
            freePlay={true}
            playerSide={positionMeta.turn}
            lastMove={lastMove}
            engineArrows={engineArrows}
            moveBadge={moveBadge}
            onMoveAttempt={handleMoveAttempt}
            editorMode={panelTab === 'editor'}
            editorGrid={editorGrid}
            editorCursorMode={editorTool.kind}
            onEditorSquareClick={handleEditorSquareClick}
            onEditorPieceMove={handleEditorPieceMove}
            onEditorSquareErase={handleEditorSquareErase}
          />
        </BoardStage>

        {/* Bottom PGN header player name bar */}
        {hasPgnHeaders && (() => {
          const bottomSide: Side = orientation;
          const nameFor = (side: Side) =>
            side === 'w' ? tree.headers.White || 'White' : tree.headers.Black || 'Black';
          return (
            <div className="w-full max-w-[min(100%,var(--tactica-board-max,656px))] mx-auto mt-1.5 flex items-center gap-2 text-xs font-medium text-[#111827] dark:text-[#F0F3F7] px-1 select-none">
              <span
                aria-hidden="true"
                className={`w-3 h-3 rounded-[2px] border shrink-0 ${
                  bottomSide === 'w' ? 'bg-white border-slate-400' : 'bg-[#1E242B] border-slate-600'
                }`}
              />
              <span className="truncate">{nameFor(bottomSide)}</span>
            </div>
          );
        })()}

        {/* Mobile compact 1-row control bar directly beneath the board */}
        <div className="lg:hidden w-full max-w-[min(100%,var(--tactica-board-max,656px))] mx-auto mt-2 grid grid-cols-7 gap-1">
          <button
            type="button"
            onClick={goStart}
            disabled={!currentNode.parentId}
            aria-label="Start"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] disabled:opacity-35 cursor-pointer"
          >
            <ChevronFirst className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goPrev}
            disabled={!currentNode.parentId}
            aria-label="Previous"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={currentNode.children.length === 0}
            aria-label="Next"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goEnd}
            disabled={currentNode.children.length === 0}
            aria-label="End"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLast className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleTakeback}
            disabled={!currentNode.parentId}
            aria-label="Undo"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFlipBoard}
            aria-label="Flip board"
            className="h-10 rounded-xl border border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setEngineEnabled((v) => !v)}
            aria-label={engineEnabled ? 'Turn engine off' : 'Turn engine on'}
            aria-pressed={engineEnabled}
            className={`h-10 rounded-xl border flex items-center justify-center cursor-pointer ${
              engineEnabled
                ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                : 'border-[#E4E7EC] dark:border-[#242B35] bg-white dark:bg-[#161B22] text-[#525866] dark:text-[#8B949E]'
            }`}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right Column: Clean Single-Surface Analysis / Board Editor / PGN Panel */}
      <aside className="w-full max-w-[var(--tactica-board-max,656px)] lg:max-w-none lg:max-h-[calc(100dvh-80px)] lg:overflow-y-auto mx-auto bg-white dark:bg-[#161B22] rounded-2xl border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_8px_24px_-14px_rgba(15,23,42,0.12)] dark:shadow-none flex flex-col">
        {/* Top Sub-Tab Switcher: Analyze | Edit Board | Import */}
        <div className="px-4 pt-4 pb-3 border-b border-[#ECEEEB] dark:border-[#242B35]">
          <SlidingSegmentedControl<PanelTab>
            ariaLabel="Analysis workspace sections"
            value={panelTab}
            onChange={handleSelectPanelTab}
            size="sm"
            options={[
              { value: 'analyze', label: 'Analyze' },
              { value: 'editor', label: 'Edit Board' },
              { value: 'pgn', label: 'Import' },
            ]}
          />
        </div>

        {/* ==================== ANALYZE SUB-TAB ==================== */}
        {panelTab === 'analyze' && (
          <div className="flex flex-col">
            {/* 1. Branching Move Tree (Pinned at TOP so arrow-key stepping never shifts content) */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E] truncate">
                    Moves · {positionMeta.status}
                  </span>
                  {currentNode.parentId && (
                    <div className="flex items-center gap-2 shrink-0">
                      {isCurrentVariation && (
                        <button
                          type="button"
                          onClick={handlePromoteCurrentVariation}
                          title="Promote this variation to main line"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                          Promote
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDeleteCurrentLine}
                        title="Delete from this move onward"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] hover:text-rose-600 dark:text-[#8B949E] dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
                <p className="min-h-[16px] text-[11px] text-[#525866] dark:text-[#8B949E] truncate">
                  {currentOpeningName ?? (hasMoves ? '' : 'Starting position')}
                </p>
              </div>

              <div
                ref={movesScrollRef}
                className="h-[96px] sm:h-[112px] overflow-y-auto pr-1 leading-relaxed overscroll-contain"
              >
                <MoveTreeView
                  tree={tree}
                  currentNodeId={currentNodeId}
                  activeMoveBtnRef={activeMoveBtnRef}
                  onSelectNode={setCurrentNodeId}
                />
              </div>
            </div>

            {/* Offline Opening Explorer */}
            <OpeningExplorerCard fen={currentFen} onPlayMove={handlePlayExplorerMove} />

            {/* 2. Engine Controls Header & Top 3 MultiPV Lines */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setEngineEnabled((v) => !v)}
                    aria-pressed={engineEnabled}
                    title={engineEnabled ? 'Turn Stockfish off' : 'Turn Stockfish on'}
                    className={`w-7 h-7 rounded-lg inline-flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
                      engineEnabled
                        ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                        : 'bg-transparent border-[#D8DCE3] dark:border-[#2D3643] text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                      <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                      <span className="whitespace-nowrap">Stockfish 19</span>
                    </div>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums truncate">
                      {positionMeta.isTerminal
                        ? `${positionMeta.terminalResult} · ${positionMeta.status}`
                        : !engineEnabled
                        ? 'Paused'
                        : engineStatus === 'loading'
                        ? engineStatusMessage
                        : engineStatus === 'error'
                        ? engineStatusMessage
                        : isReviewing
                        ? `Reviewing ${reviewProgress.done}/${reviewProgress.total}...`
                        : currentDepth > 0
                        ? `Depth ${currentDepth}/${effectiveTargetDepth}${searchFinished ? ' · Done' : ''}`
                        : positionMeta.status}
                    </p>
                  </div>
                </div>

                {/* Lite | Full Variant Switcher */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-[92px] shrink-0">
                    <SlidingSegmentedControl<'lite' | 'full'>
                      ariaLabel="Stockfish 19 model variant"
                      role="radiogroup"
                      size="sm"
                      textClassName="text-[11px]"
                      value={variant}
                      onChange={handleSelectVariant}
                      options={[
                        { value: 'lite', label: 'Lite' },
                        { value: 'full', label: 'Full' },
                      ]}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoDeeper}
                    disabled={!canGoDeeper}
                    title="Search 6 plies deeper"
                    className="px-2 py-2 text-[11px] font-medium rounded-lg border border-[#D8DCE3] dark:border-[#2D3643] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    +Deeper
                  </button>
                </div>
              </div>

              {/* Top 3 MultiPV Lines (fixed height prevents layout shift while stepping moves) */}
              <div className="flex flex-col gap-1 min-h-[88px]">
                {positionMeta.isTerminal ? (
                  <div className="flex items-center gap-3 px-3 py-3 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#ECEEEB] dark:border-[#242B35]">
                    <span
                      className={`min-w-[48px] px-2 text-center py-1 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                        positionMeta.terminalWinner === null
                          ? 'bg-[#E4E7EC] text-[#374151] dark:bg-[#242B35] dark:text-[#C9D1D9]'
                          : positionMeta.terminalWinner === 'w'
                          ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                          : 'bg-[#2A2D32] text-[#F3F4F1] dark:bg-[#0D1117] dark:text-[#E6EDF3] ring-1 ring-white/10'
                      }`}
                    >
                      {positionMeta.terminalResult}
                    </span>
                    <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
                      {positionMeta.status}
                    </span>
                  </div>
                ) : !engineEnabled ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-6 text-center">
                    Engine paused. Toggle power to evaluate.
                  </p>
                ) : engineStatus === 'loading' ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#6B7280] dark:text-[#8B949E]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                    <span>{engineStatusMessage}</span>
                  </div>
                ) : engineStatus === 'error' ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-4 text-center">
                    <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug max-w-[280px]">
                      {engineStatusMessage}
                    </p>
                    <button
                      type="button"
                      onClick={handleRestartEngine}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#D8DCE3] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F3F4F2] dark:hover:bg-[#21262D] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span>Restart Engine</span>
                    </button>
                  </div>
                ) : engineLines.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#6B7280] dark:text-[#8B949E]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Calculating best lines...</span>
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
                        ? formatPvWithNumbers(currentFen, line.pvSan, 8)
                        : positionMeta.status;

                    return (
                      <button
                        key={line.multipv}
                        type="button"
                        disabled={line.pvUci.length === 0}
                        onClick={() => handlePlayEngineLine(line)}
                        onMouseEnter={() => setHoveredLineIdx(idx)}
                        onMouseLeave={() => setHoveredLineIdx(null)}
                        title={
                          line.pvSan[0]
                            ? `Play ${line.pvSan[0]} on the board`
                            : undefined
                        }
                        className="w-full flex items-center gap-2 px-2 py-2 rounded-lg text-left hover:bg-[#F2F4F1] dark:hover:bg-[#1F2630] disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default group"
                      >
                        <span
                          className={`w-12 text-center py-1 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
                            whiteLead
                              ? 'bg-[#ECEEEB] text-[#111827] dark:bg-[#E6EDF3] dark:text-[#0E1116]'
                              : 'bg-[#2A2D32] text-[#F3F4F1] dark:bg-[#0D1117] dark:text-[#E6EDF3] ring-1 ring-white/10'
                          }`}
                        >
                          {scoreStr}
                        </span>
                        <span className="text-xs font-mono text-[#374151] dark:text-[#C9D1D9] group-hover:text-[#111827] dark:group-hover:text-white truncate">
                          {pvText}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 3. Game Review Strip (Available whenever >= 2 main-line moves exist) */}
            {(mainLineIds.length >= 3 || headerSummary || hasCompletedReview || isReviewing) && (
              <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-3">
                {headerSummary && (
                  <p className="text-xs font-medium text-[#374151] dark:text-[#C9D1D9] truncate">
                    {headerSummary}
                  </p>
                )}

                {isReviewing ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#111827] dark:text-[#F0F3F7] tabular-nums">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                        Reviewing move {reviewProgress.done} / {reviewProgress.total}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelGameReview}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] hover:text-rose-600 dark:text-[#8B949E] dark:hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#ECEEEB] dark:bg-[#0E1116] overflow-hidden">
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
                ) : hasCompletedReview ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                        Game Review
                      </span>
                      <button
                        type="button"
                        onClick={handleStartGameReview}
                        disabled={engineStatus === 'loading' || engineStatus === 'error' || mainLineIds.length < 2}
                        className="text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-40"
                      >
                        Re-run
                      </button>
                    </div>
                    <GameReviewGraph
                      mainLineNodes={mainLineNodes}
                      activeNodeId={currentNodeId}
                      onSelectNode={setCurrentNodeId}
                    />
                    <div className="flex items-center justify-between gap-2 text-xs min-h-[20px] pt-1">
                      {currentNode.review?.classification ? (
                        <>
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <MoveBadgeGlyph
                              classification={currentNode.review.classification}
                              sizeClass="w-4 h-4 text-[9px]"
                            />
                            <span
                              className={`font-semibold truncate ${
                                CLASSIFICATION_META[currentNode.review.classification].textClass
                              }`}
                            >
                              {currentNode.move?.san} ·{' '}
                              {CLASSIFICATION_META[currentNode.review.classification].label}
                            </span>
                          </span>
                          {currentNode.review.openingName ? (
                            <span className="text-[11px] text-[#6B7280] dark:text-[#8B949E] truncate max-w-[140px]">
                              {currentNode.review.openingName}
                            </span>
                          ) : currentNode.review.bestMoveSan ? (
                            <span className="font-mono text-[11px] text-[#6B7280] dark:text-[#8B949E] shrink-0">
                              Best: {currentNode.review.bestMoveSan}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">
                          Select a move to inspect
                        </span>
                      )}
                    </div>
                    {reviewSummary && (
                      <ReviewSummaryCard
                        summary={reviewSummary}
                        whiteLabel={tree.headers.White || 'White'}
                        blackLabel={tree.headers.Black || 'Black'}
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#6B7280] dark:text-[#8B949E] truncate">
                      {pgnNotice ?? `${mainLineIds.length - 1} moves ready`}
                    </span>
                    <button
                      type="button"
                      onClick={handleStartGameReview}
                      disabled={engineStatus === 'loading' || engineStatus === 'error' || mainLineIds.length < 2}
                      className="px-3 py-2 rounded-lg bg-[#2F6F4E] hover:bg-[#275D41] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Review Game
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Scrubber & Action Footer */}
            <div className="px-4 py-3 flex flex-col gap-3">
              {/* Ply Scrubber */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={goStart}
                  disabled={!currentNode.parentId}
                  aria-label="Go to starting position"
                  title="Start (Home)"
                  className="h-9 sm:h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronFirst className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={!currentNode.parentId}
                  aria-label="Previous move"
                  title="Previous (←)"
                  className="h-9 sm:h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  disabled={currentNode.children.length === 0}
                  aria-label="Next move"
                  title="Next (→)"
                  className="h-9 sm:h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goEnd}
                  disabled={currentNode.children.length === 0}
                  aria-label="Go to end of line"
                  title="End (End)"
                  className="h-9 sm:h-8 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLast className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-2 items-center">
                <button
                  type="button"
                  onClick={handleTakeback}
                  disabled={!currentNode.parentId}
                  className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  onClick={handleFlipBoard}
                  title="Flip board (F)"
                  className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  onClick={resetConfirm.trigger}
                  onBlur={resetConfirm.disarm}
                  aria-label={resetConfirm.armed ? 'Confirm reset board' : 'Reset board to starting position'}
                  className={`h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    resetConfirm.armed
                      ? 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                      : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{resetConfirm.armed ? 'Confirm?' : 'Reset'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText(currentFen, 'fen')}
                  title="Copy current FEN"
                  className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedFlag === 'fen' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedFlag === 'fen' ? 'Copied' : 'FEN'}</span>
                </button>
                <ShareExportMenu
                  fen={currentFen}
                  pgn={exportablePgn || undefined}
                  orientation={orientation}
                  boardStyle={boardStyle}
                  lastMove={lastMove}
                  filenamePrefix="tactica-analysis"
                  onAnalyze={() => setPanelTab('analyze')}
                  onPlayVsBot={onPlayFromFen ? () => onPlayFromFen(currentFen) : undefined}
                  compact
                  align="right"
                  direction="up"
                />
              </div>

              {onPlayFromFen && !positionMeta.isTerminal && (
                <button
                  type="button"
                  onClick={() => onPlayFromFen(currentFen)}
                  className="w-full py-2 px-3 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                  <span>Play vs. Bot from here</span>
                </button>
              )}

            </div>
          </div>
        )}

        {/* ==================== EDIT BOARD SUB-TAB ==================== */}
        {panelTab === 'editor' && (
          <AnalysisEditorPanel
            editorTool={editorTool}
            editorTurn={editorTurn}
            editorCastling={editorCastling}
            editorAvailableCastling={editorAvailableCastling}
            editorFenInput={editorFenInput}
            editorFenError={editorFenError}
            editorValidation={editorValidation}
            onSetEditorTool={setEditorTool}
            onSetEditorTurn={setEditorTurn}
            onToggleCastling={handleToggleCastling}
            onSetFenInput={setEditorFenInput}
            onEmptyBoard={handleEditorEmptyBoard}
            onStartPosition={handleEditorStartPosition}
            onFlipBoard={handleFlipBoard}
            onLoadFen={handleEditorLoadFen}
            onAnalyzeCustomPosition={handleAnalyzeCustomPosition}
          />
        )}

        {/* ==================== IMPORT SUB-TAB ==================== */}
        {panelTab === 'pgn' && (
          <AnalysisPgnPanel
            pgnText={pgnText}
            currentFen={currentFen}
            pgnError={pgnError}
            copiedFlag={copiedFlag}
            canCopyPgn={Boolean(exportablePgn)}
            onChangePgn={handleChangePgn}
            onUploadFile={handlePgnFileChange}
            onCopyPgn={handleCopyPgn}
            onLoadPgn={handleLoadPgn}
          />
        )}
      </aside>

      <EngineDownloadModal
        open={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        onCompleted={() => {
          setDownloadModalOpen(false);
          setVariant('full');
        }}
      />
    </div>
  );
});

AnalysisWorkspace.displayName = 'AnalysisWorkspace';
