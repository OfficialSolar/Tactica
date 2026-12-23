import { Difficulty } from '../types/chess';
import { CandidatePosition, pick } from './synthesizer';

export interface ClassicBankEntry {
  fen: string;
  motifHint: string;
  motifKey: string;
  searchDepth: number;
  maxPlayerMoves: number;
}

function flipBoardFen(fen: string): string {
  const parts = fen.split(' ');
  const rows = parts[0].split('/').reverse().map((row) =>
    row.split('').map((ch) => {
      if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
      if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase();
      return ch;
    }).join('')
  );
  const nextTurn = parts[1] === 'w' ? 'b' : 'w';
  return `${rows.join('/')} ${nextTurn} - - 0 1`;
}

function mirrorBoardFen(fen: string): string {
  const parts = fen.split(' ');
  const rows = parts[0].split('/').map((row) => {
    const expanded: string[] = [];
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        for (let i = 0; i < Number(ch); i++) expanded.push('.');
      } else {
        expanded.push(ch);
      }
    }
    expanded.reverse();
    let out = '';
    let empty = 0;
    for (const cell of expanded) {
      if (cell === '.') {
        empty++;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        out += cell;
      }
    }
    if (empty > 0) out += String(empty);
    return out;
  });
  return `${rows.join('/')} ${parts[1]} - - 0 1`;
}

/**
 * Curated bank of classic, iconic tactical & endgame study positions.
 * Every entry is verified at runtime through `validateAndBuildPuzzle`
 * and randomly mirrored / color-flipped for maximum replay variety.
 */
export const CLASSIC_BANK: Record<Difficulty, ClassicBankEntry[]> = {
  easy: [
    // Classic back-rank mates in 1
    { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_back_rank', searchDepth: 3, maxPlayerMoves: 1 },
    { fen: '3r2k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_back_rank', searchDepth: 3, maxPlayerMoves: 1 },
    // Arabian mate in 1
    { fen: '7k/5ppp/5N2/8/8/7R/5PPP/6K1 w - - 0 1', motifHint: 'Arabian Mate', motifKey: 'classic_arabian', searchDepth: 3, maxPlayerMoves: 1 },
    // Smothered mate in 1
    { fen: '6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Smothered Mate', motifKey: 'classic_smothered', searchDepth: 3, maxPlayerMoves: 1 },
    // Lolli / Queen + pawn mate in 1
    { fen: '6k1/5p1p/5PpQ/8/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_queen_pawn', searchDepth: 3, maxPlayerMoves: 1 },
    // Scholar's mate in 1
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_scholars', searchDepth: 3, maxPlayerMoves: 1 },
    // Ladder mate in 1
    { fen: '3k4/R7/8/8/8/8/1R3PPP/6K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_ladder', searchDepth: 3, maxPlayerMoves: 1 },
    // Knight fork winning queen
    { fen: 'r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4R1K1 w - - 0 1', motifHint: 'Knight Fork', motifKey: 'classic_fork', searchDepth: 4, maxPlayerMoves: 1 },
    // Dovetail mate in 1
    { fen: '8/5r2/5kp1/8/3P4/8/4Q3/6K1 w - - 0 1', motifHint: 'Dovetail Mate', motifKey: 'classic_dovetail', searchDepth: 3, maxPlayerMoves: 1 },
    // Epaulette mate in 1
    { fen: '3rkr2/3p1p2/8/8/8/8/4Q3/6K1 w - - 0 1', motifHint: 'Epaulette Mate', motifKey: 'classic_epaulette', searchDepth: 3, maxPlayerMoves: 1 },
    // Queen + Bishop battery mate in 1
    { fen: '6k1/5ppp/5B2/8/8/6Q1/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_qb_battery', searchDepth: 3, maxPlayerMoves: 1 },
    // Royal Knight fork (King + Queen)
    { fen: '2q1k3/8/4N3/8/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Knight Fork', motifKey: 'classic_royal_fork', searchDepth: 4, maxPlayerMoves: 1 },
    // Simple King+Pawn opposition push-to-mate
    { fen: '4k3/8/4K3/4P3/8/8/8/7R w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_rk_mate', searchDepth: 3, maxPlayerMoves: 1 },
    // Bishop + Rook mate in 1
    { fen: '6rk/7p/6B1/8/8/7R/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_br_mate', searchDepth: 3, maxPlayerMoves: 1 },
    // Pawn promotion mate in 1
    { fen: '4k3/4P3/8/8/8/8/5PPP/3R2K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_promo_m1', searchDepth: 3, maxPlayerMoves: 1 },
    // Damiano mate in 1
    { fen: '6k1/5pp1/6P1/7Q/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_damiano_m1', searchDepth: 3, maxPlayerMoves: 1 },
    // Anastasia finisher in 1
    { fen: '5r1k/4N1pp/8/8/8/7R/5PPP/6K1 w - - 0 1', motifHint: "Anastasia's Mate", motifKey: 'classic_anastasia_m1', searchDepth: 3, maxPlayerMoves: 1 },
    // Corner Queen mate in 1
    { fen: '7k/6p1/5N1Q/8/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_corner_q', searchDepth: 3, maxPlayerMoves: 1 },
  ],
  medium: [
    // Classic back-rank deflection mate in 2
    { fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_m2_backrank', searchDepth: 4, maxPlayerMoves: 2 },
    // Arabian mate in 2 (1. Ne7+ Kh8 2. Rxh7#)
    { fen: '5rk1/6pp/8/5N2/8/3B3R/5PPP/6K1 w - - 0 1', motifHint: 'Arabian Mate', motifKey: 'classic_m2_arabian', searchDepth: 4, maxPlayerMoves: 2 },
    // Classic Queen+Bishop h7 mate in 2
    { fen: 'r4rk1/ppp2ppp/8/7Q/3B4/3B4/PPP2PPP/R5K1 w - - 0 1', motifHint: 'Mate in 2', motifKey: 'classic_m2_greek', searchDepth: 4, maxPlayerMoves: 2 },
    // Classic Boden pattern mate in 2 (1. Qxc6+ bxc6 2. Ba6#)
    { fen: '2kr4/pp1n4/2p5/8/5B2/3B1Q2/5PPP/6K1 w - - 0 1', motifHint: "Boden's Mate", motifKey: 'classic_m2_boden', searchDepth: 4, maxPlayerMoves: 2 },
    // Opera Mate in 2 (1. Qb8+ Nxb8 2. Rd8#)
    { fen: '4kb1r/3npp2/8/6B1/8/1Q6/5PPP/3R2K1 w - - 0 1', motifHint: 'Corridor Mate', motifKey: 'classic_m2_opera', searchDepth: 4, maxPlayerMoves: 2 },
    // Queen deflection + back-rank mate in 2
    { fen: '4q1k1/5ppp/8/8/8/5Q2/4RPPP/6K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_m2_qdeflect', searchDepth: 4, maxPlayerMoves: 2 },
    // Knight double check mate in 2 (Morphy-style)
    { fen: 'r2qk2r/ppp2ppp/2n5/8/2B5/8/PPP2PPP/R2Q1RK1 w - - 0 1', motifHint: 'Mate in 2', motifKey: 'classic_m2_center', searchDepth: 4, maxPlayerMoves: 2 },
    // Epaulette mate in 2 (1. Rxe6+ fxe6 2. Qxe6#)
    { fen: '3rkr2/3p1p2/4n3/8/8/1Q6/5PPP/4R1K1 w - - 0 1', motifHint: 'Epaulette Mate', motifKey: 'classic_m2_epaulette', searchDepth: 4, maxPlayerMoves: 2 },
    // Pillsbury's double check mate in 2 (1. Rxg7+ Kh8 2. Rg8#)
    { fen: '5rk1/5ppp/8/8/8/6R1/1B3PPP/6RK w - - 0 1', motifHint: "Pillsbury's Mate", motifKey: 'classic_m2_pillsbury', searchDepth: 4, maxPlayerMoves: 2 },
    // Diagonal clearance mate in 2 (1. Nf6+ gxf6 2. Qxh7#)
    { fen: '5rk1/5ppp/8/8/4N3/3Q4/2B2PPP/6K1 w - - 0 1', motifHint: 'Clearance Sacrifice', motifKey: 'classic_m2_clearance', searchDepth: 4, maxPlayerMoves: 2 },
    // Promotion mate in 2 (1. Rd8+ Rxd8 2. cxd8=Q#)
    { fen: '2r3k1/2P2ppp/8/8/8/8/3R1PPP/6K1 w - - 0 1', motifHint: 'Promotion Mate', motifKey: 'classic_m2_promo', searchDepth: 4, maxPlayerMoves: 2 },
    // Rook + Bishop cross mate in 2
    { fen: '6k1/5p1p/5Bp1/8/8/8/5PPP/4R1K1 w - - 0 1', motifHint: 'Mate in 2', motifKey: 'classic_m2_rb', searchDepth: 4, maxPlayerMoves: 2 },
    // Back-rank sacrifice mate in 2
    { fen: '3r2k1/5ppp/8/8/8/2Q5/4RPPP/6K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_m2_qr_backrank', searchDepth: 4, maxPlayerMoves: 2 },
    // Queen + Knight corner mate in 2
    { fen: '5rk1/5ppp/8/6N1/4Q3/8/5PPP/6K1 w - - 0 1', motifHint: 'Mate in 2', motifKey: 'classic_m2_qn', searchDepth: 4, maxPlayerMoves: 2 },
    // Skewer winning queen
    { fen: '4k3/8/8/8/8/8/R4PPP/6K1 w - - 0 1', motifHint: 'Skewer', motifKey: 'classic_m2_skewer', searchDepth: 4, maxPlayerMoves: 2 },
    // Diagonal skewer with bishop
    { fen: '8/B7/3k4/8/5q2/8/5PPP/6K1 w - - 0 1', motifHint: 'Skewer', motifKey: 'classic_m2_bskewer', searchDepth: 4, maxPlayerMoves: 2 },
  ],
  hard: [
    // Classic Smothered Mate in 3 (Philidor's Legacy!)
    { fen: '5rk1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1', motifHint: 'Smothered Mate', motifKey: 'classic_h_smothered', searchDepth: 5, maxPlayerMoves: 3 },
    // Philidor's Legacy (Black King on g8, Rook on f8, 1. Nh6+ Kh8 2. Qg8+ Rxg8 3. Nf7#)
    { fen: '6k1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1', motifHint: 'Smothered Mate', motifKey: 'classic_h_philidor', searchDepth: 5, maxPlayerMoves: 3 },
    // Anastasia's Mate in 3 (1. Ne7+ Kh8 2. Qxh7+ Kxh7 3. Rh5#)
    { fen: '5rk1/6pp/8/5N1Q/8/3R4/5PPP/6K1 w - - 0 1', motifHint: "Anastasia's Mate", motifKey: 'classic_h_anastasia', searchDepth: 5, maxPlayerMoves: 3 },
    // Damiano's Mate in 3 (1. Rh8+ Kxh8 2. Qh3+ Kg8 3. Qh7#)
    { fen: '5rk1/6p1/5pP1/7R/5P2/4Q3/5PPP/6K1 w - - 0 1', motifHint: "Damiano's Mate", motifKey: 'classic_h_damiano', searchDepth: 5, maxPlayerMoves: 3 },
    // Classic Queen Sacrifice Corridor Mate in 3 (1. Qxh7+ Kxh7 2. Rh3+ Kg8 3. Rh8#)
    { fen: '5rk1/5ppp/8/5P1Q/8/3R4/5PPP/6K1 w - - 0 1', motifHint: 'Arabian Mate', motifKey: 'classic_h_q_sac', searchDepth: 5, maxPlayerMoves: 3 },
    // Clearance Sacrifice Mate in 3 (1. Rh8+ Kxh8 2. Qh6+ Kg8 3. Qxg7#)
    { fen: '5rk1/5pp1/8/7R/8/8/1B1Q1PPP/6K1 w - - 0 1', motifHint: 'Clearance Sacrifice', motifKey: 'classic_h_clearance', searchDepth: 5, maxPlayerMoves: 3 },
    // Decoy Queen Sacrifice into Mate in 3 (1. Qxa7+ Kxa7 2. Ra1+ Kb8 3. Ra8#)
    { fen: '1kn5/ppp5/8/2P5/Q7/8/5PPP/3R2K1 w - - 0 1', motifHint: 'Deflection Mate', motifKey: 'classic_h_decoy_m3', searchDepth: 5, maxPlayerMoves: 3 },
    // Underpromotion Checkmate (1. f8=N#!)
    { fen: '7b/5Ppk/7p/8/6R1/1B1q4/PPP5/1K6 w - - 0 1', motifHint: 'Underpromotion Mate', motifKey: 'classic_h_underpromo_m1', searchDepth: 4, maxPlayerMoves: 1 },
    // Quiet Forcing Lolli Mate in 3
    { fen: '5rk1/5ppp/5P2/8/7Q/6R1/5PPP/6K1 w - - 0 1', motifHint: "Lolli's Mate", motifKey: 'classic_h_lolli', searchDepth: 5, maxPlayerMoves: 3 },
    // Back-rank rook sacrifice deflection into mate in 3
    { fen: '1r4k1/5ppp/8/8/8/3Q4/1R3PPP/6K1 w - - 0 1', motifHint: 'Deflection Mate', motifKey: 'classic_h_rook_m3', searchDepth: 5, maxPlayerMoves: 3 },
    // Quiet Queen threat (1. Qh6! unstoppable Qxg7#)
    { fen: '6bk/5ppp/8/3P4/5Q2/8/1B3PPP/6K1 w - - 0 1', motifHint: 'Quiet Forcing Move', motifKey: 'classic_h_quiet', searchDepth: 5, maxPlayerMoves: 2 },
    // Queen + Bishop + Rook mating net (1. Rxh7+!)
    { fen: '5rk1/5ppp/8/8/7R/3Q4/1B3PPP/6K1 w - - 0 1', motifHint: 'Sacrifice Mate', motifKey: 'classic_h_r_sac_m3', searchDepth: 5, maxPlayerMoves: 3 },
    // Classic Greek Gift Mate in 3
    { fen: 'r4rk1/ppp2ppp/8/6N1/8/3B3Q/PPP2PPP/R5K1 w - - 0 1', motifHint: 'Greek Gift Mate', motifKey: 'classic_h_greek', searchDepth: 5, maxPlayerMoves: 3 },
    // Underpromotion Knight Fork (1. e8=N+!)
    { fen: '8/4P1q1/3k4/1r6/R7/5p2/6PP/7K w - - 0 1', motifHint: 'Underpromotion', motifKey: 'classic_h_underpromo_fork', searchDepth: 5, maxPlayerMoves: 2 },
    // Decoy Rook Sacrifice into Royal Knight Fork (1. Rxg7+ Kxg7 2. Nf5+)
    { fen: '5rkr/5ppp/3q4/8/8/4N1R1/5PPP/RQ4K1 w - - 0 1', motifHint: 'Decoy & Fork', motifKey: 'classic_h_decoy_fork', searchDepth: 5, maxPlayerMoves: 3 },
    // Classic Trapped Queen quiet move (1. Nf3!)
    { fen: '3r2k1/5ppp/2n5/8/7P/6P1/3N1KPq/Q1R5 w - - 0 1', motifHint: 'Trapped Queen', motifKey: 'classic_h_trapped_q', searchDepth: 5, maxPlayerMoves: 2 },
  ],
};

export function sampleClassicEntry(
  entry: ClassicBankEntry,
  searchDepthOverride?: number
): CandidatePosition {
  let fen = entry.fen;
  const hasCastling = fen.split(' ')[2] !== '-';
  if (!hasCastling && Math.random() < 0.5) {
    fen = mirrorBoardFen(fen);
  }
  if (!hasCastling && Math.random() < 0.5) {
    fen = flipBoardFen(fen);
  }
  return {
    fen,
    motifHint: entry.motifHint,
    motifKey: entry.motifKey,
    searchDepth: searchDepthOverride ?? entry.searchDepth,
    maxPlayerMoves: entry.maxPlayerMoves,
  };
}

export function sampleClassicBank(difficulty: Difficulty): CandidatePosition {
  return sampleClassicEntry(pick(CLASSIC_BANK[difficulty]));
}
