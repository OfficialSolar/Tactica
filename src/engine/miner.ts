import { Chess } from 'chess.js';
import { Difficulty } from '../types/chess';
import { OPENING_LINE_SEQUENCES } from '../utils/openingBook';
import {
  FastBoard,
  FLAG_CAPTURE,
  FLAG_EP,
  PAWN,
  moveFlags,
  moveFrom,
  movePromo,
  moveTo,
  moveToUci,
  PIECE_VALUES,
} from './fastBoard';
import { analyzeRootMoves, findQuickBestMove, MATE_THRESHOLD } from './search';

export interface MinedCandidate {
  fen: string;
  preSetupFen: string;
  setupUci: string;
  motifHint: string;
  searchDepth: number;
  maxPlayerMoves: number;
}

// Sharp, material-balanced full middlegame seeds (real opening/middlegame structures)
const SHARP_MIDDLEGAME_SEEDS: string[] = [
  'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 0 10',
  '2kr1b1r/pp1nqppp/2p1bn2/4p3/4P3/1NN1BP2/PPPQ2PP/2KR1B1R w - - 0 11',
  'r1bq1rk1/ppp2ppp/2n2n2/3pp3/1bB1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8',
  'r1b2rk1/pp2qppp/2n2n2/2bp4/2B1P3/2N2N2/PPP2PPP/R1BQR1K1 w - - 0 10',
  'r3k2r/pp1q1ppp/2n1bn2/2bpp3/4P3/2NPBN2/PPP1QPPP/R3K2R w KQkq - 0 10',
  'r2qk2r/ppp2ppp/2n1bn2/2b1p3/2B1P1b1/2NP1N2/PPP2PPP/R1BQ1RK1 w kq - 0 8',
  'r1b1k2r/ppppqppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6',
  'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8',
  'r1bq1rk1/pp3pbp/2np1np1/4p3/2B1P3/2NPBN2/PPP1QPPP/R4RK1 w - - 0 10',
  'r1bq1rk1/pp2ppbp/2n3p1/2p5/2BP4/2N1PN2/PP3PPP/R1BQ1RK1 w - - 0 9',
];

// Lean, high-tension tactical middlegame & endgame seeds (10-16 pieces, equal material):
// Fast deep search (~2-4ms/probe) + rich back-rank, fork, skewer, passed-pawn & mating-net tactics
const LEAN_TACTICAL_SEEDS: string[] = [
  // Queen + Rook battles (back-rank mates, skewers, multi-move checking forks)
  '4r1k1/5ppp/8/3q4/3Q4/8/5PPP/4R1K1 w - - 0 28',
  '3r2k1/5ppp/p7/3q4/3Q4/P7/5PPP/3R2K1 w - - 0 28',
  '2r3k1/5pp1/p6p/2q5/2Q5/P6P/5PP1/2R3K1 w - - 0 29',
  'r5k1/5ppp/4q3/8/8/4Q3/5PPP/R5K1 w - - 0 27',
  '5rk1/5pp1/2q4p/3p4/3P4/2Q4P/5PP1/5RK1 w - - 0 28',
  '3r2k1/1p3ppp/8/2q5/2Q5/8/1P3PPP/3R2K1 w - - 0 27',
  // Queen + Knight / Bishop battles (royal forks, mating nets, deflections)
  '6k1/5ppp/4n3/3q4/3Q4/4N3/5PPP/6K1 w - - 0 30',
  '6k1/5pp1/4b2p/3q4/3Q4/4B2P/5PP1/6K1 w - - 0 30',
  '5rk1/5ppp/4n3/3q4/3Q4/4N3/5PPP/5RK1 w - - 0 26',
  '5rk1/5ppp/4b3/3q4/3Q4/4B3/5PPP/5RK1 w - - 0 26',
  '6k1/1p3ppp/3n4/2q5/2Q5/3N4/1P3PPP/6K1 w - - 0 29',
  '6k1/pp3pp1/3b3p/4q3/4Q3/3B3P/PP3PP1/6K1 w - - 0 28',
  // Double-Rook & Rook + Minor battles (7th rank, pins, skewers, back-rank tactics)
  '2r2rk1/5ppp/8/3p4/3P4/8/5PPP/2R2RK1 w - - 0 26',
  '4r1k1/p4ppp/8/2n5/2N5/8/P4PPP/4R1K1 w - - 0 28',
  '4r1k1/p4ppp/8/2b5/2B5/8/P4PPP/4R1K1 w - - 0 28',
  '3r2k1/1p3ppp/p7/2P5/2p5/P7/1P3PPP/3R2K1 w - - 0 28',
  // Passed-pawn race & active-king endgames (promotion tactics, quiet threats, skewers)
  '4r1k1/1p3pp1/p2P3p/8/8/P2p3P/1P3PP1/4R1K1 w - - 0 32',
  '6k1/1p3pp1/p1nP3p/8/8/P1Np3P/1P3PP1/6K1 w - - 0 34',
  '3r2k1/5pp1/2P4p/4q3/4Q3/2p4P/5PP1/3R2K1 w - - 0 30',
  '2r3k1/1p3ppp/3P4/4n3/4N3/3p4/1P3PPP/2R3K1 w - - 0 29',
  '4r1k1/5pp1/3P3p/2b5/2B5/3p3P/5PP1/4R1K1 w - - 0 31',
  '6k1/5ppp/2P1q3/8/8/2p1Q3/5PPP/6K1 w - - 0 32',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Checks whether a candidate opponent move looks superficially "safe" (doesn't blatantly
 * move a piece onto a square attacked by a lower-value attacker without recapture value).
 */
function isPlausibleMove(fast: FastBoard, move: number): boolean {
  const from = moveFrom(move);
  const to = moveTo(move);
  const movedType = Math.abs(fast.board[from]);
  const capturedType = Math.abs(fast.board[to]);
  const us = fast.turn;
  const opp = -us;

  if (!fast.makeMove(move)) return false;
  const toAttackedByOpp = fast.isSquareAttacked(to, opp);
  const toDefendedByUs = fast.isSquareAttacked(to, us);
  fast.unmakeMove();

  if (!toAttackedByOpp) return true;
  if (PIECE_VALUES[capturedType] >= PIECE_VALUES[movedType]) return true;
  if (toDefendedByUs && movedType <= 3) return true;
  return false;
}

/**
 * Scores how superficially tempting a candidate move looks to a human player:
 * captures, checks, kingside pawn pushes, piece development, and retreats score higher.
 */
function temptingnessScore(fast: FastBoard, move: number): number {
  const from = moveFrom(move);
  const to = moveTo(move);
  const flags = moveFlags(move);
  const movedType = Math.abs(fast.board[from]);
  const capturedType = (flags & FLAG_EP) !== 0 ? PAWN : Math.abs(fast.board[to]);
  const fromRank = from >> 3;
  const toRank = to >> 3;
  const toFile = to & 7;
  const us = fast.turn;
  const opp = -us;

  let score = 0;
  // Captures are the #1 human blunder magnet
  if ((flags & FLAG_CAPTURE) !== 0) {
    score += 40 + Math.min(35, Math.round(PIECE_VALUES[capturedType] / 25));
  }
  // Pawn pushes near the own king (f3/g3/h3 or f6/g6/h6) are classic weaknesses
  if (movedType === PAWN && toFile >= 5) {
    const ownKingRank = us === 1 ? 7 : 0;
    if (Math.abs(toRank - ownKingRank) <= 3) score += 26;
  }
  // Developing moves off the back rank
  const backRank = us === 1 ? 7 : 0;
  if (movedType >= 2 && movedType <= 3 && fromRank === backRank) {
    score += 22;
  }
  // Active queen or rook sorties / retreats
  if (movedType === 4 || movedType === 5) {
    score += 12;
  }

  if (!fast.makeMove(move)) return -999;
  const givesCheck = fast.inCheck(fast.turn);
  const destAttacked = fast.isSquareAttacked(to, opp);
  const destDefended = fast.isSquareAttacked(to, us);
  fast.unmakeMove();

  if (givesCheck) score += 32;
  if (!destAttacked) score += 20;
  else if (destDefended && movedType <= 3) score += 10;
  else if (PIECE_VALUES[movedType] >= 500 && !((flags & FLAG_CAPTURE) !== 0 && PIECE_VALUES[capturedType] >= PIECE_VALUES[movedType])) {
    // Blatantly putting a Rook/Queen en prise for nothing feels less human
    score -= 35;
  }

  // Add slight jitter so mined puzzles stay varied
  return score + Math.random() * 18;
}

function runSinglePlayout(targetDifficulty: Difficulty): MinedCandidate | null {
  const chess = new Chess();

  const roll = Math.random();
  let isLeanSeed = false;
  if (targetDifficulty === 'easy') {
    if (roll < 0.5 && OPENING_LINE_SEQUENCES.length > 0) {
      const line = pick(OPENING_LINE_SEQUENCES);
      const stopAt = randInt(Math.min(4, line.length), line.length);
      for (let i = 0; i < stopAt; i++) {
        try {
          if (!chess.move(line[i])) break;
        } catch {
          break;
        }
      }
    } else if (roll < 0.75) {
      chess.load(pick(SHARP_MIDDLEGAME_SEEDS));
    } else {
      chess.load(pick(LEAN_TACTICAL_SEEDS));
      isLeanSeed = true;
    }
  } else if (targetDifficulty === 'medium') {
    if (roll < 0.25 && OPENING_LINE_SEQUENCES.length > 0) {
      const line = pick(OPENING_LINE_SEQUENCES);
      const stopAt = randInt(Math.min(6, line.length), line.length);
      for (let i = 0; i < stopAt; i++) {
        try {
          if (!chess.move(line[i])) break;
        } catch {
          break;
        }
      }
    } else if (roll < 0.45) {
      chess.load(pick(SHARP_MIDDLEGAME_SEEDS));
    } else {
      chess.load(pick(LEAN_TACTICAL_SEEDS));
      isLeanSeed = true;
    }
  } else {
    // Hard: favor lean high-tension middlegames & endgames, with real opening seeds mixed in
    if (roll < 0.15 && OPENING_LINE_SEQUENCES.length > 0) {
      const line = pick(OPENING_LINE_SEQUENCES);
      const stopAt = randInt(Math.min(6, line.length), line.length);
      for (let i = 0; i < stopAt; i++) {
        try {
          if (!chess.move(line[i])) break;
        } catch {
          break;
        }
      }
    } else if (roll < 0.3) {
      chess.load(pick(SHARP_MIDDLEGAME_SEEDS));
    } else {
      chess.load(pick(LEAN_TACTICAL_SEEDS));
      isLeanSeed = true;
    }
  }

  const fast = new FastBoard();
  if (!fast.loadFen(chess.fen())) return null;

  // Play 4..7 balanced plies to diversify away from the seed without aborting mid-trade
  const warmupPlies = randInt(4, 7);
  for (let ply = 0; ply < warmupPlies; ply++) {
    if (fast.halfmove >= 100 || fast.isInsufficientMaterial() || fast.isRepetition()) return null;
    const legal = fast.generateLegalMoves();
    if (legal.length < 4) return null;

    let chosenMove: number;
    // If material is temporarily imbalanced (mid-trade), let quick search complete the recapture
    if (Math.abs(fast.materialBalance()) > 100 || Math.random() < 0.5) {
      const quick = findQuickBestMove(fast, 1, 2200);
      chosenMove = quick ? quick.move : pick(legal);
    } else {
      const plausible = legal.filter((m) => isPlausibleMove(fast, m));
      chosenMove = plausible.length > 0 ? pick(plausible) : pick(legal);
    }

    if (!fast.makeMove(chosenMove)) return null;
  }

  // If warmup ended mid-trade, play 1 quick recapture move so preFen starts material-balanced
  if (fast.hasAnyLegalMove() && Math.abs(fast.materialBalance()) > 150) {
    const quick = findQuickBestMove(fast, 1, 2200);
    if (quick) {
      fast.makeMove(quick.move);
    }
  }

  if (fast.halfmove >= 100 || fast.isInsufficientMaterial() || fast.isRepetition()) return null;
  if (Math.abs(fast.materialBalance()) > 170) return null;

  const legalMoves = fast.generateLegalMoves();
  if (legalMoves.length < 4) return null;

  const preFen = fast.toFen();

  // Rank candidate opponent blunders by human temptingness (captures, checks, king-pawn pushes, development)
  const scored = legalMoves
    .map((m) => ({ move: m, score: temptingnessScore(fast, m) }))
    .sort((a, b) => b.score - a.score);
  const maxScan = isLeanSeed ? 14 : 10;
  const candidates = scored.slice(0, maxScan).map((entry) => entry.move);

  const fastPost = new FastBoard();
  const minGap = targetDifficulty === 'hard' ? 260 : 255;

  for (const candMove of candidates) {
    const setupUci = moveToUci(candMove);
    if (!fast.makeMove(candMove)) continue;
    if (!fast.hasAnyLegalMove() || fast.isInsufficientMaterial() || fast.halfmove >= 100) {
      fast.unmakeMove();
      continue;
    }
    const postFen = fast.toFen();
    fast.unmakeMove();

    // On full 26+ piece boards, use a fast depth-2 pre-screen; on lean boards go straight to depth 3
    if (!isLeanSeed && targetDifficulty !== 'hard') {
      const preProbe = analyzeRootMoves(postFen, 2, 14000);
      if (!preProbe || preProbe.aborted || !preProbe.secondBestMove) continue;
      const preBest = preProbe.bestMove.score;
      const preSecond = preProbe.secondBestMove.score;
      const preSpike =
        (preBest >= MATE_THRESHOLD && preSecond < MATE_THRESHOLD) ||
        (preBest >= 300 && preBest - preSecond >= 210);
      if (!preSpike) continue;
    }

    const probe = analyzeRootMoves(postFen, 3, isLeanSeed ? 28000 : 45000);
    if (!probe || probe.aborted || !probe.secondBestMove) continue;

    const best = probe.bestMove.score;
    const second = probe.secondBestMove.score;
    const gap = best - second;

    // Require a clear human blunder (>= 350cp or forced mate) with a unique tactical refutation
    const isSharpSpike =
      (best >= MATE_THRESHOLD && second < MATE_THRESHOLD) ||
      (best >= 350 && gap >= minGap);

    if (!isSharpSpike) continue;

    fastPost.loadFen(postFen);
    const bestMove = probe.bestMove.move;
    const flags = moveFlags(bestMove);
    const isCapture = (flags & FLAG_CAPTURE) !== 0;
    const isPromo = movePromo(bestMove) !== 0;
    const movedType = Math.abs(fastPost.board[moveFrom(bestMove)]);
    const capturedType = (flags & FLAG_EP) !== 0 ? PAWN : Math.abs(fastPost.board[moveTo(bestMove)]);
    const solverColor = fastPost.turn;

    if (!fastPost.makeMove(bestMove)) continue;
    const givesCheck = fastPost.inCheck(fastPost.turn);
    const isMateIn1 = givesCheck && !fastPost.hasAnyLegalMove();
    const destAttackedByOpp = fastPost.isSquareAttacked(moveTo(bestMove), fastPost.turn);
    const destDefendedBySolver = fastPost.isSquareAttacked(moveTo(bestMove), solverColor);
    fastPost.unmakeMove();

    const isQuiet = !isCapture && !givesCheck && !isPromo;
    const isSacrifice =
      destAttackedByOpp &&
      PIECE_VALUES[movedType] > PIECE_VALUES[capturedType] + 100 &&
      (!destDefendedBySolver || PIECE_VALUES[movedType] >= 500);
    // Filter out trivial 1-move "hangs a piece straight to a lower piece/pawn" blunders for Medium/Hard
    const move1PocketsMaterial =
      isCapture && !givesCheck && !isSacrifice && PIECE_VALUES[capturedType] >= 300;

    if (targetDifficulty === 'easy') {
      return {
        fen: postFen,
        preSetupFen: preFen,
        setupUci,
        motifHint: isMateIn1 ? 'Forced Checkmate' : 'Tactical Strike',
        searchDepth: 4,
        maxPlayerMoves: 1,
      };
    }

    if (targetDifficulty === 'medium') {
      if (isMateIn1) continue;
      if (move1PocketsMaterial && best < MATE_THRESHOLD) continue;

      return {
        fen: postFen,
        preSetupFen: preFen,
        setupUci,
        motifHint:
          best >= MATE_THRESHOLD
            ? 'Forced Checkmate'
            : isQuiet
              ? 'Quiet Tactical Strike'
              : isSacrifice
                ? 'Tactical Sacrifice'
                : givesCheck
                  ? 'Forcing Check'
                  : 'Tactical Combination',
        searchDepth: 4,
        maxPlayerMoves: 2,
      };
    }

    // Hard: allow multi-move checks, quiet moves, sacrifices, and mates-in-2/3
    if (isMateIn1) continue;
    if (move1PocketsMaterial && best < MATE_THRESHOLD) continue;
    if (!isQuiet && !isSacrifice && !givesCheck && best < MATE_THRESHOLD) continue;

    return {
      fen: postFen,
      preSetupFen: preFen,
      setupUci,
      motifHint:
        best >= MATE_THRESHOLD
          ? 'Forced Checkmate'
          : isSacrifice
            ? 'Tactical Sacrifice'
            : isQuiet
              ? 'Quiet Tactical Strike'
              : 'Tactical Combination',
      searchDepth: best >= MATE_THRESHOLD ? 5 : 4,
      maxPlayerMoves: 3,
    };
  }

  return null;
}

/**
 * Runs fast local randomized self-play from openingBook.ts prefixes, sharp middlegames,
 * and lean tactical endgames across Easy, Medium, and Hard.
 */
export function mineSelfPlayCandidate(targetDifficulty: Difficulty): MinedCandidate | null {
  const maxTries = targetDifficulty === 'easy' ? 2 : targetDifficulty === 'medium' ? 3 : 4;
  for (let i = 0; i < maxTries; i++) {
    const res = runSinglePlayout(targetDifficulty);
    if (res) return res;
  }
  return null;
}
