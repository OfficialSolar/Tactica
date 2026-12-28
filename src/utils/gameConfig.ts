import { TimeControl, BotProfile, LiveAidSettings, TimeControlCategory } from '../types/chess';

export const DEFAULT_LIVE_AIDS: LiveAidSettings = {
  engine: false,
  evalBar: false,
  threatArrows: false,
  suggestionArrows: false,
  moveFeedback: false,
};

export const TIME_CONTROL_CATEGORIES: Array<{
  id: TimeControlCategory;
  label: string;
}> = [
  { id: 'untimed', label: 'No Timer' },
  { id: 'bullet', label: 'Bullet' },
  { id: 'blitz', label: 'Blitz' },
  { id: 'rapid', label: 'Rapid' },
];

export const TIME_CONTROLS: TimeControl[] = [
  // No Timer
  { id: 'untimed', label: 'No Timer', category: 'untimed', baseSeconds: 0, incrementSeconds: 0 },
  // Bullet
  { id: 'bullet-1-0', label: '1 min', category: 'bullet', baseSeconds: 60, incrementSeconds: 0 },
  { id: 'bullet-1-1', label: '1 + 1', category: 'bullet', baseSeconds: 60, incrementSeconds: 1 },
  { id: 'bullet-2-1', label: '2 + 1', category: 'bullet', baseSeconds: 120, incrementSeconds: 1 },
  // Blitz
  { id: 'blitz-5-0', label: '5 min', category: 'blitz', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'blitz-3-2', label: '3 + 2', category: 'blitz', baseSeconds: 180, incrementSeconds: 2 },
  { id: 'blitz-5-5', label: '5 + 5', category: 'blitz', baseSeconds: 300, incrementSeconds: 5 },
  // Rapid
  { id: 'rapid-10-0', label: '10 min', category: 'rapid', baseSeconds: 600, incrementSeconds: 0 },
  { id: 'rapid-30-0', label: '30 min', category: 'rapid', baseSeconds: 1800, incrementSeconds: 0 },
  { id: 'rapid-60-0', label: '60 min', category: 'rapid', baseSeconds: 3600, incrementSeconds: 0 },
];

export function buildCustomTimeControl(minutes: number, incrementSeconds: number): TimeControl {
  const safeMinutes = Number.isFinite(minutes) ? Math.max(1, Math.min(180, Math.round(minutes))) : 15;
  const safeIncrement = Number.isFinite(incrementSeconds)
    ? Math.max(0, Math.min(180, Math.round(incrementSeconds)))
    : 0;
  return {
    id: 'rapid-custom',
    label: safeIncrement > 0 ? `${safeMinutes} + ${safeIncrement}` : `${safeMinutes} min`,
    category: 'rapid',
    baseSeconds: safeMinutes * 60,
    incrementSeconds: safeIncrement,
  };
}

export function getTimeControlById(id: string): TimeControl {
  return TIME_CONTROLS.find((tc) => tc.id === id) ?? TIME_CONTROLS[0];
}

export function getTimeControlsByCategory(category: TimeControlCategory): TimeControl[] {
  return TIME_CONTROLS.filter((tc) => tc.category === category);
}

const BOT_TITLES: string[] = [
  'Newcomer',       // 1 - 250
  'First Steps',    // 2 - 370
  'Casual',         // 3 - 500
  'Beginner',       // 4 - 620
  'Novice',         // 5 - 740
  'Learner',        // 6 - 860
  'Developing',     // 7 - 990
  'Hobbyist',       // 8 - 1110
  'Rising Club',    // 9 - 1230
  'Club Player',    // 10 - 1350
  'Steady Club',    // 11 - 1480
  'Sharp Club',     // 12 - 1600
  'Tactician',      // 13 - 1730
  'Strategist',     // 14 - 1850
  'Tournament',     // 15 - 1970
  'Expert',         // 16 - 2090
  'Candidate',      // 17 - 2220
  'National Master',// 18 - 2340
  'FIDE Master',    // 19 - 2460
  'Intl. Master',   // 20 - 2590
  'Grandmaster',    // 21 - 2710
  'Super GM',       // 22 - 2830
  'Elite Engine',   // 23 - 2950
  'Apex Engine',    // 24 - 3080
  'Peak Engine',    // 25 - 3200
];

// Evenly spaced Elo ramp from 250 (Level 1) to 3200 (Level 25)
const BOT_ELOS: number[] = [
  250, 370, 500, 620, 740,
  860, 990, 1110, 1230, 1350,
  1480, 1600, 1730, 1850, 1970,
  2090, 2220, 2340, 2460, 2590,
  2710, 2830, 2950, 3080, 3200,
];

export const BOT_LEVELS: BotProfile[] = BOT_ELOS.map((elo, idx) => {
  const level = idx + 1;
  const title = BOT_TITLES[idx];

  // Levels 1-9 (250-1230 Elo): Stockfish UCI_Elo bottoms out around 1320, so use
  // shallow MultiPV search with calibrated blunder / inaccuracy sampling.
  if (level <= 9) {
    const t = (level - 1) / 8; // 0..1
    return {
      level,
      elo,
      title,
      useUciLimit: false,
      searchDepth: level <= 2 ? 2 : level <= 5 ? 3 : level <= 7 ? 4 : 5,
      moveTimeMs: 0,
      thinkDelayMinMs: 380,
      thinkDelayMaxMs: 820,
      multiPv: level <= 4 ? 8 : 6,
      blunderChance: Number((0.78 - t * 0.44).toFixed(2)),
      maxCpDrop: Math.round(900 - t * 560),
    };
  }

  // Levels 10-24 (1350-3080 Elo): Stockfish UCI_LimitStrength + UCI_Elo
  if (level < 25) {
    const depth = level <= 13 ? 8 : level <= 16 ? 10 : level <= 19 ? 12 : level <= 22 ? 14 : 16;
    const moveTimeMs = level <= 14 ? 420 : level <= 18 ? 600 : level <= 21 ? 800 : 1000;
    return {
      level,
      elo,
      title,
      useUciLimit: true,
      searchDepth: depth,
      moveTimeMs,
      thinkDelayMinMs: 420,
      thinkDelayMaxMs: 950,
      multiPv: 1,
      blunderChance: 0,
      maxCpDrop: 0,
    };
  }

  // Level 25 (3200 Elo): Full uncapped Stockfish 19
  return {
    level: 25,
    elo: 3200,
    title,
    useUciLimit: false,
    searchDepth: 18,
    moveTimeMs: 1100,
    thinkDelayMinMs: 450,
    thinkDelayMaxMs: 1050,
    multiPv: 1,
    blunderChance: 0,
    maxCpDrop: 0,
  };
});

export function getBotProfile(level: number): BotProfile {
  const safeLevel = Number.isFinite(level) ? level : 1;
  const clamped = Math.max(1, Math.min(25, Math.round(safeLevel)));
  return BOT_LEVELS[clamped - 1];
}

export function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 20_000) {
    const totalTenths = Math.floor(clamped / 100);
    const secs = Math.floor(totalTenths / 10);
    const tenths = totalTenths % 10;
    return `0:${secs.toString().padStart(2, '0')}.${tenths}`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
