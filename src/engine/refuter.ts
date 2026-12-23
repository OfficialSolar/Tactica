import { Chess, Move } from 'chess.js';
import { PromotionPiece, PuzzleMove, RefutationResult } from '../types/chess';
import { moveToUci } from './fastBoard';
import { analyzeRootMoves, MATE_THRESHOLD, mateMovesFromScore } from './search';

function toPuzzleMove(move: Move): PuzzleMove {
  const promo = move.promotion as PromotionPiece | undefined;
  return {
    uci: move.from + move.to + (promo ?? ''),
    from: move.from,
    to: move.to,
    promotion: promo,
    san: move.san,
  };
}

function applyUci(chess: Chess, uci: string): Move | null {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length === 5 ? (uci[4] as PromotionPiece) : undefined;
  try {
    return chess.move({ from, to, promotion });
  } catch {
    return null;
  }
}

function formatEvalFromSolverPerspective(solverScore: number): string {
  if (solverScore <= -MATE_THRESHOLD) {
    const oppMate = mateMovesFromScore(-solverScore) ?? 1;
    return `−M${oppMate}`;
  }
  if (solverScore >= MATE_THRESHOLD) {
    const playerMate = mateMovesFromScore(solverScore) ?? 1;
    return `+M${playerMate}`;
  }
  const pawns = solverScore / 100;
  if (Math.abs(pawns) < 0.15) return '0.0';
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}

/**
 * Evaluates a player's wrong move locally using our alpha-beta engine and builds a
 * concise 1-to-3 ply refutation line explaining why the move fails.
 */
export function analyzeWrongMoveRefutation(
  fenBefore: string,
  wrongMoveUci: string
): RefutationResult | null {
  let chess: Chess;
  try {
    chess = new Chess(fenBefore);
  } catch {
    return null;
  }

  const appliedWrong = applyUci(chess, wrongMoveUci);
  if (!appliedWrong) return null;

  const wrongMove = toPuzzleMove(appliedWrong);
  const fenAfterWrong = chess.fen();

  // Edge case: wrong move causes immediate stalemate or draw
  if (chess.isStalemate()) {
    return {
      wrongMove,
      fenBefore,
      fenAfterWrong,
      replyLine: [],
      evalScore: 0,
      evalLabel: '0.0',
      summary: `${wrongMove.san} results in stalemate, letting the opponent draw.`,
    };
  }
  if (chess.isDraw()) {
    return {
      wrongMove,
      fenBefore,
      fenAfterWrong,
      replyLine: [],
      evalScore: 0,
      evalLabel: '0.0',
      summary: `${wrongMove.san} allows an immediate draw.`,
    };
  }

  // Search opponent's strongest punishing reply (depth 4, fallback to 3 if tight)
  let analysis = analyzeRootMoves(fenAfterWrong, 4, 240000);
  if (!analysis || analysis.aborted) {
    analysis = analyzeRootMoves(fenAfterWrong, 3, 180000);
  }
  if (!analysis || !analysis.bestMove) {
    return {
      wrongMove,
      fenBefore,
      fenAfterWrong,
      replyLine: [],
      evalScore: 0,
      evalLabel: '0.0',
      summary: `${wrongMove.san} lets the opponent escape the winning tactic.`,
    };
  }

  const oppScore = analysis.bestMove.score;
  const solverScore = -oppScore;
  const evalLabel = formatEvalFromSolverPerspective(solverScore);

  // Extract up to 3 legal plies from the principal variation (opponent reply, defense, punish)
  const replyLine: PuzzleMove[] = [];
  const pvSim = new Chess(fenAfterWrong);
  const pvMoves = analysis.bestMove.pv.slice(0, 3);

  for (const encoded of pvMoves) {
    const uci = moveToUci(encoded);
    const applied = applyUci(pvSim, uci);
    if (!applied) break;
    replyLine.push(toPuzzleMove(applied));
    if (pvSim.isGameOver()) break;
  }

  // Guarantee at least the primary opponent reply is present
  if (replyLine.length === 0) {
    const fallbackSim = new Chess(fenAfterWrong);
    const applied = applyUci(fallbackSim, analysis.bestMove.uci);
    if (applied) replyLine.push(toPuzzleMove(applied));
  }

  const firstReply = replyLine[0];
  let summary: string;

  if (oppScore >= MATE_THRESHOLD) {
    const mateIn = mateMovesFromScore(oppScore) ?? 1;
    summary = firstReply
      ? `Opponent forces mate in ${mateIn} starting with ${firstReply.san}.`
      : `Opponent forces checkmate in ${mateIn}.`;
  } else if (oppScore >= 250) {
    summary = firstReply
      ? `Opponent punishes with ${firstReply.san}, taking a decisive advantage.`
      : `Loses decisive material to the opponent's reply.`;
  } else if (oppScore >= -80) {
    summary = firstReply
      ? `Throws away the winning line — opponent defends cleanly with ${firstReply.san}.`
      : `Gives up the winning advantage and lets the opponent equalize.`;
  } else {
    summary = firstReply
      ? `Misses the sharpest forcing win; opponent stays in the game with ${firstReply.san}.`
      : `Much slower than the forced winning line.`;
  }

  return {
    wrongMove,
    fenBefore,
    fenAfterWrong,
    replyLine,
    evalScore: solverScore,
    evalLabel,
    summary,
  };
}
