import { Difficulty } from '../types/chess';
import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  finalizeBuilder,
  pick,
} from './synthesizer';

function sq(r: number, f: number): string {
  return `${String.fromCharCode(97 + f)}${8 - r}`;
}

// ============================================================================
// 1. ZWISCHENZUG (in-between move) — adv_m_zwischenzug
// ============================================================================
/**
 * Black's last move (...Bc8-f5, legal preSetup -> setup transition) attacks
 * White's Queen on d3. Instead of passively moving/taking the Bishop (which
 * loses the Rook on e1 to ...Rxe1+), White slips in an in-between check
 * 1. Rxe8+! Rxe8 2. Qxf5, winning a clean piece.
 */
function advMedZwischenzug(): CandidatePosition {
  const zw = new BoardBuilder();
  const zwPre = new BoardBuilder();
  const qFile = pick([1, 2]); // b6 or c6 — passive queen variation

  for (const board of [zw, zwPre]) {
    board.set(0, 6, 'k'); // g8
    board.set(1, 5, 'p'); // f7
    board.set(1, 6, 'p'); // g7
    board.set(1, 7, 'p'); // h7
    board.set(7, 6, 'K'); // g1
    board.set(6, 5, 'P'); // f2
    board.set(6, 6, 'P'); // g2
    board.set(5, 7, 'P'); // h3 (luft!)
    board.set(6, 0, 'P'); // a2
    board.set(1, 0, 'p'); // a7
    board.set(6, 1, 'P'); // b2
    board.set(1, 1, 'p'); // b7

    board.set(5, 3, 'Q'); // d3 (attacked by Bf5)
    board.set(7, 4, 'R'); // e1 (faces Re8)
    board.set(6, 2, 'R'); // c2 (off rank 1 and safe from Qb6/Qc6!)
    board.set(5, 0, 'B'); // a3 (defended by b2, off a2-g8 diagonal)
    board.set(0, 4, 'r'); // e8
    board.set(0, 3, 'r'); // d8 (guards e8)
    board.set(2, qFile, 'q'); // b6 or c6
  }
  zwPre.set(0, 2, 'b'); // c8
  zw.set(3, 5, 'b'); // f5 (attacks Qd3)

  return finalizeBuilder(zw, 'Zwischenzug', 'adv_m_zwischenzug', 5, 2, true, {
    expectedFirstMoveUcis: ['e1e8'],
    preSetupBuilder: zwPre,
    setupUci: 'c8f5',
  });
}

// ============================================================================
// 2. DESPERADO — adv_m_desperado
// ============================================================================
/**
 * White's Queen on d3 is attacked by Black's defended Bishop on f5 (...Bxd3).
 * Instead of retreating passively, White strikes with 1. Nxe7+!, capturing
 * Black's Queen with check in a desperado tactic!
 */
function advMedDesperado(): CandidatePosition {
  const b = new BoardBuilder();
  const rFile = pick([0, 1]); // a1 or b1
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7 (no g7 escape square!)
  b.set(1, 7, 'p'); // h7
  b.set(2, 4, 'p'); // e6 (defends f5 bishop!)
  b.set(7, 6, 'K'); // g1
  b.set(6, 5, 'P'); // f2
  b.set(6, 6, 'P'); // g2
  b.set(5, 7, 'P'); // h3
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7

  b.set(0, 4, 'r'); // e8 (defends e7)
  b.set(1, 4, 'q'); // e7
  b.set(3, 5, 'b'); // f5 (defended by e6 pawn, attacks Qd3!)
  b.set(5, 3, 'Q'); // d3 (attacked by Bf5!)
  b.set(3, 3, 'N'); // d5 -> 1. Nxe7+! Rxe7 2. Qd8+! Re8 3. Qxe8#!
  b.set(7, rFile, 'R'); // a1 or b1 (off e1!)

  return finalizeBuilder(b, 'Desperado', 'adv_m_desperado', 6, 3, true, {
    expectedFirstMoveUcis: ['d5e7'],
  });
}

// ============================================================================
// 3. OVERLOADED DEFENDER — adv_m_overloaded_defender
// ============================================================================
/**
 * Black's Queen on e7 is overloaded: it defends BOTH the back-rank mating square
 * e8 AND the minor piece on c7. White plays 1. Rxc7! — if 1...Qxc7, 2. Re8#!
 */
function advMedOverloadedDefender(): CandidatePosition {
  const b = new BoardBuilder();
  const qFile = pick([0, 1]); // a6 or b6 (passive Black Queen)
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(7, 6, 'K'); // g1
  b.set(6, 5, 'P'); // f2
  b.set(6, 6, 'P'); // g2
  b.set(5, 7, 'P'); // h3 (luft!)
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7

  b.set(1, 4, 'r'); // e7 (overloaded: defends e8 AND c7!)
  b.set(1, 2, 'r'); // c7 (defended ONLY by Re7!)
  b.set(2, qFile, 'q'); // a6 or b6 (equal passive Queen)
  b.set(7, 4, 'R'); // e1 (backs up e2-e7-e8!)
  b.set(7, 2, 'R'); // c1 (eyes c7!)
  b.set(6, 4, 'Q'); // e2 -> 1. Qxe7! (blocks ...Rxe1+ and wins cleanly!)

  return finalizeBuilder(b, 'Overloaded Defender', 'adv_m_overloaded_defender', 5, 2, true, {
    expectedFirstMoveUcis: ['e2e7'],
  });
}

// ============================================================================
// 4. DISCOVERED ATTACK CHAIN — adv_m_discovered_chain
// ============================================================================
/**
 * White's Knight on e5 masks the Rook on e1 eyeing Black's King on e8.
 * 1. Nxc6+! delivers discovered check while simultaneously attacking Black's
 * Queen on a5 (d5 pawn blocks Qa5-e5), winning the Queen cleanly!
 */
function advMedDiscoveredChain(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k'); // e8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(7, 6, 'K'); // g1
  b.set(6, 5, 'P'); // f2
  b.set(6, 6, 'P'); // g2
  b.set(5, 7, 'P'); // h3
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(5, 2, 'P'); // c3 (blocks ...Qxe1+!)
  b.set(1, 0, 'p'); // a7
  b.set(3, 3, 'p'); // d5 (blocks Qa5-e5!)
  b.set(2, 2, 'n'); // c6 (captured by 1. Nxc6+)
  b.set(3, 0, 'q'); // a5 (attacked by Knight on c6!)
  b.set(7, 4, 'R'); // e1 (discovers check!)
  b.set(3, 4, 'N'); // e5 -> 1. Nxc6+!
  b.set(7, 1, 'Q'); // b1 (equal Queen, off c-file and f-file!)
  b.set(0, 0, 'r'); // a8 (equal Rook)

  return finalizeBuilder(b, 'Discovered Attack', 'adv_m_discovered_chain', 5, 2, true, {
    expectedFirstMoveUcis: ['e5c6'],
  });
}

// ============================================================================
// 5. QUIET FORCING MOVE — adv_h_quiet_threat
// ============================================================================
/**
 * Non-check, non-capture quiet move (1. Qh6!) threatening unstoppable mate
 * in 1 (2. Qg7# supported by the pawn on f6).
 */
function advHardQuietThreat(): CandidatePosition {
  const b = new BoardBuilder();
  const rFile = pick([0, 1]); // a8 or b8
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'P'); // f6 (supports Qg7#!)
  b.set(7, 7, 'K'); // h1
  b.set(6, 7, 'P'); // h2 (distinct files — zero doubled pawns!)
  b.set(5, 6, 'P'); // g3
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(1, 0, 'p'); // a7
  b.set(1, 1, 'p'); // b7

  b.set(0, rFile, 'r'); // a8 or b8 (equal Rook)
  b.set(7, 6, 'R'); // g1 (supports g-file, keeps Qh6! uniquely winning)
  b.set(2, 1, 'q'); // b6 (far from kingside and off h2-b8 diagonal!)
  b.set(5, 7, 'Q'); // h3 -> 1. Qh6! (quiet threat)

  return finalizeBuilder(b, 'Quiet Threat', 'adv_h_quiet_threat', 6, 2, true, {
    expectedFirstMoveUcis: ['h3h6'],
  });
}

// ============================================================================
// 6. X-RAY ATTACK — adv_h_xray_attack
// ============================================================================
/**
 * White's Queen on a4 X-rays e8 through Black's Queen on c6.
 * 1. Rxe8+! Qxe8 2. Qxe8#! (Wait: 1. Qxc6 blunders 1...Rxe1+!)
 */
function advHardXrayAttack(): CandidatePosition {
  const b = new BoardBuilder();
  const extraFile = pick([0, 1]);
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(7, 6, 'K'); // g1
  b.set(6, 5, 'P'); // f2
  b.set(6, 6, 'P'); // g2
  b.set(5, 7, 'P'); // h3
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7

  b.set(0, 4, 'r'); // e8 (defended by Qc6)
  b.set(2, 2, 'q'); // c6 (X-rayed along a4-e8!)
  b.set(4, 0, 'Q'); // a4 (X-rays e8 through Qc6!)
  b.set(7, 4, 'R'); // e1
  if (extraFile === 1) {
    b.set(5, 2, 'P'); // c3
    b.set(1, 2, 'p'); // c7
  }

  return finalizeBuilder(b, 'X-Ray Attack', 'adv_h_xray_attack', 6, 2, true, {
    expectedFirstMoveUcis: ['e1e8'],
  });
}

// ============================================================================
// 7. CROSS-PIN — adv_h_cross_pin
// ============================================================================
/**
 * Black's Queen on d5 pins White's Rook on d3 to White's King on d1.
 * White plays 1. Bb3! (defended by a2), cross-pinning Black's Queen
 * directly to Black's King on g8 along the a2-g8 diagonal!
 */
function advHardCrossPin(): CandidatePosition {
  const b = new BoardBuilder();
  const pawnNoise = pick([0, 1]);
  b.set(0, 6, 'k'); // g8 (on a2-g8 diagonal!)
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(1, 0, 'p'); // a7
  b.set(1, 1, 'p'); // b7

  b.set(7, 3, 'K'); // d1
  b.set(5, 3, 'N'); // d3 (pinned to Kd1 by Qd5 — cannot take Qd5!)
  b.set(6, 2, 'P'); // c2
  b.set(6, 0, 'P'); // a2 (defends b3!)
  b.set(6, 6, 'P'); // g2
  b.set(6, 7, 'P'); // h2

  b.set(3, 3, 'q'); // d5 (pins Nd3 to Kd1!)
  b.set(0, 0, 'n'); // a8 (equal Knight)
  b.set(6, 1, 'Q'); // b2 (off e-file so no e1e8 mate!)
  b.set(4, 0, 'B'); // a4 -> 1. Bb3! cross-pins Qd5 to Kg8!
  b.set(0, 2, 'b'); // c8 (equal minor piece)
  if (pawnNoise === 1) {
    b.set(2, 7, 'p'); // h6
    b.set(5, 7, 'P'); // h3
  }
  return finalizeBuilder(b, 'Cross-Pin', 'adv_h_cross_pin', 6, 1, true, {
    expectedFirstMoveUcis: ['a4b3'],
  });
}

// ============================================================================
// 8. INTERFERENCE (NOVOTNY / LINE-BLOCKING) — adv_h_interference
// ============================================================================
/**
 * Black's Rook on e8 and Bishop on c4 both guard critical lines around g8/f7,
 * intersecting on e6. White drops 1. Re6! onto the intersection:
 * whichever recaptures cuts off the other!
 */
function advHardInterference(): CandidatePosition {
  const b = new BoardBuilder();
  const rRank = pick([2, 3]); // e6 or e5 -> 1. Re7! (blocks Be5 dual when on e5!)
  b.set(0, 0, 'r'); // a8
  b.set(2, 0, 'p'); // a6 (balances material evenly!)
  b.set(2, 1, 'p'); // b6
  b.set(0, 5, 'b'); // f8 (covers e7; Bxe7 allows Qxg7#!)
  b.set(0, 7, 'k'); // h8
  b.set(1, 0, 'q'); // a7 (defends g7 along rank 7!)
  b.set(1, 6, 'p'); // g7 (pinned by Bb2!)
  b.set(1, 7, 'p'); // h7
  b.set(2, 3, 'P'); // d6 (supports e7 without creating a duplicate dark-squared bishop!)
  b.set(2, 7, 'Q'); // h6 (threatens Qxg7#!)
  b.set(rRank, 4, 'R'); // e6 or e5 -> 1. Re7!
  b.set(5, 7, 'P'); // h3
  b.set(6, 1, 'B'); // b2 (pins g7 & supports Qxg7#!)
  b.set(6, 5, 'P'); // f2
  b.set(6, 6, 'P'); // g2
  b.set(6, 7, 'K'); // h2

  return finalizeBuilder(b, 'Interference', 'adv_h_interference', 6, 2, true, {
    expectedFirstMoveUcis: [`${sq(rRank, 4)}e7`],
  });
}

// ============================================================================
// 9. DECOY & FORK — adv_h_decoy_fork
// ============================================================================
/**
 * White sacrifices 1. Rf8+! attracting Black's King to f8 (the only legal move,
 * since White's pawn on g6 guards f7), followed by 2. Ne6+! forking King & Queen!
 */
function advHardDecoyFork(): CandidatePosition {
  const b = new BoardBuilder();
  const extraBishopFile = pick([0, 1]); // passive bishop on a4 or b5
  b.set(0, 6, 'k'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(2, 7, 'p'); // h6 (prevents gxh7+ distracting check!)
  b.set(2, 6, 'P'); // g6 (guards f7 so 1...Kxf8 is FORCED!)
  b.set(7, 6, 'K'); // g1
  b.set(6, 6, 'P'); // g2
  b.set(5, 7, 'P'); // h3
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7

  b.set(7, 5, 'R'); // f1 -> 1. Rf8+!
  b.set(4, 3, 'N'); // d4 -> 2. Ne6+! (no Nd5 dual!)
  b.set(1, 2, 'q'); // c7 (forked on move 2!)
  b.set(3, 0, 'r'); // a5 (equal Rook, off rank 8!)
  b.set(7, 1, 'Q'); // b1 (safe equal Queen, off e-file!)
  b.set(extraBishopFile === 0 ? 4 : 3, extraBishopFile === 0 ? 0 : 1, 'b'); // a4 or b5

  return finalizeBuilder(b, 'Decoy & Fork', 'adv_h_decoy_fork', 6, 3, true, {
    expectedFirstMoveUcis: ['f1f8'],
  });
}

// ============================================================================
// 10. CLEARANCE SACRIFICE / SQUARE VACATION — adv_h_clearance_vacation
// ============================================================================
/**
 * White's Knight on e5 blocks White's own Queen on c3 from attacking g7.
 * Moving it away with check — 1. Ng6+! — clears the c3-g7 diagonal so that
 * Qxg7# follows immediately (Black's Rook on f8 covers f7 so Nxf7+ fails!).
 */
function advHardClearanceVacation(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(7, 5, 'K'); // f1 (off g-file!)
  b.set(6, 5, 'P'); // f2
  b.set(5, 7, 'P'); // h3
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7

  b.set(5, 2, 'Q'); // c3 (eyes g7 through Ne5!)
  b.set(3, 4, 'N'); // e5 -> 1. Ng6+! clears c3-g7 diagonal!
  b.set(7, 6, 'R'); // g1 (supports Qxg7#!)

  b.set(2, 1, 'q'); // b6 (equal Queen)
  b.set(0, 0, 'r'); // a8 (passive Rook so 1. Nxf7+! Kg8 2. Qxg7# is mate in 2!)
  b.set(2, 2, 'n'); // c6 (equal Knight)

  return finalizeBuilder(b, 'Clearance Sacrifice', 'adv_h_clearance_vacation', 6, 2, true, {
    expectedFirstMoveUcis: ['e5f7'],
  });
}

// ============================================================================
// 11. PAWN BREAKTHROUGH — adv_h_pawn_breakthrough
// ============================================================================
/**
 * Classic 3-vs-3 locked pawn breakthrough on b/c/d OR c/d/e files (distinct
 * from existing a/b/c templates in other files!). Surprising middle-pawn push
 * sacrifices a pawn to force an unstoppable promotion.
 */
function advHardPawnBreakthrough(): CandidatePosition {
  const b = new BoardBuilder();
  const baseFile = pick([1, 2]); // b/c/d or c/d/e
  b.set(3, baseFile, 'P');
  b.set(3, baseFile + 1, 'P'); // middle pawn breakthrough!
  b.set(3, baseFile + 2, 'P');
  b.set(1, baseFile, 'p');
  b.set(1, baseFile + 1, 'p');
  b.set(1, baseFile + 2, 'p');

  // Kings placed on h-file far outside the square
  b.set(1, 7, 'k'); // h7
  b.set(6, 7, 'K'); // h2
  b.set(4, 7, 'p'); // h4
  b.set(5, 7, 'P'); // h3

  return finalizeBuilder(b, 'Pawn Breakthrough', 'adv_h_pawn_breakthrough', 8, 3, true, {
    expectedFirstMoveUcis: [`${sq(3, baseFile + 1)}${sq(2, baseFile + 1)}`],
  });
}

// ============================================================================
// 12. UNDERPROMOTION: STALEMATE AVOIDANCE — adv_h_underpromo_stalemate
// ============================================================================
/**
 * Promoting to a Queen (1. f8=Q) immediately stalemates Black's King on h7!
 * Solver must underpromote to a Rook (1. f8=R!) to force checkmate.
 */
function advHardUnderpromoStalemate(): CandidatePosition {
  const b = new BoardBuilder();
  const blockPawns = pick([0, 1]);
  b.set(1, 7, 'k'); // h7
  b.set(2, 5, 'K'); // f6
  b.set(1, 5, 'P'); // f7 -> 1. f8=R!
  if (blockPawns === 1) {
    b.set(4, 0, 'p'); // a4
    b.set(5, 0, 'P'); // a3
  } else {
    b.set(4, 1, 'p'); // b4
    b.set(5, 1, 'P'); // b3
  }
  return finalizeBuilder(b, 'Underpromotion', 'adv_h_underpromo_stalemate', 6, 2, true, {
    expectedFirstMoveUcis: ['f7f8r'],
    allowStartingDeficit: true,
  });
}

// ============================================================================
// 13. UNDERPROMOTION: KNIGHT FORK — adv_h_underpromo_fork
// ============================================================================
/**
 * Promoting to a Queen (1. e8=Q) allows immediate mate 1...Qxh2# (supported by
 * Ng4). Solver must underpromote to a Knight (1. e8=N+!) delivering a royal
 * fork on King (g7) and Queen (c7)!
 */
function advHardUnderpromoFork(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 6, 'k'); // g7
  b.set(1, 2, 'q'); // c7 (eyes h2! Forked by e8=N+!)
  b.set(4, 6, 'n'); // g4 (supports Qxh2#!)
  b.set(7, 7, 'K'); // h1 (cornered!)
  b.set(6, 6, 'P'); // g2
  b.set(6, 7, 'P'); // h2 (target of ...Qxh2#!)
  b.set(1, 4, 'P'); // e7 -> 1. e8=N+!
  b.set(1, 7, 'p'); // h7
  b.set(6, 0, 'P'); // a2
  b.set(1, 0, 'p'); // a7
  b.set(6, 1, 'P'); // b2
  b.set(1, 1, 'p'); // b7
  // Give White a Rook on a3 + Bishop on b3? No, just a Queen on a4 (doesn't stop ...Qxh2# or interfere with e8=N+!)
  // Actually put White Q on a5 (doesn't cover h2 or g7!) so material is balanced (-200cp) and winning Black's Q puts White +700cp!
  b.set(5, 0, 'Q'); // a3 (passive, balanced material, doesn't attack f7!)

  return finalizeBuilder(b, 'Underpromotion', 'adv_h_underpromo_fork', 6, 2, true, {
    expectedFirstMoveUcis: ['e7e8n'],
    allowStartingDeficit: true,
  });
}

// ============================================================================
// 14. DEFENSIVE RESOURCE / ONLY-MOVE COUNTER-TACTIC — adv_h_defensive_resource
// ============================================================================
/**
 * Black threatens immediate checkmate ...Qxg2#. White has only one saving
 * resource: a desperate Queen check forcing perpetual repetition!
 */
function advHardDefensiveResource(): CandidatePosition {
  const b = new BoardBuilder();
  // Queenside perpetual check draw-save (1. Qb5+! Ka8 2. Qc6+ Kb8 3. Qb5+!)
  // Black threatens ...Qa1+ / ...Qxd1 mate on the back rank!
  b.set(0, 1, 'k'); // b8
  b.set(0, 2, 'r'); // c8
  b.set(1, 0, 'p'); // a7
  b.set(1, 2, 'p'); // c7
  b.set(3, 3, 'Q'); // d5 -> 1. Qb5+!
  b.set(5, 1, 'P'); // b3
  b.set(6, 0, 'K'); // a2
  b.set(6, 2, 'P'); // c2
  b.set(7, 3, 'r'); // d1 (extra Rook!)
  b.set(7, 4, 'q'); // e1 (threatens ...Qa1#!)
  return finalizeBuilder(b, 'Defensive Resource', 'adv_h_defensive_resource', 5, 3, true, {
    expectedFirstMoveUcis: ['d5b5'],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

// ============================================================================
// EXPORT
// ============================================================================

export const ADVANCED_MOTIFS_BY_DIFFICULTY: Record<Difficulty, MotifGeneratorDef[]> = {
  easy: [],
  medium: [
    { key: 'adv_m_zwischenzug', family: 'zwischenzug', generate: advMedZwischenzug },
    { key: 'adv_m_desperado', family: 'desperado', generate: advMedDesperado },
    {
      key: 'adv_m_overloaded_defender',
      family: 'overload',
      generate: advMedOverloadedDefender,
    },
    { key: 'adv_m_discovered_chain', family: 'discovered', generate: advMedDiscoveredChain },
  ],
  hard: [
    { key: 'adv_h_quiet_threat', family: 'quiet', generate: advHardQuietThreat },
    { key: 'adv_h_xray_attack', family: 'xray', generate: advHardXrayAttack },
    { key: 'adv_h_cross_pin', family: 'cross_pin', generate: advHardCrossPin },
    { key: 'adv_h_interference', family: 'interference', generate: advHardInterference },
    { key: 'adv_h_decoy_fork', family: 'decoy_fork', generate: advHardDecoyFork },
    {
      key: 'adv_h_clearance_vacation',
      family: 'clearance',
      generate: advHardClearanceVacation,
    },
    { key: 'adv_h_pawn_breakthrough', family: 'breakthrough', generate: advHardPawnBreakthrough },
    {
      key: 'adv_h_underpromo_stalemate',
      family: 'underpromo',
      generate: advHardUnderpromoStalemate,
    },
    { key: 'adv_h_underpromo_fork', family: 'underpromo', generate: advHardUnderpromoFork },
    {
      key: 'adv_h_defensive_resource',
      family: 'defensive_resource',
      generate: advHardDefensiveResource,
    },
  ],
};
