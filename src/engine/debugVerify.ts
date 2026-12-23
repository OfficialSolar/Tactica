import { Chess } from 'chess.js';
import { Difficulty, Puzzle } from '../types/chess';
import { FastBoard } from './fastBoard';
import { createMotifScheduler, generatePuzzleForDifficulty } from './generator';
import { hasMateInOne, analyzeRootMoves, MATE_THRESHOLD } from './search';
import {
  MAX_STARTING_MATERIAL_ADV_CP,
  MAX_STARTING_MATERIAL_DEF_CP,
  MIN_TERMINATION_GAIN_CP,
} from './validator';

export interface PuzzleAuditIssue {
  puzzleId: string;
  difficulty: Difficulty;
  motifKey: string;
  reason: string;
}

export interface DebugVerifySummary {
  total: number;
  passed: number;
  failed: number;
  byDifficulty: Record<Difficulty, { generated: number; passed: number; failed: number }>;
  issues: PuzzleAuditIssue[];
}

function isSacrificeOrDeficitMotif(puzzle: Puzzle): boolean {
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
    k.includes('smothered') ||
    k.includes('anastasia') ||
    k.includes('arabian') ||
    k.includes('quiet') ||
    k.includes('interference') ||
    k.includes('double_threat') ||
    h.includes('mate') ||
    h.includes('promotion') ||
    h.includes('sacrifice') ||
    h.includes('underpromotion')
  );
}

/**
 * Validates all strict invariants on a single generated puzzle:
 * 1. Never ends on a non-mate check
 * 2. Every move in solution is strictly legal and produces checkmate OR a winning gain >= +300cp vs best defense
 * 3. No immediate opponent checkmate (mate-in-1) after the solution ends
 * 4. Starting material imbalance is within tolerance before move 1
 */
export function auditPuzzleInvariants(puzzle: Puzzle): string[] {
  const errors: string[] = [];

  // 4. Starting material balance
  const startFast = new FastBoard(puzzle.fen);
  const startMat = startFast.materialBalance();
  if (startMat > MAX_STARTING_MATERIAL_ADV_CP) {
    errors.push(`Starting material too high: +${startMat}cp (max +${MAX_STARTING_MATERIAL_ADV_CP}cp)`);
  }
  if (!isSacrificeOrDeficitMotif(puzzle) && startMat < MAX_STARTING_MATERIAL_DEF_CP) {
    errors.push(`Starting material too low for non-sacrifice motif: ${startMat}cp`);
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
    } catch {
      errors.push(`Illegal move exception at ply ${i + 1}: ${mv.uci}`);
      return errors;
    }
  }

  const isMate = chess.isCheckmate();
  const inCheck = chess.inCheck();

  // 1. Never end on a non-mate check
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
      const oppAnalysis = analyzeRootMoves(chess.fen(), 4, 400000);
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

/**
 * Generates 30 puzzles (10 Easy, 10 Medium, 10 Hard) and asserts all invariants.
 */
export function runDebugPuzzleValidation(perTier = 10): DebugVerifySummary {
  const seen = new Set<string>();
  const scheduler = createMotifScheduler();
  const issues: PuzzleAuditIssue[] = [];
  const byDifficulty: Record<Difficulty, { generated: number; passed: number; failed: number }> = {
    easy: { generated: 0, passed: 0, failed: 0 },
    medium: { generated: 0, passed: 0, failed: 0 },
    hard: { generated: 0, passed: 0, failed: 0 },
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
      byDifficulty[tier].generated++;
      const errs = auditPuzzleInvariants(p);
      if (errs.length === 0) {
        byDifficulty[tier].passed++;
      } else {
        byDifficulty[tier].failed++;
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

  return { total, passed, failed, byDifficulty, issues };
}
