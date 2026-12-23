import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Difficulty, SessionStats } from '../types/chess';
import { getWeakestMotifs } from '../utils/stats';

interface StatsDrawerProps {
  open: boolean;
  stats: SessionStats;
  activeDrillMotifKey: string | null;
  onClose: () => void;
  onStartWeaknessDrill: (motifKey: string, label: string, difficulty: Difficulty) => void;
}

export const StatsDrawer: React.FC<StatsDrawerProps> = ({
  open,
  stats,
  activeDrillMotifKey,
  onClose,
  onStartWeaknessDrill,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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

  const svgW = 320;
  const svgH = 92;
  const padX = 8;
  const padY = 10;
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

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx]
      ? points[hoveredIdx]
      : points[points.length - 1];

  const netTrend =
    history.length >= 2 ? history[history.length - 1] - history[0] : 0;

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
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
            Progress &amp; Stats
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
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
        </div>
      </aside>
    </div>
  );
};
