import { Difficulty, PuzzleGoal } from '../types/chess';
import { CandidatePosition, pick } from './synthesizer';

export interface ClassicBankVariant {
  fen: string;
  expectedFirstMoveUcis?: string[];
}

export interface ClassicBankEntry {
  fen: string;
  motifHint: string;
  motifKey: string;
  searchDepth: number;
  maxPlayerMoves: number;
  expectedFirstMoveUcis?: string[];
  allowStartingDeficit?: boolean;
  goal?: PuzzleGoal;
  variants?: ClassicBankVariant[];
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

function transformUci(uci: string, mirrored: boolean, flipped: boolean): string {
  const f1 = uci.charCodeAt(0) - 97;
  const r1 = 8 - parseInt(uci[1], 10);
  const f2 = uci.charCodeAt(2) - 97;
  const r2 = 8 - parseInt(uci[3], 10);
  const promo = uci.length > 4 ? uci.slice(4) : '';
  const nf1 = mirrored ? 7 - f1 : f1;
  const nf2 = mirrored ? 7 - f2 : f2;
  const nr1 = flipped ? 7 - r1 : r1;
  const nr2 = flipped ? 7 - r2 : r2;
  return (
    String.fromCharCode(97 + nf1) +
    String(8 - nr1) +
    String.fromCharCode(97 + nf2) +
    String(8 - nr2) +
    promo
  );
}

/**
 * Curated, material-balanced bank of iconic tactical & mating patterns.
 * Every position maintains starting material within [-200, +200] cp (unless
 * explicitly marked sacrificial) and includes king luft against accidental counter-mates.
 * Entries are randomly mirrored horizontally and color-flipped for maximum replay variety.
 */
export const CLASSIC_BANK: Record<Difficulty, ClassicBankEntry[]> = {
  easy: [
    // Back-rank mate in 1 (Ra8# / Re8# with balanced Black rook on far flank)
    { fen: '6k1/5ppp/8/8/8/p6P/r4PP1/R5K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_back_rank', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['a1a8'] },
    // Arabian mate in 1 (Rxh7# with balanced Black rook + knight)
    { fen: 'r5nk/5ppp/5N2/8/8/p6R/5PP1/6K1 w - - 0 1', motifHint: 'Arabian Mate', motifKey: 'classic_arabian', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['h3h7'] },
    // Smothered mate in 1 (Nf7#)
    { fen: '6rk/6pp/7N/8/8/8/5PPP/6K1 w - - 0 1', motifHint: 'Smothered Mate', motifKey: 'classic_smothered', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['h6f7'] },
    // Scholar's mate in 1 (Qxf7#)
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_scholars', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['h5f7'] },
    // Lolli / Queen + pawn mate in 1 (Qg7#)
    { fen: 'q5k1/5p1p/5PpQ/8/8/7P/5PP1/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_queen_pawn', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['h6g7'] },
    // Ladder mate in 1 (Ra8#)
    { fen: '3k4/R7/q7/8/8/r6P/1R3PP1/6K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_ladder', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['b2b8'] },
    // Queen + Bishop battery mate in 1 (Qxg7#)
    { fen: 'q5k1/5ppp/5B2/8/8/1b4QP/5PP1/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_qb_battery', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['g3g7'] },
    // Damiano mate in 1 (Qh7#)
    { fen: 'q5k1/5pp1/6P1/7Q/8/7P/5PP1/6K1 w - - 0 1', motifHint: 'Mate in 1', motifKey: 'classic_damiano_m1', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['h5h7'] },
    // Pawn promotion mate in 1 (e8=Q# with balanced Black rook + queen)
    { fen: '4k3/4P3/8/8/8/r6P/q4PP1/3R2K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_promo_m1', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['e7e8q'], allowStartingDeficit: true },
    // Fool's Mate opening trap (1...Qh4#)
    { fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', motifHint: 'Opening Trap', motifKey: 'classic_fools_setup', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['d8h4'] },
    // Traxler / Italian opening blunder (1. Nxd8)
    { fen: 'r1bqk2r/pppp1Npp/2n2n2/2b1p3/4P3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 5', motifHint: 'Opening Trap', motifKey: 'classic_m_traxler_hit', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['f7d8'], allowStartingDeficit: true },
  ],
  medium: [
    // Back-rank deflection mate in 2 (1. Re8+ Rxe8 2. Rxe8#)
    { fen: '2r3k1/5ppp/8/8/r7/7P/4RPP1/4R1K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_m2_backrank', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['e2e8'] },
    // Arabian mate in 2 (1. Ne7+ Kh8 2. Rxh7#)
    { fen: 'r4rk1/6pp/1n6/5N2/8/1b1B3R/5PPP/6K1 w - - 0 1', motifHint: 'Arabian Mate', motifKey: 'classic_m2_arabian', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['f5e7'] },
    // Boden pattern mate in 2 (1. Qxc6+ bxc6 2. Ba6#)
    { fen: '2kr4/pp1n4/2p5/8/5B2/3B1Q2/5PPP/6K1 w - - 0 1', motifHint: "Boden's Mate", motifKey: 'classic_m2_boden', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['f3c6'], allowStartingDeficit: true },
    // Opera Mate in 2 (1. Qb8+ Nxb8 2. Rd8#)
    { fen: '4kb1r/3npp2/q7/6B1/8/1Q6/5PPP/3R2K1 w - - 0 1', motifHint: 'Corridor Mate', motifKey: 'classic_m2_opera', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['b3b8'], allowStartingDeficit: true },
    // Queen deflection + back-rank mate in 2 (1. Re8+ Rxe8 2. Qxe8#)
    { fen: '4q1k1/5ppp/8/8/r7/5Q1P/4RPP1/6K1 w - - 0 1', motifHint: 'Back-Rank Mate', motifKey: 'classic_m2_qdeflect', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['e2e8'] },
    // Pillsbury double check mate in 2 (1. Rxg7+ Kh8 2. Rg8#)
    { fen: 'r4rk1/1b3ppp/8/8/8/6R1/1B3PPP/6RK w - - 0 1', motifHint: "Pillsbury's Mate", motifKey: 'classic_m2_pillsbury', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['g3g7'] },
    // Diagonal clearance mate in 2 (1. Nf6+ gxf6 2. Qxh7#)
    { fen: 'r4rk1/5ppp/1n6/8/4N3/q2Q4/2B2PPP/6K1 w - - 0 1', motifHint: 'Clearance Sacrifice', motifKey: 'classic_m2_clearance', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['e4f6'], allowStartingDeficit: true },
    // Promotion deflection mate in 2 (1. Rd8+ Rxd8 2. cxd8=Q#)
    { fen: '2r3k1/2P2ppp/8/8/r7/7P/3R1PP1/6K1 w - - 0 1', motifHint: 'Promotion Mate', motifKey: 'classic_m2_promo', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['d2d8'], allowStartingDeficit: true },
    // Queen + Knight corner mate in 2 (1. Qh7+ Kf8 2. Qh8#)
    { fen: 'q4rk1/5ppp/1n6/6N1/4Q3/7P/5PP1/6K1 w - - 0 1', motifHint: 'Mate in 2', motifKey: 'classic_m2_qn', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['e4h7'], allowStartingDeficit: true },
    // Legal's Trap opening trap (1. Bxf7+ Ke7 2. Nd5#)
    {
      fen: 'rn1qkbnr/ppp2ppp/3p4/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R w KQkq - 0 5',
      motifHint: 'Opening Trap',
      motifKey: 'classic_m_legals_trap',
      searchDepth: 6,
      maxPlayerMoves: 2,
      expectedFirstMoveUcis: ['c4f7'],
      allowStartingDeficit: true,
      variants: [
        { fen: 'rn1qkbnr/ppp2ppp/3p4/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 5', expectedFirstMoveUcis: ['c4f7'] },
      ],
    },
    // Legal's Trap post-Bxd1 exact mate in 2
    { fen: 'rn1qkbnr/ppp2ppp/3p4/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 5', motifHint: 'Opening Trap', motifKey: 'classic_m_legals_m2', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['c4f7'], allowStartingDeficit: true },
  ],
  hard: [
    // Classic Smothered Mate in 3 (Philidor's Legacy: 1. Nh6+ Kh8 2. Qg8+ Rxg8 3. Nf7#)
    { fen: 'q4rk1/1n3Npp/8/8/2Q5/7P/5PP1/6K1 w - - 0 1', motifHint: 'Smothered Mate', motifKey: 'classic_h_smothered', searchDepth: 6, maxPlayerMoves: 3, expectedFirstMoveUcis: ['f7h6'], allowStartingDeficit: true },
    // Clearance Sacrifice Mate in 3 (1. Rh8+ Kxh8 2. Qh6+ Kg8 3. Qxg7#)
    { fen: 'q4rk1/5pp1/1b6/7R/8/r6P/1B1Q1PP1/6K1 w - - 0 1', motifHint: 'Clearance Sacrifice', motifKey: 'classic_h_clearance', searchDepth: 6, maxPlayerMoves: 3, expectedFirstMoveUcis: ['h5h8'], allowStartingDeficit: true },
    // Underpromotion Checkmate (1. f8=N#!)
    { fen: '7b/5Ppk/7p/8/6R1/1B1q4/PPP5/1K6 w - - 0 1', motifHint: 'Underpromotion Mate', motifKey: 'classic_h_underpromo_m1', searchDepth: 4, maxPlayerMoves: 1, expectedFirstMoveUcis: ['f7f8n'], allowStartingDeficit: true },
    // Back-rank rook sacrifice deflection into mate in 3 (1. Rb8 Qxb8/Rxb8)
    { fen: '1r4k1/5ppp/q7/8/8/3Q3P/1R3PP1/6K1 w - - 0 1', motifHint: 'Deflection Mate', motifKey: 'classic_h_rook_m3', searchDepth: 6, maxPlayerMoves: 3, allowStartingDeficit: true },
    // Quiet Queen threat (1. Qh6! unstoppable Qxg7#)
    { fen: 'q5bk/5ppp/1b6/3P4/5Q2/7P/1B3PP1/6K1 w - - 0 1', motifHint: 'Quiet Forcing Move', motifKey: 'classic_h_quiet', searchDepth: 6, maxPlayerMoves: 2, expectedFirstMoveUcis: ['f4h6'], allowStartingDeficit: true },
    // Classic Smothered Mate variation (Rook on a8 instead of Queen)
    {
      fen: 'r4rk1/5Npp/1n6/8/2Q5/7P/5PP1/6K1 w - - 0 1',
      motifHint: 'Smothered Mate',
      motifKey: 'classic_h_smothered_var',
      searchDepth: 6,
      maxPlayerMoves: 3,
      expectedFirstMoveUcis: ['f7h6'],
      allowStartingDeficit: true,
      variants: [
        { fen: 'q4rk1/1n3Npp/8/8/2Q5/7P/5PP1/6K1 w - - 0 1', expectedFirstMoveUcis: ['f7h6'] },
      ],
    },
    // Classic Underpromotion Study (alternate Queen placement)
    {
      fen: '7b/5Ppk/7p/8/6R1/1B1q4/PPP5/1K6 w - - 0 1',
      motifHint: 'Underpromotion Mate',
      motifKey: 'classic_h_underpromo_var',
      searchDepth: 5,
      maxPlayerMoves: 1,
      expectedFirstMoveUcis: ['f7f8n'],
      allowStartingDeficit: true,
      variants: [
        { fen: '7b/5Ppk/7p/8/6R1/1B6/PPP1q3/1K6 w - - 0 1', expectedFirstMoveUcis: ['f7f8n'] },
      ],
    },
  ],
};

export function sampleClassicEntry(
  entry: ClassicBankEntry,
  searchDepthOverride?: number
): CandidatePosition {
  const pool: ClassicBankVariant[] = entry.variants?.length
    ? [{ fen: entry.fen, expectedFirstMoveUcis: entry.expectedFirstMoveUcis }, ...entry.variants]
    : [{ fen: entry.fen, expectedFirstMoveUcis: entry.expectedFirstMoveUcis }];
  const chosen = pick(pool);
  let fen = chosen.fen;
  const hasCastling = fen.split(' ')[2] !== '-';
  let mirrored = false;
  let flipped = false;
  if (!hasCastling && Math.random() < 0.5) {
    fen = mirrorBoardFen(fen);
    mirrored = true;
  }
  if (!hasCastling && Math.random() < 0.5) {
    fen = flipBoardFen(fen);
    flipped = true;
  }
  return {
    fen,
    motifHint: entry.motifHint,
    motifKey: entry.motifKey,
    searchDepth: searchDepthOverride ?? entry.searchDepth,
    maxPlayerMoves: entry.maxPlayerMoves,
    expectedFirstMoveUcis: chosen.expectedFirstMoveUcis?.map((u) => transformUci(u, mirrored, flipped)),
    allowStartingDeficit: entry.allowStartingDeficit,
    goal: entry.goal,
  };
}

export function sampleClassicBank(difficulty: Difficulty): CandidatePosition {
  return sampleClassicEntry(pick(CLASSIC_BANK[difficulty]));
}
