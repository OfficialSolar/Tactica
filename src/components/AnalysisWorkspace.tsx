import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowUp,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Eraser,
  FileUp,
  Hand,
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
import { EngineStatus, StockfishClient } from '../engine/stockfishClient';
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
  parsePgnToTree,
  promoteVariation,
} from '../utils/analysisTree';
import {
  CLASSIFICATION_META,
  classifyMoveEnhanced,
  computeGameReviewSummary,
} from '../utils/moveClassification';
import { findOpeningForLine } from '../utils/openingBook';
import {
  CastlingRights,
  EditorGrid,
  EditorPiece,
  PieceType,
  createEmptyGrid,
  createStartingEditorState,
  editorStateToFen,
  fenToEditorState,
  getAvailableCastlingRights,
  squareToGridCoords,
  validateEditorPosition,
} from '../utils/boardEditor';
import { BoardArrowOverlay, ChessBoard } from './ChessBoard';
import { EvalBar } from './EvalBar';
import { ChessPiece } from './ChessPieces';
import { GameReviewGraph } from './GameReviewGraph';
import { MoveBadgeGlyph, ReviewSummaryCard } from './ReviewSummaryCard';
import { soundEngine } from '../utils/sound';

type PanelTab = 'analyze' | 'editor' | 'pgn';

type EditorTool =
  | { kind: 'place'; piece: EditorPiece }
  | { kind: 'move' }
  | { kind: 'erase' };

interface AnalysisWorkspaceProps {
  boardStyle: BoardStyle;
  initialPgn?: string | null;
  onInitialPgnConsumed?: () => void;
}

const DEFAULT_DEPTH = 18;
const MAX_DEPTH = 30;
const REVIEW_DEPTH = 11;

const PIECE_ORDER: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function formatPvWithNumbers(fen: string, pvSan: string[], maxMoves = 8): string {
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

function getMoveLabelMeta(fenBefore: string): { moveNum: number; isWhite: boolean } {
  const parts = fenBefore.split(' ');
  const isWhite = parts[1] !== 'b';
  const moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  return { moveNum, isWhite };
}

export const AnalysisWorkspace: React.FC<AnalysisWorkspaceProps> = ({
  boardStyle,
  initialPgn,
  onInitialPgnConsumed,
}) => {
  // Core analysis tree & navigation state
  const [tree, setTree] = useState<AnalysisTree>(() => createTreeFromFen(START_FEN));
  const [currentNodeId, setCurrentNodeId] = useState<string>('root');
  const [orientation, setOrientation] = useState<Side>('w');
  const [panelTab, setPanelTab] = useState<PanelTab>('analyze');

  // Stockfish 19 engine state
  const [engineEnabled, setEngineEnabled] = useState<boolean>(true);
  const [variant, setVariant] = useState<StockfishVariant>('lite');
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('loading');
  const [engineStatusMessage, setEngineStatusMessage] = useState<string>('Loading Stockfish 19 Lite...');
  const [targetDepth, setTargetDepth] = useState<number>(DEFAULT_DEPTH);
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

  const clientRef = useRef<StockfishClient | null>(null);
  const reviewTokenRef = useRef<number>(0);
  const isReviewingRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeMoveBtnRef = useRef<HTMLButtonElement | null>(null);
  const movesScrollRef = useRef<HTMLDivElement | null>(null);
  const lastEvalRef = useRef<{ scoreCp: number; mateIn: number | null }>({
    scoreCp: 0,
    mateIn: null,
  });

  isReviewingRef.current = isReviewing;

  const currentNode = tree.nodes[currentNodeId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode.fen;

  const currentOpeningName = useMemo(() => {
    const rootFen = tree.nodes[tree.rootId]?.fen ?? START_FEN;
    const isStandardStart =
      rootFen.split(' ')[0] === START_FEN.split(' ')[0] &&
      rootFen.split(' ')[1] === 'w';
    if (!isStandardStart) return null;

    const lineage: Array<{ fen: string; ply: number }> = [];
    let cursor: AnalysisNode | undefined = currentNode;
    while (cursor && cursor.ply > 0) {
      if (cursor.ply <= 16) {
        lineage.push({ fen: cursor.fen, ply: cursor.ply });
      }
      cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
    }
    if (lineage.length === 0) return null;
    lineage.reverse();
    return findOpeningForLine(lineage);
  }, [tree, currentNode]);

  // Derived board status (turn / checkmate / stalemate)
  const positionMeta = useMemo(() => {
    try {
      const c = new Chess(currentFen);
      const turn = c.turn() as Side;
      if (c.isCheckmate()) {
        return { turn, status: turn === 'w' ? 'Checkmate · Black wins' : 'Checkmate · White wins' };
      }
      if (c.isStalemate()) return { turn, status: 'Draw · Stalemate' };
      if (c.isInsufficientMaterial()) return { turn, status: 'Draw · Insufficient material' };
      if (c.isThreefoldRepetition()) return { turn, status: 'Draw · Repetition' };
      if (c.isDraw()) return { turn, status: 'Draw' };
      if (c.inCheck()) return { turn, status: `${turn === 'w' ? 'White' : 'Black'} to move · Check` };
      return { turn, status: `${turn === 'w' ? 'White' : 'Black'} to move` };
    } catch {
      return { turn: 'w' as Side, status: 'White to move' };
    }
  }, [currentFen]);

  // Main line nodes for Game Review graph & scrubber
  const mainLineIds = useMemo(() => getMainLineNodeIds(tree), [tree]);
  const mainLineNodes = useMemo(
    () => mainLineIds.map((id) => tree.nodes[id]).filter(Boolean),
    [mainLineIds, tree]
  );

  const reviewSummary = useMemo(() => {
    if (!hasCompletedReview) return null;
    const rootFen = tree.nodes[tree.rootId]?.fen ?? START_FEN;
    const startTurn: Side = rootFen.split(' ')[1] === 'b' ? 'b' : 'w';
    return computeGameReviewSummary(mainLineNodes, startTurn);
  }, [hasCompletedReview, mainLineNodes, tree]);

  // Determine whether current node is inside a side variation (not primary child[0] of its parent)
  const isCurrentVariation = useMemo(() => {
    if (!currentNode.parentId) return false;
    const parent = tree.nodes[currentNode.parentId];
    return Boolean(parent && parent.children[0] !== currentNode.id);
  }, [currentNode, tree]);

  // Initialize / switch Stockfish 19 worker cleanly
  useEffect(() => {
    let cancelled = false;
    // Abort any running Game Review when switching Stockfish builds
    reviewTokenRef.current++;
    setIsReviewing(false);

    const client = new StockfishClient(
      (status, message) => {
        if (cancelled) return;
        setEngineStatus(status);
        if (message) setEngineStatusMessage(message);
        else if (status === 'ready') setEngineStatusMessage('Ready');
        else if (status === 'searching') setEngineStatusMessage('Analyzing...');
      },
      (payload) => {
        if (cancelled || isReviewingRef.current) return;
        setEngineLines(payload.lines);
        setCurrentDepth(payload.depth);
        setSearchFinished(payload.finished);
      }
    );

    clientRef.current = client;
    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);

    client.init(variant).catch(() => {
      // Error surfaced cleanly via onStatusCb
    });

    return () => {
      cancelled = true;
      reviewTokenRef.current++;
      client.dispose();
      if (clientRef.current === client) {
        clientRef.current = null;
      }
    };
  }, [variant]);

  // Reset target depth back to DEFAULT_DEPTH whenever position changes
  useEffect(() => {
    setTargetDepth(DEFAULT_DEPTH);
    setHoveredLineIdx(null);
  }, [currentFen]);

  // Drive live Stockfish analysis whenever position, engine toggle, depth, or tab changes
  useEffect(() => {
    const client = clientRef.current;
    if (!client) return;

    if (!engineEnabled || panelTab === 'editor' || isReviewing) {
      if (!isReviewing) {
        client.stop();
      }
      return;
    }

    setEngineLines([]);
    setCurrentDepth(0);
    setSearchFinished(false);
    client.analyzePosition(currentFen, targetDepth, 3);
  }, [currentFen, engineEnabled, panelTab, targetDepth, variant, isReviewing]);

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

  // Synchronize Board Editor FEN box when grid/turn/castling changes
  useEffect(() => {
    setEditorFenInput(editorStateToFen(editorGrid, editorTurn, editorCastling));
    setEditorFenError(null);
  }, [editorGrid, editorTurn, editorCastling]);

  const editorAvailableCastling = useMemo(
    () => getAvailableCastlingRights(editorGrid),
    [editorGrid]
  );

  const editorValidation = useMemo(
    () => validateEditorPosition(editorGrid, editorTurn, editorCastling),
    [editorGrid, editorTurn, editorCastling]
  );

  // Switch panel sub-tab cleanly
  const handleSelectPanelTab = useCallback(
    (nextTab: PanelTab) => {
      if (nextTab === 'editor' && panelTab !== 'editor') {
        const parsed = fenToEditorState(currentFen);
        setEditorGrid(parsed.grid);
        setEditorTurn(parsed.turn);
        setEditorCastling(parsed.castling);
        setEditorFenError(null);
      }
      setPanelTab(nextTab);
    },
    [panelTab, currentFen]
  );

  // Play a move in free-play Analysis mode
  const handleMoveAttempt = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      if (isReviewing) {
        reviewTokenRef.current++;
        setIsReviewing(false);
      }

      const added = addMoveToTree(tree, currentNodeId, from, to, promotion);
      if (!added) return;

      // Play crisp chess sound
      try {
        const nextChess = new Chess(added.tree.nodes[added.nodeId].fen);
        if (nextChess.isCheckmate()) soundEngine.playGameEnd();
        else if (nextChess.inCheck()) soundEngine.playCheck();
        else if (added.move.promotion) soundEngine.playPromote();
        else if (added.move.san.startsWith('O-O')) soundEngine.playCastle();
        else if (added.move.san.includes('x')) soundEngine.playCapture();
        else soundEngine.playMove();
      } catch {
        soundEngine.playMove();
      }

      setTree(added.tree);
      setCurrentNodeId(added.nodeId);
    },
    [tree, currentNodeId, isReviewing]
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
    if (isReviewing) {
      reviewTokenRef.current++;
      setIsReviewing(false);
    }
    if (currentNode.children.length === 0) {
      const { tree: nextTree, fallbackNodeId } = deleteNodeSubtree(tree, currentNode.id);
      setTree(nextTree);
      setCurrentNodeId(fallbackNodeId);
    } else {
      setCurrentNodeId(currentNode.parentId);
    }
  }, [currentNode, tree, isReviewing]);

  const handleDeleteCurrentLine = useCallback(() => {
    if (!currentNode.parentId) return;
    if (isReviewing) {
      reviewTokenRef.current++;
      setIsReviewing(false);
    }
    const { tree: nextTree, fallbackNodeId } = deleteNodeSubtree(tree, currentNode.id);
    setTree(nextTree);
    setCurrentNodeId(fallbackNodeId);
  }, [currentNode, tree, isReviewing]);

  const handlePromoteCurrentVariation = useCallback(() => {
    if (!isCurrentVariation) return;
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

  // Go Deeper (+6 depth up to MAX_DEPTH)
  const handleGoDeeper = useCallback(() => {
    if (!engineEnabled) setEngineEnabled(true);
    setTargetDepth((prev) => Math.min(MAX_DEPTH, Math.max(prev, currentDepth) + 6));
  }, [engineEnabled, currentDepth]);

  // Optional one-click Game Review pass over the main line
  const handleStartGameReview = useCallback(async () => {
    const client = clientRef.current;
    if (!client || isReviewing) return;

    const lineIds = getMainLineNodeIds(tree);
    if (lineIds.length < 2) return;

    const token = ++reviewTokenRef.current;
    setIsReviewing(true);
    setHasCompletedReview(false);
    setReviewProgress({ done: 0, total: lineIds.length });

    let workingTree = tree;
    const rootFen = workingTree.nodes[workingTree.rootId]?.fen ?? START_FEN;
    const isStandardStart =
      rootFen.split(' ')[0] === START_FEN.split(' ')[0] &&
      rootFen.split(' ')[1] === 'w';

    let prevEval: {
      scoreCp: number;
      mateIn: number | null;
      bestMoveUci: string | null;
      bestMoveSan: string | null;
      secondBestScoreCp?: number | null;
      secondBestMateIn?: number | null;
    } | null = null;
    let prevClassification: MoveClassification | undefined;

    for (let i = 0; i < lineIds.length; i++) {
      if (reviewTokenRef.current !== token) return;

      const nodeId = lineIds[i];
      const node = workingTree.nodes[nodeId];
      if (!node) break;

      const res = await client.evaluateSinglePosition(node.fen, REVIEW_DEPTH, 2);
      if (reviewTokenRef.current !== token || !res) {
        setIsReviewing(false);
        return;
      }

      let classification: MoveClassification | undefined;
      let accuracy: number | undefined;
      let openingName: string | undefined;
      let bestMoveSan: string | undefined;

      if (i > 0 && prevEval && node.move && node.parentId) {
        const parentNode = workingTree.nodes[node.parentId];
        const nextTurn = node.fen.split(' ')[1];
        const moverSide: Side = nextTurn === 'b' ? 'w' : 'b';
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

      workingTree = {
        ...workingTree,
        nodes: {
          ...workingTree.nodes,
          [nodeId]: {
            ...node,
            review: {
              scoreCp: res.scoreCp,
              mateIn: res.mateIn,
              classification,
              bestMoveSan,
              accuracy,
              openingName,
            },
          },
        },
      };

      prevEval = res;
      setTree(workingTree);
      setReviewProgress({ done: i + 1, total: lineIds.length });
    }

    if (reviewTokenRef.current === token) {
      setIsReviewing(false);
      setHasCompletedReview(true);
    }
  }, [tree, isReviewing]);

  const handleCancelGameReview = useCallback(() => {
    reviewTokenRef.current++;
    setIsReviewing(false);
    clientRef.current?.stop();
  }, []);

  // Board Editor interactions
  const handleEditorSquareClick = useCallback(
    (sq: string) => {
      const coords = squareToGridCoords(sq);
      if (!coords) return;
      const { r, f } = coords;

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
    setEditorGrid((prev) => {
      if (!prev[coords.r][coords.f]) return prev;
      const next = prev.map((row) => [...row]);
      next[coords.r][coords.f] = null;
      return next;
    });
  }, []);

  const handleEditorEmptyBoard = () => {
    setEditorGrid(createEmptyGrid());
    setEditorCastling({ K: false, Q: false, k: false, q: false });
    setEditorTurn('w');
  };

  const handleEditorStartPosition = () => {
    const start = createStartingEditorState();
    setEditorGrid(start.grid);
    setEditorTurn(start.turn);
    setEditorCastling(start.castling);
  };

  const handleEditorLoadFen = () => {
    const trimmed = editorFenInput.trim();
    if (!trimmed) {
      setEditorFenError('Enter a FEN string to load.');
      return;
    }
    const parts = trimmed.split(/\s+/);
    if (parts[0].split('/').length !== 8) {
      setEditorFenError('FEN must contain 8 ranks separated by "/".');
      return;
    }
    const parsed = fenToEditorState(trimmed);
    setEditorGrid(parsed.grid);
    setEditorTurn(parsed.turn);
    setEditorCastling(parsed.castling);
    setEditorFenError(null);
  };

  const handleAnalyzeCustomPosition = () => {
    if (!editorValidation.valid) return;
    reviewTokenRef.current++;
    setIsReviewing(false);
    setHasCompletedReview(false);
    setTree(createTreeFromFen(editorValidation.fen));
    setCurrentNodeId('root');
    setPgnNotice(null);
    setPanelTab('analyze');
  };

  // PGN import / export handlers
  const loadPgnString = useCallback((raw: string) => {
    const parsed = parsePgnToTree(raw);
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

  const handlePgnFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
  };

  const handleCopyText = async (text: string, flag: 'fen' | 'pgn') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFlag(flag);
      window.setTimeout(() => {
        setCopiedFlag((prev) => (prev === flag ? null : prev));
      }, 1400);
    } catch {
      // Clipboard blocked in some iframe contexts — fail gracefully
    }
  };

  // Keyboard navigation inside Analysis tab (ArrowLeft/Right, Home/End, F to flip)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Home') {
        e.preventDefault();
        goStart();
      } else if (e.key === 'End') {
        e.preventDefault();
        goEnd();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext, goStart, goEnd]);

  // Compute EvalBar values (live line #1 -> cached node review -> smooth previous eval fallback)
  const evalBarValues = useMemo(() => {
    if (panelTab === 'editor') {
      return { scoreCp: 0, mateIn: null as number | null, disabled: true };
    }
    if (engineEnabled && engineLines.length > 0) {
      const next = { scoreCp: engineLines[0].scoreCp, mateIn: engineLines[0].mateIn };
      lastEvalRef.current = next;
      return { ...next, disabled: false };
    }
    if (currentNode.review) {
      const next = { scoreCp: currentNode.review.scoreCp, mateIn: currentNode.review.mateIn };
      lastEvalRef.current = next;
      return { ...next, disabled: false };
    }
    if (!engineEnabled) {
      return { scoreCp: 0, mateIn: null as number | null, disabled: true };
    }
    return {
      scoreCp: lastEvalRef.current.scoreCp,
      mateIn: lastEvalRef.current.mateIn,
      disabled: false,
    };
  }, [panelTab, engineEnabled, engineLines, currentNode.review]);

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

  // Recursive inline Move Tree renderer (supports branching side variations cleanly)
  const renderBranch = (startNodeId: string, isVariation: boolean): React.ReactNode => {
    const items: React.ReactNode[] = [];
    let curId: string | undefined = startNodeId;
    let firstInBranch = true;
    let safety = 0;

    while (curId && safety < 500) {
      safety++;
      const node: AnalysisNode | undefined = tree.nodes[curId];
      if (!node || !node.move || !node.parentId) break;
      const parent: AnalysisNode | undefined = tree.nodes[node.parentId];
      if (!parent) break;

      const { moveNum, isWhite } = getMoveLabelMeta(parent.fen);
      const isActive = node.id === currentNodeId;
      const cls = node.review?.classification;
      const clsMeta = cls ? CLASSIFICATION_META[cls] : null;
      const showNumber = isWhite || firstInBranch;

      items.push(
        <span key={node.id} className="inline-flex items-baseline">
          {showNumber && (
            <span className="text-[11px] font-mono text-[#8A92A0] dark:text-[#6E7681] mr-0.5 select-none">
              {isWhite ? `${moveNum}.` : `${moveNum}...`}
            </span>
          )}
          <button
            ref={isActive ? activeMoveBtnRef : undefined}
            type="button"
            onClick={() => setCurrentNodeId(node.id)}
            className={`px-1 py-0.5 rounded text-[12px] font-mono transition-colors cursor-pointer ${
              isActive
                ? 'bg-[#2F6F4E] text-white font-semibold'
                : isVariation
                ? 'text-[#525866] dark:text-[#9CA3AF] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
                : 'text-[#111827] dark:text-[#E6EDF3] hover:bg-[#ECEEEB] dark:hover:bg-[#242B35]'
            }`}
          >
            {node.move.san}
            {clsMeta && cls && cls !== 'good' && cls !== 'best' && (
              <span
                className={`ml-0.5 font-semibold ${
                  isActive ? 'text-white/95' : clsMeta.textClass
                }`}
              >
                {cls === 'book' ? '' : clsMeta.symbol}
              </span>
            )}
          </button>
        </span>
      );

      // Render sibling variations branching off parent (after first child) right after this move
      if (!isVariation && parent.children.length > 1 && parent.children[0] === node.id) {
        const siblings = parent.children.slice(1);
        for (const sibId of siblings) {
          items.push(
            <span
              key={`var-${sibId}`}
              className="inline-flex flex-wrap items-baseline gap-x-1 gap-y-0.5 mx-1 px-1.5 py-0.5 rounded bg-[#F3F4F2] dark:bg-[#0E1116] text-[11px] text-[#6B7280] dark:text-[#8B949E]"
            >
              <span className="select-none opacity-65">(</span>
              {renderBranch(sibId, true)}
              <span className="select-none opacity-65">)</span>
            </span>
          );
        }
      }

      // If this variation itself branches, show nested sub-variations cleanly
      if (isVariation && node.children.length > 1) {
        for (const subId of node.children.slice(1)) {
          items.push(
            <span key={`sub-${subId}`} className="inline-flex flex-wrap items-baseline gap-x-1 mx-0.5">
              <span className="select-none opacity-65">(</span>
              {renderBranch(subId, true)}
              <span className="select-none opacity-65">)</span>
            </span>
          );
        }
      }

      firstInBranch = false;
      curId = node.children[0];
    }

    return items;
  };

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
    !isReviewing &&
    engineStatus !== 'loading' &&
    engineStatus !== 'error' &&
    targetDepth < MAX_DEPTH &&
    (searchFinished || !engineEnabled);

  const hasPgnHeaders = Boolean(tree.headers.White || tree.headers.Black);

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,656px)_minmax(340px,380px)] gap-5 lg:gap-7 items-start justify-center">
      {/* Left Column: Chess.com-Style Eval Bar + Interactive Board / Board Editor */}
      <div
        className={`w-full max-w-[656px] mx-auto grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[24px_minmax(0,1fr)] md:grid-cols-[26px_minmax(0,1fr)] gap-1.5 sm:gap-2 items-stretch ${
          hasPgnHeaders ? 'mb-6 lg:mb-0' : ''
        }`}
      >
        <EvalBar
          scoreCp={evalBarValues.scoreCp}
          mateIn={evalBarValues.mateIn}
          orientation={orientation}
          disabled={evalBarValues.disabled}
        />

        <div className="relative min-w-0">
          {(tree.headers.White || tree.headers.Black) && (() => {
            const topSide: Side = orientation === 'w' ? 'b' : 'w';
            const bottomSide: Side = orientation;
            const nameFor = (side: Side) =>
              side === 'w' ? tree.headers.White || 'White' : tree.headers.Black || 'Black';
            const swatch = (side: Side) => (
              <span
                aria-hidden="true"
                className={`w-3 h-3 rounded-[2px] border shrink-0 ${
                  side === 'w'
                    ? 'bg-white border-slate-400'
                    : 'bg-[#1E242B] border-slate-600'
                }`}
              />
            );
            const resultBadge =
              tree.headers.Result && tree.headers.Result !== '*' ? tree.headers.Result : null;

            return (
              <>
                <div className="absolute bottom-full left-0 right-0 mb-2 flex items-center justify-between gap-2 text-xs font-medium text-[#111827] dark:text-[#F0F3F7] pointer-events-none select-none">
                  <div className="flex items-center gap-2 min-w-0">
                    {swatch(topSide)}
                    <span className="truncate">{nameFor(topSide)}</span>
                  </div>
                  {resultBadge && (
                    <span className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
                      {resultBadge}
                    </span>
                  )}
                </div>
                <div className="absolute top-full left-0 right-0 mt-2 flex items-center justify-between gap-2 text-xs font-medium text-[#111827] dark:text-[#F0F3F7] pointer-events-none select-none">
                  <div className="flex items-center gap-2 min-w-0">
                    {swatch(bottomSide)}
                    <span className="truncate">{nameFor(bottomSide)}</span>
                  </div>
                </div>
              </>
            );
          })()}

          <ChessBoard
            fen={currentFen}
            puzzleKey={`analysis-${currentNodeId}-${panelTab}`}
            orientation={orientation}
            boardStyle={boardStyle}
            interactive={panelTab !== 'editor'}
            freePlay={true}
            playerSide={positionMeta.turn}
            lastMove={
              panelTab !== 'editor' && currentNode.move
                ? { from: currentNode.move.from, to: currentNode.move.to }
                : null
            }
            engineArrows={engineArrows}
            moveBadge={
              panelTab !== 'editor' &&
              currentNode.move &&
              currentNode.review?.classification
                ? {
                    square: currentNode.move.to,
                    classification: currentNode.review.classification,
                  }
                : null
            }
            onMoveAttempt={handleMoveAttempt}
            editorMode={panelTab === 'editor'}
            editorGrid={editorGrid}
            editorCursorMode={editorTool.kind}
            onEditorSquareClick={handleEditorSquareClick}
            onEditorPieceMove={handleEditorPieceMove}
            onEditorSquareErase={handleEditorSquareErase}
          />
        </div>
      </div>

      {/* Right Column: Clean Single-Surface Analysis / Board Editor / PGN Panel */}
      <aside className="w-full max-w-[656px] lg:max-w-none mx-auto bg-white dark:bg-[#161B22] rounded-2xl border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_8px_24px_-14px_rgba(15,23,42,0.12)] dark:shadow-none flex flex-col overflow-hidden">
        {/* Top Sub-Tab Switcher: Analyze | Edit Board | PGN */}
        <div className="px-4 pt-3.5 pb-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Analysis workspace sections"
            className="grid grid-cols-3 flex-1 p-1 rounded-xl bg-[#F2F4F1] dark:bg-[#0E1116]"
          >
            {(
              [
                { id: 'analyze', label: 'Analyze' },
                { id: 'editor', label: 'Edit Board' },
                { id: 'pgn', label: 'PGN' },
              ] as const
            ).map((tab) => {
              const active = panelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectPanelTab(tab.id)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                      : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================== ANALYZE SUB-TAB ==================== */}
        {panelTab === 'analyze' && (
          <div className="flex flex-col">
            {/* 1. Branching Move Tree (Pinned at TOP so arrow-key stepping never shifts content) */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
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
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                          Promote
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDeleteCurrentLine}
                        title="Delete from this move onward"
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#6B7280] hover:text-rose-600 dark:text-[#8B949E] dark:hover:text-rose-400 cursor-pointer"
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
                className="h-[144px] sm:h-[156px] overflow-y-auto pr-1 leading-relaxed overscroll-contain"
              >
                {!hasMoves ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-8 text-center">
                    Play moves for either side on the board, click a Stockfish line, or load a PGN.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-x-1 gap-y-1">
                    {renderBranch(rootNode.children[0], false)}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Engine Controls Header & Top 3 MultiPV Lines */}
            <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] space-y-2.5">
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
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-[#F0F3F7]">
                      <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
                      <span className="whitespace-nowrap">Stockfish 19</span>
                    </div>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums truncate">
                      {!engineEnabled
                        ? 'Paused'
                        : engineStatus === 'loading'
                        ? engineStatusMessage
                        : engineStatus === 'error'
                        ? engineStatusMessage
                        : isReviewing
                        ? `Reviewing ${reviewProgress.done}/${reviewProgress.total}...`
                        : currentDepth > 0
                        ? `Depth ${currentDepth}/${targetDepth}${searchFinished ? ' · Done' : ''}`
                        : positionMeta.status}
                    </p>
                  </div>
                </div>

                {/* Lite | Full Variant Switcher */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    role="group"
                    aria-label="Stockfish 19 model variant"
                    className="inline-flex p-0.5 rounded-lg bg-[#F2F4F1] dark:bg-[#0E1116]"
                  >
                    {(
                      [
                        { value: 'lite', label: 'Lite' },
                        { value: 'full', label: 'Full' },
                      ] as const
                    ).map((opt) => {
                      const active = variant === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setVariant(opt.value)}
                          title={
                            opt.value === 'lite'
                              ? 'Stockfish 19 Lite (fast, ~1.8 MB)'
                              : 'Stockfish 19 Full (maximum strength, larger WASM)'
                          }
                          className={`px-2 py-1 text-[11px] font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                              : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleGoDeeper}
                    disabled={!canGoDeeper}
                    title="Search 6 plies deeper"
                    className="px-2 py-1.5 text-[11px] font-medium rounded-lg border border-[#D8DCE3] dark:border-[#2D3643] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    +Deeper
                  </button>
                </div>
              </div>

              {/* Top 3 MultiPV Lines (fixed height prevents layout shift while stepping moves) */}
              <div className="space-y-1 min-h-[88px]">
                {!engineEnabled ? (
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] py-6 text-center">
                    Engine paused. Toggle power to evaluate.
                  </p>
                ) : engineStatus === 'loading' ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#6B7280] dark:text-[#8B949E]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                    <span>{engineStatusMessage}</span>
                  </div>
                ) : engineStatus === 'error' ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400 py-5 text-center">
                    {engineStatusMessage}
                  </p>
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
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-[#F2F4F1] dark:hover:bg-[#1F2630] disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default group"
                      >
                        <span
                          className={`w-12 text-center py-0.5 rounded text-[11px] font-mono font-semibold tabular-nums shrink-0 ${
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
              <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] space-y-2.5">
                {headerSummary && (
                  <p className="text-xs font-medium text-[#374151] dark:text-[#C9D1D9] truncate">
                    {headerSummary}
                  </p>
                )}

                {isReviewing ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#111827] dark:text-[#F0F3F7] tabular-nums">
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
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                        Game Review
                      </span>
                      <button
                        type="button"
                        onClick={handleStartGameReview}
                        disabled={engineStatus === 'loading'}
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
                    <div className="flex items-center justify-between gap-2 text-xs min-h-[20px] pt-0.5">
                      {currentNode.review?.classification ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 min-w-0">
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
                      disabled={engineStatus === 'loading' || engineStatus === 'error'}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2F6F4E] hover:bg-[#275D41] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Review Game
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Scrubber & Action Footer */}
            <div className="px-4 py-3 space-y-3">
              {/* Ply Scrubber */}
              <div className="grid grid-cols-4 gap-1.5">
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
              <div className="grid grid-cols-4 gap-1.5">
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
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  title="Flip board (F)"
                  className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Flip</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetToStart}
                  className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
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
              </div>

            </div>
          </div>
        )}

        {/* ==================== EDIT BOARD SUB-TAB ==================== */}
        {panelTab === 'editor' && (
          <div className="p-4 space-y-4">
            {/* Quick Presets */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleEditorEmptyBoard}
                className="h-8 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Empty Board
              </button>
              <button
                type="button"
                onClick={handleEditorStartPosition}
                className="h-8 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Pos
              </button>
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="h-8 px-2 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Flip Board
              </button>
            </div>

            {/* Tool Selector (Move / Erase) + 12-Piece Palette */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                  Place Pieces
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditorTool({ kind: 'move' })}
                    className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                      editorTool.kind === 'move'
                        ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                        : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <Hand className="w-3 h-3" />
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTool({ kind: 'erase' })}
                    className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                      editorTool.kind === 'erase'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <Eraser className="w-3 h-3" />
                    Erase
                  </button>
                </div>
              </div>

              {/* White Pieces Row */}
              <div className="grid grid-cols-6 gap-1.5">
                {PIECE_ORDER.map((type) => {
                  const selected =
                    editorTool.kind === 'place' &&
                    editorTool.piece.color === 'w' &&
                    editorTool.piece.type === type;
                  return (
                    <button
                      key={`w-${type}`}
                      type="button"
                      aria-label={`Place White ${type.toUpperCase()}`}
                      onClick={() =>
                        setEditorTool({ kind: 'place', piece: { color: 'w', type } })
                      }
                      className={`aspect-square rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#2F6F4E]/15 border-[#2F6F4E] ring-1 ring-[#2F6F4E]'
                          : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#242B35] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <ChessPiece color="w" type={type} className="w-[80%] h-[80%]" />
                    </button>
                  );
                })}
              </div>

              {/* Black Pieces Row */}
              <div className="grid grid-cols-6 gap-1.5">
                {PIECE_ORDER.map((type) => {
                  const selected =
                    editorTool.kind === 'place' &&
                    editorTool.piece.color === 'b' &&
                    editorTool.piece.type === type;
                  return (
                    <button
                      key={`b-${type}`}
                      type="button"
                      aria-label={`Place Black ${type.toUpperCase()}`}
                      onClick={() =>
                        setEditorTool({ kind: 'place', piece: { color: 'b', type } })
                      }
                      className={`aspect-square rounded-lg flex items-center justify-center border transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#2F6F4E]/15 border-[#2F6F4E] ring-1 ring-[#2F6F4E]'
                          : 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#E4E7EC] dark:border-[#242B35] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <ChessPiece color="b" type={type} className="w-[80%] h-[80%]" />
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">
                Click squares to place or toggle pieces. Right-click any square to erase.
              </p>
            </div>

            {/* Side to Move + Castling Rights */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                  Side to Move
                </span>
                <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#F2F4F1] dark:bg-[#0E1116]">
                  {(
                    [
                      { value: 'w', label: 'White' },
                      { value: 'b', label: 'Black' },
                    ] as const
                  ).map((side) => (
                    <button
                      key={side.value}
                      type="button"
                      onClick={() => setEditorTurn(side.value)}
                      className={`py-1 text-xs font-medium rounded-md transition-all cursor-pointer ${
                        editorTurn === side.value
                          ? 'bg-white dark:bg-[#1F2630] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                          : 'text-[#525866] dark:text-[#8B949E]'
                      }`}
                    >
                      {side.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                  Castling
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(['K', 'Q', 'k', 'q'] as const).map((flag) => {
                    const available = editorAvailableCastling[flag];
                    const active = available && editorCastling[flag];
                    return (
                      <button
                        key={flag}
                        type="button"
                        disabled={!available}
                        onClick={() =>
                          setEditorCastling((prev) => ({ ...prev, [flag]: !prev[flag] }))
                        }
                        title={
                          flag === 'K'
                            ? 'White kingside (O-O)'
                            : flag === 'Q'
                            ? 'White queenside (O-O-O)'
                            : flag === 'k'
                            ? 'Black kingside (O-O)'
                            : 'Black queenside (O-O-O)'
                        }
                        className={`h-[30px] rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                            : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#525866] dark:text-[#8B949E]'
                        }`}
                      >
                        {flag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* FEN Input + Load / Copy */}
            <div className="space-y-1.5 pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
              <label
                htmlFor="editor-fen-input"
                className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]"
              >
                FEN Position
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="editor-fen-input"
                  type="text"
                  value={editorFenInput}
                  onChange={(e) => setEditorFenInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleEditorLoadFen();
                  }}
                  spellCheck={false}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#2A323E] text-[11px] font-mono text-[#111827] dark:text-[#E6EDF3] focus:outline-none focus:border-[#2F6F4E]"
                />
                <button
                  type="button"
                  onClick={handleEditorLoadFen}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Load
                </button>
              </div>
              {editorFenError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{editorFenError}</p>
              )}
            </div>

            {/* Validation + Analyze Position CTA */}
            <div className="space-y-2 pt-1">
              {!editorValidation.valid && (
                <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">
                  {editorValidation.error}
                </p>
              )}
              <button
                type="button"
                disabled={!editorValidation.valid}
                onClick={handleAnalyzeCustomPosition}
                className="w-full h-10 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Analyze Position
              </button>
            </div>
          </div>
        )}

        {/* ==================== PGN SUB-TAB ==================== */}
        {panelTab === 'pgn' && (
          <div className="p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
                Import or Export Game
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pgn,.txt"
                  onChange={handlePgnFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Upload .pgn
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText(exportMainLinePgn(tree), 'pgn')}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedFlag === 'pgn' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedFlag === 'pgn' ? 'Copied' : 'Copy PGN'}
                </button>
              </div>
            </div>

            <textarea
              value={pgnText}
              onChange={(e) => {
                setPgnText(e.target.value);
                if (pgnError) setPgnError(null);
              }}
              rows={9}
              placeholder={'[Event "Friendly Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'}
              spellCheck={false}
              className="w-full p-3 rounded-xl bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#2A323E] text-xs font-mono text-[#111827] dark:text-[#E6EDF3] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6E7681] focus:outline-none focus:border-[#2F6F4E] resize-y"
            />

            {pgnError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 leading-snug">{pgnError}</p>
            )}

            <button
              type="button"
              onClick={() => loadPgnString(pgnText)}
              className="w-full h-10 rounded-xl bg-[#2F6F4E] hover:bg-[#275D41] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Load PGN into Analysis
            </button>

            <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] leading-relaxed">
              Once loaded, step through every ply with live Stockfish 19 lines or click{' '}
              <strong className="font-medium text-[#374151] dark:text-[#C9D1D9]">
                Review Game
              </strong>{' '}
              for an evaluation graph and blunder summary.
            </p>
          </div>
        )}
      </aside>
    </div>
  );
};
