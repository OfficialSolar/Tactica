import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Trash2, X } from 'lucide-react';
import { Difficulty, SavedGameRecord, SessionStats } from '../types/chess';
import { formatRelativeDate } from '../utils/gameArchive';
import { getWeakestMotifs } from '../utils/stats';
import { useConfirmAction } from '../utils/useConfirmAction';

interface StatsDrawerProps {
  open: boolean;
  stats: SessionStats;
  savedGames: SavedGameRecord[];
  activeDrillMotifKey: string | null;
  onClose: () => void;
  onStartWeaknessDrill: (motifKey: string, label: string, difficulty: Difficulty) => void;
  onOpenSavedGameInAnalysis: (pgn: string) => void;
  onDeleteSavedGame: (id: string) => void;
  onClearSavedGames: () => void;
}

export const StatsDrawer = React.memo<StatsDrawerProps>(({
  open,
  stats,
  savedGames,
  activeDrillMotifKey,
  onClose,
  onStartWeaknessDrill,
  onOpenSavedGameInAnalysis,
  onDeleteSavedGame,
  onClearSavedGames,
}) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'history'>('stats');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const clearConfirm = useConfirmAction(onClearSavedGames, 3000);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const svgW = 320;
  const svgH = 92;
  const padX = 8;
  const padY = 10;

  const derived = useMemo(() => {
    if (!open) return null;
    const accuracy =
      stats.totalAttempted > 0
        ? Math.round((stats.cleanSolves / stats.totalAttempted) * 100)
        : null;

    const weakestMotifs = getWeakestMotifs(stats, 4);

    // Sparkline geometry
    const history = stats.eloHistory.length > 0 ? stats.eloHistory : [stats.elo];
    const minVal = Math.min(...history);
    const maxVal = Math.max(...history);
    const pad = Math.max(25, Math.round((maxVal - minVal) * 0.18));
    const yMin = minVal - pad;
    const yMax = maxVal + pad;
    const ySpan = Math.max(1, yMax - yMin);

    const plotW = svgW - padX * 2;
    const plotH = svgH - padY * 2;

    const points = history.map((val, idx) => {
      const x =
        history.length === 1
          ? padX + plotW / 2
          : padX + (idx / (history.length - 1)) * plotW;
      const y = padY + plotH - ((val - yMin) / ySpan) * plotH;
      return { x, y, val, idx };
    });

    const linePath =
      points.length === 1
        ? `M ${padX} ${points[0].y} L ${svgW - padX} ${points[0].y}`
        : points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

    const areaPath =
      points.length === 1
        ? `M ${padX} ${points[0].y} L ${svgW - padX} ${points[0].y} L ${svgW - padX} ${svgH} L ${padX} ${svgH} Z`
        : `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${svgH} L ${points[0].x.toFixed(1)} ${svgH} Z`;

    const netTrend =
      history.length >= 2 ? history[history.length - 1] - history[0] : 0;

    return {
      accuracy,
      weakestMotifs,
      history,
      minVal,
      maxVal,
      points,
      linePath,
      areaPath,
      netTrend,
    };
  }, [open, stats]);

  const accuracy = derived?.accuracy ?? null;
  const weakestMotifs = derived?.weakestMotifs ?? [];
  const history = derived?.history ?? [stats.elo];
  const minVal = derived?.minVal ?? stats.elo;
  const maxVal = derived?.maxVal ?? stats.elo;
  const points = derived?.points ?? [];
  const linePath = derived?.linePath ?? '';
  const areaPath = derived?.areaPath ?? '';
  const netTrend = derived?.netTrend ?? 0;

  const activePoint =
    points.length > 0
      ? hoveredIdx !== null && points[hoveredIdx]
        ? points[hoveredIdx]
        : points[points.length - 1]
      : { x: padX, y: padY, val: stats.elo, idx: 0 };

  return (
    <div
      aria-hidden={!open}
      inert={!open || undefined}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto visible' : 'opacity-0 pointer-events-none invisible'
      }`}
    >
      {/* Subtle Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/30 dark:bg-black/55 backdrop-blur-[1px]"
      />

      {/* Slide-Over Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Progress and statistics"
        className={`absolute top-0 right-0 h-full w-full max-w-[380px] bg-white dark:bg-[#161B22] border-l border-[#E4E7EC] dark:border-[#262C36] shadow-2xl flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="px-6 h-14 flex items-center justify-between border-b border-[#E4E7EC] dark:border-[#262C36] shrink-0">
          <h2 className="text-sm font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            {activeTab === 'stats' ? 'Progress & Stats' : 'Game History'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stats drawer"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7] hover:bg-[#F1F3F2] dark:hover:bg-[#21262D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Switcher: Stats | History */}
        <div className="px-6 pt-3 pb-2 shrink-0 border-b border-[#ECEEEB] dark:border-[#242B35]">
          <div
            role="tablist"
            aria-label="Progress and history views"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F1F3F2] dark:bg-[#0E1116]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stats'}
              onClick={() => setActiveTab('stats')}
              className={`py-1.5 px-3 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'stats'
                  ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              Stats
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`py-1.5 px-3 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer tabular-nums ${
                activeTab === 'history'
                  ? 'bg-white dark:bg-[#21262D] text-[#111827] dark:text-[#F0F3F7] shadow-xs'
                  : 'text-[#525866] dark:text-[#8B949E] hover:text-[#111827] dark:hover:text-[#F0F3F7]'
              }`}
            >
              History{savedGames.length > 0 ? ` (${savedGames.length})` : ''}
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {activeTab === 'stats' ? (
            <>
          {/* 1. Personal Puzzle Elo + Sparkline */}
          <section>
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-xs text-[#525866] dark:text-[#8B949E]">
                  Personal Puzzle Elo
                </div>
                <div className="mt-1 flex items-baseline gap-2.5 tabular-nums">
                  <span className="text-3xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                    {stats.elo}
                  </span>
                  {stats.lastEloDelta !== null && stats.lastEloDelta !== 0 && (
                    <span
                      className={`text-xs font-semibold ${
                        stats.lastEloDelta > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {stats.lastEloDelta > 0
                        ? `+${stats.lastEloDelta}`
                        : `−${Math.abs(stats.lastEloDelta)}`}{' '}
                      last
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right text-xs text-[#525866] dark:text-[#8B949E] tabular-nums">
                <div>Peak {stats.peakElo}</div>
                {history.length >= 2 && (
                  <div className="mt-0.5 text-[11px]">
                    {netTrend >= 0 ? `+${netTrend}` : `−${Math.abs(netTrend)}`} recent
                  </div>
                )}
              </div>
            </div>

            {/* Inline SVG Rating Sparkline */}
            <div className="mt-3.5 pt-2">
              <div className="flex items-center justify-between text-[11px] text-[#8B949E] dark:text-[#6E7681] tabular-nums mb-1">
                <span>
                  {hoveredIdx !== null
                    ? `Puzzle #${hoveredIdx + 1}: ${activePoint.val} Elo`
                    : `Last ${history.length} rated ${history.length === 1 ? 'point' : 'points'}`}
                </span>
                <span>
                  {minVal} – {maxVal}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-[92px] overflow-visible"
                role="img"
                aria-label={`Personal Elo trend from ${history[0]} to ${stats.elo}`}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <defs>
                  <linearGradient id="tactica-elo-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2F6F4E" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#2F6F4E" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {/* Horizontal baseline guides */}
                <line
                  x1={padX}
                  y1={padY}
                  x2={svgW - padX}
                  y2={padY}
                  stroke="currentColor"
                  className="text-[#E9ECEF] dark:text-[#262C36]"
                  strokeDasharray="2 3"
                />
                <line
                  x1={padX}
                  y1={svgH - padY}
                  x2={svgW - padX}
                  y2={svgH - padY}
                  stroke="currentColor"
                  className="text-[#E9ECEF] dark:text-[#262C36]"
                  strokeDasharray="2 3"
                />
                <path d={areaPath} fill="url(#tactica-elo-fill)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke="#2F6F4E"
                  className="dark:stroke-emerald-400"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Interactive hover hit zones */}
                {points.map((p) => (
                  <circle
                    key={p.idx}
                    cx={p.x}
                    cy={p.y}
                    r="10"
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(p.idx)}
                  />
                ))}
                {/* Active point marker */}
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4"
                  className="fill-[#2F6F4E] dark:fill-emerald-400 stroke-white dark:stroke-[#161B22]"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 2. Challenge Mode Best Scores */}
          <section>
            <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E] mb-3">
              Challenge Records
            </h3>
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Rush 3m</div>
                <div className="text-xl font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {stats.bestScores.rush3}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Rush 5m</div>
                <div className="text-xl font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {stats.bestScores.rush5}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Survival</div>
                <div className="text-xl font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {stats.bestScores.survival}
                </div>
              </div>
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 3. Session Overview */}
          <section>
            <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E] mb-3">
              Practice Overview
            </h3>
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Solved</div>
                <div className="text-lg font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {stats.totalSolved}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Accuracy</div>
                <div className="text-lg font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {accuracy !== null ? `${accuracy}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E]">Best Streak</div>
                <div className="text-lg font-semibold text-[#111827] dark:text-[#F0F3F7] mt-0.5">
                  {stats.bestStreak}
                </div>
              </div>
            </div>
            <div className="mt-2.5 text-xs text-[#6B7280] dark:text-[#8B949E] tabular-nums">
              Easy {stats.byDifficulty.easy.solved} · Medium {stats.byDifficulty.medium.solved} · Hard{' '}
              {stats.byDifficulty.hard.solved}
            </div>
          </section>

          <div className="h-px bg-[#E9ECEF] dark:bg-[#262C36]" />

          {/* 4. Weakest Motifs + 1-Click Weakness Drill */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-medium text-[#525866] dark:text-[#8B949E]">
                Weakest Motifs
              </h3>
              <span className="text-[11px] text-[#8B949E] dark:text-[#6E7681]">
                Lowest clean accuracy
              </span>
            </div>

            {weakestMotifs.length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-[#8B949E] leading-relaxed">
                Solve a few puzzles in Practice mode to uncover your weakest tactical motifs and unlock targeted drills.
              </p>
            ) : (
              <div className="space-y-3">
                {weakestMotifs.map((entry) => {
                  const isDrilling = activeDrillMotifKey === entry.motifKey;
                  return (
                    <div
                      key={entry.motifKey}
                      className="flex items-center justify-between gap-3 py-1"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
                            {entry.label}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-[#525866] dark:text-[#8B949E] shrink-0">
                            {entry.accuracy}% ({entry.solved}/{entry.attempted})
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#ECEEEB] dark:bg-[#21262D] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              entry.accuracy < 50
                                ? 'bg-rose-500/80 dark:bg-rose-400/80'
                                : entry.accuracy < 80
                                ? 'bg-amber-500/80 dark:bg-amber-400/80'
                                : 'bg-emerald-600/80 dark:bg-emerald-400/80'
                            }`}
                            style={{ width: `${Math.max(6, entry.accuracy)}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onStartWeaknessDrill(entry.motifKey, entry.label, entry.difficulty);
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                          isDrilling
                            ? 'bg-[#2F6F4E] text-white dark:bg-emerald-600'
                            : 'border border-[#E4E7EC] dark:border-[#30363D] text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D]'
                        }`}
                      >
                        <span>{isDrilling ? 'Active' : 'Drill'}</span>
                        {!isDrilling && <ArrowRight className="w-3 h-3" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
            </>
          ) : (
            <section className="space-y-4">
              {savedGames.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-medium text-[#111827] dark:text-[#F0F3F7]">
                    No saved games yet
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#8B949E] leading-relaxed">
                    Completed Local and Bot games are automatically archived here for offline replay and analysis.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums">
                      {savedGames.length} saved {savedGames.length === 1 ? 'game' : 'games'} (up to 50)
                    </span>
                    <button
                      type="button"
                      onClick={clearConfirm.trigger}
                      onBlur={clearConfirm.disarm}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                        clearConfirm.armed
                          ? 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                          : 'border-[#E4E7EC] dark:border-[#30363D] text-[#525866] dark:text-[#8B949E] hover:text-rose-700 dark:hover:text-rose-300 hover:border-rose-500/35'
                      }`}
                    >
                      {clearConfirm.armed ? 'Confirm?' : 'Clear All'}
                    </button>
                  </div>

                  <div className="divide-y divide-[#ECEEEB] dark:divide-[#242B35]">
                    {savedGames.map((game) => {
                      const opponentLabel =
                        game.mode === 'bot'
                          ? `Bot${game.botElo ? ` (${game.botElo})` : ''}`
                          : 'Local game';
                      const fullMoves = Math.max(1, Math.ceil(game.moveCount / 2));
                      const relDate = formatRelativeDate(game.playedAt);
                      const outcomeClass =
                        game.result === '1/2-1/2'
                          ? 'text-[#525866] dark:text-[#8B949E]'
                          : game.mode === 'bot' && game.humanSide
                          ? (game.result === '1-0' && game.humanSide === 'w') ||
                            (game.result === '0-1' && game.humanSide === 'b')
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                          : 'text-[#111827] dark:text-[#F0F3F7]';

                      const metaParts = [
                        opponentLabel,
                        `${fullMoves} ${fullMoves === 1 ? 'move' : 'moves'}`,
                        relDate,
                      ].filter(Boolean);

                      return (
                        <div key={game.id} className="py-3 first:pt-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className={`text-xs font-semibold font-mono tabular-nums ${outcomeClass}`}>
                                  {game.result}
                                </span>
                                <span className="text-xs font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
                                  {game.resultText}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#8B949E] leading-snug">
                                {metaParts.join(' · ')}
                              </div>
                              {game.openingName && (
                                <div className="mt-0.5 text-[11px] text-[#525866] dark:text-[#9CA3AF] truncate">
                                  {game.openingName}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenSavedGameInAnalysis(game.pgn);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E4E7EC] dark:border-[#30363D] text-[11px] font-medium text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F6F7F5] dark:hover:bg-[#21262D] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Analyze</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSavedGame(game.id)}
                                aria-label={`Delete game against ${opponentLabel}`}
                                title="Delete game"
                                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#6B7280] dark:text-[#8B949E] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
});

StatsDrawer.displayName = 'StatsDrawer';
