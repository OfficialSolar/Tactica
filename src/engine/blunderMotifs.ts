import { Chess } from 'chess.js';
import { Difficulty, PuzzleGoal } from '../types/chess';
import { applyUci } from './chessUtils';
import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  finalizeBuilder,
  pick,
} from './synthesizer';

function rfToAlg(r: number, f: number): string {
  return String.fromCharCode(97 + f) + String(8 - r);
}

/**
 * Builds a CandidatePosition from a pre-blunder BoardBuilder (Black to move)
 * and Black's tempting blunder move (`setupUci`), applying the move via chess.js
 * to guarantee an exact, legal `preSetupFen + setupUci -> fen` transition.
 */
function buildBlunderCandidate(
  pre: BoardBuilder,
  setupUci: string,
  motifHint: string,
  motifKey: string,
  searchDepth: number,
  maxPlayerMoves: number,
  opts?: {
    expectedFirstMoveUcis?: string[];
    allowMirror?: boolean;
    allowFlip?: boolean;
    allowStartingDeficit?: boolean;
    goal?: PuzzleGoal;
  }
): CandidatePosition {
  const preFen = pre.toFen('b');
  const chess = new Chess(preFen);
  const moved = applyUci(chess, setupUci);
  if (!moved) {
    throw new Error(`[blunderMotifs] Illegal setup move ${setupUci} for ${motifKey}: ${preFen}`);
  }

  // Reconstruct post-blunder BoardBuilder directly from chess.js board so
  // finalizeBuilder can mirror/flip both preSetupBuilder and post atomically.
  const post = new BoardBuilder();
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq) continue;
      const ch = sq.color === 'w' ? sq.type.toUpperCase() : sq.type;
      post.set(r, f, ch as Parameters<BoardBuilder['set']>[2]);
    }
  }

  return finalizeBuilder(
    post,
    motifHint,
    motifKey,
    searchDepth,
    maxPlayerMoves,
    opts?.allowMirror ?? true,
    {
      expectedFirstMoveUcis: opts?.expectedFirstMoveUcis,
      preSetupBuilder: pre,
      setupUci,
      allowFlip: opts?.allowFlip ?? true,
      allowStartingDeficit: opts?.allowStartingDeficit,
      goal: opts?.goal,
    }
  );
}

// ============================================================================
// 1. GREEDY PAWN / POISONED PIECE GRAB
// ============================================================================

/**
 * Easy/Medium: Black greedily grabs the poisoned e4 pawn (...Qxe4??) with the King
 * still on e8. 1. Rfe1! pins and traps the Queen on the e-file.
 */
function blunderEasyGreedyPawnE4(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 4, 'k'); // e8
  pre.set(0, 7, 'r'); // h8
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 1, 'p'); // b7
  pre.set(1, 3, 'p'); // d7 (blocks c8 bishop from defending e6)
  pre.set(2, 5, 'n'); // f6

  const qSq = pick<[number, number]>([
    [4, 5], // f4 -> e4
    [3, 5], // f5 -> e4
    [4, 6], // g4 -> e4
  ]);
  pre.set(qSq[0], qSq[1], 'q');

  // White: castled kingside with luft (balanced Q+R+B vs q+r+n, 5p vs 5p after ...Qxe4)
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1 -> 1. Rfe1 wins the Queen!
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 1, 'P'); // b2
  pre.set(4, 3, 'P'); // d4 (covers e5)
  pre.set(4, 4, 'P'); // e4 (poisoned pawn!)
  pre.set(6, 3, 'Q'); // d2 (defends e1, e2, e3)
  pre.set(4, 2, 'B'); // c4 (covers e6!)

  const setupFrom = rfToAlg(qSq[0], qSq[1]);
  return buildBlunderCandidate(pre, `${setupFrom}e4`, 'Greedy Capture', 'blunder_e_greedy_pawn_e4', 4, 2, {
    expectedFirstMoveUcis: ['f1e1'],
  });
}

/**
 * Easy: Black greedily grabs the poisoned e4 pawn (...Nxe4??) with the King
 * still on e8. 1. Qa4+! forks the King on e8 and the Knight on e4.
 */
function blunderEasyGreedyKnightE4(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 4, 'k'); // e8
  pre.set(0, 7, 'r'); // h8
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 1, 'p'); // b7
  pre.set(2, 3, 'p'); // d6 (off a4-e8 diagonal!)
  pre.set(2, 4, 'p'); // e6 (blocks c8/d7 diagonal to e4!)
  pre.set(2, 5, 'n'); // f6 -> ...Nxe4??
  pre.set(0, 3, 'q'); // d8

  // White: castled kingside with luft, d-pawn on d2 so dxe4 is impossible & rank 4 is open!
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 1, 'P'); // b2
  pre.set(6, 3, 'P'); // d2 (does NOT attack e4!)
  pre.set(4, 4, 'P'); // e4 (poisoned pawn!)
  pre.set(7, 3, 'Q'); // d1 -> 1. Qa4+ forks Ke8 and Ne4!
  pre.set(6, 4, 'B'); // e2 (balanced against Black n!)
  pre.set(5, 2, 'P'); // c3 (equal 6p vs 6p after ...Nxe4)

  return buildBlunderCandidate(pre, 'f6e4', 'Greedy Capture', 'blunder_e_greedy_knight_e4', 4, 2, {
    expectedFirstMoveUcis: ['d1a4'],
  });
}

// ============================================================================
// 2. PREMATURE QUEEN RAID TRAP
// ============================================================================

/**
 * Medium: Black raids prematurely to h5 (...Qh5??) and gets the Queen completely
 * trapped on the kingside by 1. g4!
 */
function blunderMediumQueenRaidTrap(): CandidatePosition {
  const pre = new BoardBuilder();
  // Lean 15-piece simplified middlegame so depth 6 verifies fast!
  pre.set(0, 6, 'k'); // g8
  pre.set(1, 5, 'p'); // f7
  pre.set(2, 6, 'p'); // g6 (blocks Qh5-g6 escape!)
  pre.set(1, 7, 'p'); // h7
  pre.set(3, 4, 'p'); // e5 (seals off the queenside along rank 5!)
  pre.set(4, 6, 'q'); // g4 -> ...Qh5??

  // White: Kh2 defends h3, h3 defends g4, Qd1 defends f3, Nf3 & Be3 cover every remaining escape
  pre.set(6, 7, 'K'); // h2 (defends h3)
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2 -> 1. g4! traps Qh5!
  pre.set(5, 7, 'P'); // h3 (defended by Kh2, protects g4)
  pre.set(4, 4, 'P'); // e4 (covers f5)
  pre.set(7, 3, 'Q'); // d1 (defends f3)
  pre.set(5, 5, 'N'); // f3 (covers h4, g5)
  pre.set(5, 4, 'B'); // e3 (covers h6, g5)
  // Balance White's N+B with Black n(c6) + b(b7) — b7 is blocked by c6 so it cannot capture g4!
  pre.set(2, 2, 'n'); // c6 (cannot reach g4/h5!)
  pre.set(1, 1, 'b'); // b7 (blocked from g4!)
  pre.set(1, 0, 'p'); // a7 (natural queenside structure)
  pre.set(5, 0, 'P'); // a3

  return buildBlunderCandidate(pre, 'g4h5', 'Trapped Piece', 'blunder_m_queen_raid_trap', 5, 2, {
    expectedFirstMoveUcis: ['g2g4'],
  });
}

// ============================================================================
// 3. WEAKENED KING DIAGONAL (f3/f6 or g3/g6)
// ============================================================================

/**
 * Easy: Black recklessly pushes ...f6?? when the g-file is already weakened,
 * allowing immediate 1. Qh5#!
 */
function blunderEasyWeakDiagonalF6(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 4, 'k'); // e8
  pre.set(0, 7, 'r'); // h8
  pre.set(0, 3, 'q'); // d8
  pre.set(0, 5, 'b'); // f8
  pre.set(1, 0, 'p'); // a7
  pre.set(1, 1, 'p'); // b7
  pre.set(1, 2, 'p'); // c7
  pre.set(1, 3, 'p'); // d7
  pre.set(1, 4, 'p'); // e7
  pre.set(1, 5, 'p'); // f7 -> ...f6??
  pre.set(3, 6, 'p'); // g5 (cannot block on g6!)
  pre.set(1, 7, 'p'); // h7
  pre.set(2, 2, 'n'); // c6

  // White: balanced Q+R+B+N, 8p vs 8p; f3 is EMPTY so d1-h5 diagonal is wide open!
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 0, 'P'); // a2
  pre.set(6, 1, 'P'); // b2
  pre.set(5, 2, 'P'); // c3
  pre.set(4, 3, 'P'); // d4
  pre.set(4, 4, 'P'); // e4
  pre.set(7, 3, 'Q'); // d1 -> 1. Qh5#
  pre.set(7, 1, 'N'); // b1 (does NOT block d1-h5!)
  pre.set(5, 3, 'B'); // d3 (keeps d1-h5 diagonal wide open!)

  return buildBlunderCandidate(pre, 'f7f6', 'Weak Diagonal', 'blunder_e_weak_diagonal_f6', 4, 1, {
    expectedFirstMoveUcis: ['d1h5'],
  });
}

/**
 * Easy: Facing a Queen+Bishop battery on the long diagonal, Black panics and
 * pushes ...g6??, dropping the Knight on f6 that g7 was defending!
 */
function blunderEasyWeakDiagonalG6(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 6, 'k'); // g8
  pre.set(0, 2, 'r'); // c8 (off f-file so Rxf6 cannot recapture!)
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7 -> ...g6?? (stops defending f6!)
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 1, 'p'); // b7
  pre.set(2, 4, 'p'); // e6
  pre.set(0, 1, 'q'); // b8 (off d8-f6 and d4-b6 diagonals so Qxf6 wins Nf6 cleanly!)
  pre.set(2, 5, 'n'); // f6 (only defended by g7!)

  // White: castled kingside with luft, balanced Q+R+B vs q+r+n, 5p vs 5p
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 0, 'P'); // a2
  pre.set(4, 4, 'P'); // e4
  pre.set(4, 3, 'Q'); // d4 -> 1. Qxf6 wins Nf6 & threatens Qg7#!
  pre.set(5, 3, 'B'); // d3 (passive, does NOT compete with Qxf6!)

  return buildBlunderCandidate(pre, 'g7g6', 'Weak Diagonal', 'blunder_e_weak_diagonal_g6', 4, 1, {
    expectedFirstMoveUcis: ['d4f6'],
  });
}

// ============================================================================
// 4. WRONG RECAPTURE / ABANDONED DEFENDER
// ============================================================================

/**
 * Medium: Black grabs a pawn with the Rook defending the back rank (...Rxd5??),
 * allowing 1. Re8+ Rd8 2. Rxd8# Back-Rank Mate in 2!
 */
function blunderMediumWrongRecapture(): CandidatePosition {
  const pre = new BoardBuilder();
  const kf = pick([6, 7]);
  // Lean 14-piece position so depth 6 verifies instantaneously!
  pre.set(0, kf, 'k');
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 0, 'p'); // a7
  pre.set(2, 2, 'p'); // c6
  pre.set(0, 3, 'r'); // d8 -> ...Rxd5?? abandons rank 8!
  pre.set(3, 0, 'q'); // a5 (cannot reach d8/e8!)

  // White: castled kingside with luft, 6p vs 5p (5p vs 5p after ...Rxd5)
  pre.set(7, 6, 'K'); // g1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft!)
  pre.set(6, 0, 'P'); // a2
  pre.set(5, 2, 'P'); // c3
  pre.set(3, 3, 'P'); // d5 (tempting undefended pawn for ...Rxd5??)
  pre.set(7, 4, 'R'); // e1 -> 1. Re8+ Rd8 2. Rxd8#
  pre.set(6, 3, 'Q'); // d2

  return buildBlunderCandidate(pre, 'd8d5', 'Overloaded Defender', 'blunder_m_wrong_recapture', 5, 2, {
    expectedFirstMoveUcis: ['e1e8'],
  });
}

// ============================================================================
// 5. COPYCAT / SYMMETRY OPENING TRAP
// ============================================================================

/**
 * Easy: Classic Petroff Opening Copycat Trap!
 * Black retreats ...Nf6?? directly into 1. Nc6+ discovered check winning the Queen!
 * (h1/h8 rooks already traded so Ng6+ is not a competing rook-fork.)
 */
function blunderEasyOpeningCopycat(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 0, 'r'); pre.set(0, 1, 'n'); pre.set(0, 2, 'b'); pre.set(0, 3, 'q');
  pre.set(0, 4, 'k'); pre.set(0, 5, 'b');
  pre.set(1, 0, 'p'); pre.set(1, 1, 'p'); pre.set(1, 2, 'p'); pre.set(1, 3, 'p');
  pre.set(1, 5, 'p'); pre.set(1, 6, 'p'); pre.set(1, 7, 'p');
  pre.set(4, 4, 'n'); // e4 -> ...Nf6?? walks into 5. Nc6+ winning Qd8!

  pre.set(7, 0, 'R'); pre.set(7, 1, 'N'); pre.set(7, 2, 'B'); pre.set(7, 4, 'K');
  pre.set(7, 5, 'B');
  pre.set(6, 0, 'P'); pre.set(6, 1, 'P'); pre.set(6, 2, 'P'); pre.set(6, 3, 'P');
  pre.set(6, 4, 'Q'); // e2 (gives discovered check when Ne5 moves!)
  pre.set(6, 5, 'P'); pre.set(6, 6, 'P'); pre.set(6, 7, 'P');
  pre.set(3, 4, 'N'); // e5 -> 1. Nc6+ wins the Queen!

  return buildBlunderCandidate(pre, 'e4f6', 'Opening Trap', 'blunder_e_opening_copycat', 4, 1, {
    expectedFirstMoveUcis: ['e5c6'],
    allowMirror: false,
  });
}

/**
 * Medium: Realistic opening blunder where Black jumps ...Ng4?? too early,
 * allowing 1. Qa4+! forking the uncastled King on e8 and the loose Knight on g4!
 */
function blunderMediumOpeningQa4Fork(): CandidatePosition {
  const pre = new BoardBuilder();
  // Lean 14-piece position so depth 6 verifies fast!
  pre.set(0, 4, 'k'); // e8
  pre.set(0, 3, 'q'); // d8
  pre.set(0, 5, 'b'); // f8
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(2, 3, 'p'); // d6 (off a4-e8 diagonal!)
  pre.set(2, 4, 'p'); // e6 (blocks c8-g4!)
  pre.set(2, 5, 'n'); // f6 -> ...Ng4??

  // White: castled, d-pawn on d2 so rank 4 is wide open for 1. Qa4+!
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 3, 'Q'); // d1 -> 1. Qa4+ forks Ke8 and Ng4!
  pre.set(5, 5, 'N'); // f3 (blocks d1-g4 so 1. Qa4+ is the unique fork!)
  pre.set(7, 7, 'B'); // h1 (passive, no competing Bb5+ or Bg5!)
  pre.set(6, 3, 'P'); // d2
  pre.set(5, 4, 'P'); // e3 (keeps rank 4 completely open for Qa4+ -> Ng4!)
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(6, 7, 'P'); // h2 (does NOT attack g4!)

  return buildBlunderCandidate(pre, 'f6g4', 'Opening Trap', 'blunder_m_opening_qa4_fork', 5, 2, {
    expectedFirstMoveUcis: ['d1a4'],
  });
}

// ============================================================================
// 6. LINING UP INTO A SKEWER OR PIN
// ============================================================================

/**
 * Medium: Black carelessly moves the Queen onto the e-file (...Qe6??) directly
 * in front of the uncastled King on e8, walking into 1. Rfe1! absolute pin.
 */
function blunderMediumLineupPin(): CandidatePosition {
  const pre = new BoardBuilder();
  const kFrom = pick<[number, number]>([
    [0, 3], // d8 -> e8
    [0, 5], // f8 -> e8
  ]);
  pre.set(kFrom[0], kFrom[1], 'k');
  pre.set(0, 7, 'r'); // h8
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 0, 'p'); // a7 (distinct from b7 in blunder_e_greedy_pawn_e4)
  pre.set(1, 3, 'p'); // d7
  pre.set(2, 5, 'n'); // f6
  pre.set(4, 4, 'q'); // e4 (already on e-file!)

  // White: castled kingside with luft, open e-file for 1. Rfe1!
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1 -> 1. Rfe1 wins the Queen!
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 0, 'P'); // a2 (distinct from b2 in blunder_e_greedy_pawn_e4)
  pre.set(4, 3, 'P'); // d4 (covers e5)
  pre.set(6, 3, 'Q'); // d2 (defends e1, e2, e3)
  pre.set(4, 2, 'B'); // c4 (covers e6!)

  return buildBlunderCandidate(pre, `${rfToAlg(kFrom[0], kFrom[1])}e8`, 'Pin', 'blunder_m_lineup_pin', 4, 2, {
    expectedFirstMoveUcis: ['f1e1'],
  });
}

// ============================================================================
// 7. CARELESS KNIGHT FORK BLINDSPOT
// ============================================================================

/**
 * Easy: Black carelessly moves the Queen to c6 (...Qc6??), stepping straight
 * into 1. Ne7+! forking the King on g8 and Queen on c6.
 */
function blunderEasyKnightForkBlindspot(): CandidatePosition {
  const pre = new BoardBuilder();
  pre.set(0, 6, 'k'); // g8
  pre.set(0, 5, 'r'); // f8
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 1, 'p'); // b7
  pre.set(2, 3, 'p'); // d6
  pre.set(3, 4, 'p'); // e5 (does NOT attack f5 or e7!)
  const qFrom = pick<[number, number]>([
    [3, 2], // c5 -> c6
    [1, 2], // c7 -> c6
    [2, 1], // b6 -> c6
  ]);
  pre.set(qFrom[0], qFrom[1], 'q');
  pre.set(1, 3, 'n'); // d7 (balances White Knight on f5; does not guard e7!)

  // White: castled kingside with luft, exact 0cp material balance (6p vs 6p, Q+R+N vs q+r+n)
  pre.set(7, 6, 'K'); // g1
  pre.set(7, 5, 'R'); // f1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft)
  pre.set(6, 1, 'P'); // b2
  pre.set(4, 3, 'P'); // d4
  pre.set(4, 4, 'P'); // e4
  pre.set(6, 2, 'Q'); // c2 (keeps kingside clean so 1. Ne7+ is the unique crushing tactic!)
  pre.set(3, 5, 'N'); // f5 -> 1. Ne7+ forks Kg8 and Qc6!

  return buildBlunderCandidate(pre, `${rfToAlg(qFrom[0], qFrom[1])}c6`, 'Knight Fork', 'blunder_e_knight_fork_blindspot', 4, 2, {
    expectedFirstMoveUcis: ['f5e7'],
  });
}

// ============================================================================
// 8. BACK-RANK & LUFT OVERSIGHT
// ============================================================================

/**
 * Easy: Black lifts the sole back-rank defender (...Rd8-d3?? or ...Re8-e3??)
 * on an open file, allowing immediate Back-Rank Mate in 1!
 */
function blunderEasyBackRankOversight(): CandidatePosition {
  const pre = new BoardBuilder();
  const kf = pick([6, 7]);
  pre.set(0, kf, 'k');
  pre.set(1, 5, 'p'); // f7
  pre.set(1, 6, 'p'); // g7
  pre.set(1, 7, 'p'); // h7
  pre.set(1, 0, 'p'); // a7
  pre.set(1, 1, 'p'); // b7
  pre.set(2, 2, 'p'); // c6
  pre.set(2, 0, 'n'); // a6 (cannot block rank 8!)

  // Open file lift: d8->d3 (mate on e8) or e8->e3 (mate on d8), zero pawns blocking!
  const liftFile = pick([3, 4]); // d or e
  const mateFile = liftFile === 4 ? 3 : 4;
  pre.set(0, liftFile, 'r');

  // White: castled kingside with luft, 6p vs 6p balanced
  pre.set(7, 6, 'K'); // g1
  pre.set(6, 5, 'P'); // f2
  pre.set(6, 6, 'P'); // g2
  pre.set(5, 7, 'P'); // h3 (luft!)
  pre.set(6, 0, 'P'); // a2
  pre.set(6, 1, 'P'); // b2
  pre.set(6, 2, 'P'); // c2
  pre.set(5, 5, 'N'); // f3 (balanced with Black n on a6)
  pre.set(7, mateFile, 'R'); // d1 or e1 -> mates on rank 8!

  const setupFrom = rfToAlg(0, liftFile);
  const setupTo = rfToAlg(5, liftFile); // Rd3 or Re3
  const mateFrom = rfToAlg(7, mateFile);
  const mateTo = rfToAlg(0, mateFile);

  return buildBlunderCandidate(pre, `${setupFrom}${setupTo}`, 'Back-Rank Mate', 'blunder_e_backrank_oversight', 4, 1, {
    expectedFirstMoveUcis: [`${mateFrom}${mateTo}`],
  });
}

// ============================================================================
// 9. ENDGAME BLUNDERS (Rook Skewer + Passed Pawn Square)
// ============================================================================

/**
 * Medium: Realistic Rook endgame where Black steps the King onto rank 7
 * (...Ke7??), walking straight into 1. Ra7+ skewering the King and Rook on h7!
 */
function blunderMediumEndgameRookSkewer(): CandidatePosition {
  const pre = new BoardBuilder();
  const kFrom = pick<[number, number]>([
    [2, 5], // f6 -> e7
    [2, 4], // e6 -> e7
    [2, 3], // d6 -> e7
  ]);
  pre.set(kFrom[0], kFrom[1], 'k');
  pre.set(1, 7, 'r'); // h7 (rank 7 is completely open!)
  pre.set(2, 6, 'p'); // g6
  pre.set(3, 5, 'p'); // f5
  pre.set(3, 7, 'p'); // h5
  pre.set(2, 1, 'p'); // b6 (off rank 7!)

  // White: active King, Rook on a1 -> 1. Ra7+ skewers Ke7 and Rh7!
  pre.set(5, 6, 'K'); // g3
  pre.set(7, 0, 'R'); // a1 -> 1. Ra7+
  pre.set(5, 5, 'P'); // f3
  pre.set(4, 6, 'P'); // g4
  pre.set(4, 7, 'P'); // h4
  pre.set(3, 1, 'P'); // b5

  return buildBlunderCandidate(pre, `${rfToAlg(kFrom[0], kFrom[1])}e7`, 'Rook Skewer', 'blunder_m_endgame_rook_skewer', 5, 2, {
    expectedFirstMoveUcis: ['a1a7'],
  });
}

/**
 * Medium: King & Pawn endgame where Black carelessly steps the King outside
 * the square of White's passed a-pawn (...Ke6??), allowing an unstoppable promotion!
 */
function blunderMediumEndgameSquare(): CandidatePosition {
  const b = new BoardBuilder();
  // Pawn on a5 needs 3 moves to queen (a6, a7, a8=Q).
  // Square of a5 reaches d-file (d5-d8). Black King steps from d5 (inside!) to e5 (1 step outside!).
  // If White pushes 1. a6! immediately, Black cannot catch a8=Q. If White wastes a move, 1...Kd6 catches it!
  b.set(3, 3, 'k'); // d5 -> ...Ke5?? (steps just outside the square!)
  b.set(2, 5, 'p'); // f6
  b.set(2, 6, 'p'); // g6
  b.set(3, 7, 'p'); // h5

  b.set(5, 6, 'K'); // g3
  b.set(3, 0, 'P'); // a5 -> 1. a6! unstoppable promotion!
  b.set(5, 5, 'P'); // f3 (does not attack e5!)
  b.set(6, 7, 'P'); // h2

  return buildBlunderCandidate(b, 'd5e5', 'Pawn Promotion', 'blunder_m_endgame_square', 6, 2, {
    expectedFirstMoveUcis: ['a5a6'],
  });
}

// ============================================================================
// EXPORTED MOTIF REGISTRY
// ============================================================================

export const BLUNDER_MOTIFS_BY_DIFFICULTY: Record<Difficulty, MotifGeneratorDef[]> = {
  easy: [
    { key: 'blunder_e_greedy_pawn_e4', family: 'greedy_capture', generate: blunderEasyGreedyPawnE4 },
    { key: 'blunder_e_greedy_knight_e4', family: 'greedy_capture', generate: blunderEasyGreedyKnightE4 },
    { key: 'blunder_e_weak_diagonal_f6', family: 'weak_diagonal', generate: blunderEasyWeakDiagonalF6 },
    { key: 'blunder_e_weak_diagonal_g6', family: 'weak_diagonal', generate: blunderEasyWeakDiagonalG6 },
    { key: 'blunder_e_opening_copycat', family: 'opening_trap', generate: blunderEasyOpeningCopycat },
    { key: 'blunder_e_knight_fork_blindspot', family: 'fork', generate: blunderEasyKnightForkBlindspot },
    { key: 'blunder_e_backrank_oversight', family: 'backrank', generate: blunderEasyBackRankOversight },
  ],
  medium: [
    { key: 'blunder_m_queen_raid_trap', family: 'trapped', generate: blunderMediumQueenRaidTrap },
    { key: 'blunder_m_wrong_recapture', family: 'wrong_recapture', generate: blunderMediumWrongRecapture },
    { key: 'blunder_m_opening_qa4_fork', family: 'opening_trap', generate: blunderMediumOpeningQa4Fork },
    { key: 'blunder_m_lineup_pin', family: 'pin', generate: blunderMediumLineupPin },
    { key: 'blunder_m_endgame_rook_skewer', family: 'endgame_blunder', generate: blunderMediumEndgameRookSkewer },
    { key: 'blunder_m_endgame_square', family: 'endgame_blunder', generate: blunderMediumEndgameSquare },
  ],
  hard: [],
};
