import React, { useEffect } from 'react';
import { Moon, RotateCcw, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { BoardStyle, VolumeSettings } from '../types/chess';
import { DEFAULT_VOLUME_SETTINGS, SoundCategory, soundEngine } from '../utils/sound';

interface SettingsDrawerProps {
  open: boolean;
  theme: 'light' | 'dark';
  boardStyle: BoardStyle;
  volumeSettings: VolumeSettings;
  onClose: () => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onBoardStyleChange: (style: BoardStyle) => void;
  onVolumeChange: (next: VolumeSettings) => void;
}

const BOARD_STYLES: Array<{
  value: BoardStyle;
  label: string;
  swatchLight: string;
  swatchDark: string;
}> = [
  { value: 'green', label: 'Green', swatchLight: '#EEEED2', swatchDark: '#769656' },
  { value: 'brown', label: 'Brown', swatchLight: '#E8D0AC', swatchDark: '#AD7B52' },
  { value: 'blue', label: 'Blue', swatchLight: '#DEE8F2', swatchDark: '#4D7EA8' },
];

const MIXER_CHANNELS: Array<{
  key: SoundCategory;
  label: string;
  description: string;
}> = [
  { key: 'moves', label: 'Pieces & Moves', description: 'Moves, captures, checks, castling' },
  { key: 'puzzles', label: 'Puzzle Feedback', description: 'Correct, solved, and wrong cues' },
  { key: 'events', label: 'Events & Alerts', description: 'Run start, end, low-time, records' },
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  theme,
  boardStyle,
  volumeSettings,
  onClose,
  onThemeChange,
  onBoardStyleChange,
  onVolumeChange,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const updateChannel = (key: keyof VolumeSettings, value: number | boolean) => {
    const next: VolumeSettings = { ...volumeSettings, [key]: value };
    onVolumeChange(next);
  };

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/30 dark:bg-black/55 backdrop-blur-[1px]"
      />

      {/* Slide-Over Settings Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className={`absolute top-0 right-0 h-full w-full max-w-[380px] bg-white dark:bg-[#161B22] border-l border-[#E4E7EC] dark:border-[#262C36] shadow-2xl flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="px-6 h-14 flex items-center justify-between border-b border-[#E4E7EC] dark:border-[#262C36] shrink-0">
          <h2 className="text-sm font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F1F3F2] dark:hover:bg-[#21262D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* 1. Appearance (Light / Dark) */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
              Appearance
            </h3>
            <div
              role="radiogroup"
              aria-label="Interface theme"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                onClick={() => {
                  onThemeChange('light');
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  theme === 'light'
                    ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                    : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                onClick={() => {
                  onThemeChange('dark');
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                    : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 2. Board Theme (Green | Brown | Blue) */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
              Board Theme
            </h3>
            <div
              role="radiogroup"
              aria-label="Board theme"
              className="grid grid-cols-3 gap-2"
            >
              {BOARD_STYLES.map((opt) => {
                const active = boardStyle === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      onBoardStyleChange(opt.value);
                    }}
                    className={`flex flex-col items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      active
                        ? 'border-[#2F6F4E] dark:border-emerald-400 bg-[#2F6F4E]/8 dark:bg-emerald-400/10 text-[#111827] dark:text-[#F0F3F7]'
                        : 'border-[#E4E7EC] dark:border-[#262C36] text-[#525866] dark:text-[#8B949E] hover:border-[#9CA3AF] dark:hover:border-[#484F58]'
                    }`}
                  >
                    {/* Mini 2x2 board swatch */}
                    <span
                      aria-hidden="true"
                      className="grid grid-cols-2 grid-rows-2 w-10 h-10 rounded-md overflow-hidden ring-1 ring-black/15"
                    >
                      <span style={{ backgroundColor: opt.swatchLight }} />
                      <span style={{ backgroundColor: opt.swatchDark }} />
                      <span style={{ backgroundColor: opt.swatchDark }} />
                      <span style={{ backgroundColor: opt.swatchLight }} />
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 3. Volume Mixer */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                Volume Mixer
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onVolumeChange({ ...DEFAULT_VOLUME_SETTINGS });
                    soundEngine.setVolumeSettings({ ...DEFAULT_VOLUME_SETTINGS });
                  }}
                  title="Reset audio levels"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => updateChannel('muted', !volumeSettings.muted)}
                  aria-pressed={volumeSettings.muted}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    volumeSettings.muted
                      ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
                      : 'border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D]'
                  }`}
                >
                  {volumeSettings.muted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>{volumeSettings.muted ? 'Muted' : 'Mute'}</span>
                </button>
              </div>
            </div>

            {/* Master Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="vol-master"
                  className="font-semibold text-[#111827] dark:text-[#F0F3F7]"
                >
                  Master Volume
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[#525866] dark:text-[#8B949E]">
                  {volumeSettings.muted ? '0%' : `${Math.round(volumeSettings.master * 100)}%`}
                </span>
              </div>
              <input
                id="vol-master"
                type="range"
                min={0}
                max={100}
                value={Math.round(volumeSettings.master * 100)}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  updateChannel('master', val);
                  if (volumeSettings.muted && val > 0) {
                    onVolumeChange({ ...volumeSettings, master: val, muted: false });
                  }
                }}
                onPointerUp={() => {
                  soundEngine.previewCategory('moves');
                }}
                className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#262C36] accent-[#2F6F4E] dark:accent-emerald-400 cursor-pointer"
              />
            </div>

            {/* Per-Category Mixer Channels */}
            <div
              className={`space-y-3.5 pt-2 border-t border-[#ECEEEB] dark:border-[#242B35] transition-opacity ${
                volumeSettings.muted ? 'opacity-45' : 'opacity-100'
              }`}
            >
              {MIXER_CHANNELS.map((ch) => {
                const pct = Math.round(volumeSettings[ch.key] * 100);
                return (
                  <div key={ch.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <label
                          htmlFor={`vol-${ch.key}`}
                          className="font-medium text-[#111827] dark:text-[#E6EDF3]"
                        >
                          {ch.label}
                        </label>
                        <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] truncate">
                          {ch.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (volumeSettings.muted) {
                              onVolumeChange({ ...volumeSettings, muted: false });
                              soundEngine.setVolumeSettings({ ...volumeSettings, muted: false });
                            }
                            soundEngine.previewCategory(ch.key);
                          }}
                          className="text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Test
                        </button>
                        <span className="w-8 text-right font-mono text-[11px] tabular-nums text-[#525866] dark:text-[#8B949E]">
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <input
                      id={`vol-${ch.key}`}
                      type="range"
                      min={0}
                      max={100}
                      value={pct}
                      disabled={volumeSettings.muted}
                      onChange={(e) => updateChannel(ch.key, Number(e.target.value) / 100)}
                      onPointerUp={() => soundEngine.previewCategory(ch.key)}
                      className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#262C36] accent-[#2F6F4E] dark:accent-emerald-400 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
