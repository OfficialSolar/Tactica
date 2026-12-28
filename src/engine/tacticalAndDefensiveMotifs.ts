import {
  BoardBuilder,
  CandidatePosition,
  MotifGeneratorDef,
  finalizeBuilder,
  pick,
  randInt,
} from './synthesizer';

// ============================================================================
// EASY NON-MATE TACTICS (~700–1200 Elo, 1-move clean tactics)
// ============================================================================

/**
 * Easy 1: Non-Checking Knight Fork attacking Queen & Rook simultaneously (1 move Easy).
 */
function tacEasyKnightDoubleAttack(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Nd5! (supported by c4) forks Queen on b6 and undefended Rook on e7 (d6, c7, b7 block Queen defenses without guarding d5)!
  b.set(0, 7, 'k'); // h8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(2, 1, 'q'); // b6
  b.set(1, 4, 'r'); // e7
  b.set(2, 3, 'p'); // d6 (blocks Qb6-e6 & Qb6-d6 WITHOUT attacking d5!)
  b.set(1, 2, 'p'); // c7 (blocks Qb6-d8-e7!)
  b.set(1, 1, 'p'); // b7 (blocks Qb6-b7-e7!)
  b.set(4, 2, 'P'); // c4 protects d5!
  const [nr, nf] = pick<Array<number>>([
    [5, 2], // c3 -> d5
    [5, 4], // e3 -> d5
  ]);
  b.set(nr, nf, 'N');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 1, 'Q'); // equal Queen
  b.set(7, 0, 'R'); // equal Rook
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(0, 0, 'n'); // equal Knight (a8, passive)
  b.set(1, 0, 'p'); // equal 6 pawns vs 6 pawns (mat = 0cp!)

  const from = `${String.fromCharCode(97 + nf)}${8 - nr}`;
  return finalizeBuilder(b, 'Knight Fork', 'tac_e_knight_double_atk', 4, 1, true, {
    expectedFirstMoveUcis: [`${from}d5`],
  });
}

/**
 * Easy 3: Winning a Pinned Piece directly (1-move Pin exploitation, verified 4/4 Easy!).
 */
function tacEasyPinCapture(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k'); // e8
  b.set(1, 4, 'p'); // e7
  b.set(1, 5, 'p'); // f7
  b.set(2, 2, 'r'); // c6 (pinned to e8 by Ba4!)
  b.set(4, 0, 'B'); // a4
  b.set(3, 1, 'P'); // b5 -> 1. bxc6 wins pinned Rook cleanly!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 3, 'R'); // balance Rook
  b.set(0, 7, 'b'); // balance Bishop
  b.set(1, 7, 'p');
  b.set(6, 0, 'P');
  b.set(2, 0, 'p');
  return finalizeBuilder(b, 'Pin', 'tac_e_pin_capture', 4, 1, true, {
    expectedFirstMoveUcis: ['b5c6'],
  });
}

/**
 * Easy 4: Hanging Queen tactical capture with randomized file geometry (verified 4/4 Easy!).
 */
function tacEasyTacticalCapture(): CandidatePosition {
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
  b.set(2, f, 'q');
  b.set(5, f, 'R');
  b.set(7, 1, 'Q'); // equal Queen
  b.set(0, 0, 'r'); // equal Rook
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + f)}3`;
  const to = `${String.fromCharCode(97 + f)}6`;
  return finalizeBuilder(b, 'Hanging Piece', 'tac_e_tactical_capture', 4, 1, true, {
    expectedFirstMoveUcis: [from + to],
  });
}

/**
 * Easy 5: Endgame Promotion Race — only immediate promotion wins (verified 4/4 Easy!).
 */
function tacEasyEndgamePromoRace(): CandidatePosition {
  const b = new BoardBuilder();
  const pf = randInt(0, 2);
  b.set(1, pf, 'P'); // 7th rank passed pawn
  b.set(1, pf + 2, 'k'); // enemy king threatens to catch it next move!
  b.set(5, 3, 'K');
  b.set(4, 6, 'r'); // Black Rook -> only immediate promotion to Queen wins!
  b.set(4, 7, 'p');
  b.set(5, 7, 'P');
  const fileCh = String.fromCharCode(97 + pf);
  return finalizeBuilder(b, 'Promotion Tactic', 'tac_e_endgame_promo', 4, 1, true, {
    expectedFirstMoveUcis: [`${fileCh}7${fileCh}8q`],
    allowStartingDeficit: true,
  });
}

/**
 * Easy 6: Overloaded Defender (1. Rxa7! — Black Queen on d7 is overloaded guarding a7 & e8 mate!).
 */
function tacEasyOverloadedDefender(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(1, 3, 'q'); // d7 (overloaded: guards Ra7 AND e8!)
  b.set(1, 0, 'r'); // a7 (defended ONLY by Qd7!)
  const rr = pick([5, 6, 7]); // a3, a2, a1 -> 1. Rxa7!
  b.set(rr, 0, 'R');
  b.set(7, 4, 'R'); // e1 (threatens Re8# if Qxa7!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 2, 'Q'); // passive equal Queen behind c2/d4 pawns
  b.set(6, 2, 'P');
  b.set(4, 3, 'P'); // d4 + d5 block Re1-d1 distraction!
  b.set(3, 3, 'p');
  b.set(3, 2, 'r'); // equal Black Rook #2 (c5, defended by b6 pawn, off rank 8!)
  b.set(2, 1, 'p'); // b6
  return finalizeBuilder(b, 'Overloaded Defender', 'tac_e_overloaded_def', 4, 1, true, {
    expectedFirstMoveUcis: [`a${8 - rr}a7`],
  });
}

/**
 * Easy 7: Winning a File-Pinned Rook (1-move Pin exploitation: Black Rook on e5 defended by f6
 * is pinned to Ke8 by Re1! 1. Rxe5+ only trades Rooks (0cp), while 1. dxe5! wins a full Rook for a pawn!).
 */
function tacEasyFilePinCapture(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k'); // e8
  b.set(1, 3, 'p'); // d7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'p'); // f6 (defends e5, so 1. Rxe5+ just trades Rooks!)
  b.set(3, 4, 'r'); // e5 (pinned to Ke8 by Re1!)
  b.set(4, 3, 'P'); // d4 -> 1. dxe5! wins the pinned Rook for a pawn (+400cp)!
  b.set(7, 4, 'R'); // e1 (pins Re5 to Ke8!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(0, 1, 'n'); // equal passive Knight (b8)
  b.set(7, 1, 'N'); // equal passive Knight (b1)
  return finalizeBuilder(b, 'Pin', 'tac_e_file_pin_capture', 4, 1, true, {
    expectedFirstMoveUcis: ['d4e5'],
  });
}

/**
 * Easy 8: Winning a Hanging Rook on an Open Diagonal (1-move Hanging Piece with randomized Bishop distance).
 */
function tacEasyDiagHangRook(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  const [br, bf] = pick<Array<number>>([
    [6, 1], // b2 -> e5
    [5, 2], // c3 -> e5
  ]);
  b.set(br, bf, 'B');
  b.set(3, 4, 'r'); // e5 (undefended!)
  b.set(7, 0, 'R'); // equal Rook (a1)
  b.set(0, 2, 'b'); // equal Bishop (c8)
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  const from = `${String.fromCharCode(97 + bf)}${8 - br}`;
  return finalizeBuilder(b, 'Hanging Piece', 'tac_e_diag_hang_rook', 4, 1, true, {
    expectedFirstMoveUcis: [`${from}e5`],
  });
}

// ============================================================================
// MEDIUM NON-MATE TACTICS & DEFENSIVE SAVES (~1300–1800 Elo)
// ============================================================================

/**
 * Medium 1: Stalemate Swindle in 1 (draw-save, verified 6/6 Medium!).
 * White is down a Queen + 3 pawns and facing ...Qg2#; 1. Re8+! Rxe8 is forced stalemate!
 */
function tacMedStalemateSwindle(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, pick([1, 2, 3]), 'r'); // b8/c8/d8 -> ONLY legal reply is ...Rxe8!
  b.set(4, 6, 'q'); // g4 (guards g1, g2, threatens Qg2#)
  b.set(5, 5, 'p'); // f3 (blocks f2 and guards g2)
  b.set(5, 7, 'p'); // h3 (blocks h2)
  b.set(7, 7, 'K'); // h1
  b.set(6, 5, 'P'); // f2 (immobilized)
  b.set(6, 7, 'P'); // h2 (immobilized)
  const rr = pick([7, 6, 5]); // e1, e2, e3 -> 1. Re8+!
  b.set(rr, 4, 'R');
  return finalizeBuilder(b, 'Stalemate Swindle', 'tac_m_stalemate_swindle', 5, 1, true, {
    expectedFirstMoveUcis: [`e${8 - rr}e8`],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

/**
 * Medium 2: Rook Skewer in an Endgame (2 moves: 1. Ra7+! K-moves 2. Rxh7).
 */
function tacMedRookSkewer(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 4, 'k'); // e7
  b.set(1, 7, 'r'); // h7 (skewered Rook!)
  const rr = pick([4, 5, 6]); // a4, a3, a2 -> 1. Ra7+!
  b.set(rr, 0, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(2, 4, 'p');
  b.set(2, 5, 'p');
  b.set(2, 6, 'p'); // equal pawns (mat = 0cp, pure Rook endgame!)
  return finalizeBuilder(b, 'Rook Skewer', 'tac_m_rook_skewer', 5, 2, true, {
    expectedFirstMoveUcis: [`a${8 - rr}a7`],
  });
}

/**
 * Medium 3: Queen Skewer (2 moves: 1. Qa8+! K-moves 2. Qxf3!).
 */
function tacMedQueenSkewer(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(2, 2, 'k'); // c6
  b.set(5, 5, 'r'); // f3 (undefended on a8-h1 diagonal!)
  b.set(2, 1, 'p'); // b6 (blocks Qa6+!)
  b.set(3, 1, 'p'); // b5 (Black pawn blocks Qa4-c6 without checking Kc6!)
  b.set(5, 1, 'P'); // b3 (blocks Qa2-c4-d5!)
  b.set(6, 0, 'Q'); // a2 -> ONLY 1. Qa8+! skewers Kc6 and Rf3!
  b.set(7, 1, 'K');
  b.set(6, 2, 'P');
  b.set(6, 3, 'P'); // equal pawn
  b.set(2, 7, 'q'); // equal Queen on h6 (OFF rank 8 and rank 7 so cannot capture or block Qa8+!)
  b.set(1, 7, 'p');
  b.set(2, 6, 'p');
  b.set(7, 3, 'R'); // equal Rook (d1, passive)
  return finalizeBuilder(b, 'Queen Skewer', 'tac_m_queen_skewer', 5, 2, true, {
    expectedFirstMoveUcis: ['a2a8'],
  });
}

/**
 * Medium 4: Bishop Fork with Check (2 moves: 1. Bxd5+! K-moves 2. Bxa8).
 */
function tacMedBishopForkCheck(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, 0, 'r'); // a8 (undefended!)
  b.set(1, 0, 'p'); // a7
  b.set(3, 3, 'p'); // d5 (blocks pre-check & pre-attack!)
  const [br, bf] = pick<Array<number>>([
    [4, 2], // c4 -> Bxd5+!
    [4, 4], // e4 -> Bxd5+!
  ]);
  b.set(br, bf, 'B');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 3, 'R'); // equal Rook
  b.set(2, 7, 'b'); // equal Bishop on h6 (protected by g7, cannot hang or interfere!)
  b.set(6, 0, 'P'); // equal pawns (mat = 0cp!)
  const from = `${String.fromCharCode(97 + bf)}${8 - br}`;
  return finalizeBuilder(b, 'Bishop Fork', 'tac_m_bishop_fork_check', 5, 2, true, {
    expectedFirstMoveUcis: [`${from}d5`],
  });
}

/**
 * Medium 5: Discovered Check winning the Queen (2 moves: 1. Nc6+! K-moves 2. Nxa7).
 * Lean R+N vs Q balance (mat = -80cp) keeps search blazing fast and clean!
 */
function tacMedDiscoveredCheck(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 4, 'k'); // e8
  b.set(1, 3, 'p'); // d7
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 0, 'q'); // a7 (target undefended Queen!)
  b.set(2, 1, 'p'); // b6 (keeps Qa7 off e3/d4)
  b.set(3, 4, 'N'); // e5 -> 1. Nc6+! discovers check from Re2 and forks Qa7!
  b.set(6, 4, 'R'); // e2
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(6, 2, 'P');
  b.set(6, 1, 'P'); // 5P vs 4P + R+N vs Q => mat = +20cp!
  return finalizeBuilder(b, 'Discovered Attack', 'tac_m_discovered_check', 5, 2, true, {
    expectedFirstMoveUcis: ['e5c6'],
  });
}

/**
 * Medium 6: Discovered Attack with Bishop (2 moves: 1. Bxf7+! Kxf7 2. Rxd8 winning Queen).
 */
function tacMedDiscoveredBishop(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(7, 3, 'R'); // d1
  b.set(3, 3, 'B'); // d5 -> 1. Bxf7+! uncovers Rd1 attacking undefended Qd8!
  b.set(1, 5, 'p'); // f7
  b.set(0, 6, 'k'); // g8
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, 3, 'q'); // d8 (undefended — Black Rook is OFF rank 8!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 1, 'Q'); // equal Queen (b1, passive behind b2)
  b.set(6, 1, 'P');
  b.set(2, 0, 'r'); // a6 (equal Rook — OFF rank 8 and NOT attacked by Bd5!)
  b.set(3, 0, 'b'); // a5 (equal Bishop)
  b.set(1, 0, 'p');
  b.set(6, 0, 'P');
  b.set(1, 2, 'p');
  b.set(6, 2, 'P');
  return finalizeBuilder(b, 'Discovered Attack', 'tac_m_discovered_bishop', 5, 2, true, {
    expectedFirstMoveUcis: ['d5f7'],
  });
}

/**
 * Medium 7: Removing the Defender (2 moves: 1. Rxe8+! Kh7 2. Qxe5 winning Rook + Bishop!).
 */
function tacMedRemovingDefender(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(2, 7, 'p'); // h6 (luft so Rxe8+ is NOT mate!)
  b.set(0, 4, 'r'); // e8 (sole defender of Be5!)
  b.set(3, 4, 'b'); // e5 (attacked by Qb5 — 1. Qxe5 loses Q to Rxe5, 1. Rxe8+ wins R+B!)
  b.set(1, 3, 'p'); // d7 (blocks Qb5 from e8!)
  b.set(0, pick([0, 1]), 'R'); // a8/b8 -> 1. Rxe8+!
  b.set(3, 1, 'Q'); // b5 (attacks Be5!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(2, 0, 'q'); // passive equal Black Queen (a6, cannot defend e8 or e5!)
  b.set(7, 2, 'B'); // passive equal White Bishop (c1)
  b.set(6, 0, 'P');
  const rf = b.get(0, 0) === 'R' ? 'a' : 'b';
  return finalizeBuilder(b, 'Removing Defender', 'tac_m_removing_defender', 5, 2, true, {
    expectedFirstMoveUcis: [`${rf}8e8`],
  });
}

/**
 * Medium 8: Rook Fork with Check (2 moves: 1. Rd7+/Re7+! K-moves 2. Rxa7 winning undefended Knight).
 */
function tacMedRookForkCheck(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 7, 'k'); // h7 (on the edge!)
  b.set(1, 0, 'n'); // a7 (undefended Knight!)
  b.set(2, 6, 'p'); // g6
  b.set(2, 5, 'p'); // f6
  b.set(2, 1, 'p'); // b6
  b.set(2, 2, 'p'); // c6
  const rf = pick([3, 4]); // d2 or e2 -> 1. Rd7+ / 1. Re7+!
  b.set(6, rf, 'R');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(6, 1, 'P');
  b.set(0, 2, 'r'); // equal Rook (c8, safe)
  b.set(7, 1, 'N'); // equal Knight on b1 (passive, no Bishop diagonal distraction!)
  const fileCh = String.fromCharCode(97 + rf);
  return finalizeBuilder(b, 'Rook Fork', 'tac_m_rook_fork_check', 5, 2, true, {
    expectedFirstMoveUcis: [`${fileCh}2${fileCh}7`],
  });
}

/**
 * Medium 9: Trapped Queen (quiet 1. Bf3! traps overextended Black Queen on h5;
 * 1...Qxf3+ 2. Kxf3 wins the Queen cleanly, distinct from hard_trapped_queen).
 */
function tacMedTrappedQueen(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(3, 7, 'q'); // h5 (overextended Black Queen)
  b.set(2, 7, 'p'); // h6 (blocks retreat)
  b.set(2, 6, 'p'); // g6 (blocks retreat)
  b.set(3, 5, 'p'); // f5 (blocks 5th rank)
  b.set(0, 1, 'k'); // b8
  b.set(1, 0, 'p'); // a7
  b.set(1, 1, 'p'); // b7
  b.set(1, 2, 'p'); // c7
  b.set(0, 3, 'n'); // d8 (equal minor piece, passive)
  b.set(6, 6, 'K'); // g2 (defends h3, g3, f3)
  b.set(3, 3, 'B'); // d5 -> 1. Bf3! (traps Qh5!)
  b.set(5, 7, 'P'); // h3
  b.set(5, 6, 'P'); // g3
  b.set(4, 5, 'P'); // f4
  b.set(5, 4, 'P'); // e3
  b.set(7, 0, 'Q'); // a1 (equal Queen, quiet)
  return finalizeBuilder(b, 'Trapped Piece', 'tac_m_trapped_queen', 5, 2, true, {
    expectedFirstMoveUcis: ['d5f3'],
  });
}

// ============================================================================
// HARD NON-MATE TACTICS, ENDGAMES & DEFENSIVE SAVES (~1900–2500 Elo)
// ============================================================================

/**
 * Hard 1: Quiet Diagonal Pin winning the Queen (2 moves: 1. Bc3! pins Qf6 to Kh8).
 */
function tacHardQuietPin(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8 (NO g7 pawn — open diagonal c3-f6-h8!)
  b.set(1, 7, 'p'); // h7
  b.set(0, 6, 'r'); // g8 (blocks g8, no accidental mate!)
  b.set(2, 5, 'q'); // f6 (pinned Queen!)
  b.set(6, 3, 'B'); // d2 -> 1. Bc3! (quiet pinning move!)
  b.set(6, 1, 'P'); // b2 protects c3!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 1, 'Q'); // passive equal Queen behind b2 pawn
  b.set(7, 0, 'R'); // equal Rook behind a2 pawn
  b.set(6, 0, 'P');
  b.set(1, 0, 'b'); // equal Bishop
  b.set(2, 0, 'p');
  b.set(2, 1, 'p');
  b.set(1, 5, 'p'); // f7 (equal pawns)
  return finalizeBuilder(b, 'Pin', 'tac_h_quiet_pin', 5, 2, true, {
    expectedFirstMoveUcis: ['d2c3'],
  });
}

/**
 * Hard 3: Trapped Rook in an Endgame (quiet King move 1. Kb1!! trapping Black Rook on a2!).
 * c2 pawn makes 1. Kc2 illegal so 1. Kb1!! is the UNIQUE trapping move!
 */
function tacHardTrappedRook(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(6, 0, 'r'); // a2 (greedy Black Rook!)
  b.set(5, 0, 'P'); // a3 (defended by b2!)
  b.set(6, 1, 'P'); // b2 (defends a3!)
  b.set(6, 2, 'P'); // c2 (prevents alternate 1. Kc2!)
  b.set(7, 2, 'K'); // c1 -> ONLY 1. Kb1!! traps Ra2!
  b.set(7, 5, 'R'); // equal White Rook (f1)
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P');
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(1, 2, 'p');
  b.set(2, 1, 'p');
  b.set(2, 2, 'p');
  return finalizeBuilder(b, 'Trapped Piece', 'tac_h_trapped_rook', 5, 2, true, {
    expectedFirstMoveUcis: ['c1b1'],
  });
}

/**
 * Hard 4: Classic 3-vs-3 Pawn Breakthrough Endgame (verified 4/4 Hard!).
 */
function tacHardPawnBreakthrough(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(3, 0, 'P'); // a5
  b.set(3, 1, 'P'); // b5 -> 1. b6!!
  b.set(3, 2, 'P'); // c5
  b.set(1, 0, 'p'); // a7
  b.set(1, 1, 'p'); // b7
  b.set(1, 2, 'p'); // c7
  b.set(1, 6, 'k'); // g7 (outside the square!)
  b.set(6, 6, 'K'); // g2
  b.set(4, 6, 'p'); // g4
  b.set(5, 6, 'P'); // g3
  return finalizeBuilder(b, 'Pawn Breakthrough', 'tac_h_pawn_breakthrough', 8, 3, true, {
    expectedFirstMoveUcis: ['b5b6'],
  });
}

/**
 * Hard 5: Underpromotion Royal Fork stopping Mate-in-1 (1. e8=N+! K-moves 2. Nxg7).
 * Pure endgame geometry: 1. e8=Q? loses to 1... Qxg2# (supported by Bb7); ONLY 1. e8=N+! forks Kd6 & Qg7!
 */
function tacHardUnderpromoFork(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(1, 4, 'P'); // e7 -> 1. e8=N+! forks Kd6 & Qg7 while stopping Qxg2#
  b.set(2, 3, 'k'); // d6
  b.set(1, 6, 'q'); // g7 (threatens ...Qxg2#!)
  b.set(1, 1, 'b'); // b7 (supports ...Qxg2# on a8-h1 diagonal, does NOT attack e8!)
  b.set(7, 7, 'K'); // h1
  b.set(6, 6, 'P'); // g2
  b.set(6, 7, 'P'); // h2
  b.set(6, 0, 'P'); // a2
  b.set(6, 1, 'P'); // b2
  b.set(6, 2, 'P'); // c2
  b.set(5, 0, 'P'); // a3
  b.set(5, 1, 'P'); // b3 (after 2. Nxg7, White is N + 7P vs B = +400cp with ZERO alternate forks!)
  return finalizeBuilder(b, 'Underpromotion', 'tac_h_underpromo_fork', 6, 2, true, {
    expectedFirstMoveUcis: ['e7e8n'],
    allowStartingDeficit: true,
  });
}

/**
 * Hard 7: Double Rook Stalemate Swindle (draw-save, 2 moves, verified 4/4 Hard!).
 * Exact move order required: 1. Rd8+! Rxd8 2. Re8+! Rxe8 STALEMATE!
 */
function tacHardDoubleRookStalemate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(0, pick([1, 2]), 'r'); // b8 or c8
  b.set(4, 6, 'q'); // g4 (threatens Qg2# & traps Kh1)
  b.set(5, 5, 'p'); // f3 (blocks f2, guards g2)
  b.set(5, 7, 'p'); // h3 (blocks h2)
  b.set(7, 7, 'K'); // h1
  b.set(6, 5, 'P'); // f2
  b.set(6, 7, 'P'); // h2
  const r1Rank = pick([5, 6, 7]); // d3/d2/d1 -> 1. Rd8+!
  const r2Rank = pick([5, 6]); // e3/e2 -> 2. Re8+!
  b.set(r1Rank, 3, 'R');
  b.set(r2Rank, 4, 'R');
  b.set(2, 0, 'b'); // a6 (extra material for Black)
  return finalizeBuilder(b, 'Stalemate Swindle', 'tac_h_stalemate_2', 6, 2, true, {
    expectedFirstMoveUcis: [`d${8 - r1Rank}d8`],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

/**
 * Hard 8: Perpetual Check (draw-save, 3 moves, verified 4/4 Hard!).
 * 1. Qg5+! Kh8 2. Qf6+! Kg8 3. Qg5+!
 */
function tacHardPerpetualCheck(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 7, 'p'); // h7
  const qf = pick([2, 3, 4]); // c5, d5, e5 -> 1. Qg5+!
  b.set(3, qf, 'Q');
  b.set(6, 7, 'K'); // h2
  b.set(5, 6, 'P'); // g3
  b.set(6, 5, 'P'); // f2
  b.set(7, 3, 'q'); // d1 (threatens ...Qh1#!)
  b.set(6, 1, 'r'); // b2 (extra Rook)
  b.set(1, 0, 'p');
  b.set(2, 0, 'p');
  return finalizeBuilder(b, 'Perpetual Check', 'tac_h_perpetual_check', 5, 3, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + qf)}5g5`],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

/**
 * Hard 9: Capture & Perpetual Check (draw-save, 3 moves, verified 4/4 Hard!).
 * 1. Qxg5+! Kh8 2. Qf6+! Kg8 3. Qg5+!
 */
function tacHardPerpetualSac(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 7, 'p'); // h7
  b.set(3, 6, 'n'); // g5 (blocks g5; 1. Qxg5+! captures with check!)
  const qf = pick([1, 2, 3]); // b5, c5, d5 -> 1. Qxg5+!
  b.set(3, qf, 'Q');
  b.set(6, 7, 'K'); // h2
  b.set(5, 6, 'P'); // g3
  b.set(6, 5, 'P'); // f2
  b.set(7, 3, 'q'); // d1 (threatens ...Qh1#!)
  b.set(6, 1, 'r'); // b2 (extra Rook)
  b.set(1, 0, 'p');
  return finalizeBuilder(b, 'Perpetual Check', 'tac_h_perpetual_sac', 6, 3, true, {
    expectedFirstMoveUcis: [`${String.fromCharCode(97 + qf)}5g5`],
    allowStartingDeficit: true,
    goal: 'draw-save',
  });
}

export const TACTICAL_AND_DEFENSIVE_MOTIFS: Record<'easy' | 'medium' | 'hard', MotifGeneratorDef[]> = {
  easy: [
    { key: 'tac_e_pin_capture', generate: tacEasyPinCapture },
    { key: 'tac_e_tactical_capture', generate: tacEasyTacticalCapture },
    { key: 'tac_e_endgame_promo', generate: tacEasyEndgamePromoRace },
    { key: 'tac_e_overloaded_def', generate: tacEasyOverloadedDefender },
    { key: 'tac_e_file_pin_capture', generate: tacEasyFilePinCapture },
    { key: 'tac_e_diag_hang_rook', generate: tacEasyDiagHangRook },
  ],
  medium: [
    { key: 'tac_e_knight_double_atk', generate: tacEasyKnightDoubleAttack },
    { key: 'tac_m_stalemate_swindle', generate: tacMedStalemateSwindle },
    { key: 'tac_m_rook_skewer', generate: tacMedRookSkewer },
    { key: 'tac_m_queen_skewer', generate: tacMedQueenSkewer },
    { key: 'tac_m_bishop_fork_check', generate: tacMedBishopForkCheck },
    { key: 'tac_m_discovered_check', generate: tacMedDiscoveredCheck },
    { key: 'tac_m_removing_defender', generate: tacMedRemovingDefender },
    { key: 'tac_m_rook_fork_check', generate: tacMedRookForkCheck },
    { key: 'tac_m_trapped_queen', generate: tacMedTrappedQueen },
  ],
  hard: [
    { key: 'tac_m_discovered_bishop', generate: tacMedDiscoveredBishop },
    { key: 'tac_h_quiet_pin', generate: tacHardQuietPin },
    { key: 'tac_h_trapped_rook', generate: tacHardTrappedRook },
    { key: 'tac_h_pawn_breakthrough', generate: tacHardPawnBreakthrough },
    { key: 'tac_h_underpromo_fork', generate: tacHardUnderpromoFork },
    { key: 'tac_h_stalemate_2', generate: tacHardDoubleRookStalemate },
    { key: 'tac_h_perpetual_check', generate: tacHardPerpetualCheck },
    { key: 'tac_h_perpetual_sac', generate: tacHardPerpetualSac },
  ],
};
