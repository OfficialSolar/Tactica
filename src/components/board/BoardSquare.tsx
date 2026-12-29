import React from 'react';
import { BoardStyle, Side } from '../../types/chess';
import { ChessPiece } from '../ChessPieces';
import { BoardPieceType } from './BoardFlightLayer';

export type BoardMarkColor = 'amber' | 'emerald' | 'rose' | 'sky';

const SQUARE_MARK_BG: Record<BoardMarkColor, string> = {
  amber: 'bg-amber-500/42',
  emerald: 'bg-emerald-500/40',
  rose: 'bg-red-500/45',
  sky: 'bg-sky-500/40',
};

const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const ASSETS_BOARD_URL = `${BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`}assets/board/`;
const BROWN_TILESET_URL = `${ASSETS_BOARD_URL}brown_tileset.svg`;
const BLUE_TILESET_URL = `${ASSETS_BOARD_URL}blue_tileset.svg`;

const BROWN_LIGHT_STYLE: React.CSSProperties = {
  backgroundImage: `url(${BROWN_TILESET_URL})`,
  backgroundSize: '200% 100%',
  backgroundPosition: '0% 0%',
  backgroundRepeat: 'no-repeat',
};

const BROWN_DARK_STYLE: React.CSSProperties = {
  backgroundImage: `url(${BROWN_TILESET_URL})`,
  backgroundSize: '200% 100%',
  backgroundPosition: '100% 0%',
  backgroundRepeat: 'no-repeat',
};

const BLUE_LIGHT_STYLE: React.CSSProperties = {
  backgroundImage: `url(${BLUE_TILESET_URL})`,
  backgroundSize: '200% 100%',
  backgroundPosition: '0% 0%',
  backgroundRepeat: 'no-repeat',
};

const BLUE_DARK_STYLE: React.CSSProperties = {
  backgroundImage: `url(${BLUE_TILESET_URL})`,
  backgroundSize: '200% 100%',
  backgroundPosition: '100% 0%',
  backgroundRepeat: 'no-repeat',
};

interface BoardSquareProps {
  sq: string;
  rankLabel: string;
  fileLabel: string;
  isLight: boolean;
  boardStyle: BoardStyle;
  pieceColor: Side | null;
  pieceType: BoardPieceType | null;
  isSelected: boolean;
  isLastMove: boolean;
  isCorrectSq: boolean;
  isWrongSq: boolean;
  isHintFrom: boolean;
  isHintTo: boolean;
  isCheckedKing: boolean;
  isPremoveSq: boolean;
  premoveStepBadge: number | null;
  userMark: BoardMarkColor | undefined;
  lessonMark: BoardMarkColor | undefined;
  hasLegalTarget: boolean;
  isLegalCapture: boolean;
  isPremoveTarget: boolean;
  isBeingDragged: boolean;
  isMaskedForFlight: boolean;
  showRankLabel: boolean;
  showFileLabel: boolean;
  cursorClass: string;
  onPointerDown: (
    e: React.PointerEvent,
    sq: string,
    piece: { color: Side; type: BoardPieceType } | null
  ) => void;
}

export const BoardSquare: React.FC<BoardSquareProps> = React.memo(
  ({
    sq,
    rankLabel,
    fileLabel,
    isLight,
    boardStyle,
    pieceColor,
    pieceType,
    isSelected,
    isLastMove,
    isCorrectSq,
    isWrongSq,
    isHintFrom,
    isHintTo,
    isCheckedKing,
    isPremoveSq,
    premoveStepBadge,
    userMark,
    lessonMark,
    hasLegalTarget,
    isLegalCapture,
    isPremoveTarget,
    isBeingDragged,
    isMaskedForFlight,
    showRankLabel,
    showFileLabel,
    cursorClass,
    onPointerDown,
  }) => {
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
        ? isLight
          ? BROWN_LIGHT_STYLE
          : BROWN_DARK_STYLE
        : boardStyle === 'blue'
        ? isLight
          ? BLUE_LIGHT_STYLE
          : BLUE_DARK_STYLE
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

    const piece = pieceColor && pieceType ? { color: pieceColor, type: pieceType } : null;

    return (
      <div
        role="gridcell"
        aria-label={sq}
        style={squareStyle}
        onPointerDown={(e) => onPointerDown(e, sq, piece)}
        className={`relative flex items-center justify-center touch-none select-none ${squareClass} ${cursorClass}`}
      >
        {/* Opponent / last move highlight */}
        {isLastMove && !isCorrectSq && !isWrongSq && (
          <div className="pointer-events-none absolute inset-0 bg-[#E6D25C]/45 dark:bg-[#DFC952]/40" />
        )}

        {/* Queued premove highlight (distinct cool sky/indigo tint) */}
        {isPremoveSq && !isCorrectSq && !isWrongSq && (
          <div className="pointer-events-none absolute inset-0 bg-[#0EA5E9]/38 dark:bg-[#38BDF8]/36 ring-inset ring-1 ring-[#0284C7]/45" />
        )}

        {/* Lesson / coach key-square highlight */}
        {lessonMark && !isCorrectSq && !isWrongSq && (
          <div className={`pointer-events-none absolute inset-0 ${SQUARE_MARK_BG[lessonMark]}`} />
        )}

        {/* User right-click square highlight */}
        {userMark && (
          <div className={`pointer-events-none absolute inset-0 ${SQUARE_MARK_BG[userMark]}`} />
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
            className="pointer-events-none absolute inset-0 animate-check-pulse"
            style={{
              background:
                'radial-gradient(circle, rgba(220,38,38,0.72) 0%, rgba(220,38,38,0.3) 55%, transparent 78%)',
            }}
          />
        )}

        {/* Coordinates */}
        {showRankLabel && (
          <span
            className={`pointer-events-none absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold tracking-tight leading-none opacity-90 ${coordColor}`}
          >
            {rankLabel}
          </span>
        )}
        {showFileLabel && (
          <span
            className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold tracking-tight leading-none opacity-90 ${coordColor}`}
          >
            {fileLabel}
          </span>
        )}

        {/* Multi-move premove sequence badge */}
        {premoveStepBadge !== null && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 right-0.5 z-20 min-w-[16px] h-4 px-1 rounded-full bg-[#0284C7] dark:bg-sky-500 text-white text-[9px] font-mono font-bold tabular-nums flex items-center justify-center shadow-xs animate-subtle-pop"
          >
            {premoveStepBadge}
          </span>
        )}

        {/* Chess piece (masked via opacity-0 while flying on the floating overlay layer) */}
        {piece && !isBeingDragged && (
          <div
            className={`pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-transform duration-150 ${
              isMaskedForFlight ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <ChessPiece
              color={piece.color}
              type={piece.type}
              className="w-[87%] h-[87%] pointer-events-none"
            />
          </div>
        )}

        {/* Legal / premove target indicator */}
        {hasLegalTarget && !isLegalCapture && (
          <span
            className={`pointer-events-none relative z-20 w-[28%] h-[28%] rounded-full animate-subtle-pop ${
              isPremoveTarget ? 'bg-[#0284C7]/50 dark:bg-sky-400/58' : 'bg-black/22 dark:bg-black/32'
            }`}
          />
        )}
        {hasLegalTarget && isLegalCapture && (
          <span
            className={`pointer-events-none absolute inset-[6%] z-20 rounded-full border-[4px] sm:border-[5px] animate-subtle-pop ${
              isPremoveTarget
                ? 'border-[#0284C7]/58 dark:border-sky-400/62'
                : 'border-black/24 dark:border-black/34'
            }`}
          />
        )}
      </div>
    );
  }
);

BoardSquare.displayName = 'BoardSquare';
