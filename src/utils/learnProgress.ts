import {
  LearnProgressState,
  LessonProgressRecord,
  OpeningProgressRecord,
  ReviewSchedule,
  VisionBestScores,
} from '../types/learn';

export const LEARN_PROGRESS_KEY = 'tactica_learn_progress_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export function createDefaultLearnProgress(): LearnProgressState {
  return {
    version: 1,
    lessons: {},
    openings: {},
    visionBest: {
      coord30: 0,
      coord60: 0,
      hangingBest: 0,
    },
    totalReviewsDone: 0,
  };
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeReview(raw: unknown): ReviewSchedule | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<ReviewSchedule>;
  return {
    intervalDays: clampNum(r.intervalDays, 1, 0.5, 365),
    easeFactor: clampNum(r.easeFactor, 2.5, 1.3, 3.2),
    nextReviewAt: clampNum(r.nextReviewAt, Date.now() + DAY_MS, 0, Date.now() + 500 * DAY_MS),
    streak: Math.round(clampNum(r.streak, 0, 0, 10000)),
    lastReviewedAt: clampNum(r.lastReviewedAt, Date.now(), 0, Date.now() + DAY_MS),
  };
}

export function sanitizeLearnProgress(raw: unknown): LearnProgressState {
  if (!raw || typeof raw !== 'object') return createDefaultLearnProgress();
  const obj = raw as Partial<LearnProgressState>;

  const lessons: Record<string, LessonProgressRecord> = {};
  if (obj.lessons && typeof obj.lessons === 'object') {
    for (const [id, rec] of Object.entries(obj.lessons)) {
      if (!rec || typeof rec !== 'object' || typeof id !== 'string' || !id) continue;
      const r = rec as Partial<LessonProgressRecord>;
      const status =
        r.status === 'mastered' || r.status === 'in_progress' || r.status === 'not_started'
          ? r.status
          : 'not_started';
      const rawStars = Math.round(clampNum(r.stars, 0, 0, 3));
      const stars = (rawStars === 3 ? 3 : rawStars === 2 ? 2 : rawStars === 1 ? 1 : 0) as
        | 0
        | 1
        | 2
        | 3;
      lessons[id] = {
        lessonId: id,
        status,
        completedStepIds: Array.isArray(r.completedStepIds)
          ? r.completedStepIds.filter((s): s is string => typeof s === 'string').slice(0, 32)
          : [],
        bestAccuracy: Math.round(clampNum(r.bestAccuracy, 0, 0, 100)),
        stars,
        attempts: Math.round(clampNum(r.attempts, 0, 0, 100000)),
        lastPracticedAt: clampNum(r.lastPracticedAt, Date.now(), 0, Date.now() + DAY_MS),
        review: sanitizeReview(r.review),
      };
    }
  }

  const openings: Record<string, OpeningProgressRecord> = {};
  if (obj.openings && typeof obj.openings === 'object') {
    for (const [id, rec] of Object.entries(obj.openings)) {
      if (!rec || typeof rec !== 'object' || typeof id !== 'string' || !id) continue;
      const r = rec as Partial<OpeningProgressRecord>;
      const rawStars = Math.round(clampNum(r.stars, 0, 0, 3));
      const stars = (rawStars === 3 ? 3 : rawStars === 2 ? 2 : rawStars === 1 ? 1 : 0) as
        | 0
        | 1
        | 2
        | 3;
      openings[id] = {
        openingId: id,
        learned: Boolean(r.learned),
        drilledCount: Math.round(clampNum(r.drilledCount, 0, 0, 100000)),
        bestAccuracy: Math.round(clampNum(r.bestAccuracy, 0, 0, 100)),
        stars,
        lastPracticedAt: clampNum(r.lastPracticedAt, Date.now(), 0, Date.now() + DAY_MS),
        review: sanitizeReview(r.review),
      };
    }
  }

  const rawVision = (obj.visionBest ?? {}) as Partial<VisionBestScores>;
  return {
    version: 1,
    lessons,
    openings,
    visionBest: {
      coord30: Math.round(clampNum(rawVision.coord30, 0, 0, 500)),
      coord60: Math.round(clampNum(rawVision.coord60, 0, 0, 1000)),
      hangingBest: Math.round(clampNum(rawVision.hangingBest, 0, 0, 1000)),
    },
    totalReviewsDone: Math.round(clampNum(obj.totalReviewsDone, 0, 0, 1_000_000)),
  };
}

export function loadLearnProgress(): LearnProgressState {
  try {
    const raw = localStorage.getItem(LEARN_PROGRESS_KEY);
    if (!raw) return createDefaultLearnProgress();
    return sanitizeLearnProgress(JSON.parse(raw));
  } catch {
    return createDefaultLearnProgress();
  }
}

export function saveLearnProgress(state: LearnProgressState): void {
  try {
    localStorage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/** Compute 1-3 star rating from total mistakes and hints used during a lesson or drill */
export function computeStarRating(mistakes: number, hintsUsed: number): 1 | 2 | 3 {
  if (mistakes === 0 && hintsUsed === 0) return 3;
  if (mistakes <= 2 && hintsUsed <= 1) return 2;
  return 1;
}

/**
 * SM-2-style spaced repetition update.
 * quality: 5 = clean solve, 3 = solved with minor hints/mistakes, 1 = struggled/multiple errors
 */
export function updateSm2Schedule(
  prev: ReviewSchedule | undefined,
  quality: 1 | 3 | 5,
  now = Date.now()
): ReviewSchedule {
  const easePrev = prev?.easeFactor ?? 2.5;
  const intervalPrev = prev?.intervalDays ?? 0;
  const streakPrev = prev?.streak ?? 0;

  let nextEase = easePrev + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  nextEase = Math.max(1.3, Math.min(3.0, Number(nextEase.toFixed(2))));

  let nextInterval: number;
  let nextStreak: number;

  if (quality < 3) {
    nextInterval = 0.5; // Review again in 12 hours
    nextStreak = 0;
  } else if (streakPrev === 0) {
    nextInterval = quality === 5 ? 2 : 1;
    nextStreak = 1;
  } else if (streakPrev === 1) {
    nextInterval = quality === 5 ? 6 : 3;
    nextStreak = 2;
  } else {
    const mult = quality === 5 ? nextEase : Math.max(1.2, nextEase * 0.78);
    nextInterval = Math.min(180, Math.round(intervalPrev * mult));
    nextStreak = streakPrev + 1;
  }

  return {
    intervalDays: nextInterval,
    easeFactor: nextEase,
    nextReviewAt: now + Math.round(nextInterval * DAY_MS),
    streak: nextStreak,
    lastReviewedAt: now,
  };
}

export function recordLessonStepProgress(
  state: LearnProgressState,
  lessonId: string,
  stepId: string
): LearnProgressState {
  const existing = state.lessons[lessonId];
  const completedStepIds = existing
    ? Array.from(new Set([...existing.completedStepIds, stepId]))
    : [stepId];
  const next: LearnProgressState = {
    ...state,
    lessons: {
      ...state.lessons,
      [lessonId]: {
        lessonId,
        status: existing?.status === 'mastered' ? 'mastered' : 'in_progress',
        completedStepIds,
        bestAccuracy: existing?.bestAccuracy ?? 0,
        stars: existing?.stars ?? 0,
        attempts: existing?.attempts ?? 0,
        lastPracticedAt: Date.now(),
        review: existing?.review,
      },
    },
  };
  saveLearnProgress(next);
  return next;
}

export function recordLessonCompleted(
  state: LearnProgressState,
  lessonId: string,
  allStepIds: string[],
  mistakes: number,
  hintsUsed: number,
  isDailyReview = false
): LearnProgressState {
  const existing = state.lessons[lessonId];
  const stars = computeStarRating(mistakes, hintsUsed);
  const accuracy = Math.max(
    25,
    Math.min(100, Math.round(100 - mistakes * 18 - hintsUsed * 10))
  );
  const quality: 1 | 3 | 5 =
    mistakes === 0 && hintsUsed === 0 ? 5 : mistakes <= 2 ? 3 : 1;

  const next: LearnProgressState = {
    ...state,
    totalReviewsDone: state.totalReviewsDone + (isDailyReview ? 1 : 0),
    lessons: {
      ...state.lessons,
      [lessonId]: {
        lessonId,
        status: 'mastered',
        completedStepIds: Array.from(
          new Set([...(existing?.completedStepIds ?? []), ...allStepIds])
        ),
        bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, accuracy),
        stars: Math.max(existing?.stars ?? 0, stars) as 0 | 1 | 2 | 3,
        attempts: (existing?.attempts ?? 0) + 1,
        lastPracticedAt: Date.now(),
        review: updateSm2Schedule(existing?.review, quality),
      },
    },
  };
  saveLearnProgress(next);
  return next;
}

export function recordOpeningLearned(
  state: LearnProgressState,
  openingId: string
): LearnProgressState {
  const existing = state.openings[openingId];
  const next: LearnProgressState = {
    ...state,
    openings: {
      ...state.openings,
      [openingId]: {
        openingId,
        learned: true,
        drilledCount: existing?.drilledCount ?? 0,
        bestAccuracy: existing?.bestAccuracy ?? 0,
        stars: existing?.stars ?? 0,
        lastPracticedAt: Date.now(),
        review: existing?.review ?? updateSm2Schedule(undefined, 3),
      },
    },
  };
  saveLearnProgress(next);
  return next;
}

export function recordOpeningDrillCompleted(
  state: LearnProgressState,
  openingId: string,
  mistakes: number,
  hintsUsed: number,
  isDailyReview = false
): LearnProgressState {
  const existing = state.openings[openingId];
  const stars = computeStarRating(mistakes, hintsUsed);
  const accuracy = Math.max(
    20,
    Math.min(100, Math.round(100 - mistakes * 16 - hintsUsed * 10))
  );
  const quality: 1 | 3 | 5 =
    mistakes === 0 && hintsUsed === 0 ? 5 : mistakes <= 2 ? 3 : 1;

  const next: LearnProgressState = {
    ...state,
    totalReviewsDone: state.totalReviewsDone + (isDailyReview ? 1 : 0),
    openings: {
      ...state.openings,
      [openingId]: {
        openingId,
        learned: true,
        drilledCount: (existing?.drilledCount ?? 0) + 1,
        bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, accuracy),
        stars: Math.max(existing?.stars ?? 0, stars) as 0 | 1 | 2 | 3,
        lastPracticedAt: Date.now(),
        review: updateSm2Schedule(existing?.review, quality),
      },
    },
  };
  saveLearnProgress(next);
  return next;
}

export function recordVisionBest(
  state: LearnProgressState,
  key: keyof VisionBestScores,
  score: number
): LearnProgressState {
  if (score <= state.visionBest[key]) return state;
  const next: LearnProgressState = {
    ...state,
    visionBest: {
      ...state.visionBest,
      [key]: score,
    },
  };
  saveLearnProgress(next);
  return next;
}

export interface DueReviewItem {
  kind: 'lesson' | 'opening';
  id: string;
  nextReviewAt: number;
}

export function getDueReviewItems(
  state: LearnProgressState,
  now = Date.now()
): DueReviewItem[] {
  const due: DueReviewItem[] = [];
  for (const rec of Object.values(state.lessons)) {
    if (rec.status === 'mastered' && rec.review && rec.review.nextReviewAt <= now) {
      due.push({ kind: 'lesson', id: rec.lessonId, nextReviewAt: rec.review.nextReviewAt });
    }
  }
  for (const rec of Object.values(state.openings)) {
    if (rec.review && rec.review.nextReviewAt <= now) {
      due.push({ kind: 'opening', id: rec.openingId, nextReviewAt: rec.review.nextReviewAt });
    }
  }
  due.sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  return due;
}
