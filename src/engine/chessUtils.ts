import { Chess, Move } from 'chess.js';
import { PromotionPiece, PuzzleMove } from '../types/chess';

/** Centipawn values indexed by FastBoard piece type (0=empty, 1=P, 2=N, 3=B, 4=R, 5=Q, 6=K). */
export const PIECE_VALUES = [0, 100, 320, 330, 500, 900, 20000] as const;

/** Centipawn values keyed by chess.js piece letter. */
export const PIECE_CP: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

/** Human-readable piece names keyed by chess.js piece letter. */
export const PIECE_NAME: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

/**
 * Mirrors (a↔h) and/or flips (1↔8) a UCI move string to match board transformations.
 */
export function transformUci(uci: string, mirrored: boolean, flipped: boolean): string {
  if (!uci || uci.length < 4) return uci;
  const f1 = uci.charCodeAt(0) - 97;
  const r1 = 8 - parseInt(uci[1], 10);
  const f2 = uci.charCodeAt(2) - 97;
  const r2 = 8 - parseInt(uci[3], 10);
  const promo = uci.length > 4 ? uci.slice(4) : '';

  const nf1 = mirrored ? 7 - f1 : f1;
  const nf2 = mirrored ? 7 - f2 : f2;
  const nr1 = flipped ? 7 - r1 : r1;
  const nr2 = flipped ? 7 - r2 : r2;

  return (
    String.fromCharCode(97 + nf1) +
    String(8 - nr1) +
    String.fromCharCode(97 + nf2) +
    String(8 - nr2) +
    promo
  );
}

/**
 * Converts a chess.js `Move` object into the app's compact `PuzzleMove` representation.
 */
export function toPuzzleMove(move: Move): PuzzleMove {
  const promo = move.promotion as PromotionPiece | undefined;
  return {
    uci: move.from + move.to + (promo ?? ''),
    from: move.from,
    to: move.to,
    promotion: promo,
    san: move.san,
  };
}

/**
 * Applies a UCI move string (e.g. `"e2e4"`, `"e7e8q"`) to a chess.js instance.
 * Returns the resulting `Move` or `null` if illegal/invalid.
 */
export function applyUci(chess: Chess, uci: string): Move | null {
  if (!uci || uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promotion = uci.length >= 5 ? (uci[4] as PromotionPiece) : undefined;
  try {
    return chess.move({ from, to, promotion });
  } catch {
    return null;
  }
}
