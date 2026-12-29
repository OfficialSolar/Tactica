import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import { isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';

function isWindowsDesktopTauri(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isTauri()) return false;
  return /Windows/i.test(navigator.userAgent);
}

/**
 * Native-proportioned Windows caption buttons (Minimize / Maximize / Restore / Close)
 * embedded directly inside AppHeader when running in a frameless Tauri v2 Windows window.
 */
export const WindowControls: React.FC = React.memo(() => {
  const [visible] = useState<boolean>(() => isWindowsDesktopTauri());
  const [maximized, setMaximized] = useState<boolean>(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const win = getCurrentWindow();

    void win
      .isMaximized()
      .then((val) => {
        if (active) setMaximized(val);
      })
      .catch(() => undefined);

    let unlisten: (() => void) | undefined;
    void win
      .onResized(() => {
        void win
          .isMaximized()
          .then((val) => {
            if (active) setMaximized(val);
          })
          .catch(() => undefined);
      })
      .then((fn) => {
        if (active) unlisten = fn;
        else fn();
      })
      .catch(() => undefined);

    return () => {
      active = false;
      unlisten?.();
    };
  }, [visible]);

  if (!visible) return null;

  const handleMinimize = () => {
    void getCurrentWindow().minimize().catch(() => undefined);
  };

  const handleToggleMaximize = () => {
    void getCurrentWindow().toggleMaximize().catch(() => undefined);
  };

  const handleClose = () => {
    void getCurrentWindow().close().catch(() => undefined);
  };

  return (
    <div
      className="flex items-center h-full -mr-3 sm:-mr-6 ml-1 shrink-0 select-none"
      aria-label="Window controls"
    >
      <button
        type="button"
        onClick={handleMinimize}
        aria-label="Minimize window"
        title="Minimize"
        className="w-11 h-full inline-flex items-center justify-center text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-black/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={handleToggleMaximize}
        aria-label={maximized ? 'Restore window' : 'Maximize window'}
        title={maximized ? 'Restore' : 'Maximize'}
        className="w-11 h-full inline-flex items-center justify-center text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-black/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        {maximized ? (
          <Copy className="w-3 h-3 rotate-90" strokeWidth={1.75} />
        ) : (
          <Square className="w-3 h-3" strokeWidth={1.75} />
        )}
      </button>
      <button
        type="button"
        onClick={handleClose}
        aria-label="Close window"
        title="Close"
        className="w-11 h-full inline-flex items-center justify-center text-[#525866] dark:text-[#8B949E] hover:text-white hover:bg-[#E81123] transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
});

WindowControls.displayName = 'WindowControls';
