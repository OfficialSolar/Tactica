import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Download, Loader2, X } from 'lucide-react';
import {
  EngineDownloadCancelledError,
  EngineDownloadProgress,
  STOCKFISH_FULL_EXPECTED_BYTES,
  downloadFullEngine,
  formatBytesMb,
} from '../engine/engineCache';

interface EngineDownloadModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted: () => void;
}

export const EngineDownloadModal: React.FC<EngineDownloadModalProps> = ({
  open,
  onClose,
  onCompleted,
}) => {
  const [phase, setPhase] = useState<'confirm' | 'downloading' | 'error'>('confirm');
  const [progress, setProgress] = useState<EngineDownloadProgress>({
    loaded: 0,
    total: STOCKFISH_FULL_EXPECTED_BYTES,
    percent: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setPhase('confirm');
      setErrorMsg(null);
      setProgress({ loaded: 0, total: STOCKFISH_FULL_EXPECTED_BYTES, percent: 0 });
    }
  }, [open]);

  const handleCancelAndStayLite = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCancelAndStayLite();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleCancelAndStayLite]);

  const handleStartDownload = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('downloading');
    setErrorMsg(null);
    setProgress({ loaded: 0, total: STOCKFISH_FULL_EXPECTED_BYTES, percent: 0 });

    try {
      await downloadFullEngine((p) => setProgress(p), controller.signal);
      abortRef.current = null;
      onCompleted();
    } catch (err) {
      abortRef.current = null;
      if (err instanceof EngineDownloadCancelledError) {
        onClose();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Download failed. Please try again.');
      setPhase('error');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="engine-dl-title"
      onClick={handleCancelAndStayLite}
    >
      <div
        className="w-full max-w-[400px] rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] shadow-2xl p-5 space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2F6F4E]/12 dark:bg-emerald-500/15 text-[#2F6F4E] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Cpu className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2
                id="engine-dl-title"
                className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7]"
              >
                Download Stockfish 19 Full
              </h2>
              <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">
                One-time download · ~{formatBytesMb(STOCKFISH_FULL_EXPECTED_BYTES)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancelAndStayLite}
            aria-label="Close"
            className="p-1 rounded-lg text-[#6B7280] hover:text-[#111827] dark:text-[#8B949E] dark:hover:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#21262D] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#374151] dark:text-[#C9D1D9] leading-relaxed">
          Stockfish 19 Full delivers maximum offline analysis strength. It is downloaded once,
          verified with SHA-256, and cached locally so app updates never require re-downloading.
        </p>

        {phase === 'downloading' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#525866] dark:text-[#8B949E] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                {progress.percent >= 100 ? 'Verifying SHA-256...' : 'Downloading...'}
              </span>
              <span>
                {formatBytesMb(progress.loaded)} / {formatBytesMb(progress.total)} ({progress.percent}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#E4E7EC] dark:bg-[#21262D] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-500 transition-[width] duration-150"
                style={{ width: `${Math.max(2, Math.min(100, progress.percent))}%` }}
              />
            </div>
          </div>
        )}

        {phase === 'error' && errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 leading-snug">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleCancelAndStayLite}
            className="h-9 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] text-xs font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] cursor-pointer"
          >
            {phase === 'downloading' ? 'Cancel' : 'Stay on Lite'}
          </button>

          {phase !== 'downloading' && (
            <button
              type="button"
              onClick={() => {
                void handleStartDownload();
              }}
              className="h-9 px-3.5 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{phase === 'error' ? 'Retry Download' : 'Download (~95 MB)'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
