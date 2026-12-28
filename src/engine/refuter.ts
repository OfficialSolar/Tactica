import { Chess, Move, Square } from 'chess.js';
import { PuzzleMove, RefutationResult, Side } from '../types/chess';
import { PIECE_CP, PIECE_NAME, applyUci, toPuzzleMove } from './chessUtils';
import { moveToUci } from './fastBoard';
import { analyzeRootMoves, MATE_THRESHOLD, mateMovesFromScore } from './search';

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

function materialForSide(chess: Chess, side: Side): number {
  let sum = 0;
  for (const row of chess.board()) {
    for (const p of row) {
      if (!p || p.color !== side) continue;
      sum += PIECE_CP[p.type] ?? 0;
    }
  }
  return sum;
}

function countAttackedHighValueTargets(chess: Chess, side: Side, fromSq: Square): string[] {
  const targets: string[] = [];
  const enemy: Side = side === 'w' ? 'b' : 'w';
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== enemy) continue;
      if (cell.type === 'p') continue;
      if (cell.type === 'k' || PIECE_CP[cell.type] >= 320) {
        if (chess.attackers(cell.square, side).includes(fromSq)) {
          targets.push(`${PIECE_NAME[cell.type]} on ${cell.square}`);
        }
      }
    }
  }
  return targets;
}

function describeMoveAction(
  fenBeforeMove: string,
  move: Move,
  isSolverMove: boolean,
  isFirstWrongMove: boolean
): string {
  const sim = new Chess(fenBeforeMove);
  const applied = sim.move({ from: move.from, to: move.to, promotion: move.promotion });
  if (!applied) return `${move.san} is played.`;

  const mover = isSolverMove ? 'You' : 'Opponent';
  const pieceWord = PIECE_NAME[applied.piece] ?? 'piece';
  const capturedWord = applied.captured ? PIECE_NAME[applied.captured] : null;
  const side = applied.color as Side;
  const enemy: Side = side === 'w' ? 'b' : 'w';

  if (sim.isCheckmate()) {
    return `${mover} play${isSolverMove ? '' : 's'} ${applied.san} — checkmate, ending the game immediately.`;
  }
  if (sim.isStalemate()) {
    return `${applied.san} leaves the ${enemy === 'w' ? 'White' : 'Black'} king with no legal moves — stalemate draw.`;
  }

  const parts: string[] = [];
  if (capturedWord) {
    parts.push(`captures your ${isSolverMove ? 'opponent’s ' : ''}${capturedWord} on ${applied.to}`.replace('your opponent’s ', isSolverMove ? 'the ' : 'your '));
  } else {
    parts.push(`moves the ${pieceWord} to ${applied.to}`);
  }

  if (applied.promotion) {
    parts.push(`promoting to a ${PIECE_NAME[applied.promotion] ?? 'queen'}`);
  }

  if (sim.inCheck()) {
    parts.push('giving check');
  }

  // Detect double attack / fork created by this move
  const targets = countAttackedHighValueTargets(sim, side, applied.to as Square);
  if (!isSolverMove && targets.length >= 2) {
    parts.push(`attacking both the ${targets[0]} and the ${targets[1]}`);
  }

  // Detect if the wrong move stepped onto an attacked square undefended
  if (isFirstWrongMove) {
    const attackers = sim.attackers(applied.to as Square, enemy);
    const defenders = sim.attackers(applied.to as Square, side);
    if (attackers.length > 0 && defenders.length === 0) {
      parts.push(`leaving the ${pieceWord} on ${applied.to} undefended`);
    } else if (attackers.length > defenders.length) {
      parts.push(`putting the ${pieceWord} on a heavily attacked square`);
    }
  }

  const prefix = isSolverMove ? `Your move ${applied.san}` : `Opponent replies ${applied.san},`;
  const connector = isSolverMove ? ' ' : ' ';
  return `${prefix}${connector}${parts.join(', ')}.`;
}

/**
 * Evaluates a player's wrong move locally using our alpha-beta engine and builds a
 * detailed 1-to-4 ply refutation explanation showing exactly why the move fails.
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

  const solverSide = chess.turn() as Side;
  const oppSide: Side = solverSide === 'w' ? 'b' : 'w';
  const startMatDiff = materialForSide(chess, solverSide) - materialForSide(chess, oppSide);

  const appliedWrong = applyUci(chess, wrongMoveUci);
  if (!appliedWrong) return null;

  const wrongMove = toPuzzleMove(appliedWrong);
  const fenAfterWrong = chess.fen();

  // Edge case: wrong move causes immediate checkmate, stalemate, or draw
  if (chess.isCheckmate()) {
    return {
      wrongMove,
      fenBefore,
      fenAfterWrong,
      replyLine: [],
      evalScore: 100000,
      evalLabel: '+M0',
      headline: 'Checkmate',
      summary: `${wrongMove.san} delivers checkmate.`,
      details: [`The opponent has no legal moves and is in check.`],
      plyExplanations: [
        describeMoveAction(fenBefore, appliedWrong, true, true),
      ],
      comparisonTip: 'Nice checkmate!',
    };
  }
  if (chess.isStalemate()) {
    return {
      wrongMove,
      fenBefore,
      fenAfterWrong,
      replyLine: [],
      evalScore: 0,
      evalLabel: '0.0',
      headline: 'Blunders into stalemate',
      summary: `${wrongMove.san} results in stalemate, letting the opponent draw immediately.`,
      details: [
        `The opponent has no legal moves left and their king is not in check.`,
        `Instead of converting your advantage, the game ends in a 0.0 draw.`,
      ],
      plyExplanations: [
        describeMoveAction(fenBefore, appliedWrong, true, true),
      ],
      comparisonTip: 'Look for a forcing check or a move that preserves an escape square while maintaining the threat.',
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
      headline: 'Allows an immediate draw',
      summary: `${wrongMove.san} throws away the win by allowing an immediate draw.`,
      details: [
        `After ${wrongMove.san}, the position meets a draw condition (repetition, insufficient material, or 50-move rule).`,
      ],
      plyExplanations: [
        describeMoveAction(fenBefore, appliedWrong, true, true),
      ],
      comparisonTip: 'Keep the tension alive with a forcing move that avoids repetition or liquidation.',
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
      headline: 'Lets the opponent escape',
      summary: `${wrongMove.san} lets the opponent escape the winning tactic.`,
      details: [
        `The position still has stronger forcing ideas that keep maximum pressure on the opponent.`,
      ],
      plyExplanations: [
        describeMoveAction(fenBefore, appliedWrong, true, true),
      ],
      comparisonTip: 'Recheck checks, captures, and direct threats before committing to a quiet move.',
    };
  }

  const oppScore = analysis.bestMove.score;
  const solverScore = -oppScore;
  const evalLabel = formatEvalFromSolverPerspective(solverScore);

  // Extract up to 4 legal plies from the principal variation (opponent reply, defense, punish, follow-up)
  const replyLine: PuzzleMove[] = [];
  const plyExplanations: string[] = [
    describeMoveAction(fenBefore, appliedWrong, true, true),
  ];

  const pvSim = new Chess(fenAfterWrong);
  const pvMoves = analysis.bestMove.pv.slice(0, 4);
  let firstAppliedReply: Move | null = null;
  let lastAppliedReply: Move | null = null;
  let lastEvenMatDiff: number | null = null;

  for (const encoded of pvMoves) {
    const uci = moveToUci(encoded);
    const fenBeforePly = pvSim.fen();
    const applied = applyUci(pvSim, uci);
    if (!applied) break;
    if (!firstAppliedReply) firstAppliedReply = applied;
    lastAppliedReply = applied;
    replyLine.push(toPuzzleMove(applied));
    const isSolverTurn = applied.color === solverSide;
    plyExplanations.push(describeMoveAction(fenBeforePly, applied, isSolverTurn, false));
    if (replyLine.length % 2 === 0) {
      lastEvenMatDiff = materialForSide(pvSim, solverSide) - materialForSide(pvSim, oppSide);
    }
    if (pvSim.isGameOver()) break;
  }

  // Guarantee at least the primary opponent reply is present
  if (replyLine.length === 0) {
    const fallbackSim = new Chess(fenAfterWrong);
    const applied = applyUci(fallbackSim, analysis.bestMove.uci);
    if (applied) {
      firstAppliedReply = applied;
      lastAppliedReply = applied;
      replyLine.push(toPuzzleMove(applied));
      plyExplanations.push(describeMoveAction(fenAfterWrong, applied, false, false));
    }
  }

  const endsOnOppCapture = replyLine.length % 2 === 1 && Boolean(lastAppliedReply?.captured);
  const endMatDiff = endsOnOppCapture && lastEvenMatDiff !== null
    ? lastEvenMatDiff
    : materialForSide(pvSim, solverSide) - materialForSide(pvSim, oppSide);
  const matLostCp = endsOnOppCapture && lastEvenMatDiff === null ? oppScore : startMatDiff - endMatDiff;
  const firstReply = replyLine[0];
  const finalReply = replyLine[replyLine.length - 1];
  const details: string[] = [];

  let headline: string;
  let summary: string;
  let comparisonTip: string;

  if (oppScore >= MATE_THRESHOLD) {
    const mateIn = mateMovesFromScore(oppScore) ?? 1;
    headline = `Allows forced mate in ${mateIn}`;
    summary = firstReply
      ? `Opponent forces mate in ${mateIn} starting with ${firstReply.san}.`
      : `Opponent forces checkmate in ${mateIn}.`;
    details.push(
      `Your move gives the opponent the initiative to force checkmate in ${mateIn} move${mateIn === 1 ? '' : 's'}.`
    );
    if (firstAppliedReply?.captured) {
      details.push(
        `${firstAppliedReply.san} captures your ${PIECE_NAME[firstAppliedReply.captured]} on ${firstAppliedReply.to} with decisive attacking tempo.`
      );
    }
    const backRankCheck =
      pvSim.isCheckmate() &&
      Boolean(finalReply && (finalReply.to.endsWith('1') || finalReply.to.endsWith('8')));
    if (backRankCheck) {
      details.push(`Your king is trapped with no escape square on the back rank.`);
    }
    comparisonTip = 'Always check your opponent’s most forcing replies—especially checks and mates—before playing your move.';
  } else if (oppScore >= 250) {
    const severityCp = endsOnOppCapture ? oppScore : matLostCp;
    const lostLabel = matLostCp >= 250 ? `about ${(matLostCp / 100).toFixed(1)} pawns of material` : 'decisive material';
    headline = `Gives up ${severityCp >= 750 ? 'your queen / game' : severityCp >= 450 ? 'a rook or decisive material' : 'decisive material'}`;
    summary = firstReply
      ? `Opponent punishes with ${firstReply.san}, taking a decisive advantage.`
      : `Loses decisive material to the opponent's reply.`;
    details.push(
      firstAppliedReply?.captured
        ? `${firstAppliedReply.san} wins your ${PIECE_NAME[firstAppliedReply.captured]} on ${firstAppliedReply.to}, turning the tables.`
        : `After ${firstReply?.san ?? 'the best reply'}, the opponent swings the position by ${evalLabel}.`
    );
    if (!endsOnOppCapture && matLostCp >= 250) {
      details.push(`By the end of this line, you lose ${lostLabel}.`);
    }
    comparisonTip = 'Look for a move that keeps your pieces defended or delivers a stronger counter-threat with tempo.';
  } else if (oppScore >= -80) {
    headline = 'Throws away the winning line';
    summary = firstReply
      ? `Throws away the winning line — opponent defends cleanly with ${firstReply.san}.`
      : `Gives up the winning advantage and lets the opponent equalize.`;
    details.push(
      `${wrongMove.san} is not forcing enough, allowing ${firstReply?.san ?? 'an accurate defense'} to neutralize the attack.`
    );
    details.push(`Instead of winning cleanly, the evaluation drops near equality (${evalLabel}).`);
    comparisonTip = 'Check if a different move order, check, or capture prevents the opponent from consolidating.';
  } else {
    headline = 'Misses the sharpest forcing win';
    summary = firstReply
      ? `Misses the sharpest forcing win; opponent stays in the game with ${firstReply.san}.`
      : `Much slower than the forced winning line.`;
    details.push(
      `You still hold a slight edge (${evalLabel}), but ${wrongMove.san} lets the opponent fight on with ${firstReply?.san ?? 'a resilient reply'}.`
    );
    comparisonTip = 'Search for the single forcing move that gives your opponent no counterplay at all.';
  }

  return {
    wrongMove,
    fenBefore,
    fenAfterWrong,
    replyLine,
    evalScore: solverScore,
    evalLabel,
    summary,
    headline,
    details,
    plyExplanations,
    comparisonTip,
  };
}
