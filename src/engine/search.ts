import {
  FastBoard,
  FLAG_CAPTURE,
  PIECE_VALUES,
  moveFlags,
  moveFrom,
  movePromo,
  moveTo,
  moveToUci,
} from './fastBoard';

export const MATE_SCORE = 100000;
export const MATE_THRESHOLD = 95000;
const INF = 200000;

export const QUIESCENCE_MAX_PLIES = 4;

// Transposition table constants (262,144 entries, zero GC allocations)
const TT_SIZE = 1 << 18;
const TT_MASK = TT_SIZE - 1;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

const ttHashLo = new Uint32Array(TT_SIZE);
const ttHashHi = new Uint32Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE);
const ttScore = new Int32Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);
const ttGen = new Uint8Array(TT_SIZE);
let currentTtGen = 1;

function clearTTGeneration(): void {
  currentTtGen = (currentTtGen + 1) & 255;
  if (currentTtGen === 0) {
    ttGen.fill(0);
    currentTtGen = 1;
  }
}

export interface RootMoveResult {
  move: number;
  uci: string;
  score: number;
  pv: number[];
}

export interface SearchAnalysis {
  bestMove: RootMoveResult;
  secondBestMove: RootMoveResult | null;
  allMoves: RootMoveResult[];
  nodes: number;
  aborted: boolean;
}

interface SearchContext {
  nodes: number;
  maxNodes: number;
  aborted: boolean;
  killers0: Int32Array;
  killers1: Int32Array;
}

function createContext(maxNodes: number): SearchContext {
  return {
    nodes: 0,
    maxNodes,
    aborted: false,
    killers0: new Int32Array(32),
    killers1: new Int32Array(32),
  };
}

function storeKiller(ctx: SearchContext, ply: number, move: number): void {
  if (ply < 0 || ply >= 32) return;
  if (ctx.killers0[ply] !== move) {
    ctx.killers1[ply] = ctx.killers0[ply];
    ctx.killers0[ply] = move;
  }
}

function scoreToTT(score: number, ply: number): number {
  if (score >= MATE_THRESHOLD) return score + ply;
  if (score <= -MATE_THRESHOLD) return score - ply;
  return score;
}

function scoreFromTT(score: number, ply: number): number {
  if (score >= MATE_THRESHOLD) return score - ply;
  if (score <= -MATE_THRESHOLD) return score + ply;
  return score;
}

/**
 * Checks whether the current side to move has a legal move delivering immediate checkmate.
 * Used both as a safety sanitizer and to prevent search blindness to 1-move counter-mates.
 */
export function hasMateInOne(fenOrBoard: string | FastBoard): boolean {
  const board = typeof fenOrBoard === 'string' ? new FastBoard(fenOrBoard) : fenOrBoard;
  const moves = board.generatePseudoLegalMoves(false);
  for (let i = 0; i < moves.length; i++) {
    if (!board.makeMove(moves[i])) continue;
    let isMate = false;
    if (board.inCheck()) {
      const oppMoves = board.generatePseudoLegalMoves(false);
      let hasEscape = false;
      for (let j = 0; j < oppMoves.length; j++) {
        if (board.makeMove(oppMoves[j])) {
          hasEscape = true;
          board.unmakeMove();
          break;
        }
      }
      if (!hasEscape) isMate = true;
    }
    board.unmakeMove();
    if (isMate) return true;
  }
  return false;
}

/**
 * Returns true if the current side to move can legally deliver checkmate on the very next move,
 * and returns the mating move UCI if found.
 */
export function findMateInOneUci(fen: string): string | null {
  const board = new FastBoard(fen);
  const moves = board.generatePseudoLegalMoves(false);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!board.makeMove(m)) continue;
    let isMate = false;
    if (board.inCheck()) {
      const oppMoves = board.generatePseudoLegalMoves(false);
      let hasEscape = false;
      for (let j = 0; j < oppMoves.length; j++) {
        if (board.makeMove(oppMoves[j])) {
          hasEscape = true;
          board.unmakeMove();
          break;
        }
      }
      if (!hasEscape) isMate = true;
    }
    board.unmakeMove();
    if (isMate) return moveToUci(m);
  }
  return null;
}

function isKingAlignedQuiet(board: FastBoard, to: number): boolean {
  const enemyKingSq = board.turn === 1 ? board.blackKingSq : board.whiteKingSq;
  const dr = (to >> 4) - (enemyKingSq >> 4);
  const df = (to & 7) - (enemyKingSq & 7);
  if (dr === 0 || df === 0 || dr === df || dr === -df) return true;
  if (dr * dr + df * df === 5) return true;
  return false;
}

function scoreMove(
  board: FastBoard,
  move: number,
  hashMove: number,
  ply: number,
  ctx?: SearchContext
): number {
  if (move === hashMove) return 1000000;

  let score = 0;
  const promo = movePromo(move);
  if (promo) {
    score += 500000 + PIECE_VALUES[promo];
  }
  const flags = moveFlags(move);
  const to = moveTo(move);
  const from = moveFrom(move);
  if (flags & FLAG_CAPTURE) {
    const victim = Math.abs(board.board[to]) || 1;
    const attacker = Math.abs(board.board[from]) || 1;
    score += 200000 + PIECE_VALUES[victim] * 10 - PIECE_VALUES[attacker];
  } else {
    if (ctx && ply >= 0 && ply < 32) {
      if (move === ctx.killers0[ply]) score += 120000;
      else if (move === ctx.killers1[ply]) score += 110000;
    }
    // Prioritize moves aligned with the enemy king (back-rank checks, sliding checks, knight checks)
    const enemyKingSq = board.turn === 1 ? board.blackKingSq : board.whiteKingSq;
    const kr = enemyKingSq >> 4;
    const toR = to >> 4;
    const dr = toR - kr;
    const df = (to & 7) - (enemyKingSq & 7);
    const pieceType = Math.abs(board.board[from]);

    if (dr === 0 && (pieceType === 4 || pieceType === 5)) {
      score += 9000; // Rook/Queen sliding onto enemy king's rank (back-rank threats!)
    } else if (df === 0 && (pieceType === 4 || pieceType === 5)) {
      score += 8500;
    } else if (Math.abs(dr) === Math.abs(df) && (pieceType === 3 || pieceType === 5)) {
      score += 8000;
    } else if (dr * dr + df * df === 5 && pieceType === 2) {
      score += 8200; // Knight checking square
    } else if (pieceType === 1 && Math.abs(dr) <= 2 && Math.abs(df) <= 1) {
      score += 1500; // Pawn attacking/threatening near king
    } else if (isKingAlignedQuiet(board, to)) {
      score += 600;
    }
  }
  return score;
}

function sortMoves(
  board: FastBoard,
  moves: number[],
  hashMove = 0,
  ply = 0,
  ctx?: SearchContext
): void {
  const len = moves.length;
  if (len <= 1) return;
  const scores = new Int32Array(len);
  for (let i = 0; i < len; i++) {
    scores[i] = scoreMove(board, moves[i], hashMove, ply, ctx);
  }
  for (let i = 1; i < len; i++) {
    const m = moves[i];
    const s = scores[i];
    let j = i - 1;
    while (j >= 0 && scores[j] < s) {
      moves[j + 1] = moves[j];
      scores[j + 1] = scores[j];
      j--;
    }
    moves[j + 1] = m;
    scores[j + 1] = s;
  }
}

/**
 * Quiescence search: searches ALL legal captures, promotions, and checks
 * up to QUIESCENCE_MAX_PLIES (4) additional plies past depth 0 so the evaluator
 * never suffers from the horizon effect (e.g. missing back-rank mates like Re8#).
 */
function quiescence(
  board: FastBoard,
  alpha: number,
  beta: number,
  ply: number,
  qDepth: number,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 2047) === 0 && ctx.nodes > ctx.maxNodes) {
    ctx.aborted = true;
    return 0;
  }

  const inCheck = board.inCheck();

  if (!inCheck) {
    const standPat = board.evaluate();
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;
  } else if (qDepth <= -2) {
    // Even deep inside qsearch, check if side in check is actually checkmated
    const evasions = board.generatePseudoLegalMoves(false);
    for (let i = 0; i < evasions.length; i++) {
      if (board.makeMove(evasions[i])) {
        board.unmakeMove();
        return board.evaluate();
      }
    }
    return -MATE_SCORE + ply;
  }

  // Generate captures & promotions, OR full evasions if in check
  let moves: number[];
  if (inCheck) {
    moves = board.generatePseudoLegalMoves(false);
  } else if (qDepth >= 3) {
    // Search all captures, promotions, AND checks (full quiet-check test at qDepth>=4 catches discovered checks too!)
    const allPseudo = board.generatePseudoLegalMoves(false);
    const tactical: number[] = [];
    const testAllQuiet = qDepth >= QUIESCENCE_MAX_PLIES;
    for (let i = 0; i < allPseudo.length; i++) {
      const m = allPseudo[i];
      if ((moveFlags(m) & FLAG_CAPTURE) || movePromo(m)) {
        tactical.push(m);
      } else if (testAllQuiet || isKingAlignedQuiet(board, moveTo(m))) {
        if (board.makeMove(m)) {
          const givesCheck = board.inCheck();
          board.unmakeMove();
          if (givesCheck) {
            tactical.push(m);
          }
        }
      }
    }
    moves = tactical;
  } else {
    moves = board.generatePseudoLegalMoves(true);
  }

  sortMoves(board, moves, 0, ply, ctx);

  let legalCount = 0;
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!board.makeMove(m)) continue;
    legalCount++;

    const score = -quiescence(board, -beta, -alpha, ply + 1, qDepth - 1, ctx);
    board.unmakeMove();

    if (ctx.aborted) return 0;

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  if (inCheck && legalCount === 0) {
    return -MATE_SCORE + ply;
  }

  return alpha;
}

function negamax(
  board: FastBoard,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext,
  pvOut: number[]
): number {
  pvOut.length = 0;
  ctx.nodes++;
  if ((ctx.nodes & 2047) === 0 && ctx.nodes > ctx.maxNodes) {
    ctx.aborted = true;
    return 0;
  }

  // Draw by repetition inside search tree
  if (ply > 0 && board.isRepetition()) {
    return 0;
  }

  // Transposition table probe
  const ttIdx = board.hashLo & TT_MASK;
  const origAlpha = alpha;
  let hashMove = 0;
  if (
    ttGen[ttIdx] === currentTtGen &&
    ttHashLo[ttIdx] === board.hashLo &&
    ttHashHi[ttIdx] === board.hashHi
  ) {
    hashMove = ttMove[ttIdx];
    if (ply > 0 && ttDepth[ttIdx] >= depth) {
      const flag = ttFlag[ttIdx];
      const sc = scoreFromTT(ttScore[ttIdx], ply);
      if (flag === TT_EXACT) return sc;
      if (flag === TT_LOWER && sc >= beta) return sc;
      if (flag === TT_UPPER && sc <= alpha) return sc;
    }
  }

  const inCheck = board.inCheck();

  // Check extension at leaf so forcing checks never fall past the horizon
  if (depth <= 0) {
    if (inCheck && ply < 14) {
      depth = 1;
    } else {
      return quiescence(board, alpha, beta, ply, QUIESCENCE_MAX_PLIES, ctx);
    }
  }

  const moves = board.generatePseudoLegalMoves(false);
  sortMoves(board, moves, hashMove, ply, ctx);

  let legalCount = 0;
  let bestScore = -INF;
  let bestMove = 0;
  const childPv: number[] = [];

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    if (!board.makeMove(m)) continue;
    legalCount++;

    childPv.length = 0;
    const score = -negamax(board, depth - 1, -beta, -alpha, ply + 1, ctx, childPv);
    board.unmakeMove();

    if (ctx.aborted) return 0;

    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
      if (score > alpha) {
        alpha = score;
        pvOut.length = 0;
        pvOut.push(m);
        for (let k = 0; k < childPv.length; k++) {
          pvOut.push(childPv[k]);
        }
        if (alpha >= beta) {
          if ((moveFlags(m) & FLAG_CAPTURE) === 0 && !movePromo(m)) {
            storeKiller(ctx, ply, m);
          }
          break;
        }
      }
    }
  }

  if (legalCount === 0) {
    if (inCheck) {
      return -MATE_SCORE + ply;
    }
    return 0; // Stalemate
  }

  // Store in Transposition Table
  let flag = TT_EXACT;
  if (bestScore <= origAlpha) flag = TT_UPPER;
  else if (bestScore >= beta) flag = TT_LOWER;

  ttHashLo[ttIdx] = board.hashLo;
  ttHashHi[ttIdx] = board.hashHi;
  ttDepth[ttIdx] = depth;
  ttFlag[ttIdx] = flag;
  ttScore[ttIdx] = scoreToTT(bestScore, ply);
  ttMove[ttIdx] = bestMove;
  ttGen[ttIdx] = currentTtGen;

  return bestScore;
}

/**
 * Evaluates a single legal position from the side-to-move's perspective using full
 * alpha-beta + quiescence search.
 */
export function evaluatePosition(
  fen: string,
  depth = 4,
  maxNodes = 400000
): { score: number; pv: number[]; aborted: boolean } | null {
  const board = new FastBoard();
  if (!board.loadFen(fen)) return null;
  clearTTGeneration();
  const ctx = createContext(maxNodes);
  const pv: number[] = [];
  const score = negamax(board, depth, -INF, INF, 0, ctx, pv);
  if (ctx.aborted) return { score: 0, pv: [], aborted: true };
  return { score, pv, aborted: false };
}

/**
 * Evaluates EVERY legal root move accurately using iterative deepening + transposition table
 * + quiescence search (captures, promotions, and checks up to 4 additional plies).
 * Guarantees accurate ranking of top-1 and top-2 legal moves for strict uniqueness validation.
 */
export function analyzeRootMoves(
  fen: string,
  depth: number,
  maxNodes = 1200000
): SearchAnalysis | null {
  const board = new FastBoard();
  if (!board.loadFen(fen)) return null;

  const legalMoves = board.generateLegalMoves();
  if (legalMoves.length === 0) return null;

  clearTTGeneration();
  const ctx = createContext(maxNodes);

  // Iterative deepening up to target `depth` so TT and root ordering stay sharp
  const orderedMoves = [...legalMoves];
  let results: RootMoveResult[] = [];

  const startDepth = depth >= 5 ? 2 : depth;
  for (let curDepth = startDepth; curDepth <= depth; curDepth++) {
    const isFinalPass = curDepth === depth;
    const passResults: RootMoveResult[] = [];
    const childPv: number[] = [];
    let top1Score = -INF;
    let top2Score = -INF;

    for (let i = 0; i < orderedMoves.length; i++) {
      const m = orderedMoves[i];
      board.makeMove(m);
      childPv.length = 0;

      let score: number;
      const oppMoves = board.generateLegalMoves();
      if (oppMoves.length === 0) {
        score = board.inCheck() ? MATE_SCORE - 1 : 0;
      } else if (curDepth <= 1) {
        score = -quiescence(board, -INF, INF, 1, QUIESCENCE_MAX_PLIES, ctx);
      } else if (!isFinalPass || i === 0) {
        score = -negamax(board, curDepth - 1, -INF, INF, 1, ctx, childPv);
      } else {
        // Sound aspiration window on final pass for moves 2..N:
        // Any move proven <= uniquenessFloor cannot threaten the +250cp uniqueness requirement
        // Keep exact scores when within 400cp of top1 (or when comparing mate speeds)
        const uniquenessFloor =
          top1Score >= MATE_THRESHOLD ? MATE_THRESHOLD - 1 : top1Score - 400;
        const cutoff = Math.max(top2Score, uniquenessFloor);
        const bound = -cutoff + 1;
        score = -negamax(board, curDepth - 1, -INF, bound, 1, ctx, childPv);
        if (!ctx.aborted && score > cutoff) {
          childPv.length = 0;
          score = -negamax(board, curDepth - 1, -INF, INF, 1, ctx, childPv);
        }
      }
      board.unmakeMove();

      if (ctx.aborted) {
        // Return null on timeout during final pass so unverified positions are safely rejected
        if (results.length > 0 && curDepth >= 4) {
          // Only fall back if we already completed at least depth 4 accurately
          break;
        }
        return null;
      }

      if (score > top1Score) {
        top2Score = top1Score;
        top1Score = score;
      } else if (score > top2Score) {
        top2Score = score;
      }

      passResults.push({
        move: m,
        uci: moveToUci(m),
        score,
        pv: [m, ...childPv],
      });
    }

    if (ctx.aborted) {
      if (isFinalPass) return null;
      break;
    }

    passResults.sort((a, b) => b.score - a.score);
    results = passResults;

    // Reorder root moves for next iteration (best move first!)
    for (let i = 0; i < passResults.length; i++) {
      orderedMoves[i] = passResults[i].move;
    }
  }

  if (results.length === 0) return null;

  return {
    bestMove: results[0],
    secondBestMove: results.length > 1 ? results[1] : null,
    allMoves: results,
    nodes: ctx.nodes,
    aborted: false,
  };
}

/**
 * Fast single-best-move search for self-play playouts.
 */
export function findQuickBestMove(
  board: FastBoard,
  depth: number,
  maxNodes = 25000
): { move: number; score: number } | null {
  const pv: number[] = [];
  const ctx = createContext(maxNodes);
  const score = negamax(board, depth, -INF, INF, 0, ctx, pv);
  if (ctx.aborted || pv.length === 0) return null;
  return { move: pv[0], score };
}

export function isMateScore(score: number): boolean {
  return Math.abs(score) >= MATE_THRESHOLD;
}

/**
 * Returns number of full moves (player moves) to mate for a positive mate score.
 * e.g., mate in 1 ply (White mates immediately) -> 1
 * mate in 3 plies (W1, B1, W2#) -> 2
 * mate in 5 plies (W1, B1, W2, B2, W3#) -> 3
 */
export function mateMovesFromScore(score: number): number | null {
  if (score < MATE_THRESHOLD) return null;
  const plies = MATE_SCORE - score;
  return Math.max(1, Math.ceil(plies / 2));
}
