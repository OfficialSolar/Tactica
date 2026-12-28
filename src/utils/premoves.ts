import { Chess, Square } from 'chess.js';
import { PremoveItem, PromotionPiece, Side } from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type VirtualPiece = { color: Side; type: PieceType };
export type VirtualGrid = Array<Array<VirtualPiece | null>>;

export function sqToCoords(sq: string): { r: number; c: number } | null {
  if (sq.length !== 2) return null;
  const c = FILES.indexOf(sq[0]);
  const r = RANKS.indexOf(sq[1]);
  if (c === -1 || r === -1) return null;
  return { r, c };
}

export function coordsToSq(r: number, c: number): string {
  return FILES[c] + RANKS[r];
}

/**
 * Builds an 8x8 virtual board snapshot by applying queued premoves of `side`
 * so the player can chain recaptures, maneuvers, and marches smoothly before
 * the opponent responds. Castling premoves also shift the rook visually.
 */
export function computeVirtualGrid(
  fen: string,
  queue: PremoveItem[],
  side: Side
): VirtualGrid | null {
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    const grid: VirtualGrid = board.map((row) =>
      row.map((cell) =>
        cell ? { color: cell.color as Side, type: cell.type as PieceType } : null
      )
    );

    for (const pm of queue) {
      const from = sqToCoords(pm.from);
      const to = sqToCoords(pm.to);
      if (!from || !to) continue;
      const piece = grid[from.r][from.c];
      if (!piece || piece.color !== side) continue;

      // Castling rook shift in virtual projection
      if (piece.type === 'k' && Math.abs(to.c - from.c) === 2 && from.r === to.r) {
        if (to.c === 6) {
          const rook = grid[from.r][7];
          if (rook && rook.color === side && rook.type === 'r') {
            grid[from.r][5] = rook;
            grid[from.r][7] = null;
          }
        } else if (to.c === 2) {
          const rook = grid[from.r][0];
          if (rook && rook.color === side && rook.type === 'r') {
            grid[from.r][3] = rook;
            grid[from.r][0] = null;
          }
        }
      }

      grid[to.r][to.c] = {
        color: piece.color,
        type: pm.promotion ?? piece.type,
      };
      grid[from.r][from.c] = null;
    }

    return grid;
  } catch {
    return null;
  }
}

/**
 * Generates pseudo-legal premove destination squares for `side` from `fromSq`
 * on the virtual board. Permits speculative diagonal pawn captures (for
 * pre-staging recaptures or en passant) and king castling destinations.
 */
export function getPremovePseudoLegalTargets(
  fen: string,
  queue: PremoveItem[],
  side: Side,
  fromSq: string
): Map<string, { isCapture: boolean }> {
  const targets = new Map<string, { isCapture: boolean }>();
  const grid = computeVirtualGrid(fen, queue, side);
  const from = sqToCoords(fromSq);
  if (!grid || !from) return targets;

  const piece = grid[from.r][from.c];
  if (!piece || piece.color !== side) return targets;

  const inBounds = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const addIfNotOwn = (r: number, c: number) => {
    if (!inBounds(r, c)) return false;
    const occ = grid[r][c];
    if (occ && occ.color === side) return false;
    targets.set(coordsToSq(r, c), { isCapture: Boolean(occ && occ.color !== side) });
    return occ === null;
  };

  const slide = (dirs: Array<[number, number]>) => {
    for (const [dr, dc] of dirs) {
      let r = from.r + dr;
      let c = from.c + dc;
      while (inBounds(r, c)) {
        const occ = grid[r][c];
        if (occ) {
          if (occ.color !== side) {
            targets.set(coordsToSq(r, c), { isCapture: true });
          }
          break;
        }
        targets.set(coordsToSq(r, c), { isCapture: false });
        r += dr;
        c += dc;
      }
    }
  };

  switch (piece.type) {
    case 'p': {
      const dir = side === 'w' ? -1 : 1;
      const startRow = side === 'w' ? 6 : 1;
      const r1 = from.r + dir;
      if (inBounds(r1, from.c)) {
        // Forward one (allow pre-staging onto occupied enemy square in case enemy moves away, standard premove UX)
        const f1 = grid[r1][from.c];
        if (!f1 || f1.color !== side) {
          targets.set(coordsToSq(r1, from.c), { isCapture: false });
        }
        // Double step from starting rank
        if (from.r === startRow) {
          const r2 = from.r + dir * 2;
          const f2 = grid[r2][from.c];
          if ((!f1 || f1.color !== side) && (!f2 || f2.color !== side)) {
            targets.set(coordsToSq(r2, from.c), { isCapture: false });
          }
        }
        // Diagonal captures (allow speculative premove captures on any non-own square)
        for (const dc of [-1, 1]) {
          const nc = from.c + dc;
          if (!inBounds(r1, nc)) continue;
          const occ = grid[r1][nc];
          if (!occ || occ.color !== side) {
            targets.set(coordsToSq(r1, nc), { isCapture: Boolean(occ) });
          }
        }
      }
      break;
    }
    case 'n': {
      const jumps: Array<[number, number]> = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of jumps) addIfNotOwn(from.r + dr, from.c + dc);
      break;
    }
    case 'b':
      slide([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
      break;
    case 'r':
      slide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
      break;
    case 'q':
      slide([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1],
      ]);
      break;
    case 'k': {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          addIfNotOwn(from.r + dr, from.c + dc);
        }
      }
      // Allow castling premove if king is on home square and rook is on corner
      const homeRow = side === 'w' ? 7 : 0;
      if (from.r === homeRow && from.c === 4) {
        if (grid[homeRow][7]?.type === 'r' && grid[homeRow][7]?.color === side) {
          targets.set(coordsToSq(homeRow, 6), { isCapture: false });
        }
        if (grid[homeRow][0]?.type === 'r' && grid[homeRow][0]?.color === side) {
          targets.set(coordsToSq(homeRow, 2), { isCapture: false });
        }
      }
      break;
    }
  }

  return targets;
}

export function isPremovePromotionMove(
  fen: string,
  queue: PremoveItem[],
  side: Side,
  fromSq: string,
  toSq: string
): boolean {
  const grid = computeVirtualGrid(fen, queue, side);
  const from = sqToCoords(fromSq);
  const to = sqToCoords(toSq);
  if (!grid || !from || !to) return false;
  const piece = grid[from.r][from.c];
  if (!piece || piece.color !== side || piece.type !== 'p') return false;
  return (side === 'w' && to.r === 0) || (side === 'b' && to.r === 7);
}

/**
 * Validates the front premove strictly against the real board position when
 * the player's turn arrives.
 */
export function resolveLegalPremove(
  fen: string,
  head: PremoveItem,
  autoQueen: boolean
): { from: string; to: string; promotion?: PromotionPiece } | null {
  try {
    const chess = new Chess(fen);
    const legal = chess.moves({ square: head.from as Square, verbose: true });
    const matching = legal.filter((m) => m.to === head.to);
    if (matching.length === 0) return null;
    if (matching.some((m) => m.promotion)) {
      const promo: PromotionPiece = head.promotion ?? (autoQueen ? 'q' : 'q');
      const exact = matching.find((m) => m.promotion === promo);
      return exact ? { from: head.from, to: head.to, promotion: promo } : null;
    }
    return { from: head.from, to: head.to };
  } catch {
    return null;
  }
}
