import { Difficulty, Puzzle, WorkerRequest, WorkerResponse } from '../types/chess';
import {
  createMotifScheduler,
  generatePuzzleForDifficulty,
  recordMotifUsed,
} from '../engine/generator';
import { analyzeWrongMoveRefutation } from '../engine/refuter';

const TARGET_QUEUE_SIZE = 3;
const MAX_SEEN_HASHES = 1500;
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

function post(msg: WorkerResponse): void {
  self.postMessage(msg);
}

function enqueueOverflow(overflow: Puzzle[]): void {
  for (const p of overflow) {
    const q = queues[p.difficulty];
    // Avoid filling a queue with duplicate motif families
    const alreadyInQueue = q.some((existing) => existing.motifKey === p.motifKey);
    const recentlyUsed = motifScheduler.recentMotifs[p.difficulty].includes(p.motifKey);
    if (q.length < TARGET_QUEUE_SIZE + 1 && !alreadyInQueue && !recentlyUsed) {
      q.push(p);
      recordMotifUsed(motifScheduler, p.difficulty, p.motifKey);
    }
  }
}

function scheduleBackgroundTopUp(priority?: Difficulty): void {
  if (isToppingUp) return;

  const ordered: Difficulty[] = priority
    ? [priority, ...DIFFICULTIES.filter((d) => d !== priority)]
    : DIFFICULTIES;

  const nextDiff = ordered.find((d) => queues[d].length < TARGET_QUEUE_SIZE);
  if (!nextDiff) return;

  isToppingUp = true;
  topUpTimer = setTimeout(() => {
    isToppingUp = false;
    topUpTimer = null;

    try {
      pruneSeenHashesIfNeeded();
      const { requested, overflow } = generatePuzzleForDifficulty(
        nextDiff,
        seenHashes,
        65,
        motifScheduler
      );
      if (requested) {
        queues[nextDiff].push(requested);
      }
      enqueueOverflow(overflow);
      post({ type: 'QUEUE_STATUS', queueCounts: getQueueCounts() });
    } catch {
      // Keep worker resilient on unexpected edge cases
    }

    scheduleBackgroundTopUp(priority);
  }, 16);
}

function handlePuzzleRequest(
  difficulty: Difficulty,
  requestId: string,
  forcedMotifKey?: string
): void {
  if (topUpTimer !== null) {
    clearTimeout(topUpTimer);
    topUpTimer = null;
    isToppingUp = false;
  }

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
      forcedMotifKey ? 40 : 80,
      motifScheduler,
      forcedMotifKey
    );
    enqueueOverflow(overflow);
    if (requested) {
      found = requested;
    } else if (!forcedMotifKey && queues[difficulty].length > 0) {
      found = queues[difficulty].shift() ?? null;
    }
  }

  // Fallback to general puzzle if a very narrow motif exhausts unique positions in session
  if (!found && forcedMotifKey) {
    const { requested } = generatePuzzleForDifficulty(
      difficulty,
      seenHashes,
      60,
      motifScheduler
    );
    found = requested;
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

function handleRefuteMove(fenBefore: string, wrongMoveUci: string, requestId: string): void {
  if (topUpTimer !== null) {
    clearTimeout(topUpTimer);
    topUpTimer = null;
    isToppingUp = false;
  }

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
      scheduleBackgroundTopUp('medium');
      break;
    }
    case 'REQUEST_PUZZLE': {
      handlePuzzleRequest(msg.difficulty, msg.requestId, msg.forcedMotifKey);
      break;
    }
    case 'REFUTE_MOVE': {
      handleRefuteMove(msg.fenBefore, msg.wrongMoveUci, msg.requestId);
      break;
    }
    case 'TOP_UP_QUEUES': {
      scheduleBackgroundTopUp(msg.targetDifficulty);
      break;
    }
    case 'RESET_SEEN': {
      seenHashes.clear();
      break;
    }
  }
};
