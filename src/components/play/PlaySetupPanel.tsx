import React from 'react';
import { Bot, Cpu, Minus, Play, Plus, Timer, Users, Zap } from 'lucide-react';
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
import { ToggleSwitch } from '../ToggleSwitch';
import { ColorChoice, LIVE_AID_ITEMS } from './playHelpers';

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
  }) => (
    <div className="p-5 space-y-5">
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
        <div className="space-y-2.5">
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
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F1F3F2] dark:bg-[#0E1116]">
              {(
                [
                  { id: 'w', label: 'White' },
                  { id: 'b', label: 'Black' },
                  { id: 'random', label: 'Random' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetColorChoice(opt.id)}
                  className={`py-2 text-xs font-medium rounded-md transition-all cursor-pointer ${
                    colorChoice === opt.id
                      ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                      : 'text-[#525866] dark:text-[#8B949E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">Time Control</div>
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F1F3F2] dark:bg-[#0E1116]">
          {TIME_CONTROL_CATEGORIES.map((cat) => {
            const active = timeCategory === cat.id;
            const icon =
              cat.id === 'bullet' ? (
                <BulletIcon className="w-3.5 h-3.5 shrink-0" />
              ) : cat.id === 'blitz' ? (
                <Zap className="w-3.5 h-3.5 shrink-0" />
              ) : cat.id === 'rapid' ? (
                <Timer className="w-3.5 h-3.5 shrink-0" />
              ) : null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSetTimeCategory(cat.id);
                  onSetIsCustomRapid(false);
                  const presets = getTimeControlsByCategory(cat.id);
                  if (presets.length > 0) onSetSelectedTimeControl(presets[0]);
                }}
                className={`min-h-[38px] py-1.5 px-1 text-[10.5px] sm:text-[11px] font-medium rounded-md transition-all whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                    : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                }`}
              >
                {icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
        {timeCategory !== 'untimed' && (
          <div className="space-y-1.5 pt-1">
            <div className="grid grid-cols-3 gap-1.5">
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
                    className={`min-h-[38px] py-1.5 px-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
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
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onSetIsCustomRapid(true);
                    const mins = parseInt(customMinutes, 10) || 15;
                    const inc = parseInt(customIncrement, 10) || 0;
                    onSetSelectedTimeControl(buildCustomTimeControl(mins, inc));
                  }}
                  className={`w-full min-h-[38px] py-1.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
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
                        className="h-9 px-2.5 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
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
                        className="h-9 px-2.5 rounded-lg border border-[#D8DCE3] dark:border-[#2A323E] bg-white dark:bg-[#0E1116] text-xs font-mono tabular-nums text-[#111827] dark:text-[#F0F3F7] focus:outline-none focus:ring-2 focus:ring-[#2F6F4E]/40"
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

      <div className="pt-2.5 border-t border-[#ECEEEB] dark:border-[#242B35] space-y-0.5">
        <div className="flex items-center gap-1.5 px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E]">
          <Cpu className="w-3.5 h-3.5 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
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
        onClick={onStartGame}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-[#2F6F4E] hover:bg-[#275D41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white transition-colors cursor-pointer"
      >
        <Play className="w-4 h-4 fill-current" />
        <span>Start Game</span>
      </button>
    </div>
  )
);

PlaySetupPanel.displayName = 'PlaySetupPanel';
