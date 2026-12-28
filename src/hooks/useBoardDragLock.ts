import { useEffect } from 'react';

/**
 * Temporarily locks viewport touch scrolling and pull-to-refresh while a piece
 * is actively dragged on the board so fast flicks near board edges on mobile
 * never scroll the page. Always restores original styles on release or unmount.
 */
export function useBoardDragLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyTouchAction = body.style.touchAction;

    html.style.overscrollBehavior = 'none';
    body.style.overscrollBehavior = 'none';
    body.style.touchAction = 'none';

    const preventTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', preventTouchMove, { passive: false });

    return () => {
      window.removeEventListener('touchmove', preventTouchMove);
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.touchAction = prevBodyTouchAction;
    };
  }, [active]);
}
