import { Difficulty, Side } from './chess';
import { AnnotationColor, BoardArrowOverlay } from '../components/ChessBoard';

export type LearnTrackId = 'tactics' | 'mates' | 'endgames' | 'openings';

export type LessonStatus = 'not_started' | 'in_progress' | 'mastered';

export interface SquareHighlightSpec {
  square: string;
  color: AnnotationColor;
}

export interface ExplainStep {
  id: string;
  type: 'explain';
  title: string;
  fen: string;
  orientation: Side;
  coaching: string; // 2-3 concise sentences max
  arrows?: BoardArrowOverlay[];
  squareHighlights?: SquareHighlightSpec[];
  demoLine?: string[]; // Optional UCI or SAN animated walkthrough moves
}

export interface DrillStep {
  id: string;
  type: 'drill';
  title: string;
  fen: string;
  orientation: Side;
  prompt: string;
  /** Alternating moves starting with the player's move (SAN or UCI) */
  solution: string[];
  /** Alternative equally valid first moves (SAN or UCI) accepted on ply 0 */
  acceptedFirstMoves?: string[];
  /** Specific 1-line explanations for common tempting mistakes (keyed by UCI or SAN) */
  mistakeHints?: Record<string, string>;
  hintText: string;
  /** True if the final move must deliver actual checkmate */
  isCheckmate?: boolean;
  arrows?: BoardArrowOverlay[];
  squareHighlights?: SquareHighlightSpec[];
  /** Optional success note shown when the drill is solved */
  successNote?: string;
}

export type SparObjective =
  | { kind: 'checkmate'; maxMoves: number }
  | { kind: 'promote'; maxMoves: number }
  | { kind: 'survive_plies'; plies: number; maxCpLoss?: number }
  | { kind: 'win_material'; minCpAdvantage: number; maxMoves: number };

export interface SparStep {
  id: string;
  type: 'spar';
  title: string;
  fen: string;
  orientation: Side;
  playerSide: Side;
  prompt: string;
  objective: SparObjective;
  /** Stockfish lite level hint (1..12) controlling sparring defense strength */
  engineLevel: number;
  searchDepth?: number;
  hintText: string;
}

export type LessonStep = ExplainStep | DrillStep | SparStep;

export interface LearnLesson {
  id: string;
  track: LearnTrackId;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  /** Optional link to active motifKey in src/engine/generator.ts for Recommendations & Practice jump */
  linkedMotifKey?: string;
  linkedMotifLabel?: string;
  steps: LessonStep[];
}

export interface OpeningMoveAnnotation {
  san: string;
  /** Strategic idea behind this move (1-2 concise sentences) */
  note: string;
  arrows?: BoardArrowOverlay[];
  squareHighlights?: SquareHighlightSpec[];
}

export interface OpeningLineLesson {
  id: string;
  openingName: string;
  variationName: string;
  side: Side;
  difficulty: Difficulty;
  summary: string;
  moves: OpeningMoveAnnotation[];
}

export interface ReviewSchedule {
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number; // epoch ms
  streak: number;
  lastReviewedAt: number;
}

export interface LessonProgressRecord {
  lessonId: string;
  status: LessonStatus;
  completedStepIds: string[];
  bestAccuracy: number; // 0..100
  stars: 0 | 1 | 2 | 3;
  attempts: number;
  lastPracticedAt: number;
  review?: ReviewSchedule;
}

export interface OpeningProgressRecord {
  openingId: string;
  learned: boolean;
  drilledCount: number;
  bestAccuracy: number;
  stars: 0 | 1 | 2 | 3;
  lastPracticedAt: number;
  review?: ReviewSchedule;
}

export interface VisionBestScores {
  coord30: number;
  coord60: number;
  hangingBest: number;
}

export interface LearnProgressState {
  version: 1;
  lessons: Record<string, LessonProgressRecord>;
  openings: Record<string, OpeningProgressRecord>;
  visionBest: VisionBestScores;
  totalReviewsDone: number;
}
