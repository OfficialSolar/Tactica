import { Chess } from 'chess.js';
import {
  GameReviewSummary,
  LiveAidSettings,
  MoveClassification,
  PuzzleMove,
  Side,
} from '../../types/chess';
import { createEmptyClassificationCounts } from '../../utils/moveClassification';

export const LIVE_AID_ITEMS: Array<{ key: keyof LiveAidSettings; label: string }> = [
  { key: 'evalBar', label: 'Evaluation Bar' },
  { key: 'moveFeedback', label: 'Move Feedback' },
  { key: 'threatArrows', label: 'Threat Arrows' },
  { key: 'suggestionArrows', label: 'Suggestions' },
  { key: 'engine', label: 'Engine Lines' },
];

export type PlayStatus = 'setup' | 'playing' | 'ended';
export type ColorChoice = 'w' | 'b' | 'random';

export interface GameHistoryEntry {
  move: PuzzleMove;
  fenBefore: string;
  fenAfter: string;
  moverSide: Side;
  classification?: MoveClassification;
  accuracy?: number;
  bestMoveSan?: string;
  openingName?: string;
  scoreCp?: number;
  mateIn?: number | null;
}

export const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
export const REVIEW_DEPTH = 10;
export const AID_ANALYSIS_DEPTH = 15;

export function formatPvWithNumbers(fen: string, pvSan: string[], maxMoves = 6): string {
  const parts = fen.split(' ');
  let turn: Side = parts[1] === 'b' ? 'b' : 'w';
  let moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  const out: string[] = [];

  for (let i = 0; i < Math.min(pvSan.length, maxMoves); i++) {
    const san = pvSan[i];
    if (turn === 'w') {
      out.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      if (i === 0) out.push(`${moveNum}... ${san}`);
      else out.push(san);
      turn = 'w';
      moveNum++;
    }
  }
  return out.join(' ');
}

export function computeMaterialDiff(fen: string): { whiteLead: number } {
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    let w = 0;
    let b = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const c = board[r][f];
        if (!c || c.type === 'k') continue;
        const val = PIECE_VALUES[c.type] ?? 0;
        if (c.color === 'w') w += val;
        else b += val;
      }
    }
    return { whiteLead: w - b };
  } catch {
    return { whiteLead: 0 };
  }
}

export function buildPgn(
  history: GameHistoryEntry[],
  headers: { White: string; Black: string; Result: string; Event: string }
): string {
  const lines = [
    `[Event "${headers.Event}"]`,
    `[White "${headers.White}"]`,
    `[Black "${headers.Black}"]`,
    `[Result "${headers.Result}"]`,
  ];
  const tokens: string[] = [];
  for (let i = 0; i < history.length; i++) {
    if (i % 2 === 0) tokens.push(`${Math.floor(i / 2) + 1}. ${history[i].move.san}`);
    else tokens.push(history[i].move.san);
  }
  if (headers.Result !== '*') tokens.push(headers.Result);
  return `${lines.join('\n')}\n\n${tokens.join(' ')}`.trim();
}

export function summarizeHistory(
  history: GameHistoryEntry[],
  reviewedMap?: Record<number, { classification: MoveClassification; accuracy: number }>
): GameReviewSummary {
  const counts = {
    w: createEmptyClassificationCounts(),
    b: createEmptyClassificationCounts(),
  };
  let wSum = 0;
  let wN = 0;
  let bSum = 0;
  let bN = 0;

  for (let i = 0; i < history.length; i++) {
    const entry = history[i];
    const override = reviewedMap?.[i];
    const cls = override?.classification ?? entry.classification;
    const acc = override?.accuracy ?? entry.accuracy;
    if (cls) {
      counts[entry.moverSide][cls] = (counts[entry.moverSide][cls] ?? 0) + 1;
    }
    if (typeof acc === 'number' && Number.isFinite(acc)) {
      if (entry.moverSide === 'w') {
        wSum += acc;
        wN++;
      } else {
        bSum += acc;
        bN++;
      }
    }
  }

  return {
    whiteAccuracy: wN > 0 ? Math.round((wSum / wN) * 10) / 10 : null,
    blackAccuracy: bN > 0 ? Math.round((bSum / bN) * 10) / 10 : null,
    counts,
  };
}
