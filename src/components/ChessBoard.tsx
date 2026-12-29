import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Chess, Square } from 'chess.js';
import { Loader2 } from 'lucide-react';
import {
  BoardStyle,
  MoveClassification,
  PremoveItem,
  PromotionPiece,
  Side,
} from '../types/chess';
import { CLASSIFICATION_META } from '../utils/moveClassification';
import { EditorGrid } from '../utils/boardEditor';
import {
  computeVirtualGrid,
  getPremovePseudoLegalTargets,
  isPremovePromotionMove,
} from '../utils/premoves';
import { useBoardDragLock } from '../hooks/useBoardDragLock';
import { ChessPiece } from './ChessPieces';
import { MoveIcon } from './MoveIcon';
import {
  ActiveFlightBatch,
  BoardFlightLayer,
  BoardPieceType,
  CaptureGhostItem,
  FlyingPieceItem,
} from './board/BoardFlightLayer';
import { BoardMarkColor, BoardSquare } from './board/BoardSquare';
import { PendingPromotion, PromotionPicker } from './board/PromotionPicker';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export type AnnotationColor = BoardMarkColor;

export interface BoardArrowOverlay {
  from: string;
  to: string;
  color: AnnotationColor;
  opacity?: number;
}

interface BoardArrow {
  from: string;
  to: string;
  color: AnnotationColor;
}

const ARROW_STROKE: Record<AnnotationColor, string> = {
  amber: 'rgba(217, 119, 6, 0.82)',
  emerald: 'rgba(16, 185, 129, 0.84)',
  rose: 'rgba(220, 38, 38, 0.84)',
  sky: 'rgba(14, 165, 233, 0.82)',
};

export interface SquareHighlight {
  from: string;
  to: string;
  type: 'last' | 'correct' | 'wrong';
}

interface ChessBoardProps {
  fen: string | null;
  loading?: boolean;
  puzzleKey?: string;
  orientation: Side;
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  interactive: boolean;
  freePlay?: boolean;
  playerSide: Side;
  lastMove?: { from: string; to: string } | null;
  feedback?: { from: string; to: string; type: 'correct' | 'wrong' } | null;
  hintFrom?: string | null;
  hintTo?: string | null;
  refutationArrow?: { from: string; to: string } | null;
  engineArrows?: BoardArrowOverlay[];
  squareHighlights?: Array<{ square: string; color: AnnotationColor }>;
  hideCoordinates?: boolean;
  onSquareClick?: (sq: string) => void;
  moveBadge?: { square: string; classification: MoveClassification } | null;
  shaking?: boolean;
  isActive?: boolean;
  onMoveAttempt: (from: string, to: string, promotion?: PromotionPiece) => void;
  // Multi-move premove support (Bot & Local games)
  premoveSide?: Side | null;
  premoveQueue?: PremoveItem[];
  onPremoveQueue?: (item: PremoveItem) => void;
  onPremoveClear?: () => void;
  // Optional Board Editor mode
  editorMode?: boolean;
  editorGrid?: EditorGrid;
  editorCursorMode?: 'place' | 'move' | 'erase';
  onEditorSquareClick?: (sq: string) => void;
  onEditorPieceMove?: (from: string, to: string | null) => void;
  onEditorSquareErase?: (sq: string) => void;
}

interface DragState {
  pointerId: number;
  from: string;
  piece: { color: Side; type: BoardPieceType };
  startX: number;
  startY: number;
  isDragging: boolean;
  squareSize: number;
  isEditorDrag?: boolean;
  isPremoveDrag?: boolean;
}

interface RightDragState {
  pointerId: number;
  from: string;
  currentTo: string;
  color: AnnotationColor;
}

function getAnnotationColorFromEvent(e: React.PointerEvent | PointerEvent): AnnotationColor {
  if (e.shiftKey) return 'amber';
  if (e.altKey) return 'sky';
  if (e.ctrlKey || e.metaKey) return 'emerald';
  return 'rose';
}

const EMPTY_PREMOVES: PremoveItem[] = [];

export const ChessBoard = React.memo<ChessBoardProps>(({
  fen,
  loading = false,
  puzzleKey,
  orientation,
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  interactive,
  freePlay = false,
  playerSide,
  lastMove,
  feedback,
  hintFrom,
  hintTo,
  refutationArrow,
  engineArrows,
  squareHighlights,
  hideCoordinates = false,
  onSquareClick,
  moveBadge,
  shaking,
  isActive = true,
  onMoveAttempt,
  premoveSide = null,
  premoveQueue = EMPTY_PREMOVES,
  onPremoveQueue,
  onPremoveClear,
  editorMode = false,
  editorGrid,
  editorCursorMode = 'place',
  onEditorSquareClick,
  onEditorPieceMove,
  onEditorSquareErase,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const floatingPieceRef = useRef<HTMLDivElement>(null);
  const dragPosRef = useRef<{ currentX: number; currentY: number }>({ currentX: 0, currentY: 0 });
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  dragStateRef.current = dragState;
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [armedPromo, setArmedPromo] = useState<PromotionPiece | null>(null);
  const [promoGuardActive, setPromoGuardActive] = useState<boolean>(false);
  const [isPromoClosing, setIsPromoClosing] = useState<boolean>(false);
  const promoCloseTimerRef = useRef<number | null>(null);
  const promoGuardTimerRef = useRef<number | null>(null);

  const [userHighlights, setUserHighlights] = useState<Record<string, AnnotationColor>>({});
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [rightDrag, setRightDrag] = useState<RightDragState | null>(null);
  const rightDragRef = useRef<RightDragState | null>(null);
  rightDragRef.current = rightDrag;

  // Lock page scrolling & pull-to-refresh while dragging pieces on touch devices
  useBoardDragLock(Boolean(dragState?.isDragging));

  const chess = useMemo(() => {
    if (editorMode || !fen) return null;
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  }, [fen, editorMode]);

  const boardMatrix = useMemo(() => (chess ? chess.board() : null), [chess]);

  const hasPremoves = Boolean(premoveSide && premoveQueue.length > 0 && !editorMode);

  // Virtual grid shown only for picking/chaining premoves on top of the real board
  const premoveVirtualGrid = useMemo(() => {
    if (!hasPremoves || !fen || !premoveSide) return null;
    return computeVirtualGrid(fen, premoveQueue, premoveSide);
  }, [hasPremoves, fen, premoveQueue, premoveSide]);

  // Precomputed lookup map for premove square tinting + sequence badges
  const premoveHighlightMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!premoveSide || premoveQueue.length === 0 || editorMode) return map;
    const showNumbers = premoveQueue.length > 1;
    premoveQueue.forEach((pm, idx) => {
      if (!map.has(pm.from)) map.set(pm.from, showNumbers ? idx + 1 : 0);
      map.set(pm.to, showNumbers ? idx + 1 : 0);
    });
    return map;
  }, [premoveSide, premoveQueue, editorMode]);

  // Precomputed lesson/coach square highlight lookup map (avoids .find() per square)
  const lessonHighlightMap = useMemo(() => {
    const map = new Map<string, AnnotationColor>();
    if (!squareHighlights || editorMode) return map;
    for (const h of squareHighlights) {
      map.set(h.square, h.color);
    }
    return map;
  }, [squareHighlights, editorMode]);

  // Dedicated GPU flight overlay state
  const [activeFlight, setActiveFlight] = useState<ActiveFlightBatch | null>(null);
  const flightTokenRef = useRef<number>(0);
  const flightTimerRef = useRef<number | null>(null);
  const lastDragMoveRef = useRef<string | null>(null);
  const lastMoveRef = useRef<{ from: string; to: string } | null | undefined>(lastMove);
  lastMoveRef.current = lastMove;
  const prevMoveAnimRef = useRef<{
    fen: string | null;
    puzzleKey?: string;
    orientation: Side;
  }>({ fen, puzzleKey, orientation });

  const handleFlightComplete = useCallback((token: number) => {
    if (flightTokenRef.current === token) {
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      setActiveFlight(null);
    }
  }, []);

  const clearPromotionImmediate = useCallback(() => {
    if (promoCloseTimerRef.current !== null) {
      window.clearTimeout(promoCloseTimerRef.current);
      promoCloseTimerRef.current = null;
    }
    if (promoGuardTimerRef.current !== null) {
      window.clearTimeout(promoGuardTimerRef.current);
      promoGuardTimerRef.current = null;
    }
    setIsPromoClosing(false);
    setArmedPromo(null);
    setPromoGuardActive(false);
    setPendingPromotion(null);
  }, []);

  const openPromotion = useCallback((promo: PendingPromotion) => {
    if (promoCloseTimerRef.current !== null) {
      window.clearTimeout(promoCloseTimerRef.current);
      promoCloseTimerRef.current = null;
    }
    if (promoGuardTimerRef.current !== null) {
      window.clearTimeout(promoGuardTimerRef.current);
      promoGuardTimerRef.current = null;
    }
    setIsPromoClosing(false);
    setArmedPromo(null);
    setPromoGuardActive(true);
    setPendingPromotion(promo);
    promoGuardTimerRef.current = window.setTimeout(() => {
      promoGuardTimerRef.current = null;
      setPromoGuardActive(false);
    }, 240);
  }, []);

  const dismissPromotion = useCallback(() => {
    if (!pendingPromotion || isPromoClosing || promoGuardActive) return;
    lastDragMoveRef.current = null;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      clearPromotionImmediate();
      return;
    }
    setIsPromoClosing(true);
    setArmedPromo(null);
    if (promoCloseTimerRef.current !== null) {
      window.clearTimeout(promoCloseTimerRef.current);
    }
    promoCloseTimerRef.current = window.setTimeout(() => {
      promoCloseTimerRef.current = null;
      setIsPromoClosing(false);
      setPendingPromotion(null);
    }, 120);
  }, [pendingPromotion, isPromoClosing, promoGuardActive, clearPromotionImmediate]);

  const handlePromoConfirm = useCallback(
    (from: string, to: string, piece: PromotionPiece, isPremove?: boolean) => {
      clearPromotionImmediate();
      if (isPremove) {
        onPremoveQueue?.({ from, to, promotion: piece });
      } else {
        onMoveAttempt(from, to, piece);
      }
    },
    [clearPromotionImmediate, onMoveAttempt, onPremoveQueue]
  );

  // Clear selection/promotion whenever FEN or editorMode changes
  useEffect(() => {
    setSelectedSquare(null);
    clearPromotionImmediate();
    setDragState(null);
  }, [fen, editorMode, clearPromotionImmediate]);

  useEffect(() => {
    return () => {
      if (flightTimerRef.current !== null) {
        window.clearTimeout(flightTimerRef.current);
        flightTimerRef.current = null;
      }
      if (promoCloseTimerRef.current !== null) {
        window.clearTimeout(promoCloseTimerRef.current);
      }
      if (promoGuardTimerRef.current !== null) {
        window.clearTimeout(promoGuardTimerRef.current);
      }
    };
  }, []);

  const getVisualColRow = useCallback(
    (sq: string): { col: number; row: number } => {
      const fileIdx = sq.charCodeAt(0) - 97;
      const rankIdx = 8 - parseInt(sq[1], 10);
      if (orientation === 'w') {
        return { col: fileIdx, row: rankIdx };
      }
      return { col: 7 - fileIdx, row: 7 - rankIdx };
    },
    [orientation]
  );

  // Pre-paint GPU floating overlay glide
  useLayoutEffect(() => {
    const prev = prevMoveAnimRef.current;

    if (
      !editorMode &&
      fen &&
      prev.fen === fen &&
      prev.orientation === orientation &&
      prev.puzzleKey === puzzleKey
    ) {
      return;
    }

    prevMoveAnimRef.current = { fen, puzzleKey, orientation };

    if (flightTimerRef.current !== null) {
      window.clearTimeout(flightTimerRef.current);
      flightTimerRef.current = null;
    }

    if (
      editorMode ||
      !fen ||
      !prev.fen ||
      prev.fen === fen ||
      prev.orientation !== orientation ||
      (prev.puzzleKey !== puzzleKey && puzzleKey && !puzzleKey.startsWith('analysis-'))
    ) {
      lastDragMoveRef.current = null;
      setActiveFlight(null);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !chess) {
      lastDragMoveRef.current = null;
      setActiveFlight(null);
      return;
    }

    const latestLastMove = lastMoveRef.current;
    if (latestLastMove) {
      const moveSig = `${latestLastMove.from}-${latestLastMove.to}`;
      if (lastDragMoveRef.current === moveSig) {
        lastDragMoveRef.current = null;
        setActiveFlight(null);
        return;
      }
    }
    lastDragMoveRef.current = null;

    let prevChess: Chess;
    try {
      prevChess = new Chess(prev.fen);
    } catch {
      setActiveFlight(null);
      return;
    }

    const boardWidth = boardRef.current?.getBoundingClientRect().width ?? 0;
    const sqPx = boardWidth > 0 ? boardWidth / 8 : 0;

    const moving: FlyingPieceItem[] = [];
    const ghosts: CaptureGhostItem[] = [];
    const maskedSquares = new Set<string>();
    const token = ++flightTokenRef.current;

    const pushMoving = (originSq: string, destSq: string, color: Side, type: BoardPieceType) => {
      const fromV = getVisualColRow(originSq);
      const toV = getVisualColRow(destSq);
      if (fromV.col === toV.col && fromV.row === toV.row) return;
      const dxValue =
        sqPx > 0
          ? `${Math.round((fromV.col - toV.col) * sqPx)}px`
          : `${(fromV.col - toV.col) * 100}%`;
      const dyValue =
        sqPx > 0
          ? `${Math.round((fromV.row - toV.row) * sqPx)}px`
          : `${(fromV.row - toV.row) * 100}%`;
      moving.push({
        id: `${token}-${originSq}-${destSq}-${color}-${type}`,
        fromCol: fromV.col,
        fromRow: fromV.row,
        toCol: toV.col,
        toRow: toV.row,
        dxValue,
        dyValue,
        toSq: destSq,
        color,
        type,
      });
      maskedSquares.add(destSq);
    };

    const pushGhost = (sq: string, color: Side, type: BoardPieceType) => {
      const v = getVisualColRow(sq);
      ghosts.push({
        id: `ghost-${token}-${sq}-${color}-${type}`,
        col: v.col,
        row: v.row,
        color,
        type,
      });
    };

    let matchedForward = false;
    if (latestLastMove) {
      const destSq = latestLastMove.to;
      const fromSq = latestLastMove.from;
      const destPiece = chess.get(destSq as Square);
      const prevFrom = prevChess.get(fromSq as Square);
      const prevDest = prevChess.get(destSq as Square);

      const isForwardMatch =
        Boolean(destPiece) &&
        Boolean(prevFrom) &&
        prevFrom!.color === destPiece!.color &&
        (prevFrom!.type === destPiece!.type || prevFrom!.type === 'p') &&
        !(prevDest && prevDest.type === destPiece!.type && prevDest.color === destPiece!.color);

      if (isForwardMatch && destPiece && prevFrom) {
        matchedForward = true;
        pushMoving(fromSq, destSq, prevFrom.color as Side, prevFrom.type as BoardPieceType);

        if (prevDest && prevDest.color !== prevFrom.color) {
          pushGhost(destSq, prevDest.color as Side, prevDest.type as BoardPieceType);
        } else if (prevFrom.type === 'p' && fromSq[0] !== destSq[0]) {
          const epSq = `${destSq[0]}${fromSq[1]}`;
          const prevEp = prevChess.get(epSq as Square);
          if (prevEp && prevEp.type === 'p' && prevEp.color !== prevFrom.color && !chess.get(epSq as Square)) {
            pushGhost(epSq, prevEp.color as Side, prevEp.type as BoardPieceType);
          }
        }

        if (destPiece.type === 'k') {
          const fromFile = fromSq.charCodeAt(0) - 97;
          const toFile = destSq.charCodeAt(0) - 97;
          const rank = fromSq[1];
          if (Math.abs(toFile - fromFile) === 2 && rank === destSq[1]) {
            const isKingSide = toFile > fromFile;
            const rookFrom = (isKingSide ? 'h' : 'a') + rank;
            const rookTo = (isKingSide ? 'f' : 'd') + rank;
            pushMoving(rookFrom, rookTo, destPiece.color as Side, 'r');
          }
        }
      }
    }

    if (!matchedForward) {
      interface DiffPiece {
        sq: string;
        color: Side;
        type: BoardPieceType;
      }
      const lost: DiffPiece[] = [];
      const gained: DiffPiece[] = [];

      for (let f = 0; f < 8; f++) {
        for (let r = 0; r < 8; r++) {
          const sq = FILES[f] + RANKS[r];
          const before = prevChess.get(sq as Square);
          const after = chess.get(sq as Square);
          if (before?.color === after?.color && before?.type === after?.type) continue;
          if (before) lost.push({ sq, color: before.color as Side, type: before.type as BoardPieceType });
          if (after) gained.push({ sq, color: after.color as Side, type: after.type as BoardPieceType });
        }
      }

      if (lost.length === 0 || gained.length === 0 || lost.length > 4 || gained.length > 4) {
        setActiveFlight(null);
        return;
      }

      const usedLost = new Set<number>();
      const usedGained = new Set<number>();
      const sqDist = (a: string, b: string) => {
        const df = a.charCodeAt(0) - b.charCodeAt(0);
        const dr = a.charCodeAt(1) - b.charCodeAt(1);
        return df * df + dr * dr;
      };

      const matchPass = (matcher: (l: DiffPiece, g: DiffPiece) => boolean) => {
        for (let gi = 0; gi < gained.length; gi++) {
          if (usedGained.has(gi)) continue;
          let bestLi = -1;
          let bestDist = Infinity;
          for (let li = 0; li < lost.length; li++) {
            if (usedLost.has(li)) continue;
            if (!matcher(lost[li], gained[gi])) continue;
            const d = sqDist(lost[li].sq, gained[gi].sq);
            if (d < bestDist) {
              bestDist = d;
              bestLi = li;
            }
          }
          if (bestLi !== -1) {
            usedLost.add(bestLi);
            usedGained.add(gi);
            pushMoving(lost[bestLi].sq, gained[gi].sq, gained[gi].color, gained[gi].type);
          }
        }
      };

      matchPass((l, g) => l.color === g.color && l.type === g.type);
      matchPass((l, g) => l.color === g.color && (g.type === 'p' || l.type === 'p'));
    }

    if (moving.length === 0) {
      setActiveFlight(null);
      return;
    }

    setActiveFlight({ token, moving, ghosts, maskedSquares });
    flightTimerRef.current = window.setTimeout(() => {
      if (flightTokenRef.current === token) {
        flightTimerRef.current = null;
        setActiveFlight(null);
      }
    }, 320);
  }, [fen, puzzleKey, orientation, editorMode, chess, getVisualColRow]);

  useEffect(() => {
    setUserHighlights({});
    setUserArrows([]);
    setRightDrag(null);
  }, [puzzleKey]);

  const checkedKingSquare = useMemo(() => {
    if (editorMode || !chess || !boardMatrix || !chess.inCheck()) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = boardMatrix[r][f];
        if (cell && cell.type === 'k' && cell.color === turn) {
          return cell.square as string;
        }
      }
    }
    return null;
  }, [editorMode, chess, boardMatrix]);

  const activeOrigin = dragState?.isDragging && !dragState.isEditorDrag ? dragState.from : selectedSquare;

  const isPremoveMode = Boolean(
    !editorMode && !freePlay && !interactive && premoveSide && onPremoveQueue && chess && chess.turn() !== premoveSide
  );

  // Clear pendingPromotion whenever board becomes non-interactive and not accepting premoves
  useEffect(() => {
    if (!interactive && !isPremoveMode && pendingPromotion) {
      clearPromotionImmediate();
    }
  }, [interactive, isPremoveMode, pendingPromotion, clearPromotionImmediate]);

  // Compute legal targets (real move) or pseudo-legal targets (virtual premove chain)
  const legalTargetsMap = useMemo(() => {
    const map = new Map<string, { isCapture: boolean; isPromotion: boolean; isPremove: boolean }>();
    if (editorMode || !activeOrigin || !chess || !fen) return map;

    if (isPremoveMode && premoveSide) {
      const pseudo = getPremovePseudoLegalTargets(
        fen,
        premoveQueue,
        premoveSide,
        activeOrigin,
        premoveVirtualGrid
      );
      pseudo.forEach((info, sq) => {
        map.set(sq, { isCapture: info.isCapture, isPromotion: false, isPremove: true });
      });
      return map;
    }

    if (!interactive) return map;
    try {
      const moves = chess.moves({ square: activeOrigin as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, {
          isCapture: Boolean(m.captured),
          isPromotion: Boolean(m.promotion),
          isPremove: false,
        });
      }
    } catch {
      // Ignore invalid square
    }
    return map;
  }, [
    editorMode,
    chess,
    fen,
    interactive,
    activeOrigin,
    isPremoveMode,
    premoveSide,
    premoveQueue,
    premoveVirtualGrid,
  ]);

  const getSquareFromPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));

      const fileIdx = orientation === 'w' ? col : 7 - col;
      const rankIdx = orientation === 'w' ? row : 7 - row;
      return FILES[fileIdx] + RANKS[rankIdx];
    },
    [orientation]
  );

  const attemptMove = useCallback(
    (from: string, to: string, forcePremove = false, fromDrag = false) => {
      if (editorMode || !chess || !fen) return;

      // Queue premove on waiting side's turn
      if ((isPremoveMode || forcePremove) && premoveSide && onPremoveQueue) {
        const pseudo = getPremovePseudoLegalTargets(
          fen,
          premoveQueue,
          premoveSide,
          from,
          premoveVirtualGrid
        );
        if (!pseudo.has(to)) return;
        const needsPromo = isPremovePromotionMove(
          fen,
          premoveQueue,
          premoveSide,
          from,
          to,
          premoveVirtualGrid
        );
        setSelectedSquare(null);
        if (needsPromo) {
          if (autoQueen) {
            onPremoveQueue({ from, to, promotion: 'q' });
            return;
          }
          const { col, row } = getVisualColRow(to);
          openPromotion({
            from,
            to,
            colIndex: col,
            isTop: row <= 3,
            color: premoveSide,
            isPremove: true,
          });
          return;
        }
        onPremoveQueue({ from, to });
        return;
      }

      if (!interactive) return;
      const moves = chess.moves({ square: from as Square, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return;

      const needsPromotion = matching.some((m) => Boolean(m.promotion));
      if (needsPromotion) {
        setSelectedSquare(null);
        if (autoQueen) {
          if (fromDrag) lastDragMoveRef.current = `${from}-${to}`;
          onMoveAttempt(from, to, 'q');
          return;
        }
        const { col, row } = getVisualColRow(to);
        openPromotion({
          from,
          to,
          colIndex: col,
          isTop: row <= 3,
          color: chess.turn() as Side,
        });
        return;
      }

      setSelectedSquare(null);
      if (fromDrag) lastDragMoveRef.current = `${from}-${to}`;
      onMoveAttempt(from, to);
    },
    [
      editorMode,
      chess,
      fen,
      isPremoveMode,
      premoveSide,
      premoveQueue,
      premoveVirtualGrid,
      onPremoveQueue,
      interactive,
      autoQueen,
      getVisualColRow,
      openPromotion,
      onMoveAttempt,
    ]
  );

  // Keyboard support: Escape clears premoves / dismisses promotion picker; Q/R/B/N promotes.
  // Registered in capture phase so promotion keys cannot leak into global Practice shortcuts.
  useEffect(() => {
    if (!isActive || (!pendingPromotion && premoveQueue.length === 0)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingPromotion) {
          e.preventDefault();
          e.stopImmediatePropagation();
          dismissPromotion();
        } else if (premoveQueue.length > 0 && onPremoveClear) {
          e.preventDefault();
          e.stopImmediatePropagation();
          onPremoveClear();
          setSelectedSquare(null);
        }
        return;
      }
      if (!pendingPromotion || promoGuardActive || isPromoClosing) return;
      const lower = e.key.toLowerCase();
      if (lower === 'q' || lower === 'r' || lower === 'b' || lower === 'n') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const pieceKey = lower as PromotionPiece;
        if (!confirmPromotion || armedPromo === pieceKey) {
          handlePromoConfirm(
            pendingPromotion.from,
            pendingPromotion.to,
            pieceKey,
            pendingPromotion.isPremove
          );
        } else {
          setArmedPromo(pieceKey);
        }
      } else if (confirmPromotion && (e.key === 'Enter' || e.key === ' ') && armedPromo) {
        e.preventDefault();
        e.stopImmediatePropagation();
        handlePromoConfirm(
          pendingPromotion.from,
          pendingPromotion.to,
          armedPromo,
          pendingPromotion.isPremove
        );
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [
    isActive,
    pendingPromotion,
    premoveQueue.length,
    onPremoveClear,
    confirmPromotion,
    armedPromo,
    promoGuardActive,
    isPromoClosing,
    dismissPromotion,
    handlePromoConfirm,
  ]);

  const hasActiveDrag = dragState !== null;

  // Left-click / touch pointer drag lifecycle (zero React re-renders during drag movement)
  useEffect(() => {
    if (!hasActiveDrag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const prev = dragStateRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;

      dragPosRef.current.currentX = e.clientX;
      dragPosRef.current.currentY = e.clientY;

      if (!prev.isDragging) {
        const dx = e.clientX - prev.startX;
        const dy = e.clientY - prev.startY;
        if (Math.hypot(dx, dy) > 5) {
          const next: DragState = { ...prev, isDragging: true };
          dragStateRef.current = next;
          setDragState(next);
        }
        return;
      }

      if (floatingPieceRef.current) {
        const half = prev.squareSize / 2;
        floatingPieceRef.current.style.transform = `translate3d(${e.clientX - half}px, ${
          e.clientY - half
        }px, 0) scale(1.12)`;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const prev = dragStateRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      dragStateRef.current = null;
      setDragState(null);

      if (prev.isEditorDrag) {
        if (prev.isDragging) {
          if (targetSq !== prev.from) {
            onEditorPieceMove?.(prev.from, targetSq);
          }
        } else {
          onEditorSquareClick?.(prev.from);
        }
        return;
      }
      if (prev.isDragging && targetSq && targetSq !== prev.from) {
        attemptMove(prev.from, targetSq, prev.isPremoveDrag, true);
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      const prev = dragStateRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;
      dragStateRef.current = null;
      setDragState(null);
    };

    const handleBlur = () => {
      dragStateRef.current = null;
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', handleBlur);
    };
  }, [hasActiveDrag, getSquareFromPoint, attemptMove, onEditorPieceMove, onEditorSquareClick]);

  const hasRightDrag = rightDrag !== null;

  // Right-click drag lifecycle (arrows & square highlights; right-clicking also clears premoves)
  useEffect(() => {
    if (!hasRightDrag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const prev = rightDragRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      if (!sq || prev.currentTo === sq) return;
      const next: RightDragState = { ...prev, currentTo: sq };
      rightDragRef.current = next;
      setRightDrag(next);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const prev = rightDragRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      rightDragRef.current = null;
      setRightDrag(null);

      const endSq = targetSq ?? prev.currentTo;
      if (endSq === prev.from) {
        setUserHighlights((cur) => {
          const next = { ...cur };
          if (next[prev.from] === prev.color) delete next[prev.from];
          else next[prev.from] = prev.color;
          return next;
        });
      } else {
        setUserArrows((cur) => {
          const existsIdx = cur.findIndex(
            (a) => a.from === prev.from && a.to === endSq && a.color === prev.color
          );
          if (existsIdx !== -1) return cur.filter((_, idx) => idx !== existsIdx);
          const filtered = cur.filter((a) => !(a.from === prev.from && a.to === endSq));
          return [...filtered, { from: prev.from, to: endSq, color: prev.color }];
        });
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      const prev = rightDragRef.current;
      if (!prev || e.pointerId !== prev.pointerId) return;
      rightDragRef.current = null;
      setRightDrag(null);
    };

    const handleBlur = () => {
      rightDragRef.current = null;
      setRightDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', handleBlur);
    };
  }, [hasRightDrag, getSquareFromPoint]);

  const activeSide: Side = freePlay && chess ? (chess.turn() as Side) : playerSide;

  // Store latest values in a ref so handleSquarePointerDown keeps a rock-solid identity for React.memo
  const interactionRef = useRef({
    pendingPromotion,
    editorMode,
    editorCursorMode,
    onEditorSquareErase,
    onEditorSquareClick,
    onSquareClick,
    onPremoveClear,
    premoveQueueLength: premoveQueue.length,
    interactive,
    chess,
    selectedSquare,
    legalTargetsMap,
    activeSide,
    isPremoveMode,
    premoveSide,
    userArrowsLength: userArrows.length,
    userHighlightsLength: Object.keys(userHighlights).length,
    attemptMove,
  });
  interactionRef.current = {
    pendingPromotion,
    editorMode,
    editorCursorMode,
    onEditorSquareErase,
    onEditorSquareClick,
    onSquareClick,
    onPremoveClear,
    premoveQueueLength: premoveQueue.length,
    interactive,
    chess,
    selectedSquare,
    legalTargetsMap,
    activeSide,
    isPremoveMode,
    premoveSide,
    userArrowsLength: userArrows.length,
    userHighlightsLength: Object.keys(userHighlights).length,
    attemptMove,
  };

  const handleSquarePointerDown = useCallback(
    (
      e: React.PointerEvent,
      sq: string,
      piece: { color: Side; type: BoardPieceType } | null
    ) => {
      const s = interactionRef.current;
      if (s.pendingPromotion) return;

      if (s.editorMode) {
        if (e.button === 2) {
          e.preventDefault();
          s.onEditorSquareErase?.(sq);
          return;
        }
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();

        if (s.editorCursorMode === 'move' && piece) {
          const rect = boardRef.current?.getBoundingClientRect();
          const squareSize = rect ? rect.width / 8 : 64;
          dragPosRef.current = { currentX: e.clientX, currentY: e.clientY };
          const next: DragState = {
            pointerId: e.pointerId,
            from: sq,
            piece,
            startX: e.clientX,
            startY: e.clientY,
            isDragging: false,
            squareSize,
            isEditorDrag: true,
          };
          dragStateRef.current = next;
          setDragState(next);
          return;
        }
        s.onEditorSquareClick?.(sq);
        return;
      }

      if (e.button === 2) {
        e.preventDefault();
        // Right-clicking cancels queued premoves first (classic Chess.com/Lichess feel)
        if (s.premoveQueueLength > 0 && s.onPremoveClear) {
          s.onPremoveClear();
          setSelectedSquare(null);
          return;
        }
        const next: RightDragState = {
          pointerId: e.pointerId,
          from: sq,
          currentTo: sq,
          color: getAnnotationColorFromEvent(e),
        };
        rightDragRef.current = next;
        setRightDrag(next);
        return;
      }

      if (e.button !== 0 && e.pointerType === 'mouse') return;

      if (s.userArrowsLength > 0 || s.userHighlightsLength > 0) {
        setUserArrows([]);
        setUserHighlights({});
      }

      if (s.onSquareClick) {
        e.preventDefault();
        s.onSquareClick(sq);
        return;
      }

      if (!s.chess) return;

      // Executing selected move or selected premove
      if (s.selectedSquare && s.legalTargetsMap.has(sq)) {
        e.preventDefault();
        s.attemptMove(s.selectedSquare, sq, s.isPremoveMode, false);
        return;
      }

      // Premove piece pick / drag (waiting side's piece while opponent thinks)
      if (s.isPremoveMode && s.premoveSide && piece && piece.color === s.premoveSide) {
        e.preventDefault();
        const rect = boardRef.current?.getBoundingClientRect();
        const squareSize = rect ? rect.width / 8 : 64;
        setSelectedSquare((prev) => (prev === sq ? null : sq));
        dragPosRef.current = { currentX: e.clientX, currentY: e.clientY };
        const next: DragState = {
          pointerId: e.pointerId,
          from: sq,
          piece,
          startX: e.clientX,
          startY: e.clientY,
          isDragging: false,
          squareSize,
          isPremoveDrag: true,
        };
        dragStateRef.current = next;
        setDragState(next);
        return;
      }

      if (!s.interactive) {
        setSelectedSquare(null);
        return;
      }

      // Normal active-turn piece pick / drag
      if (piece && piece.color === s.activeSide && s.chess.turn() === s.activeSide) {
        e.preventDefault();
        const rect = boardRef.current?.getBoundingClientRect();
        const squareSize = rect ? rect.width / 8 : 64;
        setSelectedSquare((prev) => (prev === sq ? null : sq));
        dragPosRef.current = { currentX: e.clientX, currentY: e.clientY };
        const next: DragState = {
          pointerId: e.pointerId,
          from: sq,
          piece,
          startX: e.clientX,
          startY: e.clientY,
          isDragging: false,
          squareSize,
        };
        dragStateRef.current = next;
        setDragState(next);
      } else {
        setSelectedSquare(null);
      }
    },
    []
  );

  const renderArrowSvg = (
    from: string,
    to: string,
    color: AnnotationColor,
    key: string,
    opacity = 1
  ) => {
    const start = getVisualColRow(from);
    const end = getVisualColRow(to);
    const x1 = start.col * 100 + 50;
    const y1 = start.row * 100 + 50;
    const x2 = end.col * 100 + 50;
    const y2 = end.row * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const strokeColor = ARROW_STROKE[color];

    const dc = Math.abs(end.col - start.col);
    const dr = Math.abs(end.row - start.row);
    const isKnightJump = (dc === 1 && dr === 2) || (dc === 2 && dr === 1);

    const headLen = 30;
    const headWidth = 26;
    const shaftWidth = 14;

    if (isKnightJump) {
      const midX = dc === 2 ? x2 : x1;
      const midY = dc === 2 ? y1 : y2;
      const segDx = x2 - midX;
      const segDy = y2 - midY;
      const segLen = Math.hypot(segDx, segDy) || 1;
      const ux = segDx / segLen;
      const uy = segDy / segLen;
      const tipX = x2 - ux * 6;
      const tipY = y2 - uy * 6;
      const baseX = tipX - ux * headLen;
      const baseY = tipY - uy * headLen;
      const px = -uy;
      const py = ux;
      const startDx = midX - x1;
      const startDy = midY - y1;
      const startLen = Math.hypot(startDx, startDy) || 1;
      const sx = x1 + (startDx / startLen) * 18;
      const sy = y1 + (startDy / startLen) * 18;
      const headPoints = `${tipX},${tipY} ${baseX + px * (headWidth / 2)},${
        baseY + py * (headWidth / 2)
      } ${baseX - px * (headWidth / 2)},${baseY - py * (headWidth / 2)}`;

      return (
        <g key={key} opacity={opacity}>
          <path
            d={`M ${sx} ${sy} L ${midX} ${midY} L ${baseX} ${baseY}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth={shaftWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polygon points={headPoints} fill={strokeColor} />
        </g>
      );
    }

    const len = Math.hypot(dx, dy);
    if (len < 10) return null;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const sx = x1 + ux * 18;
    const sy = y1 + uy * 18;
    const tipX = x2 - ux * 6;
    const tipY = y2 - uy * 6;
    const baseX = tipX - ux * headLen;
    const baseY = tipY - uy * headLen;
    const headPoints = `${tipX},${tipY} ${baseX + px * (headWidth / 2)},${
      baseY + py * (headWidth / 2)
    } ${baseX - px * (headWidth / 2)},${baseY - py * (headWidth / 2)}`;

    return (
      <g key={key} opacity={opacity}>
        <line
          x1={sx}
          y1={sy}
          x2={baseX}
          y2={baseY}
          stroke={strokeColor}
          strokeWidth={shaftWidth}
          strokeLinecap="round"
        />
        <polygon points={headPoints} fill={strokeColor} />
      </g>
    );
  };

  const visualRows = useMemo(
    () => (orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [orientation]
  );
  const visualCols = useMemo(
    () => (orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [orientation]
  );

  const hasAnyArrows =
    !editorMode &&
    (userArrows.length > 0 ||
      (rightDrag !== null && rightDrag.currentTo !== rightDrag.from) ||
      (refutationArrow !== null && refutationArrow !== undefined) ||
      (engineArrows !== undefined && engineArrows.length > 0));

  return (
    <div
      className={`relative w-full aspect-square select-none touch-none overscroll-none ${
        shaking ? 'animate-board-shake' : ''
      }`}
    >
      <div
        ref={boardRef}
        role="grid"
        aria-label={editorMode ? 'Chess board editor' : 'Interactive chessboard'}
        onContextMenu={(e) => e.preventDefault()}
        className="relative grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden touch-none select-none ring-1 ring-black/12 dark:ring-white/12 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.65)]"
      >
        {visualRows.map((rankIdx, visualRow) =>
          visualCols.map((fileIdx, visualCol) => {
            const sq = FILES[fileIdx] + RANKS[rankIdx];
            const isLight = (rankIdx + fileIdx) % 2 === 0;

            let pieceColor: Side | null = null;
            let pieceType: BoardPieceType | null = null;
            if (editorMode && editorGrid) {
              const p = editorGrid[rankIdx]?.[fileIdx];
              if (p) {
                pieceColor = p.color;
                pieceType = p.type;
              }
            } else if (isPremoveMode && premoveVirtualGrid) {
              const p = premoveVirtualGrid[rankIdx]?.[fileIdx];
              if (p) {
                pieceColor = p.color;
                pieceType = p.type;
              }
            } else if (boardMatrix) {
              const cell = boardMatrix[rankIdx][fileIdx];
              if (cell) {
                pieceColor = cell.color as Side;
                pieceType = cell.type as BoardPieceType;
              }
            }

            const legalTarget = !editorMode ? legalTargetsMap.get(sq) : undefined;
            const premoveBadgeVal = premoveHighlightMap.get(sq);
            const isPremoveSq = premoveBadgeVal !== undefined;
            const premoveStepBadge = premoveBadgeVal && premoveBadgeVal > 0 ? premoveBadgeVal : null;

            const isDraggablePiece = Boolean(
              pieceColor &&
                ((editorMode && editorCursorMode === 'move') ||
                  (isPremoveMode && pieceColor === premoveSide) ||
                  (!isPremoveMode && interactive && pieceColor === activeSide))
            );

            const cursorClass = onSquareClick
              ? 'cursor-pointer'
              : isDraggablePiece
              ? 'cursor-grab active:cursor-grabbing'
              : editorMode || legalTarget
              ? 'cursor-pointer'
              : 'cursor-default';

            return (
              <BoardSquare
                key={sq}
                sq={sq}
                rankLabel={RANKS[rankIdx]}
                fileLabel={FILES[fileIdx]}
                isLight={isLight}
                boardStyle={boardStyle}
                pieceColor={pieceColor}
                pieceType={pieceType}
                isSelected={!editorMode && selectedSquare === sq}
                isLastMove={Boolean(!editorMode && lastMove && (lastMove.from === sq || lastMove.to === sq))}
                isCorrectSq={Boolean(!editorMode && feedback?.type === 'correct' && (feedback.from === sq || feedback.to === sq))}
                isWrongSq={Boolean(!editorMode && feedback?.type === 'wrong' && (feedback.from === sq || feedback.to === sq))}
                isHintFrom={!editorMode && hintFrom === sq}
                isHintTo={!editorMode && hintTo === sq}
                isCheckedKing={!editorMode && checkedKingSquare === sq}
                isPremoveSq={isPremoveSq}
                premoveStepBadge={premoveStepBadge}
                userMark={!editorMode ? userHighlights[sq] : undefined}
                lessonMark={lessonHighlightMap.get(sq)}
                hasLegalTarget={Boolean(legalTarget)}
                isLegalCapture={Boolean(legalTarget?.isCapture)}
                isPremoveTarget={Boolean(legalTarget?.isPremove)}
                isBeingDragged={Boolean(dragState?.isDragging && dragState.from === sq)}
                isMaskedForFlight={Boolean(activeFlight?.maskedSquares.has(sq))}
                showRankLabel={!hideCoordinates && visualCol === 0}
                showFileLabel={!hideCoordinates && visualRow === 7}
                cursorClass={cursorClass}
                onPointerDown={handleSquarePointerDown}
              />
            );
          })
        )}

        {activeFlight && (
          <BoardFlightLayer flight={activeFlight} onComplete={handleFlightComplete} />
        )}

        {hasAnyArrows && (
          <svg
            viewBox="0 0 800 800"
            className="pointer-events-none absolute inset-0 z-20 w-full h-full"
            aria-hidden="true"
          >
            {engineArrows?.map((arrow, idx) =>
              renderArrowSvg(
                arrow.from,
                arrow.to,
                arrow.color,
                `engine-${idx}-${arrow.from}-${arrow.to}`,
                arrow.opacity ?? 0.86
              )
            )}
            {refutationArrow &&
              renderArrowSvg(
                refutationArrow.from,
                refutationArrow.to,
                'rose',
                `refute-${refutationArrow.from}-${refutationArrow.to}`,
                0.92
              )}
            {userArrows.map((arrow) =>
              renderArrowSvg(
                arrow.from,
                arrow.to,
                arrow.color,
                `${arrow.from}-${arrow.to}-${arrow.color}`
              )
            )}
            {rightDrag &&
              rightDrag.currentTo !== rightDrag.from &&
              renderArrowSvg(
                rightDrag.from,
                rightDrag.currentTo,
                rightDrag.color,
                'preview-arrow',
                0.65
              )}
          </svg>
        )}

        {!editorMode && moveBadge && (() => {
          const { col, row } = getVisualColRow(moveBadge.square);
          if (col < 0 || col > 7 || row < 0 || row > 7) return null;
          const meta = CLASSIFICATION_META[moveBadge.classification];
          return (
            <div
              key={`badge-${moveBadge.square}-${moveBadge.classification}`}
              title={meta.label}
              style={{
                left: `${col * 12.5 + 8.15}%`,
                top: `${row * 12.5 + 0.4}%`,
                width: '3.95%',
                height: '3.95%',
              }}
              className="pointer-events-none absolute z-30 flex items-center justify-center drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)] animate-subtle-pop"
            >
              <MoveIcon
                classification={moveBadge.classification}
                withBorder={true}
                className="w-full h-full"
              />
            </div>
          );
        })()}

        {loading && (
          <div
            role="status"
            aria-label="Loading puzzle"
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/10 dark:bg-black/22"
          >
            <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-white/85 dark:bg-[#161B22]/85 backdrop-blur-sm shadow-lg ring-1 ring-black/10 dark:ring-white/12">
              <Loader2 className="w-5 h-5 text-[#2F6F4E] dark:text-emerald-400 animate-spin motion-reduce:animate-none" />
            </div>
          </div>
        )}

        {pendingPromotion && (
          <PromotionPicker
            pending={pendingPromotion}
            confirmPromotion={confirmPromotion}
            armedPromo={armedPromo}
            promoGuardActive={promoGuardActive}
            isPromoClosing={isPromoClosing}
            onDismiss={dismissPromotion}
            onArm={setArmedPromo}
            onConfirm={handlePromoConfirm}
          />
        )}
      </div>

      {/* Floating dragged piece (portaled to body so ancestor transforms never offset fixed positioning) */}
      {dragState?.isDragging &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={floatingPieceRef}
            className="pointer-events-none fixed top-0 left-0 z-50 drop-shadow-[0_12px_18px_rgba(0,0,0,0.34)]"
            style={{
              width: dragState.squareSize,
              height: dragState.squareSize,
              transform: `translate3d(${dragPosRef.current.currentX - dragState.squareSize / 2}px, ${
                dragPosRef.current.currentY - dragState.squareSize / 2
              }px, 0) scale(1.12)`,
              willChange: 'transform',
            }}
          >
            <ChessPiece
              color={dragState.piece.color}
              type={dragState.piece.type}
              className="w-full h-full"
            />
          </div>,
          document.body
        )}
    </div>
  );
});

ChessBoard.displayName = 'ChessBoard';
