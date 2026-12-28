import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ChevronLeft,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Sparkles,
  Star,
  Swords,
} from 'lucide-react';
import { SessionStats } from '../../types/chess';
import { LearnLesson, LearnProgressState, LearnTrackId, OpeningLineLesson } from '../../types/learn';
import {
  ALL_LESSONS,
  ALL_OPENINGS,
  LEARN_TRACKS,
  getLessonsForTrack,
} from '../../data/learnCurriculum';
import { getWeakestMotifs } from '../../utils/stats';
import { DueReviewItem } from '../../utils/learnProgress';

interface LearnHubProps {
  stats: SessionStats;
  progress: LearnProgressState;
  dueItems: DueReviewItem[];
  selectedTrack: LearnTrackId | null;
  onSelectTrack: (track: LearnTrackId | null) => void;
  onOpenLesson: (lesson: LearnLesson) => void;
  onOpenOpening: (opening: OpeningLineLesson) => void;
  onOpenVision: () => void;
  onStartDailyReview: () => void;
}

const TRACK_ICON: Record<LearnTrackId, React.ReactNode> = {
  tactics: <Swords className="w-4 h-4" />,
  mates: <Crown className="w-4 h-4" />,
  endgames: <Flag className="w-4 h-4" />,
  openings: <BookOpen className="w-4 h-4" />,
};

export const LearnHub: React.FC<LearnHubProps> = ({
  stats,
  progress,
  dueItems,
  selectedTrack,
  onSelectTrack,
  onOpenLesson,
  onOpenOpening,
  onOpenVision,
  onStartDailyReview,
}) => {
  const weakestMotifs = React.useMemo(() => getWeakestMotifs(stats, 3), [stats.byMotif]);

  // Recommend lessons matching the user's weakest puzzle motifs first, otherwise first unmastered lesson
  const recommendedLesson = React.useMemo(() => {
    for (const w of weakestMotifs) {
      const match = ALL_LESSONS.find(
        (l) => l.linkedMotifKey === w.motifKey && progress.lessons[l.id]?.status !== 'mastered'
      );
      if (match) return { lesson: match, reason: `${w.label} (${w.accuracy}% puzzle accuracy)` };
    }
    const nextUnmastered = ALL_LESSONS.find((l) => progress.lessons[l.id]?.status !== 'mastered');
    if (nextUnmastered) {
      return { lesson: nextUnmastered, reason: 'Recommended next step' };
    }
    return { lesson: ALL_LESSONS[0], reason: 'Keep your skills sharp' };
  }, [weakestMotifs, progress.lessons]);

  const getTrackStats = (trackId: LearnTrackId) => {
    if (trackId === 'openings') {
      const total = ALL_OPENINGS.length;
      const done = ALL_OPENINGS.filter(
        (o) => progress.openings[o.id]?.drilledCount > 0 || progress.openings[o.id]?.learned
      ).length;
      const stars = ALL_OPENINGS.reduce((sum, o) => sum + (progress.openings[o.id]?.stars ?? 0), 0);
      return { total, done, stars, maxStars: total * 3 };
    }
    const lessons = getLessonsForTrack(trackId);
    const done = lessons.filter((l) => progress.lessons[l.id]?.status === 'mastered').length;
    const stars = lessons.reduce((sum, l) => sum + (progress.lessons[l.id]?.stars ?? 0), 0);
    return { total: lessons.length, done, stars, maxStars: lessons.length * 3 };
  };

  // ==================== TRACK DETAIL VIEW ====================
  if (selectedTrack && selectedTrack !== 'openings') {
    const trackMeta = LEARN_TRACKS.find((t) => t.id === selectedTrack)!;
    const lessons = getLessonsForTrack(selectedTrack);
    const ts = getTrackStats(selectedTrack);

    return (
      <div className="w-full max-w-[920px] mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTrack(null)}
              className="w-9 h-9 rounded-lg border border-[#E4E7EC] dark:border-[#262C36] bg-white dark:bg-[#161B22] inline-flex items-center justify-center text-[#374151] dark:text-[#C9D1D9] hover:bg-[#F3F4F2] dark:hover:bg-[#1F2630] transition-colors cursor-pointer shrink-0"
              aria-label="Back to Learn Hub"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
                {trackMeta.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] truncate">
                {ts.done}/{ts.total} mastered · {ts.stars}/{ts.maxStars} stars
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {lessons.map((lesson, idx) => {
            const rec = progress.lessons[lesson.id];
            const mastered = rec?.status === 'mastered';
            const inProgress = rec?.status === 'in_progress';
            const stars = rec?.stars ?? 0;
            const sparCount = lesson.steps.filter((s) => s.type === 'spar').length;
            const drillCount = lesson.steps.filter((s) => s.type === 'drill').length;

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onOpenLesson(lesson)}
                className="group text-left p-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] hover:border-[#2F6F4E]/50 dark:hover:border-emerald-400/50 transition-all shadow-xs hover:shadow-sm flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7] group-hover:text-[#2F6F4E] dark:group-hover:text-emerald-400 transition-colors">
                      {idx + 1}. {lesson.title}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0 pt-0.5" aria-label={`${stars} of 3 stars`}>
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= stars
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-[#D1D5DB] dark:text-[#30363D]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
                    {lesson.subtitle}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280] dark:text-[#8B949E] pt-2 border-t border-[#F0F2F0] dark:border-[#21262D]">
                  <span className="capitalize tabular-nums">
                    {lesson.difficulty} · {drillCount} {drillCount === 1 ? 'drill' : 'drills'}
                    {sparCount > 0 ? ` · ${sparCount} spar` : ''}
                  </span>
                  <span
                    className={`font-medium ${
                      mastered
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : inProgress
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-[#374151] dark:text-[#C9D1D9]'
                    }`}
                  >
                    {mastered
                      ? `Mastered${rec?.bestAccuracy ? ` · ${rec.bestAccuracy}%` : ''}`
                      : inProgress
                      ? 'Continue'
                      : 'Start'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ==================== HUB OVERVIEW ====================
  const totalLessonsMastered = ALL_LESSONS.filter(
    (l) => progress.lessons[l.id]?.status === 'mastered'
  ).length;

  return (
    <div className="w-full max-w-[920px] mx-auto space-y-5">
      {/* Header Row */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            Learn
          </h1>
          <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] mt-0.5 tabular-nums">
            {totalLessonsMastered}/{ALL_LESSONS.length} lessons mastered · 100% offline interactive training
          </p>
        </div>

        {dueItems.length > 0 && (
          <button
            type="button"
            onClick={onStartDailyReview}
            className="h-9 px-3.5 rounded-lg bg-[#2F6F4E] hover:bg-[#275C41] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CalendarClock className="w-3.5 h-3.5" />
            <span className="tabular-nums">Review Due Drills ({dueItems.length})</span>
          </button>
        )}
      </div>

      {/* Recommended for You Hero Card */}
      <section className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#2F6F4E] dark:text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Recommended for You</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[#111827] dark:text-[#F0F3F7]">
            {recommendedLesson.lesson.title}
          </h2>
          <p className="text-xs sm:text-sm text-[#525866] dark:text-[#8B949E] leading-snug">
            {recommendedLesson.reason} · {recommendedLesson.lesson.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenLesson(recommendedLesson.lesson)}
          className="h-10 px-4 rounded-lg bg-[#111827] hover:bg-[#1F2937] dark:bg-[#F0F3F7] dark:hover:bg-white text-white dark:text-[#0E1116] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Start Lesson</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* 4 Structured Learning Tracks */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {LEARN_TRACKS.map((track) => {
          const ts = getTrackStats(track.id);
          const pct = ts.total > 0 ? Math.round((ts.done / ts.total) * 100) : 0;

          return (
            <button
              key={track.id}
              type="button"
              onClick={() =>
                track.id === 'openings'
                  ? onOpenOpening(ALL_OPENINGS[0])
                  : onSelectTrack(track.id)
              }
              className="group text-left p-4 sm:p-5 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] hover:border-[#2F6F4E]/50 dark:hover:border-emerald-400/50 transition-all shadow-xs hover:shadow-sm flex flex-col justify-between gap-4 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-[#111827] dark:text-[#F0F3F7]">
                    <span className="text-[#2F6F4E] dark:text-emerald-400 shrink-0">
                      {TRACK_ICON[track.id]}
                    </span>
                    <h3 className="text-sm sm:text-base font-semibold tracking-tight group-hover:text-[#2F6F4E] dark:group-hover:text-emerald-400 transition-colors">
                      {track.title}
                    </h3>
                  </div>
                  <p className="text-xs text-[#525866] dark:text-[#8B949E] leading-relaxed">
                    {track.description}
                  </p>
                </div>

                <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#2F6F4E] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 mt-0.5" />
              </div>

              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-[#ECEEEB] dark:bg-[#21262D] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2F6F4E] dark:bg-emerald-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8B949E] tabular-nums">
                  <span>
                    {ts.done}/{ts.total} {track.id === 'openings' ? 'lines' : 'lessons'}
                  </span>
                  <span>
                    {ts.stars}/{ts.maxStars} stars
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Bonus Utility Row: Board Vision Micro-Trainer + Daily Review Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={onOpenVision}
          className="group text-left p-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] hover:border-[#2F6F4E]/50 dark:hover:border-emerald-400/50 transition-all flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#2F6F4E]/10 dark:bg-emerald-400/12 text-[#2F6F4E] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7] group-hover:text-[#2F6F4E] dark:group-hover:text-emerald-400 transition-colors">
                Board Vision Trainer
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] truncate tabular-nums">
                Coordinate Finder · Best 30s: {progress.visionBest.coord30} · Hanging Pieces
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
        </button>

        <button
          type="button"
          onClick={onStartDailyReview}
          className="group text-left p-4 rounded-xl bg-white dark:bg-[#161B22] border border-[#E4E7EC] dark:border-[#262C36] hover:border-[#2F6F4E]/50 dark:hover:border-emerald-400/50 transition-all flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Crosshair className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#111827] dark:text-[#F0F3F7] group-hover:text-[#2F6F4E] dark:group-hover:text-emerald-400 transition-colors">
                Daily Review Queue
              </div>
              <div className="text-[11px] text-[#6B7280] dark:text-[#8B949E] truncate tabular-nums">
                {dueItems.length > 0
                  ? `${dueItems.length} spaced-repetition ${dueItems.length === 1 ? 'item' : 'items'} due`
                  : `All caught up · ${progress.totalReviewsDone} reviews completed`}
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0" />
        </button>
      </section>
    </div>
  );
};
