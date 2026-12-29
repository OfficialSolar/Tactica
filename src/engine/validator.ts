import { Chess, Move } from 'chess.js';
import {
  Difficulty,
  PromotionPiece,
  Puzzle,
  PuzzleGoal,
  PuzzleMetrics,
  PuzzleMove,
  PuzzleSource,
  Side,
} from '../types/chess';
import { FastBoard, encodeMove, moveTo, moveFrom } from './fastBoard';
import { PIECE_CP, PIECE_VALUES, applyUci, toPuzzleMove } from './chessUtils';
import {
  analyzeRootMoves,
  hasMateInOne,
  mateMovesFromScore,
  MATE_THRESHOLD,
} from './search';
import { gradePuzzle } from './grader';

export const MIN_UNIQUENESS_GAP_CP = 250;
export const MIN_TERMINATION_GAIN_CP = 300;
export const MAX_STARTING_MATERIAL_ADV_CP = 200;
export const MAX_STARTING_MATERIAL_DEF_CP = -200;
export const DRAW_SAVE_MIN_BEST_CP = -140;
export const DRAW_SAVE_MAX_BEST_CP = 240;
export const DRAW_SAVE_MIN_GAP_CP = 260;

export function normalizeFenHash(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.slice(0, 4).join(' ');
}

/**
 * Computes minimum verification depth per difficulty tier (plus 4-ply quiescence inside search.ts):
 *  - Easy:   at least 4 ply + quiescence
 *  - Medium: at least 6 ply + quiescence
 *  - Hard:   at least 6–8 ply + quiescence (scales up on lighter boards)
 */
export function resolveVerificationDepth(
  preferredDifficulty: Difficulty | undefined,
  requestedDepth: number,
  pieceCount: number
): number {
  if (preferredDifficulty === 'easy') {
    return Math.max(4, requestedDepth);
  }
  if (preferredDifficulty === 'medium') {
    return Math.max(6, requestedDepth);
  }
  if (preferredDifficulty === 'hard') {
    const target = pieceCount <= 10 ? 7 : 6;
    return Math.max(target, requestedDepth);
  }
  return Math.max(6, requestedDepth);
}

/**
 * Strictly validates that a FEN represents a legal chess position:
 * - Parses cleanly in chess.js
 * - Exactly 1 white king and 1 black king
 * - Opponent (side NOT to move) is not in check
 * - Not already checkmate or stalemate
 * - Side to move has at least 2 legal moves (so there is a genuine decision)
 */
export function isStrictlyLegalPosition(fen: string): { valid: boolean; chess?: Chess } {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { valid: false };
  }

  const board = chess.board();
  let whiteKings = 0;
  let blackKings = 0;
  let whitePawns = 0;
  let blackPawns = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      if (sq.type === 'k') {
        if (sq.color === 'w') whiteKings++;
        else blackKings++;
      } else if (sq.type === 'p') {
        if (r === 0 || r === 7) return { valid: false };
        if (sq.color === 'w') whitePawns++;
        else blackPawns++;
      }
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) return { valid: false };
  if (whitePawns > 8 || blackPawns > 8) return { valid: false };

  const fast = new FastBoard();
  if (!fast.loadFen(fen)) return { valid: false };
  const opponentColor = -fast.turn;
  if (fast.inCheck(opponentColor)) return { valid: false };

  if (chess.isGameOver()) return { valid: false };

  const legalMoves = chess.moves();
  if (legalMoves.length < 2) return { valid: false };

  return { valid: true, chess };
}

/**
 * Rejects impossible or highly unrealistic game positions in puzzles:
 * - Same-color bishops for either side (impossible without underpromotion to bishop)
 * - Extra non-pawn pieces beyond starting counts (Q>1, R>2, N>2, B>2)
 * - Tripled pawns on a single file
 * - Two or more doubled pawn files for the same side
 * - Doubled pawn stacks requiring more captures than the opponent is missing pieces
 */
export function hasRealisticPieceDistribution(fen: string): { ok: boolean; reason?: string } {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return { ok: false, reason: 'invalid fen' };
  }

  const board = chess.board();
  const counts: Record<'w' | 'b', { p: number; n: number; b: number; r: number; q: number; k: number }> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  const bishops: Record<'w' | 'b', { light: number; dark: number }> = {
    w: { light: 0, dark: 0 },
    b: { light: 0, dark: 0 },
  };
  const pawnsByFile: Record<'w' | 'b', number[]> = {
    w: Array(8).fill(0),
    b: Array(8).fill(0),
  };

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq) continue;
      counts[sq.color][sq.type]++;
      if (sq.type === 'p') {
        pawnsByFile[sq.color][f]++;
      } else if (sq.type === 'b') {
        if ((r + f) % 2 === 0) bishops[sq.color].light++;
        else bishops[sq.color].dark++;
      }
    }
  }

  for (const c of ['w', 'b'] as const) {
    const label = c === 'w' ? 'White' : 'Black';
    if (bishops[c].light > 1 || bishops[c].dark > 1 || counts[c].b > 2) {
      return { ok: false, reason: `${label} has duplicate same-color bishops` };
    }
    if (counts[c].q > 1) return { ok: false, reason: `${label} has multiple queens` };
    if (counts[c].r > 2) return { ok: false, reason: `${label} has extra promoted rook` };
    if (counts[c].n > 2) return { ok: false, reason: `${label} has extra promoted knight` };

    let doubledFiles = 0;
    let extraSameFilePawns = 0;
    for (let f = 0; f < 8; f++) {
      const n = pawnsByFile[c][f];
      if (n >= 3) return { ok: false, reason: `${label} has tripled pawns on file ${String.fromCharCode(97 + f)}` };
      if (n === 2) {
        doubledFiles++;
        extraSameFilePawns++;
      }
    }
    if (doubledFiles >= 2) {
      return { ok: false, reason: `${label} has ${doubledFiles} doubled pawn files` };
    }

    const opp = c === 'w' ? 'b' : 'w';
    const oppTotal =
      counts[opp].p + counts[opp].n + counts[opp].b + counts[opp].r + counts[opp].q + counts[opp].k;
    const oppCaptured = 16 - oppTotal;
    if (extraSameFilePawns > oppCaptured) {
      return { ok: false, reason: `${label} pawn stack impossible without more captures` };
    }
  }

  return { ok: true };
}

/**
 * Checks uniqueness of the #1 best move over the #2 legal move:
 * - For forced checkmates: #2 must NOT force mate, OR #1 must force a strictly faster checkmate.
 * - For non-mates: #1 must beat #2 by at least MIN_UNIQUENESS_GAP_CP (250cp).
 */
function isMoveUniquelyWinning(
  bestScore: number,
  secondScore: number
): { ok: boolean; bestIsMate: boolean; gap: number } {
  const bestIsMate = bestScore >= MATE_THRESHOLD;
  const secondIsMate = secondScore >= MATE_THRESHOLD;
  const gap = bestScore - secondScore;

  if (bestIsMate) {
    if (!secondIsMate) {
      return { ok: true, bestIsMate: true, gap: 9999 };
    }
    const bestMateMoves = mateMovesFromScore(bestScore) ?? 99;
    const secondMateMoves = mateMovesFromScore(secondScore) ?? 99;
    // Strictly faster mate (at least 1 full move / 2 plies faster)
    if (bestMateMoves < secondMateMoves) {
      return { ok: true, bestIsMate: true, gap };
    }
    return { ok: false, bestIsMate: true, gap };
  }

  return {
    ok: gap >= MIN_UNIQUENESS_GAP_CP,
    bestIsMate: false,
    gap,
  };
}

/**
 * Checks uniqueness for defensive / draw-saving puzzles:
 * - Best move must save the game (not getting mated, eval >= -140cp, not already crushing mate)
 * - Second-best move must lose decisively (<= -260cp or gets mated) with >= 260cp gap
 */
function isMoveUniquelySaving(
  bestScore: number,
  secondScore: number
): { ok: boolean; gap: number } {
  if (bestScore >= MATE_THRESHOLD) {
    return { ok: false, gap: 0 };
  }
  const gap = bestScore - secondScore;
  const holdsGame = bestScore >= DRAW_SAVE_MIN_BEST_CP && bestScore <= DRAW_SAVE_MAX_BEST_CP;
  const secondLoses = secondScore <= -260;
  return {
    ok: holdsGame && secondLoses && gap >= DRAW_SAVE_MIN_GAP_CP,
    gap,
  };
}

/**
 * Checks whether every legal opponent reply from `fen` immediately leads to stalemate,
 * insufficient material, or draw (e.g., desperado Queen/Rook sacrifice forcing stalemate).
 */
export function opponentAllRepliesForceDraw(fen: string): boolean {
  let sim: Chess;
  try {
    sim = new Chess(fen);
  } catch {
    return false;
  }
  if (sim.isStalemate() || sim.isInsufficientMaterial() || sim.isDraw()) {
    return true;
  }
  const replies = sim.moves({ verbose: true });
  if (replies.length === 0 || replies.length > 6) return false;
  for (const r of replies) {
    const copy = new Chess(fen);
    copy.move({ from: r.from, to: r.to, promotion: r.promotion as PromotionPiece | undefined });
    if (!copy.isStalemate() && !copy.isInsufficientMaterial() && !copy.isDraw()) {
      return false;
    }
  }
  return true;
}

/**
 * Synthesizes a realistic, strictly legal preceding opponent move (`preSetupFen` + `setupMove`)
 * for crafted puzzles so the board animates the opponent's last move like a real game.
 */
export function synthesizeOpponentSetupMove(
  fen: string,
  solutionFirstTo?: string
): { preSetupFen: string; setupMove: PuzzleMove } | null {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 2) return null;
  // Don't synthesize a reverse move when castling rights or en-passant are active
  if (parts[2] && parts[2] !== '-') return null;
  if (parts[3] && parts[3] !== '-') return null;

  const solverTurn = parts[1] as Side;
  const oppTurn: Side = solverTurn === 'w' ? 'b' : 'w';
  const rows = parts[0].split('/');
  if (rows.length !== 8) return null;

  const grid: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        f += Number(ch);
      } else {
        if (f < 8) grid[r][f] = ch;
        f++;
      }
    }
  }

  const isOppPiece = (ch: string | null): ch is string => {
    if (!ch) return false;
    return oppTurn === 'w' ? ch >= 'A' && ch <= 'Z' : ch >= 'a' && ch <= 'z';
  };

  const toAlg = (r: number, f: number) => String.fromCharCode(97 + f) + String(8 - r);
  const gridToFen = (turn: Side): string => {
    const outRows: string[] = [];
    for (let r = 0; r < 8; r++) {
      let s = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const cell = grid[r][f];
        if (!cell) {
          empty++;
        } else {
          if (empty > 0) {
            s += String(empty);
            empty = 0;
          }
          s += cell;
        }
      }
      if (empty > 0) s += String(empty);
      outRows.push(s);
    }
    return `${outRows.join('/')} ${turn} - - 0 1`;
  };

  const targetHash = normalizeFenHash(fen);
  const fastPre = new FastBoard();
  const solverColorNum = solverTurn === 'w' ? 1 : -1;
  const oppColorNum = oppTurn === 'w' ? 1 : -1;
  const candidates: Array<{
    score: number;
    preSetupFen: string;
    fromSq: string;
    toSq: string;
  }> = [];

  const tryCandidate = (
    fromR: number,
    fromF: number,
    toR: number,
    toF: number,
    piece: string,
    dist: number
  ) => {
    if (fromR < 0 || fromR > 7 || fromF < 0 || fromF > 7) return;
    if (grid[fromR][fromF] !== null) return;
    const lower = piece.toLowerCase();
    if (lower === 'p' && (fromR === 0 || fromR === 7)) return;

    // Move piece backwards temporarily
    grid[toR][toF] = null;
    grid[fromR][fromF] = piece;
    const preFen = gridToFen(oppTurn);
    // Restore grid immediately
    grid[fromR][fromF] = null;
    grid[toR][toF] = piece;

    if (!fastPre.loadFen(preFen)) return;
    // Side NOT to move in preFen (solverTurn) must NOT be in check!
    if (fastPre.inCheck(solverColorNum)) return;
    if (fastPre.isInsufficientMaterial()) return;

    const from0x88 = (fromR << 4) | fromF;
    const to0x88 = (toR << 4) | toF;
    const oppInCheck = fastPre.inCheck(oppColorNum);
    if (!fastPre.makeMove(encodeMove(from0x88, to0x88, 0, 0))) return;

    const fromSq = toAlg(fromR, fromF);
    const toSq = toAlg(toR, toF);

    // Score realism of the opponent's last move
    let score = Math.random() * 18;
    if (!oppInCheck) score += 40; // Prefer natural non-forced move
    if (lower === 'q' || lower === 'r' || lower === 'b' || lower === 'n') {
      score += 36;
    } else if (lower === 'p') {
      score += 18;
    } else {
      score += 6;
    }
    if (solutionFirstTo && toSq === solutionFirstTo) {
      score += 32; // Opponent just placed a piece onto the tactical target square
    }
    if (dist >= 1 && dist <= 3) {
      score += 18;
    }

    candidates.push({
      score,
      preSetupFen: preFen,
      fromSq,
      toSq,
    });
  };

  const KNIGHT_D: Array<[number, number]> = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  const KING_D: Array<[number, number]> = [
    [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1],
  ];
  const BISHOP_D: Array<[number, number]> = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_D: Array<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = grid[r][f];
      if (!isOppPiece(piece)) continue;
      const lower = piece.toLowerCase();

      if (lower === 'p') {
        const stepBack = oppTurn === 'w' ? 1 : -1;
        const prev1 = r + stepBack;
        if (prev1 >= 1 && prev1 <= 6 && grid[prev1][f] === null) {
          tryCandidate(prev1, f, r, f, piece, 1);
          const doubleRank = oppTurn === 'w' ? 4 : 3;
          const prev2 = r + stepBack * 2;
          if (r === doubleRank && prev2 >= 1 && prev2 <= 6 && grid[prev2][f] === null) {
            tryCandidate(prev2, f, r, f, piece, 2);
          }
        }
      } else if (lower === 'n') {
        for (const [dr, df] of KNIGHT_D) {
          tryCandidate(r + dr, f + df, r, f, piece, 2);
        }
      } else if (lower === 'k') {
        for (const [dr, df] of KING_D) {
          tryCandidate(r + dr, f + df, r, f, piece, 1);
        }
      } else {
        const dirs =
          lower === 'b'
            ? BISHOP_D
            : lower === 'r'
              ? ROOK_D
              : [...BISHOP_D, ...ROOK_D];
        for (const [dr, df] of dirs) {
          for (let dist = 1; dist <= 5; dist++) {
            const nr = r + dr * dist;
            const nf = f + df * dist;
            if (nr < 0 || nr > 7 || nf < 0 || nf > 7) break;
            if (grid[nr][nf] !== null) break;
            tryCandidate(nr, nf, r, f, piece, dist);
          }
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);

  // Only instantiate chess.js for the top-scoring candidate (falling back if needed)
  for (const c of candidates) {
    let preChess: Chess;
    try {
      preChess = new Chess(c.preSetupFen);
    } catch {
      continue;
    }
    if (preChess.isGameOver()) continue;
    let applied: Move | null = null;
    try {
      applied = preChess.move({ from: c.fromSq, to: c.toSq });
    } catch {
      continue;
    }
    if (!applied) continue;
    if (normalizeFenHash(preChess.fen()) !== targetHash) continue;
    return {
      preSetupFen: c.preSetupFen,
      setupMove: toPuzzleMove(applied),
    };
  }

  return null;
}

export interface ValidateCandidateOptions {
  fen: string;
  preSetupFen?: string;
  setupUci?: string;
  motifHint: string;
  motifKey?: string;
  source: PuzzleSource;
  searchDepth: number;
  maxPlayerMoves?: number;
  preferredDifficulty?: Difficulty;
  /** Optional list of canonical intended first-move UCIs (e.g. ["g3g7"]). If set, #1 must match. */
  expectedFirstMoveUcis?: string[];
  /** Allow starting material deficit deeper than -200cp for explicit sacrifice/endgame-promo motifs */
  allowStartingDeficit?: boolean;
  /** 'win' (default) or 'draw-save' for defensive/stalemate/perpetual puzzles */
  goal?: PuzzleGoal;
}

/**
 * Mandatory validation & extraction gate for EVERY generated puzzle.
 * Verifies:
 * 1. Strict chess.js legality
 * 2. Starting material balance within [-200, +200] cp (never up > 200cp; deficit allowed for sacrifices & draw-saves)
 * 3. Deep alpha-beta + 4-ply quiescence verification (Easy >=4, Medium >=6, Hard >=6-8)
 * 4. #1 move matches intended motif (when specified) and is uniquely best
 *    - Win mode: >= +250cp gap over #2 (or faster forced mate)
 *    - Draw-Save mode: holds draw/stalemate/perpetual while #2 loses by >= 260cp (or gets mated)
 * 5. EVERY solver move along the PV maintains uniqueness
 * 6. EVERY opponent reply is the engine's objectively strongest defensive reply
 * 7. Win mode NEVER ends on a non-mate check or draw/stalemate; NEVER allows opponent mate-in-1
 * 8. Automatically synthesizes a legal opponent setup blunder move when none is supplied
 */
export function validateAndBuildPuzzle(opts: ValidateCandidateOptions): Puzzle | null {
  const legality = isStrictlyLegalPosition(opts.fen);
  if (!legality.valid || !legality.chess) return null;

  const realism = hasRealisticPieceDistribution(opts.fen);
  if (!realism.ok) return null;

  const startChess = legality.chess;
  const solverTurn = startChess.turn() as Side;
  const goal: PuzzleGoal = opts.goal ?? 'win';
  const isDrawSave = goal === 'draw-save';

  const fastStart = new FastBoard(opts.fen);
  const pieceCount = fastStart.countPieces();
  const initialMaterial = fastStart.materialBalance();

  // Sanitize starting material imbalance:
  // Never start with solver already up more than +200cp (and <= +150cp for draw-save)!
  if (initialMaterial > (isDrawSave ? 150 : MAX_STARTING_MATERIAL_ADV_CP)) {
    return null;
  }
  if (!isDrawSave && !opts.allowStartingDeficit && initialMaterial < MAX_STARTING_MATERIAL_DEF_CP) {
    return null;
  }

  // Reject positions where the solver's king is already exposed to a trivial illegal state
  const verifyDepth = resolveVerificationDepth(
    opts.preferredDifficulty,
    opts.searchDepth,
    pieceCount
  );

  // Validate optional setup move metadata
  let setupMove: PuzzleMove | undefined;
  let preSetupFen: string | undefined;
  if (opts.preSetupFen && opts.setupUci && hasRealisticPieceDistribution(opts.preSetupFen).ok) {
    try {
      const preChess = new Chess(opts.preSetupFen);
      const applied = applyUci(preChess, opts.setupUci);
      if (applied && normalizeFenHash(preChess.fen()) === normalizeFenHash(opts.fen)) {
        setupMove = toPuzzleMove(applied);
        preSetupFen = opts.preSetupFen;
      }
    } catch {
      // Ignore invalid setup metadata
    }
  }

  // Step 1: Evaluate ALL legal root moves using upgraded iterative deepening + quiescence search
  const rootBudget = verifyDepth >= 6 ? 1800000 : 900000;
  const rootAnalysis = analyzeRootMoves(opts.fen, verifyDepth, rootBudget);
  if (!rootAnalysis || rootAnalysis.aborted || !rootAnalysis.secondBestMove) {
    return null;
  }

  const best = rootAnalysis.bestMove;
  const second = rootAnalysis.secondBestMove;

  // Enforce strict motif match: if the template specified its intended first move(s),
  // require the #1 best move to match!
  if (opts.expectedFirstMoveUcis && opts.expectedFirstMoveUcis.length > 0) {
    if (!opts.expectedFirstMoveUcis.includes(best.uci)) {
      return null;
    }
  }

  let bestIsMate = false;
  let rootGap = 0;

  if (isDrawSave) {
    const saveUnique = isMoveUniquelySaving(best.score, second.score);
    if (!saveUnique.ok) {
      return null;
    }
    rootGap = saveUnique.gap;
  } else {
    // Enforce strict uniqueness on move 1 (>= +250cp gap or strictly faster forced mate)
    const rootUnique = isMoveUniquelyWinning(best.score, second.score);
    if (!rootUnique.ok) {
      return null;
    }
    bestIsMate = rootUnique.bestIsMate;
    rootGap = rootUnique.gap;
    if (!bestIsMate && best.score < Math.max(300, initialMaterial + MIN_TERMINATION_GAIN_CP)) {
      return null;
    }
  }

  const firstMoveFromSq = moveFrom(best.move);
  const firstMoveToSq = moveTo(best.move);
  const movedPieceType = Math.abs(fastStart.board[firstMoveFromSq]);
  const capturedPieceType = Math.abs(fastStart.board[firstMoveToSq]);

  // Expand forced mates to checkmate (up to 4 player moves) and non-mate tactics up to maxPlayerMoves + 1
  // so a fork check (e.g. 1. Nc7+) can always resolve its quiet capture (2. Nxa8) instead of truncating on +!
  const expectedMateDepth = bestIsMate ? mateMovesFromScore(best.score) : null;
  const baseMaxMoves = opts.maxPlayerMoves ?? 3;
  const maxPlayerMoves =
    expectedMateDepth !== null
      ? Math.min(4, Math.max(baseMaxMoves, expectedMateDepth))
      : Math.min(4, Math.max(baseMaxMoves, 2));

  const simChess = new Chess(opts.fen);
  const seenLineFens = new Set<string>([normalizeFenHash(opts.fen)]);
  const solution: PuzzleMove[] = [];

  // Commit solver move #1
  const firstApplied = applyUci(simChess, best.uci);
  if (!firstApplied) return null;
  solution.push(toPuzzleMove(firstApplied));

  const firstMoveIsCheck = simChess.inCheck();
  const firstMoveIsCapture = Boolean(firstApplied.captured);
  const firstMoveIsQuiet = !firstMoveIsCheck && !firstMoveIsCapture && !firstApplied.promotion;
  let hasUnderpromotion = Boolean(firstApplied.promotion && firstApplied.promotion !== 'q');

  // Sacrifice detection
  let firstMoveIsSacrifice = false;
  if (!simChess.isCheckmate()) {
    const oppReplies = simChess.moves({ verbose: true });
    const canLegallyCaptureMoved = oppReplies.some(
      (m) => m.to === firstApplied.to && Boolean(m.captured)
    );
    if (
      canLegallyCaptureMoved &&
      PIECE_VALUES[movedPieceType] > PIECE_VALUES[capturedPieceType] + 120
    ) {
      firstMoveIsSacrifice = true;
    }
  }

  // Reject if immediate move walks into stalemate / draw (unless this IS a draw-save puzzle!)
  let drawSaveTerminated = false;
  let perpetualRepeated = false;
  if (simChess.isDraw() || simChess.isStalemate() || simChess.isInsufficientMaterial()) {
    if (isDrawSave) {
      drawSaveTerminated = true;
    } else {
      return null;
    }
  }

  // Reject if move #1 allows opponent an immediate mate-in-1 (e.g. accidental Re8#)
  if (!simChess.isCheckmate() && !drawSaveTerminated && hasMateInOne(simChess.fen())) {
    return null;
  }

  if (isDrawSave && !drawSaveTerminated && opponentAllRepliesForceDraw(simChess.fen())) {
    drawSaveTerminated = true;
  }

  seenLineFens.add(normalizeFenHash(simChess.fen()));

  let playerMovesCount = 1;
  let currentDepth = Math.max(4, verifyDepth - 1);
  let lastVerifiedSolverScore = best.score;

  // Helper to check if a non-checkmate position is a clean, quiet winning termination
  const canTerminateNonMate = (fenAfterSolverMove: string, solverMoveCount: number): boolean => {
    const checkChess = new Chess(fenAfterSolverMove);
    // Rule 3: NEVER end on a non-mate check!
    if (checkChess.inCheck() && !checkChess.isCheckmate()) return false;
    if (checkChess.isGameOver()) return checkChess.isCheckmate();
    // Reject if opponent has ANY mate-in-1 right after solution ends
    if (hasMateInOne(fenAfterSolverMove)) return false;

    // Verify with opponent's strongest reply (including quiescence!)
    const replyDepth = Math.max(4, Math.min(5, verifyDepth - 1));
    const oppCheck = analyzeRootMoves(fenAfterSolverMove, replyDepth, 700000);
    if (!oppCheck || oppCheck.aborted) return false;

    // Reject if opponent has ANY forced mate or counter-attack winning back the game
    const oppScore = oppCheck.bestMove.score;
    if (oppScore >= MATE_THRESHOLD) return false;

    const solverScoreAfterBestReply = -oppScore;
    if (solverScoreAfterBestReply < MIN_TERMINATION_GAIN_CP) return false;
    if (solverScoreAfterBestReply < initialMaterial + MIN_TERMINATION_GAIN_CP) return false;

    // Check material gain after opponent's best reply (quiet position check)
    const afterBoard = new FastBoard(fenAfterSolverMove);
    const matAfterSolver = -afterBoard.materialBalance(); // flip from opp perspective to solver
    // If solver just grabbed a piece and opponent's best move doesn't immediately recapture >= piece value,
    // verify solver is clearly up >= +300cp in both eval and secured material (or wait for next move if still mid-tactic)
    if (solverMoveCount >= 1 && matAfterSolver >= initialMaterial + MIN_TERMINATION_GAIN_CP) {
      return true;
    }

    // Also allow clean quiet tactical wins (e.g. trapped queen / unstoppable promotion) where eval after best reply is huge
    if (solverScoreAfterBestReply >= initialMaterial + 450 && solverMoveCount >= 1) {
      return true;
    }

    return false;
  };

  // Helper to check if a draw-save puzzle has cleanly achieved its saving objective
  const canTerminateDrawSave = (fenAfterSolverMove: string): boolean => {
    const checkChess = new Chess(fenAfterSolverMove);
    if (
      checkChess.isStalemate() ||
      checkChess.isInsufficientMaterial() ||
      checkChess.isDraw()
    ) {
      return true;
    }
    if (opponentAllRepliesForceDraw(fenAfterSolverMove)) {
      return true;
    }
    if (hasMateInOne(fenAfterSolverMove)) return false;
    if (checkChess.inCheck()) {
      return perpetualRepeated;
    }

    const replyDepth = Math.max(4, Math.min(5, verifyDepth - 1));
    const oppCheck = analyzeRootMoves(fenAfterSolverMove, replyDepth, 700000);
    if (!oppCheck || oppCheck.aborted) return false;
    const oppScore = oppCheck.bestMove.score;
    if (oppScore >= MATE_THRESHOLD) return false;

    const solverScoreAfterBestReply = -oppScore;
    return solverScoreAfterBestReply >= DRAW_SAVE_MIN_BEST_CP;
  };

  // Walk forward verifying EVERY opponent reply (strongest defense) and EVERY solver move (unique #1)
  let terminalVerified = false;
  while (!simChess.isGameOver() && !drawSaveTerminated) {
    const curFen = simChess.fen();

    if (isDrawSave) {
      if (playerMovesCount >= (opts.maxPlayerMoves ?? 1) && canTerminateDrawSave(curFen)) {
        drawSaveTerminated = true;
        terminalVerified = true;
        break;
      }
    } else if (!bestIsMate && !simChess.inCheck()) {
      // Allow immediate termination on 1-move clean tactics if requested maxPlayerMoves === 1
      if (playerMovesCount >= (opts.maxPlayerMoves ?? 1)) {
        if (canTerminateNonMate(curFen, playerMovesCount)) {
          terminalVerified = true;
          break;
        }
      }
    }

    // Stop if we've reached our maxPlayerMoves cap
    if (playerMovesCount >= maxPlayerMoves) {
      break;
    }

    // Opponent turn: ALWAYS choose the objectively strongest defensive reply!
    const oppDepth = Math.max(4, currentDepth);
    const oppAnalysis = analyzeRootMoves(curFen, oppDepth, 900000);
    if (!oppAnalysis || oppAnalysis.aborted) return null;

    // Reject if opponent has a forced counter-mate!
    if (oppAnalysis.bestMove.score >= MATE_THRESHOLD) return null;

    const oppMove = applyUci(simChess, oppAnalysis.bestMove.uci);
    if (!oppMove) return null;

    const fenAfterOpp = simChess.fen();
    const hashAfterOpp = normalizeFenHash(fenAfterOpp);
    if (!isDrawSave && (seenLineFens.has(hashAfterOpp) || simChess.isDraw() || simChess.isThreefoldRepetition())) {
      return null;
    }
    if (isDrawSave && (simChess.isStalemate() || simChess.isInsufficientMaterial() || simChess.isDraw())) {
      // Opponent's objectively best reply walked into stalemate/draw -> undo so solution ends on solver's move
      simChess.undo();
      drawSaveTerminated = true;
      break;
    }
    seenLineFens.add(hashAfterOpp);

    if (simChess.isCheckmate()) {
      // Opponent counter-mated solver!
      return null;
    }
    if (simChess.isStalemate()) return null;

    // Solver turn: verify #1 best move AND strict uniqueness
    const followDepth = Math.max(4, currentDepth - 1);
    const playerAnalysis = analyzeRootMoves(fenAfterOpp, followDepth, 900000);
    if (!playerAnalysis || playerAnalysis.aborted) return null;

    const pBest = playerAnalysis.bestMove;
    const pSecond = playerAnalysis.secondBestMove;

    if (isDrawSave) {
      if (pSecond) {
        const pSave = isMoveUniquelySaving(pBest.score, pSecond.score);
        if (!pSave.ok) {
          if (canTerminateDrawSave(curFen)) {
            simChess.undo();
            drawSaveTerminated = true;
            terminalVerified = true;
            break;
          }
          return null;
        }
      } else if (pBest.score < DRAW_SAVE_MIN_BEST_CP) {
        return null;
      }
    } else {
      if (pSecond) {
        const pUnique = isMoveUniquelyWinning(pBest.score, pSecond.score);
        if (!pUnique.ok) {
          if (bestIsMate) return null;
          // For non-mate tactics, if previous position (curFen) was already a clean quiet winning termination, stop there!
          if (canTerminateNonMate(curFen, playerMovesCount)) {
            simChess.undo();
            terminalVerified = true;
            break;
          }
          return null;
        }
      } else if (bestIsMate && pBest.score < MATE_THRESHOLD) {
        return null;
      }

      if (bestIsMate && pBest.score < MATE_THRESHOLD) {
        return null;
      }

      if (!bestIsMate && pBest.score < MIN_TERMINATION_GAIN_CP) {
        return null;
      }
    }

    const playerFollow = applyUci(simChess, pBest.uci);
    if (!playerFollow) return null;

    const fenAfterPlayer = simChess.fen();
    const hashAfterPlayer = normalizeFenHash(fenAfterPlayer);
    const repeatedNow = seenLineFens.has(hashAfterPlayer);

    if (isDrawSave) {
      if (!simChess.isCheckmate() && !simChess.isStalemate() && hasMateInOne(fenAfterPlayer)) {
        return null;
      }
      solution.push(toPuzzleMove(oppMove));
      solution.push(toPuzzleMove(playerFollow));
      playerMovesCount++;
      lastVerifiedSolverScore = pBest.score;

      if (
        repeatedNow ||
        simChess.isStalemate() ||
        simChess.isDraw() ||
        simChess.isInsufficientMaterial() ||
        opponentAllRepliesForceDraw(fenAfterPlayer)
      ) {
        if (repeatedNow) perpetualRepeated = true;
        drawSaveTerminated = true;
        break;
      }
      seenLineFens.add(hashAfterPlayer);
      currentDepth = Math.max(4, currentDepth - 1);
      continue;
    }

    if (repeatedNow || simChess.isDraw() || simChess.isThreefoldRepetition()) {
      return null;
    }
    seenLineFens.add(hashAfterPlayer);

    // Reject if this solver move walks into mate-in-1!
    if (!simChess.isCheckmate() && hasMateInOne(fenAfterPlayer)) {
      return null;
    }

    solution.push(toPuzzleMove(oppMove));
    solution.push(toPuzzleMove(playerFollow));
    playerMovesCount++;
    lastVerifiedSolverScore = pBest.score;

    if (playerFollow.promotion && playerFollow.promotion !== 'q') {
      hasUnderpromotion = true;
    }

    if (playerMovesCount === 2 && oppMove.captured && oppMove.to === firstApplied.to) {
      const movedVal = firstApplied.promotion
        ? (PIECE_CP[firstApplied.promotion] ?? PIECE_VALUES[movedPieceType])
        : PIECE_VALUES[movedPieceType];
      if (movedVal > PIECE_VALUES[capturedPieceType] + 120) {
        firstMoveIsSacrifice = true;
      }
    }

    currentDepth = Math.max(4, currentDepth - 1);
  }

  // Ensure solution ends on a solver move (odd length)
  if (solution.length % 2 === 0) {
    solution.pop();
  }
  if (solution.length === 0) return null;

  const isMate = simChess.isCheckmate();

  if (isDrawSave) {
    // Draw-save puzzles must cleanly achieve stalemate, perpetual check, or quiet survival
    if (isMate) return null;
    if (!terminalVerified && !canTerminateDrawSave(simChess.fen())) {
      return null;
    }
  } else {
    // Rule 3A: Never emit a truncated forced-mate line
    if (bestIsMate && !isMate) {
      return null;
    }

    // Rule 3B: NEVER end a puzzle on a non-mate check!
    if (!isMate && simChess.inCheck()) {
      return null;
    }

    // Rule 3C: Never end on a draw / stalemate
    if (!isMate && simChess.isGameOver()) {
      return null;
    }

    // Rule 3D: Final safety check — NO immediate opponent checkmate after solution ends!
    if (!isMate && hasMateInOne(simChess.fen())) {
      return null;
    }

    // Rule 3E: Non-mate puzzles MUST terminate cleanly winning by >= +300cp over starting eval
    if (!isMate) {
      if (!terminalVerified && !canTerminateNonMate(simChess.fen(), playerMovesCount)) {
        return null;
      }
    }
  }

  // Synthesize a realistic opponent setup blunder move if none was provided
  if (!preSetupFen || !setupMove) {
    const synthSetup = synthesizeOpponentSetupMove(opts.fen, solution[0]?.to);
    if (synthSetup) {
      preSetupFen = synthSetup.preSetupFen;
      setupMove = synthSetup.setupMove;
    }
  }

  // Count plausible distractors
  let plausibleDistractors = 0;
  const verboseRootMoves = startChess.moves({ verbose: true });
  const bestUci = best.uci;
  for (let i = 0; i < rootAnalysis.allMoves.length; i++) {
    const rm = rootAnalysis.allMoves[i];
    if (rm.uci === bestUci) continue;
    const vm = verboseRootMoves.find(
      (m) => m.from + m.to + (m.promotion ?? '') === rm.uci
    );
    const isTacticalDistractor = Boolean(vm && (vm.captured || vm.san.includes('+')));
    const isReasonableScore = !rm.isUpperBound && rm.score > -250;
    if (isTacticalDistractor || isReasonableScore) {
      plausibleDistractors++;
    }
  }

  const metrics: PuzzleMetrics = {
    playerMovesCount,
    isMate,
    mateIn: isMate ? playerMovesCount : null,
    isDrawSave,
    bestScore: lastVerifiedSolverScore,
    secondBestScore: second.score,
    scoreGap: isMate ? 9999 : rootGap,
    firstMoveIsCheck,
    firstMoveIsCapture,
    firstMoveIsQuiet,
    firstMoveIsSacrifice,
    hasUnderpromotion,
    plausibleDistractors: Math.min(8, plausibleDistractors),
    pieceCount,
  };

  const { elo, difficulty, depthLabel } = gradePuzzle(metrics);
  const motif = refineMotifLabel(opts.motifHint, metrics, solution);
  const motifKey = opts.motifKey ?? (opts.source === 'self-play' ? 'self_play' : motif.toLowerCase());
  const fenHash = normalizeFenHash(opts.fen);

  return {
    id: `${difficulty}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    fen: opts.fen,
    preSetupFen,
    setupMove,
    turn: solverTurn,
    solution,
    difficulty,
    elo,
    motif,
    motifKey,
    depthLabel,
    goal,
    source: opts.source,
    fenHash,
    metrics,
  };
}

function refineMotifLabel(hint: string, metrics: PuzzleMetrics, solution: PuzzleMove[]): string {
  const lower = hint.toLowerCase();
  if (metrics.isDrawSave) {
    if (lower.includes('stalemate')) return 'Stalemate Swindle';
    if (lower.includes('perpetual')) return 'Perpetual Check';
    if (lower.includes('fortress')) return 'Fortress Defense';
    if (lower.includes('defensive resource')) return 'Defensive Resource';
    if (lower.includes('opposition') || lower.includes('endgame')) return 'Endgame Defense';
    return 'Defensive Save';
  }
  if (metrics.hasUnderpromotion) {
    return metrics.isMate ? 'Underpromotion Mate' : 'Underpromotion';
  }
  if (lower.includes('boden')) return "Boden's Mate";
  if (lower.includes('opera') || lower.includes('corridor')) return 'Corridor Mate';
  if (lower.includes('epaulette')) return 'Epaulette Mate';
  if (lower.includes('dovetail')) return 'Dovetail Mate';
  if (lower.includes('swallow')) return "Swallow's Tail Mate";
  if (lower.includes('lolli')) return "Lolli's Mate";
  if (lower.includes('pillsbury')) return "Pillsbury's Mate";
  if (lower.includes('damiano')) return "Damiano's Mate";
  if (lower.includes('hook')) return 'Hook Mate';
  if (lower.includes('opening trap')) return 'Opening Trap';
  if (lower.includes('greedy capture') || lower.includes('poisoned')) return 'Greedy Capture';
  if (lower.includes('weak diagonal')) return 'Weak Diagonal';
  if (lower.includes('zwischenzug')) return 'Zwischenzug';
  if (lower.includes('desperado')) return 'Desperado';
  if (lower.includes('x-ray') || lower.includes('xray')) return 'X-Ray Attack';
  if (lower.includes('cross-pin') || lower.includes('cross pin') || lower.includes('counter-pin')) return 'Cross-Pin';
  if (lower.includes('interference') || lower.includes('novotny')) return 'Interference';
  if (lower.includes('defensive resource')) return 'Defensive Resource';
  if (lower.includes('clearance')) return 'Clearance Sacrifice';
  if (lower.includes('breakthrough')) return 'Pawn Breakthrough';
  if (lower.includes('trapped')) return 'Trapped Piece';
  if (lower.includes('decoy')) return 'Decoy & Fork';
  if (lower.includes('deflection')) return 'Deflection';
  if (lower.includes('overloaded')) return 'Overloaded Defender';
  if (lower.includes('removing')) return 'Removing Defender';
  if (lower.includes('discovered')) return 'Discovered Attack';
  if (lower.includes('skewer')) return hint;
  if (lower.includes('pin')) return 'Pin';
  if (lower.includes('double threat')) return 'Double Threat';
  if (lower.includes('quiet threat')) return 'Quiet Threat';
  if (lower.includes('quiet') && metrics.firstMoveIsQuiet) return 'Quiet Forcing Move';

  if (metrics.isMate && metrics.mateIn !== null) {
    if (lower.includes('back-rank')) return 'Back-Rank Mate';
    if (lower.includes('smothered')) return 'Smothered Mate';
    if (lower.includes('anastasia')) return "Anastasia's Mate";
    if (lower.includes('arabian')) return 'Arabian Mate';
    if (lower.includes('greek')) return 'Greek Gift Mate';
    if (lower.includes('double check')) return 'Double Check Mate';
    if (metrics.firstMoveIsSacrifice) return `Sacrifice & Mate in ${metrics.mateIn}`;
    return `Mate in ${metrics.mateIn}`;
  }
  if (solution[0]?.promotion) return 'Promotion Tactic';
  if (metrics.firstMoveIsSacrifice) return 'Tactical Sacrifice';
  if (metrics.firstMoveIsQuiet && metrics.playerMovesCount >= 2) return 'Quiet Threat';
  return hint;
}
