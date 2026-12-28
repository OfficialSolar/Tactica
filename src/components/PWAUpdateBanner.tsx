import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export const PWAUpdateBanner: React.FC = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('SW registration error', error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 mb-[env(safe-area-inset-bottom)] max-w-[calc(100vw-24px)]"
    >
      <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-[#D8DDE4] dark:border-[#30363D] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.65)]">
        <RefreshCw className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
        <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] whitespace-nowrap">
          Update ready
        </span>
        <button
          type="button"
          onClick={() => {
            void updateServiceWorker(true);
          }}
          className="px-2.5 py-1 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          Reload
        </button>
        <button
          type="button"
          onClick={() => setNeedRefresh(false)}
          aria-label="Dismiss update notice"
          className="p-1 rounded-md text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F1F3F2] dark:hover:bg-[#21262D] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
