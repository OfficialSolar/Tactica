import { Chess, Move } from 'chess.js';
import {
  Difficulty,
  PromotionPiece,
  Puzzle,
  PuzzleMetrics,
  PuzzleMove,
  PuzzleSource,
  Side,
} from '../types/chess';
import { FastBoard, moveTo, moveFrom, PIECE_VALUES } from './fastBoard';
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
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      if (sq.type === 'k') {
        if (sq.color === 'w') whiteKings++;
        else blackKings++;
      }
      if (sq.type === 'p' && (r === 0 || r === 7)) {
        return { valid: false };
      }
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) return { valid: false };

  const fast = new FastBoard();
  if (!fast.loadFen(fen)) return { valid: false };
  const opponentColor = -fast.turn;
  if (fast.inCheck(opponentColor)) return { valid: false };

  if (chess.isGameOver()) return { valid: false };

  const legalMoves = chess.moves();
  if (legalMoves.length < 2) return { valid: false };

  return { valid: true, chess };
}

function uciToChessJsMove(chess: Chess, uci: string): Move | null {
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length === 5 ? (uci[4] as PromotionPiece) : undefined;
  try {
    return chess.move({ from, to, promotion });
  } catch {
    return null;
  }
}

function toPuzzleMove(move: Move): PuzzleMove {
  const promo = move.promotion as PromotionPiece | undefined;
  return {
    uci: move.from + move.to + (promo ?? ''),
    from: move.from,
    to: move.to,
    promotion: promo,
    san: move.san,
  };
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
}

/**
 * Mandatory validation & extraction gate for EVERY generated puzzle.
 * Verifies:
 * 1. Strict chess.js legality
 * 2. Starting material balance within [-200, +200] cp (never up > 200cp!)
 * 3. Deep alpha-beta + 4-ply quiescence verification (Easy >=4, Medium >=6, Hard >=6-8)
 * 4. #1 move matches intended motif (when specified) and beats #2 by >= 250cp (or faster mate)
 * 5. EVERY solver move along the PV beats #2 by >= 250cp (or faster mate)
 * 6. EVERY opponent reply is the engine's objectively strongest defensive reply
 * 7. NEVER ends on a non-mate check; NEVER allows repetition/draw or opponent mate-in-1 threat
 * 8. Non-mate terminations finish on a quiet winning position (+300cp gain over start after best reply)
 */
export function validateAndBuildPuzzle(opts: ValidateCandidateOptions): Puzzle | null {
  const legality = isStrictlyLegalPosition(opts.fen);
  if (!legality.valid || !legality.chess) return null;

  const startChess = legality.chess;
  const solverTurn = startChess.turn() as Side;

  const fastStart = new FastBoard(opts.fen);
  const pieceCount = fastStart.countPieces();
  const initialMaterial = fastStart.materialBalance();

  // Sanitize starting material imbalance:
  // Never start with solver already up more than +200cp!
  if (initialMaterial > MAX_STARTING_MATERIAL_ADV_CP) {
    return null;
  }
  if (!opts.allowStartingDeficit && initialMaterial < MAX_STARTING_MATERIAL_DEF_CP) {
    return null;
  }

  // Reject positions where the solver's king is already exposed to a trivial illegal state
  // (and check after the first move & final move for accidental opponent mate threats)
  const verifyDepth = resolveVerificationDepth(
    opts.preferredDifficulty,
    opts.searchDepth,
    pieceCount
  );

  // Validate optional setup move metadata
  let setupMove: PuzzleMove | undefined;
  let preSetupFen: string | undefined;
  if (opts.preSetupFen && opts.setupUci) {
    try {
      const preChess = new Chess(opts.preSetupFen);
      const applied = uciToChessJsMove(preChess, opts.setupUci);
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

  // Enforce strict uniqueness on move 1 (>= +250cp gap or strictly faster forced mate)
  const rootUnique = isMoveUniquelyWinning(best.score, second.score);
  if (!rootUnique.ok) {
    return null;
  }

  const bestIsMate = rootUnique.bestIsMate;
  if (!bestIsMate && best.score < Math.max(300, initialMaterial + MIN_TERMINATION_GAIN_CP)) {
    return null;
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
  const firstApplied = uciToChessJsMove(simChess, best.uci);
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

  // Reject if immediate move walks into stalemate / draw
  if (simChess.isDraw() || simChess.isStalemate()) {
    return null;
  }

  // Reject if move #1 allows opponent an immediate mate-in-1 (e.g. accidental Re8#)
  if (!simChess.isCheckmate() && hasMateInOne(simChess.fen())) {
    return null;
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

  // Walk forward verifying EVERY opponent reply (strongest defense) and EVERY solver move (unique #1)
  while (!simChess.isGameOver()) {
    const curFen = simChess.fen();

    // Check if we can validly terminate right now (non-mate quiet winning position)
    if (!bestIsMate && !simChess.inCheck()) {
      // Allow immediate termination on 1-move clean tactics if requested maxPlayerMoves === 1
      if (playerMovesCount >= (opts.maxPlayerMoves ?? 1)) {
        if (canTerminateNonMate(curFen, playerMovesCount)) {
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

    const oppMove = uciToChessJsMove(simChess, oppAnalysis.bestMove.uci);
    if (!oppMove) return null;

    const fenAfterOpp = simChess.fen();
    const hashAfterOpp = normalizeFenHash(fenAfterOpp);
    if (seenLineFens.has(hashAfterOpp) || simChess.isDraw() || simChess.isThreefoldRepetition()) {
      return null;
    }
    seenLineFens.add(hashAfterOpp);

    if (simChess.isCheckmate()) {
      // Opponent counter-mated solver!
      return null;
    }
    if (simChess.isStalemate()) return null;

    // Solver turn: verify #1 best move AND strict uniqueness (>= +250cp or faster mate)
    const followDepth = Math.max(4, currentDepth - 1);
    const playerAnalysis = analyzeRootMoves(fenAfterOpp, followDepth, 900000);
    if (!playerAnalysis || playerAnalysis.aborted) return null;

    const pBest = playerAnalysis.bestMove;
    const pSecond = playerAnalysis.secondBestMove;

    if (pSecond) {
      const pUnique = isMoveUniquelyWinning(pBest.score, pSecond.score);
      if (!pUnique.ok) {
        if (bestIsMate) return null;
        // For non-mate tactics, if previous position was already a clean quiet winning termination, stop there!
        if (!simChess.inCheck() && canTerminateNonMate(curFen, playerMovesCount)) {
          simChess.undo();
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

    const playerFollow = uciToChessJsMove(simChess, pBest.uci);
    if (!playerFollow) return null;

    const fenAfterPlayer = simChess.fen();
    const hashAfterPlayer = normalizeFenHash(fenAfterPlayer);
    if (seenLineFens.has(hashAfterPlayer) || simChess.isDraw() || simChess.isThreefoldRepetition()) {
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

    if (playerMovesCount === 2 && oppMove.captured) {
      if (PIECE_VALUES[movedPieceType] > PIECE_VALUES[capturedPieceType] + 120) {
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
    if (!canTerminateNonMate(simChess.fen(), playerMovesCount)) {
      return null;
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
    const isReasonableScore = rm.score > -250;
    if (isTacticalDistractor || isReasonableScore) {
      plausibleDistractors++;
    }
  }

  const metrics: PuzzleMetrics = {
    playerMovesCount,
    isMate,
    mateIn: isMate ? playerMovesCount : null,
    bestScore: lastVerifiedSolverScore,
    secondBestScore: second.score,
    scoreGap: isMate ? 9999 : rootUnique.gap,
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
    source: opts.source,
    fenHash,
    metrics,
  };
}

function refineMotifLabel(hint: string, metrics: PuzzleMetrics, solution: PuzzleMove[]): string {
  const lower = hint.toLowerCase();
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
  if (lower.includes('interference')) return 'Interference';
  if (lower.includes('clearance')) return 'Clearance Sacrifice';
  if (lower.includes('breakthrough')) return 'Pawn Breakthrough';
  if (lower.includes('trapped')) return 'Trapped Piece';
  if (lower.includes('decoy')) return 'Decoy & Fork';
  if (lower.includes('deflection')) return 'Deflection';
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
  if (metrics.firstMoveIsQuiet && metrics.playerMovesCount >= 2) return 'Quiet Forcing Move';
  return hint;
}
