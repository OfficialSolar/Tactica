import { Chess } from 'chess.js';
import {
  AnalysisNode,
  GameReviewSummary,
  MoveClassification,
  Side,
} from '../types/chess';
import { evalToWhiteWinProb } from './analysisTree';
import { lookupOpeningBook } from './openingBook';

export interface ClassificationMeta {
  symbol: string;
  label: string;
  shortLabel: string;
  badgeBg: string; // solid hex for crisp on-piece badge
  badgeText: string; // text/icon color inside badge
  textClass: string; // Tailwind class for inline text
  order: number;
}

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    symbol: '!!',
    label: 'Brilliant',
    shortLabel: 'Brilliant',
    badgeBg: '#1BADA6',
    badgeText: '#FFFFFF',
    textClass: 'text-[#1BADA6] dark:text-[#2DD4BF]',
    order: 0,
  },
  great: {
    symbol: '!',
    label: 'Great',
    shortLabel: 'Great',
    badgeBg: '#5B8BB4',
    badgeText: '#FFFFFF',
    textClass: 'text-[#4C7EA8] dark:text-[#7EB2DE]',
    order: 1,
  },
  best: {
    symbol: '★',
    label: 'Best',
    shortLabel: 'Best',
    badgeBg: '#81B64C',
    badgeText: '#FFFFFF',
    textClass: 'text-[#5F9230] dark:text-[#96CB61]',
    order: 2,
  },
  good: {
    symbol: '✓',
    label: 'Good',
    shortLabel: 'Good',
    badgeBg: '#6E9D68',
    badgeText: '#FFFFFF',
    textClass: 'text-[#4E7B49] dark:text-[#8CC184]',
    order: 3,
  },
  book: {
    symbol: 'B',
    label: 'Book',
    shortLabel: 'Book',
    badgeBg: '#A88865',
    badgeText: '#FFFFFF',
    textClass: 'text-[#8D6E4C] dark:text-[#C5A480]',
    order: 4,
  },
  inaccuracy: {
    symbol: '?!',
    label: 'Inaccuracy',
    shortLabel: 'Inaccuracy',
    badgeBg: '#E6B84C',
    badgeText: '#FFFFFF',
    textClass: 'text-[#B5891B] dark:text-[#F0C15C]',
    order: 5,
  },
  mistake: {
    symbol: '?',
    label: 'Mistake',
    shortLabel: 'Mistake',
    badgeBg: '#E58F2A',
    badgeText: '#FFFFFF',
    textClass: 'text-[#C67416] dark:text-[#F2A649]',
    order: 6,
  },
  miss: {
    symbol: '×',
    label: 'Miss',
    shortLabel: 'Miss',
    badgeBg: '#EE6B55',
    badgeText: '#FFFFFF',
    textClass: 'text-[#D6503A] dark:text-[#F4816D]',
    order: 7,
  },
  blunder: {
    symbol: '??',
    label: 'Blunder',
    shortLabel: 'Blunder',
    badgeBg: '#CA3431',
    badgeText: '#FFFFFF',
    textClass: 'text-[#B92825] dark:text-[#F05D5A]',
    order: 8,
  },
};

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function countMaterialForSide(chess: Chess, side: Side): number {
  let total = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell && cell.color === side) {
        total += PIECE_VALUES[cell.type] ?? 0;
      }
    }
  }
  return total;
}

/**
 * Heuristic check for whether a move involves a sound tactical sacrifice:
 * moving a non-pawn piece (worth >= 3) onto an attacked square where it is undefended
 * or attacked by a strictly lower-value opponent piece (or capturing with net material dip).
 */
function isSacrificeMove(
  fenBefore: string,
  fenAfter: string,
  playedTo: string,
  moverSide: Side
): boolean {
  try {
    const after = new Chess(fenAfter);
    // Check if the moved piece itself lands on a square where the opponent can win it
    const landed = after.get(playedTo as Parameters<Chess['get']>[0]);
    if (!landed || landed.color !== moverSide || landed.type === 'k' || landed.type === 'p') {
      return false;
    }

    const oppSide: Side = moverSide === 'w' ? 'b' : 'w';
    const oppMoves = after.moves({ verbose: true });
    const capturesOnLanded = oppMoves.filter((m) => m.to === playedTo && m.captured);
    if (capturesOnLanded.length === 0) return false;

    const before = new Chess(fenBefore);
    const landedVal = PIECE_VALUES[landed.type] ?? 0;
    const matDiffBefore = countMaterialForSide(before, moverSide) - countMaterialForSide(before, oppSide);
    const matDiffAfter = countMaterialForSide(after, moverSide) - countMaterialForSide(after, oppSide);

    // Don't label simple recaptures or massive already-up-a-queen positions as brilliant unless truly sacrificing
    if (matDiffBefore > 6) return false;

    const capturedVal = Math.max(0, matDiffAfter - matDiffBefore);

    let minAttacker = capturesOnLanded[0];
    let minAttackerVal = PIECE_VALUES[minAttacker.piece] ?? 9;
    for (let i = 1; i < capturesOnLanded.length; i++) {
      const val = PIECE_VALUES[capturesOnLanded[i].piece] ?? 9;
      if (val < minAttackerVal) {
        minAttacker = capturesOnLanded[i];
        minAttackerVal = val;
      }
    }

    // Lower-value attacker wins net material even if recaptured
    if (landedVal - minAttackerVal > capturedVal) {
      return true;
    }

    // Check if the piece is undefended against the lowest-value capturer
    if (landedVal > capturedVal) {
      const testAfterCapture = new Chess(fenAfter);
      try {
        const cap = testAfterCapture.move({
          from: minAttacker.from,
          to: minAttacker.to,
          promotion: minAttacker.promotion,
        });
        if (!cap) return false;
        const recaptures = testAfterCapture.moves({ verbose: true }).filter((m) => m.to === playedTo);
        if (recaptures.length === 0) {
          return true;
        }
      } catch {
        return false;
      }
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Computes Lichess/Chess.com-style per-move accuracy (0..100) from win-probability loss.
 */
export function computeMoveAccuracy(deltaWinProb: number): number {
  const loss = Math.max(0, deltaWinProb);
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

export interface EnhancedClassifyInput {
  fenBefore: string;
  fenAfter: string;
  ply: number; // 1-based ply count from standard start (or tree root)
  scoreBeforeCp: number;
  mateBefore: number | null;
  scoreAfterCp: number;
  mateAfter: number | null;
  secondBestScoreCp?: number | null;
  secondBestMateIn?: number | null;
  moverSide: Side;
  playedUci: string;
  playedTo: string;
  bestUci: string | null;
  prevOpponentClassification?: MoveClassification;
  isStandardStart: boolean;
}

export interface EnhancedClassifyResult {
  classification: MoveClassification;
  accuracy: number;
  openingName?: string;
}

export function classifyMoveEnhanced(input: EnhancedClassifyInput): EnhancedClassifyResult {
  const {
    fenBefore,
    fenAfter,
    ply,
    scoreBeforeCp,
    mateBefore,
    scoreAfterCp,
    mateAfter,
    secondBestScoreCp,
    secondBestMateIn,
    moverSide,
    playedUci,
    playedTo,
    bestUci,
    prevOpponentClassification,
    isStandardStart,
  } = input;

  const whiteProbBefore = evalToWhiteWinProb(scoreBeforeCp, mateBefore);
  const whiteProbAfter = evalToWhiteWinProb(scoreAfterCp, mateAfter);
  const moverProbBefore = moverSide === 'w' ? whiteProbBefore : 100 - whiteProbBefore;
  const moverProbAfter = moverSide === 'w' ? whiteProbAfter : 100 - whiteProbAfter;
  const winLoss = Math.max(0, moverProbBefore - moverProbAfter);
  const isEngineBest = Boolean(bestUci && playedUci === bestUci);

  const accuracy = isEngineBest ? 100 : computeMoveAccuracy(winLoss);

  // 1. Book move (only when originating from standard starting position & position stays playable)
  if (isStandardStart && ply <= 16 && winLoss <= 11) {
    const openingName = lookupOpeningBook(fenAfter, ply);
    if (openingName) {
      return { classification: 'book', accuracy: Math.max(92, accuracy), openingName };
    }
  }

  // Compute gap vs. 2nd-best move when MultiPV 2 eval is available
  let gapWinProb = 0;
  if (secondBestScoreCp !== undefined && secondBestScoreCp !== null) {
    const whiteProb2 = evalToWhiteWinProb(secondBestScoreCp, secondBestMateIn ?? null);
    const moverProb2 = moverSide === 'w' ? whiteProb2 : 100 - whiteProb2;
    gapWinProb = Math.max(0, moverProbAfter - moverProb2);
  }

  const staysHealthy = moverProbAfter >= 44; // Not losing after the move
  const isBestTier = isEngineBest || winLoss <= 1.8;

  // 2. Brilliant (!!): Near-best move involving a genuine material sacrifice that keeps/creates advantage
  if (
    isBestTier &&
    staysHealthy &&
    ply >= 6 &&
    (mateAfter === null || (moverSide === 'w' ? mateAfter >= 0 : mateAfter <= 0)) &&
    isSacrificeMove(fenBefore, fenAfter, playedTo, moverSide) &&
    (gapWinProb >= 4 || (moverProbBefore >= 40 && moverProbAfter >= 62))
  ) {
    return { classification: 'brilliant', accuracy: 100 };
  }

  // 3. Great (!): Only strong move in a critical position (beats 2nd-best by a wide margin)
  if (
    isBestTier &&
    staysHealthy &&
    gapWinProb >= 12 &&
    moverProbAfter >= 48
  ) {
    return { classification: 'great', accuracy: Math.max(97, accuracy) };
  }

  // 4. Best
  if (isEngineBest || winLoss <= 2.2) {
    return { classification: 'best', accuracy: Math.max(96, accuracy) };
  }

  // 5. Good
  if (winLoss <= 6.2) {
    return { classification: 'good', accuracy };
  }

  // 6. Miss: Opponent just blundered / missed, or we threw away a crushing win/mate into equality/loss.
  // Restrict "miss" to non-losing outcomes; catastrophic drops into lost/mated positions are blunders.
  const prevWasBlunderOrMistake =
    prevOpponentClassification === 'blunder' || prevOpponentClassification === 'miss';
  const threwClearWin =
    (moverProbBefore >= 72 && moverProbAfter <= 58) ||
    (mateBefore !== null &&
      ((moverSide === 'w' && mateBefore > 0) || (moverSide === 'b' && mateBefore < 0)) &&
      (mateAfter === null || (moverSide === 'w' ? mateAfter <= 0 : mateAfter >= 0)));
  const allowsMateAgainstMover =
    mateAfter !== null && (moverSide === 'w' ? mateAfter < 0 : mateAfter > 0);

  if ((prevWasBlunderOrMistake && winLoss >= 14) || (threwClearWin && winLoss >= 12)) {
    if (moverProbAfter >= 35 && !allowsMateAgainstMover) {
      return { classification: 'miss', accuracy };
    }
    return { classification: 'blunder', accuracy };
  }

  // 7. Inaccuracy / Mistake / Blunder
  if (allowsMateAgainstMover && mateBefore === null) {
    return { classification: 'blunder', accuracy };
  }
  if (winLoss <= 12.5) {
    return { classification: 'inaccuracy', accuracy };
  }
  if (winLoss <= 22.5) {
    return { classification: 'mistake', accuracy };
  }
  return { classification: 'blunder', accuracy };
}

export function createEmptyClassificationCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

export function computeGameReviewSummary(
  mainLineNodes: AnalysisNode[],
  startTurn: Side = 'w'
): GameReviewSummary {
  const counts = {
    w: createEmptyClassificationCounts(),
    b: createEmptyClassificationCounts(),
  };
  let wAccSum = 0;
  let wAccN = 0;
  let bAccSum = 0;
  let bAccN = 0;

  for (let i = 1; i < mainLineNodes.length; i++) {
    const node = mainLineNodes[i];
    const cls = node.review?.classification;
    if (!cls) continue;

    // Determine mover side from node.ply and startTurn
    const moverSide: Side =
      (i % 2 === 1) ? startTurn : startTurn === 'w' ? 'b' : 'w';

    counts[moverSide][cls] = (counts[moverSide][cls] ?? 0) + 1;

    if (typeof node.review?.accuracy === 'number' && Number.isFinite(node.review.accuracy)) {
      if (moverSide === 'w') {
        wAccSum += node.review.accuracy;
        wAccN++;
      } else {
        bAccSum += node.review.accuracy;
        bAccN++;
      }
    }
  }

  return {
    whiteAccuracy: wAccN > 0 ? Math.round((wAccSum / wAccN) * 10) / 10 : null,
    blackAccuracy: bAccN > 0 ? Math.round((bAccSum / bAccN) * 10) / 10 : null,
    counts,
  };
}
