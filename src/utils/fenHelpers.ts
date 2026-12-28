import { Side } from '../types/chess';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

/**
 * Reads the side to move directly from a FEN string without instantiating `Chess`.
 */
export function getFenTurn(fen: string): Side {
  const firstSpace = fen.indexOf(' ');
  if (firstSpace === -1) return 'w';
  return fen[firstSpace + 1] === 'b' ? 'b' : 'w';
}

/**
 * Canonical position key (board, turn, castling, en passant) for threefold repetition tracking.
 */
export function fenPositionKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  return parts.length >= 4 ? `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}` : fen.trim();
}

/**
 * Computes material balance directly from the piece-placement field of a FEN string (zero Chess() parse).
 */
export function computeMaterialDiff(fen: string): { whiteLead: number } {
  const placement = fen.trim().split(/\s+/)[0] || '';
  let w = 0;
  let b = 0;
  for (let i = 0; i < placement.length; i++) {
    const ch = placement[i];
    if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
    const lower = ch.toLowerCase();
    const val = PIECE_VALUES[lower];
    if (!val) continue;
    if (ch >= 'A' && ch <= 'Z') w += val;
    else b += val;
  }
  return { whiteLead: w - b };
}

/**
 * Formats a SAN principal variation with chess move numbers derived from `fen`.
 */
export function formatPvWithNumbers(fen: string, pvSan: string[], maxMoves = 6): string {
  const parts = fen.split(' ');
  let turn: Side = parts[1] === 'b' ? 'b' : 'w';
  let moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  const out: string[] = [];

  for (let i = 0; i < Math.min(pvSan.length, maxMoves); i++) {
    const san = pvSan[i];
    if (turn === 'w') {
      out.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      if (i === 0) out.push(`${moveNum}... ${san}`);
      else out.push(san);
      turn = 'w';
      moveNum++;
    }
  }
  return out.join(' ');
}
