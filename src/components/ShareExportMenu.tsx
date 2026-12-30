import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Microscope,
  Share2,
} from 'lucide-react';
import { BoardStyle, Side } from '../types/chess';
import {
  buildShareUrl,
  copyOrDownloadBoardSnapshot,
  copyTextToClipboard,
  downloadBoardSnapshot,
  downloadPgnFile,
} from '../utils/exportShare';

interface ShareExportMenuProps {
  fen: string;
  pgn?: string;
  orientation: Side;
  boardStyle: BoardStyle;
  lastMove?: { from: string; to: string } | null;
  filenamePrefix?: string;
  /** Optional one-click handler to open this position directly in the Analyze tab */
  onAnalyze?: () => void;
  /** Optional one-click handler to spar this position against a Bot */
  onPlayVsBot?: () => void;
  /** Render compact icon-only button or labeled button */
  compact?: boolean;
  /** Align popover menu relative to trigger */
  align?: 'left' | 'right';
  /** Open popover downward or upward */
  direction?: 'down' | 'up';
  className?: string;
}

type FeedbackKey = 'fen' | 'pgn' | 'pgn-dl' | 'link' | 'png-copy' | 'png-dl' | null;

export const ShareExportMenu: React.FC<ShareExportMenuProps> = ({
  fen,
  pgn,
  orientation,
  boardStyle,
  lastMove,
  filenamePrefix = 'tactica',
  onAnalyze,
  onPlayVsBot,
  compact = false,
  align = 'right',
  direction = 'down',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [doneKey, setDoneKey] = useState<FeedbackKey>(null);
  const [pngStatusLabel, setPngStatusLabel] = useState<string>('Copied');
  const rootRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);

  const hasPgn = Boolean(pgn && pgn.trim().length > 0);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const flashDone = (key: FeedbackKey) => {
    setDoneKey(key);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setDoneKey(null);
    }, 1500);
  };

  const handleCopyFen = async () => {
    const ok = await copyTextToClipboard(fen);
    if (ok) flashDone('fen');
  };

  const handleCopyPgn = async () => {
    if (!hasPgn || !pgn) return;
    const ok = await copyTextToClipboard(pgn);
    if (ok) flashDone('pgn');
  };

  const handleDownloadPgn = () => {
    if (!hasPgn || !pgn) return;
    downloadPgnFile(pgn, `${filenamePrefix}.pgn`);
    flashDone('pgn-dl');
  };

  const handleAnalyze = async () => {
    if (onAnalyze) {
      setOpen(false);
      onAnalyze();
      return;
    }
    const url = buildShareUrl({ fen, pgn, orientation });
    const ok = await copyTextToClipboard(url);
    if (ok) flashDone('link');
  };

  const handleCopyPng = async () => {
    try {
      const result = await copyOrDownloadBoardSnapshot(
        { fen, orientation, boardStyle, lastMove },
        `${filenamePrefix}.png`
      );
      setPngStatusLabel(result === 'copied' ? 'Copied' : 'Saved');
      flashDone('png-copy');
    } catch {
      // Ignore snapshot error
    }
  };

  const handleDownloadPng = async () => {
    try {
      await downloadBoardSnapshot(
        { fen, orientation, boardStyle, lastMove },
        `${filenamePrefix}.png`
      );
      flashDone('png-dl');
    } catch {
      // Ignore snapshot error
    }
  };

  const itemCls =
    'w-full px-2.5 py-2 rounded-lg text-xs font-medium text-[#111827] dark:text-[#E6EDF3] hover:bg-[#F3F4F2] dark:hover:bg-[#21262D] flex items-center justify-between gap-2 transition-colors cursor-pointer text-left';

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          setOpen((v) => !v);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Share or export"
        title="Share or export"
        className={
          compact
            ? 'w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50'
            : 'h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 border border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        {!compact && <span>Share</span>}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-40 w-52 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#2A323E] shadow-xl p-1 flex flex-col gap-1 ${
            direction === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          } ${align === 'left' ? 'left-0' : 'right-0'}`}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void handleCopyFen();
            }}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8B949E]" />
              Copy FEN
            </span>
            {doneKey === 'fen' && (
              <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <Check className="w-3 h-3" />
                Copied
              </span>
            )}
          </button>

          {hasPgn && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void handleCopyPgn();
                }}
                className={itemCls}
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8B949E]" />
                  Copy PGN
                </span>
                {doneKey === 'pgn' && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3 h-3" />
                    Copied
                  </span>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={handleDownloadPgn}
                className={itemCls}
              >
                <span className="inline-flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8B949E]" />
                  Download .pgn
                </span>
                {doneKey === 'pgn-dl' && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3 h-3" />
                    Saved
                  </span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void handleAnalyze();
            }}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Microscope className="w-4 h-4 text-[#6B7280] dark:text-[#8B949E] shrink-0" />
              <span className="truncate">Analyze</span>
            </span>
            {doneKey === 'link' && (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                <Check className="w-3 h-3 shrink-0" />
                Copied
              </span>
            )}
          </button>

          {onPlayVsBot && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPlayVsBot();
              }}
              className={itemCls}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Bot className="w-4 h-4 text-[#6B7280] dark:text-[#8B949E] shrink-0" />
                <span className="truncate">Play vs. Bot</span>
              </span>
            </button>
          )}

          <div className="my-1 h-px bg-[#ECEEEB] dark:bg-[#242B35]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void handleCopyPng();
            }}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <ImageIcon className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8B949E]" />
              Copy Board PNG
            </span>
            {doneKey === 'png-copy' && (
              <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <Check className="w-3 h-3" />
                {pngStatusLabel}
              </span>
            )}
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void handleDownloadPng();
            }}
            className={itemCls}
          >
            <span className="inline-flex items-center gap-2">
              <Download className="w-3.5 h-3.5 text-[#6B7280] dark:text-[#8B949E]" />
              Download PNG
            </span>
            {doneKey === 'png-dl' && (
              <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                <Check className="w-3 h-3" />
                Saved
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
