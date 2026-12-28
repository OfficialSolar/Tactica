import { Chess } from 'chess.js';
import { Side } from '../types/chess';
import { FastBoard } from '../engine/fastBoard';
import { START_FEN } from './analysisTree';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface EditorPiece {
  color: Side;
  type: PieceType;
}

export interface CastlingRights {
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}

export type EditorGrid = (EditorPiece | null)[][];

export function createEmptyGrid(): EditorGrid {
  return Array.from({ length: 8 }, () => Array<EditorPiece | null>(8).fill(null));
}

export function fenToEditorState(fen: string): {
  grid: EditorGrid;
  turn: Side;
  castling: CastlingRights;
  enPassant?: string;
  halfmove?: number;
  fullmove?: number;
} {
  const grid = createEmptyGrid();
  const parts = fen.trim().split(/\s+/);
  const rows = (parts[0] || '').split('/');

  for (let r = 0; r < Math.min(8, rows.length); r++) {
    let f = 0;
    for (const ch of rows[r]) {
      if (f >= 8) break;
      if (ch >= '1' && ch <= '8') {
        f += parseInt(ch, 10);
      } else {
        const lower = ch.toLowerCase();
        if (lower === 'p' || lower === 'n' || lower === 'b' || lower === 'r' || lower === 'q' || lower === 'k') {
          grid[r][f] = {
            color: ch === ch.toUpperCase() ? 'w' : 'b',
            type: lower,
          };
          f++;
        }
      }
    }
  }

  const turn: Side = parts[1] === 'b' ? 'b' : 'w';
  const castleStr = parts[2] || '-';
  const castling: CastlingRights = {
    K: castleStr.includes('K'),
    Q: castleStr.includes('Q'),
    k: castleStr.includes('k'),
    q: castleStr.includes('q'),
  };
  const enPassant = parts[3] || '-';
  const parsedHalf = parts[4] !== undefined ? parseInt(parts[4], 10) : NaN;
  const halfmove = Number.isFinite(parsedHalf) && parsedHalf >= 0 ? parsedHalf : 0;
  const parsedFull = parts[5] !== undefined ? parseInt(parts[5], 10) : NaN;
  const fullmove = Number.isFinite(parsedFull) && parsedFull >= 1 ? parsedFull : 1;

  return { grid, turn, castling, enPassant, halfmove, fullmove };
}

export function createStartingEditorState() {
  return fenToEditorState(START_FEN);
}

/**
 * Computes which castling rights are even geometrically possible given current king & rook placements.
 */
export function getAvailableCastlingRights(grid: EditorGrid): CastlingRights {
  const wKing = grid[7][4]?.color === 'w' && grid[7][4]?.type === 'k';
  const bKing = grid[0][4]?.color === 'b' && grid[0][4]?.type === 'k';
  return {
    K: wKing && grid[7][7]?.color === 'w' && grid[7][7]?.type === 'r',
    Q: wKing && grid[7][0]?.color === 'w' && grid[7][0]?.type === 'r',
    k: bKing && grid[0][7]?.color === 'b' && grid[0][7]?.type === 'r',
    q: bKing && grid[0][0]?.color === 'b' && grid[0][0]?.type === 'r',
  };
}

export function editorStateToFen(
  grid: EditorGrid,
  turn: Side,
  castling: CastlingRights,
  enPassant = '-',
  halfmove = 0,
  fullmove = 1
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const cell = grid[r][f];
      if (!cell) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }

  const avail = getAvailableCastlingRights(grid);
  let castleStr = '';
  if (castling.K && avail.K) castleStr += 'K';
  if (castling.Q && avail.Q) castleStr += 'Q';
  if (castling.k && avail.k) castleStr += 'k';
  if (castling.q && avail.q) castleStr += 'q';
  if (!castleStr) castleStr = '-';

  const ep = /^[a-h][36]$/.test(enPassant) ? enPassant : '-';
  const hm = Number.isFinite(halfmove) && halfmove >= 0 ? Math.floor(halfmove) : 0;
  const fm = Number.isFinite(fullmove) && fullmove >= 1 ? Math.floor(fullmove) : 1;

  return `${rows.join('/')} ${turn} ${castleStr} ${ep} ${hm} ${fm}`;
}

export function squareToGridCoords(sq: string): { r: number; f: number } | null {
  if (sq.length !== 2) return null;
  const f = sq.charCodeAt(0) - 97;
  const r = 56 - sq.charCodeAt(1);
  if (r < 0 || r > 7 || f < 0 || f > 7) return null;
  return { r, f };
}

/**
 * Validates the syntactic structure of a FEN string for the Board Editor.
 * Returns null if valid, or a human-readable error message otherwise.
 */
export function validateEditorFen(fen: string): string | null {
  const trimmed = fen.trim();
  if (!trimmed) return 'Please enter a FEN string.';
  const parts = trimmed.split(/\s+/);
  const placement = parts[0];
  if (!placement) return 'FEN is missing piece placement.';
  const ranks = placement.split('/');
  if (ranks.length !== 8) {
    return 'FEN piece placement must contain exactly 8 ranks separated by "/".';
  }
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r];
    let sum = 0;
    for (let i = 0; i < rankStr.length; i++) {
      const ch = rankStr[i];
      if (ch >= '1' && ch <= '8') {
        sum += ch.charCodeAt(0) - 48;
      } else if ('pnbrqkPNBRQK'.includes(ch)) {
        sum += 1;
      } else {
        return `Invalid character "${ch}" in rank ${8 - r} of FEN.`;
      }
    }
    if (sum !== 8) {
      return `Rank ${8 - r} of FEN must have exactly 8 squares (got ${sum}).`;
    }
  }
  if (parts.length >= 2 && parts[1] !== 'w' && parts[1] !== 'b') {
    return 'Side to move in FEN must be "w" or "b".';
  }
  return null;
}

export function validateEditorPosition(
  grid: EditorGrid,
  turn: Side,
  castling: CastlingRights
): { valid: true; fen: string } | { valid: false; error: string } {
  let whiteKings = 0;
  let blackKings = 0;
  let wKingPos: [number, number] | null = null;
  let bKingPos: [number, number] | null = null;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = grid[r][f];
      if (!cell) continue;
      if (cell.type === 'p' && (r === 0 || r === 7)) {
        return { valid: false, error: 'Pawns cannot be placed on the 1st or 8th rank.' };
      }
      if (cell.type === 'k') {
        if (cell.color === 'w') {
          whiteKings++;
          wKingPos = [r, f];
        } else {
          blackKings++;
          bKingPos = [r, f];
        }
      }
    }
  }

  if (whiteKings !== 1 || blackKings !== 1) {
    return { valid: false, error: 'Position needs exactly 1 White King and 1 Black King.' };
  }

  if (
    wKingPos &&
    bKingPos &&
    Math.abs(wKingPos[0] - bKingPos[0]) <= 1 &&
    Math.abs(wKingPos[1] - bKingPos[1]) <= 1
  ) {
    return { valid: false, error: 'Kings cannot stand next to each other.' };
  }

  const fen = editorStateToFen(grid, turn, castling);

  // Verify opponent (side NOT to move) is not already in check
  const fast = new FastBoard();
  if (!fast.loadFen(fen)) {
    return { valid: false, error: 'Invalid chess position.' };
  }
  const opponentColor = -fast.turn;
  if (fast.inCheck(opponentColor)) {
    return {
      valid: false,
      error: `${turn === 'w' ? 'Black' : 'White'}'s king cannot already be in check when it is ${
        turn === 'w' ? 'White' : 'Black'
      } to move.`,
    };
  }

  try {
    const chess = new Chess(fen);
    return { valid: true, fen: chess.fen() };
  } catch {
    return { valid: false, error: 'Position failed chess rules validation.' };
  }
}
