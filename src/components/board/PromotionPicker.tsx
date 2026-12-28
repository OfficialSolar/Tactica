import React from 'react';
import { Check } from 'lucide-react';
import { PromotionPiece, Side } from '../../types/chess';
import { ChessPiece } from '../ChessPieces';

export interface PendingPromotion {
  from: string;
  to: string;
  colIndex: number; // 0..7 in visual coordinates
  isTop: boolean;
  color: Side;
  isPremove?: boolean;
}

const PROMO_LABELS: Record<PromotionPiece, string> = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
};

const PROMO_PIECES_TOP: PromotionPiece[] = ['q', 'r', 'b', 'n'];
const PROMO_PIECES_BOTTOM: PromotionPiece[] = ['n', 'b', 'r', 'q'];

interface PromotionPickerProps {
  pending: PendingPromotion;
  confirmPromotion: boolean;
  armedPromo: PromotionPiece | null;
  promoGuardActive: boolean;
  isPromoClosing: boolean;
  onDismiss: () => void;
  onArm: (piece: PromotionPiece) => void;
  onConfirm: (from: string, to: string, piece: PromotionPiece, isPremove?: boolean) => void;
}

export const PromotionPicker: React.FC<PromotionPickerProps> = React.memo(
  ({
    pending,
    confirmPromotion,
    armedPromo,
    promoGuardActive,
    isPromoClosing,
    onDismiss,
    onArm,
    onConfirm,
  }) => {
    const isRightEdge = pending.colIndex === 7;
    const isLeftEdge = pending.colIndex === 0;
    const colCenterPct = pending.colIndex * 12.5 + 6.25;
    const cardWidthPct = 16.5;
    const clampedLeftPct = Math.min(100 - cardWidthPct - 1, Math.max(1, colCenterPct - cardWidthPct / 2));
    const promoPieces = pending.isTop ? PROMO_PIECES_TOP : PROMO_PIECES_BOTTOM;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose promotion piece"
        onContextMenu={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        className={`absolute inset-0 z-30 bg-black/45 chess-piece-static select-none ${
          isPromoClosing ? 'animate-promo-backdrop-out' : 'animate-promo-backdrop-in'
        }`}
        onPointerDown={() => {
          if (!promoGuardActive) onDismiss();
        }}
      >
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          onDragStart={(e) => e.preventDefault()}
          style={{
            left: isRightEdge ? undefined : isLeftEdge ? '1%' : `${clampedLeftPct}%`,
            right: isRightEdge ? '1%' : undefined,
            top: pending.isTop ? '1%' : undefined,
            bottom: pending.isTop ? undefined : '1%',
            width: `${cardWidthPct}%`,
            minWidth: '56px',
            maxWidth: '88px',
            transformOrigin: pending.isTop ? 'top center' : 'bottom center',
          }}
          className={`absolute flex flex-col bg-[#FFFFFF] dark:bg-[#161B22] opacity-100 rounded-[10px] border border-[#D0D7DE] dark:border-[#30363D] shadow-[0_16px_38px_-8px_rgba(0,0,0,0.52)] overflow-hidden divide-y divide-[#E5E7EB] dark:divide-[#2A323E] chess-piece-static select-none ${
            isPromoClosing
              ? pending.isTop
                ? 'animate-promo-fold-out'
                : 'animate-promo-fold-out-bottom'
              : pending.isTop
              ? 'animate-promo-unfold'
              : 'animate-promo-unfold-bottom'
          }`}
        >
          {promoPieces.map((promoType, idx) => {
            const staggerDelay = (pending.isTop ? idx : promoPieces.length - 1 - idx) * 22;
            const isArmed = confirmPromotion && armedPromo === promoType;
            const pieceName = PROMO_LABELS[promoType];
            return (
              <button
                key={promoType}
                type="button"
                aria-pressed={confirmPromotion ? isArmed : undefined}
                aria-label={
                  confirmPromotion
                    ? isArmed
                      ? `Confirm promotion to ${pieceName}`
                      : `Select ${pieceName} for promotion`
                    : `Promote to ${pieceName}`
                }
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                onClick={() => {
                  if (promoGuardActive || isPromoClosing) return;
                  if (confirmPromotion && armedPromo !== promoType) {
                    onArm(promoType);
                    return;
                  }
                  onConfirm(pending.from, pending.to, promoType, pending.isPremove);
                }}
                className={`relative aspect-square w-full flex flex-col items-center justify-center transition-colors cursor-pointer group focus-visible:outline-none chess-piece-static select-none ${
                  isArmed
                    ? 'bg-[#EBF5EF] dark:bg-[#1B3529] ring-2 ring-inset ring-[#2F6F4E] dark:ring-emerald-400'
                    : 'bg-[#FFFFFF] dark:bg-[#161B22] hover:bg-[#F3F4F6] dark:hover:bg-[#1F2630] active:bg-[#E5E7EB] dark:active:bg-[#26303D]'
                }`}
              >
                {isArmed && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 right-1 w-4 h-4 rounded-full bg-[#2F6F4E] dark:bg-emerald-500 text-white flex items-center justify-center shadow-xs"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
                <span
                  style={{ animationDelay: `${staggerDelay}ms` }}
                  className={`pointer-events-none w-[78%] h-[78%] flex items-center justify-center transition-transform duration-100 ease-out ${
                    isArmed
                      ? 'scale-105 -translate-y-0.5'
                      : 'group-hover:scale-105 group-active:scale-95'
                  } ${isPromoClosing ? '' : 'animate-promo-piece-in'}`}
                >
                  <ChessPiece
                    color={pending.color}
                    type={promoType}
                    className="w-full h-full pointer-events-none"
                  />
                </span>
                {isArmed && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0.5 inset-x-0.5 text-center text-[9px] leading-none font-semibold text-[#21543A] dark:text-emerald-200 truncate"
                  >
                    Confirm
                  </span>
                )}
              </button>
            );
          })}
          {confirmPromotion && (
            <div
              aria-live="polite"
              className="pointer-events-none px-1 py-1 bg-[#F8FAFC] dark:bg-[#0F141B] text-center text-[9px] leading-tight font-medium text-[#475569] dark:text-[#9CA3AF] truncate"
            >
              {armedPromo ? `Tap ${PROMO_LABELS[armedPromo]}` : 'Tap to pick'}
            </div>
          )}
        </div>
      </div>
    );
  }
);

PromotionPicker.displayName = 'PromotionPicker';
