import { Difficulty, Puzzle } from '../types/chess';
import {
  CandidatePosition,
  MOTIFS_BY_DIFFICULTY,
  MotifGeneratorDef,
} from './synthesizer';
import { EXTRA_MOTIFS_BY_DIFFICULTY } from './extraMotifs';
import { PROCEDURAL_MOTIFS_BY_DIFFICULTY } from './proceduralMotifs';
import { TACTICAL_AND_DEFENSIVE_MOTIFS } from './tacticalAndDefensiveMotifs';
import { EXPANDED_MOTIFS_BY_DIFFICULTY } from './expandedMotifs';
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
  recentFamilies: Record<Difficulty, string[]>;
  minedOverflow: Record<Difficulty, Puzzle[]>;
}

// Scaled proportionally to the expanded 120 active motif catalog
const COOLDOWN_WINDOW: Record<Difficulty, number> = {
  easy: 14,
  medium: 18,
  hard: 18,
};

// Prevent consecutive/clustered puzzles from sharing the same visual theme family
const FAMILY_COOLDOWN: Record<Difficulty, number> = {
  easy: 3,
  medium: 4,
  hard: 6,
};

/**
 * Resolves a motif's coarse visual/tactical family so the scheduler never deals
 * back-to-back smothered mates, clearance sacrifices, back-rank deflections, or
 * underpromotions during a streak. Prefers explicit `family` metadata on
 * `MotifGeneratorDef` populated during catalog assembly.
 */
const MOTIF_FAMILY_MAP = new Map<string, string>();

function inferThemeFamilyFallback(motifKey: string): string {
  if (motifKey === 'self_play') return 'self_play';
  if (motifKey.includes('smothered')) return 'smothered';
  if (motifKey.includes('clearance')) return 'clearance';
  if (motifKey.includes('underpromo_fork')) return 'underpromo_fork';
  if (motifKey.includes('underpromo')) return 'underpromo';
  if (motifKey.includes('opera')) return 'opera';
  if (motifKey.includes('anastasia')) return 'anastasia';
  if (motifKey.includes('morphy')) return 'morphy';
  if (motifKey.includes('lolli') || motifKey.includes('quiet')) return 'quiet';
  if (motifKey.includes('boden')) return 'boden';
  if (motifKey.includes('arabian')) return 'arabian';
  if (motifKey.includes('hook')) return 'hook';
  if (motifKey.includes('pillsbury')) return 'pillsbury';
  if (motifKey.includes('corridor')) return 'corridor';
  if (motifKey.includes('greek_gift')) return 'greek_gift';
  if (motifKey.includes('double_check')) return 'double_check';
  if (motifKey.includes('decoy_fork')) return 'decoy_fork';
  if (
    motifKey.includes('backrank') ||
    motifKey.includes('back_rank') ||
    motifKey.includes('double_rook') ||
    motifKey.includes('triple_battery') ||
    motifKey.includes('e_file_battery') ||
    motifKey.includes('battery')
  ) {
    return 'backrank';
  }
  if (motifKey.includes('deflect')) return 'deflection';
  if (motifKey.includes('zwischenzug')) return 'zwischenzug';
  if (motifKey.includes('discovered')) return 'discovered';
  if (motifKey.includes('skewer')) return 'skewer';
  if (motifKey.includes('pin')) return 'pin';
  if (motifKey.includes('fork') || motifKey.includes('double_atk')) return 'fork';
  if (motifKey.includes('trapped')) return 'trapped';
  if (motifKey.includes('breakthrough') || motifKey.includes('kp_break')) return 'breakthrough';
  if (motifKey.includes('opp') || motifKey.includes('promo')) return 'endgame_promo';
  if (motifKey.includes('stalemate') || motifKey.includes('perpetual')) return 'draw_save';
  if (motifKey.includes('overload') || motifKey.includes('removing_defender')) return 'overload';
  if (motifKey.includes('scholar') || motifKey.includes('legal') || motifKey.includes('f7_mate_trap')) {
    return 'opening_trap';
  }
  if (motifKey.includes('hang') || motifKey.includes('tactical_capture')) return 'hanging';
  if (motifKey.includes('ladder') || motifKey.includes('rook_lift')) return 'rook_net';
  if (
    motifKey.includes('qn_') ||
    motifKey.includes('qb_') ||
    motifKey.includes('queen_mate') ||
    motifKey.includes('queen_pawn') ||
    motifKey.includes('qh7')
  ) {
    return 'queen_mate';
  }
  if (motifKey.includes('pawn_mate') || motifKey.includes('corner_rook')) return 'mate1';
  return motifKey;
}

export function getThemeFamily(motifKey: string): string {
  if (motifKey === 'self_play') return 'self_play';
  return MOTIF_FAMILY_MAP.get(motifKey) ?? inferThemeFamilyFallback(motifKey);
}

function withFamily(def: MotifGeneratorDef | undefined, family: string): MotifGeneratorDef | undefined {
  if (!def) return undefined;
  const resolved = def.family ?? family;
  MOTIF_FAMILY_MAP.set(def.key, resolved);
  return def.family === resolved ? def : { ...def, family: resolved };
}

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

function classicDef(key: string, searchDepth: number, family?: string): MotifGeneratorDef | undefined {
  for (const d of ['easy', 'medium', 'hard'] as const) {
    const entry = CLASSIC_BANK[d].find((e) => e.motifKey === key);
    if (entry) {
      const def: MotifGeneratorDef = {
        key: entry.motifKey,
        family: family ?? inferThemeFamilyFallback(entry.motifKey),
        generate: () => sampleClassicEntry(entry, searchDepth),
      };
      if (def.family) MOTIF_FAMILY_MAP.set(def.key, def.family);
      return def;
    }
  }
  return undefined;
}

/**
 * Verified active motif catalog per difficulty tier (~50% checkmates / ~50% non-mate tactics,
 * opening traps, endgames, and defensive draw-saves; 120 active motif families total, deduplicated).
 * Every template here is audited by `scripts/verify-puzzles.ts` for healthy pass rate
 * (>= 25% per motif), strict depth verification, >= +250cp uniqueness, safe termination,
 * and balanced starting material.
 */
function buildActiveMotifs(): Record<Difficulty, MotifGeneratorDef[]> {
  const pickSyn = (key: string, family?: string) =>
    withFamily(findMotifDef(MOTIFS_BY_DIFFICULTY, key), family ?? inferThemeFamilyFallback(key));
  const pickExtra = (key: string, family?: string) =>
    withFamily(findMotifDef(EXTRA_MOTIFS_BY_DIFFICULTY, key), family ?? inferThemeFamilyFallback(key));
  const pickProc = (key: string, family?: string) =>
    withFamily(findMotifDef(PROCEDURAL_MOTIFS_BY_DIFFICULTY, key), family ?? inferThemeFamilyFallback(key));
  const pickTac = (key: string, family?: string) =>
    withFamily(findMotifDef(TACTICAL_AND_DEFENSIVE_MOTIFS, key), family ?? inferThemeFamilyFallback(key));
  const pickExp = (key: string, family?: string) =>
    withFamily(findMotifDef(EXPANDED_MOTIFS_BY_DIFFICULTY, key), family ?? inferThemeFamilyFallback(key));

  // EASY (30 motifs: 18 Mates/Traps + 12 Non-Mate Tactics & Endgames)
  const easy = [
    // Mates & Opening Traps
    pickSyn('easy_back_rank', 'backrank'),
    pickSyn('easy_queen_mate', 'queen_mate'),
    pickExtra('easy_smothered_m1', 'smothered'),
    pickExtra('easy_arabian_m1', 'arabian'),
    pickExtra('easy_pawn_mate_m1', 'mate1'),
    pickExtra('easy_scholar_m1', 'opening_trap'),
    pickExtra('easy_rook_battery_m1', 'backrank'),
    pickProc('proc_e_corner_rook_m1', 'mate1'),
    pickProc('proc_e_queen_capture_m1', 'queen_mate'),
    classicDef('classic_scholars', 4, 'opening_trap'),
    classicDef('classic_queen_pawn', 4, 'queen_mate'),
    classicDef('classic_qb_battery', 4, 'queen_mate'),
    classicDef('classic_m2_qdeflect', 4, 'deflection'),
    classicDef('classic_arabian', 4, 'arabian'),
    classicDef('classic_smothered', 4, 'smothered'),
    classicDef('classic_m2_qn', 4, 'queen_mate'),
    pickExp('exp_e_backrank_r', 'backrank'),
    pickExp('exp_e_f7_mate_trap', 'opening_trap'),
    // Non-Mate Tactics & Endgames
    pickSyn('easy_endgame_promo', 'endgame_promo'),
    pickSyn('easy_queen_fork', 'hanging'),
    pickExtra('easy_knight_hang_q', 'hanging'),
    pickProc('proc_e_hang_queen_b', 'hanging'),
    pickTac('tac_e_pin_capture', 'pin'),
    pickTac('tac_e_tactical_capture', 'hanging'),
    pickTac('tac_e_endgame_promo', 'endgame_promo'),
    pickTac('tac_e_overloaded_def', 'overload'),
    pickTac('tac_e_file_pin_capture', 'pin'),
    pickTac('tac_e_diag_hang_rook', 'hanging'),
    pickExp('exp_e_bishop_hang_r', 'hanging'),
    pickExp('exp_e_knight_hang_r', 'hanging'),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  // MEDIUM (45 motifs: 21 Mates/Opening Traps + 24 Non-Mate Tactics & Draw-Saves)
  const medium = [
    // Distinct Checkmates & Opening Traps
    pickSyn('med_mate2_battery', 'backrank'),
    pickExtra('med_greek_gift', 'greek_gift'),
    pickExtra('med_double_check_m2', 'double_check'),
    pickExtra('med_qn_mating_net', 'queen_mate'),
    pickExtra('hard_hook_mate_m3', 'hook'),
    pickExtra('hard_pillsbury_mate', 'pillsbury'),
    pickProc('proc_m_rook_ladder_m2', 'rook_net'),
    pickProc('proc_m_qn_mate2', 'queen_mate'),
    pickProc('proc_m_double_check_m2', 'double_check'),
    pickProc('proc_m_greek_gift_m2', 'greek_gift'),
    classicDef('classic_h_rook_m3', 6, 'deflection'),
    classicDef('classic_m_legals_trap', 6, 'opening_trap'),
    classicDef('classic_m_legals_m2', 6, 'opening_trap'),
    pickExp('exp_m_qn_corner_m2', 'queen_mate'),
    pickExp('exp_m_qh7_capture_m2', 'queen_mate'),
    pickExp('exp_h_e_file_battery', 'backrank'),
    pickExp('exp_m_deflect_c_file_2', 'deflection'),
    pickExp('exp_m_deflect_b_file_m2', 'deflection'),
    pickExp('exp_h_corridor_m2', 'corridor'),
    pickExp('exp_m_corridor_d_m2', 'corridor'),
    pickExp('exp_h_m3_double_rook_br', 'backrank'),
    // Non-Mate Tactics, Forks, Skewers & Defensive Saves
    pickSyn('easy_knight_fork', 'fork'),
    pickSyn('hard_trapped_queen', 'trapped'),
    pickExtra('med_zwischenzug', 'zwischenzug'),
    pickProc('proc_m_bishop_skewer_m2', 'skewer'),
    pickProc('proc_m_knight_fork_kq_m2', 'fork'),
    pickProc('proc_m_knight_fork_kr_m2', 'fork'),
    pickProc('proc_m_zwischenzug_m2', 'zwischenzug'),
    pickTac('tac_e_knight_double_atk', 'fork'),
    pickTac('tac_m_stalemate_swindle', 'draw_save'),
    pickTac('tac_m_rook_skewer', 'skewer'),
    pickTac('tac_m_queen_skewer', 'skewer'),
    pickTac('tac_m_bishop_fork_check', 'fork'),
    pickTac('tac_m_discovered_check', 'discovered'),
    pickTac('tac_m_removing_defender', 'overload'),
    pickTac('tac_m_rook_fork_check', 'fork'),
    pickTac('tac_m_trapped_queen', 'trapped'),
    pickExp('exp_m_bishop_skewer_r', 'skewer'),
    pickExp('exp_m_bishop_skewer_alt', 'skewer'),
    pickExp('exp_m_rook_skewer_6r', 'skewer'),
    pickExp('exp_m_knight_fork_f7', 'fork'),
    pickExp('exp_m_knight_fork_kr_b7', 'fork'),
    pickExp('exp_m_knight_fork_kq_e7', 'fork'),
    pickExp('exp_m_queen_fork_rank', 'fork'),
    pickExp('exp_m_stalemate_save_2', 'draw_save'),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  // HARD (45 motifs: balanced diverse mates, sacrifices, quiet moves, endgames & draw-saves)
  const hard = [
    // Diverse Checkmates & Sacrifices (max 2–4 per visual family)
    pickSyn('hard_boden_mate', 'boden'),
    pickSyn('hard_clearance_sac', 'clearance'),
    pickSyn('hard_arabian_sac', 'arabian'),
    pickSyn('med_clearance', 'clearance'),
    pickSyn('hard_smothered_anastasia', 'smothered'),
    pickSyn('hard_underpromotion', 'underpromo'),
    classicDef('classic_h_underpromo_m1', 5, 'underpromo'),
    classicDef('classic_m2_backrank', 6, 'backrank'),
    classicDef('classic_m2_clearance', 6, 'clearance'),
    classicDef('classic_h_smothered', 6, 'smothered'),
    classicDef('classic_h_clearance', 6, 'clearance'),
    pickExtra('med_rook_lift_m2', 'rook_net'),
    pickExtra('hard_underpromo_rook', 'underpromo'),
    pickProc('proc_h_smothered_m3', 'smothered'),
    pickProc('proc_h_arabian_sac_m3', 'arabian'),
    pickProc('proc_h_boden_m2', 'boden'),
    pickProc('proc_m_double_rook_m2', 'backrank'),
    pickProc('proc_m_backrank_deflect_m2', 'backrank'),
    pickProc('proc_h_underpromo_m1', 'underpromo'),
    pickExp('exp_h_smothered_legacy', 'smothered'),
    pickExp('exp_h_opera_m2', 'opera'),
    pickExp('exp_h_anastasia_m2_v2', 'anastasia'),
    pickExp('exp_h_morphy_battery', 'morphy'),
    pickExp('exp_h_lolli_m2', 'quiet'),
    pickExp('exp_m_q_deflect_m2', 'deflection'),
    pickExp('exp_h_deflect_e4_m2', 'deflection'),
    pickExp('exp_h_triple_battery_m3', 'backrank'),
    pickExp('exp_h_clearance_r_q', 'clearance'),
    pickExp('exp_h_underpromo_n_m1', 'underpromo'),
    // Non-Mate Tactics, Quiet Moves, Endgames & Defensive Draw-Saves
    pickSyn('hard_decoy_fork', 'decoy_fork'),
    pickSyn('med_deflection', 'deflection'),
    pickSyn('hard_quiet_forcing', 'quiet'),
    pickProc('proc_h_decoy_fork_m3', 'decoy_fork'),
    pickTac('tac_m_discovered_bishop', 'discovered'),
    pickTac('tac_h_quiet_pin', 'pin'),
    pickTac('tac_h_trapped_rook', 'trapped'),
    pickTac('tac_h_pawn_breakthrough', 'breakthrough'),
    pickTac('tac_h_underpromo_fork', 'underpromo_fork'),
    pickTac('tac_h_stalemate_2', 'draw_save'),
    pickTac('tac_h_perpetual_check', 'draw_save'),
    pickTac('tac_h_perpetual_sac', 'draw_save'),
    pickExp('exp_h_3v3_breakthrough', 'breakthrough'),
    pickExp('exp_h_kp_promo_opp', 'endgame_promo'),
    pickExp('exp_h_kp_break_g', 'breakthrough'),
    pickExp('exp_h_backrank_q_sac', 'deflection'),
  ].filter((x): x is MotifGeneratorDef => Boolean(x));

  return { easy, medium, hard };
}

export const ACTIVE_MOTIFS_BY_DIFFICULTY: Record<Difficulty, MotifGeneratorDef[]> = buildActiveMotifs();

export function getActiveMotifsByDifficulty(): Record<Difficulty, MotifGeneratorDef[]> {
  return ACTIVE_MOTIFS_BY_DIFFICULTY;
}

function synthesizeFromActive(
  targetDifficulty: Difficulty,
  forcedMotifKey?: string
): CandidatePosition {
  const list = ACTIVE_MOTIFS_BY_DIFFICULTY[targetDifficulty];
  if (forcedMotifKey) {
    const found =
      list.find((m) => m.key === forcedMotifKey) ??
      findMotifDef(MOTIFS_BY_DIFFICULTY, forcedMotifKey) ??
      findMotifDef(EXTRA_MOTIFS_BY_DIFFICULTY, forcedMotifKey) ??
      findMotifDef(PROCEDURAL_MOTIFS_BY_DIFFICULTY, forcedMotifKey) ??
      findMotifDef(TACTICAL_AND_DEFENSIVE_MOTIFS, forcedMotifKey) ??
      findMotifDef(EXPANDED_MOTIFS_BY_DIFFICULTY, forcedMotifKey) ??
      classicDef(forcedMotifKey, targetDifficulty === 'easy' ? 4 : 6);
    if (found) return found.generate();
  }
  return list[Math.floor(Math.random() * list.length)].generate();
}

export function createMotifScheduler(): MotifSchedulerState {
  return {
    bags: { easy: [], medium: [], hard: [] },
    recentMotifs: { easy: [], medium: [], hard: [] },
    recentFamilies: { easy: [], medium: [], hard: [] },
    minedOverflow: { easy: [], medium: [], hard: [] },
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
  const recentFamilies = scheduler.recentFamilies?.[difficulty] ?? [];
  if (scheduler.bags[difficulty].length === 0) {
    const allKeys = ACTIVE_MOTIFS_BY_DIFFICULTY[difficulty].map((m) => m.key);
    const bagPool = [...allKeys];
    // Give Hard a richer share of organic self-play positions to break up template feel
    const ratio = difficulty === 'easy' ? 0.34 : difficulty === 'medium' ? 0.42 : 0.56;
    const selfPlaySlots = Math.max(6, Math.round(allKeys.length * ratio));
    for (let i = 0; i < selfPlaySlots; i++) {
      bagPool.push('self_play');
    }
    scheduler.bags[difficulty] = shuffle(bagPool);
  }

  const bag = scheduler.bags[difficulty];
  const lastUsed = recent.length > 0 ? recent[recent.length - 1] : null;
  const lastFamily = recentFamilies.length > 0 ? recentFamilies[recentFamilies.length - 1] : null;
  const famWindow = FAMILY_COOLDOWN[difficulty];
  const blockedFamilies = new Set(recentFamilies.slice(-famWindow));

  // Pass 1: Not on motif cooldown AND not on theme-family cooldown
  let idx = bag.findIndex((k) => {
    const fam = getThemeFamily(k);
    if (k === 'self_play') return lastUsed !== 'self_play';
    return !recent.includes(k) && !blockedFamilies.has(fam);
  });

  // Pass 2: Relax family window to avoid immediate/2-back repeats while still respecting motif cooldown
  if (idx === -1) {
    const tightFamilies = new Set(recentFamilies.slice(-2));
    idx = bag.findIndex((k) => {
      const fam = getThemeFamily(k);
      if (k === 'self_play') return lastUsed !== 'self_play';
      return !recent.includes(k) && !tightFamilies.has(fam);
    });
  }

  // Pass 3: Respect motif cooldown only (or avoid back-to-back family)
  if (idx === -1) {
    idx = bag.findIndex((k) => {
      const fam = getThemeFamily(k);
      if (k === 'self_play') return lastUsed !== 'self_play';
      return !recent.includes(k) && fam !== lastFamily;
    });
  }

  // Pass 4: Fallback to any key not in recent motifs
  if (idx === -1) {
    idx = bag.findIndex((k) => (k === 'self_play' ? lastUsed !== 'self_play' : !recent.includes(k)));
  }

  if (idx !== -1) {
    const [picked] = bag.splice(idx, 1);
    return picked;
  }

  return bag.shift()!;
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

  if (!scheduler.recentFamilies) {
    scheduler.recentFamilies = { easy: [], medium: [], hard: [] };
  }
  const fam = getThemeFamily(motifKey);
  if (fam !== 'self_play') {
    const fams = scheduler.recentFamilies[difficulty];
    fams.push(fam);
    const famLimit = FAMILY_COOLDOWN[difficulty];
    while (fams.length > famLimit) {
      fams.shift();
    }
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
    const maxSlotRetries = currentSlot === 'self_play' ? 5 : 2;
    if (!forcedMotifKey && slotRetries >= maxSlotRetries) {
      currentSlot = nextMotifFromBag(activeScheduler, targetDifficulty);
      slotRetries = 0;
    }
    slotRetries++;

    let puzzle: Puzzle | null = null;

    if (currentSlot === 'self_play') {
      const cached = activeScheduler.minedOverflow[targetDifficulty].shift();
      if (cached) {
        recordMotifUsed(activeScheduler, targetDifficulty, 'self_play');
        return { requested: cached, overflow };
      }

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
          goal: cand.goal,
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
      const recentFamilies = activeScheduler.recentFamilies?.[targetDifficulty] ?? [];
      const effectiveWindow =
        attempt < Math.floor(maxAttempts * 0.55)
          ? COOLDOWN_WINDOW[targetDifficulty]
          : attempt < Math.floor(maxAttempts * 0.8)
            ? 3
            : 1;
      const effectiveFamilyWindow =
        attempt < Math.floor(maxAttempts * 0.5)
          ? Math.min(FAMILY_COOLDOWN[targetDifficulty], 4)
          : attempt < Math.floor(maxAttempts * 0.78)
            ? 2
            : 1;
      const recentSlice = recent.slice(-effectiveWindow);
      const recentFamSlice = recentFamilies.slice(-effectiveFamilyWindow);
      const puzzleFam = getThemeFamily(puzzle.motifKey);
      const isCoolingDown =
        !forcedMotifKey &&
        puzzle.motifKey !== 'self_play' &&
        attempt < maxAttempts - 8 &&
        (recentSlice.includes(puzzle.motifKey) || recentFamSlice.includes(puzzleFam));

      if (isCoolingDown) {
        overflow.push(puzzle);
        currentSlot = nextMotifFromBag(activeScheduler, targetDifficulty);
        slotRetries = 0;
        continue;
      }

      recordMotifUsed(activeScheduler, targetDifficulty, puzzle.motifKey);
      return { requested: puzzle, overflow };
    } else {
      if (
        puzzle.source === 'self-play' &&
        activeScheduler.minedOverflow[puzzle.difficulty].length < 8
      ) {
        activeScheduler.minedOverflow[puzzle.difficulty].push(puzzle);
      } else {
        overflow.push(puzzle);
      }
    }
  }

  return { requested: null, overflow };
}
