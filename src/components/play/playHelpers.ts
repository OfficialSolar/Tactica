import {
  GameReviewSummary,
  LiveAidSettings,
  MoveClassification,
  PuzzleMove,
  Side,
} from '../../types/chess';
import { createEmptyClassificationCounts } from '../../utils/moveClassification';

export { formatPvWithNumbers, computeMaterialDiff } from '../../utils/fenHelpers';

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

export function buildPgn(
  history: GameHistoryEntry[],
  headers: {
    White: string;
    Black: string;
    Result: string;
    Event: string;
    FEN?: string;
  }
): string {
  const lines = [
    `[Event "${headers.Event}"]`,
    `[White "${headers.White}"]`,
    `[Black "${headers.Black}"]`,
    `[Result "${headers.Result}"]`,
  ];
  let startMoveNum = 1;
  let startTurn: Side = 'w';
  if (headers.FEN) {
    lines.push('[SetUp "1"]');
    lines.push(`[FEN "${headers.FEN}"]`);
    const parts = headers.FEN.trim().split(/\s+/);
    if (parts[1] === 'b') startTurn = 'b';
    const parsedNum = parseInt(parts[5] ?? '1', 10);
    if (Number.isFinite(parsedNum) && parsedNum >= 1) startMoveNum = parsedNum;
  }
  const tokens: string[] = [];
  for (let i = 0; i < history.length; i++) {
    const isBlackStartOffset = startTurn === 'b' ? 1 : 0;
    const plyOffset = i + isBlackStartOffset;
    const moveNum = startMoveNum + Math.floor(plyOffset / 2);
    if (i === 0 && startTurn === 'b') {
      tokens.push(`${moveNum}... ${history[i].move.san}`);
    } else if (plyOffset % 2 === 0) {
      tokens.push(`${moveNum}. ${history[i].move.san}`);
    } else {
      tokens.push(history[i].move.san);
    }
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
