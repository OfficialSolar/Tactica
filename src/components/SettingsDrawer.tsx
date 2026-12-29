import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  Loader2,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BoardScaleMode, BoardStyle, DailyGoalOption, PieceSet, VolumeSettings } from '../types/chess';
import { DEFAULT_VOLUME_SETTINGS, SoundCategory, soundEngine } from '../utils/sound';
import { isHapticsSupported } from '../utils/haptics';
import {
  BOARD_SCALE_MODES,
  DAILY_GOAL_OPTIONS,
} from '../utils/stats';
import {
  EngineCacheInfo,
  EngineDownloadCancelledError,
  EngineDownloadProgress,
  STOCKFISH_FULL_EXPECTED_BYTES,
  clearFullEngineCache,
  downloadFullEngine,
  formatBytesMb,
  getEngineCacheInfo,
  subscribeEngineCacheChange,
} from '../engine/engineCache';
import { stockfishService } from '../engine/stockfishService';
import { DesktopUpdaterState } from '../hooks/useDesktopUpdater';
import { useConfirmAction } from '../utils/useConfirmAction';
import { ChessPiece, PIECE_SET_OPTIONS } from './ChessPieces';
import { PWAInstallButton } from './PWAInstallButton';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsDrawerProps {
  open: boolean;
  theme: 'light' | 'dark';
  boardStyle: BoardStyle;
  pieceSet: PieceSet;
  boardScaleMode: BoardScaleMode;
  showDailyGoal: boolean;
  dailyGoal: DailyGoalOption;
  volumeSettings: VolumeSettings;
  hapticsEnabled: boolean;
  confirmPromotion: boolean;
  autoQueen: boolean;
  premovesEnabled: boolean;
  onClose: () => void;
  onThemeChange: (theme: 'light' | 'dark') => void;
  onBoardStyleChange: (style: BoardStyle) => void;
  onPieceSetChange: (pieceSet: PieceSet) => void;
  onBoardScaleModeChange: (mode: BoardScaleMode) => void;
  onShowDailyGoalChange: (show: boolean) => void;
  onDailyGoalChange: (goal: DailyGoalOption) => void;
  onVolumeChange: (next: VolumeSettings) => void;
  onHapticsChange: (enabled: boolean) => void;
  onConfirmPromotionChange: (enabled: boolean) => void;
  onAutoQueenChange: (enabled: boolean) => void;
  onPremovesChange: (enabled: boolean) => void;
  onExportBackup: () => string;
  onImportBackup: (rawJson: string) => void;
  updater?: DesktopUpdaterState;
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

export const SettingsDrawer = React.memo<SettingsDrawerProps>(({
  open,
  theme,
  boardStyle,
  pieceSet,
  boardScaleMode,
  showDailyGoal,
  dailyGoal,
  volumeSettings,
  hapticsEnabled,
  confirmPromotion,
  autoQueen,
  premovesEnabled,
  onClose,
  onThemeChange,
  onBoardStyleChange,
  onPieceSetChange,
  onBoardScaleModeChange,
  onShowDailyGoalChange,
  onDailyGoalChange,
  onVolumeChange,
  onHapticsChange,
  onConfirmPromotionChange,
  onAutoQueenChange,
  onPremovesChange,
  onExportBackup,
  onImportBackup,
  updater,
}) => {
  const hapticsSupported = isHapticsSupported();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const engineAbortRef = useRef<AbortController | null>(null);
  const [pasteText, setPasteText] = useState<string>('');
  const [showPasteBox, setShowPasteBox] = useState<boolean>(false);
  const [copiedBackup, setCopiedBackup] = useState<boolean>(false);
  const [backupFeedback, setBackupFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const [engineInfo, setEngineInfo] = useState<EngineCacheInfo>({
    installed: false,
    bytes: 0,
    version: '19.0.2',
    expectedBytes: STOCKFISH_FULL_EXPECTED_BYTES,
  });
  const [engineDownloading, setEngineDownloading] = useState<boolean>(false);
  const [engineProgress, setEngineProgress] = useState<EngineDownloadProgress>({
    loaded: 0,
    total: STOCKFISH_FULL_EXPECTED_BYTES,
    percent: 0,
  });
  const [engineError, setEngineError] = useState<string | null>(null);

  const refreshEngineInfo = () => {
    void getEngineCacheInfo()
      .then((info) => setEngineInfo(info))
      .catch(() => undefined);
  };

  useEffect(() => {
    if (!open) return;
    refreshEngineInfo();
    return subscribeEngineCacheChange(() => {
      refreshEngineInfo();
    });
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      engineAbortRef.current?.abort();
    };
  }, []);

  const handleEngineDownload = async () => {
    const controller = new AbortController();
    engineAbortRef.current = controller;
    setEngineDownloading(true);
    setEngineError(null);
    setEngineProgress({ loaded: 0, total: STOCKFISH_FULL_EXPECTED_BYTES, percent: 0 });
    try {
      const info = await downloadFullEngine((p) => setEngineProgress(p), controller.signal);
      setEngineInfo(info);
    } catch (err) {
      if (!(err instanceof EngineDownloadCancelledError)) {
        setEngineError(err instanceof Error ? err.message : 'Download failed.');
      }
    } finally {
      if (engineAbortRef.current === controller) {
        engineAbortRef.current = null;
      }
      setEngineDownloading(false);
    }
  };

  const handleEngineDelete = async () => {
    setEngineError(null);
    try {
      stockfishService.resetToLiteIfFullCleared();
      await clearFullEngineCache();
      refreshEngineInfo();
    } catch (err) {
      setEngineError(err instanceof Error ? err.message : 'Could not delete cached engine.');
    }
  };

  const deleteEngineConfirm = useConfirmAction(() => {
    void handleEngineDelete();
  });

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
    soundEngine.setVolumeSettings(next);
    onVolumeChange(next);
  };

  const handleDownloadBackup = () => {
    try {
      const json = onExportBackup();
      const dateStr = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tactica-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupFeedback({ kind: 'success', message: `Downloaded tactica-backup-${dateStr}.json` });
    } catch (err) {
      setBackupFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not export backup.',
      });
    }
  };

  const handleCopyBackup = async () => {
    try {
      const json = onExportBackup();
      await navigator.clipboard.writeText(json);
      setCopiedBackup(true);
      setBackupFeedback({ kind: 'success', message: 'Backup JSON copied to clipboard.' });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedBackup(false);
      }, 1600);
    } catch {
      setBackupFeedback({
        kind: 'error',
        message: 'Clipboard access blocked. Use Export JSON to download instead.',
      });
    }
  };

  const applyImportJson = (raw: string) => {
    try {
      onImportBackup(raw);
      setPasteText('');
      setShowPasteBox(false);
      setBackupFeedback({ kind: 'success', message: 'Backup restored successfully.' });
    } catch (err) {
      setBackupFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Invalid backup JSON.',
      });
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      applyImportJson(text);
    } catch {
      setBackupFeedback({ kind: 'error', message: 'Could not read the selected file.' });
    }
  };

  return (
    <div
      aria-hidden={!open}
      inert={!open || undefined}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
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
        <div className="flex-1 overflow-y-auto modern-scrollbar px-6 py-5 space-y-6">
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

            {/* Piece Set Picker (Default + 7 community SVG packs) */}
            <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111827] dark:text-[#E6EDF3]">
                  Piece Set
                </span>
                <span className="text-[11px] text-[#525866] dark:text-[#8B949E]">
                  {PIECE_SET_OPTIONS.find((o) => o.value === pieceSet)?.label ?? 'Default'}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Piece set"
                className="grid grid-cols-4 gap-1.5"
              >
                {PIECE_SET_OPTIONS.map((opt) => {
                  const active = pieceSet === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onPieceSetChange(opt.value)}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#2F6F4E] dark:border-emerald-400 bg-[#2F6F4E]/8 dark:bg-emerald-400/10 text-[#111827] dark:text-[#F0F3F7]'
                          : 'border-[#E4E7EC] dark:border-[#262C36] text-[#525866] dark:text-[#8B949E] hover:border-[#9CA3AF] dark:hover:border-[#484F58]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="w-9 h-9 rounded-lg flex items-center justify-center bg-[#769656]/25 dark:bg-[#1E2530]"
                      >
                        <ChessPiece
                          color="w"
                          type="n"
                          pieceSet={opt.value}
                          disableShadow
                          className="w-8 h-8"
                        />
                      </span>
                      <span className="truncate w-full text-center">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Board Size Preset (Viewport-aware auto-fill scaling) */}
            <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111827] dark:text-[#E6EDF3]">
                  Board Size
                </span>
                <span className="text-[11px] text-[#525866] dark:text-[#8B949E]">
                  {boardScaleMode === 'auto'
                    ? 'Fills viewport'
                    : boardScaleMode === 'compact'
                      ? 'Compact fit'
                      : boardScaleMode === 'balanced'
                        ? 'Balanced fit'
                        : 'Maximum fit'}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Board size mode"
                className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]"
              >
                {BOARD_SCALE_MODES.map((opt) => {
                  const active = boardScaleMode === opt;
                  const label = opt.charAt(0).toUpperCase() + opt.slice(1);
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onBoardScaleModeChange(opt)}
                      className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs font-semibold'
                          : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-2.5">
              <div>
                <ToggleSwitch
                  label="Auto-Queen"
                  checked={autoQueen}
                  onChange={() => onAutoQueenChange(!autoQueen)}
                  compact
                />
                <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] px-1 mt-0.5 leading-snug">
                  Automatically promote pawns to a queen on all boards without opening the picker.
                </p>
              </div>

              <div>
                <ToggleSwitch
                  label="Confirm Promotion"
                  checked={confirmPromotion}
                  disabled={autoQueen}
                  onChange={() => onConfirmPromotionChange(!confirmPromotion)}
                  compact
                />
                <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] px-1 mt-0.5 leading-snug">
                  {autoQueen
                    ? 'Disabled while Auto-Queen is on.'
                    : 'Single tap promotes right away when off. Turn on to tap once to highlight and again to confirm.'}
                </p>
              </div>

              <div>
                <ToggleSwitch
                  label="Premoves"
                  checked={premovesEnabled}
                  onChange={() => onPremovesChange(!premovesEnabled)}
                  compact
                />
                <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] px-1 mt-0.5 leading-snug">
                  Queue one or more moves ahead during Bot games while waiting for the bot to move.
                </p>
              </div>
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* Practice Goals (Daily Goal & Streak toggle) */}
          <section className="space-y-3">
            <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
              Practice Goals
            </h3>
            <div>
              <ToggleSwitch
                label="Show Daily Goal & Streak"
                checked={showDailyGoal}
                onChange={() => onShowDailyGoalChange(!showDailyGoal)}
                compact
              />
              <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] px-1 mt-0.5 leading-snug">
                Show daily progress bar and streak badge. Turning this off hides them without resetting saved stats.
              </p>
            </div>

            {showDailyGoal && (
              <div className="pt-2 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-2 animate-dropdown-in">
                <div className="flex items-center justify-between text-xs px-0.5">
                  <span className="font-medium text-[#111827] dark:text-[#E6EDF3]">
                    Daily Puzzle Goal
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#525866] dark:text-[#8B949E]">
                    {dailyGoal} / day
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Daily puzzle goal"
                  className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]"
                >
                  {DAILY_GOAL_OPTIONS.map((opt) => {
                    const active = dailyGoal === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onDailyGoalChange(opt)}
                        className={`py-1.5 text-xs font-mono font-medium tabular-nums rounded-lg transition-all cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs font-semibold'
                            : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
                  const next: VolumeSettings =
                    volumeSettings.muted && val > 0
                      ? { ...volumeSettings, master: val, muted: false }
                      : { ...volumeSettings, master: val };
                  soundEngine.setVolumeSettings(next);
                  onVolumeChange(next);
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
                              const next = { ...volumeSettings, muted: false };
                              soundEngine.setVolumeSettings(next);
                              onVolumeChange(next);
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

            {/* Haptic Feedback Toggle (hidden when vibration is unsupported) */}
            {hapticsSupported && (
              <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35]">
                <ToggleSwitch
                  label="Haptic Feedback"
                  checked={hapticsEnabled}
                  onChange={() => onHapticsChange(!hapticsEnabled)}
                  compact
                />
                <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] px-1 mt-0.5 leading-snug">
                  Subtle vibration on moves, captures, checks, and puzzle results.
                </p>
              </div>
            )}
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 3.5. Engine Cache (Stockfish 19 Full) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
                <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                  Manage Engine Cache
                </h3>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E]">
                {engineInfo.installed ? formatBytesMb(engineInfo.bytes) : 'Not downloaded'}
              </span>
            </div>

            <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] leading-snug">
              Stockfish 19 Lite (1.8 MB) is bundled offline. Download Stockfish 19 Full (~
              {formatBytesMb(engineInfo.expectedBytes)}) once for maximum analysis strength.
            </p>

            {engineDownloading ? (
              <div className="space-y-2 rounded-lg border border-[#E4E7EC] dark:border-[#262C36] bg-[#F6F7F5] dark:bg-[#0E1116] p-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#525866] dark:text-[#8B949E] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                    {engineProgress.percent >= 100 ? 'Verifying...' : 'Downloading Full...'}
                  </span>
                  <span>
                    {formatBytesMb(engineProgress.loaded)} / {formatBytesMb(engineProgress.total)} (
                    {engineProgress.percent}%)
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#21262D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-500 transition-[width] duration-150"
                    style={{ width: `${Math.max(2, Math.min(100, engineProgress.percent))}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => engineAbortRef.current?.abort()}
                  className="w-full py-1.5 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#161B22] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[11px] font-medium text-[#374151] dark:text-[#C9D1D9] cursor-pointer"
                >
                  Cancel Download
                </button>
              </div>
            ) : engineInfo.installed ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleEngineDownload();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] text-xs font-medium transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Re-download</span>
                </button>
                <button
                  type="button"
                  onClick={deleteEngineConfirm.trigger}
                  onBlur={deleteEngineConfirm.disarm}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    deleteEngineConfirm.armed
                      ? 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                      : 'border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[#374151] dark:text-[#C9D1D9]'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleteEngineConfirm.armed ? 'Confirm?' : 'Delete Cache'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void handleEngineDownload();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Stockfish Full (~95 MB)</span>
              </button>
            )}

            {engineError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-snug">
                {engineError}
              </p>
            )}
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 4. Data & Backup */}
          <section className="space-y-3">
            <div>
              <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                Data & Backup
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-[#8B949E] mt-1 leading-snug">
                Save or restore your Elo history, motif stats, personal bests, and preferences as JSON.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleCopyBackup();
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] text-xs font-medium transition-colors cursor-pointer"
              >
                {copiedBackup ? (
                  <Check className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedBackup ? 'Copied' : 'Copy JSON'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] text-xs font-medium transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import File</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPasteBox((v) => !v);
                  setBackupFeedback(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] text-xs font-medium transition-colors cursor-pointer"
              >
                <span>{showPasteBox ? 'Hide Paste' : 'Paste JSON'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {showPasteBox && (
              <div className="space-y-2 pt-1">
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={4}
                  placeholder='{"app":"tactica","version":1,...}'
                  className="w-full rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-[#F6F7F5] dark:bg-[#0E1116] px-2.5 py-2 text-[11px] font-mono text-[#111827] dark:text-[#E6EDF3] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-emerald-600/40 resize-y"
                />
                <button
                  type="button"
                  onClick={() => applyImportJson(pasteText)}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#111827] hover:bg-[#1F2937] dark:bg-[#21262D] dark:hover:bg-[#30363D] text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  Restore from Pasted JSON
                </button>
              </div>
            )}

            {backupFeedback && (
              <p
                role="status"
                className={`text-[11px] leading-snug px-2.5 py-2 rounded-lg border ${
                  backupFeedback.kind === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-[#1F5137] dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                }`}
              >
                {backupFeedback.message}
              </p>
            )}

            {updater?.isDesktop ? (
              <>
                <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36] my-1" />
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                      App Updates
                    </h3>
                    {updater.currentVersion && (
                      <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#8B949E]">
                        v{updater.currentVersion}
                      </span>
                    )}
                  </div>

                  {updater.status === 'available' && (
                    <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                      <p className="text-[11px] font-medium text-[#1F5137] dark:text-emerald-300">
                        Tactica v{updater.availableVersion} is available.
                      </p>
                      {updater.releaseNotes && (
                        <p className="text-[11px] text-[#374151] dark:text-[#C9D1D9] line-clamp-4 whitespace-pre-line">
                          {updater.releaseNotes}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void updater.downloadAndInstall();
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download & Install</span>
                      </button>
                    </div>
                  )}

                  {updater.status === 'downloading' && (
                    <div className="space-y-1.5 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-[#F6F7F5] dark:bg-[#0E1116] p-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#111827] dark:text-[#F0F3F7]">
                        <span className="inline-flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 animate-spin text-[#2F6F4E] dark:text-emerald-400" />
                          <span>Downloading update…</span>
                        </span>
                        <span className="font-mono text-[#6B7280] dark:text-[#8B949E]">
                          {updater.totalBytes && updater.totalBytes > 0
                            ? `${Math.min(100, Math.round((updater.downloadedBytes / updater.totalBytes) * 100))}%`
                            : `${(updater.downloadedBytes / (1024 * 1024)).toFixed(1)} MB`}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#E4E7EC] dark:bg-[#21262D] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-500 transition-[width] duration-150"
                          style={{
                            width:
                              updater.totalBytes && updater.totalBytes > 0
                                ? `${Math.min(100, Math.round((updater.downloadedBytes / updater.totalBytes) * 100))}%`
                                : '40%',
                          }}
                        />
                      </div>
                      <p className="text-[10px] text-[#6B7280] dark:text-[#8B949E]">
                        Tactica will restart automatically to finish installing on Windows.
                      </p>
                    </div>
                  )}

                  {updater.status === 'ready-to-restart' && (
                    <button
                      type="button"
                      onClick={() => {
                        void updater.restartApp();
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Restart to Finish Update</span>
                    </button>
                  )}

                  {updater.status !== 'downloading' && updater.status !== 'ready-to-restart' && (
                    <button
                      type="button"
                      disabled={updater.status === 'checking'}
                      onClick={() => {
                        void updater.checkForUpdates({ silent: false });
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-[#D8DDE4] dark:border-[#30363D] bg-white dark:bg-[#0E1116] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] disabled:opacity-60 disabled:cursor-not-allowed text-[#111827] dark:text-[#F0F3F7] text-xs font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${updater.status === 'checking' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {updater.status === 'checking' ? 'Checking for updates…' : 'Check for Updates'}
                      </span>
                    </button>
                  )}

                  {updater.status === 'up-to-date' && (
                    <p
                      role="status"
                      className="text-[11px] text-[#1F5137] dark:text-emerald-300 px-1"
                    >
                      You’re on the latest version.
                    </p>
                  )}

                  {updater.status === 'error' && updater.errorMessage && (
                    <p
                      role="status"
                      className="text-[11px] leading-snug px-2.5 py-2 rounded-lg border bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                    >
                      {updater.errorMessage}
                    </p>
                  )}

                  {updater.lastCheckedAt && updater.status !== 'checking' && (
                    <p className="text-[10px] text-[#6B7280] dark:text-[#8B949E] px-1">
                      Last checked {new Date(updater.lastCheckedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <PWAInstallButton />
            )}
          </section>
        </div>
      </aside>
    </div>
  );
});

SettingsDrawer.displayName = 'SettingsDrawer';
