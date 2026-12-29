import React, { useEffect, useRef, useState } from 'react';

export type EvalBarTransitionHint = 'none' | 'enter' | 'exit';

interface BoardStageProps {
  showEvalBar: boolean;
  evalBar?: React.ReactNode;
  children: React.ReactNode;
  isActive?: boolean;
  /**
   * Cross-tab animation hint supplied by App when switching workspaces:
   * - 'enter': previous tab had no EvalBar, this tab does -> start collapsed for 1 frame, then expand
   * - 'exit': previous tab had an EvalBar, this tab does not -> start expanded for 1 frame, then collapse
   * - 'none': no cross-tab transition override needed
   */
  transitionHint?: EvalBarTransitionHint;
  /** Incremented on every tab transition so kept-alive tabs replay the 1-frame slide cleanly */
  transitionSeq?: number;
  className?: string;
  boardMaxWidthClass?: string;
  solvedGlow?: boolean;
}

/**
 * Shared centered horizontal flex stage for ChessBoard + optional EvalBar.
 * - When showEvalBar is false, the EvalBar slot collapses to width 0 / margin 0 / opacity 0
 *   so the chessboard sits mathematically centered with zero phantom left offset.
 * - When showEvalBar flips true/false (or when switching tabs with transitionHint),
 *   the EvalBar slot smoothly expands/collapses over 300ms while keeping the board strictly aspect-square.
 */
export const BoardStage: React.FC<BoardStageProps> = ({
  showEvalBar,
  evalBar,
  children,
  isActive = true,
  transitionHint = 'none',
  transitionSeq = 0,
  className = '',
  boardMaxWidthClass = 'max-w-[min(100%,var(--tactica-board-max,656px))]',
  solvedGlow = false,
}) => {
  const [slotOpen, setSlotOpen] = useState<boolean>(() => {
    if (!isActive) return showEvalBar;
    if (showEvalBar && transitionHint === 'enter') return false;
    if (!showEvalBar && transitionHint === 'exit') return true;
    return showEvalBar;
  });

  // Track last active transitionSeq in a ref so updating it never cancels pending RAF callbacks
  const handledSeqRef = useRef<number>(-1);

  useEffect(() => {
    if (!isActive) {
      // Keep hidden tabs synchronized with their real state so no stale animation flashes
      setSlotOpen(showEvalBar);
      return;
    }

    const isNewTransition = transitionSeq !== handledSeqRef.current;
    if (isNewTransition && transitionHint !== 'none') {
      handledSeqRef.current = transitionSeq;
      if (showEvalBar && transitionHint === 'enter') {
        setSlotOpen(false);
        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => setSlotOpen(true));
        });
        return () => {
          cancelAnimationFrame(raf1);
          if (raf2) cancelAnimationFrame(raf2);
        };
      }
      if (!showEvalBar && transitionHint === 'exit') {
        setSlotOpen(true);
        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => setSlotOpen(false));
        });
        return () => {
          cancelAnimationFrame(raf1);
          if (raf2) cancelAnimationFrame(raf2);
        };
      }
    }

    if (isNewTransition) {
      handledSeqRef.current = transitionSeq;
    }

    // Normal in-tab toggle (e.g., Edit Board tab, or toggling EvalBar inside Play)
    setSlotOpen(showEvalBar);
  }, [isActive, showEvalBar, transitionHint, transitionSeq]);

  return (
    <div
      className={`w-full ${boardMaxWidthClass} mx-auto flex items-stretch justify-center ${className}`}
    >
      {/* Animated EvalBar gutter (collapses cleanly to 0px when hidden) */}
      <div
        aria-hidden={!slotOpen}
        className={`eval-bar-slot flex items-stretch ${slotOpen ? 'eval-bar-slot--open' : ''}`}
      >
        <div className="w-[20px] sm:w-[24px] md:w-[26px] shrink-0 self-stretch flex items-stretch">
          {evalBar ?? (
            <div className="w-full h-full rounded-md border border-black/10 dark:border-white/10 bg-[#403D39]/25 dark:bg-[#2A2D32]/40" />
          )}
        </div>
      </div>

      {/* Strictly square chessboard container */}
      <div className="flex-1 min-w-0 max-w-full flex flex-col">
        <div
          className={`relative w-full aspect-square rounded-lg shadow-[0_14px_40px_-14px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_48px_-14px_rgba(0,0,0,0.68)] transition-shadow duration-300 ${
            solvedGlow ? 'animate-solve-glow' : ''
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
};
