import React, { useState } from 'react';
import { Download, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={() => {
          void promptInstall();
        }}
        className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install Tactica for Offline Use</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowIOSGuide((v) => !v)}
          className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-[#F6F7F5] dark:bg-[#0E1116] text-[#111827] dark:text-[#F0F3F7] text-xs font-medium hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors cursor-pointer"
        >
          <Share className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
          <span>Install on iPhone or iPad</span>
        </button>
        {showIOSGuide && (
          <p className="text-[11px] leading-relaxed text-[#525866] dark:text-[#8B949E] bg-[#F6F7F5] dark:bg-[#0E1116] border border-[#E4E7EC] dark:border-[#262C36] rounded-lg px-3 py-2">
            Tap the <strong className="text-[#111827] dark:text-[#E6EDF3]">Share</strong> button in
            Safari, then choose{' '}
            <strong className="text-[#111827] dark:text-[#E6EDF3]">Add to Home Screen</strong> for
            full-screen offline play.
          </p>
        )}
      </div>
    );
  }

  return null;
};
