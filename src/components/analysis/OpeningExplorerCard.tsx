import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react';
import { lookupOpeningMoves, OpeningBookMove } from '../../utils/openingBook';

interface OpeningExplorerCardProps {
  fen: string;
  onPlayMove: (san: string) => void;
}

export const OpeningExplorerCard: React.FC<OpeningExplorerCardProps> = React.memo(
  ({ fen, onPlayMove }) => {
    const [collapsed, setCollapsed] = useState(false);

    const moves: OpeningBookMove[] = useMemo(() => lookupOpeningMoves(fen), [fen]);

    if (moves.length === 0) return null;

    const maxCount = Math.max(1, moves[0]?.lineCount ?? 1);

    return (
      <div className="px-4 py-3 border-b border-[#ECEEEB] dark:border-[#242B35] flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#2F6F4E] dark:text-emerald-400 shrink-0" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#8B949E] truncate">
              Opening Explorer
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
            <span>{moves.length}</span>
            {collapsed ? (
              <ChevronRight className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </span>
        </button>

        {!collapsed && (
          <div className="flex flex-col gap-1 max-h-[124px] overflow-y-auto pr-1">
            {moves.map((m) => {
              const barPct = Math.max(4, Math.round((m.lineCount / maxCount) * 100));
              return (
                <button
                  key={m.uci}
                  type="button"
                  onClick={() => onPlayMove(m.san)}
                  className="relative shrink-0 w-full min-h-[28px] px-2 py-1 rounded-lg flex items-center justify-between gap-2 text-left hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors overflow-hidden cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#2F6F4E]/35 dark:bg-emerald-400/35 rounded-full"
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="relative flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#111827] dark:text-[#F0F3F7] min-w-[40px] shrink-0">
                      {m.san}
                    </span>
                    <span className="px-1 py-0.5 rounded bg-[#ECEEEB] dark:bg-[#21262D] font-mono text-[10px] font-semibold text-[#525866] dark:text-[#9CA3AF] shrink-0">
                      {m.eco}
                    </span>
                    <span className="text-[11px] text-[#525866] dark:text-[#8B949E] truncate min-w-0">
                      {m.name}
                    </span>
                  </span>
                  <span className="relative text-[11px] font-mono tabular-nums text-[#6B7280] dark:text-[#8B949E] shrink-0">
                    {m.lineCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);

OpeningExplorerCard.displayName = 'OpeningExplorerCard';
