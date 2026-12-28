import { Puzzle, PuzzleDeckFilter, PuzzleReviewMeta, StoredPuzzleEntry } from '../types/chess';

const SAVED_PUZZLES_KEY = 'tactica_saved_puzzles_v1';
const MISSED_PUZZLES_KEY = 'tactica_missed_puzzles_v1';
const MAX_DECK_SIZE = 150;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PuzzleLibraryState {
  saved: StoredPuzzleEntry[];
  missed: StoredPuzzleEntry[];
}

export interface ReviewQueueSummary {
  dueCount: number;
  totalTracked: number;
  nextDueAt: number | null;
}

function isValidPuzzle(raw: unknown): raw is Puzzle {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Partial<Puzzle>;
  if (
    typeof p.id !== 'string' ||
    typeof p.fen !== 'string' ||
    (p.turn !== 'w' && p.turn !== 'b') ||
    !Array.isArray(p.solution) ||
    p.solution.length === 0 ||
    typeof p.fenHash !== 'string' ||
    (p.difficulty !== 'easy' && p.difficulty !== 'medium' && p.difficulty !== 'hard') ||
    typeof p.motif !== 'string' ||
    typeof p.motifKey !== 'string' ||
    typeof p.elo !== 'number' ||
    !Number.isFinite(p.elo) ||
    !p.metrics ||
    typeof p.metrics !== 'object'
  ) {
    return false;
  }
  return p.solution.every(
    (m) =>
      m &&
      typeof m === 'object' &&
      typeof m.from === 'string' &&
      typeof m.to === 'string' &&
      typeof m.uci === 'string' &&
      typeof m.san === 'string'
  );
}

function sanitizeReviewMeta(raw: unknown): PuzzleReviewMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<PuzzleReviewMeta>;
  const clamp = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : fallback;
  const now = Date.now();
  return {
    intervalDays: clamp(r.intervalDays, 1, 0.5, 365),
    easeFactor: clamp(r.easeFactor, 2.5, 1.3, 3.2),
    nextReviewAt: clamp(r.nextReviewAt, now, 0, now + 500 * DAY_MS),
    streak: Math.round(clamp(r.streak, 0, 0, 10000)),
    lastReviewedAt: clamp(r.lastReviewedAt, now, 0, now + DAY_MS),
    lastResult: r.lastResult === 'solved' ? 'solved' : 'missed',
  };
}

export function sanitizeStoredPuzzleList(raw: unknown): StoredPuzzleEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: StoredPuzzleEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<StoredPuzzleEntry>;
    if (!isValidPuzzle(entry.puzzle)) continue;
    const hash = entry.puzzle.fenHash;
    if (seen.has(hash)) continue;
    seen.add(hash);
    const review = sanitizeReviewMeta(entry.review);
    out.push({
      puzzle: entry.puzzle,
      addedAt:
        typeof entry.addedAt === 'string' && entry.addedAt.length <= 64
          ? entry.addedAt
          : new Date().toISOString(),
      missCount:
        typeof entry.missCount === 'number' && Number.isFinite(entry.missCount)
          ? Math.max(0, Math.min(999, Math.round(entry.missCount)))
          : undefined,
      ...(review ? { review } : {}),
    });
    if (out.length >= MAX_DECK_SIZE) break;
  }
  return out;
}

function readList(key: string): StoredPuzzleEntry[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    return sanitizeStoredPuzzleList(JSON.parse(raw));
  } catch {
    return [];
  }
}

function writeList(key: string, items: StoredPuzzleEntry[]): void {
  let slice = items.slice(0, MAX_DECK_SIZE);
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      localStorage.setItem(key, JSON.stringify(slice));
      return;
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
      if (!isQuota || slice.length === 0) return;
      slice = slice.slice(0, Math.floor(slice.length * 0.7));
    }
  }
}

export function loadPuzzleLibrary(): PuzzleLibraryState {
  return {
    saved: readList(SAVED_PUZZLES_KEY),
    missed: readList(MISSED_PUZZLES_KEY),
  };
}

export function savePuzzleLibrary(lib: PuzzleLibraryState): void {
  writeList(SAVED_PUZZLES_KEY, lib.saved);
  writeList(MISSED_PUZZLES_KEY, lib.missed);
}

/**
 * SM-2 spaced-repetition update for missed and bookmarked puzzles.
 * - 'clean-solve': advances interval (1d -> 3d -> interval * ease) and bumps ease.
 * - 'assisted-solve': schedules short 1-day reinforcement review.
 * - 'miss': resets streak and schedules immediately due review.
 */
export function updatePuzzleReviewMeta(
  prev: PuzzleReviewMeta | undefined,
  outcome: 'clean-solve' | 'assisted-solve' | 'miss',
  now = Date.now()
): PuzzleReviewMeta {
  const easePrev = prev?.easeFactor ?? 2.5;
  const intervalPrev = Math.max(1, prev?.intervalDays ?? 0);
  const streakPrev = prev?.streak ?? 0;

  if (outcome === 'miss') {
    return {
      intervalDays: 0.5,
      easeFactor: Math.max(1.3, Number((easePrev - 0.2).toFixed(2))),
      nextReviewAt: now,
      streak: 0,
      lastReviewedAt: now,
      lastResult: 'missed',
    };
  }

  if (outcome === 'assisted-solve') {
    return {
      intervalDays: 1,
      easeFactor: Math.max(1.3, Number((easePrev - 0.08).toFixed(2))),
      nextReviewAt: now + DAY_MS,
      streak: Math.max(0, streakPrev),
      lastReviewedAt: now,
      lastResult: 'solved',
    };
  }

  const nextStreak = streakPrev + 1;
  const nextEase = Math.max(1.3, Math.min(3.0, Number((easePrev + 0.1).toFixed(2))));
  const nextInterval =
    nextStreak === 1
      ? 1
      : nextStreak === 2
        ? 3
        : Math.min(365, Math.max(4, Math.round(intervalPrev * nextEase)));

  return {
    intervalDays: nextInterval,
    easeFactor: nextEase,
    nextReviewAt: now + nextInterval * DAY_MS,
    streak: nextStreak,
    lastReviewedAt: now,
    lastResult: 'solved',
  };
}

export function toggleSavedPuzzle(
  current: StoredPuzzleEntry[],
  puzzle: Puzzle
): { list: StoredPuzzleEntry[]; isSaved: boolean } {
  const existingIdx = current.findIndex((e) => e.puzzle.fenHash === puzzle.fenHash);
  if (existingIdx !== -1) {
    const next = current.filter((_, i) => i !== existingIdx);
    writeList(SAVED_PUZZLES_KEY, next);
    return { list: next, isSaved: false };
  }
  const now = Date.now();
  const entry: StoredPuzzleEntry = {
    puzzle,
    addedAt: new Date(now).toISOString(),
    review: {
      intervalDays: 0.5,
      easeFactor: 2.5,
      nextReviewAt: now,
      streak: 0,
      lastReviewedAt: now,
      lastResult: 'missed',
    },
  };
  const next: StoredPuzzleEntry[] = [entry, ...current].slice(0, MAX_DECK_SIZE);
  writeList(SAVED_PUZZLES_KEY, next);
  return { list: next, isSaved: true };
}

export function recordMissedPuzzle(
  current: StoredPuzzleEntry[],
  puzzle: Puzzle,
  now = Date.now()
): StoredPuzzleEntry[] {
  const existingIdx = current.findIndex((e) => e.puzzle.fenHash === puzzle.fenHash);
  const nowIso = new Date(now).toISOString();
  let next: StoredPuzzleEntry[];
  if (existingIdx !== -1) {
    const existing = current[existingIdx];
    const updated: StoredPuzzleEntry = {
      puzzle,
      addedAt: nowIso,
      missCount: (existing.missCount ?? 1) + 1,
      review: updatePuzzleReviewMeta(existing.review, 'miss', now),
    };
    next = [updated, ...current.filter((_, i) => i !== existingIdx)];
  } else {
    next = [
      {
        puzzle,
        addedAt: nowIso,
        missCount: 1,
        review: updatePuzzleReviewMeta(undefined, 'miss', now),
      },
      ...current,
    ];
  }
  next = next.slice(0, MAX_DECK_SIZE);
  writeList(MISSED_PUZZLES_KEY, next);
  return next;
}

export function removeMissedPuzzle(
  current: StoredPuzzleEntry[],
  fenHash: string
): StoredPuzzleEntry[] {
  const next = current.filter((e) => e.puzzle.fenHash !== fenHash);
  if (next.length === current.length) return current;
  writeList(MISSED_PUZZLES_KEY, next);
  return next;
}

export function recordReviewAttempt(
  library: PuzzleLibraryState,
  puzzle: Puzzle,
  outcome: 'clean-solve' | 'assisted-solve' | 'miss',
  now = Date.now()
): PuzzleLibraryState {
  const hash = puzzle.fenHash;
  let savedChanged = false;
  const nextSaved = library.saved.map((entry) => {
    if (entry.puzzle.fenHash !== hash) return entry;
    savedChanged = true;
    return {
      ...entry,
      review: updatePuzzleReviewMeta(entry.review, outcome, now),
    };
  });

  let missedChanged = false;
  let nextMissed = library.missed;
  const missedIdx = library.missed.findIndex((e) => e.puzzle.fenHash === hash);

  if (missedIdx !== -1) {
    missedChanged = true;
    nextMissed = library.missed.map((entry) => {
      if (entry.puzzle.fenHash !== hash) return entry;
      return {
        ...entry,
        missCount: outcome === 'miss' ? (entry.missCount ?? 1) + 1 : entry.missCount,
        review: updatePuzzleReviewMeta(entry.review, outcome, now),
      };
    });
  } else if (outcome === 'miss' || outcome === 'assisted-solve') {
    missedChanged = true;
    const review = updatePuzzleReviewMeta(undefined, outcome, now);
    nextMissed = [
      {
        puzzle,
        addedAt: new Date(now).toISOString(),
        missCount: outcome === 'miss' ? 1 : 0,
        review,
      },
      ...library.missed,
    ].slice(0, MAX_DECK_SIZE);
  }

  if (savedChanged) writeList(SAVED_PUZZLES_KEY, nextSaved);
  if (missedChanged) writeList(MISSED_PUZZLES_KEY, nextMissed);
  if (!savedChanged && !missedChanged) return library;
  return {
    saved: savedChanged ? nextSaved : library.saved,
    missed: missedChanged ? nextMissed : library.missed,
  };
}

function collectUniqueTrackedEntries(library: PuzzleLibraryState): StoredPuzzleEntry[] {
  const map = new Map<string, StoredPuzzleEntry>();
  // Missed takes priority if a puzzle is both missed and bookmarked
  for (const entry of library.missed) {
    map.set(entry.puzzle.fenHash, entry);
  }
  for (const entry of library.saved) {
    const existing = map.get(entry.puzzle.fenHash);
    if (!existing) {
      map.set(entry.puzzle.fenHash, entry);
      continue;
    }
    // Prefer whichever review schedule is earlier (more urgent)
    const existingDue = existing.review?.nextReviewAt ?? 0;
    const candidateDue = entry.review?.nextReviewAt ?? 0;
    if (candidateDue < existingDue) {
      map.set(entry.puzzle.fenHash, {
        ...existing,
        review: entry.review,
      });
    }
  }
  return Array.from(map.values());
}

export function getDueReviewEntries(
  library: PuzzleLibraryState,
  now = Date.now()
): StoredPuzzleEntry[] {
  const tracked = collectUniqueTrackedEntries(library);
  return tracked
    .filter((entry) => (entry.review?.nextReviewAt ?? 0) <= now)
    .sort((a, b) => {
      const dueA = a.review?.nextReviewAt ?? 0;
      const dueB = b.review?.nextReviewAt ?? 0;
      if (dueA !== dueB) return dueA - dueB;
      return (b.missCount ?? 0) - (a.missCount ?? 0);
    });
}

export function getReviewQueueSummary(
  library: PuzzleLibraryState,
  now = Date.now()
): ReviewQueueSummary {
  const tracked = collectUniqueTrackedEntries(library);
  let dueCount = 0;
  let nextDueAt: number | null = null;
  for (const entry of tracked) {
    const dueAt = entry.review?.nextReviewAt ?? 0;
    if (dueAt <= now) {
      dueCount++;
    } else if (nextDueAt === null || dueAt < nextDueAt) {
      nextDueAt = dueAt;
    }
  }
  return {
    dueCount,
    totalTracked: tracked.length,
    nextDueAt,
  };
}

export function formatNextReviewTime(nextDueAt: number | null, now = Date.now()): string {
  if (nextDueAt === null) {
    return 'Bookmark or miss puzzles to build your spaced-repetition queue.';
  }
  const diffMs = Math.max(0, nextDueAt - now);
  const hours = Math.ceil(diffMs / (60 * 60 * 1000));
  if (hours <= 1) return 'Next review due in under an hour.';
  if (hours < 24) return `Next review due in ${hours} hours.`;
  const days = Math.round(diffMs / DAY_MS);
  if (days <= 1) return 'Next review due tomorrow.';
  return `Next review due in ${days} days.`;
}

export function pickNextDeckPuzzle(
  filter: Exclude<PuzzleDeckFilter, 'all'>,
  library: PuzzleLibraryState,
  currentHash?: string | null
): Puzzle | null {
  const list =
    filter === 'saved'
      ? library.saved
      : filter === 'missed'
        ? library.missed
        : getDueReviewEntries(library);
  if (list.length === 0) return null;
  if (!currentHash) return list[0].puzzle;
  const idx = list.findIndex((e) => e.puzzle.fenHash === currentHash);
  if (idx === -1) return list[0].puzzle;
  if (filter === 'review' && list.length === 1 && list[0].puzzle.fenHash === currentHash) {
    return list[0].puzzle;
  }
  return list[(idx + 1) % list.length].puzzle;
}
