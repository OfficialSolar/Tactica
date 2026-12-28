import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Side } from '../../types/chess';
import { formatClockMs } from '../../utils/gameConfig';

export interface ClockStore {
  getMs: (side: Side) => number;
  setBoth: (wMs: number, bMs: number) => void;
  addMs: (side: Side, deltaMs: number) => void;
  deductMs: (side: Side, deltaMs: number) => { prev: number; next: number };
  subscribe: (listener: () => void) => () => void;
}

export function createClockStore(initialWMs = 0, initialBMs = 0): ClockStore {
  let wMs = Math.max(0, initialWMs);
  let bMs = Math.max(0, initialBMs);
  const listeners = new Set<() => void>();

  const notify = () => {
    listeners.forEach((fn) => fn());
  };

  return {
    getMs: (side) => (side === 'w' ? wMs : bMs),
    setBoth: (nextW, nextB) => {
      const clampedW = Math.max(0, nextW);
      const clampedB = Math.max(0, nextB);
      if (clampedW === wMs && clampedB === bMs) return;
      wMs = clampedW;
      bMs = clampedB;
      notify();
    },
    addMs: (side, deltaMs) => {
      if (deltaMs <= 0) return;
      if (side === 'w') wMs += deltaMs;
      else bMs += deltaMs;
      notify();
    },
    deductMs: (side, deltaMs) => {
      const prev = side === 'w' ? wMs : bMs;
      const next = Math.max(0, prev - Math.max(0, deltaMs));
      if (next !== prev) {
        if (side === 'w') wMs = next;
        else bMs = next;
        notify();
      }
      return { prev, next };
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

interface PlayerClockReadoutProps {
  side: Side;
  clockStore: ClockStore;
  isActiveTurn: boolean;
  isPlaying: boolean;
}

const PlayerClockReadout: React.FC<PlayerClockReadoutProps> = React.memo(
  ({ side, clockStore, isActiveTurn, isPlaying }) => {
    const [display, setDisplay] = useState(() => {
      const ms = clockStore.getMs(side);
      return {
        formatted: formatClockMs(ms),
        isLow: ms <= 20_000,
      };
    });

    useEffect(() => {
      const sync = () => {
        const ms = clockStore.getMs(side);
        const formatted = formatClockMs(ms);
        const isLow = ms <= 20_000;
        setDisplay((prev) =>
          prev.formatted === formatted && prev.isLow === isLow ? prev : { formatted, isLow }
        );
      };
      sync();
      return clockStore.subscribe(sync);
    }, [clockStore, side]);

    const showLow = isPlaying && display.isLow;

    return (
      <span
        className={`font-mono text-sm font-semibold tabular-nums px-2 py-0.5 rounded shrink-0 ${
          showLow
            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            : isActiveTurn
            ? 'bg-[#111827] text-white dark:bg-[#F0F3F7] dark:text-[#0E1116]'
            : 'text-[#525866] dark:text-[#8B949E]'
        }`}
      >
        {display.formatted}
      </span>
    );
  }
);

PlayerClockReadout.displayName = 'PlayerClockReadout';

interface PlayerClockBarProps {
  side: Side;
  label: string;
  lead: number;
  isActiveTurn: boolean;
  isPlaying: boolean;
  isUntimed: boolean;
  showThinking?: boolean;
  clockStore: ClockStore;
  variant: 'mobile' | 'desktop';
}

export const PlayerClockBar: React.FC<PlayerClockBarProps> = React.memo(
  ({
    side,
    label,
    lead,
    isActiveTurn,
    isPlaying,
    isUntimed,
    showThinking = false,
    clockStore,
    variant,
  }) => {
    const containerClass =
      variant === 'mobile'
        ? `w-full flex items-center justify-between gap-2 px-2 h-9 rounded-xl border transition-colors ${
            isActiveTurn
              ? 'bg-white dark:bg-[#161B22] border-[#2F6F4E]/45 dark:border-emerald-500/45'
              : 'bg-transparent border-transparent'
          }`
        : `flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
            isActiveTurn
              ? 'bg-[#F6F7F5] dark:bg-[#0E1116] border-[#2F6F4E]/45 dark:border-emerald-500/45'
              : 'bg-transparent border-transparent'
          }`;

    return (
      <div className={containerClass}>
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className={`w-3.5 h-3.5 rounded-[3px] border shrink-0 ${
              side === 'w' ? 'bg-white border-slate-400' : 'bg-[#1E242B] border-slate-600'
            }`}
          />
          <span className="text-xs font-semibold text-[#111827] dark:text-[#F0F3F7] truncate">
            {label}
          </span>
          {lead > 0 && (
            <span className="text-[11px] font-mono text-[#6B7280] dark:text-[#8B949E] shrink-0">
              +{lead}
            </span>
          )}
          {showThinking && (
            <Loader2 className="w-3 h-3 animate-spin text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
          )}
        </div>
        {!isUntimed && (
          <PlayerClockReadout
            side={side}
            clockStore={clockStore}
            isActiveTurn={isActiveTurn}
            isPlaying={isPlaying}
          />
        )}
      </div>
    );
  }
);

PlayerClockBar.displayName = 'PlayerClockBar';
