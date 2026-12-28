import React from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { DesktopUpdaterState } from '../hooks/useDesktopUpdater';

interface DesktopUpdateBannerProps {
  updater: DesktopUpdaterState;
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const DesktopUpdateBanner = React.memo<DesktopUpdateBannerProps>(({ updater }) => {
  const {
    isDesktop,
    status,
    availableVersion,
    downloadedBytes,
    totalBytes,
    bannerDismissed,
    downloadAndInstall,
    restartApp,
    dismissBanner,
  } = updater;

  if (!isDesktop || bannerDismissed) return null;
  if (status !== 'available' && status !== 'downloading' && status !== 'ready-to-restart') {
    return null;
  }

  const pct =
    totalBytes && totalBytes > 0
      ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 mb-[env(safe-area-inset-bottom)] max-w-[calc(100vw-24px)]"
    >
      <div className="flex flex-col gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DDE4] dark:border-[#30363D] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.65)] min-w-[260px]">
        <div className="flex items-center gap-3">
          {status === 'downloading' ? (
            <RefreshCw className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0 animate-spin" />
          ) : status === 'ready-to-restart' ? (
            <RefreshCw className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
          ) : (
            <Download className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
          )}

          <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] whitespace-nowrap">
            {status === 'available' && `Tactica v${availableVersion ?? ''} available`}
            {status === 'downloading' &&
              (pct !== null
                ? `Downloading update… ${pct}% (${formatMb(downloadedBytes)})`
                : `Downloading update… ${formatMb(downloadedBytes)}`)}
            {status === 'ready-to-restart' && 'Update ready to apply'}
          </span>

          {status === 'available' && (
            <button
              type="button"
              onClick={() => {
                void downloadAndInstall();
              }}
              className="px-2.5 py-1 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Update
            </button>
          )}

          {status === 'ready-to-restart' && (
            <button
              type="button"
              onClick={() => {
                void restartApp();
              }}
              className="px-2.5 py-1 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>
          )}

          {status !== 'downloading' && (
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss update notice"
              className="p-1 rounded-md text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F1F3F2] dark:hover:bg-[#21262D] transition-colors cursor-pointer ml-auto"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {status === 'downloading' && (
          <div className="w-full h-1.5 rounded-full bg-[#ECEEEB] dark:bg-[#21262D] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-500 transition-[width] duration-150"
              style={{ width: pct !== null ? `${pct}%` : '40%' }}
            />
          </div>
        )}
      </div>
    </div>
  );
});

DesktopUpdateBanner.displayName = 'DesktopUpdateBanner';
