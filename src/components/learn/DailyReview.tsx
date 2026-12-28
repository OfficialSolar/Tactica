import React from 'react';
import { ArrowRight, BookOpen, CalendarClock, CheckCircle2, ChevronLeft, Swords } from 'lucide-react';
import { LearnLesson, LearnProgressState, OpeningLineLesson } from '../../types/learn';
import { getLessonById, getOpeningById } from '../../data/learnCurriculum';
import { DueReviewItem } from '../../utils/learnProgress';

interface DailyReviewProps {
  dueItems: DueReviewItem[];
  progress: LearnProgressState;
  onBack: () => void;
  onReviewLesson: (lesson: LearnLesson) => void;
  onReviewOpening: (opening: OpeningLineLesson) => void;
}

function formatDueLabel(nextReviewAt: number): string {
  const overdueHours = Math.round((Date.now() - nextReviewAt) / (60 * 60 * 1000));
  if (overdueHours >= 48) return `${Math.floor(overdueHours / 24)}d overdue`;
  if (overdueHours >= 2) return `${overdueHours}h overdue`;
  return 'Due now';
}

export const DailyReview: React.FC<DailyReviewProps> = ({
  dueItems,
  progress,
  onBack,
  onReviewLesson,
  onReviewOpening,
}) => {
  const resolved = dueItems
    .map((item) => {
      if (item.kind === 'lesson') {
        const lesson = getLessonById(item.id);
        if (!lesson) return null;
        const rec = progress.lessons[lesson.id];
        return {
          key: `lesson-${lesson.id}`,
          kind: 'lesson' as const,
          title: lesson.title,
          subtitle: `${lesson.track.charAt(0).toUpperCase() + lesson.track.slice(1)} · Streak ${rec?.review?.streak ?? 0}`,
          dueLabel: formatDueLabel(item.nextReviewAt),
          open: () => onReviewLesson(lesson),
        };
      }
      const opening = getOpeningById(item.id);
      if (!opening) return null;
      const rec = progress.openings[opening.id];
      return {
        key: `opening-${opening.id}`,
        kind: 'opening' as const,
        title: `${opening.openingName} (${opening.variationName})`,
        subtitle: `Opening · ${opening.side === 'w' ? 'White' : 'Black'} · Streak ${rec?.review?.streak ?? 0}`,
        dueLabel: formatDueLabel(item.nextReviewAt),
        open: () => onReviewOpening(opening),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="w-full max-w-[720px] mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#262C36] bg-white dark:bg-[#161B22] inline-flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors cursor-pointer shrink-0"
            aria-label="Back to Learn Hub"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
              Daily Review Queue
            </h1>
            <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] tabular-nums">
              {resolved.length} due · {progress.totalReviewsDone} reviews completed
            </p>
          </div>
        </div>

        {resolved.length > 0 && (
          <button
            type="button"
            onClick={resolved[0].open}
            className="h-9 px-4 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Start Next Review</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {resolved.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-emerald-500/12 text-[#2F6F4E] dark:text-emerald-400 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#111827] dark:text-[#F0F3F7]">
              All caught up!
            </h2>
            <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] max-w-sm mx-auto leading-relaxed tabular-nums">
              You have completed {progress.totalReviewsDone} spaced-repetition{' '}
              {progress.totalReviewsDone === 1 ? 'review' : 'reviews'}. Master more lessons or
              opening drills to keep your schedule growing.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="mt-2 h-9 px-4 rounded-lg border border-[#E4E7EC] dark:border-[#30363D] text-xs font-medium text-[#111827] dark:text-[#F0F3F7] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] cursor-pointer"
          >
            Back to Learn Hub
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] divide-y divide-[#F0F2F0] dark:divide-[#21262D] overflow-hidden">
          {resolved.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.open}
              className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-[#F6F7F5] dark:hover:bg-[#1F2630] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#2F6F4E]/10 dark:bg-emerald-400/12 text-[#2F6F4E] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  {item.kind === 'lesson' ? (
                    <Swords className="w-4 h-4" />
                  ) : (
                    <BookOpen className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#111827] dark:text-[#F0F3F7] truncate">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#6B7280] dark:text-[#8B949E] truncate tabular-nums">
                    {item.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 text-xs text-amber-700 dark:text-amber-400 tabular-nums">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>{item.dueLabel}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
