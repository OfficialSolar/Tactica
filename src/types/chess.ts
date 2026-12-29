export type Difficulty = 'easy' | 'medium' | 'hard';

export type DifficultyMode = Difficulty | 'adaptive';

export type AppMode = 'practice' | 'rush' | 'survival' | 'analysis' | 'local' | 'bot' | 'learn';

export type RushDuration = 180 | 300;

export type StockfishVariant = 'lite' | 'full';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export type TimeControlCategory = 'untimed' | 'bullet' | 'blitz' | 'rapid';

export interface TimeControl {
  id: string;
  label: string;
  category: TimeControlCategory;
  baseSeconds: number; // 0 for untimed
  incrementSeconds: number;
}

export interface LiveAidSettings {
  engine: boolean;
  evalBar: boolean;
  threatArrows: boolean;
  suggestionArrows: boolean;
  moveFeedback: boolean;
}

export interface BotProfile {
  level: number; // 1..25
  elo: number; // 250..3200
  title: string;
  useUciLimit: boolean;
  searchDepth: number;
  moveTimeMs: number;
  thinkDelayMinMs: number;
  thinkDelayMaxMs: number;
  multiPv: number;
  blunderChance: number; // probability of choosing suboptimal PV line
  maxCpDrop: number; // tolerated cp drop when picking suboptimal move
}

export interface GameReviewSummary {
  whiteAccuracy: number | null; // 0..100
  blackAccuracy: number | null; // 0..100
  counts: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
}

export interface EngineLine {
  multipv: number; // 1, 2, or 3
  depth: number;
  scoreCp: number; // Always normalized from White's perspective (+ = White better, - = Black better)
  mateIn: number | null; // Positive = White mates in N, Negative = Black mates in N
  pvUci: string[];
  pvSan: string[];
  bestFrom: string;
  bestTo: string;
}

export interface NodeReviewData {
  scoreCp: number; // White's perspective after this move
  mateIn: number | null;
  classification?: MoveClassification;
  bestMoveSan?: string;
  accuracy?: number; // 0..100 move accuracy
  openingName?: string;
}

export interface AnalysisNode {
  id: string;
  parentId: string | null;
  fen: string;
  ply: number;
  move: PuzzleMove | null; // null for root node
  children: string[]; // children[0] is main continuation, children[1..] are variations
  review?: NodeReviewData;
}

export interface PgnHeaders {
  White?: string;
  Black?: string;
  Event?: string;
  Date?: string;
  Result?: string;
}

export type Side = 'w' | 'b';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type PuzzleSource = 'synthesizer' | 'self-play';

export type PuzzleGoal = 'win' | 'draw-save';

export interface PuzzleMove {
  uci: string; // e.g. "e2e4" or "e7e8q"
  from: string;
  to: string;
  promotion?: PromotionPiece;
  san: string;
}

export interface PuzzleMetrics {
  playerMovesCount: number;
  isMate: boolean;
  mateIn: number | null;
  isDrawSave?: boolean;
  bestScore: number;
  secondBestScore: number;
  scoreGap: number;
  firstMoveIsCheck: boolean;
  firstMoveIsCapture: boolean;
  firstMoveIsQuiet: boolean;
  firstMoveIsSacrifice: boolean;
  hasUnderpromotion: boolean;
  plausibleDistractors: number;
  pieceCount: number;
}

export type BoardStyle = 'green' | 'brown' | 'blue';

export type PieceSet =
  | 'default'
  | 'libra'
  | 'pixel'
  | 'caliente'
  | 'maestro'
  | 'merida'
  | 'staunty'
  | 'tatiana';

export type BoardScaleMode = 'auto' | 'compact' | 'balanced' | 'max';

export interface VolumeSettings {
  muted: boolean;
  master: number; // 0..1
  moves: number; // 0..1
  puzzles: number; // 0..1
  events: number; // 0..1
}

export interface Puzzle {
  id: string;
  fen: string; // Starting FEN for the solver (after optional setupMove)
  preSetupFen?: string; // FEN before opponent's setup blunder move
  setupMove?: PuzzleMove; // Opponent's last move to animate at puzzle start
  turn: Side; // Side the user plays
  solution: PuzzleMove[]; // Alternating: player, opponent, player, ... ending on player move
  difficulty: Difficulty;
  elo: number; // Always rounded to nearest 100 (e.g. 800, 1400, 2100)
  motif: string; // Human-friendly tactical theme label (e.g. "Knight Fork", "Boden's Mate")
  motifKey: string; // Internal motif family key for anti-repetition cooldown
  depthLabel: string; // e.g. "1 move to win", "Mate in 2", "2 moves to draw"
  goal?: PuzzleGoal; // 'win' (default) or 'draw-save' for defensive/stalemate/perpetual puzzles
  source: PuzzleSource;
  fenHash: string;
  metrics: PuzzleMetrics;
}

export interface PremoveItem {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export type PuzzleDeckFilter = 'all' | 'saved' | 'missed';

export type PuzzleCategoryFilter =
  | 'all'
  | 'blunders'
  | 'advanced'
  | 'forks'
  | 'pins'
  | 'mates'
  | 'endgames'
  | 'saves';

export type DailyGoalOption = 5 | 10 | 15 | 20 | 30;

export interface PuzzleReviewMeta {
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number; // epoch ms
  streak: number;
  lastReviewedAt: number; // epoch ms
  lastResult: 'solved' | 'missed';
}

export interface StoredPuzzleEntry {
  puzzle: Puzzle;
  addedAt: string;
  missCount?: number;
  review?: PuzzleReviewMeta;
}

export interface SavedGameRecord {
  id: string;
  playedAt: string; // ISO string
  mode: 'local' | 'bot';
  botElo?: number;
  humanSide?: Side;
  result: '1-0' | '0-1' | '1/2-1/2';
  resultText: string;
  openingName?: string;
  moveCount: number; // full moves or plies — stored as plies count
  pgn: string;
}

export interface DifficultyStats {
  solved: number;
  attempted: number;
}

export interface MotifStats {
  label: string;
  difficulty: Difficulty;
  solved: number;
  attempted: number;
}

export interface ChallengeBestScores {
  rush3: number;
  rush5: number;
  survival: number;
}

export interface SessionStats {
  elo: number;
  peakElo: number;
  eloHistory: number[];
  lastEloDelta: number | null;
  currentStreak: number;
  bestStreak: number;
  totalSolved: number;
  totalAttempted: number;
  cleanSolves: number; // Solved on first try without wrong moves or solution reveal
  byDifficulty: Record<Difficulty, DifficultyStats>;
  byMotif: Record<string, MotifStats>;
  bestScores: ChallengeBestScores;
  dailyGoal?: number;
  dailySolvedCount?: number;
  dailyLastDate?: string; // YYYY-MM-DD local date
  dailyStreak?: number;
  dailyGoalHitDate?: string; // YYYY-MM-DD when current dailyStreak last incremented
}

export interface RefutationResult {
  wrongMove: PuzzleMove;
  fenBefore: string;
  fenAfterWrong: string;
  replyLine: PuzzleMove[]; // Opponent's punishing move(s) starting from fenAfterWrong
  evalScore: number; // From solver's perspective after wrong move (centipawns or mate)
  evalLabel: string; // e.g. "Mate in 2", "-4.5", "0.0"
  summary: string; // Crisp 1-line explanation of why the move fails
  headline?: string; // Short verdict title (e.g. "Allows forced checkmate in 2")
  details?: string[]; // Plain-English tactical breakdown of what went wrong
  plyExplanations?: string[]; // 1:1 captions aligned with [wrongMove, ...replyLine]
  comparisonTip?: string; // Brief non-spoiling contrast with the tactical goal
}

export type WorkerRequest =
  | { type: 'INIT'; seenHashes?: string[] }
  | {
      type: 'REQUEST_PUZZLE';
      difficulty: Difficulty;
      requestId: string;
      forcedMotifKey?: string;
      category?: PuzzleCategoryFilter;
    }
  | {
      type: 'REFUTE_MOVE';
      fenBefore: string;
      wrongMoveUci: string;
      requestId: string;
    }
  | { type: 'PRELOAD_CATEGORY'; difficulty: Difficulty; category?: PuzzleCategoryFilter }
  | { type: 'TOP_UP_QUEUES'; targetDifficulty?: Difficulty }
  | { type: 'RESET_SEEN' };

export type WorkerResponse =
  | {
      type: 'PUZZLE_READY';
      puzzle: Puzzle;
      requestId: string;
      queueCounts: Record<Difficulty, number>;
    }
  | {
      type: 'REFUTATION_READY';
      refutation: RefutationResult;
      requestId: string;
    }
  | { type: 'QUEUE_STATUS'; queueCounts: Record<Difficulty, number> }
  | { type: 'ERROR'; message: string; requestId?: string };
