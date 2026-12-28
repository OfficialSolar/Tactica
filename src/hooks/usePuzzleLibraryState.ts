import { useCallback, useMemo, useRef, useState } from 'react';
import { Puzzle } from '../types/chess';
import {
  PuzzleLibraryState,
  getReviewQueueSummary,
  loadPuzzleLibrary,
  recordMissedPuzzle,
  recordReviewAttempt,
  removeMissedPuzzle,
  savePuzzleLibrary,
  toggleSavedPuzzle,
} from '../utils/puzzleLibrary';

export function usePuzzleLibraryState() {
  const [library, setLibrary] = useState<PuzzleLibraryState>(() => loadPuzzleLibrary());
  const libraryRef = useRef<PuzzleLibraryState>(library);
  libraryRef.current = library;

  const savedHashSet = useMemo(
    () => new Set(library.saved.map((entry) => entry.puzzle.fenHash)),
    [library.saved]
  );

  const reviewSummary = useMemo(() => getReviewQueueSummary(library), [library]);

  const isSaved = useCallback(
    (fenHash?: string | null) => (fenHash ? savedHashSet.has(fenHash) : false),
    [savedHashSet]
  );

  const toggleBookmark = useCallback((puzzle: Puzzle) => {
    const prev = libraryRef.current;
    const { list } = toggleSavedPuzzle(prev.saved, puzzle);
    const next = { ...prev, saved: list };
    libraryRef.current = next;
    setLibrary(next);
  }, []);

  const recordMiss = useCallback((puzzle: Puzzle) => {
    const prev = libraryRef.current;
    const missed = recordMissedPuzzle(prev.missed, puzzle);
    const next = { ...prev, missed };
    libraryRef.current = next;
    setLibrary(next);
  }, []);

  const recordReviewOutcome = useCallback(
    (puzzle: Puzzle, outcome: 'clean-solve' | 'assisted-solve' | 'miss') => {
      const prev = libraryRef.current;
      const next = recordReviewAttempt(prev, puzzle, outcome);
      if (next === prev) return;
      libraryRef.current = next;
      setLibrary(next);
    },
    []
  );

  const clearMissOnCleanSolve = useCallback((fenHash: string) => {
    const prev = libraryRef.current;
    const missed = removeMissedPuzzle(prev.missed, fenHash);
    if (missed === prev.missed) return;
    const next = { ...prev, missed };
    libraryRef.current = next;
    setLibrary(next);
  }, []);

  const replaceLibrary = useCallback((next: PuzzleLibraryState) => {
    savePuzzleLibrary(next);
    libraryRef.current = next;
    setLibrary(next);
  }, []);

  return {
    library,
    libraryRef,
    savedCount: library.saved.length,
    missedCount: library.missed.length,
    dueReviewCount: reviewSummary.dueCount,
    nextReviewDueAt: reviewSummary.nextDueAt,
    isSaved,
    toggleBookmark,
    recordMiss,
    recordReviewOutcome,
    clearMissOnCleanSolve,
    replaceLibrary,
  };
}
