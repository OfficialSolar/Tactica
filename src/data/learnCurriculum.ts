import { LearnLesson, LearnTrackId, OpeningLineLesson } from '../types/learn';
import { TACTICS_LESSONS } from './learn/tacticsLessons';
import { MATE_LESSONS } from './learn/mateLessons';
import { ENDGAME_LESSONS } from './learn/endgameLessons';
import { OPENING_LESSONS } from './learn/openingLessons';

export interface LearnTrackMeta {
  id: LearnTrackId;
  title: string;
  description: string;
  lessonCount: number;
}

export const ALL_LESSONS: LearnLesson[] = [
  ...TACTICS_LESSONS,
  ...MATE_LESSONS,
  ...ENDGAME_LESSONS,
];

export const ALL_OPENINGS: OpeningLineLesson[] = OPENING_LESSONS;

export const LEARN_TRACKS: LearnTrackMeta[] = [
  {
    id: 'tactics',
    title: 'Tactical Patterns',
    description: 'Forks, pins, discovered attacks, deflection, back-rank & more.',
    lessonCount: TACTICS_LESSONS.length,
  },
  {
    id: 'mates',
    title: 'Checkmate Patterns',
    description: 'Classic mating nets with live Stockfish endgame sparring.',
    lessonCount: MATE_LESSONS.length,
  },
  {
    id: 'endgames',
    title: 'Essential Endgames',
    description: 'Opposition, key squares, Lucena, Philidor & conversion drills.',
    lessonCount: ENDGAME_LESSONS.length,
  },
  {
    id: 'openings',
    title: 'Opening Repertoire',
    description: 'Curated White & Black lines teaching the ideas behind every move.',
    lessonCount: OPENING_LESSONS.length,
  },
];

export function getLessonsForTrack(track: Exclude<LearnTrackId, 'openings'>): LearnLesson[] {
  return ALL_LESSONS.filter((l) => l.track === track);
}

export function getLessonById(id: string): LearnLesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export function getOpeningById(id: string): OpeningLineLesson | undefined {
  return ALL_OPENINGS.find((o) => o.id === id);
}

/** Build a clean PGN string from an opening line lesson for AnalysisWorkspace handoff */
export function buildOpeningPgn(opening: OpeningLineLesson): string {
  const header = [
    `[Event "${opening.openingName}: ${opening.variationName}"]`,
    `[Site "Tactica Learn"]`,
    `[White "${opening.side === 'w' ? 'Repertoire' : 'Opponent'}"]`,
    `[Black "${opening.side === 'b' ? 'Repertoire' : 'Opponent'}"]`,
    `[Result "*"]`,
  ].join('\n');

  const parts: string[] = [];
  for (let i = 0; i < opening.moves.length; i++) {
    if (i % 2 === 0) {
      parts.push(`${Math.floor(i / 2) + 1}. ${opening.moves[i].san}`);
    } else {
      parts.push(opening.moves[i].san);
    }
  }
  return `${header}\n\n${parts.join(' ')} *`;
}

/** Curated tactical positions used by the Board Vision "Find Hanging / Attacked Pieces" drill */
export const VISION_HANGING_POSITIONS: Array<{
  id: string;
  fen: string;
  orientation: 'w' | 'b';
  hint: string;
}> = [
  {
    id: 'vh-1',
    fen: '3r2k1/pp3ppp/2n1p3/2b5/4N3/1P2B3/P4PPP/3R2K1 w - - 0 20',
    orientation: 'w',
    hint: 'Check both the d-file rook and the dark-squared bishop on c5.',
  },
  {
    id: 'vh-2',
    fen: '2r3k1/1p2qppp/p3p3/3n4/3P4/P2Q1N2/1P3PPP/2R3K1 w - - 0 21',
    orientation: 'w',
    hint: 'Look directly up and down the open c-file.',
  },
  {
    id: 'vh-3',
    fen: 'r1b2rk1/pp2bppp/2n5/3q4/2B5/2N2N2/PP3PPP/R2Q1RK1 w - - 0 12',
    orientation: 'w',
    hint: 'Both the central queen and the light-squared bishop are staring at each other.',
  },
  {
    id: 'vh-4',
    fen: '4r1k1/pp3ppp/8/2bn4/1B2N3/5N2/PP3PPP/R5K1 w - - 0 22',
    orientation: 'w',
    hint: 'Three minor pieces in the center and queenside have zero defenders.',
  },
  {
    id: 'vh-5',
    fen: 'r3r1k1/1p3ppp/p7/8/2q1Pb2/1PN2N2/P4PPP/R2Q2K1 w - - 0 20',
    orientation: 'w',
    hint: 'Scan the queenside — a queen and a knight are both left en prise.',
  },
  {
    id: 'vh-6',
    fen: '3r2k1/1b3ppp/p2q4/8/2B1P3/1Q3N2/P4PPP/3R2K1 w - - 0 24',
    orientation: 'b',
    hint: 'Trace the long b3–b7 file and the central e4 pawn.',
  },
];
