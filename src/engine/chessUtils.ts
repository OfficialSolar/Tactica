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
 * Mirrors (a↔h) and/or flips (1↔8, swaps colors and turn) a FEN string.
 * Preserves castling rights only when not horizontally mirrored, and clears/transforms en passant.
 */
export function transformFen(fen: string, mirrored: boolean, flipped: boolean): string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 2) return fen;
  const rows = parts[0].split('/');
  if (rows.length !== 8) return fen;

  const transformRow = (row: string, swapColor: boolean, reverse: boolean): string => {
    const cells: string[] = [];
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        for (let i = 0; i < Number(ch); i++) cells.push('');
      } else {
        const nextCh = swapColor
          ? ch === ch.toUpperCase()
            ? ch.toLowerCase()
            : ch.toUpperCase()
          : ch;
        cells.push(nextCh);
      }
    }
    if (reverse) cells.reverse();
    let out = '';
    let empty = 0;
    for (const cell of cells) {
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          out += String(empty);
          empty = 0;
        }
        out += cell;
      }
    }
    if (empty > 0) out += String(empty);
    return out;
  };

  const ordered = flipped ? [...rows].reverse() : rows;
  const newPlacement = ordered.map((r) => transformRow(r, flipped, mirrored)).join('/');
  const newTurn = flipped ? (parts[1] === 'w' ? 'b' : 'w') : parts[1];

  let newCastle = parts[2] ?? '-';
  if (mirrored) {
    newCastle = '-';
  } else if (flipped && newCastle !== '-') {
    const swapped = newCastle
      .split('')
      .map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));
    const order = ['K', 'Q', 'k', 'q'];
    newCastle = order.filter((c) => swapped.includes(c)).join('') || '-';
  }

  let newEp = parts[3] ?? '-';
  if (newEp !== '-' && newEp.length === 2) {
    const f = newEp.charCodeAt(0) - 97;
    const r = 8 - parseInt(newEp[1], 10);
    const nf = mirrored ? 7 - f : f;
    const nr = flipped ? 7 - r : r;
    newEp = String.fromCharCode(97 + nf) + String(8 - nr);
  }

  const half = parts[4] ?? '0';
  const full = parts[5] ?? '1';
  return `${newPlacement} ${newTurn} ${newCastle} ${newEp} ${half} ${full}`;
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
