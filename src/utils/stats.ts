import {
  BoardScaleMode,
  BoardStyle,
  ChallengeBestScores,
  DailyGoalOption,
  Difficulty,
  DifficultyMode,
  MotifStats,
  PieceSet,
  SavedGameRecord,
  SessionStats,
  StoredPuzzleEntry,
  VolumeSettings,
} from '../types/chess';
import { LearnProgressState } from '../types/learn';
import { DEFAULT_VOLUME_SETTINGS } from './sound';
import { sanitizeGameArchive } from './gameArchive';
import { loadHapticsEnabled } from './haptics';
import { sanitizeLearnProgress } from './learnProgress';
import { sanitizeStoredPuzzleList } from './puzzleLibrary';

const STATS_KEY = 'tactica_session_stats_v1';
const THEME_KEY = 'tactica_theme';
const MUTE_KEY = 'tactica_muted';
const VOLUME_KEY = 'tactica_volume_mixer_v1';
const MODE_KEY = 'tactica_mode';
const BOARD_STYLE_KEY = 'tactica_board_style';
const PIECE_SET_KEY = 'tactica_piece_set_v1';
const CONFIRM_PROMOTION_KEY = 'tactica_confirm_promotion_v1';
const AUTO_QUEEN_KEY = 'tactica_auto_queen_v1';
const PREMOVES_KEY = 'tactica_premoves_enabled_v1';

export const STARTING_ELO = 1200;
const MAX_ELO_HISTORY = 40;

export const DAILY_GOAL_OPTIONS: readonly DailyGoalOption[] = [5, 10, 15, 20, 30];
export const DEFAULT_DAILY_GOAL: DailyGoalOption = 10;

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousDateKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getLocalDateKey(prev);
}

export function sanitizeDailyGoal(val: unknown): DailyGoalOption {
  if (val === 5 || val === 10 || val === 15 || val === 20 || val === 30) return val;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const closest = DAILY_GOAL_OPTIONS.reduce((best, opt) =>
      Math.abs(opt - val) < Math.abs(best - val) ? opt : best
    );
    return closest;
  }
  return DEFAULT_DAILY_GOAL;
}

export interface DailyProgress {
  goal: DailyGoalOption;
  solvedToday: number;
  streak: number;
  completedToday: boolean;
}

export function getDailyProgress(stats: SessionStats, now = new Date()): DailyProgress {
  const today = getLocalDateKey(now);
  const yesterday = getPreviousDateKey(now);
  const goal = sanitizeDailyGoal(stats.dailyGoal);
  const solvedToday = stats.dailyLastDate === today ? Math.max(0, stats.dailySolvedCount ?? 0) : 0;
  const hitDate = stats.dailyGoalHitDate;
  const streak =
    hitDate === today || hitDate === yesterday ? Math.max(0, stats.dailyStreak ?? 0) : 0;
  return {
    goal,
    solvedToday,
    streak,
    completedToday: solvedToday >= goal,
  };
}

export function setDailyGoal(prev: SessionStats, nextGoal: DailyGoalOption): SessionStats {
  const goal = sanitizeDailyGoal(nextGoal);
  const now = new Date();
  const today = getLocalDateKey(now);
  const progress = getDailyProgress(prev, now);
  let dailyStreak = progress.streak;
  let dailyGoalHitDate = prev.dailyGoalHitDate;

  if (progress.solvedToday >= goal && dailyGoalHitDate !== today) {
    dailyStreak = progress.streak + 1;
    dailyGoalHitDate = today;
  }

  return {
    ...prev,
    dailyGoal: goal,
    dailySolvedCount: progress.solvedToday,
    dailyLastDate: prev.dailyLastDate ?? today,
    dailyStreak,
    dailyGoalHitDate,
  };
}

const DAILY_STREAK_NOTIFIED_KEY = 'tactica.dailyStreakNotifiedDate';

export function hasNotifiedDailyStreakToday(now = new Date()): boolean {
  try {
    return window.localStorage.getItem(DAILY_STREAK_NOTIFIED_KEY) === getLocalDateKey(now);
  } catch {
    return false;
  }
}

export function markDailyStreakNotifiedToday(now = new Date()): void {
  try {
    window.localStorage.setItem(DAILY_STREAK_NOTIFIED_KEY, getLocalDateKey(now));
  } catch {
    // Ignore storage errors
  }
}

export const DEFAULT_STATS: SessionStats = {
  elo: STARTING_ELO,
  peakElo: STARTING_ELO,
  eloHistory: [STARTING_ELO],
  lastEloDelta: null,
  currentStreak: 0,
  bestStreak: 0,
  totalSolved: 0,
  totalAttempted: 0,
  cleanSolves: 0,
  byDifficulty: {
    easy: { solved: 0, attempted: 0 },
    medium: { solved: 0, attempted: 0 },
    hard: { solved: 0, attempted: 0 },
  },
  byMotif: {},
  bestScores: {
    rush3: 0,
    rush5: 0,
    survival: 0,
  },
  dailyGoal: DEFAULT_DAILY_GOAL,
  dailySolvedCount: 0,
  dailyStreak: 0,
};

export function loadStats(): SessionStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return structuredClone(DEFAULT_STATS);
    return sanitizeStatsObject(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_STATS);
  }
}

export function saveStats(stats: SessionStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function eloToAdaptiveDifficulty(elo: number): Difficulty {
  if (elo < 1150) return 'easy';
  if (elo <= 1750) return 'medium';
  return 'hard';
}

export interface RecordOutcomeInput {
  difficulty: Difficulty;
  puzzleElo: number;
  motifKey: string;
  motifLabel: string;
  outcome: 'clean-solve' | 'assisted-solve' | 'failed';
  rated?: boolean;
}

export function recordPuzzleOutcome(
  prev: SessionStats,
  input: RecordOutcomeInput
): { stats: SessionStats; eloDelta: number } {
  const { difficulty, puzzleElo, motifKey, motifLabel, outcome, rated = true } = input;

  const next: SessionStats = {
    ...prev,
    eloHistory: [...prev.eloHistory],
    byDifficulty: {
      easy: { ...prev.byDifficulty.easy },
      medium: { ...prev.byDifficulty.medium },
      hard: { ...prev.byDifficulty.hard },
    },
    byMotif: { ...prev.byMotif },
    bestScores: { ...prev.bestScores },
  };

  next.totalAttempted += 1;
  next.byDifficulty[difficulty].attempted += 1;

  // Track motif accuracy (ignore generic self_play for weakness drills unless needed)
  if (motifKey && motifKey !== 'self_play') {
    const existing = next.byMotif[motifKey] ?? {
      label: motifLabel,
      difficulty,
      solved: 0,
      attempted: 0,
    };
    next.byMotif[motifKey] = {
      label: motifLabel || existing.label,
      difficulty,
      attempted: existing.attempted + 1,
      solved: existing.solved + (outcome === 'clean-solve' ? 1 : 0),
    };
  }

  if (outcome === 'clean-solve') {
    next.totalSolved += 1;
    next.cleanSolves += 1;
    next.currentStreak += 1;
    next.bestStreak = Math.max(next.bestStreak, next.currentStreak);
    next.byDifficulty[difficulty].solved += 1;
  } else if (outcome === 'assisted-solve') {
    next.totalSolved += 1;
    next.currentStreak = 0;
    next.byDifficulty[difficulty].solved += 1;
  } else {
    next.currentStreak = 0;
  }

  // Track daily goal progress & consecutive day streak (local date)
  const now = new Date();
  const today = getLocalDateKey(now);
  const daily = getDailyProgress(prev, now);
  next.dailyGoal = daily.goal;
  next.dailyLastDate = today;
  next.dailyStreak = daily.streak;
  next.dailyGoalHitDate = prev.dailyGoalHitDate;
  if (outcome === 'clean-solve' || outcome === 'assisted-solve') {
    const nextSolvedToday = daily.solvedToday + 1;
    next.dailySolvedCount = nextSolvedToday;
    if (nextSolvedToday >= daily.goal && prev.dailyGoalHitDate !== today) {
      next.dailyStreak = daily.streak + 1;
      next.dailyGoalHitDate = today;
    }
  } else {
    next.dailySolvedCount = daily.solvedToday;
  }

  let eloDelta = 0;
  if (rated) {
    const expected = 1 / (1 + Math.pow(10, (puzzleElo - prev.elo) / 400));
    const score = outcome === 'clean-solve' ? 1 : outcome === 'assisted-solve' ? 0.35 : 0;
    const kFactor = prev.totalAttempted < 20 ? 32 : 20;
    let rawDelta = Math.round(kFactor * (score - expected));

    // Guarantee clear directional feedback on clean wins / outright fails
    if (outcome === 'clean-solve' && rawDelta < 3) rawDelta = 3;
    if (outcome === 'failed' && rawDelta > -3) rawDelta = -3;

    const updatedElo = Math.max(400, Math.min(3000, prev.elo + rawDelta));
    eloDelta = updatedElo - prev.elo;
    next.elo = updatedElo;
    next.peakElo = Math.max(prev.peakElo, updatedElo);
    next.lastEloDelta = eloDelta;
    next.eloHistory.push(updatedElo);
    if (next.eloHistory.length > MAX_ELO_HISTORY) {
      next.eloHistory = next.eloHistory.slice(-MAX_ELO_HISTORY);
    }
  }

  return { stats: next, eloDelta };
}

export function recordChallengeBestScore(
  prev: SessionStats,
  key: keyof ChallengeBestScores,
  score: number
): SessionStats {
  if (score <= prev.bestScores[key]) return prev;
  const next: SessionStats = {
    ...prev,
    bestScores: {
      ...prev.bestScores,
      [key]: score,
    },
  };
  return next;
}

export interface WeakMotifEntry {
  motifKey: string;
  label: string;
  difficulty: Difficulty;
  solved: number;
  attempted: number;
  accuracy: number;
}

export function getWeakestMotifs(stats: SessionStats, limit = 4): WeakMotifEntry[] {
  const entries: WeakMotifEntry[] = Object.entries(stats.byMotif)
    .filter(([, v]) => v.attempted >= 1)
    .map(([motifKey, v]) => ({
      motifKey,
      label: v.label,
      difficulty: v.difficulty,
      solved: v.solved,
      attempted: v.attempted,
      accuracy: Math.round((v.solved / v.attempted) * 100),
    }));

  // Prioritize lower accuracy, breaking ties by more attempts
  entries.sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return b.attempted - a.attempted;
  });

  return entries.slice(0, limit);
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Fallback to light
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

export function loadVolumeSettings(): VolumeSettings {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VolumeSettings>;
      const clamp = (val: unknown, fallback: number) =>
        typeof val === 'number' && Number.isFinite(val)
          ? Math.max(0, Math.min(1, val))
          : fallback;
      return {
        muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
        master: clamp(parsed.master, DEFAULT_VOLUME_SETTINGS.master),
        moves: clamp(parsed.moves, DEFAULT_VOLUME_SETTINGS.moves),
        puzzles: clamp(parsed.puzzles, DEFAULT_VOLUME_SETTINGS.puzzles),
        events: clamp(parsed.events, DEFAULT_VOLUME_SETTINGS.events),
      };
    }
    const legacyMuted = localStorage.getItem(MUTE_KEY) === 'true';
    return { ...DEFAULT_VOLUME_SETTINGS, muted: legacyMuted };
  } catch {
    return { ...DEFAULT_VOLUME_SETTINGS };
  }
}

export function saveVolumeSettings(settings: VolumeSettings): void {
  try {
    localStorage.setItem(VOLUME_KEY, JSON.stringify(settings));
    localStorage.setItem(MUTE_KEY, String(settings.muted));
  } catch {
    // Ignore
  }
}

export function loadDifficultyMode(): DifficultyMode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === 'easy' || saved === 'medium' || saved === 'hard' || saved === 'adaptive') {
      return saved;
    }
  } catch {
    // Ignore
  }
  return 'medium';
}

export function saveDifficultyMode(mode: DifficultyMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Ignore
  }
}

export function loadBoardStyle(): BoardStyle {
  try {
    const saved = localStorage.getItem(BOARD_STYLE_KEY);
    if (saved === 'green' || saved === 'brown' || saved === 'blue') {
      return saved;
    }
    // Migrate legacy 'current' preference cleanly to the new default 'green'
    if (saved === 'current') {
      return 'green';
    }
  } catch {
    // Ignore
  }
  return 'green';
}

export function saveBoardStyle(style: BoardStyle): void {
  try {
    localStorage.setItem(BOARD_STYLE_KEY, style);
  } catch {
    // Ignore
  }
}

const VALID_PIECE_SETS = new Set<PieceSet>([
  'default',
  'libra',
  'pixel',
  'caliente',
  'maestro',
  'merida',
  'staunty',
  'tatiana',
]);

export function sanitizePieceSet(raw: unknown): PieceSet {
  return typeof raw === 'string' && VALID_PIECE_SETS.has(raw as PieceSet)
    ? (raw as PieceSet)
    : 'default';
}

export function loadPieceSet(): PieceSet {
  try {
    return sanitizePieceSet(localStorage.getItem(PIECE_SET_KEY));
  } catch {
    return 'default';
  }
}

export function savePieceSet(pieceSet: PieceSet): void {
  try {
    localStorage.setItem(PIECE_SET_KEY, sanitizePieceSet(pieceSet));
  } catch {
    // Ignore
  }
}

export function loadConfirmPromotion(): boolean {
  try {
    return localStorage.getItem(CONFIRM_PROMOTION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveConfirmPromotion(enabled: boolean): void {
  try {
    localStorage.setItem(CONFIRM_PROMOTION_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadAutoQueen(): boolean {
  try {
    return localStorage.getItem(AUTO_QUEEN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveAutoQueen(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_QUEEN_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadPremovesEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PREMOVES_KEY);
    // Enabled by default on local and bot games
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function savePremovesEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PREMOVES_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

const BOARD_SCALE_KEY = 'tactica_board_scale_v1';
const BOARD_SCALE_MODE_KEY = 'tactica_board_scale_mode_v1';
const SHOW_DAILY_GOAL_KEY = 'tactica_show_daily_goal_v1';

export const DEFAULT_BOARD_SCALE = 100;
export const MIN_BOARD_SCALE = 75;
export const MAX_BOARD_SCALE = 125;

export const BOARD_SCALE_MODES: readonly BoardScaleMode[] = ['auto', 'compact', 'balanced', 'max'];
export const DEFAULT_BOARD_SCALE_MODE: BoardScaleMode = 'auto';

export function sanitizeBoardScale(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return DEFAULT_BOARD_SCALE;
  return Math.max(MIN_BOARD_SCALE, Math.min(MAX_BOARD_SCALE, Math.round(val / 5) * 5));
}

export function loadBoardScale(): number {
  try {
    const raw = localStorage.getItem(BOARD_SCALE_KEY);
    if (!raw) return DEFAULT_BOARD_SCALE;
    return sanitizeBoardScale(Number(raw));
  } catch {
    return DEFAULT_BOARD_SCALE;
  }
}

export function saveBoardScale(scale: number): void {
  try {
    localStorage.setItem(BOARD_SCALE_KEY, String(sanitizeBoardScale(scale)));
  } catch {
    // Ignore
  }
}

export function sanitizeBoardScaleMode(val: unknown): BoardScaleMode {
  if (val === 'auto' || val === 'compact' || val === 'balanced' || val === 'max') {
    return val;
  }
  // Backward-compatible migration from legacy numeric boardScale values
  if (typeof val === 'number' && Number.isFinite(val)) {
    if (val <= 87) return 'compact';
    if (val >= 112) return 'max';
    if (Math.abs(val - 100) < 1) return 'auto';
    return 'balanced';
  }
  return DEFAULT_BOARD_SCALE_MODE;
}

export function loadBoardScaleMode(): BoardScaleMode {
  try {
    const raw = localStorage.getItem(BOARD_SCALE_MODE_KEY);
    if (raw) {
      return sanitizeBoardScaleMode(raw);
    }
    const legacy = localStorage.getItem(BOARD_SCALE_KEY);
    if (legacy) {
      const n = Number(legacy);
      if (Number.isFinite(n)) {
        return sanitizeBoardScaleMode(n);
      }
    }
  } catch {
    // Ignore
  }
  return DEFAULT_BOARD_SCALE_MODE;
}

export function saveBoardScaleMode(mode: BoardScaleMode): void {
  try {
    localStorage.setItem(BOARD_SCALE_MODE_KEY, sanitizeBoardScaleMode(mode));
  } catch {
    // Ignore
  }
}

export function loadShowDailyGoal(): boolean {
  try {
    const raw = localStorage.getItem(SHOW_DAILY_GOAL_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveShowDailyGoal(show: boolean): void {
  try {
    localStorage.setItem(SHOW_DAILY_GOAL_KEY, show ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

const VICTORY_ANIMATIONS_KEY = 'tactica_victory_animations_v1';

export function loadVictoryAnimations(): boolean {
  try {
    const raw = localStorage.getItem(VICTORY_ANIMATIONS_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveVictoryAnimations(enabled: boolean): void {
  try {
    localStorage.setItem(VICTORY_ANIMATIONS_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export interface BackupPreferences {
  theme: 'light' | 'dark';
  boardStyle: BoardStyle;
  pieceSet?: PieceSet;
  difficultyMode: DifficultyMode;
  volumeSettings: VolumeSettings;
  hapticsEnabled?: boolean;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  premovesEnabled?: boolean;
  boardScale?: number;
  boardScaleMode?: BoardScaleMode;
  showDailyGoal?: boolean;
  victoryAnimations?: boolean;
}

export interface BackupPayload {
  app: 'tactica';
  version: 1;
  exportedAt: string;
  stats: SessionStats;
  preferences: BackupPreferences;
  savedGames?: SavedGameRecord[];
  learnProgress?: LearnProgressState;
  savedPuzzles?: StoredPuzzleEntry[];
  missedPuzzles?: StoredPuzzleEntry[];
}

function sanitizeStatsObject(raw: unknown): SessionStats {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup is missing stats data.');
  }
  const parsed = raw as Partial<SessionStats>;
  const clampInt = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, Math.round(val)))
      : fallback;

  const elo = clampInt(parsed.elo, STARTING_ELO, 400, 3000);
  const peakElo = Math.max(elo, clampInt(parsed.peakElo, elo, 400, 3000));
  const eloHistory =
    Array.isArray(parsed.eloHistory) && parsed.eloHistory.length > 0
      ? parsed.eloHistory
          .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
          .map((n) => Math.max(400, Math.min(3000, Math.round(n))))
          .slice(-MAX_ELO_HISTORY)
      : [elo];

  const byMotif: Record<string, MotifStats> = {};
  if (parsed.byMotif && typeof parsed.byMotif === 'object') {
    for (const [k, v] of Object.entries(parsed.byMotif)) {
      if (!k || k.length > 80 || !v || typeof v !== 'object') continue;
      if (typeof v.label !== 'string') continue;
      const attempted = clampInt(v.attempted, 0, 0, 1_000_000);
      const solved = Math.min(attempted, clampInt(v.solved, 0, 0, 1_000_000));
      byMotif[k] = {
        label: v.label.slice(0, 80),
        difficulty:
          v.difficulty === 'easy' || v.difficulty === 'medium' || v.difficulty === 'hard'
            ? v.difficulty
            : 'medium',
        solved,
        attempted,
      };
    }
  }

  const sanitizeDiff = (d: unknown) => {
    const obj = d && typeof d === 'object' ? (d as { solved?: unknown; attempted?: unknown }) : {};
    const attempted = clampInt(obj.attempted, 0, 0, 1_000_000);
    const solved = Math.min(attempted, clampInt(obj.solved, 0, 0, 1_000_000));
    return { solved, attempted };
  };

  const totalAttempted = clampInt(parsed.totalAttempted, 0, 0, 1_000_000);
  const totalSolved = Math.min(totalAttempted, clampInt(parsed.totalSolved, 0, 0, 1_000_000));
  const cleanSolves = Math.min(totalSolved, clampInt(parsed.cleanSolves, 0, 0, 1_000_000));
  const currentStreak = clampInt(parsed.currentStreak, 0, 0, 100_000);
  const bestStreak = Math.max(currentStreak, clampInt(parsed.bestStreak, currentStreak, 0, 100_000));

  return {
    elo,
    peakElo,
    eloHistory: eloHistory.length > 0 ? eloHistory : [elo],
    lastEloDelta:
      typeof parsed.lastEloDelta === 'number' && Number.isFinite(parsed.lastEloDelta)
        ? Math.max(-500, Math.min(500, Math.round(parsed.lastEloDelta)))
        : null,
    currentStreak,
    bestStreak,
    totalSolved,
    totalAttempted,
    cleanSolves,
    byDifficulty: {
      easy: sanitizeDiff(parsed.byDifficulty?.easy),
      medium: sanitizeDiff(parsed.byDifficulty?.medium),
      hard: sanitizeDiff(parsed.byDifficulty?.hard),
    },
    byMotif,
    bestScores: {
      rush3: clampInt(parsed.bestScores?.rush3, 0, 0, 10_000),
      rush5: clampInt(parsed.bestScores?.rush5, 0, 0, 10_000),
      survival: clampInt(parsed.bestScores?.survival, 0, 0, 10_000),
    },
    dailyGoal: sanitizeDailyGoal(parsed.dailyGoal),
    dailySolvedCount: clampInt(parsed.dailySolvedCount, 0, 0, 100_000),
    dailyLastDate:
      typeof parsed.dailyLastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dailyLastDate)
        ? parsed.dailyLastDate
        : undefined,
    dailyStreak: clampInt(parsed.dailyStreak, 0, 0, 100_000),
    dailyGoalHitDate:
      typeof parsed.dailyGoalHitDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.dailyGoalHitDate)
        ? parsed.dailyGoalHitDate
        : undefined,
  };
}

function sanitizeVolumeSettings(raw: unknown): VolumeSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<VolumeSettings>) : {};
  const clamp = (val: unknown, fallback: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0, Math.min(1, val))
      : fallback;
  return {
    muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_VOLUME_SETTINGS.muted,
    master: clamp(obj.master, DEFAULT_VOLUME_SETTINGS.master),
    moves: clamp(obj.moves, DEFAULT_VOLUME_SETTINGS.moves),
    puzzles: clamp(obj.puzzles, DEFAULT_VOLUME_SETTINGS.puzzles),
    events: clamp(obj.events, DEFAULT_VOLUME_SETTINGS.events),
  };
}

export function createBackupPayload(
  stats: SessionStats,
  preferences: BackupPreferences,
  savedGames?: SavedGameRecord[],
  learnProgress?: LearnProgressState,
  puzzleLibrary?: { saved: StoredPuzzleEntry[]; missed: StoredPuzzleEntry[] }
): BackupPayload {
  return {
    app: 'tactica',
    version: 1,
    exportedAt: new Date().toISOString(),
    stats: sanitizeStatsObject(stats),
    preferences: {
      theme: preferences.theme === 'dark' ? 'dark' : 'light',
      boardStyle:
        preferences.boardStyle === 'brown' || preferences.boardStyle === 'blue'
          ? preferences.boardStyle
          : 'green',
      pieceSet:
        preferences.pieceSet !== undefined
          ? sanitizePieceSet(preferences.pieceSet)
          : loadPieceSet(),
      difficultyMode:
        preferences.difficultyMode === 'easy' ||
        preferences.difficultyMode === 'medium' ||
        preferences.difficultyMode === 'hard' ||
        preferences.difficultyMode === 'adaptive'
          ? preferences.difficultyMode
          : 'medium',
      volumeSettings: sanitizeVolumeSettings(preferences.volumeSettings),
      hapticsEnabled:
        typeof preferences.hapticsEnabled === 'boolean'
          ? preferences.hapticsEnabled
          : loadHapticsEnabled(),
      confirmPromotion:
        typeof preferences.confirmPromotion === 'boolean'
          ? preferences.confirmPromotion
          : loadConfirmPromotion(),
      autoQueen:
        typeof preferences.autoQueen === 'boolean'
          ? preferences.autoQueen
          : loadAutoQueen(),
      premovesEnabled:
        typeof preferences.premovesEnabled === 'boolean'
          ? preferences.premovesEnabled
          : loadPremovesEnabled(),
      boardScale:
        preferences.boardScale !== undefined
          ? sanitizeBoardScale(preferences.boardScale)
          : loadBoardScale(),
      boardScaleMode:
        preferences.boardScaleMode !== undefined
          ? sanitizeBoardScaleMode(preferences.boardScaleMode)
          : preferences.boardScale !== undefined
            ? sanitizeBoardScaleMode(preferences.boardScale)
            : loadBoardScaleMode(),
      showDailyGoal:
        typeof preferences.showDailyGoal === 'boolean'
          ? preferences.showDailyGoal
          : loadShowDailyGoal(),
      victoryAnimations:
        typeof preferences.victoryAnimations === 'boolean'
          ? preferences.victoryAnimations
          : loadVictoryAnimations(),
    },
    ...(savedGames ? { savedGames: sanitizeGameArchive(savedGames) } : {}),
    ...(learnProgress ? { learnProgress: sanitizeLearnProgress(learnProgress) } : {}),
    ...(puzzleLibrary
      ? {
          savedPuzzles: sanitizeStoredPuzzleList(puzzleLibrary.saved),
          missedPuzzles: sanitizeStoredPuzzleList(puzzleLibrary.missed),
        }
      : {}),
  };
}

export function exportBackupJson(
  stats: SessionStats,
  preferences: BackupPreferences,
  savedGames?: SavedGameRecord[],
  learnProgress?: LearnProgressState,
  puzzleLibrary?: { saved: StoredPuzzleEntry[]; missed: StoredPuzzleEntry[] }
): string {
  return JSON.stringify(
    createBackupPayload(stats, preferences, savedGames, learnProgress, puzzleLibrary),
    null,
    2
  );
}

export function parseAndSanitizeBackup(rawJson: string): BackupPayload {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    throw new Error('Paste or choose a Tactica backup JSON file.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON syntax. Please check your backup file.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must contain a JSON object.');
  }
  const obj = parsed as Partial<BackupPayload>;
  if (obj.app !== undefined && obj.app !== 'tactica') {
    throw new Error('This file does not appear to be a Tactica backup.');
  }
  if (obj.version !== undefined && obj.version !== 1) {
    throw new Error(`Unsupported backup version: ${String(obj.version)}.`);
  }

  const stats = sanitizeStatsObject(obj.stats);
  const rawPrefs =
    obj.preferences && typeof obj.preferences === 'object'
      ? (obj.preferences as Partial<BackupPreferences>)
      : {};

  const theme: 'light' | 'dark' =
    rawPrefs.theme === 'dark' || rawPrefs.theme === 'light'
      ? rawPrefs.theme
      : loadTheme();
  const boardStyle: BoardStyle =
    rawPrefs.boardStyle === 'green' ||
    rawPrefs.boardStyle === 'brown' ||
    rawPrefs.boardStyle === 'blue'
      ? rawPrefs.boardStyle
      : loadBoardStyle();
  const difficultyMode: DifficultyMode =
    rawPrefs.difficultyMode === 'easy' ||
    rawPrefs.difficultyMode === 'medium' ||
    rawPrefs.difficultyMode === 'hard' ||
    rawPrefs.difficultyMode === 'adaptive'
      ? rawPrefs.difficultyMode
      : loadDifficultyMode();
  const volumeSettings =
    rawPrefs.volumeSettings !== undefined
      ? sanitizeVolumeSettings(rawPrefs.volumeSettings)
      : loadVolumeSettings();

  return {
    app: 'tactica',
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string' && obj.exportedAt.length <= 64
        ? obj.exportedAt
        : new Date().toISOString(),
    stats,
    preferences: {
      theme,
      boardStyle,
      pieceSet:
        rawPrefs.pieceSet !== undefined ? sanitizePieceSet(rawPrefs.pieceSet) : loadPieceSet(),
      difficultyMode,
      volumeSettings,
      hapticsEnabled:
        typeof rawPrefs.hapticsEnabled === 'boolean'
          ? rawPrefs.hapticsEnabled
          : loadHapticsEnabled(),
      confirmPromotion:
        typeof rawPrefs.confirmPromotion === 'boolean'
          ? rawPrefs.confirmPromotion
          : loadConfirmPromotion(),
      autoQueen:
        typeof rawPrefs.autoQueen === 'boolean'
          ? rawPrefs.autoQueen
          : loadAutoQueen(),
      premovesEnabled:
        typeof rawPrefs.premovesEnabled === 'boolean'
          ? rawPrefs.premovesEnabled
          : loadPremovesEnabled(),
      boardScale:
        rawPrefs.boardScale !== undefined
          ? sanitizeBoardScale(rawPrefs.boardScale)
          : loadBoardScale(),
      boardScaleMode:
        rawPrefs.boardScaleMode !== undefined
          ? sanitizeBoardScaleMode(rawPrefs.boardScaleMode)
          : rawPrefs.boardScale !== undefined
            ? sanitizeBoardScaleMode(rawPrefs.boardScale)
            : loadBoardScaleMode(),
      showDailyGoal:
        typeof rawPrefs.showDailyGoal === 'boolean'
          ? rawPrefs.showDailyGoal
          : loadShowDailyGoal(),
      victoryAnimations:
        typeof rawPrefs.victoryAnimations === 'boolean'
          ? rawPrefs.victoryAnimations
          : loadVictoryAnimations(),
    },
    ...(obj.savedGames !== undefined ? { savedGames: sanitizeGameArchive(obj.savedGames) } : {}),
    ...(obj.learnProgress !== undefined
      ? { learnProgress: sanitizeLearnProgress(obj.learnProgress) }
      : {}),
    ...(obj.savedPuzzles !== undefined
      ? { savedPuzzles: sanitizeStoredPuzzleList(obj.savedPuzzles) }
      : {}),
    ...(obj.missedPuzzles !== undefined
      ? { missedPuzzles: sanitizeStoredPuzzleList(obj.missedPuzzles) }
      : {}),
  };
}

