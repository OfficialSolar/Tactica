import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  PieceChar,
  finalizeBuilder,
  pick,
  randInt,
} from './synthesizer';

// ============================================================================
// PROCEDURAL EASY MOTIFS (1-move tactics & mates, randomized shifts/flips)
// ============================================================================

function procEasyQueenBackRankM1(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = pick([6, 7]);
  b.set(0, kf, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const qFile = randInt(0, 4);
  const qRank = randInt(2, 5);
  b.set(qRank, qFile, 'Q');
  // Balanced Black Queen on a safe square that cannot block/attack rank 8
  b.set(3, 5, 'q');
  b.set(4, 6, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  return finalizeBuilder(b, 'Back-Rank Mate', 'proc_e_backrank_q', 4, 1, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + qFile)}${8 - qRank}${String.fromCharCode(97 + qFile)}8`],
  });
}

function procEasyCornerRookM1(): CandidatePosition {
  const b = new BoardBuilder();
  // K on f7 + P on g6 box k on h8; R swings along rank 8 to deliver mate!
  b.set(0, 7, 'k');
  b.set(1, 5, 'K');
  b.set(2, 6, 'P');
  const rFile = randInt(0, 4);
  const rRank = randInt(2, 6);
  b.set(rRank, rFile, 'R');
  // Balance with a Black Rook trapped behind pawns on the h-file
  b.set(6, 7, 'r');
  b.set(2, 7, 'p');
  b.set(3, 7, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'proc_e_corner_rook_m1', 4, 1, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + rFile)}${8 - rRank}${String.fromCharCode(97 + rFile)}8`],
  });
}

function procEasyKnightSmotherM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k');
  b.set(0, 6, 'r');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const candidates: Array<[number, number]> = [[2, 7], [3, 4], [3, 6], [2, 3]];
  const [nr, nf] = pick(candidates);
  b.set(nr, nf, 'N');
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'P'); // luft
  b.set(0, 0, 'r');
  b.set(7, 0, 'R');
  return finalizeBuilder(b, 'Smothered Mate', 'proc_e_knight_mate_m1', 4, 1, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + nf)}${8 - nr}f7`],
  });
}

function procEasyQueenBatteryM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p'); // blocks pre-check
  b.set(1, 7, 'p');
  const support = pick<'B' | 'N'>(['B', 'N']);
  if (support === 'B') {
    b.set(2, 5, 'B'); // f6 guards g7
    b.set(1, 0, 'b');
  } else {
    b.set(3, 5, 'N'); // f5 guards g7
    b.set(1, 0, 'n');
  }
  const qRank = randInt(2, 5);
  b.set(qRank, 6, 'Q'); // g-file -> Qxg7#
  b.set(2, 1, 'q');
  b.set(7, 0, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  return finalizeBuilder(b, 'Mate in 1', 'proc_e_queen_capture_m1', 4, 1, true, {
    expectedFirstMoveUcis: [`g${8 - qRank}g7`],
  });
}

function procEasyRookHangRook(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  const f = randInt(1, 4);
  const vr = randInt(2, 3);
  const rr = randInt(4, 6);
  b.set(vr, f, 'r');
  b.set(rr, f, 'R');
  b.set(0, 0, 'r');
  b.set(7, 0, 'R');
  // Balanced pawns
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + f)}${8 - rr}`;
  const to = `${String.fromCharCode(97 + f)}${8 - vr}`;
  return finalizeBuilder(b, 'Hanging Piece', 'proc_e_hang_rook_r', 4, 1, true, {
    expectedFirstMoveUcis: [from + to],
  });
}

function procEasyBishopHangQueen(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  const [br, bf, qr, qf] = pick<Array<number>>([
    [5, 1, 2, 4], // b3 x e6
    [6, 1, 3, 4], // b2 x e5
    [5, 2, 3, 4], // c3 x e5
  ]);
  b.set(br, bf, 'B');
  b.set(qr, qf, 'q');
  b.set(7, 1, 'Q');
  b.set(0, 0, 'b');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + bf)}${8 - br}`;
  const to = `${String.fromCharCode(97 + qf)}${8 - qr}`;
  return finalizeBuilder(b, 'Hanging Piece', 'proc_e_hang_queen_b', 4, 1, true, {
    expectedFirstMoveUcis: [from + to],
  });
}

// ============================================================================
// PROCEDURAL MEDIUM MOTIFS (2-move non-sacrificial tactics & mates)
// ============================================================================

function procMedRookInterposeM2(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = pick([6, 7]);
  b.set(0, kf, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const bf = randInt(3, 4);
  b.set(randInt(2, 4), bf, 'r'); // lone interposer on rank 8
  const af = randInt(0, 1);
  b.set(randInt(4, 6), af, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'proc_m_rook_ladder_m2', 6, 2);
}

function procMedBishopSkewerM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Bh3+! skewers Black King on e6 and Queen on c8 (balanced Q+B vs q+b)
  b.set(2, 4, 'k'); // e6
  b.set(0, 2, 'q'); // c8
  b.set(7, 5, 'B'); // f1 -> 1. Bh3+!
  b.set(7, 1, 'K');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(5, 2, 'P'); // luft
  b.set(7, 0, 'Q'); // equal Queen
  b.set(0, 0, 'b'); // passive Black Bishop
  b.set(1, 0, 'p');
  b.set(1, 1, 'p');
  b.set(2, 0, 'p');
  return finalizeBuilder(b, 'Bishop Skewer', 'proc_m_bishop_skewer_m2', 5, 2, true, {
    expectedFirstMoveUcis: ['f1h3'],
  });
}

function procMedKnightForkKQM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Nf6+! forks Kh7 and Qd7 (distinct from easy_knight_fork and expanded rank/file forks)
  b.set(1, 7, 'k'); // h7
  b.set(1, 3, 'q'); // d7
  b.set(1, 5, 'p'); // f7
  b.set(2, 6, 'p'); // g6
  b.set(2, 7, 'p'); // h6
  b.set(4, 4, 'N'); // e4 -> 1. Nf6+!
  b.set(7, 1, 'K'); // b1
  b.set(7, 0, 'Q'); // a1 (balanced, passive behind a2/b2)
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(5, 2, 'P'); // c3 (luft)
  b.set(0, 0, 'n'); // a8 (balances Knight; cannot defend d7 or f6)
  const qside = pick<'a6' | 'b7'>(['a6', 'b7']);
  if (qside === 'a6') {
    b.set(2, 0, 'p'); // a6
    b.set(6, 3, 'P'); // d2
  } else {
    b.set(1, 1, 'p'); // b7
    b.set(6, 3, 'P'); // d2
  }
  return finalizeBuilder(b, 'Knight Fork', 'proc_m_knight_fork_kq_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['e4f6'],
  });
}

function procMedKnightForkKRM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Nd7+! forks Kf8 and Rb8 (distinct from easy_knight_fork and expanded forks)
  b.set(0, 5, 'k'); // f8
  b.set(0, 1, 'r'); // b8
  b.set(1, 4, 'p'); // e7
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 0, 'p'); // a7
  const [nr, nf] = pick<Array<number>>([[3, 2], [3, 4]]); // c5 or e5 -> 1. Nd7+!
  b.set(nr, nf, 'N');
  b.set(7, 2, 'K'); // c1
  b.set(7, 0, 'R'); // a1 (balanced Rook)
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(6, 2, 'P'); // c2
  b.set(5, 3, 'P'); // d3 (luft)
  b.set(0, 7, 'n'); // h8 (balances Knight; cannot reach d7 or b8)
  return finalizeBuilder(b, 'Knight Fork', 'proc_m_knight_fork_kr_m2', 6, 2, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + nf)}${8 - nr}d7`],
  });
}

function procMedQueenMate2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Qh7+! Kf8 2. Qh8# (supported by Bg5/Bd3/Ng5)
  b.set(0, 6, 'k');
  b.set(0, 4, 'r'); // blocks e8
  b.set(1, 4, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const useKnight = Math.random() < 0.5;
  if (useKnight) {
    b.set(3, 6, 'N');
    b.set(1, 0, 'n');
  } else {
    b.set(5, 3, 'B');
    b.set(1, 0, 'b');
  }
  const qPos = pick<[number, number]>([[4, 4], [4, 7]]);
  b.set(qPos[0], qPos[1], 'Q');
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3 - (useKnight ? 0 : 1), 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(7, 0, 'R');
  return finalizeBuilder(b, 'Mate in 2', 'proc_m_qn_mate2', 6, 2, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + qPos[1])}${8 - qPos[0]}h7`],
  });
}

function procMedDoubleCheckMate2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Ne7+! (double check from Rg1 + Ne7) 1... Kh8 2. Qf6#
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 7, 'p');
  b.set(2, 6, 'N');
  b.set(7, 6, 'R');
  b.set(5, 5, 'Q');
  b.set(3, 6, 'P');
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'r');
  b.set(1, 1, 'b');
  return finalizeBuilder(b, 'Double Check Mate', 'proc_m_double_check_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['g6e7'],
    allowStartingDeficit: true,
  });
}

function procMedBackRankDeflectM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Re8+! Rxe8 2. Qxe8# (balanced equal Q+R vs q+r)
  b.set(0, 6, 'k');
  b.set(0, 2, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(5, 4, 'R');
  b.set(6, 4, 'Q');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'proc_m_backrank_deflect_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['e3e8'],
  });
}

function procMedGreekGiftM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Qxh7+ Kf8 2. Qh8# (balanced Q+B+N+R vs q+b+n+r)
  b.set(0, 6, 'k');
  b.set(0, 3, 'r');
  b.set(1, 4, 'p');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 6, 'N');
  b.set(5, 3, 'B');
  b.set(4, 7, 'Q');
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3 - 0, 'B'); // keep d3
  b.set(5, 2, 'P'); // luft
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'b');
  b.set(1, 0, 'n');
  b.set(7, 0, 'R');
  return finalizeBuilder(b, 'Greek Gift Mate', 'proc_m_greek_gift_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['h4h7'],
  });
}

function procMedDoubleRookM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Re8+ Rxe8 2. Rxe8#
  b.set(0, 6, 'k');
  b.set(0, 2, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const f = pick([3, 4]);
  b.set(5, f, 'R');
  b.set(6, f, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(3, 0, 'r');
  b.set(7, 0, 'Q');
  return finalizeBuilder(b, 'Back-Rank Mate', 'proc_m_double_rook_m2', 6, 2, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + f)}3${String.fromCharCode(97 + f)}8`],
  });
}

function procMedZwischenzugM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Ne7+! before recapturing queen!
  b.set(0, 6, 'k');
  b.set(0, 2, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 4, 'p');
  b.set(3, 3, 'q');
  b.set(3, 5, 'N');
  b.set(6, 3, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(7, 0, 'R');
  b.set(1, 0, 'n');
  b.set(2, 0, 'p');
  b.set(5, 0, 'P');
  return finalizeBuilder(b, 'Zwischenzug Fork', 'proc_m_zwischenzug_m2', 6, 2, true, {
    expectedFirstMoveUcis: ['f5e7'],
  });
}

// ============================================================================
// PROCEDURAL HARD MOTIFS (3-move combos, sacrifices, quiet forcing, underpromo)
// ============================================================================

function procHardSmotheredM3(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Nh6+! Kh8 2. Qg8+! Rxg8 3. Nf7#
  b.set(0, 6, 'k');
  b.set(0, pick([2, 3, 4]), 'r');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(1, 5, 'N');
  const qPos = pick<[number, number]>([[5, 1], [4, 2], [3, 3]]);
  b.set(qPos[0], qPos[1], 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(4, 0, 'q');
  b.set(0, 0, 'r');
  return finalizeBuilder(b, 'Smothered Mate', 'proc_h_smothered_m3', 6, 3, true, {
    expectedFirstMoveUcis: ['f7h6'],
    allowStartingDeficit: true,
  });
}

function procHardClearanceSacM3(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Rh8+! Kxh8 2. Qh6+ Kg8 3. Qxg7#
  b.set(0, 6, 'k');
  b.set(0, 5, 'r');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  const rRank = pick([3, 4]);
  b.set(rRank, 7, 'R');
  b.set(6, 3, 'Q');
  b.set(6, 1, 'B');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(0, 0, 'r');
  b.set(3, 1, 'q');
  b.set(2, 2, 'n');
  return finalizeBuilder(b, 'Clearance Sacrifice', 'proc_h_clearance_m3', 6, 3, true, {
    expectedFirstMoveUcis: [`h${8 - rRank}h8`],
    allowStartingDeficit: true,
  });
}

function procHardBodenSacM2(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Qxc6+! bxc6 2. Ba6#
  b.set(0, 2, 'k');
  b.set(0, 3, 'r');
  b.set(1, 3, 'n');
  b.set(1, 1, 'p');
  b.set(1, 0, 'p');
  b.set(2, 2, 'p');
  b.set(4, 5, 'B');
  b.set(5, 3, 'B');
  const [qr, qf] = pick<Array<number>>([[4, 2], [4, 0], [5, 5]]);
  b.set(qr, qf, 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(0, 7, 'r');
  b.set(4, 7, 'q');
  b.set(2, 5, 'n');
  return finalizeBuilder(b, "Boden's Mate", 'proc_h_boden_m2', 6, 2, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + qf)}${8 - qr}c6`],
    allowStartingDeficit: true,
  });
}

function procHardDecoyForkM3(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Rxf7+! Kxf7 2. Ne5+! Kg7 3. Nxc6 (distinct from g7-to-d6 hard_decoy_fork)
  b.set(0, 4, 'r'); // e8
  b.set(0, 5, 'k'); // f8
  b.set(0, 6, 'r'); // g8
  b.set(1, 4, 'p'); // e7
  b.set(1, 5, 'p'); // f7
  b.set(1, 7, 'p'); // h7
  b.set(2, 2, 'q'); // c6 (royal fork target from e5!)
  b.set(5, 3, 'N'); // d3 -> 2. Ne5+!
  b.set(5, 5, 'R'); // f3 -> 1. Rxf7+!
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 3, 'Q'); // d1
  b.set(7, 6, 'K'); // g1
  return finalizeBuilder(b, 'Decoy & Fork', 'proc_h_decoy_fork_m3', 6, 3, true, {
    expectedFirstMoveUcis: ['f3f7'],
  });
}

function procHardUnderpromoMateM1(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. f8=N#! smothered underpromotion checkmate stopping ...Qd1# (distinct g8/h8 blockade from classic_h_underpromo_m1)
  b.set(1, 7, 'k'); // h7
  b.set(0, 6, 'n'); // g8
  b.set(0, 7, 'r'); // h8
  b.set(1, 6, 'p'); // g7
  b.set(2, 7, 'p'); // h6
  b.set(5, 1, 'B'); // b3
  b.set(1, 5, 'P'); // f7 -> f8=N#!
  b.set(4, 6, 'R'); // g4
  b.set(7, 1, 'K');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'q'); // d3
  return finalizeBuilder(b, 'Underpromotion Mate', 'proc_h_underpromo_m1', 4, 1, true, {
    expectedFirstMoveUcis: ['f7f8n'],
    allowStartingDeficit: true,
  });
}

function procHardArabianSacM3(): CandidatePosition {
  const b = new BoardBuilder();
  // Damiano corridor sacrifice M3: 1. Rh8+! Kxh8 2. Qh4+ Kg8 3. Qh7#
  // Black queen on d3 eyes g6, refuting quiet moves with ...Qxg6!
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 6, 'p'); // g7
  b.set(2, 5, 'p'); // f6 (keeps f7 empty and covered by Pg6)
  b.set(2, 6, 'P'); // g6 (covers f7 & h7; cannot move)
  const rRank = pick([3, 4]); // h5 or h4 -> 1. Rh8+! (h4 also clears h4 for Qh4+)
  b.set(rRank, 7, 'R');
  b.set(6, 5, 'Q'); // f2 -> 2. Qh4+!
  b.set(7, 0, 'K'); // a1 (safe off d3-b1 diagonal)
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(5, 3, 'q'); // d3 (eyes g6 along d3-g6; cannot stop Qh4+ -> Qh7#)
  b.set(pick([1, 2]), 0, 'p'); // a7 or a6 (balances pawns 3v3)
  return finalizeBuilder(b, 'Corridor Sacrifice', 'proc_h_arabian_sac_m3', 6, 3, true, {
    expectedFirstMoveUcis: [`h${8 - rRank}h8`],
    allowStartingDeficit: true,
  });
}

// Keep unused PieceChar type clean if referenced later
export type _UnusedPieceChar = PieceChar;

export const PROCEDURAL_MOTIFS_BY_DIFFICULTY: Record<'easy' | 'medium' | 'hard', MotifGeneratorDef[]> = {
  easy: [
    { key: 'proc_e_backrank_q', generate: procEasyQueenBackRankM1 },
    { key: 'proc_e_corner_rook_m1', generate: procEasyCornerRookM1 },
    { key: 'proc_e_knight_mate_m1', generate: procEasyKnightSmotherM1 },
    { key: 'proc_e_queen_capture_m1', generate: procEasyQueenBatteryM1 },
    { key: 'proc_e_hang_rook_r', generate: procEasyRookHangRook },
    { key: 'proc_e_hang_queen_b', generate: procEasyBishopHangQueen },
  ],
  medium: [
    { key: 'proc_m_rook_ladder_m2', generate: procMedRookInterposeM2 },
    { key: 'proc_m_bishop_skewer_m2', generate: procMedBishopSkewerM2 },
    { key: 'proc_m_knight_fork_kq_m2', generate: procMedKnightForkKQM2 },
    { key: 'proc_m_knight_fork_kr_m2', generate: procMedKnightForkKRM2 },
    { key: 'proc_m_qn_mate2', generate: procMedQueenMate2 },
    { key: 'proc_m_double_check_m2', generate: procMedDoubleCheckMate2 },
    { key: 'proc_m_backrank_deflect_m2', generate: procMedBackRankDeflectM2 },
    { key: 'proc_m_greek_gift_m2', generate: procMedGreekGiftM2 },
    { key: 'proc_m_double_rook_m2', generate: procMedDoubleRookM2 },
    { key: 'proc_m_zwischenzug_m2', generate: procMedZwischenzugM2 },
  ],
  hard: [
    { key: 'proc_h_smothered_m3', generate: procHardSmotheredM3 },
    { key: 'proc_h_clearance_m3', generate: procHardClearanceSacM3 },
    { key: 'proc_h_boden_m2', generate: procHardBodenSacM2 },
    { key: 'proc_h_decoy_fork_m3', generate: procHardDecoyForkM3 },
    { key: 'proc_h_underpromo_m1', generate: procHardUnderpromoMateM1 },
    { key: 'proc_h_arabian_sac_m3', generate: procHardArabianSacM3 },
  ],
};
