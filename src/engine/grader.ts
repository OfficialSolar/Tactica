import { Difficulty, PuzzleMetrics } from '../types/chess';

export interface GradeResult {
  elo: number; // Always rounded to nearest 100
  difficulty: Difficulty;
  depthLabel: string;
}

/**
 * Grades a verified chess puzzle objectively from tactical metrics and maps it
 * to a rounded-hundred Elo rating (600–2500) and difficulty tier:
 *  - Easy:   600–1200
 *  - Medium: 1300–1800
 *  - Hard:   1900–2500
 */
export function gradePuzzle(metrics: PuzzleMetrics): GradeResult {
  let rawElo = 700;

  // 1. Move depth is the primary driver of calculation difficulty
  if (metrics.isDrawSave) {
    if (metrics.playerMovesCount === 1) {
      rawElo = 1180;
    } else if (metrics.playerMovesCount === 2) {
      rawElo = 1580;
    } else {
      rawElo = 2020 + Math.min(240, (metrics.playerMovesCount - 3) * 140);
    }
  } else if (metrics.isMate && metrics.mateIn !== null) {
    if (metrics.mateIn === 1) {
      rawElo = 700;
    } else if (metrics.mateIn === 2) {
      rawElo = 1400;
    } else {
      // Mate in 3+
      rawElo = 2000 + Math.min(240, (metrics.mateIn - 3) * 140);
    }
  } else {
    if (metrics.playerMovesCount === 1) {
      rawElo = 820;
    } else if (metrics.playerMovesCount === 2) {
      rawElo = 1420;
    } else {
      rawElo = 1940 + Math.min(240, (metrics.playerMovesCount - 3) * 150);
    }
  }

  // 2. First move nature: quiet moves, sacrifices, and underpromotions raise difficulty significantly
  if (metrics.firstMoveIsQuiet) {
    rawElo += metrics.playerMovesCount >= 2 ? 380 : 240;
  } else if (metrics.firstMoveIsCheck && metrics.firstMoveIsCapture) {
    // Direct checking captures are slightly easier to spot unless sacrificial
    rawElo -= metrics.firstMoveIsSacrifice ? 0 : 70;
  } else if (metrics.firstMoveIsCapture && !metrics.firstMoveIsSacrifice) {
    rawElo -= 35;
  }

  if (metrics.firstMoveIsSacrifice) {
    rawElo += metrics.playerMovesCount >= 2 ? 340 : 260;
  }

  if (metrics.hasUnderpromotion) {
    // Underpromotions are rare, counter-intuitive tactics (always Hard tier when multi-move or forced)
    rawElo = Math.max(rawElo + 480, 1920);
  }

  // 3. Distracting candidate moves (plausible checks/captures/near-misses)
  rawElo += Math.min(220, metrics.plausibleDistractors * 32);

  // 4. Board density (visual & calculation complexity)
  if (metrics.pieceCount >= 18) {
    rawElo += 120;
  } else if (metrics.pieceCount >= 12) {
    rawElo += 60;
  } else if (metrics.pieceCount <= 6) {
    rawElo -= 50;
  }

  // 5. Tightness of winning/saving margin (for non-mate tactics)
  if (!metrics.isMate) {
    if (metrics.scoreGap < 400) {
      rawElo += 90;
    } else if (metrics.scoreGap > 950) {
      rawElo -= 45;
    }
  }

  // Clamp and round to the nearest hundred
  const clamped = Math.max(600, Math.min(2500, rawElo));
  const elo = Math.round(clamped / 100) * 100;

  let difficulty: Difficulty;
  if (elo <= 1200) {
    difficulty = 'easy';
  } else if (elo <= 1800) {
    difficulty = 'medium';
  } else {
    difficulty = 'hard';
  }

  const depthLabel = formatDepthLabel(metrics);

  return { elo, difficulty, depthLabel };
}

export function formatDepthLabel(metrics: PuzzleMetrics): string {
  if (metrics.isDrawSave) {
    return metrics.playerMovesCount === 1
      ? '1 move to save'
      : `${metrics.playerMovesCount} moves to draw`;
  }
  if (metrics.isMate && metrics.mateIn !== null) {
    return `Mate in ${metrics.mateIn}`;
  }
  return metrics.playerMovesCount === 1
    ? '1 move to win'
    : `${metrics.playerMovesCount} moves to win`;
}
