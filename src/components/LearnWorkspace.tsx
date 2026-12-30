import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BoardStyle, Difficulty, SessionStats } from '../types/chess';
import {
  LearnLesson,
  LearnProgressState,
  LearnTrackId,
  OpeningLineLesson,
  VisionBestScores,
} from '../types/learn';
import { getLessonById, getLessonsForTrack, getOpeningById } from '../data/learnCurriculum';
import {
  getDueReviewItems,
  recordLessonCompleted,
  recordLessonStepProgress,
  recordOpeningDrillCompleted,
  recordOpeningLearned,
  recordVisionBest,
  saveLearnProgress,
} from '../utils/learnProgress';
import { LearnHub } from './learn/LearnHub';
import { LessonRunner } from './learn/LessonRunner';
import { OpeningTrainer } from './learn/OpeningTrainer';
import { VisionTrainer } from './learn/VisionTrainer';
import { DailyReview } from './learn/DailyReview';

type LearnView =
  | { kind: 'hub' }
  | { kind: 'lesson'; lesson: LearnLesson; isDailyReview?: boolean }
  | { kind: 'opening'; opening: OpeningLineLesson; startInDrill?: boolean; isDailyReview?: boolean }
  | { kind: 'vision' }
  | { kind: 'review' };

interface LearnWorkspaceProps {
  boardStyle: BoardStyle;
  confirmPromotion?: boolean;
  autoQueen?: boolean;
  isActive?: boolean;
  resetNonce?: number;
  stats: SessionStats;
  progress: LearnProgressState;
  onProgressChange: React.Dispatch<React.SetStateAction<LearnProgressState>>;
  onPracticeMotif: (motifKey: string, label: string, difficulty: Difficulty) => void;
  onOpenInAnalysis: (pgn: string) => void;
}

const LearnWorkspaceInner: React.FC<LearnWorkspaceProps> = ({
  boardStyle,
  confirmPromotion = false,
  autoQueen = false,
  isActive = true,
  resetNonce = 0,
  stats,
  progress,
  onProgressChange,
  onPracticeMotif,
  onOpenInAnalysis,
}) => {
  const [view, setView] = useState<LearnView>({ kind: 'hub' });
  const [selectedTrack, setSelectedTrack] = useState<LearnTrackId | null>(null);
  const initialProgressRef = useRef(progress);
  const didSkipInitialSaveRef = useRef(false);
  const prevResetNonceRef = useRef(resetNonce);

  useEffect(() => {
    if (resetNonce !== prevResetNonceRef.current) {
      prevResetNonceRef.current = resetNonce;
      setView({ kind: 'hub' });
      setSelectedTrack(null);
    }
  }, [resetNonce]);

  // Persist learn progress outside state updaters, skipping initial mount write if unchanged
  useEffect(() => {
    if (!didSkipInitialSaveRef.current) {
      didSkipInitialSaveRef.current = true;
      if (progress === initialProgressRef.current) return;
    }
    saveLearnProgress(progress);
  }, [progress]);

  const dueItems = useMemo(
    () =>
      getDueReviewItems(progress).filter((item) =>
        item.kind === 'lesson' ? Boolean(getLessonById(item.id)) : Boolean(getOpeningById(item.id))
      ),
    [progress]
  );

  const handleStepComplete = useCallback(
    (lessonId: string, stepId: string) => {
      onProgressChange((prev) => recordLessonStepProgress(prev, lessonId, stepId));
    },
    [onProgressChange]
  );

  const handleLessonComplete = useCallback(
    (
      lessonId: string,
      allStepIds: string[],
      mistakes: number,
      hintsUsed: number,
      isDailyReview: boolean
    ) => {
      onProgressChange((prev) =>
        recordLessonCompleted(prev, lessonId, allStepIds, mistakes, hintsUsed, isDailyReview)
      );
    },
    [onProgressChange]
  );

  const handleOpeningLearned = useCallback(
    (openingId: string) => {
      // Guard against repeated updates when walking the final move in Learn mode
      onProgressChange((prev) => {
        if (prev.openings[openingId]?.learned) return prev;
        return recordOpeningLearned(prev, openingId);
      });
    },
    [onProgressChange]
  );

  const handleOpeningDrillComplete = useCallback(
    (openingId: string, mistakes: number, hintsUsed: number, isDailyReview: boolean) => {
      onProgressChange((prev) =>
        recordOpeningDrillCompleted(prev, openingId, mistakes, hintsUsed, isDailyReview)
      );
    },
    [onProgressChange]
  );

  const handleRecordVisionBest = useCallback(
    (key: keyof VisionBestScores, score: number) => {
      onProgressChange((prev) => recordVisionBest(prev, key, score));
    },
    [onProgressChange]
  );

  if (view.kind === 'lesson') {
    const trackLessons =
      view.lesson.track !== 'openings' ? getLessonsForTrack(view.lesson.track) : [];
    const idx = trackLessons.findIndex((l) => l.id === view.lesson.id);
    const nextLesson = idx >= 0 && idx < trackLessons.length - 1 ? trackLessons[idx + 1] : null;

    return (
      <LessonRunner
        key={`${view.lesson.id}-${view.isDailyReview ? 'rev' : 'norm'}`}
        lesson={view.lesson}
        boardStyle={boardStyle}
        confirmPromotion={confirmPromotion}
        autoQueen={autoQueen}
        isActive={isActive}
        isDailyReview={view.isDailyReview}
        onBack={() => setView(view.isDailyReview ? { kind: 'review' } : { kind: 'hub' })}
        onStepComplete={handleStepComplete}
        onLessonComplete={handleLessonComplete}
        onPracticeMotif={onPracticeMotif}
        onNextLesson={
          nextLesson ? () => setView({ kind: 'lesson', lesson: nextLesson }) : undefined
        }
      />
    );
  }

  if (view.kind === 'opening') {
    return (
      <OpeningTrainer
        key={`${view.opening.id}-${view.startInDrill ? 'drill' : 'learn'}-${view.isDailyReview ? 'rev' : 'norm'}`}
        initialOpening={view.opening}
        boardStyle={boardStyle}
        confirmPromotion={confirmPromotion}
        autoQueen={autoQueen}
        progress={progress}
        startInDrill={view.startInDrill}
        isDailyReview={view.isDailyReview}
        onBack={() => setView(view.isDailyReview ? { kind: 'review' } : { kind: 'hub' })}
        onLearned={handleOpeningLearned}
        onDrillComplete={handleOpeningDrillComplete}
        onOpenInAnalysis={onOpenInAnalysis}
      />
    );
  }

  if (view.kind === 'vision') {
    return (
      <VisionTrainer
        boardStyle={boardStyle}
        progress={progress}
        onBack={() => setView({ kind: 'hub' })}
        onRecordBest={handleRecordVisionBest}
      />
    );
  }

  if (view.kind === 'review') {
    return (
      <DailyReview
        dueItems={dueItems}
        progress={progress}
        onBack={() => setView({ kind: 'hub' })}
        onReviewLesson={(lesson) =>
          setView({ kind: 'lesson', lesson, isDailyReview: true })
        }
        onReviewOpening={(opening) =>
          setView({ kind: 'opening', opening, startInDrill: true, isDailyReview: true })
        }
      />
    );
  }

  return (
    <LearnHub
      stats={stats}
      progress={progress}
      dueItems={dueItems}
      selectedTrack={selectedTrack}
      onSelectTrack={setSelectedTrack}
      onOpenLesson={(lesson) => setView({ kind: 'lesson', lesson })}
      onOpenOpening={(opening) => setView({ kind: 'opening', opening })}
      onOpenVision={() => setView({ kind: 'vision' })}
      onStartDailyReview={() => setView({ kind: 'review' })}
    />
  );
};

export const LearnWorkspace = React.memo(LearnWorkspaceInner);
