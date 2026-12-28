import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Check, ChevronDown, Settings } from 'lucide-react';
import { AppMode } from '../types/chess';

interface AppHeaderProps {
  appMode: AppMode;
  elo: number;
  onSelectMode: (mode: AppMode) => void;
  onOpenStats: () => void;
  onOpenSettings: () => void;
}

const NAV_GROUPS: Array<{
  id: 'play' | 'puzzle';
  label: string;
  items: Array<{ value: AppMode; label: string; desc: string }>;
}> = [
  {
    id: 'play',
    label: 'Play',
    items: [
      { value: 'local', label: 'Local', desc: 'Two players on one device' },
      { value: 'bot', label: 'Bot', desc: '25 levels · 250–3200 Elo' },
    ],
  },
  {
    id: 'puzzle',
    label: 'Puzzle',
    items: [
      { value: 'practice', label: 'Practice', desc: 'Adaptive tactics & hints' },
      { value: 'rush', label: 'Rush', desc: 'Timed sprint, no strikes' },
      { value: 'survival', label: 'Survival', desc: 'Untimed, 3 strikes' },
    ],
  },
];

export const AppHeader = React.memo<AppHeaderProps>(
  ({ appMode, elo, onSelectMode, onOpenStats, onOpenSettings }) => {
    const [openMenu, setOpenMenu] = useState<'play' | 'puzzle' | null>(null);
    const navRef = useRef<HTMLElement | null>(null);
    const menuCloseTimerRef = useRef<number | null>(null);

    const openMenuImmediate = useCallback((menu: 'play' | 'puzzle') => {
      if (menuCloseTimerRef.current !== null) {
        window.clearTimeout(menuCloseTimerRef.current);
        menuCloseTimerRef.current = null;
      }
      setOpenMenu(menu);
    }, []);

    const scheduleMenuClose = useCallback(() => {
      if (menuCloseTimerRef.current !== null) {
        window.clearTimeout(menuCloseTimerRef.current);
      }
      menuCloseTimerRef.current = window.setTimeout(() => {
        menuCloseTimerRef.current = null;
        setOpenMenu(null);
      }, 120);
    }, []);

    const closeMenuImmediate = useCallback(() => {
      if (menuCloseTimerRef.current !== null) {
        window.clearTimeout(menuCloseTimerRef.current);
        menuCloseTimerRef.current = null;
      }
      setOpenMenu(null);
    }, []);

    useEffect(() => {
      if (!openMenu) return;
      const handlePointerDown = (e: PointerEvent) => {
        if (navRef.current && !navRef.current.contains(e.target as Node)) {
          closeMenuImmediate();
        }
      };
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') closeMenuImmediate();
      };
      document.addEventListener('pointerdown', handlePointerDown);
      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('pointerdown', handlePointerDown);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }, [openMenu, closeMenuImmediate]);

    useEffect(() => {
      return () => {
        if (menuCloseTimerRef.current !== null) {
          window.clearTimeout(menuCloseTimerRef.current);
        }
      };
    }, []);

    const selectModeFromMenu = useCallback(
      (mode: AppMode) => {
        closeMenuImmediate();
        onSelectMode(mode);
      },
      [closeMenuImmediate, onSelectMode]
    );

    return (
      <header className="relative z-40 w-full border-b border-[#E4E7EC]/80 dark:border-[#21262D] bg-white/85 dark:bg-[#0E1116]/90 backdrop-blur-sm">
        <div className="max-w-[1120px] mx-auto px-3 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <span className="text-base sm:text-lg font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] whitespace-nowrap shrink-0">
            Tactica
          </span>

          {/* Zone 2: Grouped Primary Mode Navigation (Play ▾, Puzzle ▾, Learn, Analyze) */}
          <nav
            ref={navRef}
            aria-label="Training modes"
            className="flex items-center gap-3 sm:gap-7 h-full overflow-visible"
          >
            {NAV_GROUPS.map((group) => {
              const groupActive = group.items.some((i) => i.value === appMode);
              const isOpen = openMenu === group.id;
              return (
                <div
                  key={group.id}
                  className="relative h-full flex items-center"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') openMenuImmediate(group.id);
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') scheduleMenuClose();
                  }}
                >
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (isOpen) closeMenuImmediate();
                      else openMenuImmediate(group.id);
                    }}
                    className={`relative h-full inline-flex items-center gap-0.5 sm:gap-1 text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                      groupActive || isOpen
                        ? 'text-[#111827] dark:text-[#F0F3F7]'
                        : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 opacity-70 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                    {groupActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full"
                      />
                    )}
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      aria-label={`${group.label} modes`}
                      className={`absolute top-full pt-1.5 z-50 ${
                        group.id === 'play'
                          ? 'left-0 sm:left-1/2 sm:-translate-x-1/2'
                          : 'right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2'
                      }`}
                    >
                      <div className="min-w-[200px] sm:min-w-[216px] max-w-[calc(100vw-20px)] rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#242B35] shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)] p-1.5">
                        {group.items.map((item) => {
                          const active = appMode === item.value;
                          return (
                            <button
                              key={item.value}
                              role="menuitemradio"
                              aria-checked={active}
                              type="button"
                              onClick={() => selectModeFromMenu(item.value)}
                              className={`w-full flex items-start justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#2F6F4E]/8 dark:bg-emerald-500/10'
                                  : 'hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div
                                  className={`text-sm font-medium leading-tight ${
                                    active
                                      ? 'text-[#2F6F4E] dark:text-emerald-300'
                                      : 'text-[#111827] dark:text-[#F0F3F7]'
                                  }`}
                                >
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] mt-0.5 leading-snug">
                                  {item.desc}
                                </div>
                              </div>
                              {active && (
                                <Check className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0 mt-0.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              aria-current={appMode === 'learn' ? 'page' : undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                selectModeFromMenu('learn');
              }}
              className={`relative h-full inline-flex items-center text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                appMode === 'learn'
                  ? 'text-[#111827] dark:text-[#F0F3F7]'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <span>Learn</span>
              {appMode === 'learn' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full"
                />
              )}
            </button>

            <button
              type="button"
              aria-current={appMode === 'analysis' ? 'page' : undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                selectModeFromMenu('analysis');
              }}
              className={`relative h-full inline-flex items-center text-[13px] sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                appMode === 'analysis'
                  ? 'text-[#111827] dark:text-[#F0F3F7]'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <span>Analyze</span>
              {appMode === 'analysis' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full"
                />
              )}
            </button>
          </nav>

          {/* Zone 3: Stats Drawer Trigger + Settings Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenStats();
              }}
              aria-label="Open progress and Elo statistics"
              className="h-9 px-2 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg text-xs font-semibold tabular-nums text-[#374151] dark:text-[#C9D1D9] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <BarChart3 className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
              <span>{elo}</span>
              <span className="hidden sm:inline font-normal text-[#6B7280] dark:text-[#8B949E]">
                Elo
              </span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              aria-label="Open settings"
              title="Settings"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>
    );
  }
);

AppHeader.displayName = 'AppHeader';
