import { Chess } from 'chess.js';
import { Difficulty, Puzzle } from '../types/chess';
import { FastBoard } from './fastBoard';
import { createMotifScheduler, generatePuzzleForDifficulty, getThemeFamily } from './generator';
import { hasMateInOne, analyzeRootMoves, MATE_THRESHOLD } from './search';
import {
  DRAW_SAVE_MIN_BEST_CP,
  MAX_STARTING_MATERIAL_ADV_CP,
  MAX_STARTING_MATERIAL_DEF_CP,
  MIN_TERMINATION_GAIN_CP,
  hasRealisticPieceDistribution,
  normalizeFenHash,
  opponentAllRepliesForceDraw,
} from './validator';

export interface PuzzleAuditIssue {
  puzzleId: string;
  difficulty: Difficulty;
  motifKey: string;
  reason: string;
}

export interface TierVerifyStats {
  generated: number;
  passed: number;
  failed: number;
  mates: number;
  nonMates: number;
  drawSaves: number;
  selfPlay: number;
  withSetupMove: number;
  motifCounts: Record<string, number>;
  familyCounts: Record<string, number>;
}

export interface DebugVerifySummary {
  total: number;
  passed: number;
  failed: number;
  mates: number;
  nonMates: number;
  drawSaves: number;
  selfPlay: number;
  withSetupMove: number;
  byDifficulty: Record<Difficulty, TierVerifyStats>;
  issues: PuzzleAuditIssue[];
}

function isSacrificeOrDeficitMotif(puzzle: Puzzle): boolean {
  if (puzzle.goal === 'draw-save' || puzzle.metrics.isDrawSave) return true;
  if (puzzle.metrics.firstMoveIsSacrifice) return true;
  if (puzzle.metrics.isMate) return true;
  if (puzzle.metrics.hasUnderpromotion) return true;
  const k = puzzle.motifKey.toLowerCase();
  const h = puzzle.motif.toLowerCase();
  return (
    k.includes('sac') ||
    k.includes('boden') ||
    k.includes('corridor') ||
    k.includes('opera') ||
    k.includes('clearance') ||
    k.includes('promo') ||
    k.includes('breakthrough') ||
    k.includes('deflection') ||
    k.includes('decoy') ||
    k.includes('desperado') ||
    k.includes('defensive_resource') ||
    k.includes('smothered') ||
    k.includes('anastasia') ||
    k.includes('arabian') ||
    k.includes('quiet') ||
    k.includes('interference') ||
    k.includes('double_threat') ||
    k.includes('stalemate') ||
    k.includes('perpetual') ||
    h.includes('mate') ||
    h.includes('promotion') ||
    h.includes('sacrifice') ||
    h.includes('underpromotion') ||
    h.includes('desperado') ||
    h.includes('defensive resource') ||
    h.includes('stalemate') ||
    h.includes('perpetual')
  );
}

/**
 * Validates all strict invariants on a single generated puzzle:
 * 1. Never ends on a non-mate check (unless draw-save forced stalemate / perpetual repetition)
 * 2. Every move in solution is strictly legal and produces checkmate, a winning gain >= +300cp,
 *    or (for draw-save) a forced draw / perpetual / defensive survival
 * 3. No immediate opponent checkmate (mate-in-1) after the solution ends
 * 4. Starting material imbalance is within tolerance before move 1
 */
export function auditPuzzleInvariants(puzzle: Puzzle): string[] {
  const errors: string[] = [];
  const isDrawSave = puzzle.goal === 'draw-save';

  // 4. Starting material balance & piece distribution realism
  const realism = hasRealisticPieceDistribution(puzzle.fen);
  if (!realism.ok) {
    errors.push(`Unrealistic position: ${realism.reason}`);
  }
  const startFast = new FastBoard(puzzle.fen);
  const startMat = startFast.materialBalance();
  if (startMat > MAX_STARTING_MATERIAL_ADV_CP) {
    errors.push(`Starting material too high: +${startMat}cp (max +${MAX_STARTING_MATERIAL_ADV_CP}cp)`);
  }
  if (!isSacrificeOrDeficitMotif(puzzle) && startMat < MAX_STARTING_MATERIAL_DEF_CP) {
    errors.push(`Starting material too low for non-sacrifice motif: ${startMat}cp`);
  }

  // Validate preSetupFen -> setupMove -> fen if present
  if (puzzle.preSetupFen && puzzle.setupMove) {
    try {
      const preChess = new Chess(puzzle.preSetupFen);
      const appliedSetup = preChess.move({
        from: puzzle.setupMove.from,
        to: puzzle.setupMove.to,
        promotion: puzzle.setupMove.promotion,
      });
      if (!appliedSetup || normalizeFenHash(preChess.fen()) !== normalizeFenHash(puzzle.fen)) {
        errors.push(`Invalid setup move transition from preSetupFen to fen`);
      }
    } catch {
      errors.push(`Invalid preSetupFen or setupMove`);
    }
  }

  // 2. Replay every move strictly
  let chess: Chess;
  try {
    chess = new Chess(puzzle.fen);
  } catch {
    return [`Invalid starting FEN: ${puzzle.fen}`];
  }

  if (puzzle.solution.length === 0 || puzzle.solution.length % 2 === 0) {
    errors.push(`Invalid solution length: ${puzzle.solution.length} (must be odd and > 0)`);
  }

  const seenPositions = new Map<string, number>();
  const startBoardKey = chess.fen().split(' ').slice(0, 3).join(' ');
  seenPositions.set(startBoardKey, 1);

  for (let i = 0; i < puzzle.solution.length; i++) {
    const mv = puzzle.solution[i];
    try {
      const applied = chess.move({
        from: mv.from,
        to: mv.to,
        promotion: mv.promotion,
      });
      if (!applied) {
        errors.push(`Illegal move at ply ${i + 1}: ${mv.uci}`);
        return errors;
      }
      const key = chess.fen().split(' ').slice(0, 3).join(' ');
      seenPositions.set(key, (seenPositions.get(key) ?? 0) + 1);
    } catch {
      errors.push(`Illegal move exception at ply ${i + 1}: ${mv.uci}`);
      return errors;
    }
  }

  const isMate = chess.isCheckmate();
  const inCheck = chess.inCheck();
  const endKey = chess.fen().split(' ').slice(0, 3).join(' ');
  const isPerpetualRep = (seenPositions.get(endKey) ?? 0) >= 2;
  const forcesStalemate = isDrawSave && opponentAllRepliesForceDraw(chess.fen());

  if (isDrawSave) {
    if (chess.isStalemate() || chess.isDraw() || forcesStalemate || isPerpetualRep) {
      return errors;
    }
    if (inCheck) {
      errors.push(`Draw-save puzzle ends in unresolved non-perpetual check`);
      return errors;
    }
    if (hasMateInOne(chess.fen())) {
      errors.push(`Opponent has immediate mate-in-1 after draw-save solution ends`);
      return errors;
    }
    const replyDepth = puzzle.difficulty === 'easy' ? 4 : 5;
    const oppAnalysis = analyzeRootMoves(chess.fen(), replyDepth, 700000);
    if (!oppAnalysis || oppAnalysis.aborted) {
      errors.push(`Could not verify opponent reply at draw-save end position`);
    } else if (oppAnalysis.bestMove.score >= MATE_THRESHOLD) {
      errors.push(`Opponent has forced mate after draw-save solution ends`);
    } else if (-oppAnalysis.bestMove.score < DRAW_SAVE_MIN_BEST_CP) {
      errors.push(`Draw-save final eval too low: ${-oppAnalysis.bestMove.score}cp`);
    }
    return errors;
  }

  // 1. Never end on a non-mate check (winning puzzles)
  if (!isMate && inCheck) {
    errors.push(`Puzzle ends on a non-mate check (${puzzle.solution[puzzle.solution.length - 1]?.san})`);
  }

  // 3. No immediate opponent checkmate after solution ends
  if (!isMate && hasMateInOne(chess.fen())) {
    errors.push(`Opponent has immediate mate-in-1 after solution ends`);
  }

  // 2b. Verify non-mate ending is genuinely winning >= +300cp over start vs best reply
  if (!isMate) {
    if (chess.isGameOver()) {
      errors.push(`Non-mate puzzle ends in draw/stalemate`);
    } else {
      const replyDepth = puzzle.difficulty === 'easy' ? 4 : 5;
      const oppAnalysis = analyzeRootMoves(chess.fen(), replyDepth, 700000);
      if (!oppAnalysis || oppAnalysis.aborted) {
        errors.push(`Could not verify opponent reply at end position`);
      } else {
        const oppScore = oppAnalysis.bestMove.score;
        if (oppScore >= MATE_THRESHOLD) {
          errors.push(`Opponent has forced mate after solution ends!`);
        } else {
          const solverEval = -oppScore;
          if (solverEval < MIN_TERMINATION_GAIN_CP) {
            errors.push(`Final eval only ${solverEval}cp (need >= +${MIN_TERMINATION_GAIN_CP}cp)`);
          }
          if (solverEval < startMat + MIN_TERMINATION_GAIN_CP) {
            errors.push(
              `Final eval gain ${solverEval - startMat}cp below +${MIN_TERMINATION_GAIN_CP}cp (start=${startMat}, end=${solverEval})`
            );
          }
        }
      }
    }
  }

  return errors;
}

function emptyTierStats(): TierVerifyStats {
  return {
    generated: 0,
    passed: 0,
    failed: 0,
    mates: 0,
    nonMates: 0,
    drawSaves: 0,
    selfPlay: 0,
    withSetupMove: 0,
    motifCounts: {},
    familyCounts: {},
  };
}

/**
 * Generates N puzzles per difficulty tier and asserts all invariants plus mix metrics.
 */
export function runDebugPuzzleValidation(perTier = 10): DebugVerifySummary {
  const seen = new Set<string>();
  const scheduler = createMotifScheduler();
  const issues: PuzzleAuditIssue[] = [];
  const byDifficulty: Record<Difficulty, TierVerifyStats> = {
    easy: emptyTierStats(),
    medium: emptyTierStats(),
    hard: emptyTierStats(),
  };

  const tiers: Difficulty[] = ['easy', 'medium', 'hard'];
  for (const tier of tiers) {
    for (let i = 0; i < perTier; i++) {
      const batch = generatePuzzleForDifficulty(tier, seen, 60, scheduler);
      const p = batch.requested;
      if (!p) {
        byDifficulty[tier].failed++;
        issues.push({
          puzzleId: `${tier}-missing-${i}`,
          difficulty: tier,
          motifKey: 'none',
          reason: `Failed to generate puzzle #${i + 1} for ${tier}`,
        });
        continue;
      }
      const stat = byDifficulty[tier];
      stat.generated++;
      stat.motifCounts[p.motifKey] = (stat.motifCounts[p.motifKey] || 0) + 1;
      const fam = getThemeFamily(p.motifKey);
      stat.familyCounts[fam] = (stat.familyCounts[fam] || 0) + 1;
      if (p.metrics.isMate) stat.mates++;
      else stat.nonMates++;
      if (p.goal === 'draw-save') stat.drawSaves++;
      if (p.source === 'self-play') stat.selfPlay++;
      if (p.preSetupFen && p.setupMove) stat.withSetupMove++;

      const errs = auditPuzzleInvariants(p);
      if (errs.length === 0) {
        stat.passed++;
      } else {
        stat.failed++;
        for (const reason of errs) {
          issues.push({
            puzzleId: p.id,
            difficulty: tier,
            motifKey: p.motifKey,
            reason,
          });
        }
      }
    }
  }

  const total = perTier * tiers.length;
  const passed = byDifficulty.easy.passed + byDifficulty.medium.passed + byDifficulty.hard.passed;
  const failed = total - passed;
  const mates = byDifficulty.easy.mates + byDifficulty.medium.mates + byDifficulty.hard.mates;
  const nonMates = byDifficulty.easy.nonMates + byDifficulty.medium.nonMates + byDifficulty.hard.nonMates;
  const drawSaves = byDifficulty.easy.drawSaves + byDifficulty.medium.drawSaves + byDifficulty.hard.drawSaves;
  const selfPlay = byDifficulty.easy.selfPlay + byDifficulty.medium.selfPlay + byDifficulty.hard.selfPlay;
  const withSetupMove =
    byDifficulty.easy.withSetupMove +
    byDifficulty.medium.withSetupMove +
    byDifficulty.hard.withSetupMove;

  return {
    total,
    passed,
    failed,
    mates,
    nonMates,
    drawSaves,
    selfPlay,
    withSetupMove,
    byDifficulty,
    issues,
  };
}
