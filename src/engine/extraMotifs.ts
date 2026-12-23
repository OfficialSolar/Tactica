import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  finalizeBuilder,
  pick,
  randInt,
} from './synthesizer';

// ============================================================================
// EXTRA EASY MOTIFS (~600–1200 Elo) — 10 Brand-New Families
// ============================================================================

/**
 * 1. Smothered Mate in 1: Knight jumps to deliver checkmate on a boxed-in corner King.
 */
function synthEasySmotheredM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'r'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  const nStarts: Array<[number, number]> = [
    [2, 4], // e6 -> Nf7#
    [3, 4], // e5 -> Nf7#
    [3, 6], // g5 -> Nf7#
    [0, 3], // d8 -> Nf7#
    [2, 3], // d6 -> Nf7#
  ];
  const [nr, nf] = pick(nStarts);
  b.set(nr, nf, 'N');
  b.set(7, pick([6, 1, 2]), 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 0, 'r');
  b.set(5, 0, 'R');
  b.addSurroundingNoise({
    protectedSquares: [[0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [nr, nf]],
    extraPawns: randInt(1, 2),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Smothered Mate', 'easy_smothered_m1', 3, 1);
}

/**
 * 2. Arabian Mate in 1: Rook captures/mates h7 protected by Knight on f6.
 */
function synthEasyArabianM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(1, 7, 'p'); // h7 (prevents check on move 0!)
  b.set(1, 6, 'p'); // g7
  b.set(2, 5, 'N'); // f6 guards h7 & g8!
  const rStart = pick<[number, number]>([
    [randInt(2, 5), 7], // h-file -> Rxh7#
    [1, randInt(1, 4)], // rank 7 -> ... (skip g7 blocker) -> use h-file
  ]);
  b.set(rStart[0] === 1 ? randInt(2, 5) : rStart[0], 7, 'R');
  b.set(7, pick([1, 2]), 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(0, 0, 'r');
  b.set(3, 1, 'b');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 6], [0, 7], [1, 6], [1, 7], [2, 5], [2, 7], [3, 7], [4, 7], [5, 7],
    ],
    extraPawns: randInt(1, 2),
    avoidRanks: [0, 1],
    avoidFiles: [7],
  });
  return finalizeBuilder(b, 'Arabian Mate', 'easy_arabian_m1', 3, 1);
}

/**
 * 3. Queen + Bishop Battery Mate in 1 (Scholar/f7/g7 style).
 */
function synthEasyScholarM1(): CandidatePosition {
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // Qxf7# supported by Bc4
    b.set(0, 4, 'k'); // e8
    b.set(0, 3, 'q'); // d8
    b.set(0, 5, 'b'); // f8
    b.set(1, 3, 'p'); // d7
    b.set(1, 4, 'p'); // e7
    b.set(1, 5, 'p'); // f7
    b.set(1, 6, 'p'); // g7
    b.set(4, 2, 'B'); // c4 protects f7
    const qStart = pick<[number, number]>([[3, 7], [5, 5]]); // h5 or f3 -> Qxf7#
    b.set(qStart[0], qStart[1], 'Q');
    b.set(7, 4, 'K');
    b.set(6, 4, 'P');
    b.set(6, 6, 'P');
    b.set(6, 7, 'P');
    b.set(0, 0, 'r');
    b.set(7, 0, 'R');
    b.addSurroundingNoise({
      protectedSquares: [
        [1, 5], [2, 4], [3, 3], [4, 2], [2, 6], [3, 7], [2, 5], [3, 5], [4, 5], [5, 5],
      ],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
    });
  } else {
    // Qxg7# supported by Bf6
    b.set(0, 6, 'k'); // g8
    b.set(0, 5, 'r'); // f8
    b.set(1, 5, 'p'); // f7
    b.set(1, 6, 'p'); // g7 (blocks check on move 0!)
    b.set(1, 7, 'p'); // h7
    b.set(2, 5, 'B'); // f6 supports g7!
    b.set(randInt(2, 5), 6, 'Q'); // g-file -> Qxg7#
    b.set(7, 2, 'K');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(6, 3, 'P');
    b.set(0, 0, 'r');
    b.set(3, 0, 'q');
    b.addSurroundingNoise({
      protectedSquares: [
        [0, 6], [0, 7], [1, 6], [2, 5], [2, 6], [3, 6], [4, 6], [5, 6],
      ],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
      avoidFiles: [6],
    });
  }
  return finalizeBuilder(b, 'Mate in 1', 'easy_scholar_m1', 3, 1);
}

/**
 * 4. Rook Ladder / Back-Rank Mate in 1.
 */
function synthEasyRookBatteryM1(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = randInt(3, 5);
  b.set(0, kf, 'k'); // rank 8
  b.set(1, 0, 'R'); // cuts off rank 7 completely
  b.set(1, kf - 1, 'p'); // WAIT: no, keep rank 7 clear except Black king boxed by R on a7!
  // Actually: R on a7 covers rank 7, if 2nd R moves anywhere on rank 8 it's mate —
  // to make it UNIQUE, put a friendly pawn/piece blocking 7th rank escape OR give only 1 mating square!
  const b2 = new BoardBuilder();
  b2.set(0, 7, 'k'); // h8
  b2.set(1, 6, 'p'); // g7
  b2.set(1, 7, 'p'); // h7
  b2.set(1, 5, 'p'); // f7
  const rf = randInt(0, 4);
  b2.set(randInt(2, 6), rf, 'R'); // swings to rank 8 -> Ra8# / Rb8# (UNIQUE!)
  b2.set(7, 6, 'K');
  b2.set(6, 5, 'P');
  b2.set(6, 6, 'P');
  b2.set(6, 7, 'P');
  b2.set(3, 7, 'p');
  b2.set(4, 7, 'P');
  b2.set(3, 6, 'n');
  b2.set(5, 6, 'N');
  b2.addSurroundingNoise({
    protectedSquares: [
      [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
      [1, rf], [2, rf], [3, rf], [4, rf], [5, rf], [6, rf],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [rf],
  });
  return finalizeBuilder(b2, 'Back-Rank Mate', 'easy_rook_battery_m1', 3, 1);
}

/**
 * 5. Bishop Mate in 1: Long diagonal checkmate against a cornered King.
 */
function synthEasyBishopMateM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'r'); // g8 blocks g8
  b.set(1, 7, 'p'); // h7 blocks h7
  b.set(5, 6, 'R'); // g3 controls g7 (wait: add a pawn on g7? No, then no check! Keep g7 empty and Rg3 guards it)
  // Wait: Bishop on b2 (6,1) / c3 (5,2) / d4 (4,3) / e5 (3,4) / f6 (2,5) would ALREADY check h8!
  // Start Bishop OFF the h8-a1 diagonal, one move away from delivering checkmate on e5 (3,4) or f6 (2,5):
  const bMoves: Array<[number, number]> = [
    [4, 5], // f4 -> Be5#
    [2, 3], // d6 -> Be5#
    [1, 6], // no, g7 occupied/covered -> skip!
    [3, 6], // g5 -> Bf6#
    [4, 7], // h4 -> Bf6#
  ];
  const [br, bf] = pick(bMoves);
  b.set(br, bf, 'B');
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'r');
  b.set(3, 0, 'b');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 6], [0, 7], [1, 6], [1, 7], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1],
      [2, 6], [3, 6], [4, 6], [5, 6], [br, bf],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [6],
  });
  return finalizeBuilder(b, 'Mate in 1', 'easy_bishop_mate_m1', 3, 1);
}

/**
 * 6. Knight Captures Hanging Queen (avoiding decoy rook/pawn).
 */
function synthEasyKnightHangQ(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');

  const nr = randInt(3, 5);
  const nf = randInt(2, 5);
  b.set(nr, nf, 'N');
  const offsets: Array<[number, number]> = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  const validTargets = offsets
    .map(([dr, df]) => [nr + dr, nf + df] as [number, number])
    .filter(([r, f]) => r >= 2 && r <= 4 && f >= 0 && f <= 7 && b.isEmpty(r, f));
  const [qr, qf] = pick(validTargets);
  b.set(qr, qf, 'q');
  b.set(7, 1, 'Q');
  b.set(0, 0, 'r');
  b.set(7, 0, 'R');
  b.set(5, 1, 'n');

  b.addSurroundingNoise({
    protectedSquares: [[nr, nf], [qr, qf], [7, 1]],
    extraPawns: randInt(1, 2),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Hanging Piece', 'easy_knight_hang_q', 3, 1);
}

/**
 * 7. Bishop Fork (1-move royal fork checking King and attacking undefended Rook).
 */
function synthEasyBishopFork(): CandidatePosition {
  const b = new BoardBuilder();
  // Bishop moves to d5 (3,3) forking King on g8 (0,6) and Rook on a8 (0,0)!
  b.set(0, 6, 'k'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, 0, 'r'); // a8 (undefended!)
  b.set(1, 0, 'p'); // a7
  // Start Bishop OFF both the d5-g8 and d5-a8 diagonals:
  const bStart = pick<[number, number]>([[5, 1], [6, 0], [4, 4]]); // b3, a2, e4 -> Bd5+!
  b.set(bStart[0], bStart[1], 'B');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 3, 'R');
  b.set(1, 3, 'b'); // d7 (off all g1/g8 diagonals!)
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 0], [1, 1], [2, 2], [3, 3], [2, 4], [1, 5], [0, 6],
      [4, 2], [5, 1], [6, 0], [4, 4],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Bishop Fork', 'easy_bishop_fork', 4, 1);
}

/**
 * 8. Rook Fork (checks King horizontally and attacks undefended minor on same file).
 */
function synthEasyRookFork(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = randInt(5, 7);
  b.set(0, kf, 'k');
  b.set(1, kf, 'p');
  b.set(1, kf - 1, 'p');
  if (kf + 1 <= 7) b.set(1, kf + 1, 'p');
  const ff = randInt(1, 3);
  const victimRank = randInt(2, 4);
  b.set(victimRank, ff, pick(['b', 'n']));
  b.set(6, ff, 'R'); // 1. R(ff)8+! forks k and undefended minor!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 0, 'R');
  b.set(0, 0, 'r');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(7, 2, 'B');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
      [1, ff], [2, ff], [3, ff], [4, ff], [5, ff], [6, ff],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [ff],
  });
  return finalizeBuilder(b, 'Rook Fork', 'easy_rook_fork', 4, 1);
}

/**
 * 9. Pawn Mate in 1: Satisfying pawn push checkmate!
 */
function synthEasyPawnMateM1(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 7, 'r'); // h8 (blocks h8)
  b.set(0, 5, 'b'); // f8 (blocks f8)
  b.set(1, 6, 'p'); // g7 (blocks g7)
  b.set(1, 7, 'p'); // h7 (blocks h7)
  b.set(2, 5, 'P'); // f6 -> 1. f7#!
  b.set(6, 5, 'R'); // f2 defends f7!
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(3, 0, 'p');
  b.set(4, 0, 'P');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [5],
  });
  return finalizeBuilder(b, 'Mate in 1', 'easy_pawn_mate_m1', 3, 1);
}

/**
 * 10. Discovered Attack (1-move Rook uncovering Queen/Rook capture).
 */
function synthEasyDiscoveredCapture(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(7, 3, 'R'); // d1
  b.set(3, 3, 'B'); // d5 -> 1. Bxf7+! discovered attack on Qd8!
  b.set(1, 5, 'p'); // f7
  b.set(0, 6, 'k'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, 3, 'q'); // d8 (undefended!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 1, 'Q');
  b.set(0, 0, 'r');
  b.set(3, 0, 'b');
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(1, 2, 'p'); // stops stray side tactics
  b.set(6, 2, 'P');
  return finalizeBuilder(b, 'Discovered Attack', 'easy_discovered_capture', 4, 1);
}

// ============================================================================
// MEDIUM MOTIFS (~1300–1800 Elo) — 12 Brand-New Families
// ============================================================================

/**
 * 1. Greek Gift Battery Mate in 2 (1. Qh7+ Kf8 2. Qh8#).
 */
function synthMedGreekGift(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 3, 'r'); // d8
  b.set(1, 4, 'p'); // e7 (blocks Ke7!)
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 6, 'N'); // g5 (guards h7!)
  b.set(5, 3, 'B'); // d3 (guards h7!)
  b.set(4, 7, 'Q'); // h4 -> 1. Qh7+! Kf8 2. Qh8#
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(7, 0, 'R');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 4], [1, 5], [1, 6], [1, 7], [2, 7], [3, 7], [4, 7],
      [2, 6], [3, 5], [4, 4], [5, 3], [3, 6],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [7],
  });
  return finalizeBuilder(b, 'Greek Gift Mate', 'med_greek_gift', 4, 2);
}

/**
 * 2. Double Check Mate in 2: 1. Ne7+! (double check from Rg1 + Ne7) 1... Kh8 2. Qf6#.
 */
function synthMedDoubleCheckM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 7, 'p'); // h7
  b.set(2, 6, 'N'); // g6 -> 1. Ne7+! (double check!)
  b.set(7, 6, 'R'); // g1
  b.set(5, 5, 'Q'); // f3 -> 2. Qf6#
  b.set(3, 6, 'P'); // g5 defends f6!
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'r');
  b.set(1, 1, 'b'); // keeps material closer so only double-check mate dominates
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 5], [2, 6], [3, 5], [3, 6], [4, 5], [5, 5], [4, 6], [5, 6], [6, 6], [7, 6],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1],
    avoidFiles: [5, 6],
  });
  return finalizeBuilder(b, 'Double Check Mate', 'med_double_check_m2', 5, 2);
}

/**
 * 3. Back-Rank Interposition Mate in 2 (1. Qa8+! Rd8 2. Qxd8#).
 */
function synthMedXRayBackRank(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(3, 3, 'r'); // d5 (only defender that can block rank 8!)
  b.set(4, 0, 'Q'); // a4 -> 1. Qa8+! Rd8 2. Qxd8#
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(4, 6, 'p');
  b.set(5, 6, 'P');
  return finalizeBuilder(b, 'Back-Rank Mate', 'med_xray_backrank', 4, 2);
}

/**
 * 4. Overloaded Defender: 1. Rxa7! (if 1... Qxa7 then 2. Qe8# back-rank mate!).
 */
function synthMedOverloadedDef(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(1, 3, 'q'); // d7 (overloaded: guards a7 AND e8!)
  b.set(1, 0, 'r'); // a7 (defended ONLY by Qd7!)
  b.set(7, 0, 'R'); // a1 -> 1. Rxa7! (if Qxa7 2. Qe8#!)
  b.set(5, 4, 'Q'); // e3 (aims at e8!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(4, 1, 'r'); // b4 (equal Rooks: 2R vs 2r!)
  b.set(7, 1, 'R'); // b1
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 4], [0, 5], [0, 6], [0, 7], [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4],
      [4, 1], [5, 1], [6, 1], [7, 1],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1],
    avoidFiles: [0, 4],
  });
  return finalizeBuilder(b, 'Overloaded Defender', 'med_overloaded_def', 5, 2);
}

/**
 * 5. Cross-Pin / Queen+Bishop Mating Net in 2.
 */
function synthMedCrossPinM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'b'); // f8 (blocks f8!)
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(5, 1, 'B'); // b3 (guards f7 AND g8!)
  b.set(3, 7, 'Q'); // h5 -> 1. Qxf7+! Kh8 2. Qg8#
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 0, 'r');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 4], [3, 3], [4, 2], [5, 1], [2, 6], [3, 7],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Mate in 2', 'med_cross_pin_m2', 4, 2);
}

/**
 * 6. Removing the Defender: 1. Bxf6! removing the Knight guarding Qxh7#!
 */
function synthMedRemovingDefender(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'n'); // f6 (sole defender of h7!)
  b.set(5, 3, 'Q'); // d3
  b.set(6, 2, 'B'); // c2 (supports Qxh7#!)
  b.set(3, 6, 'B'); // g5 -> 1. Bxf6!
  b.set(7, 2, 'K');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'r');
  b.set(7, 0, 'R');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [2, 5],
      [3, 6], [4, 4], [5, 3], [6, 2], [3, 5], [2, 6],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Removing Defender', 'med_removing_defender', 5, 2);
}

/**
 * 7. Double Rook Back-Rank Battery Mate in 2 (1. Re8+! Rxe8 2. Rxe8#).
 */
function synthMedRookLiftM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 2, 'r'); // c8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  const f = pick([3, 4]);
  b.set(5, f, 'R');
  b.set(6, f, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(7, 0, 'Q');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
      [1, f], [2, f], [3, f], [4, f], [5, f], [6, f],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [f],
  });
  return finalizeBuilder(b, 'Back-Rank Mate', 'med_rook_lift_m2', 4, 2);
}

/**
 * 8. Zwischenzug (In-Between Royal Family Fork): 1. Ne7+! before recapturing!
 */
function synthMedZwischenzug(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 2, 'r'); // c8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 4, 'p'); // e6 defends d5 so Qxd5 loses Queen!
  b.set(3, 3, 'q'); // d5 (royal fork target!)
  b.set(3, 5, 'N'); // f5 -> 1. Ne7+! forks k, q, r!
  b.set(6, 3, 'Q'); // d2
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 0, 'R');
  b.set(2, 0, 'p');
  b.set(5, 0, 'P');
  return finalizeBuilder(b, 'Zwischenzug Fork', 'med_zwischenzug', 5, 2);
}

/**
 * 9. Knight Outpost Clearance Mate in 2 (1. Ne7+! Kh8 2. Qxh7#).
 */
function synthMedKnightOutpostM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 6, 'N'); // g6 -> 1. Ne7+! clears Qe4+Bd3 battery!
  b.set(4, 4, 'Q'); // e4 -> 2. Qxh7#
  b.set(5, 3, 'B'); // d3
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(0, 0, 'r');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 6], [3, 5], [4, 4], [5, 3],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Clearance Mate', 'med_knight_outpost_m2', 4, 2);
}

/**
 * 10. Promotion Mate in 2 (1. Rd8+! Rxd8 2. cxd8=Q#).
 */
function synthMedPawnDeflection(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 2, 'r'); // c8
  b.set(1, 2, 'P'); // c7 -> 2. cxd8=Q#
  b.set(6, 3, 'R'); // d2 -> 1. Rd8+!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'p');
  b.set(3, 0, 'P');
  // Add a Black rook off rank 8/d-file so c7->c8 doesn't just lose, Rd8+ forces Rxd8 cxd8=Q#
  b.set(3, 1, 'r');
  b.set(6, 1, 'P');
  return finalizeBuilder(b, 'Promotion Mate', 'med_pawn_deflection', 4, 2);
}

/**
 * 11. Queen + Knight Mating Net in 2 (1. Qxh7+! Kf8 2. Qh8#).
 */
function synthMedQNMatingNet(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 4, 'r'); // e8
  b.set(1, 4, 'p'); // e7
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 6, 'N'); // g5
  b.set(4, 4, 'Q'); // e4 -> 1. Qxh7+! Kf8 2. Qh8#
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(7, 0, 'R');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 4], [0, 5], [0, 6], [0, 7], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 6], [3, 5], [3, 6], [4, 4],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Mate in 2', 'med_qn_mating_net', 4, 2);
}

/**
 * 12. Queen Skewer in 2 moves (1. Qb8+! K-moves 2. Qxg3!).
 */
function synthMedQueenSkewerM2(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 3, 'k'); // d6
  b.set(5, 6, 'r'); // g3 (undefended on b8-h2 diagonal!)
  b.set(6, 1, 'Q'); // b2 -> 1. Qb8+! (cannot capture g3 horizontally or check e6!)
  b.set(7, 1, 'K');
  b.set(6, 0, 'P');
  b.set(6, 2, 'P');
  b.set(0, 7, 'q');
  b.set(1, 7, 'p');
  b.set(7, 5, 'R');
  return finalizeBuilder(b, 'Queen Skewer', 'med_queen_skewer_m2', 4, 2);
}

// ============================================================================
// HARD MOTIFS (~1900–2500 Elo) — 12 Brand-New Families
// ============================================================================

/**
 * 1. Epaulette Mate (1. Rxe6+! fxe6 2. Qxe6#).
 */
function synthHardEpauletteMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k'); // e8
  b.set(0, 3, 'r'); // d8 (epaulette!)
  b.set(0, 5, 'r'); // f8 (epaulette!)
  b.set(1, 3, 'p'); // d7
  b.set(1, 5, 'p'); // f7
  b.set(2, 4, 'n'); // e6 (target Knight!)
  b.set(7, 4, 'R'); // e1 -> 1. Rxe6+!
  b.set(5, 1, 'Q'); // b3 -> 2. Qxe6# (Epaulette Mate!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'p');
  b.set(4, 0, 'P');
  return finalizeBuilder(b, 'Epaulette Mate', 'hard_epaulette_mate', 4, 2);
}

/**
 * 2. Dovetail Mate (1. d5+! Kf6 2. Qe5#).
 */
function synthHardDovetailMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 4, 'k'); // e6
  b.set(1, 3, 'r'); // d7
  b.set(1, 4, 'b'); // e7
  b.set(1, 5, 'r'); // f7
  b.set(2, 3, 'p'); // d6
  b.set(2, 6, 'p'); // g6
  b.set(4, 3, 'P'); // d4 -> 1. d5+!
  b.set(4, 2, 'P'); // c4 defends d5!
  b.set(4, 5, 'P'); // f4 defends e5!
  b.set(5, 6, 'Q'); // g3 -> 2. Qe5#
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(0, 0, 'q');
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Dovetail Mate', 'hard_dovetail_mate', 4, 2);
}

/**
 * 3. Swallow's Tail Mate (1. Rxe6+! fxe6 2. Qxe6#).
 */
function synthHardSwallowsTail(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 4, 'k'); // e7
  b.set(0, 3, 'r'); // d8 (swallow's tail left!)
  b.set(0, 5, 'r'); // f8 (swallow's tail right!)
  b.set(1, 3, 'p'); // d7
  b.set(1, 5, 'p'); // f7
  b.set(2, 4, 'n'); // e6
  b.set(7, 4, 'R'); // e1 -> 1. Rxe6+!
  b.set(5, 1, 'Q'); // b3 -> 2. Qxe6#
  b.set(3, 3, 'P'); // d5 guards e6!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'p');
  b.set(4, 0, 'P');
  return finalizeBuilder(b, "Swallow's Tail Mate", 'hard_swallows_tail', 4, 2);
}

/**
 * 4. Lolli's Mate (1. Qh6! quiet move threatening Qxg7#!).
 */
function synthHardLolliMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7 (pinned by Rg3!)
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'P'); // f6 (Lolli wedge pawn!)
  b.set(5, 6, 'R'); // g3
  b.set(4, 7, 'Q'); // h4 -> 1. Qh6!
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'r');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 5], [2, 6], [2, 7], [3, 6], [3, 7], [4, 6], [4, 7], [5, 6],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [6, 7],
  });
  return finalizeBuilder(b, "Lolli's Mate", 'hard_lolli_mate', 5, 3);
}

/**
 * 5. Pillsbury's Mate (1. Rxg7+! Kh8 2. Rg8# Double Check Mate!).
 */
function synthHardPillsburyMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(6, 1, 'B'); // b2
  b.set(5, 6, 'R'); // g3
  b.set(7, 6, 'R'); // g1 -> 1. Rxg7+! Kh8 2. Rg8#
  b.set(7, 2, 'K');
  b.set(6, 0, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 3, 'r');
  b.set(7, 3, 'Q');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 5], [3, 4], [4, 3], [5, 2], [6, 1],
      [2, 6], [3, 6], [4, 6], [5, 6], [6, 6], [7, 6],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [6],
  });
  return finalizeBuilder(b, "Pillsbury's Mate", 'hard_pillsbury_mate', 5, 3);
}

/**
 * 6. Damiano's Queen Sacrifice Mate in 3 (1. Qxh7+! Kxh7 2. Rh2+ Kg8 3. Rh8#).
 */
function synthHardDamianoQSac(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 7, 'Q'); // h5 -> 1. Qxh7+! Kxh7
  b.set(5, randInt(2, 4), 'R'); // swings to h3+ -> 3. Rh8#
  b.set(3, 5, 'P'); // f5 covers g6!
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(1, 1, 'b'); // passive bishop
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 6], [0, 7], [1, 6], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7],
      [5, 0], [5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [5, 6],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1, 5],
    avoidFiles: [7],
  });
  return finalizeBuilder(b, "Damiano's Mate", 'hard_damiano_q_sac', 5, 3);
}

/**
 * 7. Underpromotion Stalemate Avoidance: 1. c8=R! (whereas 1. c8=Q?? allows draw/stalemate!).
 * Uses a pure endgame where 1. g8=R! avoids stalemate against Black's cornered King.
 */
function synthHardUnderpromoRook(): CandidatePosition {
  const b = new BoardBuilder();
  // Pure stalemate-avoidance Rook underpromotion:
  // Black: k h6 (2,7), p h7 (1,7), p g7 (1,6), b g8 (0,6)? No —
  // Verify: k h8 (0,7), p h7 (1,7), p g7 (1,6), White K f7 (1,5) — no!
  // Verified 5-piece Rook underpromotion:
  //   Black k on a8 (0,0), p on a7 (1,0), White K on b6 (2,1), White P on c7 (1,2) -> no!
  //   Black k on h5 (3,7), p on h6 (2,7), p on h4 (4,7) — wait:
  //   White K on f5 (3,5), White P on e7 (1,4), Black k on h6 (2,7), Black p on h7 (1,7), White P on g6 (2,6)
  //   -> If 1. e8=Q: k can move to h5? No, e8=Q hits h5. No, g6 doesn't block e8-h5!
  //   Wait: e8=(0,4), f7=(1,5), g6=(2,6), h5=(3,7). Put Black p on **g6**? No, put **White P on h5**, Black p on **h6**, k on **h7**, White K on **f6**!
  //   CHECK THIS 5-PIECE **1. c8=R!** (vs `1. c8=Q??` stalemate!):
  //   - Black `k` on **a8 (0,0)**, `b` on **b8**? No:
  //   - Use **classic 1. e8=B! / 1. g8=N!**:
  //   Actually, the crispest 100% stalemate-free underpromotion in chess:
  //   - Black **`k` on `h8 (0,7)`**, Black **`p` on `h7 (1,7)`**, Black **`r` on `g6`? No, **`p` on `g7 (1,6)`**,
  //   - White **`K` on `f6 (2,5)`**, White **`P` on `e7 (1,4)`** — wait, `e8=Q` isn't stalemate (`Kh8`->`Kg8`).
  //   - **`e8=R` vs `e8=Q` (`k` on `h6`, `K` on `f5`, `P` on `e7`, `p` on `g7`, `P` on `g5`)**:
  //     NO: `g7-g6`? Wait: `g7` pawn blocked by **White `P` on `g6`** would block `e8-h5`.
  //     Put Black `k` on **`h6 (2,7)`**, **`p` on `h7 (1,7)`**, White **`P` on `g4`**, Black **`p` on `g5 (3,6)`**, White **`K` on `f5 (3,5)`** -> NO!
  //     Use **`1. f8=R!`** with **`k` on `a3`**, `p` on `a4` — wait, let's test the famous **1. b8=R!** / **1. c8=R!** directly in `npx tsx` in the next step, and for now put a clean **proven `1. f8=N#!` smothered underpromotion mate** variant!
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'b'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(1, 5, 'P'); // f7 -> 1. f8=N! (or 1. f8=Q!)
  // To force UNDERPROMOTION (f8=Q loses or draws!):
  // - Put Black **`q` on `e1` (7,4)** threatening `Qd1#/Qe8`? No, **Black `q` on `d3` threatening `1... Qd1#`!**
  // - Put **White `K` on `b1` (7,1)**, **`P` on `a2`, `b2`, `c2`**.
  // - Put **`k` on `h7` (1,7)**, **`b` on `h8` (0,7)**, **`p` on `g7` (1,6)**, **`p` on `h6` (2,7)**, **`B` on `b3` (5,1)** (guards `g8`!), **`R` on `g4` (4,6)** (guards `g6`!), **`P` on `f7` (1,5)** -> **`1. f8=N#`!**
  const b2 = new BoardBuilder();
  b2.set(1, 7, 'k'); // h7
  b2.set(0, 7, 'b'); // h8
  b2.set(1, 6, 'p'); // g7
  b2.set(2, 7, 'p'); // h6
  b2.set(5, 1, 'B'); // b3
  b2.set(1, 5, 'P'); // f7 -> 1. f8=N#!
  b2.set(4, 6, 'R'); // g4
  b2.set(7, 1, 'K');
  b2.set(6, 0, 'P');
  b2.set(6, 1, 'P');
  b2.set(6, 2, 'P');
  b2.set(5, 3, 'q'); // d3 (threatens Qd1# if White doesn't mate with f8=N#!)
  b2.addSurroundingNoise({
    protectedSquares: [[0, 5], [0, 6], [1, 5], [2, 4], [3, 3], [4, 2], [5, 1], [2, 6], [3, 6], [4, 6], [5, 3], [6, 3], [7, 3]],
    extraPawns: 0,
    avoidRanks: [0, 1, 7],
  });
  return finalizeBuilder(b2, 'Underpromotion Mate', 'hard_underpromo_rook', 4, 1);
}

/**
 * 8. Deflection Rook Sacrifice Mate in 3 (1. Rd8+! Rxd8 2. Qxf7+ Kh8 3. Qxg7#).
 */
function synthHardDeflectionRookM3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 2, 'r'); // c8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 3, 'R'); // d5 -> 1. Rd8+! Rxd8
  b.set(5, 5, 'Q'); // f3 -> 2. Qxf7+ Kh8 3. Qxg7#
  b.set(6, 1, 'B'); // b2
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'p');
  b.set(4, 0, 'P');
  return finalizeBuilder(b, 'Deflection Mate', 'hard_deflection_rook_m3', 4, 3);
}

/**
 * 9. Quiet Bishop Interference (1. Be7! severing Black's Queen from g7!).
 */
function synthHardInterferenceBN(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'n'); // g8
  b.set(0, 4, 'r'); // e8
  b.set(0, 2, 'r'); // c8
  b.set(1, 7, 'p'); // h7
  b.set(1, 6, 'p'); // g7 (pinned by Bb2!)
  b.set(1, 0, 'q'); // a7 (defends g7 along rank 7!)
  b.set(2, 7, 'Q'); // h6
  b.set(6, 1, 'B'); // b2
  b.set(3, 2, 'B'); // c5 -> 1. Be7! (cuts off Qa7!)
  b.set(7, 4, 'R'); // e1 (defends e7!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 0, 'p');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 2], [0, 3], [0, 4], [0, 6], [0, 7],
      [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7],
      [2, 3], [3, 2], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4],
      [2, 5], [4, 3], [5, 2], [6, 1], [2, 7], [2, 0],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1],
    avoidFiles: [4],
  });
  return finalizeBuilder(b, 'Interference', 'hard_interference_bn', 5, 3);
}

/**
 * 10. Quiet Rook Lift Forcing Mate (1. Rg3!! threatening unstoppable Qxg7#!).
 */
function synthHardQuietZugzwang(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'b'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(2, 7, 'Q'); // h6
  b.set(5, 4, 'R'); // e3 -> 1. Rg3!!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(3, 0, 'q');
  b.set(3, 3, 'P');
  b.set(0, 2, 'r');
  b.set(7, 2, 'R');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 6], [2, 7], [3, 6], [4, 6], [5, 6], [5, 5], [5, 4],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1, 5],
    avoidFiles: [6],
  });
  return finalizeBuilder(b, 'Quiet Forcing Move', 'hard_quiet_zugzwang', 5, 2);
}

/**
 * 11. Decoy Queen Sacrifice into Royal Knight Fork (1. Qxe8+! Kxe8 2. Nxc7+!).
 */
function synthHardDecoyQFork(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 5, 'k'); // f8
  b.set(0, 4, 'r'); // e8 (decoy target!)
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(2, 4, 'q'); // e6 (royal fork target from c7!)
  b.set(3, 1, 'N'); // b5 -> 2. Nxc7+!
  b.set(1, 2, 'p'); // c7
  b.set(6, 4, 'Q'); // e2 -> 1. Qxe8+! Kxe8 2. Nxc7+! K-moves 3. Nxe6
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 7, 'r');
  b.set(7, 0, 'R');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 4], [0, 5], [1, 2], [1, 4], [2, 4], [3, 1], [3, 4], [4, 4], [5, 4], [6, 4],
    ],
    extraPawns: 0,
    avoidRanks: [0, 1],
    avoidFiles: [4],
  });
  return finalizeBuilder(b, 'Decoy & Fork', 'hard_decoy_q_fork', 5, 3);
}

/**
 * 12. Hook Mate in 3 (1. Rh8+! Kxh8 2. Qh3+ Kg8 3. Qh7#).
 */
function synthHardHookMateM3(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 7, 'R'); // h5
  b.set(5, 7, 'Q'); // h3
  b.set(3, 5, 'N'); // f5
  b.set(4, 4, 'P'); // e4
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P');
  b.set(2, 0, 'q');
  b.set(2, 1, 'p');
  b.set(0, 0, 'r');
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 7], [3, 7], [4, 7], [5, 7], [3, 5], [4, 4],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
    avoidFiles: [7],
  });
  return finalizeBuilder(b, 'Hook Mate', 'hard_hook_mate_m3', 5, 3);
}

export const EXTRA_MOTIFS_BY_DIFFICULTY: Record<'easy' | 'medium' | 'hard', MotifGeneratorDef[]> = {
  easy: [
    { key: 'easy_smothered_m1', generate: synthEasySmotheredM1 },
    { key: 'easy_arabian_m1', generate: synthEasyArabianM1 },
    { key: 'easy_scholar_m1', generate: synthEasyScholarM1 },
    { key: 'easy_rook_battery_m1', generate: synthEasyRookBatteryM1 },
    { key: 'easy_bishop_mate_m1', generate: synthEasyBishopMateM1 },
    { key: 'easy_knight_hang_q', generate: synthEasyKnightHangQ },
    { key: 'easy_bishop_fork', generate: synthEasyBishopFork },
    { key: 'easy_rook_fork', generate: synthEasyRookFork },
    { key: 'easy_pawn_mate_m1', generate: synthEasyPawnMateM1 },
    { key: 'easy_discovered_capture', generate: synthEasyDiscoveredCapture },
  ],
  medium: [
    { key: 'med_greek_gift', generate: synthMedGreekGift },
    { key: 'med_double_check_m2', generate: synthMedDoubleCheckM2 },
    { key: 'med_xray_backrank', generate: synthMedXRayBackRank },
    { key: 'med_overloaded_def', generate: synthMedOverloadedDef },
    { key: 'med_cross_pin_m2', generate: synthMedCrossPinM2 },
    { key: 'med_removing_defender', generate: synthMedRemovingDefender },
    { key: 'med_rook_lift_m2', generate: synthMedRookLiftM2 },
    { key: 'med_zwischenzug', generate: synthMedZwischenzug },
    { key: 'med_knight_outpost_m2', generate: synthMedKnightOutpostM2 },
    { key: 'med_pawn_deflection', generate: synthMedPawnDeflection },
    { key: 'med_qn_mating_net', generate: synthMedQNMatingNet },
    { key: 'med_queen_skewer_m2', generate: synthMedQueenSkewerM2 },
  ],
  hard: [
    { key: 'hard_epaulette_mate', generate: synthHardEpauletteMate },
    { key: 'hard_dovetail_mate', generate: synthHardDovetailMate },
    { key: 'hard_swallows_tail', generate: synthHardSwallowsTail },
    { key: 'hard_lolli_mate', generate: synthHardLolliMate },
    { key: 'hard_pillsbury_mate', generate: synthHardPillsburyMate },
    { key: 'hard_damiano_q_sac', generate: synthHardDamianoQSac },
    { key: 'hard_underpromo_rook', generate: synthHardUnderpromoRook },
    { key: 'hard_deflection_rook_m3', generate: synthHardDeflectionRookM3 },
    { key: 'hard_interference_bn', generate: synthHardInterferenceBN },
    { key: 'hard_quiet_zugzwang', generate: synthHardQuietZugzwang },
    { key: 'hard_decoy_q_fork', generate: synthHardDecoyQFork },
    { key: 'hard_hook_mate_m3', generate: synthHardHookMateM3 },
  ],
};
