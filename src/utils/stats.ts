import {
  BoardStyle,
  ChallengeBestScores,
  Difficulty,
  DifficultyMode,
  MotifStats,
  SessionStats,
  VolumeSettings,
} from '../types/chess';
import { DEFAULT_VOLUME_SETTINGS } from './sound';

const STATS_KEY = 'tactica_session_stats_v1';
const THEME_KEY = 'tactica_theme';
const MUTE_KEY = 'tactica_muted';
const VOLUME_KEY = 'tactica_volume_mixer_v1';
const MODE_KEY = 'tactica_mode';
const BOARD_STYLE_KEY = 'tactica_board_style';

export const STARTING_ELO = 1200;
const MAX_ELO_HISTORY = 40;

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
};

export function loadStats(): SessionStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return structuredClone(DEFAULT_STATS);
    const parsed = JSON.parse(raw) as Partial<SessionStats>;

    const elo = typeof parsed.elo === 'number' && Number.isFinite(parsed.elo)
      ? Math.round(Math.max(400, Math.min(3000, parsed.elo)))
      : STARTING_ELO;
    const peakElo = typeof parsed.peakElo === 'number' && Number.isFinite(parsed.peakElo)
      ? Math.max(elo, Math.round(parsed.peakElo))
      : Math.max(elo, STARTING_ELO);
    const eloHistory =
      Array.isArray(parsed.eloHistory) && parsed.eloHistory.length > 0
        ? parsed.eloHistory
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
            .slice(-MAX_ELO_HISTORY)
        : [elo];

    const byMotif: Record<string, MotifStats> = {};
    if (parsed.byMotif && typeof parsed.byMotif === 'object') {
      for (const [k, v] of Object.entries(parsed.byMotif)) {
        if (v && typeof v === 'object' && typeof v.label === 'string') {
          byMotif[k] = {
            label: v.label,
            difficulty:
              v.difficulty === 'easy' || v.difficulty === 'medium' || v.difficulty === 'hard'
                ? v.difficulty
                : 'medium',
            solved: Number(v.solved) || 0,
            attempted: Number(v.attempted) || 0,
          };
        }
      }
    }

    return {
      elo,
      peakElo,
      eloHistory,
      lastEloDelta: typeof parsed.lastEloDelta === 'number' ? parsed.lastEloDelta : null,
      currentStreak: Number(parsed.currentStreak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      totalSolved: Number(parsed.totalSolved) || 0,
      totalAttempted: Number(parsed.totalAttempted) || 0,
      cleanSolves: Number(parsed.cleanSolves) || 0,
      byDifficulty: {
        easy: {
          solved: Number(parsed.byDifficulty?.easy?.solved) || 0,
          attempted: Number(parsed.byDifficulty?.easy?.attempted) || 0,
        },
        medium: {
          solved: Number(parsed.byDifficulty?.medium?.solved) || 0,
          attempted: Number(parsed.byDifficulty?.medium?.attempted) || 0,
        },
        hard: {
          solved: Number(parsed.byDifficulty?.hard?.solved) || 0,
          attempted: Number(parsed.byDifficulty?.hard?.attempted) || 0,
        },
      },
      byMotif,
      bestScores: {
        rush3: Number(parsed.bestScores?.rush3) || 0,
        rush5: Number(parsed.bestScores?.rush5) || 0,
        survival: Number(parsed.bestScores?.survival) || 0,
      },
    };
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

  saveStats(next);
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
  saveStats(next);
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

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted));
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
