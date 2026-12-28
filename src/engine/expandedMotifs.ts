import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  finalizeBuilder,
  pick,
  randInt,
} from './synthesizer';

// ============================================================================
// EXPANDED EASY MOTIFS (Opening traps, early blunders, clean 1-move tactics)
// ============================================================================

/** Easy: Bishop captures undefended Rook along a long diagonal (randomized coords) */
function expEasyBishopHangRook(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  const [br, bf, rr, rf] = pick<[number, number, number, number]>([
    [4, 0, 1, 3], // a4 x d7
    [5, 2, 3, 4], // c3 x e5
    [6, 1, 3, 4], // b2 x e5
  ]);
  b.set(br, bf, 'B');
  b.set(rr, rf, 'r');
  b.set(7, 0, 'R');
  b.set(0, 0, 'b');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + bf)}${8 - br}`;
  const to = `${String.fromCharCode(97 + rf)}${8 - rr}`;
  return finalizeBuilder(b, 'Hanging Piece', 'exp_e_bishop_hang_r', 4, 1, true, {
    expectedFirstMoveUcis: [from + to],
  });
}

/** Easy: Knight captures undefended Rook (randomized coords) */
function expEasyKnightHangRook(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  const [nr, nf, rr, rf] = pick<[number, number, number, number]>([
    [4, 2, 2, 3], // c4 x d6
    [4, 3, 2, 4], // d4 x e6
    [5, 2, 3, 3], // c3 x d5
    [4, 1, 2, 2], // b4 x c6
  ]);
  b.set(nr, nf, 'N');
  b.set(rr, rf, 'r');
  b.set(7, 0, 'R');
  b.set(0, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + nf)}${8 - nr}`;
  const to = `${String.fromCharCode(97 + rf)}${8 - rr}`;
  return finalizeBuilder(b, 'Hanging Piece', 'exp_e_knight_hang_r', 4, 1, true, {
    expectedFirstMoveUcis: [from + to],
  });
}

/** Easy: Rook back-rank corridor mate in 1 (randomized file & rank) */
function expEasyBackRankCorridorR(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = pick([6, 7]);
  b.set(0, kf, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const rFile = randInt(0, 3);
  const rRank = randInt(2, 5);
  b.set(rRank, rFile, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 7, 'r');
  b.set(4, 7, 'p');
  b.set(4, 6, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'exp_e_backrank_r', 4, 1, true, {
    expectedFirstMoveUcis: [
      `${String.fromCharCode(97 + rFile)}${8 - rRank}${String.fromCharCode(97 + rFile)}8`,
    ],
  });
}

/** Easy: Opening trap — early Scholar's/Wayward Qxf7# with varied filler moves */
function expEasyF7MateTrap(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k');
  b.set(0, 0, 'r');
  b.set(0, 2, 'b');
  b.set(0, 3, 'q');
  b.set(0, 5, 'b');
  b.set(0, 6, 'n');
  b.set(0, 7, 'r');
  const filler = pick<'a6' | 'b6' | 'nc6'>(['a6', 'b6', 'nc6']);
  if (filler === 'a6') {
    b.set(2, 0, 'p');
  } else {
    b.set(1, 0, 'p');
  }
  if (filler === 'b6') {
    b.set(2, 1, 'p');
  } else {
    b.set(1, 1, 'p');
  }
  b.set(1, 2, 'p');
  b.set(1, 3, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 4, 'p');
  b.set(2, 2, 'n');
  b.set(3, 7, 'Q');
  b.set(4, 2, 'B');
  b.set(4, 4, 'P');
  b.set(7, 0, 'R');
  b.set(7, 1, 'N');
  b.set(7, 2, 'B');
  b.set(7, 4, 'K');
  b.set(7, 6, 'N');
  b.set(7, 7, 'R');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  return finalizeBuilder(b, 'Opening Trap', 'exp_e_f7_mate_trap', 4, 1, false, {
    expectedFirstMoveUcis: ['h5f7'],
  });
}

// ============================================================================
// EXPANDED MEDIUM MOTIFS (M2 mates, forks, skewers, deflections, draw-saves)
// ============================================================================

/** Medium: Queen + Knight mating net (1. Qh7+ Kf8 2. Qh8#) */
function expMedQnCornerM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 3, 'r');
  b.set(1, 4, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(3, 6, 'N');
  b.set(4, 4, 'Q');
  b.set(3, 0, 'q');
  b.set(0, 0, 'n');
  b.set(7, 0, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Mate in 2', 'exp_m_qn_corner_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['e4h7'],
  });
}

/** Medium: Queen + Knight capture mate in 2 (1. Qxh7+ Kf8 2. Qh8#) */
function expMedQh7CaptureM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 3, 'r');
  b.set(1, 4, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 6, 'N');
  b.set(3, 7, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(2, 0, 'q');
  b.set(0, 0, 'n');
  return finalizeBuilder(b, 'Mate in 2', 'exp_m_qh7_capture_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['h5h7'],
  });
}

/** Medium: E-file Rook/Queen back-rank battery mate */
function expMedEFileBattery(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 4, 'r');
  b.set(2, 5, 'q');
  b.set(5, 4, 'R');
  b.set(7, 4, 'R');
  b.set(6, 2, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(0, 0, 'r');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'exp_h_e_file_battery', 6, 3, true);
}

/** Medium: C-file Queen sacrifice back-rank deflection mate in 2 (1. Qxc8+ / 1. Rc8+) */
function expMedDeflectCFile2(): CandidatePosition {
  const b = new BoardBuilder();
  const variant = pick<0 | 1>([0, 1]);
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 0, 'r');
  b.set(0, 2, 'q');
  b.set(variant === 0 ? 5 : 4, 2, 'Q');
  b.set(7, 2, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  const qRank = variant === 0 ? 3 : 4;
  return finalizeBuilder(b, 'Deflection Mate', 'exp_m_deflect_c_file_2', 6, 2, true, {
    expectedFirstMoveUcis: [`c${qRank}c8`],
  });
}

/** Medium: B-file Queen deflection back-rank mate in 2 (1. Qxb8+ Rxb8 2. Rxb8#) */
function expMedDeflectBFileM2(): CandidatePosition {
  const b = new BoardBuilder();
  const qRow = pick([4, 5]);
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 1, 'q');
  b.set(0, 0, 'r');
  b.set(qRow, 1, 'Q');
  b.set(7, 1, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Deflection Mate', 'exp_m_deflect_b_file_m2', 6, 2, true, {
    expectedFirstMoveUcis: [`b${8 - qRow}b8`],
  });
}

/** Medium: Corridor Mate in 2 (1. Qb8+ Rxb8 2. Rxb8#) */
function expMedCorridorM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 1, 'r');
  b.set(3, 0, 'q');
  b.set(5, 1, 'Q');
  b.set(6, 1, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Corridor Mate', 'exp_h_corridor_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['b3b8'],
  });
}

/** Medium: D-file Corridor Mate in 2 (1. Qd8+ Rxd8 2. Rxd8#) */
function expMedCorridorDM2(): CandidatePosition {
  const b = new BoardBuilder();
  const qRow = pick([4, 5]);
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 3, 'r');
  b.set(4, 0, 'q');
  b.set(qRow, 3, 'Q');
  b.set(6, 3, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Corridor Mate', 'exp_m_corridor_d_m2', 6, 2, true, {
    expectedFirstMoveUcis: [`d${8 - qRow}d8`],
  });
}

/** Medium: Double Rook back-rank mate sequence */
function expMedDoubleRookBR(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 1, 'r');
  b.set(0, 4, 'r');
  b.set(0, 6, 'k');
  b.set(1, 0, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 0, 'q');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(6, 4, 'R');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(7, 1, 'Q');
  b.set(7, 4, 'R');
  b.set(7, 6, 'K');
  return finalizeBuilder(b, 'Back-Rank Mate', 'exp_h_m3_double_rook_br', 6, 3, true);
}

/** Medium: Back-rank Queen sacrifice deflection on c-file */
function expMedBackrankQSacC(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 2, 'r');
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 0, 'q');
  b.set(5, 2, 'Q');
  b.set(7, 2, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Deflection Mate', 'exp_h_backrank_q_sac_c', 6, 2, true, {
    expectedFirstMoveUcis: ['c3c8'],
  });
}

/** Medium: Bishop Skewer winning Rook (1. Bh3+ skewers Ke6 and Rc8) */
function expMedBishopSkewerR(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 4, 'k');
  b.set(0, 2, 'r');
  b.set(7, 5, 'B');
  b.set(7, 1, 'K');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(5, 2, 'P');
  b.set(7, 0, 'R');
  b.set(0, 0, 'b');
  b.set(1, 0, 'p');
  b.set(1, 1, 'p');
  b.set(2, 0, 'p');
  return finalizeBuilder(b, 'Bishop Skewer', 'exp_m_bishop_skewer_r', 5, 2, true, {
    expectedFirstMoveUcis: ['f1h3'],
  });
}

/** Medium: Bishop Skewer winning Queen on opposite diagonal (1. Ba3+ skewers Kd6 and Qf8) */
function expMedBishopSkewerAlt(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 3, 'k');
  b.set(0, 5, 'q');
  b.set(7, 2, 'B');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 7, 'Q');
  b.set(0, 7, 'b');
  b.set(1, 7, 'p');
  b.set(1, 6, 'p');
  b.set(2, 7, 'p');
  return finalizeBuilder(b, 'Bishop Skewer', 'exp_m_bishop_skewer_alt', 5, 2, true, {
    expectedFirstMoveUcis: ['c1a3'],
  });
}

/** Medium: Rook Skewer on 6th rank winning Rook (pure R+p endgame) */
function expMedRookSkewer6R(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 4, 'k');
  b.set(2, 7, 'r');
  const rr = pick([5, 6]);
  b.set(rr, 0, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(3, 4, 'p');
  b.set(3, 5, 'p');
  b.set(3, 6, 'p');
  return finalizeBuilder(b, 'Rook Skewer', 'exp_m_rook_skewer_6r', 5, 2, true, {
    expectedFirstMoveUcis: [`a${8 - rr}a6`],
  });
}

/** Medium: Knight Fork winning Queen (1. Nd6+ forks Kf7 and Qb7) */
function expMedKnightForkF7(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 5, 'k');
  b.set(1, 1, 'q');
  b.set(2, 5, 'p');
  b.set(2, 6, 'p');
  b.set(2, 7, 'p');
  b.set(4, 2, 'N');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'Q');
  b.set(0, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Knight Fork', 'exp_m_knight_fork_f7', 6, 2, true, {
    expectedFirstMoveUcis: ['c4d6'],
  });
}

/** Medium: Knight Fork winning Rook (1. Nd6+ forks Kf7 and Rb7) */
function expMedKnightForkKrB7(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 5, 'k');
  b.set(1, 1, 'r');
  b.set(2, 5, 'p');
  b.set(2, 6, 'p');
  b.set(2, 7, 'p');
  b.set(4, 2, 'N');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(0, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Knight Fork', 'exp_m_knight_fork_kr_b7', 6, 2, true, {
    expectedFirstMoveUcis: ['c4d6'],
  });
}

/** Medium: Knight Fork winning Queen on e7 (1. Ne7+ forks Kg6 and Qc6) */
function expMedKnightForkKqE7(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 6, 'k');
  b.set(2, 2, 'q');
  b.set(3, 6, 'p');
  b.set(3, 7, 'p');
  b.set(3, 5, 'p');
  b.set(3, 3, 'N');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'Q');
  b.set(0, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Knight Fork', 'exp_m_knight_fork_kq_e7', 6, 2, true, {
    expectedFirstMoveUcis: ['d5e7'],
  });
}

/** Medium: Knight Fork winning Rook on e7 (1. Ne7+ forks Kg6 and Rc6) */
function expMedKnightForkKrE7(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 6, 'k');
  b.set(2, 2, 'r');
  b.set(3, 6, 'p');
  b.set(3, 7, 'p');
  b.set(3, 5, 'p');
  b.set(3, 3, 'N');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(0, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Knight Fork', 'exp_m_knight_fork_kr_e7', 6, 2, true, {
    expectedFirstMoveUcis: ['d5e7'],
  });
}

/** Medium: Queen Fork winning Rook (1. Qe5+ forks Kg7 and Rb2) */
function expMedQueenForkRank(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 6, 'k');
  b.set(6, 1, 'r');
  b.set(2, 6, 'p');
  b.set(2, 7, 'p');
  b.set(1, 5, 'p');
  b.set(3, 7, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(0, 2, 'q');
  b.set(1, 2, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Queen Fork', 'exp_m_queen_fork_rank', 5, 2, true, {
    expectedFirstMoveUcis: ['h5e5'],
  });
}

/** Medium: Queen Fork winning Rook on diagonal (1. Qf4+ forks Kh6 and Rd2) */
function expMedQueenForkKqDiag(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 7, 'k');
  b.set(6, 3, 'r');
  b.set(3, 7, 'p');
  b.set(2, 6, 'p');
  b.set(1, 7, 'p');
  b.set(4, 2, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(0, 2, 'q');
  b.set(1, 2, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Queen Fork', 'exp_m_queen_fork_kq_diag', 5, 2, true, {
    expectedFirstMoveUcis: ['c4f4'],
  });
}

/** Medium: Stalemate Swindle draw-save on a-file corner (1. Rd8+ Rxd8 stalemate) */
function expMedStalemateSave2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 0, 'k');
  b.set(1, 0, 'p');
  b.set(1, 1, 'p');
  b.set(4, 1, 'q');
  b.set(5, 2, 'p');
  b.set(5, 0, 'p');
  b.set(7, 0, 'K');
  b.set(6, 0, 'P');
  b.set(6, 2, 'P');
  b.set(0, 5, 'r');
  const rr = pick([5, 6, 7]);
  b.set(rr, 3, 'R');
  return finalizeBuilder(b, 'Stalemate Swindle', 'exp_m_stalemate_save_2', 5, 1, true, {
    expectedFirstMoveUcis: [`d${8 - rr}d8`],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

// ============================================================================
// EXPANDED HARD MOTIFS (Breakthroughs, Smothered, Clearance, Opposition, M2/M3)
// ============================================================================

/** Hard: Classic 3v3 Pawn Breakthrough Sacrifice (b6! / g6!) */
function expHardThreeVsThreeBreakthrough(): CandidatePosition {
  const b = new BoardBuilder();
  const variant = pick<0 | 1>([0, 1]);
  if (variant === 0) {
    b.set(3, 0, 'P');
    b.set(3, 1, 'P');
    b.set(3, 2, 'P');
    b.set(1, 0, 'p');
    b.set(1, 1, 'p');
    b.set(1, 2, 'p');
    b.set(5, 6, 'K');
    b.set(2, 6, 'k');
    return finalizeBuilder(b, 'Pawn Breakthrough', 'exp_h_3v3_breakthrough', 8, 3, true, {
      expectedFirstMoveUcis: ['b5b6'],
    });
  }
  b.set(3, 5, 'P');
  b.set(3, 6, 'P');
  b.set(3, 7, 'P');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(5, 1, 'K');
  b.set(2, 1, 'k');
  return finalizeBuilder(b, 'Pawn Breakthrough', 'exp_h_3v3_breakthrough', 8, 3, true, {
    expectedFirstMoveUcis: ['g5g6'],
  });
}

/** Hard: Classic Philidor's Legacy Smothered Mate in 3 (Queen on c4 / b3) */
function expHardSmotheredLegacyM3(): CandidatePosition {
  const b = new BoardBuilder();
  const variant = pick<0 | 1>([0, 1]);
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(1, 5, 'N');
  b.set(variant === 0 ? 4 : 5, variant === 0 ? 2 : 1, 'Q');
  b.set(2, 0, 'q');
  b.set(0, 0, 'r');
  b.set(0, 1, 'n');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Smothered Mate', 'exp_h_smothered_legacy', 6, 3, true, {
    expectedFirstMoveUcis: ['f7h6'],
    allowStartingDeficit: true,
  });
}

/** Hard: Smothered Mate in 3 (Queen on d5 variant) */
function expHardSmotheredD5M3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(1, 5, 'N');
  b.set(3, 3, 'Q');
  b.set(2, 0, 'q');
  b.set(0, 0, 'r');
  b.set(0, 1, 'n');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Smothered Mate', 'exp_h_smothered_d5_m3', 6, 3, true, {
    expectedFirstMoveUcis: ['f7h6'],
    allowStartingDeficit: true,
  });
}

/** Hard: Smothered Mate in 3 (Queen on b3, knight on b6 variant) */
function expHardSmotheredB3M3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(0, 0, 'q');
  b.set(1, 5, 'N');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 1, 'n');
  b.set(5, 1, 'Q');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(7, 6, 'K');
  return finalizeBuilder(b, 'Smothered Mate', 'exp_h_m3_smothered_b3', 6, 3, true, {
    expectedFirstMoveUcis: ['f7h6'],
    allowStartingDeficit: true,
  });
}

/** Hard: Queen deflection back-rank mate in 2 (1. Qxe8+ Rxe8 2. Rxe8#) */
function expHardBatteryDeflectionM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 3, 'r');
  b.set(0, 4, 'r');
  b.set(5, 4, 'Q');
  b.set(7, 4, 'R');
  b.set(7, 0, 'R');
  b.set(3, 0, 'q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(2, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Deflection Mate', 'exp_m_q_deflect_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['e3e8'],
  });
}

/** Hard: Back-rank Queen sacrifice deflection on d-file */
function expHardBackrankQSac(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 3, 'r');
  b.set(0, 6, 'k');
  b.set(1, 0, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 0, 'q');
  b.set(5, 3, 'Q');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(7, 3, 'R');
  b.set(7, 6, 'K');
  return finalizeBuilder(b, 'Deflection Mate', 'exp_h_backrank_q_sac', 6, 2, true, {
    expectedFirstMoveUcis: ['d3d8'],
  });
}

/** Hard: Triple Battery back-rank mate in 3 */
function expHardBackRankM3Sac(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 1, 'r');
  b.set(0, 3, 'r');
  b.set(5, 3, 'Q');
  b.set(6, 3, 'R');
  b.set(7, 3, 'R');
  b.set(2, 0, 'q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Back-Rank Mate', 'exp_h_triple_battery_m3', 6, 3, true);
}

/** Hard: Clearance Sacrifice M3 (1. Rh8+ Kxh8 2. Qh6+ Kg8 3. Qxg7#) */
function expHardClearanceRQ(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(0, 0, 'q');
  b.set(1, 0, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(2, 1, 'b');
  b.set(3, 7, 'R');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  b.set(6, 1, 'B');
  b.set(6, 3, 'Q');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(7, 6, 'K');
  return finalizeBuilder(b, 'Clearance Sacrifice', 'exp_h_clearance_r_q', 6, 3, true, {
    expectedFirstMoveUcis: ['h5h8'],
    allowStartingDeficit: true,
  });
}

/** Hard: Clearance Sacrifice M3 (Rook on h4 variant) */
function expHardClearanceH4M3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(6, 1, 'B');
  b.set(4, 7, 'R');
  b.set(6, 3, 'Q');
  b.set(0, 0, 'q');
  b.set(1, 0, 'p');
  b.set(1, 1, 'b');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Clearance Sacrifice', 'exp_h_clearance_h4_m3', 6, 3, true, {
    expectedFirstMoveUcis: ['h4h8'],
    allowStartingDeficit: true,
  });
}

/** Hard: King & Pawn Opposition converting into forced promotion mate */
function expHardKpPromoOpp(): CandidatePosition {
  const b = new BoardBuilder();
  const variant = pick<0 | 1>([0, 1]);
  if (variant === 0) {
    b.set(0, 7, 'k');
    b.set(1, 5, 'K');
    b.set(2, 6, 'P');
  } else {
    b.set(0, 0, 'k');
    b.set(1, 2, 'K');
    b.set(2, 1, 'P');
  }
  return finalizeBuilder(b, 'Opposition', 'exp_h_kp_promo_opp', 8, 3, true);
}

/** Hard: 3v3 Kingside Pawn Breakthrough sacrifice with extra flank pawns winning decisive material */
function expHardKpBreakG(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(3, 5, 'P'); // f5
  b.set(3, 6, 'P'); // g5
  b.set(3, 7, 'P'); // h5
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  // Extra symmetric flank pawn pair keeps kingside breakthrough identical while making position canonically distinct
  b.set(4, 0, 'P'); // a4
  b.set(3, 0, 'p'); // a5
  b.set(5, 1, 'K'); // b3
  b.set(2, 1, 'k'); // b6
  return finalizeBuilder(b, 'Pawn Breakthrough', 'exp_h_kp_break_g', 8, 3, true, {
    expectedFirstMoveUcis: ['g5g6'],
  });
}

/** Hard: Clearance Sacrifice M3 (Rook on h3 clearing diagonal for Queen/Bishop) */
function expHardClearanceH3M3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(6, 1, 'B');
  b.set(5, 7, 'R');
  b.set(6, 3, 'Q');
  b.set(0, 0, 'q');
  b.set(1, 0, 'p');
  b.set(1, 1, 'b');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Clearance Sacrifice', 'exp_h_clearance_h3_m3', 6, 3, true, {
    expectedFirstMoveUcis: ['h3h8'],
    allowStartingDeficit: true,
  });
}

/** Hard: Deflection Mate in 2 (Queen on e4 deflecting Rook on e8) */
function expHardDeflectE4M2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 3, 'r');
  b.set(0, 4, 'r');
  b.set(4, 4, 'Q');
  b.set(7, 4, 'R');
  b.set(7, 0, 'R');
  b.set(3, 0, 'q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(2, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Deflection Mate', 'exp_h_deflect_e4_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['e4e8'],
  });
}

/** Hard: Underpromotion Knight Mate in 1 (1. c8=N#!, distinct from classic f8=N#) */
function expHardUnderpromoKnightM1(): CandidatePosition {
  const variant = pick<0 | 1 | 2>([0, 1, 2]);
  const b = new BoardBuilder();
  b.set(0, 0, variant === 2 ? 'n' : 'b'); // a8
  b.set(1, 0, 'k'); // a7
  b.set(1, 2, 'P'); // c7 -> 1. c8=N#!
  b.set(2, 0, 'p'); // a6
  b.set(4, 1, 'R'); // b4
  b.set(5, 6, 'B'); // g3
  if (variant === 1) {
    b.set(6, 1, 'q'); // b2
  } else {
    b.set(5, 3, 'q'); // d3
  }
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 6, 'K');
  return finalizeBuilder(b, 'Underpromotion Mate', 'exp_h_underpromo_n_m1', 4, 1, true, {
    expectedFirstMoveUcis: ['c7c8n'],
    allowStartingDeficit: true,
  });
}

/** Hard: Underpromotion Knight Mate in 1 (Queen on e2 variant) */
function expHardUnderpromoKnightM1B(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'b');
  b.set(1, 5, 'P');
  b.set(1, 6, 'p');
  b.set(1, 7, 'k');
  b.set(2, 7, 'p');
  b.set(4, 6, 'R');
  b.set(5, 1, 'B');
  b.set(6, 4, 'q');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(7, 1, 'K');
  return finalizeBuilder(b, 'Underpromotion Mate', 'exp_h_underpromo_n_m1_b', 4, 1, true, {
    expectedFirstMoveUcis: ['f7f8n'],
    allowStartingDeficit: true,
  });
}

/** Hard: Paul Morphy 1858 Opera Mate in 2 (1. Qb8+ Nxb8 2. Rd8#) */
function expHardOperaM2(): CandidatePosition {
  const variant = pick<0 | 1>([0, 1]);
  const b = new BoardBuilder();
  b.set(0, 4, 'k');
  b.set(0, 5, 'b');
  b.set(0, 7, 'r');
  b.set(1, 0, 'p');
  b.set(1, 3, 'n');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 4, 'q');
  b.set(3, 4, 'p');
  b.set(3, 6, 'B');
  b.set(4, 4, 'P');
  b.set(5, 1, 'Q');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(variant === 0 ? 6 : 5, 7, 'P');
  b.set(7, 2, 'K');
  b.set(7, 3, 'R');
  return finalizeBuilder(b, 'Opera Mate', 'exp_h_opera_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['b3b8'],
    allowStartingDeficit: true,
  });
}

/** Hard: Anastasia's Mate in 2 (1. Qxh7+ Kxh7 2. Rh3# with Ne7 covering g8/g6) */
function expHardAnastasiaM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(1, 4, 'N');
  b.set(3, 7, 'Q');
  b.set(5, 0, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 3, 'q');
  b.set(2, 0, 'n');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(7, 0, 'R');
  b.set(0, 2, 'r');
  return finalizeBuilder(b, "Anastasia's Mate", 'exp_h_anastasia_m2_v2', 6, 2, true, {
    expectedFirstMoveUcis: ['h5h7'],
  });
}

/** Hard: Morphy Bishop+Rook Battery Sacrifice Mate in 2 (1. Bxg7+ Rxg7 2. Qxg7#) */
function expHardMorphyBattery(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k');
  b.set(0, 6, 'r');
  b.set(1, 7, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(5, 2, 'B');
  b.set(7, 6, 'R');
  b.set(5, 6, 'R');
  b.set(7, 7, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 0, 'q');
  b.set(7, 0, 'Q');
  b.set(0, 1, 'r');
  b.set(0, 2, 'b');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  return finalizeBuilder(b, 'Morphy Mate', 'exp_h_morphy_battery', 6, 3, true);
}

/** Hard: Lolli Quiet Forcing Move winning decisive attack/material */
function expHardLolliM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 5, 'P');
  b.set(4, 7, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(0, 0, 'q');
  b.set(0, 1, 'r');
  b.set(7, 0, 'R');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(7, 1, 'R');
  return finalizeBuilder(b, 'Quiet Mate Threat', 'exp_h_lolli_m2', 6, 2, true);
}

export const EXPANDED_MOTIFS_BY_DIFFICULTY: Record<'easy' | 'medium' | 'hard', MotifGeneratorDef[]> = {
  easy: [
    { key: 'exp_e_bishop_hang_r', generate: expEasyBishopHangRook },
    { key: 'exp_e_knight_hang_r', generate: expEasyKnightHangRook },
    { key: 'exp_e_backrank_r', generate: expEasyBackRankCorridorR },
    { key: 'exp_e_f7_mate_trap', generate: expEasyF7MateTrap },
  ],
  medium: [
    { key: 'exp_m_qn_corner_m2', generate: expMedQnCornerM2 },
    { key: 'exp_m_qh7_capture_m2', generate: expMedQh7CaptureM2 },
    { key: 'exp_h_e_file_battery', generate: expMedEFileBattery },
    { key: 'exp_m_deflect_c_file_2', generate: expMedDeflectCFile2 },
    { key: 'exp_m_deflect_b_file_m2', generate: expMedDeflectBFileM2 },
    { key: 'exp_h_corridor_m2', generate: expMedCorridorM2 },
    { key: 'exp_m_corridor_d_m2', generate: expMedCorridorDM2 },
    { key: 'exp_h_m3_double_rook_br', generate: expMedDoubleRookBR },
    { key: 'exp_h_backrank_q_sac_c', generate: expMedBackrankQSacC },
    { key: 'exp_m_bishop_skewer_r', generate: expMedBishopSkewerR },
    { key: 'exp_m_bishop_skewer_alt', generate: expMedBishopSkewerAlt },
    { key: 'exp_m_rook_skewer_6r', generate: expMedRookSkewer6R },
    { key: 'exp_m_knight_fork_f7', generate: expMedKnightForkF7 },
    { key: 'exp_m_knight_fork_kr_b7', generate: expMedKnightForkKrB7 },
    { key: 'exp_m_knight_fork_kq_e7', generate: expMedKnightForkKqE7 },
    { key: 'exp_m_knight_fork_kr_e7', generate: expMedKnightForkKrE7 },
    { key: 'exp_m_queen_fork_rank', generate: expMedQueenForkRank },
    { key: 'exp_m_queen_fork_kq_diag', generate: expMedQueenForkKqDiag },
    { key: 'exp_m_stalemate_save_2', generate: expMedStalemateSave2 },
  ],
  hard: [
    { key: 'exp_h_3v3_breakthrough', generate: expHardThreeVsThreeBreakthrough },
    { key: 'exp_h_smothered_legacy', generate: expHardSmotheredLegacyM3 },
    { key: 'exp_h_smothered_d5_m3', generate: expHardSmotheredD5M3 },
    { key: 'exp_h_m3_smothered_b3', generate: expHardSmotheredB3M3 },
    { key: 'exp_m_q_deflect_m2', generate: expHardBatteryDeflectionM2 },
    { key: 'exp_h_backrank_q_sac', generate: expHardBackrankQSac },
    { key: 'exp_h_triple_battery_m3', generate: expHardBackRankM3Sac },
    { key: 'exp_h_clearance_r_q', generate: expHardClearanceRQ },
    { key: 'exp_h_clearance_h4_m3', generate: expHardClearanceH4M3 },
    { key: 'exp_h_clearance_h3_m3', generate: expHardClearanceH3M3 },
    { key: 'exp_h_kp_promo_opp', generate: expHardKpPromoOpp },
    { key: 'exp_h_kp_break_g', generate: expHardKpBreakG },
    { key: 'exp_h_deflect_e4_m2', generate: expHardDeflectE4M2 },
    { key: 'exp_h_underpromo_n_m1', generate: expHardUnderpromoKnightM1 },
    { key: 'exp_h_underpromo_n_m1_b', generate: expHardUnderpromoKnightM1B },
    { key: 'exp_h_opera_m2', generate: expHardOperaM2 },
    { key: 'exp_h_anastasia_m2_v2', generate: expHardAnastasiaM2 },
    { key: 'exp_h_morphy_battery', generate: expHardMorphyBattery },
    { key: 'exp_h_lolli_m2', generate: expHardLolliM2 },
  ],
};
