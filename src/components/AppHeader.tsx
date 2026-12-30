import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Check, ChevronDown, Settings } from 'lucide-react';
import { AppMode } from '../types/chess';
import { WindowControls } from './WindowControls';

interface AppHeaderProps {
  appMode: AppMode;
  elo: number;
  onSelectMode: (mode: AppMode) => void;
  onResetTab?: (tab: 'puzzle' | 'learn' | 'analysis') => void;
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

const BASE_URL = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
const LOGO_ICON_URL = `${BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`}icon.svg`;

export const AppHeader = React.memo<AppHeaderProps>(
  ({ appMode, elo, onSelectMode, onResetTab, onOpenStats, onOpenSettings }) => {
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
      <header
        data-tauri-drag-region
        className="relative z-40 w-full border-b border-[#E4E7EC]/80 dark:border-[#21262D]/90 bg-white/85 dark:bg-[#0E1116]/90 backdrop-blur-md select-none"
      >
        <div
          data-tauri-drag-region
          className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-2 sm:gap-4"
        >
          {/* Zone 1: Brand Emblem + Wordmark */}
          <div
            data-tauri-drag-region
            className="inline-flex items-center gap-2 shrink-0 min-w-0"
            title="Tactica"
          >
            <img
              src={LOGO_ICON_URL}
              alt="Tactica"
              draggable={false}
              data-tauri-drag-region
              className="w-6 h-6 sm:w-[26px] sm:h-[26px] rounded-[7px] shrink-0 shadow-[0_0_12px_rgba(77,252,153,0.18)] ring-1 ring-emerald-400/25"
            />
            <span
              data-tauri-drag-region
              className="hidden sm:inline text-[15px] font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7] whitespace-nowrap"
            >
              Tactica
            </span>
          </div>

          {/* Zone 2: Grouped Primary Mode Navigation (Play ▾, Puzzle ▾, Learn, Analyze) */}
          <nav
            ref={navRef}
            aria-label="Training modes"
            className="flex items-center gap-3 sm:gap-6 h-full overflow-visible"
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
                      // Clicking Puzzle while already in Rush/Survival jumps straight to Practice
                      if (group.id === 'puzzle' && (appMode === 'rush' || appMode === 'survival')) {
                        closeMenuImmediate();
                        if (onResetTab) onResetTab('puzzle');
                        else onSelectMode('practice');
                        return;
                      }
                      if (isOpen) closeMenuImmediate();
                      else openMenuImmediate(group.id);
                    }}
                    className={`relative h-full inline-flex items-center gap-1 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                      groupActive || isOpen
                        ? 'text-[#111827] dark:text-[#F0F3F7]'
                        : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 opacity-65 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                    {groupActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full transition-all duration-200"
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
                          : 'left-1/2 -translate-x-1/2'
                      }`}
                    >
                      <div className="min-w-[200px] sm:min-w-[216px] max-w-[calc(100vw-20px)] rounded-xl bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md border border-[#E4E7EC] dark:border-[#2A313C] shadow-[0_14px_36px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_40px_-8px_rgba(0,0,0,0.6)] p-1.5 animate-dropdown-in">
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
                                  ? 'bg-[#2F6F4E]/8 dark:bg-emerald-500/12'
                                  : 'hover:bg-[#F3F4F2] dark:hover:bg-[#21262D]'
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
                if (appMode === 'learn' && onResetTab) {
                  closeMenuImmediate();
                  onResetTab('learn');
                } else {
                  selectModeFromMenu('learn');
                }
              }}
              className={`relative h-full inline-flex items-center text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                appMode === 'learn'
                  ? 'text-[#111827] dark:text-[#F0F3F7]'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <span>Learn</span>
              {appMode === 'learn' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full transition-all duration-200"
                />
              )}
            </button>

            <button
              type="button"
              aria-current={appMode === 'analysis' ? 'page' : undefined}
              onClick={(e) => {
                e.currentTarget.blur();
                if (appMode === 'analysis' && onResetTab) {
                  closeMenuImmediate();
                  onResetTab('analysis');
                } else {
                  selectModeFromMenu('analysis');
                }
              }}
              className={`relative h-full inline-flex items-center text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-[#2F6F4E] dark:focus-visible:text-emerald-400 ${
                appMode === 'analysis'
                  ? 'text-[#111827] dark:text-[#F0F3F7]'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              <span>Analyze</span>
              {appMode === 'analysis' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2F6F4E] dark:bg-emerald-400 rounded-full transition-all duration-200"
                />
              )}
            </button>
          </nav>

          {/* Zone 3: Stats Trigger + Settings Button + Unified Windows Titlebar Controls */}
          <div className="flex items-center gap-0.5 sm:gap-1 h-full shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenStats();
              }}
              aria-label="Open progress and Elo statistics"
              className="h-8 px-1.5 sm:px-2.5 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg text-xs font-semibold tabular-nums text-[#374151] dark:text-[#C9D1D9] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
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
              className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#ECEEEB] dark:hover:bg-[#1C2128] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <Settings className="w-4 h-4" />
            </button>

            <WindowControls />
          </div>
        </div>
      </header>
    );
  }
);

AppHeader.displayName = 'AppHeader';
