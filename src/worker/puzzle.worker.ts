import {
  Difficulty,
  Puzzle,
  PuzzleCategoryFilter,
  WorkerRequest,
  WorkerResponse,
} from '../types/chess';
import {
  createMotifScheduler,
  generatePuzzleForDifficulty,
  puzzleMatchesCategory,
  recordMotifUsed,
} from '../engine/generator';
import { analyzeWrongMoveRefutation } from '../engine/refuter';

const TARGET_QUEUE_SIZE = 5;
const MAX_SEEN_HASHES = 2000;
const TOPUP_ATTEMPTS_PER_TICK = 3;
const TOPUP_BASE_DELAY_MS = 24;
const TOPUP_FAILURE_BASE_MS = 150;
const TOPUP_FAILURE_MAX_MS = 30000;
const MAX_CONSECUTIVE_TOPUP_FAILURES = 6;
const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const queues: Record<Difficulty, Puzzle[]> = {
  easy: [],
  medium: [],
  hard: [],
};

const seenHashes = new Set<string>();
const motifScheduler = createMotifScheduler();

let isToppingUp = false;
let topUpTimer: ReturnType<typeof setTimeout> | null = null;
let consecutiveTopUpFailures = 0;

let pendingPuzzleRequest: {
  difficulty: Difficulty;
  requestId: string;
  forcedMotifKey?: string;
  category?: PuzzleCategoryFilter;
} | null = null;
let requestDispatchTimer: ReturnType<typeof setTimeout> | null = null;

function pruneSeenHashesIfNeeded(): void {
  if (seenHashes.size > MAX_SEEN_HASHES) {
    let removed = 0;
    for (const h of seenHashes) {
      seenHashes.delete(h);
      removed++;
      if (removed >= 400) break;
    }
  }
}

function getQueueCounts(): Record<Difficulty, number> {
  return {
    easy: queues.easy.length,
    medium: queues.medium.length,
    hard: queues.hard.length,
  };
}

function isHashQueued(fenHash: string): boolean {
  for (const d of DIFFICULTIES) {
    if (queues[d].some((p) => p.fenHash === fenHash)) return true;
  }
  return false;
}

function post(msg: WorkerResponse): void {
  self.postMessage(msg);
}

function cancelPendingTopUp(): void {
  if (topUpTimer !== null) {
    clearTimeout(topUpTimer);
    topUpTimer = null;
  }
  isToppingUp = false;
}

function enqueueOverflow(overflow: Puzzle[], acceptedHash?: string): void {
  for (const p of overflow) {
    const q = queues[p.difficulty];
    // Avoid filling a queue with duplicate motif families
    const alreadyInQueue = q.some((existing) => existing.motifKey === p.motifKey);
    const recentlyUsed = motifScheduler.recentMotifs[p.difficulty].includes(p.motifKey);
    if (q.length < TARGET_QUEUE_SIZE + 1 && !alreadyInQueue && !recentlyUsed) {
      q.push(p);
      recordMotifUsed(motifScheduler, p.difficulty, p.motifKey);
    } else if (p.fenHash !== acceptedHash && !isHashQueued(p.fenHash)) {
      // Do not permanently burn seenHashes for discarded overflow puzzles
      seenHashes.delete(p.fenHash);
    }
  }
}

function computeTopUpDelay(): number {
  if (consecutiveTopUpFailures <= 0) return TOPUP_BASE_DELAY_MS;
  return Math.min(
    TOPUP_FAILURE_MAX_MS,
    TOPUP_FAILURE_BASE_MS * Math.pow(2, consecutiveTopUpFailures - 1)
  );
}

function scheduleBackgroundTopUp(priority?: Difficulty): void {
  if (isToppingUp) return;
  if (consecutiveTopUpFailures >= MAX_CONSECUTIVE_TOPUP_FAILURES) return;

  const ordered: Difficulty[] = priority
    ? [priority, ...DIFFICULTIES.filter((d) => d !== priority)]
    : DIFFICULTIES;

  const nextDiff = ordered.find((d) => queues[d].length < TARGET_QUEUE_SIZE);
  if (!nextDiff) {
    consecutiveTopUpFailures = 0;
    return;
  }

  isToppingUp = true;
  const delay = computeTopUpDelay();
  topUpTimer = setTimeout(() => {
    isToppingUp = false;
    topUpTimer = null;

    try {
      pruneSeenHashesIfNeeded();
      const { requested, overflow } = generatePuzzleForDifficulty(
        nextDiff,
        seenHashes,
        TOPUP_ATTEMPTS_PER_TICK,
        motifScheduler
      );
      let madeProgress = false;
      if (requested) {
        queues[nextDiff].push(requested);
        madeProgress = true;
      }
      const prevTotal = queues.easy.length + queues.medium.length + queues.hard.length;
      enqueueOverflow(overflow, requested?.fenHash);
      const nextTotal = queues.easy.length + queues.medium.length + queues.hard.length;
      if (nextTotal > prevTotal) {
        madeProgress = true;
      }

      if (madeProgress) {
        consecutiveTopUpFailures = 0;
        post({ type: 'QUEUE_STATUS', queueCounts: getQueueCounts() });
      } else {
        consecutiveTopUpFailures++;
      }
    } catch {
      consecutiveTopUpFailures++;
    }

    scheduleBackgroundTopUp(priority);
  }, delay);
}

function executePuzzleRequest(
  difficulty: Difficulty,
  requestId: string,
  forcedMotifKey?: string,
  category?: PuzzleCategoryFilter
): void {
  cancelPendingTopUp();
  consecutiveTopUpFailures = 0;

  const activeCategory = category && category !== 'all' ? category : undefined;

  if (forcedMotifKey) {
    // Check if any pre-warmed queue already has a puzzle matching this motif
    for (const d of DIFFICULTIES) {
      const idx = queues[d].findIndex((p) => p.motifKey === forcedMotifKey);
      if (idx !== -1) {
        const [matched] = queues[d].splice(idx, 1);
        post({
          type: 'PUZZLE_READY',
          puzzle: matched,
          requestId,
          queueCounts: getQueueCounts(),
        });
        scheduleBackgroundTopUp(difficulty);
        return;
      }
    }
  } else if (activeCategory) {
    const idx = queues[difficulty].findIndex((p) => puzzleMatchesCategory(p, activeCategory));
    if (idx !== -1) {
      const [matched] = queues[difficulty].splice(idx, 1);
      post({
        type: 'PUZZLE_READY',
        puzzle: matched,
        requestId,
        queueCounts: getQueueCounts(),
      });
      scheduleBackgroundTopUp(difficulty);
      return;
    }
  } else {
    const queued = queues[difficulty].shift();
    if (queued) {
      post({
        type: 'PUZZLE_READY',
        puzzle: queued,
        requestId,
        queueCounts: getQueueCounts(),
      });
      scheduleBackgroundTopUp(difficulty);
      return;
    }
  }

  pruneSeenHashesIfNeeded();
  let found: Puzzle | null = null;

  for (let round = 0; round < 3 && !found; round++) {
    const { requested, overflow } = generatePuzzleForDifficulty(
      difficulty,
      seenHashes,
      forcedMotifKey || activeCategory ? 45 : 80,
      motifScheduler,
      forcedMotifKey,
      activeCategory
    );
    if (requested) {
      found = requested;
    }
    enqueueOverflow(overflow, found?.fenHash);
    if (!found && !forcedMotifKey && !activeCategory && queues[difficulty].length > 0) {
      found = queues[difficulty].shift() ?? null;
    }
  }

  // Fallback to general puzzle if a very narrow motif/category exhausts unique positions in session
  if (!found && (forcedMotifKey || activeCategory)) {
    const { requested, overflow } = generatePuzzleForDifficulty(
      difficulty,
      seenHashes,
      60,
      motifScheduler
    );
    found = requested;
    enqueueOverflow(overflow, found?.fenHash);
  }

  if (found) {
    post({
      type: 'PUZZLE_READY',
      puzzle: found,
      requestId,
      queueCounts: getQueueCounts(),
    });
  } else {
    post({
      type: 'ERROR',
      message: 'Could not generate a verified puzzle right now. Please try again.',
      requestId,
    });
  }

  scheduleBackgroundTopUp(difficulty);
}

function schedulePuzzleRequest(
  difficulty: Difficulty,
  requestId: string,
  forcedMotifKey?: string,
  category?: PuzzleCategoryFilter
): void {
  // Coalesce superseded REQUEST_PUZZLE messages arriving before dispatch
  pendingPuzzleRequest = { difficulty, requestId, forcedMotifKey, category };
  cancelPendingTopUp();

  if (requestDispatchTimer !== null) return;
  requestDispatchTimer = setTimeout(() => {
    requestDispatchTimer = null;
    const req = pendingPuzzleRequest;
    pendingPuzzleRequest = null;
    if (req) {
      executePuzzleRequest(req.difficulty, req.requestId, req.forcedMotifKey, req.category);
    }
  }, 0);
}

function handleRefuteMove(fenBefore: string, wrongMoveUci: string, requestId: string): void {
  cancelPendingTopUp();

  try {
    const refutation = analyzeWrongMoveRefutation(fenBefore, wrongMoveUci);
    if (refutation) {
      post({
        type: 'REFUTATION_READY',
        refutation,
        requestId,
      });
    } else {
      post({
        type: 'ERROR',
        message: 'Could not analyze that move.',
        requestId,
      });
    }
  } catch {
    post({
      type: 'ERROR',
      message: 'Could not analyze that move.',
      requestId,
    });
  }

  scheduleBackgroundTopUp();
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  switch (msg.type) {
    case 'INIT': {
      if (msg.seenHashes) {
        for (const h of msg.seenHashes) {
          seenHashes.add(h);
        }
      }
      consecutiveTopUpFailures = 0;
      scheduleBackgroundTopUp('medium');
      break;
    }
    case 'REQUEST_PUZZLE': {
      schedulePuzzleRequest(msg.difficulty, msg.requestId, msg.forcedMotifKey, msg.category);
      break;
    }
    case 'REFUTE_MOVE': {
      handleRefuteMove(msg.fenBefore, msg.wrongMoveUci, msg.requestId);
      break;
    }
    case 'TOP_UP_QUEUES': {
      consecutiveTopUpFailures = 0;
      scheduleBackgroundTopUp(msg.targetDifficulty);
      break;
    }
    case 'RESET_SEEN': {
      seenHashes.clear();
      consecutiveTopUpFailures = 0;
      break;
    }
  }
};
