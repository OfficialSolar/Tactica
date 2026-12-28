import { Chess } from 'chess.js';
import { Difficulty } from '../types/chess';
import { OPENING_LINE_SEQUENCES } from '../utils/openingBook';
import {
  FastBoard,
  FLAG_CAPTURE,
  moveFlags,
  moveFrom,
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

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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

function runSinglePlayout(targetDifficulty: Difficulty): MinedCandidate | null {
  const chess = new Chess();

  const roll = Math.random();
  let isLeanSeed = false;
  if (targetDifficulty === 'easy') {
    if (roll < 0.45 && OPENING_LINE_SEQUENCES.length > 0) {
      const line = pick(OPENING_LINE_SEQUENCES);
      const stopAt = randInt(Math.min(5, line.length), line.length);
      for (let i = 0; i < stopAt; i++) {
        try {
          if (!chess.move(line[i])) break;
        } catch {
          break;
        }
      }
    } else if (roll < 0.7) {
      chess.load(pick(SHARP_MIDDLEGAME_SEEDS));
    } else {
      chess.load(pick(LEAN_TACTICAL_SEEDS));
      isLeanSeed = true;
    }
  } else if (targetDifficulty === 'medium') {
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
  } else {
    // Hard: heavily favor lean high-tension middlegames & endgames for fast multi-move combos
    if (roll < 0.1 && OPENING_LINE_SEQUENCES.length > 0) {
      const line = pick(OPENING_LINE_SEQUENCES);
      const stopAt = randInt(Math.min(6, line.length), line.length);
      for (let i = 0; i < stopAt; i++) {
        try {
          if (!chess.move(line[i])) break;
        } catch {
          break;
        }
      }
    } else if (roll < 0.2) {
      chess.load(pick(SHARP_MIDDLEGAME_SEEDS));
    } else {
      chess.load(pick(LEAN_TACTICAL_SEEDS));
      isLeanSeed = true;
    }
  }

  const fast = new FastBoard();

  // Play 4..7 balanced plies to diversify away from the seed without aborting mid-trade
  const warmupPlies = randInt(4, 7);
  for (let ply = 0; ply < warmupPlies; ply++) {
    if (chess.isGameOver()) return null;
    fast.loadFen(chess.fen());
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

    const uci = moveToUci(chosenMove);
    try {
      chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
    } catch {
      return null;
    }
  }

  // If warmup ended mid-trade, play 1 quick recapture move so preFen starts material-balanced
  if (!chess.isGameOver()) {
    fast.loadFen(chess.fen());
    if (Math.abs(fast.materialBalance()) > 150) {
      const quick = findQuickBestMove(fast, 1, 2200);
      if (quick) {
        const uci = moveToUci(quick.move);
        try {
          chess.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length === 5 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
          });
        } catch {
          return null;
        }
      }
    }
  }

  if (chess.isGameOver()) return null;

  const preFen = chess.fen();
  fast.loadFen(preFen);
  if (Math.abs(fast.materialBalance()) > 170) return null;

  const legalMoves = fast.generateLegalMoves();
  if (legalMoves.length < 4) return null;

  let candidates: number[];
  if (targetDifficulty === 'easy') {
    candidates = shuffleInPlace([...legalMoves]).slice(0, isLeanSeed ? 12 : 8);
  } else {
    const plausible = shuffleInPlace(legalMoves.filter((m) => isPlausibleMove(fast, m)));
    const other = shuffleInPlace(legalMoves.filter((m) => !plausible.includes(m)));
    const maxScan = isLeanSeed ? 14 : 9;
    candidates = [
      ...plausible.slice(0, Math.ceil(maxScan * 0.8)),
      ...other.slice(0, 3),
    ].slice(0, maxScan);
  }

  const fastPost = new FastBoard();
  const minGap = targetDifficulty === 'hard' ? 260 : 255;

  for (const candMove of candidates) {
    const setupUci = moveToUci(candMove);
    let applied: ReturnType<Chess['move']> | null = null;
    try {
      applied = chess.move({
        from: setupUci.slice(0, 2),
        to: setupUci.slice(2, 4),
        promotion: setupUci.length === 5 ? (setupUci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
    } catch {
      continue;
    }
    if (!applied) continue;

    if (chess.isGameOver()) {
      chess.undo();
      continue;
    }

    const postFen = chess.fen();
    chess.undo();

    // On full 26+ piece boards, use a fast depth-2 pre-screen; on lean boards go straight to depth 3
    if (!isLeanSeed && targetDifficulty !== 'hard') {
      const preProbe = analyzeRootMoves(postFen, 2, 14000);
      if (!preProbe || preProbe.aborted || !preProbe.secondBestMove) continue;
      const preBest = preProbe.bestMove.score;
      const preSecond = preProbe.secondBestMove.score;
      const preSpike =
        (preBest >= MATE_THRESHOLD && preSecond < MATE_THRESHOLD) ||
        (preBest >= 230 && preBest - preSecond >= 190);
      if (!preSpike) continue;
    }

    const probe = analyzeRootMoves(postFen, 3, isLeanSeed ? 28000 : 45000);
    if (!probe || probe.aborted || !probe.secondBestMove) continue;

    const best = probe.bestMove.score;
    const second = probe.secondBestMove.score;
    const gap = best - second;

    const isSharpSpike =
      (best >= MATE_THRESHOLD && second < MATE_THRESHOLD) ||
      (best >= 285 && gap >= minGap);

    if (!isSharpSpike) continue;

    fastPost.loadFen(postFen);
    const bestMove = probe.bestMove.move;
    const isCapture = (moveFlags(bestMove) & FLAG_CAPTURE) !== 0;
    const movedType = Math.abs(fastPost.board[moveFrom(bestMove)]);
    const capturedType = Math.abs(fastPost.board[moveTo(bestMove)]);
    const solverColor = fastPost.turn;

    if (!fastPost.makeMove(bestMove)) continue;
    const givesCheck = fastPost.inCheck(fastPost.turn);
    const isMateIn1 = givesCheck && fastPost.generateLegalMoves().length === 0;
    const destAttackedByOpp = fastPost.isSquareAttacked(moveTo(bestMove), fastPost.turn);
    const destDefendedBySolver = fastPost.isSquareAttacked(moveTo(bestMove), solverColor);
    fastPost.unmakeMove();

    const isQuiet = !isCapture && !givesCheck;
    const isSacrifice =
      destAttackedByOpp &&
      PIECE_VALUES[movedType] > PIECE_VALUES[capturedType] + 100 &&
      (!destDefendedBySolver || PIECE_VALUES[movedType] >= 500);
    // Any non-check, non-sacrifice capture of a >= 300cp piece resolves material on Move 1 (Easy)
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
