import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Chess, Square } from 'chess.js';
import { BoardStyle, MoveClassification, PromotionPiece, Side } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/moveClassification';
import { EditorGrid } from '../utils/boardEditor';
import { ChessPiece } from './ChessPieces';
import { MoveIcon } from './MoveIcon';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const BROWN_TILESET_URL = '/assets/aistudio/brown_tileset.png_7c285af8.png';

export type AnnotationColor = 'amber' | 'emerald' | 'rose' | 'sky';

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
  rose: 'rgba(225, 29, 72, 0.84)',
  sky: 'rgba(14, 165, 233, 0.82)',
};

const SQUARE_MARK_BG: Record<AnnotationColor, string> = {
  amber: 'bg-amber-500/42',
  emerald: 'bg-emerald-500/40',
  rose: 'bg-rose-500/44',
  sky: 'bg-sky-500/40',
};

export interface SquareHighlight {
  from: string;
  to: string;
  type: 'last' | 'correct' | 'wrong';
}

interface ChessBoardProps {
  fen: string;
  puzzleKey?: string;
  orientation: Side;
  boardStyle: BoardStyle;
  interactive: boolean;
  freePlay?: boolean;
  playerSide: Side;
  lastMove?: { from: string; to: string } | null;
  feedback?: { from: string; to: string; type: 'correct' | 'wrong' } | null;
  hintFrom?: string | null;
  hintTo?: string | null;
  refutationArrow?: { from: string; to: string } | null;
  engineArrows?: BoardArrowOverlay[];
  moveBadge?: { square: string; classification: MoveClassification } | null;
  shaking?: boolean;
  onMoveAttempt: (from: string, to: string, promotion?: PromotionPiece) => void;
  // Optional Board Editor mode
  editorMode?: boolean;
  editorGrid?: EditorGrid;
  editorCursorMode?: 'place' | 'move' | 'erase';
  onEditorSquareClick?: (sq: string) => void;
  onEditorPieceMove?: (from: string, to: string | null) => void;
  onEditorSquareErase?: (sq: string) => void;
}

interface DragState {
  from: string;
  piece: { color: Side; type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' };
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  isDragging: boolean;
  squareSize: number;
  isEditorDrag?: boolean;
}

interface RightDragState {
  from: string;
  currentTo: string;
  color: AnnotationColor;
}

interface PendingPromotion {
  from: string;
  to: string;
  colIndex: number; // 0..7 in visual coordinates
  isTop: boolean;
  color: Side;
}

function getAnnotationColorFromEvent(e: React.PointerEvent | PointerEvent): AnnotationColor {
  if (e.shiftKey) return 'rose';
  if (e.altKey) return 'sky';
  if (e.ctrlKey || e.metaKey) return 'emerald';
  return 'amber';
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  puzzleKey,
  orientation,
  boardStyle,
  interactive,
  freePlay = false,
  playerSide,
  lastMove,
  feedback,
  hintFrom,
  hintTo,
  refutationArrow,
  engineArrows,
  moveBadge,
  shaking,
  onMoveAttempt,
  editorMode = false,
  editorGrid,
  editorCursorMode = 'place',
  onEditorSquareClick,
  onEditorPieceMove,
  onEditorSquareErase,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  // User right-click calculation annotations (square highlights & SVG arrows)
  const [userHighlights, setUserHighlights] = useState<Record<string, AnnotationColor>>({});
  const [userArrows, setUserArrows] = useState<BoardArrow[]>([]);
  const [rightDrag, setRightDrag] = useState<RightDragState | null>(null);

  // Parse board state and legal moves from FEN (when not in Board Editor mode)
  const chess = useMemo(() => {
    if (editorMode) return null;
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen, editorMode]);

  const boardMatrix = useMemo(() => (chess ? chess.board() : null), [chess]);

  // Clear selection/promotion whenever FEN or editorMode changes
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setDragState(null);
  }, [fen, editorMode]);

  // Clear user calculation annotations whenever the puzzle/position key changes
  useEffect(() => {
    setUserHighlights({});
    setUserArrows([]);
    setRightDrag(null);
  }, [puzzleKey]);

  // Find king square if side to move is in check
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

  // Legal target squares for currently active piece (selected or dragged)
  const activeOrigin = dragState?.isDragging && !dragState.isEditorDrag ? dragState.from : selectedSquare;

  const legalTargetsMap = useMemo(() => {
    const map = new Map<string, { isCapture: boolean; isPromotion: boolean }>();
    if (editorMode || !interactive || !activeOrigin || !chess) return map;
    try {
      const moves = chess.moves({ square: activeOrigin as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, {
          isCapture: Boolean(m.captured),
          isPromotion: Boolean(m.promotion),
        });
      }
    } catch {
      // Ignore invalid square
    }
    return map;
  }, [editorMode, chess, interactive, activeOrigin]);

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
    (from: string, to: string) => {
      if (editorMode || !interactive || !chess) return;
      const moves = chess.moves({ square: from as Square, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (matching.length === 0) return;

      const needsPromotion = matching.some((m) => Boolean(m.promotion));
      if (needsPromotion) {
        const { col, row } = getVisualColRow(to);
        setPendingPromotion({
          from,
          to,
          colIndex: col,
          isTop: row <= 3,
          color: chess.turn() as Side,
        });
        setSelectedSquare(null);
        return;
      }

      setSelectedSquare(null);
      onMoveAttempt(from, to);
    },
    [editorMode, chess, interactive, getVisualColRow, onMoveAttempt]
  );

  // Close promotion modal on Escape
  useEffect(() => {
    if (!pendingPromotion) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingPromotion(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingPromotion]);

  // Left-click pointer drag lifecycle (moving pieces in game OR repositioning in Board Editor)
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      setDragState((prev) => {
        if (!prev) return null;
        const dx = e.clientX - prev.startX;
        const dy = e.clientY - prev.startY;
        const movedEnough = prev.isDragging || Math.hypot(dx, dy) > 5;
        return {
          ...prev,
          currentX: e.clientX,
          currentY: e.clientY,
          isDragging: movedEnough,
        };
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      setDragState((prev) => {
        if (!prev) return null;
        if (prev.isEditorDrag) {
          if (prev.isDragging) {
            if (targetSq !== prev.from) {
              queueMicrotask(() => onEditorPieceMove?.(prev.from, targetSq));
            }
          } else {
            // Simple click in editor mode
            queueMicrotask(() => onEditorSquareClick?.(prev.from));
          }
          return null;
        }
        if (prev.isDragging && targetSq && targetSq !== prev.from) {
          queueMicrotask(() => attemptMove(prev.from, targetSq));
        }
        return null;
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState !== null, getSquareFromPoint, attemptMove, onEditorPieceMove, onEditorSquareClick]);

  // Right-click drag lifecycle (calculation arrows & square highlights)
  useEffect(() => {
    if (!rightDrag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const sq = getSquareFromPoint(e.clientX, e.clientY);
      if (!sq) return;
      setRightDrag((prev) => (prev && prev.currentTo !== sq ? { ...prev, currentTo: sq } : prev));
    };

    const handlePointerUp = (e: PointerEvent) => {
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      setRightDrag((prev) => {
        if (!prev) return null;
        const endSq = targetSq ?? prev.currentTo;
        if (endSq === prev.from) {
          setUserHighlights((cur) => {
            const next = { ...cur };
            if (next[prev.from] === prev.color) {
              delete next[prev.from];
            } else {
              next[prev.from] = prev.color;
            }
            return next;
          });
        } else {
          setUserArrows((cur) => {
            const existsIdx = cur.findIndex(
              (a) => a.from === prev.from && a.to === endSq && a.color === prev.color
            );
            if (existsIdx !== -1) {
              return cur.filter((_, idx) => idx !== existsIdx);
            }
            const filtered = cur.filter((a) => !(a.from === prev.from && a.to === endSq));
            return [...filtered, { from: prev.from, to: endSq, color: prev.color }];
          });
        }
        return null;
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [rightDrag !== null, getSquareFromPoint]);

  const handleSquarePointerDown = (
    e: React.PointerEvent,
    sq: string,
    piece: { color: Side; type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' } | null
  ) => {
    if (pendingPromotion) return;

    // Board Editor interactions
    if (editorMode) {
      if (e.button === 2) {
        e.preventDefault();
        onEditorSquareErase?.(sq);
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();

      // In 'move' mode (or dragging an existing piece), allow free repositioning across board (drag off-board deletes)
      if (editorCursorMode === 'move' && piece) {
        const rect = boardRef.current?.getBoundingClientRect();
        const squareSize = rect ? rect.width / 8 : 64;
        setDragState({
          from: sq,
          piece,
          startX: e.clientX,
          startY: e.clientY,
          currentX: e.clientX,
          currentY: e.clientY,
          isDragging: false,
          squareSize,
          isEditorDrag: true,
        });
        return;
      }

      onEditorSquareClick?.(sq);
      return;
    }

    // Right mouse button: start calculation arrow or square highlight
    if (e.button === 2) {
      e.preventDefault();
      setRightDrag({
        from: sq,
        currentTo: sq,
        color: getAnnotationColorFromEvent(e),
      });
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Any left-click clears drawn calculation arrows & highlights
    if (userArrows.length > 0 || Object.keys(userHighlights).length > 0) {
      setUserArrows([]);
      setUserHighlights({});
    }

    if (!interactive || !chess) return;

    // If a piece is already selected and user clicks a legal destination square, execute immediately
    if (selectedSquare && legalTargetsMap.has(sq)) {
      e.preventDefault();
      attemptMove(selectedSquare, sq);
      return;
    }

    const activeSide: Side = freePlay ? (chess.turn() as Side) : playerSide;

    // If clicking a movable piece, select it and arm pointer drag
    if (piece && piece.color === activeSide && chess.turn() === activeSide) {
      e.preventDefault();
      const rect = boardRef.current?.getBoundingClientRect();
      const squareSize = rect ? rect.width / 8 : 64;

      setSelectedSquare((prev) => (prev === sq ? null : sq));
      setDragState({
        from: sq,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        isDragging: false,
        squareSize,
      });
    } else {
      setSelectedSquare(null);
    }
  };

  // Build SVG geometry for straight and Knight L-bend arrows in 0..800 board coordinates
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

  const visualRows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const visualCols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const activeSide: Side = freePlay && chess ? (chess.turn() as Side) : playerSide;

  const hasAnyArrows =
    !editorMode &&
    (userArrows.length > 0 ||
      (rightDrag !== null && rightDrag.currentTo !== rightDrag.from) ||
      (refutationArrow !== null && refutationArrow !== undefined) ||
      (engineArrows !== undefined && engineArrows.length > 0));

  return (
    <div
      className={`relative w-full aspect-square select-none touch-none ${
        shaking ? 'animate-board-shake' : ''
      }`}
    >
      <div
        ref={boardRef}
        role="grid"
        aria-label={editorMode ? 'Chess board editor' : 'Interactive chessboard'}
        onContextMenu={(e) => e.preventDefault()}
        className="relative grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden ring-1 ring-black/12 dark:ring-white/12 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.65)]"
      >
        {visualRows.map((rankIdx, visualRow) =>
          visualCols.map((fileIdx, visualCol) => {
            const sq = FILES[fileIdx] + RANKS[rankIdx];
            const isLight = (rankIdx + fileIdx) % 2 === 0;

            let piece: { color: Side; type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' } | null = null;
            if (editorMode && editorGrid) {
              piece = editorGrid[rankIdx]?.[fileIdx] ?? null;
            } else if (boardMatrix) {
              const cell = boardMatrix[rankIdx][fileIdx];
              if (cell) {
                piece = {
                  color: cell.color as Side,
                  type: cell.type as 'p' | 'n' | 'b' | 'r' | 'q' | 'k',
                };
              }
            }

            const isSelected = !editorMode && selectedSquare === sq;
            const isLastMove = !editorMode && lastMove && (lastMove.from === sq || lastMove.to === sq);
            const isCorrectSq =
              !editorMode && feedback?.type === 'correct' && (feedback.from === sq || feedback.to === sq);
            const isWrongSq =
              !editorMode && feedback?.type === 'wrong' && (feedback.from === sq || feedback.to === sq);
            const isHintFrom = !editorMode && hintFrom === sq;
            const isHintTo = !editorMode && hintTo === sq;
            const isCheckedKing = !editorMode && checkedKingSquare === sq;
            const userMark = !editorMode ? userHighlights[sq] : undefined;
            const legalTarget = !editorMode ? legalTargetsMap.get(sq) : undefined;
            const isBeingDragged = dragState?.isDragging && dragState.from === sq;

            const showRankLabel = visualCol === 0;
            const showFileLabel = visualRow === 7;

            const squareClass =
              boardStyle === 'green'
                ? isLight
                  ? 'bg-[#EEEED2]'
                  : 'bg-[#769656]'
                : boardStyle === 'blue'
                ? isLight
                  ? 'bg-[#DEE8F2] dark:bg-[#D5E1EC]'
                  : 'bg-[#4D7EA8] dark:bg-[#416D93]'
                : isLight
                ? 'bg-[#E8D0AC]'
                : 'bg-[#AD7B52]';

            const squareStyle: React.CSSProperties | undefined =
              boardStyle === 'brown'
                ? {
                    backgroundImage: `url(${BROWN_TILESET_URL})`,
                    backgroundSize: '200% 100%',
                    backgroundPosition: isLight ? '0% 0%' : '100% 0%',
                    backgroundRepeat: 'no-repeat',
                  }
                : undefined;

            const coordColor =
              boardStyle === 'green'
                ? isLight
                  ? 'text-[#5C7A40]'
                  : 'text-[#EEEED2]/95'
                : boardStyle === 'blue'
                ? isLight
                  ? 'text-[#396184]'
                  : 'text-[#EEF4FA]/95'
                : isLight
                ? 'text-[#8C5D38]'
                : 'text-[#F5E4CA]/95';

            const cursorClass = editorMode
              ? editorCursorMode === 'move' && piece
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
              : interactive && piece && piece.color === activeSide
              ? 'cursor-grab active:cursor-grabbing'
              : legalTarget
              ? 'cursor-pointer'
              : 'cursor-default';

            return (
              <div
                key={sq}
                role="gridcell"
                aria-label={sq}
                style={squareStyle}
                onPointerDown={(e) => handleSquarePointerDown(e, sq, piece)}
                className={`relative flex items-center justify-center ${squareClass} ${cursorClass}`}
              >
                {/* Opponent / last move highlight */}
                {isLastMove && !isCorrectSq && !isWrongSq && (
                  <div className="pointer-events-none absolute inset-0 bg-[#E6D25C]/45 dark:bg-[#DFC952]/40" />
                )}

                {/* User right-click square highlight */}
                {userMark && (
                  <div
                    className={`pointer-events-none absolute inset-0 ${SQUARE_MARK_BG[userMark]}`}
                  />
                )}

                {/* Selected piece highlight */}
                {isSelected && (
                  <div className="pointer-events-none absolute inset-0 bg-[#4A8B6F]/35 ring-inset ring-2 ring-[#2D6A4F]/70" />
                )}

                {/* Feedback highlights */}
                {isCorrectSq && (
                  <div className="pointer-events-none absolute inset-0 bg-emerald-500/40 transition-opacity duration-150" />
                )}
                {isWrongSq && (
                  <div className="pointer-events-none absolute inset-0 bg-rose-500/45 transition-opacity duration-150" />
                )}

                {/* Hint highlights */}
                {isHintFrom && (
                  <div className="pointer-events-none absolute inset-1 rounded-md ring-[3px] ring-sky-500 dark:ring-sky-400 bg-sky-500/18 animate-subtle-pop" />
                )}
                {isHintTo && (
                  <div className="pointer-events-none absolute inset-1 rounded-md ring-[3px] ring-sky-500/90 dark:ring-sky-400/90 bg-sky-500/25 animate-subtle-pop" />
                )}

                {/* King in check glow */}
                {isCheckedKing && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.68) 0%, rgba(220,38,38,0.28) 55%, transparent 78%)',
                    }}
                  />
                )}

                {/* Coordinates */}
                {showRankLabel && (
                  <span
                    className={`pointer-events-none absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-semibold leading-none ${coordColor}`}
                  >
                    {RANKS[rankIdx]}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-semibold leading-none ${coordColor}`}
                  >
                    {FILES[fileIdx]}
                  </span>
                )}

                {/* Chess piece */}
                {piece && !isBeingDragged && (
                  <ChessPiece
                    color={piece.color}
                    type={piece.type}
                    className="relative z-10 w-[86%] h-[86%] pointer-events-none transition-transform duration-150 ease-out"
                  />
                )}

                {/* Legal target indicator */}
                {legalTarget && !legalTarget.isCapture && (
                  <span className="pointer-events-none relative z-20 w-[28%] h-[28%] rounded-full bg-black/22 dark:bg-black/32" />
                )}
                {legalTarget && legalTarget.isCapture && (
                  <span className="pointer-events-none absolute inset-[6%] z-20 rounded-full border-[4px] sm:border-[5px] border-black/24 dark:border-black/34" />
                )}
              </div>
            );
          })
        )}

        {/* SVG Overlay for Engine Best-Move Arrows, Refutation Arrows & Right-Click User Arrows */}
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

        {/* On-piece Chess.com-style move icon nestled strictly inside the top-right corner of the destination square */}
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

        {/* Inline promotion picker */}
        {pendingPromotion && (
          <div
            className="absolute inset-0 z-30 bg-black/25 backdrop-blur-[1px]"
            onPointerDown={() => setPendingPromotion(null)}
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: `${pendingPromotion.colIndex * 12.5}%`,
                top: pendingPromotion.isTop ? '0%' : undefined,
                bottom: pendingPromotion.isTop ? undefined : '0%',
                width: '12.5%',
              }}
              className="absolute flex flex-col bg-white dark:bg-[#1C2128] rounded-lg shadow-xl ring-1 ring-black/15 dark:ring-white/15 overflow-hidden animate-subtle-pop"
            >
              {(['q', 'r', 'b', 'n'] as PromotionPiece[]).map((promoType) => (
                <button
                  key={promoType}
                  type="button"
                  aria-label={`Promote to ${
                    promoType === 'q'
                      ? 'Queen'
                      : promoType === 'r'
                      ? 'Rook'
                      : promoType === 'b'
                      ? 'Bishop'
                      : 'Knight'
                  }`}
                  onClick={() => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    onMoveAttempt(from, to, promoType);
                  }}
                  className="aspect-square w-full flex items-center justify-center hover:bg-emerald-500/15 dark:hover:bg-emerald-400/20 focus-visible:outline-none focus-visible:bg-emerald-500/20 transition-colors cursor-pointer"
                >
                  <ChessPiece
                    color={pendingPromotion.color}
                    type={promoType}
                    className="w-[84%] h-[84%]"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Floating dragged piece (fixed layer, compositor-only transform) */}
      {dragState?.isDragging && (
        <div
          className="pointer-events-none fixed top-0 left-0 z-50"
          style={{
            width: dragState.squareSize,
            height: dragState.squareSize,
            transform: `translate3d(${dragState.currentX - dragState.squareSize / 2}px, ${
              dragState.currentY - dragState.squareSize / 2
            }px, 0) scale(1.12)`,
            willChange: 'transform',
          }}
        >
          <ChessPiece
            color={dragState.piece.color}
            type={dragState.piece.type}
            className="w-full h-full"
          />
        </div>
      )}
    </div>
  );
};
