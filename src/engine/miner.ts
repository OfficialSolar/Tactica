import { Chess } from 'chess.js';
import { Difficulty } from '../types/chess';
import { FastBoard, moveToUci } from './fastBoard';
import { analyzeRootMoves, findQuickBestMove, MATE_THRESHOLD } from './search';

export interface MinedCandidate {
  fen: string;
  preSetupFen: string;
  setupUci: string;
  motifHint: string;
  searchDepth: number;
  maxPlayerMoves: number;
}

// Varied opening book seeds (SAN sequences) so self-play mines authentic middlegame/endgame positions
const OPENING_SEEDS: string[][] = [
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
  ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
  ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6'],
  ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5'],
  ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4', 'Bg7'],
  ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6'],
  ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'],
];

// Tactical endgame/middlegame perturbation seeds for sharper self-play mining
const ENDGAME_PERTURBATION_SEEDS: string[] = [
  'r2q1rk1/ppp2ppp/2n1bn2/3p4/3P4/2NBPN2/PPP2PPP/R2Q1RK1 w - - 0 9',
  'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 8',
  '2r2rk1/pp1n1ppp/2n1p3/3pP3/3P4/P1N2N2/1P2BPPP/2R2RK1 w - - 0 15',
  'r4rk1/1pp2ppp/p1np1n2/2b1p1B1/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 10',
  '4r1k1/pp3ppp/2n2n2/3p4/3P4/2N2N2/PP3PPP/4R1K1 w - - 0 20',
  '3q1rk1/1p3ppp/p1n1p3/3pP3/1b1P4/2NB1N2/PP3PPP/R2Q1RK1 w - - 0 14',
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Runs a fast local randomized playout from an opening or endgame seed,
 * intentionally introducing occasional plausible human inaccuracies so
 * sharp tactical spikes naturally emerge, then catches them with local search.
 */
export function mineSelfPlayCandidate(targetDifficulty: Difficulty): MinedCandidate | null {
  const chess = new Chess();

  if (Math.random() < 0.65) {
    const line = pick(OPENING_SEEDS);
    const stopAt = randInt(Math.min(4, line.length), line.length);
    for (let i = 0; i < stopAt; i++) {
      chess.move(line[i]);
    }
  } else {
    chess.load(pick(ENDGAME_PERTURBATION_SEEDS));
  }

  // Play 5 to 11 randomized plies with semi-realistic moves
  const playoutPlies = randInt(5, 11);
  const fast = new FastBoard();

  for (let ply = 0; ply < playoutPlies; ply++) {
    if (chess.isGameOver()) return null;

    const preFen = chess.fen();
    fast.loadFen(preFen);
    const legalMoves = fast.generateLegalMoves();
    if (legalMoves.length < 3) return null;

    // Decide whether to play a decent engine move or a human-like inaccuracy/blunder
    let chosenUci: string;
    const isBlunderStep = ply >= 3 && Math.random() < 0.4;

    if (isBlunderStep) {
      const rndMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];
      chosenUci = moveToUci(rndMove);
    } else {
      const quick = findQuickBestMove(fast, 1, 3000);
      if (quick) {
        chosenUci = moveToUci(quick.move);
      } else {
        chosenUci = moveToUci(legalMoves[Math.floor(Math.random() * legalMoves.length)]);
      }
    }

    const from = chosenUci.slice(0, 2);
    const to = chosenUci.slice(2, 4);
    const promotion = chosenUci.length === 5 ? (chosenUci[4] as 'q' | 'r' | 'b' | 'n') : undefined;

    try {
      chess.move({ from, to, promotion });
    } catch {
      return null;
    }

    if (chess.isGameOver()) return null;

    // After a blunder step (or final ply), probe quickly for a sharp tactical spike!
    if (isBlunderStep || ply === playoutPlies - 1) {
      const postFen = chess.fen();
      const probe = analyzeRootMoves(postFen, 3, 25000);
      if (!probe || !probe.secondBestMove) continue;

      const best = probe.bestMove.score;
      const second = probe.secondBestMove.score;
      const gap = best - second;

      const isSharpSpike =
        (best >= MATE_THRESHOLD && second < MATE_THRESHOLD) ||
        (best >= 250 && gap >= 270);

      if (isSharpSpike) {
        const searchDepth = targetDifficulty === 'hard' ? 5 : 4;
        const maxPlayerMoves = targetDifficulty === 'easy' ? 1 : targetDifficulty === 'medium' ? 2 : 3;
        return {
          fen: postFen,
          preSetupFen: preFen,
          setupUci: chosenUci,
          motifHint: best >= MATE_THRESHOLD ? 'Forced Checkmate' : 'Tactical Strike',
          searchDepth,
          maxPlayerMoves,
        };
      }
    }
  }

  return null;
}
