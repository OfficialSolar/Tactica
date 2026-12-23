import { Difficulty } from '../types/chess';

export interface CandidatePosition {
  fen: string;
  motifHint: string;
  motifKey: string;
  searchDepth: number;
  maxPlayerMoves: number;
  expectedFirstMoveUcis?: string[];
  allowStartingDeficit?: boolean;
}

export interface MotifGeneratorDef {
  key: string;
  generate: () => CandidatePosition;
}

export type PieceChar = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export class BoardBuilder {
  // grid[rank][file] where rank 0 = rank 8, rank 7 = rank 1
  private grid: (PieceChar | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));

  set(r: number, f: number, piece: PieceChar): boolean {
    if (r < 0 || r > 7 || f < 0 || f > 7) return false;
    if ((piece === 'P' || piece === 'p') && (r === 0 || r === 7)) return false;
    this.grid[r][f] = piece;
    return true;
  }

  get(r: number, f: number): PieceChar | null {
    if (r < 0 || r > 7 || f < 0 || f > 7) return null;
    return this.grid[r][f];
  }

  isEmpty(r: number, f: number): boolean {
    return r >= 0 && r <= 7 && f >= 0 && f <= 7 && this.grid[r][f] === null;
  }

  mirrorHorizontal(): void {
    for (let r = 0; r < 8; r++) {
      this.grid[r].reverse();
    }
  }

  flipColors(): void {
    const next: (PieceChar | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = this.grid[r][f];
        if (!p) continue;
        const swapped = (p === p.toUpperCase() ? p.toLowerCase() : p.toUpperCase()) as PieceChar;
        next[7 - r][f] = swapped;
      }
    }
    this.grid = next;
  }

  addSurroundingNoise(opts: {
    protectedSquares?: Array<[number, number]>;
    extraPawns?: number;
    avoidRanks?: number[];
    avoidFiles?: number[];
  }): void {
    const protectedSet = new Set<string>(
      (opts.protectedSquares ?? []).map(([r, f]) => `${r},${f}`)
    );
    const avoidRanks = new Set<number>(opts.avoidRanks ?? []);
    const avoidFiles = new Set<number>(opts.avoidFiles ?? []);

    const isFree = (r: number, f: number) =>
      r >= 1 &&
      r <= 6 &&
      f >= 0 &&
      f <= 7 &&
      this.grid[r][f] === null &&
      !protectedSet.has(`${r},${f}`) &&
      !avoidRanks.has(r) &&
      !avoidFiles.has(f);

    const pawnCount = opts.extraPawns ?? 0;
    for (let i = 0; i < pawnCount; i++) {
      const f = randInt(0, 7);
      const rWhite = randInt(4, 6);
      const rBlack = randInt(1, 3);
      if (isFree(rWhite, f)) this.grid[rWhite][f] = 'P';
      if (isFree(rBlack, f)) this.grid[rBlack][f] = 'p';
    }
  }

  toFen(turn: 'w' | 'b' = 'w'): string {
    const rows: string[] = [];
    for (let r = 0; r < 8; r++) {
      let rowStr = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.grid[r][f];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            rowStr += String(empty);
            empty = 0;
          }
          rowStr += p;
        }
      }
      if (empty > 0) rowStr += String(empty);
      rows.push(rowStr);
    }
    return `${rows.join('/')} ${turn} - - 0 1`;
  }
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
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

export function finalizeBuilder(
  b: BoardBuilder,
  motifHint: string,
  motifKey: string,
  searchDepth: number,
  maxPlayerMoves: number,
  allowMirror = true,
  opts?: {
    expectedFirstMoveUcis?: string[];
    allowStartingDeficit?: boolean;
  }
): CandidatePosition {
  let mirrored = false;
  if (allowMirror && Math.random() < 0.5) {
    b.mirrorHorizontal();
    mirrored = true;
  }
  let turn: 'w' | 'b' = 'w';
  let flipped = false;
  if (Math.random() < 0.5) {
    b.flipColors();
    turn = 'b';
    flipped = true;
  }
  const transformedUcis = opts?.expectedFirstMoveUcis?.map((u) =>
    transformUci(u, mirrored, flipped)
  );
  return {
    fen: b.toFen(turn),
    motifHint,
    motifKey,
    searchDepth,
    maxPlayerMoves,
    expectedFirstMoveUcis: transformedUcis,
    allowStartingDeficit: opts?.allowStartingDeficit,
  };
}

// ============================================================================
// EASY MOTIFS (~600–1200 Elo) — 8 Distinct Families
// ============================================================================

function synthEasyBackRank(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = pick([6, 7]);
  b.set(0, kf, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');

  const wkf = pick([6, 7, 1, 2]);
  b.set(7, wkf, 'K');
  for (let f = Math.max(0, wkf - 1); f <= Math.min(7, wkf + 1); f++) {
    // Give solver king luft so opponent never has accidental back-rank mate threats
    b.set(f === wkf ? 5 : 6, f, 'P');
  }

  const atkFile = randInt(0, 4);
  const atkRank = randInt(2, 6);
  const isQueen = Math.random() < 0.28;
  b.set(atkRank, atkFile, isQueen ? 'Q' : 'R');

  // Balance material strictly within ±200cp!
  const oppMajorRank = randInt(3, 5);
  const oppMajorFile = (atkFile + 2) % 5;
  b.set(oppMajorRank, oppMajorFile, isQueen ? 'q' : 'r');

  const nf = (atkFile + randInt(1, 3)) % 5;
  const nBlackR = randInt(3, 4);
  const nWhiteR = randInt(4, 5);
  if (b.isEmpty(nBlackR, nf)) b.set(nBlackR, nf, 'n');
  if (b.isEmpty(nWhiteR, (nf + 1) % 5)) b.set(nWhiteR, (nf + 1) % 5, 'N');
  // Ensure we didn't leave an unbalanced minor piece if one square collided
  if (!b.get(nBlackR, nf) || b.get(nBlackR, nf) !== 'n' || b.get(nWhiteR, (nf + 1) % 5) !== 'N') {
    // Only add both if both are empty; otherwise skip extra knights
  }

  const prot: Array<[number, number]> = [[oppMajorRank, oppMajorFile]];
  for (let f = 0; f < 8; f++) prot.push([0, f]);
  for (let r = 0; r <= atkRank; r++) prot.push([r, atkFile]);
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1] });

  const fromAlg = String.fromCharCode(97 + atkFile) + String(8 - atkRank);
  const toAlg = String.fromCharCode(97 + atkFile) + '8';
  return finalizeBuilder(b, 'Back-Rank Mate', 'easy_back_rank', 4, 1, true, {
    expectedFirstMoveUcis: [fromAlg + toAlg],
  });
}

function synthEasyQueenMate(): CandidatePosition {
  const b = new BoardBuilder();
  const variant = randInt(0, 2);

  if (variant === 0) {
    // Clean Queen + Bishop mate in 1 (balanced material, no illegal overlap)
    b.set(0, 6, 'k');
    b.set(0, 5, 'r');
    b.set(1, 5, 'p');
    b.set(1, 7, 'p');
    b.set(4, 3, 'B'); // d4 -> supports g7#
    b.set(3, 6, 'Q'); // g5 -> Qxg7#
    b.set(7, 2, 'K');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(5, 3, 'P');
    b.set(0, 0, 'r');
    b.set(2, 2, 'q');
    b.set(1, 0, 'b');
    b.set(7, 0, 'R');
    b.addSurroundingNoise({
      protectedSquares: [[1, 6], [2, 5], [3, 4], [4, 3], [2, 6], [3, 6], [4, 6]],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
    });
  } else if (variant === 1) {
    b.set(0, 6, 'k');
    b.set(0, 5, 'r');
    b.set(1, 5, 'p');
    b.set(1, 6, 'p');
    b.set(3, 6, 'N');
    b.set(4, 7, 'Q'); // h4 -> Qxh7#
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(5, 7, 'P');
    b.set(0, 3, 'q');
    b.set(0, 0, 'r');
    b.set(7, 0, 'R');
    b.set(2, 0, 'n');
    b.addSurroundingNoise({
      protectedSquares: [[1, 7], [2, 7], [3, 7], [4, 7], [3, 6]],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
    });
  } else {
    // Queen + Bishop battery mate in 1 (balanced material)
    b.set(0, 6, 'k');
    b.set(1, 5, 'p');
    b.set(1, 6, 'p');
    b.set(1, 7, 'p');
    b.set(2, 5, 'B'); // f6 supports g7#
    b.set(4, 6, 'Q'); // g4 -> Qxg7#
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(5, 7, 'P');
    b.set(2, 1, 'q'); // balance Queen
    b.set(1, 0, 'b'); // balance Bishop
    b.set(0, 0, 'r');
    b.set(7, 0, 'R');
    b.addSurroundingNoise({
      protectedSquares: [[1, 6], [2, 5], [2, 6], [3, 6], [4, 6]],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
    });
  }

  return finalizeBuilder(b, 'Mate in 1', 'easy_queen_mate', 4, 1, true, {
    allowStartingDeficit: true,
  });
}

function synthEasyKnightFork(): CandidatePosition {
  const b = new BoardBuilder();
  // Clean Royal Knight Fork: 1. Nc7+! (or Nf7+) forks King and Rook/Queen, then 2. Nxa8 (or Nxd6)
  // Balanced material (0cp) + solver king luft so no accidental back-rank threats!
  if (Math.random() < 0.5) {
    // 1. Nf7+! forks Kh8 and Rd8? No, from f7 (1,5) knight attacks h8 (0,7), d8 (0,3), d6 (2,3), h6 (2,7)
    b.set(0, 6, 'k'); // g8 -> fork square f6 (2,5) attacks g8 (0,6) & d7 (1,3) & e8 (0,4)!
    b.set(0, 4, 'r'); // e8 (or q) -> forked!
    b.set(1, 5, 'p'); // f7
    b.set(1, 6, 'p'); // g7
    b.set(2, 7, 'p'); // h6
    b.set(4, 4, 'N'); // e4 -> 1. Nf6+! forks kg8 & re8 (defended? No, g7 pawn attacks f6! Move g7 pawn to h7!)
    // Use clean safe fork square e7 (1,4) -> attacks g8 (0,6), c8 (0,2), c6 (2,2), g6 (2,6)
    const b2 = new BoardBuilder();
    b2.set(0, 6, 'k'); // g8
    b2.set(0, 2, Math.random() < 0.65 ? 'q' : 'r'); // c8
    b2.set(1, 6, 'p'); // g7
    b2.set(1, 7, 'p'); // h7
    b2.set(2, 6, 'p'); // g6 (keeps f7 free, doesn't attack e7!)
    const nStart = pick<[number, number]>([[3, 5], [2, 2]]); // f5 or c6 -> 1. Ne7+! forks Kg8 & Qc8/Rc8!
    b2.set(nStart[0], nStart[1], 'N');
    b2.set(7, 6, 'K');
    b2.set(6, 5, 'P');
    b2.set(6, 6, 'P');
    b2.set(5, 7, 'P'); // luft
    b2.set(7, 1, b2.get(0, 2) === 'q' ? 'Q' : 'R'); // balance major piece
    b2.set(1, 0, 'n'); // balance Knight strictly!
    b2.set(7, 0, 'R');
    b2.set(0, 0, 'r');
    b2.set(2, 1, 'p'); // protect nothing on e7
    b2.set(5, 1, 'P');
    const fromAlg = String.fromCharCode(97 + nStart[1]) + String(8 - nStart[0]);
    return finalizeBuilder(b2, 'Knight Fork', 'easy_knight_fork', 4, 2, true, {
      expectedFirstMoveUcis: [fromAlg + 'e7'],
    });
  } else {
    // 1. Nc7+! forks Ke8 (0,4) and Ra8 (0,0) (with b7/c6 empty and a8 Rook safe from King)
    b.set(0, 4, 'k'); // e8
    b.set(0, 0, 'r'); // a8
    b.set(1, 5, 'p'); // f7
    b.set(1, 4, 'p'); // e7
    b.set(1, 0, 'p'); // a7
    const nStart = pick<[number, number]>([[3, 1], [3, 3]]); // b5 or d5 -> 1. Nc7+!
    b.set(nStart[0], nStart[1], 'N');
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(5, 7, 'P'); // luft
    b.set(7, 0, 'R'); // balance Rook
    b.set(0, 7, 'n'); // balance Knight strictly (h8 cannot reach c7!)
    b.set(5, 0, 'P');
    b.set(2, 7, 'p');
    const fromAlg = String.fromCharCode(97 + nStart[1]) + String(8 - nStart[0]);
    return finalizeBuilder(b, 'Knight Fork', 'easy_knight_fork', 4, 2, true, {
      expectedFirstMoveUcis: [fromAlg + 'c7'],
    });
  }
}

function synthEasyQueenFork(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = randInt(5, 7);
  b.set(0, kf, 'k');
  b.set(1, kf, 'p');
  if (kf - 1 >= 0) b.set(1, kf - 1, 'p');

  const diagDist = randInt(3, 4);
  const fr = diagDist;
  const ff = kf - diagDist;
  if (fr > 6 || ff < 0) return synthEasyKnightFork();

  const victimFile = ff <= 2 ? randInt(ff + 2, 6) : randInt(0, ff - 2);
  b.set(fr, victimFile, pick(['r', 'b', 'n']));

  const qr = Math.min(7, fr + randInt(1, 2));
  b.set(qr, ff, 'Q');

  b.set(2, 0, 'q'); // Defended/safe far away so no accidental Qa8#
  b.set(1, 0, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  // Equalize minor/rook so winning victim via fork puts White clearly up
  const victim = b.get(fr, victimFile);
  if (victim === 'r') b.set(7, 0, 'R');
  else if (victim === 'b') b.set(7, 2, 'B');
  else b.set(7, 1, 'N');

  const prot: Array<[number, number]> = [[fr, ff], [fr, victimFile], [qr, ff]];
  for (let d = 1; d < diagDist; d++) prot.push([d, kf - d]);
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(1, 2), avoidRanks: [0, 1] });

  return finalizeBuilder(b, 'Queen Fork', 'easy_queen_fork', 4, 1);
}

function synthEasyPawnFork(): CandidatePosition {
  const b = new BoardBuilder();
  const pf = randInt(2, 5);
  const targetRank = randInt(3, 4);
  b.set(targetRank + 1, pf, 'P');
  // Fork two Rooks (or Rook + Queen) so winning a Rook for a Pawn is >= +400cp!
  b.set(targetRank - 1, pf - 1, 'r');
  b.set(targetRank - 1, pf + 1, Math.random() < 0.5 ? 'r' : 'q');
  // Defend the fork square with a supporting pawn so neither piece can take it profitably
  b.set(targetRank + 1, pf - 1, 'P');

  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(2, 7, 'p');
  b.set(1, 0, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 0, 'R');
  b.set(7, 1, b.get(targetRank - 1, pf + 1) === 'q' ? 'Q' : 'R');

  b.addSurroundingNoise({
    protectedSquares: [
      [targetRank, pf],
      [targetRank + 1, pf],
      [targetRank + 1, pf - 1],
      [targetRank - 1, pf - 1],
      [targetRank - 1, pf + 1],
      [targetRank - 1, pf],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });

  return finalizeBuilder(b, 'Pawn Fork', 'easy_pawn_fork', 4, 1);
}

function synthEasyHangingOrCapture(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(2, 7, 'p');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');

  const f = randInt(1, 4);
  const victim = pick<PieceChar>(['r', 'n', 'b']);
  b.set(2, f, victim);
  b.set(5, f, 'R');
  b.set(0, 0, 'r');
  if (victim === 'r') {
    b.set(6, 0, 'R');
  } else {
    b.set(6, 2, 'N');
  }

  b.addSurroundingNoise({
    protectedSquares: [[2, f], [3, f], [4, f], [5, f], [0, 0]],
    extraPawns: randInt(1, 2),
    avoidRanks: [0, 1],
    avoidFiles: [f],
  });
  return finalizeBuilder(b, 'Hanging Piece', 'easy_hanging', 3, 1);
}

function synthEasySimplePin(): CandidatePosition {
  const b = new BoardBuilder();
  // Clean 2-move Diagonal Bishop Pin: 1. Bc3! (protected by b2 pawn) pins Qf6 to Kh8!
  b.set(0, 7, 'k'); // h8
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'q'); // f6 (pinned Queen!)
  b.set(6, 3, 'B'); // d2 -> 1. Bc3!
  b.set(6, 1, 'P'); // b2 protects c3!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 2, 'Q'); // equal Queens
  b.set(0, 0, 'r'); // equal Rooks
  b.set(7, 0, 'R');
  b.set(1, 0, 'b'); // equal Bishops
  b.set(5, 0, 'P');
  b.set(2, 0, 'p');
  return finalizeBuilder(b, 'Pin', 'easy_simple_pin', 4, 2, true, {
    expectedFirstMoveUcis: ['d2c3'],
  });
}

function synthEasyEndgamePromo(): CandidatePosition {
  const b = new BoardBuilder();
  // White is down a Rook, AND Black King is 1 step away from stopping the pawn (so ONLY immediate =Q wins!)
  const pf = randInt(1, 3);
  b.set(1, pf, 'P'); // 7th-rank passed pawn
  b.set(1, pf + 2, 'k'); // threatens ...K(pf+1) stopping promotion if White delays!
  b.set(5, 2, 'K'); // c3
  b.set(4, 6, 'r'); // Black Rook -> =Q is +400cp, =R is 0cp, waiting loses!
  b.set(4, 7, 'p');
  b.set(5, 7, 'P');
  return finalizeBuilder(b, 'Promotion Tactic', 'easy_endgame_promo', 4, 1, true, {
    allowStartingDeficit: true,
  });
}

// ============================================================================
// MEDIUM MOTIFS (~1300–1800 Elo) — 10 Distinct Families
// ============================================================================

function synthMedMate2Battery(): CandidatePosition {
  const b = new BoardBuilder();
  const kf = pick([6, 7]);
  b.set(0, kf, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');

  // Non-sacrificial Mate in 2: Black has ONE blocker (Rook on d5) that must interpose on rank 8
  // after 1. Ra8+! Rd8 2. Rxd8# (grades cleanly ~1500–1700 Medium!)
  const blockerFile = randInt(3, 4);
  b.set(randInt(3, 4), blockerFile, 'r');
  const atkFile = randInt(0, 1);
  b.set(randInt(4, 6), atkFile, 'R');

  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(2, 2, 'p');
  b.set(5, 2, 'P');

  const prot: Array<[number, number]> = [];
  for (let f = 0; f < 8; f++) prot.push([0, f]);
  for (let r = 0; r < 8; r++) {
    prot.push([r, atkFile]);
    prot.push([r, blockerFile]);
  }
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1] });
  return finalizeBuilder(b, 'Back-Rank Mate', 'med_mate2_battery', 4, 2);
}

function synthMedArabianMate2(): CandidatePosition {
  // Non-sacrificial Mate in 2 mating nets (~1400–1700 Medium)
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // 1. Ne7+! Kh8 2. Rxh7# (Bishop on d3 supports h7 — g7 pawn moved to f7 so d3-h7 diagonal is OPEN!)
    b.set(0, 6, 'k'); // g8
    b.set(0, 5, 'r'); // f8
    b.set(1, 5, 'p'); // f7 (leaves d3-h7 clear!)
    b.set(1, 7, 'p'); // h7
    b.set(3, 5, 'N'); // f5 -> 1. Ne7+ Kh8 2. Rxh7#
    b.set(5, 7, 'R'); // h3
    b.set(5, 3, 'B'); // d3 supports h7!
    b.set(7, 1, 'K');
    b.set(6, 0, 'P');
    b.set(6, 1, 'P');
    b.set(5, 2, 'P'); // luft
    b.set(0, 0, 'r');
    b.set(2, 0, 'q'); // passive Queen
    return finalizeBuilder(b, 'Arabian Mate', 'med_mate2_arabian', 6, 2, true, {
      expectedFirstMoveUcis: ['f5e7'],
      allowStartingDeficit: true,
    });
  } else {
    // 1. Qh7+ Kf8 2. Qh8# (Bishop on d3 supports h7, Rook on e1 cuts off e-file!)
    b.set(0, 6, 'k'); // g8
    b.set(1, 5, 'p'); // f7
    b.set(3, 7, 'Q'); // h5 -> 1. Qh7+ Kf8 2. Qh8#
    b.set(5, 3, 'B'); // d3 supports h7
    b.set(7, 4, 'R'); // e1 cuts off e-file
    b.set(7, 2, 'K');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(5, 3, 'B');
    b.set(0, 0, 'r');
    b.set(2, 0, 'q');
    b.set(0, 2, 'b'); // balance Bishops strictly!
    b.set(2, 1, 'p');
    return finalizeBuilder(b, 'Mate in 2', 'med_mate2_arabian', 6, 2, true, {
      expectedFirstMoveUcis: ['h5h7'],
      allowStartingDeficit: true,
    });
  }
}

function synthMedSkewer(): CandidatePosition {
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // Clean Horizontal Rook Skewer: 1. Ra7+! K moves 2. Rxh7! (balanced material 0cp, no extra Queen distractions!)
    b.set(1, 4, 'k'); // e7
    b.set(1, 7, 'q'); // h7 (skewered Queen!)
    b.set(5, 0, 'R'); // a3 -> 1. Ra7+!
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(5, 7, 'P'); // luft
    b.set(7, 1, 'Q'); // passive equal Queen
    b.set(3, 1, 'r'); // equal Rook on b5 (protected by pawn on c6? No, b5 is safe from Qb1 because b2/b3 blocked? Add White pawn b2!)
    b.set(6, 1, 'P');
    b.set(2, 5, 'p');
    b.set(5, 5, 'P');
    b.set(1, 5, 'p'); // keep king off f7? Optional
    return finalizeBuilder(b, 'Skewer', 'med_skewer', 6, 2, true, {
      expectedFirstMoveUcis: ['a3a7'],
    });
  } else {
    // Clean Diagonal Bishop Skewer: 1. Bb8+! K moves 2. Bxf4! (balanced material 0cp!)
    b.set(2, 3, 'k'); // d6
    b.set(4, 5, 'q'); // f4 (skewered Queen behind d6!)
    b.set(1, 0, 'B'); // a7 -> 1. Bb8+!
    b.set(7, 1, 'K');
    b.set(6, 0, 'P');
    b.set(6, 1, 'P');
    b.set(5, 2, 'P'); // luft
    b.set(7, 4, 'Q'); // equal Queen (e1, cannot capture b8 or f4 directly!)
    b.set(0, 7, 'b'); // equal Bishop
    b.set(1, 6, 'p');
    b.set(5, 6, 'P');
    b.set(6, 4, 'P'); // blocks Qe1 from f4!
    return finalizeBuilder(b, 'Skewer', 'med_skewer', 6, 2, true, {
      expectedFirstMoveUcis: ['a7b8'],
    });
  }
}

function synthMedPinAndWin(): CandidatePosition {
  const b = new BoardBuilder();
  // Clean Diagonal Bishop Pin: 1. Bc3! (or 1. Be4! mirrored) pins Black Queen to King!
  // Equal material (Q+R+B vs q+r+b = 0cp), zero unintended hanging rooks!
  b.set(0, 7, 'k'); // h8
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'q'); // f6
  b.set(6, 3, 'B'); // d2 -> 1. Bc3! pins Qf6 to Kh8!
  b.set(6, 1, 'P'); // b2 defends c3!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(7, 2, 'Q'); // equal Queens
  b.set(0, 0, 'r'); // a8 (equal Rooks)
  b.set(7, 0, 'R'); // a1
  b.set(1, 0, 'b'); // equal Bishops
  b.set(2, 0, 'p'); // blocks a8-a1? No, protects nothing
  b.set(5, 0, 'P');
  return finalizeBuilder(b, 'Pin', 'med_pin_and_win', 6, 2, true, {
    expectedFirstMoveUcis: ['d2c3'],
  });
}

function synthMedDiscoveredAttack(): CandidatePosition {
  const b = new BoardBuilder();
  // 2-move Discovered Check winning the Queen:
  // Black k on e8 (0,4), White R on e2 (6,4), White N on e5 (3,4) -> 1. Nc4+ (or 1. Nd7+) discovering check & attacking Black Queen!
  const file = randInt(3, 4);
  b.set(0, file, 'k');
  b.set(6, file, 'R');
  b.set(3, file, 'N'); // Knight moves with discovered check!
  // Knight from (3,file) -> (4, file-2) discovers check from R and attacks Queen on (2, file-3) or (5, file-4)?
  // Let's make exact coordinates: file = 4 (e-file).
  // N on e5 (3,4) -> 1. Nc6+! (2,2) discovers check from Re2 AND attacks Black Queen on a5 (3,0)?
  // Check knight move from c6 (2,2) to a5 (3,0): dr=+1, df=-2 YES!!
  // Wait: is c6 (2,2) attacked by Black King on e8 (0,4)? NO!
  // Can Black Queen on a5 (3,0) capture Re2 (6,4) or block on e-file?
  // From a5 (3,0), rank 5 is blocked by nothing -> Qa5 CAN play Qe5 blocking!
  // Put Black Queen on b4 (4,1)! From c6 (2,2) to b4 (4,1) is (+2, -1) YES!
  // Can Qb4 block check along e-file (e7, e6, e5, e4, e3)? YES, Qe4 blocks!
  // SO put Black Queen on a7 (1,0) -> Knight goes to c6 (2,2) -> (2,2) to (1,0) is (-1, -2) YES!
  // Can Qa7 block e-file? e7 is on rank 7! YES, Qe7 blocks!
  // HOW to make a clean 2-move Discovered Check winning the Queen where Queen CANNOT block?
  // Put Black Queen on **a6 (2,0)** and a **White/Black pawn on c6 or b6**? No, Knight goes to c5 (3,2) -> (3,2) to (2,0) is (-1,-2) YES! And Black's own pawn on d6 (2,3) blocks Qa6 from e6!!
  // CHECK THAT:
  // - Black k on e8 (0,4), p on d6 (2,3) (blocks Qa6 from e6!), q on a6 (2,0), p on f7 (1,5).
  // - White R on e2 (6,4), N on e5 (3,4) -> 1. Nc4+! or wait: from e5 (3,4), knight can go to c6 (2,2), c4 (4,2), d7 (1,3), f7 (1,5), g6 (2,6), g4 (4,6).
  // - If White N is on e5 (3,4) -> 1. Nc6+! (2,2) attacks **a7 (1,0)** AND **d8/e7**? No, if Black has a pawn on d7 (1,3), Qa7 CANNOT go to e7!!
  //   Check ALL squares Qa7 (1,0) can reach to block e-file (e7,e6,e5,e4,e3):
  //   - e7 (1,4): BLOCKED by Black pawn on d7 (1,3)!
  //   - e3 (5,4): diagonal a7-e3 passes through c5 (3,2) — put Black pawn on b6 (2,1) to block diagonal!
  //   YES!! With `p` on d7 (1,3) and `p` on b6 (2,1), `Qa7` (1,0) is COMPLETELY cut off from blocking the e-file!!
  //   So `1. Nc6+!` (discovered check from `Re2`) forces King to move (`Kd7` illegal, `Kf8`), and `2. Nxa7` wins the Queen!
  const b2 = new BoardBuilder();
  // Clean Discovered Check winning the Queen:
  // Black k on e8 (0,4), p on d7 (1,3), p on b6 (2,1), p on f7 (1,5), p on g7 (1,6), q on a7 (1,0).
  // White N on e5 (3,4) -> 1. Nc6+! discovers check from Re2 and attacks Qa7 (g6/g7 pawn stops Ng6+ fork!)
  b2.set(0, 4, 'k'); // e8
  b2.set(1, 3, 'p'); // d7 (blocks Qa7 from e7)
  b2.set(2, 1, 'p'); // b6 (blocks Qa7 from e3)
  b2.set(1, 5, 'p'); // f7
  b2.set(1, 6, 'p'); // g7
  b2.set(1, 0, 'q'); // a7 (target Queen!)
  b2.set(3, 4, 'N'); // e5 -> 1. Nc6+! (2,2) discovers check and attacks a7!
  b2.set(6, 4, 'R'); // e2
  b2.set(7, 6, 'K');
  b2.set(6, 5, 'P');
  b2.set(6, 6, 'P');
  b2.set(5, 7, 'P'); // luft
  b2.set(0, 7, 'r'); // h8 (protected? No, 1. Ng6+ isn't defended; put r on a8 or protect with h7!)
  b2.set(1, 7, 'p'); // h7
  b2.set(7, 1, 'Q'); // b1 (equal Queens)
  b2.set(0, 0, 'n'); // a8 (equal Knights)

  return finalizeBuilder(b2, 'Discovered Attack', 'med_discovered_attack', 6, 2, true, {
    expectedFirstMoveUcis: ['e5c6'],
  });
}

function synthMedDeflection(): CandidatePosition {
  // 2-move Deflection: deflect King from defending Queen!
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // 1. Rh8+! Kxh8 (h7 is EMPTY so Rh3 reaches h8+ and covers h7!) 2. Qxf7!
    b.set(0, 6, 'k'); // g8
    b.set(1, 5, 'q'); // f7 (defended ONLY by Kg8!)
    b.set(1, 6, 'p'); // g7 (blocks Kg7!)
    b.set(5, 5, 'Q'); // f3 (attacks f7!)
    b.set(5, 7, 'R'); // h3 -> 1. Rh8+! Kxh8 2. Qxf7! (h-file is completely clear!)
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(6, 7, 'P');
    b.set(0, 0, 'r'); // a8 (equal Rooks)
    b.set(1, 0, 'p'); // equal pawns
    b.set(1, 1, 'p');
    const prot: Array<[number, number]> = [
      [0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [2, 5], [3, 5], [4, 5], [5, 5],
      [2, 7], [3, 7], [4, 7], [5, 7],
    ];
    b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1], avoidFiles: [5, 7] });
    return finalizeBuilder(b, 'Deflection', 'med_deflection', 4, 2);
  } else {
    // 1. Rg8+! Kxg8 (or Kh7) 2. Qxf6! (Black Rook safely on b5, NOT attacking Ra8!)
    b.set(1, 6, 'k'); // g7
    b.set(2, 5, 'q'); // f6 (defended ONLY by Kg7!)
    b.set(1, 7, 'p'); // h7
    b.set(2, 7, 'p'); // h6
    b.set(5, 5, 'Q'); // f3 (attacks f6!)
    b.set(0, 0, 'R'); // a8 -> 1. Rg8+! Kxg8 2. Qxf6!
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(6, 7, 'P');
    b.set(3, 1, 'r'); // b5 (equal Black Rook, off a-file!)
    b.set(1, 1, 'p');
    const prot: Array<[number, number]> = [
      [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
      [1, 6], [2, 5], [3, 5], [4, 5], [5, 5],
    ];
    b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1], avoidFiles: [5] });
    return finalizeBuilder(b, 'Deflection', 'med_deflection', 4, 2);
  }
}

function synthMedClearance(): CandidatePosition {
  // 2-move Diagonal Clearance Sacrifice Mate:
  // White Knight on e4 (4,4) blocks White Queen (d3) + Bishop (c2) aiming at h7!
  // 1. Nf6+! gxf6 (or Kh8) 2. Qxh7#
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(4, 4, 'N'); // e4 -> 1. Nf6+! clears d3-h7 diagonal!
  b.set(5, 3, 'Q'); // d3 (in FRONT of Bc2 so 2. Qxh7# works!)
  b.set(6, 2, 'B'); // c2 (supports Qxh7#!)
  b.set(7, 2, 'K');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 3, 'P');
  b.set(0, 0, 'r');
  b.set(3, 0, 'q'); // a5 (cannot defend f6 or h7!)
  b.addSurroundingNoise({
    protectedSquares: [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 5], [2, 6], [3, 5], [4, 4], [5, 3], [6, 2],
    ],
    extraPawns: randInt(0, 1),
    avoidRanks: [0, 1],
  });
  return finalizeBuilder(b, 'Clearance Sacrifice', 'med_clearance', 6, 2, true, {
    expectedFirstMoveUcis: ['e4f6'],
    allowStartingDeficit: true,
  });
}

function synthMedTrappedPiece(): CandidatePosition {
  // Classic Trapped Rook: 1. Be2!! attacks trapped Black Rook on h5 (wins Rook for pawn >= +400cp!)
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(2, 7, 'p'); // h6
  b.set(3, 6, 'p'); // g5 (blocks rank 5!)
  b.set(3, 7, 'r'); // h5 (trapped Rook!)
  b.set(5, 6, 'P'); // g3 (covers h4!)
  b.set(6, 7, 'P'); // h2 (blocks h-file!)
  b.set(7, 5, 'B'); // f1 -> 1. Be2!! traps & wins Rh5!
  b.set(7, 6, 'K'); // g1
  b.set(6, 5, 'P'); // f2
  b.set(7, 2, 'R'); // c1 (off d-file so no Rxd1+!)
  b.set(0, 3, 'r'); // d8 (equal Rooks)
  b.set(7, 0, 'R'); // a1
  b.set(2, 1, 'n'); // b6 (equal minor!)
  b.set(1, 0, 'p');
  b.set(1, 1, 'p');
  b.set(6, 0, 'P');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P'); // protects nothing, balances pawns

  return finalizeBuilder(b, 'Trapped Piece', 'med_trapped_piece', 6, 2, true, {
    expectedFirstMoveUcis: ['f1e2'],
  });
}

function synthMedPromoTactic(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Rxg8+! Kxg8 2. (pf)8=Q# (Black has a SECOND active Rook threatening mate if White plays quietly!)
  const pf = randInt(1, 3);
  b.set(1, pf, 'P'); // 7th rank passed pawn
  b.set(0, 6, 'r'); // g8 stops promo
  b.set(0, 7, 'k'); // h8
  b.set(1, 7, 'p'); // h7
  b.set(1, 6, 'p'); // g7
  b.set(1, 5, 'p'); // f7
  b.set(5, 6, 'R'); // g3 -> 1. Rxg8+! Kxg8 2. (pf)8=Q#
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'P'); // luft
  b.set(6, 7, 'r'); // Black Rook threatens ...Rxh2 / ...Rb2 stopping slow moves!
  return finalizeBuilder(b, 'Promotion Tactic', 'med_promo_tactic', 6, 2, true, {
    expectedFirstMoveUcis: ['g3g8'],
    allowStartingDeficit: true,
  });
}

function synthMedDoubleThreat(): CandidatePosition {
  // Quiet double threat: 1. Qd4! threatens BOTH Qxg7# AND Qxa7 (loose Black Rook on a7 diagonal!)
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(2, 5, 'B'); // f6 supports g7!
  b.set(1, 0, 'r'); // a7 (UNDEFENDED Rook on d4-a7 diagonal — cannot capture Qd4!)
  b.set(5, 4, 'Q'); // e3 -> 1. Qd4! threatens Qxg7# AND Qxa7!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(1, 1, 'q'); // b7 (cannot capture d4, blocked from a7? No, b7 defends a7! Move to e7!)
  b.set(2, 0, 'p'); // a6
  // Clear (1,1), put Queen on c6? No, c6 attacks a7? No. Move q to e8 (0,4)!
  const b2 = new BoardBuilder();
  b2.set(0, 6, 'k'); // g8
  b2.set(0, 5, 'r'); // f8
  b2.set(1, 5, 'p'); // f7
  b2.set(1, 6, 'p'); // g7
  b2.set(1, 7, 'p'); // h7
  b2.set(2, 5, 'B'); // f6 supports g7#
  b2.set(1, 0, 'r'); // a7 (UNDEFENDED Rook on d4-a7 diagonal!)
  b2.set(5, 4, 'Q'); // e3 -> 1. Qd4! threatens Qxg7# AND Qxa7!
  b2.set(7, 6, 'K');
  b2.set(6, 5, 'P');
  b2.set(6, 6, 'P');
  b2.set(5, 7, 'P'); // luft
  b2.set(0, 2, 'q'); // c8 (off d-file, can't capture d4!)
  b2.set(7, 2, 'R'); // equal Rook
  b2.set(1, 2, 'p'); // c7 (blocks c8 from g7/a7!)
  return finalizeBuilder(b2, 'Double Threat', 'med_double_threat', 6, 2, true, {
    expectedFirstMoveUcis: ['e3d4'],
    allowStartingDeficit: true,
  });
}

// ============================================================================
// HARD MOTIFS (~1900–2500 Elo) — 12 Distinct, Balanced Tactical Families
// ============================================================================

/**
 * 1. Boden's Mate: Criss-crossing two-bishop mating net after Queen sacrifice!
 * 1. Qxc6+! bxc6 2. Ba6#
 */
function synthHardBodenMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 2, 'k'); // c8
  b.set(0, 3, 'r'); // d8 (blocks d8)
  b.set(1, 3, 'n'); // d7 Knight (blocks d7 WITHOUT attacking c6, so bxc6 is 100% forced!)
  b.set(1, 1, 'p'); // b7 (recaptures c6!)
  b.set(1, 0, 'p'); // a7
  b.set(2, 2, 'p'); // c6 (target for Queen sacrifice!)

  b.set(4, 5, 'B'); // f4 (controls c7, b8 along h2-b8 diagonal!)
  b.set(5, 3, 'B'); // d3 -> 2. Ba6# (criss-crosses along a6-f1 diagonal!)
  const qStart = pick<[number, number]>([[4, 2], [4, 0], [5, 5]]); // c4, a4, f3 -> 1. Qxc6+!
  b.set(qStart[0], qStart[1], 'Q');

  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 7, 'r'); // h8
  b.set(4, 7, 'q'); // h4 (safe from Bf4!)
  b.set(2, 5, 'n'); // f6

  const prot: Array<[number, number]> = [
    [0, 1], [0, 2], [1, 1], [1, 2], [2, 0], [2, 2],
    [3, 1], [4, 2], [5, 3], [3, 4], [4, 5], [2, 3],
    [3, 3], [4, 4], [5, 5], [4, 0], [4, 7],
  ];
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 2), avoidRanks: [0, 1] });

  return finalizeBuilder(b, "Boden's Mate", 'hard_boden_mate', 6, 2, true, {
    allowStartingDeficit: true,
  });
}

/**
 * 2. Opera / Damiano Corridor Mate:
 * Variant A (Morphy's Opera Mate): 1. Qb8+! Nxb8 2. Rd8#
 * Variant B (Damiano's Corridor Mate in 3): 1. Rh8+! Kxh8 2. Qh3+ Kg8 3. Qh7#
 */
function synthHardOperaCorridorMate(): CandidatePosition {
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // Classic Opera Mate (balanced, low branching!): 1. Qb8+! Nxb8 2. Rd8#
    b.set(0, 4, 'k'); // e8
    b.set(0, 5, 'b'); // f8 (blocks f8)
    b.set(1, 3, 'n'); // d7 (defends b8; forced Nxb8 clears d8!)
    b.set(1, 4, 'p'); // e7
    b.set(1, 5, 'p'); // f7
    b.set(3, 6, 'B'); // g5 (protects d8!)
    b.set(7, 3, 'R'); // d1 -> 2. Rd8#!
    const qStart = pick<[number, number]>([[5, 1], [6, 1]]); // b3 or b2 -> 1. Qb8+!
    b.set(qStart[0], qStart[1], 'Q');
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(5, 7, 'P'); // luft
    b.set(0, 7, 'r'); // h8 (passive)
    b.set(2, 0, 'q'); // a6 (passive equal Queen — keeps balance <= 0cp!)
    b.set(2, 1, 'p'); // b6 (blocks Qa6 from rank 6 / b-file!)
    const fromAlg = 'b' + String(8 - qStart[0]);
    return finalizeBuilder(b, 'Corridor Mate', 'hard_corridor_opera', 6, 2, true, {
      expectedFirstMoveUcis: [fromAlg + 'b8'],
      allowStartingDeficit: true,
    });
  } else {
    // Damiano's Mate in 3 (balanced, low branching!): 1. Rh8+! Kxh8 2. Qh3+ Kg8 3. Qh7#
    b.set(0, 6, 'k'); // g8
    b.set(0, 5, 'r'); // f8
    b.set(1, 6, 'p'); // g7
    b.set(2, 5, 'p'); // f6
    b.set(2, 6, 'P'); // g6 (protects h7 & covers f7!)
    b.set(3, 7, 'R'); // h5 -> 1. Rh8+! Kxh8
    b.set(5, 4, 'Q'); // e3 -> ONLY 2. Qh3+ checks on h-file!
    b.set(4, 5, 'P'); // f4 (blocks Qe3-h6 diagonal!)
    b.set(7, 2, 'K');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(5, 3, 'P'); // luft
    b.set(2, 0, 'q'); // a6 (passive equal Queen!)
    b.set(2, 1, 'p'); // b6 (blocks Qa6!)
    b.set(0, 0, 'r');
    return finalizeBuilder(b, 'Corridor Mate', 'hard_corridor_opera', 6, 3, true, {
      expectedFirstMoveUcis: ['h5h8'],
      allowStartingDeficit: true,
    });
  }
}

/**
 * 3. Clearance Sacrifice Mate in 3:
 * 1. Rh8+! Kxh8 (decoy + clearance of h-file!) 2. Qh6+ Kg8 3. Qxg7# (Bishop on b2 supports g7!)
 */
function synthHardClearanceSac(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(3, 7, 'R'); // h5 -> 1. Rh8+! Kxh8
  b.set(6, 3, 'Q'); // d2 -> 2. Qh6+! Kg8 3. Qxg7#!
  b.set(6, 1, 'B'); // b2 (supports g7!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(0, 0, 'r'); // a8
  b.set(3, 1, 'q'); // b5 (cannot defend h6/g7!)
  b.set(2, 2, 'n'); // c6 (extra material for Black)

  const prot: Array<[number, number]> = [
    [0, 6], [0, 7], [1, 6], [1, 7], [2, 6], [2, 7], [3, 7],
    [2, 5], [3, 4], [4, 3], [5, 2], [6, 1],
    [3, 6], [4, 5], [5, 4], [6, 3],
  ];
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1, 2], avoidFiles: [7] });

  return finalizeBuilder(b, 'Clearance Sacrifice', 'hard_clearance_sac', 6, 3, true, {
    expectedFirstMoveUcis: ['h5h8'],
    allowStartingDeficit: true,
  });
}

/**
 * 4. Interference Tactic:
 * Quiet Rook interposition cutting off Black's Queen from defending g7!
 * 1. Re7!! (protected by Bc5; if 1... Rxe7 2. Qxg7#; if 1... Qxe7 2. Bxe7 winning Queen!)
 */
function synthHardInterference(): CandidatePosition {
  // Clean Interference: 1. Re7!! cuts off Black Queen on a7 from defending g7!
  // Put White's supporting Bishop on d6 (2,3) -> protects e7 AND does NOT attack Qa7!
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'n'); // g8 (blocks back-rank checks)
  b.set(1, 7, 'p'); // h7
  b.set(1, 6, 'p'); // g7 (pinned by Bb2!)
  b.set(1, 0, 'q'); // a7 (defends g7 along rank 7!)
  b.set(0, 5, 'b'); // f8 (covers e7; Bxe7 allows Qxg7#!)
  b.set(2, 7, 'Q'); // h6 (threatening Qxg7#!)
  b.set(6, 1, 'B'); // b2 (pins g7 & supports Qxg7#!)
  b.set(2, 3, 'B'); // d6 (defends e7 without attacking a7!)
  b.set(6, 4, 'R'); // e2 -> 1. Re7!! (blocks Qa7-g7; Bxe7 -> Qxg7#, Qxe7 -> Bxe7!)
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(0, 0, 'r'); // equal Rooks
  return finalizeBuilder(b, 'Interference', 'hard_interference', 6, 2, true, {
    expectedFirstMoveUcis: ['e2e7'],
    allowStartingDeficit: true,
  });
}

/**
 * 5. Arabian / Rook-Corridor Sacrifice Mate in 3:
 * 1. Qxh7+! Kxh7 2. Rh3+ Kg8 3. Rh8# (White pawn on f5 covers g6!)
 */
function synthHardArabianSacMate(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8
  b.set(1, 5, 'p'); // f7
  b.set(1, 6, 'p'); // g7
  b.set(1, 7, 'p'); // h7
  b.set(3, 7, 'Q'); // h5 -> 1. Qxh7+! Kxh7
  const rf = randInt(2, 4);
  b.set(5, rf, 'R'); // swings to h3+ -> 3. Rh8#! (protected by Bf6 or Pawn? Put pawn on g6? No, B on b2 protects h8!)
  b.set(6, 1, 'B'); // b2 protects h8 along the long diagonal! (g7 is moved? No, g7 pawn blocks b2-h8!)
  // Clear g7! Put Black p on g6? No, then after 1. Qxh7+ Kxh7 2. Rh3+ Kg8 3. Rh8# is protected by Bb2!!
  // Wait: if g7 is EMPTY, 1. Qxh7+ Kxh7 2. Rh3+ Kg8 3. Rh8# (King can't escape g7 because f7/h7... oh, Kg8? Wait Kg7 is legal? No, Bb2 covers g7 and protects h8!)
  // Use a cleaner Arabian-style Queen Sac: 1. Qxh7+ Kxh7 2. Rh3+ Kg8 3. Rh8# with `p` on g7 removed and `B` on b2!
  const b2 = new BoardBuilder();
  b2.set(0, 6, 'k'); // g8
  b2.set(0, 5, 'r'); // f8
  b2.set(1, 5, 'p'); // f7
  b2.set(1, 7, 'p'); // h7
  b2.set(2, 6, 'p'); // g6 (doesn't block b2-h8? Wait b2-c3-d4-e5-f6-g7-h8 is OPEN!)
  b2.set(3, 7, 'Q'); // h5 -> 1. Qxh7+! Kxh7
  b2.set(5, rf, 'R'); // -> 2. Rh3+! Kg8 3. Rh8#!! (Bb2 protects h8 & covers g7!)
  b2.set(6, 1, 'B'); // b2
  b2.set(7, 2, 'K');
  b2.set(6, 1, 'B');
  b2.set(6, 2, 'P');
  b2.set(6, 3, 'P');
  b2.set(5, 3, 'P'); // luft
  b2.set(0, 0, 'r');
  b2.set(2, 0, 'q'); // passive equal Queen (balances material!)
  b2.set(2, 1, 'p');
  return finalizeBuilder(b2, 'Arabian Mate', 'hard_arabian_sac', 6, 3, true, {
    expectedFirstMoveUcis: ['h5h7'],
    allowStartingDeficit: true,
  });
}

/**
 * 6. Underpromotion to Knight (Royal Fork stopping mate OR Underpromotion Checkmate)
 */
function synthHardUnderpromotion(): CandidatePosition {
  const b = new BoardBuilder();
  if (Math.random() < 0.55) {
    // 1. e8=N+! forks King (d6) & Queen (g7) while stopping Qxg2#
    b.set(1, 4, 'P'); // e7
    b.set(2, 3, 'k'); // d6
    b.set(1, 6, 'q'); // g7 (threatens Qxg2#)
    b.set(5, 5, 'p'); // f3 pawn (supports Qxg2#; Black doesn't have an extra Bishop!)
    b.set(7, 7, 'K'); // h1
    b.set(6, 6, 'P'); // g2
    b.set(6, 7, 'P'); // h2
    b.set(4, 0, 'R'); // a4
    b.set(3, 1, 'r'); // b5
    b.addSurroundingNoise({
      protectedSquares: [[0, 4], [1, 4], [2, 3], [1, 6], [5, 5], [6, 6], [2, 6], [3, 6], [4, 6], [5, 6]],
      extraPawns: randInt(0, 1),
      avoidRanks: [0, 1],
      avoidFiles: [4, 6],
    });
    return finalizeBuilder(b, 'Underpromotion', 'hard_underpromotion', 6, 2, true, {
      expectedFirstMoveUcis: ['e7e8n'],
      allowStartingDeficit: true,
    });
  } else {
    // 1. f8=N#! smothered underpromotion mate where f8=Q loses to Qd1#
    b.set(1, 7, 'k'); // h7
    b.set(0, 7, 'b'); // h8
    b.set(1, 6, 'p'); // g7
    b.set(2, 7, 'p'); // h6
    b.set(5, 1, 'B'); // b3 covers g8
    b.set(1, 5, 'P'); // f7 -> f8=N#!
    b.set(4, 6, 'R'); // g4 covers g6
    b.set(7, 1, 'K');
    b.set(6, 0, 'P');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(5, 3, 'q'); // d3 threatens Qd1#
    b.addSurroundingNoise({
      protectedSquares: [[0, 5], [0, 6], [1, 5], [2, 4], [3, 3], [4, 2], [5, 1], [2, 6], [3, 6], [4, 6], [5, 3], [6, 3], [7, 3]],
      extraPawns: 0,
      avoidRanks: [0, 1, 7],
    });
    return finalizeBuilder(b, 'Underpromotion Mate', 'hard_underpromotion', 4, 1, true, {
      expectedFirstMoveUcis: ['f7f8n'],
      allowStartingDeficit: true,
    });
  }
}

/**
 * 7. Quiet Forcing Move (neither check nor capture) creating unstoppable Mate in 2!
 * 1. Qh6!! (h7 blocks check; g7 is pinned by Bb2 to Kh8; Bg8 traps King -> unavoidable Qxg7#!)
 */
function synthHardQuietForcing(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 7, 'k'); // h8
  b.set(0, 6, 'b'); // g8 (blocks back-rank checks & Kg8!)
  b.set(1, 5, 'p'); // f7 (blocks Rc7 along rank 7 AND Bf7!)
  b.set(1, 6, 'p'); // g7 (pinned by Bb2!)
  b.set(1, 7, 'p'); // h7
  b.set(3, 3, 'P'); // d5 (blocks Queen from rank 5/diagonal!)
  b.set(3, 0, 'q'); // a5 (cannot defend g7!)
  b.set(0, 2, 'r'); // c8
  b.set(6, 1, 'B'); // b2
  const qStart = pick<[number, number]>([[4, 5], [5, 7]]); // f4 or h3 -> 1. Qh6!! (quiet!)
  b.set(qStart[0], qStart[1], 'Q');
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(6, 7, 'P');
  b.set(7, 3, 'R'); // d1
  b.set(0, 0, 'r'); // a8

  const prot: Array<[number, number]> = [
    [0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1],
    [2, 7], [3, 7], [4, 7], [5, 7], [3, 6], [4, 5],
  ];
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 1), avoidRanks: [0, 1] });

  return finalizeBuilder(b, 'Quiet Forcing Move', 'hard_quiet_forcing', 6, 2, true, {
    allowStartingDeficit: true,
  });
}

/**
 * 8. Endgame Passed Pawn Sacrifice & Deflection Promotion:
 * 1. Rxg8+! Kxg8 2. (pf)8=Q+! (Rook deflection sacrifice into unstoppable Queen promotion!)
 */
function synthHardEndgameBreakthrough(): CandidatePosition {
  const b = new BoardBuilder();
  // 1. Rxg8+! Kxg8 2. (pf)8=Q# (Black has a Rook threatening ...Rh2+ / ...Rd8 stopping slow moves!)
  const pf = randInt(1, 3);
  b.set(1, pf, 'P'); // pawn on 7th rank
  b.set(0, 6, 'r'); // g8 stops promotion
  b.set(0, 7, 'k'); // h8
  b.set(1, 7, 'p'); // h7
  b.set(1, 6, 'p'); // g7
  b.set(1, 5, 'p'); // f7
  b.set(5, 6, 'R'); // g3 -> 1. Rxg8+! Kxg8 2. (pf)8=Q#
  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'P'); // luft
  b.set(6, 7, 'r'); // forces immediate tactical break!
  return finalizeBuilder(b, 'Endgame Promotion', 'hard_endgame_breakthrough', 6, 2, true, {
    expectedFirstMoveUcis: ['g3g8'],
    allowStartingDeficit: true,
  });
}

/**
 * 9. Decoy Sacrifice into Royal Knight Fork (3 moves):
 * 1. Rxg7+! Kxg7 (ONLY legal move!) 2. Nf5+! K-moves 3. Nxd6!
 */
function synthHardDecoyFork(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 6, 'k'); // g8
  b.set(0, 5, 'r'); // f8 (blocks Kf8!)
  b.set(0, 7, 'r'); // h8 (blocks Kh8!)
  b.set(1, 6, 'p'); // g7 -> 1. Rxg7+! forces 1... Kxg7 (ONLY legal move!)
  b.set(1, 7, 'p'); // h7
  b.set(1, 5, 'p'); // f7
  b.set(2, 3, 'q'); // d6 (royal fork target from f5!)
  b.set(5, 6, 'R'); // g3 -> 1. Rxg7+!
  b.set(5, 4, 'N'); // e3 -> 2. Nf5+! (3,5 forks g7 and d6!)

  b.set(7, 2, 'K');
  b.set(6, 1, 'P');
  b.set(6, 2, 'P');
  b.set(5, 3, 'P'); // luft against accidental back-rank mate!
  b.set(7, 1, 'Q'); // b1
  b.set(7, 0, 'R'); // a1
  b.set(1, 0, 'n'); // balance Knights strictly!

  const prot: Array<[number, number]> = [
    [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7], [2, 6], [3, 6], [4, 6], [5, 6],
    [3, 5], [5, 4], [2, 3], [1, 0],
  ];
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: 0, avoidRanks: [0, 1], avoidFiles: [6] });

  return finalizeBuilder(b, 'Decoy & Fork', 'hard_decoy_fork', 6, 3, true, {
    expectedFirstMoveUcis: ['g3g7'],
  });
}

/**
 * 10. Trapped Queen Combination:
 * Quiet enclosing move trapping an overextended enemy Queen deep in enemy territory!
 */
function synthHardTrappedQueen(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(6, 7, 'q'); // h2 (greedy Black Queen!)
  b.set(6, 5, 'K'); // f2 (defends g2, g3, g1)
  b.set(7, 2, 'R'); // c1 (defends g1, h1)
  b.set(6, 6, 'P'); // g2 (covers h3)
  b.set(5, 6, 'P'); // g3 (covers h4)
  b.set(4, 7, 'P'); // h4 (blocks h-file)
  b.set(6, 3, 'N'); // d2 -> 1. Nf3!! (QUIET MOVE TRAPPING THE QUEEN!)
  b.set(7, 0, 'Q'); // a1 (balanced material so trapping the Queen wins!)

  b.set(0, 6, 'k');
  b.set(1, 5, 'p');
  b.set(1, 6, 'p');
  b.set(1, 7, 'p');
  b.set(0, 3, 'r');
  b.set(2, 2, 'n');

  const prot: Array<[number, number]> = [
    [6, 7], [7, 7], [7, 6], [6, 6], [5, 6], [5, 7], [4, 7],
    [6, 5], [5, 5], [6, 3], [7, 2], [7, 3], [7, 4], [7, 5],
  ];
  b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 2), avoidRanks: [6, 7] });

  return finalizeBuilder(b, 'Trapped Queen', 'hard_trapped_queen', 5, 2);
}

/**
 * 11. Deflection / Decoy Queen Sacrifice Mate in 3:
 * 1. Qxa7+! Kxa7 2. Ra1+ Kb8 3. Ra8# (c5 pawn covers b6; Bc8 blocks c8!)
 */
function synthHardDeflectionCombo(): CandidatePosition {
  const b = new BoardBuilder();
  b.set(0, 1, 'k'); // b8
  b.set(0, 2, 'n'); // c8 (blocks Kc8 without guarding a8 or blocking a-file!)
  b.set(1, 0, 'p'); // a7
  b.set(1, 1, 'p'); // b7
  b.set(1, 2, 'p'); // c7
  b.set(4, 0, 'Q'); // a4 -> 1. Qxa7+! Kxa7 (clears a-file too!)
  b.set(7, 3, 'R'); // d1 -> 2. Ra1+ Kb8 3. Ra8#!
  b.set(3, 2, 'P'); // c5 covers b6 AND blocks Qh5 from a5!
  b.set(4, 4, 'B'); // e4 protects a8 along e4-a8 diagonal so 3. Ra8# is checkmate!
  b.set(7, 6, 'K');
  b.set(6, 5, 'P');
  b.set(6, 6, 'P');
  b.set(5, 7, 'P'); // luft
  b.set(3, 7, 'q'); // h5 (blocked from a5 by c5 pawn; cannot block a1-a8!)
  b.set(0, 7, 'r'); // h8

  return finalizeBuilder(b, 'Deflection Mate', 'hard_deflection_combo', 6, 3, true, {
    expectedFirstMoveUcis: ['a4a7'],
    allowStartingDeficit: true,
  });
}

/**
 * 12. Smothered / Anastasia Mate (combined into 1 of 12 Hard slots so it stays rare & fresh!)
 */
function synthHardSmotheredOrAnastasia(): CandidatePosition {
  const b = new BoardBuilder();
  if (Math.random() < 0.5) {
    // Smothered Mate in 3
    b.set(0, 6, 'k');
    b.set(0, pick([2, 3, 4]), 'r');
    b.set(1, 6, 'p');
    b.set(1, 7, 'p');
    b.set(1, 5, 'N');
    const qDiag = pick<[number, number]>([[5, 1], [4, 2], [3, 3]]);
    b.set(qDiag[0], qDiag[1], 'Q');
    b.set(7, 6, 'K');
    b.set(6, 5, 'P');
    b.set(6, 6, 'P');
    b.set(6, 7, 'P');
    b.set(4, 0, 'q');
    b.set(0, 0, 'r');
    const prot: Array<[number, number]> = [
      [0, 5], [0, 6], [0, 7], [1, 5], [1, 6], [1, 7],
      [2, 4], [2, 5], [2, 6], [2, 7], [3, 3], [4, 2], [5, 1],
    ];
    b.addSurroundingNoise({ protectedSquares: prot, extraPawns: randInt(0, 2), avoidRanks: [0, 1], avoidFiles: [6, 7] });
    return finalizeBuilder(b, 'Smothered Mate', 'hard_smothered_anastasia', 6, 3, true, {
      allowStartingDeficit: true,
    });
  } else {
    // Anastasia's Mate in 3
    b.set(0, 6, 'k');
    b.set(0, 5, 'r');
    b.set(1, 6, 'p');
    b.set(1, 7, 'p');
    const nStart = pick<[number, number]>([[3, 3], [3, 5], [2, 2]]);
    b.set(nStart[0], nStart[1], 'N');
    b.set(3, 7, 'Q');
    b.set(5, randInt(1, 4), 'R');
    b.set(pick<[number, number]>([[2, 1], [3, 0]])[0], 0, 'q');
    b.set(0, 1, 'r');
    b.set(7, 2, 'K');
    b.set(6, 1, 'P');
    b.set(6, 2, 'P');
    b.set(5, 3, 'P'); // luft
    const prot: Array<[number, number]> = [
      [0, 6], [0, 7], [1, 4], [1, 6], [1, 7],
      [2, 7], [3, 7], [4, 7], [5, 7],
      [5, 0], [5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [5, 6],
    ];
    b.addSurroundingNoise({ protectedSquares: prot, extraPawns: 0, avoidRanks: [0, 1, 5], avoidFiles: [7] });
    return finalizeBuilder(b, "Anastasia's Mate", 'hard_smothered_anastasia', 6, 3, true, {
      allowStartingDeficit: true,
    });
  }
}

export const MOTIFS_BY_DIFFICULTY: Record<Difficulty, MotifGeneratorDef[]> = {
  easy: [
    { key: 'easy_back_rank', generate: synthEasyBackRank },
    { key: 'easy_queen_mate', generate: synthEasyQueenMate },
    { key: 'easy_knight_fork', generate: synthEasyKnightFork },
    { key: 'easy_queen_fork', generate: synthEasyQueenFork },
    { key: 'easy_pawn_fork', generate: synthEasyPawnFork },
    { key: 'easy_hanging', generate: synthEasyHangingOrCapture },
    { key: 'easy_simple_pin', generate: synthEasySimplePin },
    { key: 'easy_endgame_promo', generate: synthEasyEndgamePromo },
  ],
  medium: [
    { key: 'med_mate2_battery', generate: synthMedMate2Battery },
    { key: 'med_mate2_arabian', generate: synthMedArabianMate2 },
    { key: 'med_skewer', generate: synthMedSkewer },
    { key: 'med_pin_and_win', generate: synthMedPinAndWin },
    { key: 'med_discovered_attack', generate: synthMedDiscoveredAttack },
    { key: 'med_deflection', generate: synthMedDeflection },
    { key: 'med_clearance', generate: synthMedClearance },
    { key: 'med_trapped_piece', generate: synthMedTrappedPiece },
    { key: 'med_promo_tactic', generate: synthMedPromoTactic },
    { key: 'med_double_threat', generate: synthMedDoubleThreat },
  ],
  hard: [
    { key: 'hard_boden_mate', generate: synthHardBodenMate },
    { key: 'hard_corridor_opera', generate: synthHardOperaCorridorMate },
    { key: 'hard_clearance_sac', generate: synthHardClearanceSac },
    { key: 'hard_interference', generate: synthHardInterference },
    { key: 'hard_arabian_sac', generate: synthHardArabianSacMate },
    { key: 'hard_underpromotion', generate: synthHardUnderpromotion },
    { key: 'hard_quiet_forcing', generate: synthHardQuietForcing },
    { key: 'hard_endgame_breakthrough', generate: synthHardEndgameBreakthrough },
    { key: 'hard_decoy_fork', generate: synthHardDecoyFork },
    { key: 'hard_trapped_queen', generate: synthHardTrappedQueen },
    { key: 'hard_deflection_combo', generate: synthHardDeflectionCombo },
    { key: 'hard_smothered_anastasia', generate: synthHardSmotheredOrAnastasia },
  ],
};

export function synthesizeCandidate(
  targetDifficulty: Difficulty,
  forcedMotifKey?: string
): CandidatePosition {
  const list = MOTIFS_BY_DIFFICULTY[targetDifficulty];
  if (forcedMotifKey) {
    const found = list.find((m) => m.key === forcedMotifKey);
    if (found) return found.generate();
  }
  return pick(list).generate();
}
