import React, { useMemo } from 'react';
import { Chess } from 'chess.js';
import { Bot, Cpu, Minus, Play, Plus, RotateCcw, Timer, Users, Zap } from 'lucide-react';
import {
  BotProfile,
  LiveAidSettings,
  TimeControl,
  TimeControlCategory,
} from '../../types/chess';
import {
  BOT_LEVELS,
  TIME_CONTROL_CATEGORIES,
  buildCustomTimeControl,
  getTimeControlsByCategory,
} from '../../utils/gameConfig';
import { getOpeningPresets } from '../../utils/openingBook';
import { SlidingSegmentedControl } from '../SlidingSegmentedControl';
import { ToggleSwitch } from '../ToggleSwitch';
import { ColorChoice, LIVE_AID_ITEMS } from './playHelpers';

export type StartPositionMode = 'standard' | 'fen' | 'opening';

const BulletIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M2 5.5h5.2c2.5 0 4.9 1 6.8 2.5-1.9 1.5-4.3 2.5-6.8 2.5H2a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Zm1.5 1.2v2.6h.8V6.7h-.8Z" />
  </svg>
);

interface PlaySetupPanelProps {
  mode: 'local' | 'bot';
  botLevel: number;
  botProfile: BotProfile;
  colorChoice: ColorChoice;
  timeCategory: TimeControlCategory;
  selectedTimeControl: TimeControl;
  isCustomRapid: boolean;
  customMinutes: string;
  customIncrement: string;
  autoFlipLocal: boolean;
  liveAids: LiveAidSettings;
  startPositionMode?: StartPositionMode;
  customFenInput?: string;
  selectedOpeningPresetId?: string;
  onSetStartPositionMode?: (mode: StartPositionMode) => void;
  onSetCustomFenInput?: (fen: string) => void;
  onSetOpeningPresetId?: (id: string) => void;
  onSetBotLevel: (fn: (prev: number) => number) => void;
  onSetColorChoice: (choice: ColorChoice) => void;
  onSetTimeCategory: (cat: TimeControlCategory) => void;
  onSetSelectedTimeControl: (tc: TimeControl) => void;
  onSetIsCustomRapid: (val: boolean) => void;
  onSetCustomMinutes: (val: string) => void;
  onSetCustomIncrement: (val: string) => void;
  onToggleAutoFlip: () => void;
  onToggleAid: (key: keyof LiveAidSettings) => void;
  onStartGame: () => void;
}

export const PlaySetupPanel: React.FC<PlaySetupPanelProps> = React.memo(
  ({
    mode,
    botLevel,
    botProfile,
    colorChoice,
    timeCategory,
    selectedTimeControl,
    isCustomRapid,
    customMinutes,
    customIncrement,
    autoFlipLocal,
    liveAids,
    startPositionMode = 'standard',
    customFenInput = '',
    selectedOpeningPresetId = '',
    onSetStartPositionMode,
    onSetCustomFenInput,
    onSetOpeningPresetId,
    onSetBotLevel,
    onSetColorChoice,
    onSetTimeCategory,
    onSetSelectedTimeControl,
    onSetIsCustomRapid,
    onSetCustomMinutes,
    onSetCustomIncrement,
    onToggleAutoFlip,
    onToggleAid,
    onStartGame,
  }) => {
    const openingPresets = useMemo(() => getOpeningPresets(), []);
    const customFenError = useMemo(() => {
      if (startPositionMode !== 'fen') return null;
      const trimmed = customFenInput.trim();
      if (!trimmed) return 'Enter a valid FEN string.';
      try {
        const c = new Chess(trimmed);
        if (c.isGameOver()) return 'Position is already game over.';
        return null;
      } catch {
        return 'Invalid FEN position.';
      }
    }, [startPositionMode, customFenInput]);

    const startDisabled = startPositionMode === 'fen' && Boolean(customFenError);

    return (
    <div className="p-4 flex flex-col gap-4 max-h-[calc(100dvh-112px)] overflow-y-auto">
      <div className="flex items-center gap-2">
        {mode === 'bot' ? (
          <Bot className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
        ) : (
          <Users className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
        )}
        <h2 className="text-base font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
          {mode === 'bot' ? 'Play vs Bot' : 'Local Game'}
        </h2>
      </div>

      {mode === 'bot' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
              Bot Strength · Level {botProfile.level} of 25
            </span>
            <span className="text-sm font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F0F3F7]">
              {botProfile.elo} Elo
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Decrease bot level"
              disabled={botLevel <= 1}
              onClick={() => onSetBotLevel((l) => Math.max(1, l - 1))}
              className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer shrink-0"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={25}
              step={1}
              value={botLevel}
              onChange={(e) => onSetBotLevel(() => Number(e.target.value))}
              aria-label="Bot Elo level"
              className="flex-1 accent-[#2F6F4E] cursor-pointer"
            />
            <button
              type="button"
              aria-label="Increase bot level"
              disabled={botLevel >= 25}
              onClick={() => onSetBotLevel((l) => Math.min(25, l + 1))}
              className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#2A323E] flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] disabled:opacity-35 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8B949E]">
            <span>{botProfile.title}</span>
            <span className="font-mono tabular-nums">
              {BOT_LEVELS[0].elo}–{BOT_LEVELS[BOT_LEVELS.length - 1].elo}
            </span>
          </div>

          <div className="pt-1">
            <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E] mb-1.5">
              Play As
            </div>
            <SlidingSegmentedControl<ColorChoice>
              ariaLabel="Play as color"
              role="radiogroup"
              value={colorChoice}
              onChange={onSetColorChoice}
              options={[
                { value: 'w', label: 'White' },
                { value: 'b', label: 'Black' },
                { value: 'random', label: 'Random' },
              ]}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">Time Control</div>
        <SlidingSegmentedControl<TimeControlCategory>
          ariaLabel="Time control category"
          role="radiogroup"
          value={timeCategory}
          textClassName="text-[10.5px] sm:text-[11px]"
          onChange={(catId) => {
            onSetTimeCategory(catId);
            onSetIsCustomRapid(false);
            const presets = getTimeControlsByCategory(catId);
            if (presets.length > 0) onSetSelectedTimeControl(presets[0]);
          }}
          options={TIME_CONTROL_CATEGORIES.map((cat) => ({
            value: cat.id,
            label: cat.label,
            icon:
              cat.id === 'bullet' ? (
                <BulletIcon className="w-3.5 h-3.5 shrink-0" />
              ) : cat.id === 'blitz' ? (
                <Zap className="w-3.5 h-3.5 shrink-0" />
              ) : cat.id === 'rapid' ? (
                <Timer className="w-3.5 h-3.5 shrink-0" />
              ) : undefined,
          }))}
        />
        {timeCategory !== 'untimed' && (
          <div className="flex flex-col gap-2 pt-1">
            <div className="grid grid-cols-3 gap-2">
              {getTimeControlsByCategory(timeCategory).map((tc) => {
                const active = !isCustomRapid && selectedTimeControl.id === tc.id;
                return (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => {
                      onSetIsCustomRapid(false);
                      onSetSelectedTimeControl(tc);
                    }}
                    className={`min-h-[38px] py-2 px-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                        : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                    }`}
                  >
                    {tc.label}
                  </button>
                );
              })}
            </div>

            {timeCategory === 'rapid' && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSetIsCustomRapid(true);
                    const mins = parseInt(customMinutes, 10) || 15;
                    const inc = parseInt(customIncrement, 10) || 0;
                    onSetSelectedTimeControl(buildCustomTimeControl(mins, inc));
                  }}
                  className={`w-full min-h-[38px] py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isCustomRapid
                      ? 'bg-[#2F6F4E] border-[#2F6F4E] text-white'
                      : 'border-[#E4E7EC] dark:border-[#2A323E] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                  }`}
                >
                  <span>Custom</span>
                  <span className="font-mono tabular-nums opacity-85">
                    {
                      buildCustomTimeControl(
                        parseInt(customMinutes, 10) || 15,
                        parseInt(customIncrement, 10) || 0
                      ).label
                    }
                  </span>
                </button>

                {isCustomRapid && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                        Minutes
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={180}
                        value={customMinutes}
                        onChange={(e) => {
                          const raw = e.target.value;
                          onSetCustomMinutes(raw);
                          const parsed = parseInt(raw, 10);
                          if (Number.isFinite(parsed) && parsed >= 1) {
                            const inc = parseInt(customIncrement, 10) || 0;
                            onSetSelectedTimeControl(buildCustomTimeControl(parsed, inc));
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.max(
                            1,
                            Math.min(180, parseInt(customMinutes, 10) || 15)
                          );
                          const inc = Math.max(0, Math.min(180, parseInt(customIncrement, 10) || 0));
                          onSetCustomMinutes(String(clamped));
                          onSetCustomIncrement(String(inc));
                          onSetSelectedTimeControl(buildCustomTimeControl(clamped, inc));
                        }}
                        className="h-9 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-[#525866] dark:text-[#8B949E]">
                        Increment (s)
                      </span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={180}
                        placeholder="0"
                        value={customIncrement}
                        onChange={(e) => {
                          const raw = e.target.value;
                          onSetCustomIncrement(raw);
                          const mins = parseInt(customMinutes, 10) || 15;
                          const inc = raw === '' ? 0 : parseInt(raw, 10);
                          if (Number.isFinite(inc) && inc >= 0) {
                            onSetSelectedTimeControl(buildCustomTimeControl(mins, inc));
                          }
                        }}
                        onBlur={() => {
                          const clamped = Math.max(
                            1,
                            Math.min(180, parseInt(customMinutes, 10) || 15)
                          );
                          const inc = Math.max(0, Math.min(180, parseInt(customIncrement, 10) || 0));
                          onSetCustomMinutes(String(clamped));
                          onSetCustomIncrement(String(inc));
                          onSetSelectedTimeControl(buildCustomTimeControl(clamped, inc));
                        }}
                        className="h-9 px-3 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {mode === 'local' && (
        <div className="pt-2 border-t border-[#ECEEEB] dark:border-[#242B35]">
          <ToggleSwitch label="Auto-flip" checked={autoFlipLocal} onChange={onToggleAutoFlip} />
        </div>
      )}

      {onSetStartPositionMode && onSetCustomFenInput && onSetOpeningPresetId && (
        <div className="pt-3 border-t border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
              Starting Position
            </span>
            {startPositionMode !== 'standard' && (
              <button
                type="button"
                onClick={() => onSetStartPositionMode('standard')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Reset</span>
              </button>
            )}
          </div>
          <SlidingSegmentedControl<StartPositionMode>
            ariaLabel="Starting position mode"
            role="radiogroup"
            size="sm"
            textClassName="text-[11px]"
            value={startPositionMode}
            onChange={onSetStartPositionMode}
            options={[
              { value: 'standard', label: 'Standard' },
              { value: 'fen', label: 'Custom FEN' },
              { value: 'opening', label: 'Opening' },
            ]}
          />
          {startPositionMode === 'fen' && (
            <div className="flex flex-col gap-1">
              <input
                type="text"
                value={customFenInput}
                onChange={(e) => onSetCustomFenInput(e.target.value)}
                placeholder="Paste FEN position..."
                spellCheck={false}
                className="w-full px-3 py-2 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-[11px] font-mono text-[#111827] dark:text-[#F0F3F7] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
              />
              {customFenError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{customFenError}</p>
              )}
            </div>
          )}
          {startPositionMode === 'opening' && (
            <select
              value={selectedOpeningPresetId}
              onChange={(e) => onSetOpeningPresetId(e.target.value)}
              aria-label="Opening preset"
              className="w-full px-3 py-2 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40 cursor-pointer"
            >
              {openingPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.eco} · {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div className="pt-3 border-t border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-1">
        <div className="flex items-center gap-2 px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
          <Cpu className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
          <span>Engine Aids</span>
        </div>
        <div className="divide-y divide-[#ECEEEB]/70 dark:divide-[#242B35]/70">
          {LIVE_AID_ITEMS.map((item) => (
            <ToggleSwitch
              key={item.key}
              label={item.label}
              checked={liveAids[item.key]}
              onChange={() => onToggleAid(item.key)}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={startDisabled}
        onClick={onStartGame}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-sm font-semibold bg-[#2F6F4E] hover:bg-[#275D41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <Play className="w-4 h-4 fill-current shrink-0" />
        <span>Start Game</span>
      </button>
    </div>
    );
  }
);

PlaySetupPanel.displayName = 'PlaySetupPanel';
