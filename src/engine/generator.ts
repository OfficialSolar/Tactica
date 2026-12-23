import { Difficulty, Puzzle } from '../types/chess';
import {
  CandidatePosition,
  MOTIFS_BY_DIFFICULTY,
  MotifGeneratorDef,
} from './synthesizer';
import { EXTRA_MOTIFS_BY_DIFFICULTY } from './extraMotifs';
import { CLASSIC_BANK, sampleClassicEntry } from './classicBank';
import { mineSelfPlayCandidate } from './miner';
import { normalizeFenHash, validateAndBuildPuzzle } from './validator';

export interface GenerationBatchResult {
  requested: Puzzle | null;
  overflow: Puzzle[];
}

export interface MotifSchedulerState {
  bags: Record<Difficulty, string[]>;
  recentMotifs: Record<Difficulty, string[]>;
}

const COOLDOWN_WINDOW: Record<Difficulty, number> = {
  easy: 5,
  medium: 5,
  hard: 6,
};

function findMotifDef(
  source: Record<Difficulty, MotifGeneratorDef[]>,
  key: string
): MotifGeneratorDef | undefined {
  for (const d of ['easy', 'medium', 'hard'] as const) {
    const found = source[d].find((m) => m.key === key);
    if (found) return found;
  }
  return undefined;
}

function classicDef(key: string, searchDepth: number): MotifGeneratorDef | undefined {
  for (const d of ['easy', 'medium', 'hard'] as const) {
    const entry = CLASSIC_BANK[d].find((e) => e.motifKey === key);
    if (entry) {
      return {
        key: entry.motifKey,
        generate: () => sampleClassicEntry(entry, searchDepth),
      };
    }
  }
  return undefined;
}

/**
 * Verified active motif catalog per difficulty tier.
 * Every template here has passed strict depth 4/6/6+ + 4-ply quiescence verification,
 * >= +250cp uniqueness, best-defense verification, safe termination, and material sanitization.
 */
function buildActiveMotifs(): Record<Difficulty, MotifGeneratorDef[]> {
  const pickSyn = (key: string) => findMotifDef(MOTIFS_BY_DIFFICULTY, key);
  const pickExtra = (key: string) => findMotifDef(EXTRA_MOTIFS_BY_DIFFICULTY, key);

  const easy = [
    pickSyn('easy_back_rank'),
    pickSyn('easy_queen_mate'),
    pickSyn('easy_queen_fork'),
    pickSyn('easy_hanging'),
    pickSyn('easy_endgame_promo'),
    pickExtra('easy_arabian_m1'),
    pickExtra('easy_pawn_mate_m1'),
    classicDef('classic_smothered', 4),
    classicDef('classic_scholars', 4),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  const medium = [
    pickSyn('med_mate2_battery'),
    pickSyn('hard_trapped_queen'),
    pickSyn('easy_knight_fork'),
    pickSyn('easy_pawn_fork'),
    pickExtra('med_qn_mating_net'),
    pickExtra('hard_hook_mate_m3'),
    pickExtra('easy_knight_hang_q'),
    classicDef('classic_h_trapped_q', 6),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  const hard = [
    pickSyn('hard_boden_mate'),
    pickSyn('hard_clearance_sac'),
    pickSyn('hard_quiet_forcing'),
    pickSyn('hard_decoy_fork'),
    pickSyn('hard_smothered_anastasia'),
    pickSyn('hard_arabian_sac'),
    pickSyn('hard_underpromotion'),
    pickSyn('med_clearance'),
    pickSyn('med_deflection'),
    pickExtra('hard_underpromo_rook'),
    classicDef('classic_h_underpromo_m1', 6),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  return { easy, medium, hard };
}

const ACTIVE_MOTIFS_BY_DIFFICULTY: Record<Difficulty, MotifGeneratorDef[]> = buildActiveMotifs();

function synthesizeFromActive(
  targetDifficulty: Difficulty,
  forcedMotifKey?: string
): CandidatePosition {
  const list = ACTIVE_MOTIFS_BY_DIFFICULTY[targetDifficulty];
  if (forcedMotifKey) {
    const found =
      list.find((m) => m.key === forcedMotifKey) ??
      findMotifDef(MOTIFS_BY_DIFFICULTY, forcedMotifKey) ??
      findMotifDef(EXTRA_MOTIFS_BY_DIFFICULTY, forcedMotifKey);
    if (found) return found.generate();
  }
  return list[Math.floor(Math.random() * list.length)].generate();
}

export function createMotifScheduler(): MotifSchedulerState {
  return {
    bags: { easy: [], medium: [], hard: [] },
    recentMotifs: { easy: [], medium: [], hard: [] },
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function nextMotifFromBag(scheduler: MotifSchedulerState, difficulty: Difficulty): string {
  const recent = scheduler.recentMotifs[difficulty];
  if (scheduler.bags[difficulty].length === 0) {
    const allKeys = ACTIVE_MOTIFS_BY_DIFFICULTY[difficulty].map((m) => m.key);
    const bagPool = [...allKeys];
    // Include organic self-play mining slot sparingly for variety
    if (difficulty === 'easy') bagPool.push('self_play');
    scheduler.bags[difficulty] = shuffle(bagPool);
  }

  const idx = scheduler.bags[difficulty].findIndex((k) => !recent.includes(k));
  if (idx !== -1) {
    const [picked] = scheduler.bags[difficulty].splice(idx, 1);
    return picked;
  }

  return scheduler.bags[difficulty].shift()!;
}

export function recordMotifUsed(
  scheduler: MotifSchedulerState,
  difficulty: Difficulty,
  motifKey: string
): void {
  const recent = scheduler.recentMotifs[difficulty];
  recent.push(motifKey);
  const limit = COOLDOWN_WINDOW[difficulty];
  while (recent.length > limit) {
    recent.shift();
  }
}

/**
 * Generates a strictly verified, deduplicated puzzle matching the requested difficulty
 * using a motif-balanced shuffle bag + recent-motif cooldown scheduler.
 */
export function generatePuzzleForDifficulty(
  targetDifficulty: Difficulty,
  seenHashes: Set<string>,
  maxAttempts = 80,
  scheduler?: MotifSchedulerState,
  forcedMotifKey?: string
): GenerationBatchResult {
  const activeScheduler = scheduler ?? createMotifScheduler();
  const overflow: Puzzle[] = [];

  let currentSlot = forcedMotifKey ?? nextMotifFromBag(activeScheduler, targetDifficulty);
  let slotRetries = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (!forcedMotifKey && slotRetries >= 2) {
      currentSlot = nextMotifFromBag(activeScheduler, targetDifficulty);
      slotRetries = 0;
    }
    slotRetries++;

    let puzzle: Puzzle | null = null;

    if (currentSlot === 'self_play') {
      const mined = mineSelfPlayCandidate(targetDifficulty);
      if (mined) {
        const hash = normalizeFenHash(mined.fen);
        if (!seenHashes.has(hash)) {
          puzzle = validateAndBuildPuzzle({
            fen: mined.fen,
            preSetupFen: mined.preSetupFen,
            setupUci: mined.setupUci,
            motifHint: mined.motifHint,
            motifKey: 'self_play',
            source: 'self-play',
            searchDepth: mined.searchDepth,
            maxPlayerMoves: mined.maxPlayerMoves,
            preferredDifficulty: targetDifficulty,
          });
        }
      }
    } else {
      const cand = synthesizeFromActive(targetDifficulty, currentSlot);
      const hash = normalizeFenHash(cand.fen);
      if (!seenHashes.has(hash)) {
        puzzle = validateAndBuildPuzzle({
          fen: cand.fen,
          motifHint: cand.motifHint,
          motifKey: cand.motifKey,
          source: 'synthesizer',
          searchDepth: cand.searchDepth,
          maxPlayerMoves: cand.maxPlayerMoves,
          preferredDifficulty: targetDifficulty,
          expectedFirstMoveUcis: cand.expectedFirstMoveUcis,
          allowStartingDeficit: cand.allowStartingDeficit,
        });
      }
    }

    if (!puzzle) continue;
    if (seenHashes.has(puzzle.fenHash)) continue;

    seenHashes.add(puzzle.fenHash);

    if (forcedMotifKey && puzzle.motifKey === forcedMotifKey) {
      return { requested: puzzle, overflow };
    }

    if (puzzle.difficulty === targetDifficulty) {
      const recent = activeScheduler.recentMotifs[targetDifficulty];
      const effectiveWindow =
        attempt < Math.floor(maxAttempts * 0.55)
          ? COOLDOWN_WINDOW[targetDifficulty]
          : attempt < Math.floor(maxAttempts * 0.8)
            ? 2
            : 1;
      const recentSlice = recent.slice(-effectiveWindow);
      const isCoolingDown =
        !forcedMotifKey &&
        attempt < maxAttempts - 8 &&
        recentSlice.includes(puzzle.motifKey);

      if (isCoolingDown) {
        overflow.push(puzzle);
        currentSlot = nextMotifFromBag(activeScheduler, targetDifficulty);
        slotRetries = 0;
        continue;
      }

      recordMotifUsed(activeScheduler, targetDifficulty, puzzle.motifKey);
      return { requested: puzzle, overflow };
    } else {
      overflow.push(puzzle);
    }
  }

  return { requested: null, overflow };
}
