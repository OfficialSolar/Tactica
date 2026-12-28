import { useCallback, useMemo, useRef, useState } from 'react';
import { Puzzle } from '../types/chess';
import {
  PuzzleLibraryState,
  loadPuzzleLibrary,
  recordMissedPuzzle,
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

  const isSaved = useCallback(
    (fenHash?: string | null) => (fenHash ? savedHashSet.has(fenHash) : false),
    [savedHashSet]
  );

  const toggleBookmark = useCallback((puzzle: Puzzle) => {
    setLibrary((prev) => {
      const { list } = toggleSavedPuzzle(prev.saved, puzzle);
      const next = { ...prev, saved: list };
      libraryRef.current = next;
      return next;
    });
  }, []);

  const recordMiss = useCallback((puzzle: Puzzle) => {
    setLibrary((prev) => {
      const missed = recordMissedPuzzle(prev.missed, puzzle);
      const next = { ...prev, missed };
      libraryRef.current = next;
      return next;
    });
  }, []);

  const clearMissOnCleanSolve = useCallback((fenHash: string) => {
    setLibrary((prev) => {
      const missed = removeMissedPuzzle(prev.missed, fenHash);
      if (missed === prev.missed) return prev;
      const next = { ...prev, missed };
      libraryRef.current = next;
      return next;
    });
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
    isSaved,
    toggleBookmark,
    recordMiss,
    clearMissOnCleanSolve,
    replaceLibrary,
  };
}
