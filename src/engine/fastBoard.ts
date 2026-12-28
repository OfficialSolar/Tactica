/**
 * Compact, high-speed 0x88 chess engine core for local alpha-beta verification.
 * Handles full FIDE move legality (castling, en passant, promotions, pins, checks)
 * with zero per-node object allocations during search.
 */

export const EMPTY = 0;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export const WHITE = 1;
export const BLACK = -1;

export const FLAG_CAPTURE = 1;
export const FLAG_EP = 2;
export const FLAG_CASTLE = 4;

const FILES = 'abcdefgh';

// Move bit-packing:
// bits 0..6: from (0..127)
// bits 7..13: to (0..127)
// bits 14..16: promo piece type (0, 2=N, 3=B, 4=R, 5=Q)
// bits 17..19: flags (1=capture, 2=ep, 4=castle)
export function encodeMove(from: number, to: number, promo = 0, flags = 0): number {
  return from | (to << 7) | (promo << 14) | (flags << 17);
}

export function moveFrom(m: number): number {
  return m & 0x7f;
}

export function moveTo(m: number): number {
  return (m >> 7) & 0x7f;
}

export function movePromo(m: number): number {
  return (m >> 14) & 0x7;
}

export function moveFlags(m: number): number {
  return (m >> 17) & 0x7;
}

export function sqToAlgebraic(sq: number): string {
  const file = sq & 7;
  const rank = sq >> 4;
  return FILES[file] + String(8 - rank);
}

export function algebraicToSq(alg: string): number {
  const file = alg.charCodeAt(0) - 97;
  const rank = 8 - parseInt(alg[1], 10);
  return (rank << 4) | file;
}

export function moveToUci(m: number): string {
  const from = sqToAlgebraic(moveFrom(m));
  const to = sqToAlgebraic(moveTo(m));
  const promo = movePromo(m);
  if (!promo) return from + to;
  const promoChar = promo === QUEEN ? 'q' : promo === ROOK ? 'r' : promo === BISHOP ? 'b' : 'n';
  return from + to + promoChar;
}

export { PIECE_VALUES } from './chessUtils';
import { PIECE_VALUES } from './chessUtils';

// Piece-square tables from White's perspective (rank 0 = rank 8, rank 7 = rank 1)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 12, 20, 30, 30, 20, 12, 12,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 22, 22, 0, 0, 0,
  5, -5, -8, 0, 0, -8, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -45, -35, -25, -25, -25, -25, -35, -45,
  -35, -15, 0, 5, 5, 0, -15, -35,
  -25, 5, 12, 16, 16, 12, 5, -25,
  -25, 5, 16, 22, 22, 16, 5, -25,
  -25, 0, 16, 22, 22, 16, 0, -25,
  -25, 5, 12, 16, 16, 12, 5, -25,
  -35, -15, 0, 5, 5, 0, -15, -35,
  -45, -35, -25, -25, -25, -25, -35, -45,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 10, 10, 6, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 10, 12, 12, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 2, 4, 4, 2, 0, 0,
  8, 12, 12, 12, 12, 12, 12, 8,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  0, 0, 2, 6, 6, 2, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 6, 6, 5, 0, -5,
  0, 0, 5, 6, 6, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  15, 18, 0, 0, 0, 0, 18, 15,
  20, 28, 10, 0, 0, 10, 28, 20,
];

const PST_KING_END = [
  -40, -30, -20, -15, -15, -20, -30, -40,
  -25, -15, -5, 0, 0, -5, -15, -25,
  -20, -5, 10, 18, 18, 10, -5, -20,
  -15, 0, 18, 25, 25, 18, 0, -15,
  -15, 0, 18, 25, 25, 18, 0, -15,
  -20, -5, 10, 18, 18, 10, -5, -20,
  -25, -15, -5, 0, 0, -5, -15, -25,
  -40, -30, -20, -15, -15, -20, -30, -40,
];

const KNIGHT_OFFSETS = [-33, -31, -18, -14, 14, 18, 31, 33];
const BISHOP_OFFSETS = [-17, -15, 15, 17];
const ROOK_OFFSETS = [-16, -1, 1, 16];
const QUEEN_OFFSETS = [-17, -16, -15, -1, 1, 15, 16, 17];

const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[0x00] = 7; // a8 clears BQ (8)
CASTLE_MASK[0x04] = 3; // e8 clears BK|BQ (12)
CASTLE_MASK[0x07] = 11; // h8 clears BK (4)
CASTLE_MASK[0x70] = 13; // a1 clears WQ (2)
CASTLE_MASK[0x74] = 12; // e1 clears WK|WQ (3)
CASTLE_MASK[0x77] = 14; // h1 clears WK (1)

// Deterministic PRNG for Zobrist hashing (zero external dependencies)
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const zRng = mulberry32(0x7ac71ca1);
// 13 piece slots (-6..+6 shifted by +6) * 128 squares
const ZOBRIST_PIECE_LO = new Uint32Array(13 * 128);
const ZOBRIST_PIECE_HI = new Uint32Array(13 * 128);
for (let i = 0; i < 13 * 128; i++) {
  ZOBRIST_PIECE_LO[i] = zRng();
  ZOBRIST_PIECE_HI[i] = zRng();
}
const ZOBRIST_TURN_LO = zRng();
const ZOBRIST_TURN_HI = zRng();
const ZOBRIST_CASTLE_LO = new Uint32Array(16);
const ZOBRIST_CASTLE_HI = new Uint32Array(16);
for (let i = 0; i < 16; i++) {
  ZOBRIST_CASTLE_LO[i] = zRng();
  ZOBRIST_CASTLE_HI[i] = zRng();
}
const ZOBRIST_EP_LO = new Uint32Array(9);
const ZOBRIST_EP_HI = new Uint32Array(9);
for (let i = 0; i < 9; i++) {
  ZOBRIST_EP_LO[i] = zRng();
  ZOBRIST_EP_HI[i] = zRng();
}

const INITIAL_MAX_UNDO = 512;

export class FastBoard {
  board = new Int8Array(128);
  turn = WHITE;
  castling = 0; // 1=WK, 2=WQ, 4=BK, 8=BQ
  epSquare = -1;
  halfmove = 0;
  whiteKingSq = -1;
  blackKingSq = -1;
  hashLo = 0;
  hashHi = 0;

  private undoCapacity = INITIAL_MAX_UNDO;
  private undoPly = 0;
  private undoMoveArr = new Int32Array(INITIAL_MAX_UNDO);
  private undoCaptured = new Int8Array(INITIAL_MAX_UNDO);
  private undoCastling = new Uint8Array(INITIAL_MAX_UNDO);
  private undoEpSquare = new Int8Array(INITIAL_MAX_UNDO);
  private undoHalfmove = new Int32Array(INITIAL_MAX_UNDO);
  private undoWhiteKingSq = new Int8Array(INITIAL_MAX_UNDO);
  private undoBlackKingSq = new Int8Array(INITIAL_MAX_UNDO);
  private undoHashLo = new Uint32Array(INITIAL_MAX_UNDO);
  private undoHashHi = new Uint32Array(INITIAL_MAX_UNDO);

  constructor(fen?: string) {
    if (fen) {
      this.loadFen(fen);
    }
  }

  private growUndoCapacity(): void {
    const nextCap = this.undoCapacity * 2;
    const growI32 = (src: Int32Array) => {
      const dst = new Int32Array(nextCap);
      dst.set(src);
      return dst;
    };
    const growI8 = (src: Int8Array) => {
      const dst = new Int8Array(nextCap);
      dst.set(src);
      return dst;
    };
    const growU8 = (src: Uint8Array) => {
      const dst = new Uint8Array(nextCap);
      dst.set(src);
      return dst;
    };
    const growU32 = (src: Uint32Array) => {
      const dst = new Uint32Array(nextCap);
      dst.set(src);
      return dst;
    };
    this.undoMoveArr = growI32(this.undoMoveArr);
    this.undoCaptured = growI8(this.undoCaptured);
    this.undoCastling = growU8(this.undoCastling);
    this.undoEpSquare = growI8(this.undoEpSquare);
    this.undoHalfmove = growI32(this.undoHalfmove);
    this.undoWhiteKingSq = growI8(this.undoWhiteKingSq);
    this.undoBlackKingSq = growI8(this.undoBlackKingSq);
    this.undoHashLo = growU32(this.undoHashLo);
    this.undoHashHi = growU32(this.undoHashHi);
    this.undoCapacity = nextCap;
  }

  private recomputeHash(): void {
    let lo = 0;
    let hi = 0;
    for (let r = 0; r < 8; r++) {
      const base = r << 4;
      for (let f = 0; f < 8; f++) {
        const sq = base | f;
        const p = this.board[sq];
        if (p !== EMPTY) {
          const idx = (p + 6) * 128 + sq;
          lo ^= ZOBRIST_PIECE_LO[idx];
          hi ^= ZOBRIST_PIECE_HI[idx];
        }
      }
    }
    if (this.turn === BLACK) {
      lo ^= ZOBRIST_TURN_LO;
      hi ^= ZOBRIST_TURN_HI;
    }
    lo ^= ZOBRIST_CASTLE_LO[this.castling];
    hi ^= ZOBRIST_CASTLE_HI[this.castling];
    if (this.epSquare !== -1) {
      const file = this.epSquare & 7;
      lo ^= ZOBRIST_EP_LO[file];
      hi ^= ZOBRIST_EP_HI[file];
    }
    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;
  }

  positionKey(): string {
    return `${this.hashHi.toString(16)}_${this.hashLo.toString(16)}`;
  }

  toFen(fullmove = 1): string {
    const rows: string[] = [];
    const board = this.board;
    for (let r = 0; r < 8; r++) {
      const base = r << 4;
      let rowStr = '';
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[base | f];
        if (p === EMPTY) {
          empty++;
        } else {
          if (empty > 0) {
            rowStr += String(empty);
            empty = 0;
          }
          rowStr += pieceToChar(p);
        }
      }
      if (empty > 0) rowStr += String(empty);
      rows.push(rowStr);
    }
    const turnStr = this.turn === WHITE ? 'w' : 'b';
    let castleStr = '';
    if (this.castling & 1) castleStr += 'K';
    if (this.castling & 2) castleStr += 'Q';
    if (this.castling & 4) castleStr += 'k';
    if (this.castling & 8) castleStr += 'q';
    if (!castleStr) castleStr = '-';
    const epStr = this.epSquare === -1 ? '-' : sqToAlgebraic(this.epSquare);
    return `${rows.join('/')} ${turnStr} ${castleStr} ${epStr} ${this.halfmove} ${fullmove}`;
  }

  loadFen(fen: string): boolean {
    this.board.fill(EMPTY);
    this.undoPly = 0;
    this.whiteKingSq = -1;
    this.blackKingSq = -1;

    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) return false;

    const rows = parts[0].split('/');
    if (rows.length !== 8) return false;

    for (let r = 0; r < 8; r++) {
      let f = 0;
      const row = rows[r];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch >= '1' && ch <= '8') {
          f += parseInt(ch, 10);
        } else {
          if (f > 7) return false;
          const sq = (r << 4) | f;
          const piece = charToPiece(ch);
          if (piece === EMPTY) return false;
          this.board[sq] = piece;
          if (piece === KING) this.whiteKingSq = sq;
          else if (piece === -KING) this.blackKingSq = sq;
          f++;
        }
      }
      if (f !== 8) return false;
    }

    if (this.whiteKingSq === -1 || this.blackKingSq === -1) return false;

    this.turn = parts[1] === 'b' ? BLACK : WHITE;
    this.castling = 0;
    if (parts[2] !== '-') {
      if (parts[2].includes('K')) this.castling |= 1;
      if (parts[2].includes('Q')) this.castling |= 2;
      if (parts[2].includes('k')) this.castling |= 4;
      if (parts[2].includes('q')) this.castling |= 8;
    }

    this.epSquare = parts[3] === '-' ? -1 : algebraicToSq(parts[3]);
    this.halfmove = parts[4] ? parseInt(parts[4], 10) || 0 : 0;
    this.recomputeHash();
    return true;
  }

  isSquareAttacked(sq: number, byColor: number): boolean {
    const board = this.board;

    // 1. Pawn attacks
    if (byColor === WHITE) {
      const p1 = sq + 15;
      if ((p1 & 0x88) === 0 && board[p1] === PAWN) return true;
      const p2 = sq + 17;
      if ((p2 & 0x88) === 0 && board[p2] === PAWN) return true;
    } else {
      const p1 = sq - 15;
      if ((p1 & 0x88) === 0 && board[p1] === -PAWN) return true;
      const p2 = sq - 17;
      if ((p2 & 0x88) === 0 && board[p2] === -PAWN) return true;
    }

    // 2. Knight attacks
    const targetKnight = byColor * KNIGHT;
    for (let i = 0; i < 8; i++) {
      const t = sq + KNIGHT_OFFSETS[i];
      if ((t & 0x88) === 0 && board[t] === targetKnight) return true;
    }

    // 3. King attacks
    const enemyKingSq = byColor === WHITE ? this.whiteKingSq : this.blackKingSq;
    if (enemyKingSq !== -1) {
      const dr = Math.abs((sq >> 4) - (enemyKingSq >> 4));
      const df = Math.abs((sq & 7) - (enemyKingSq & 7));
      if (dr <= 1 && df <= 1 && (dr !== 0 || df !== 0)) return true;
    }

    // 4. Orthogonal sliders (Rook / Queen)
    const targetRook = byColor * ROOK;
    const targetQueen = byColor * QUEEN;
    for (let i = 0; i < 4; i++) {
      const off = ROOK_OFFSETS[i];
      let t = sq + off;
      while ((t & 0x88) === 0) {
        const p = board[t];
        if (p !== EMPTY) {
          if (p === targetRook || p === targetQueen) return true;
          break;
        }
        t += off;
      }
    }

    // 5. Diagonal sliders (Bishop / Queen)
    const targetBishop = byColor * BISHOP;
    for (let i = 0; i < 4; i++) {
      const off = BISHOP_OFFSETS[i];
      let t = sq + off;
      while ((t & 0x88) === 0) {
        const p = board[t];
        if (p !== EMPTY) {
          if (p === targetBishop || p === targetQueen) return true;
          break;
        }
        t += off;
      }
    }

    return false;
  }

  inCheck(color = this.turn): boolean {
    const kSq = color === WHITE ? this.whiteKingSq : this.blackKingSq;
    if (kSq === -1) return false;
    return this.isSquareAttacked(kSq, -color);
  }

  makeMove(move: number): boolean {
    const from = moveFrom(move);
    const to = moveTo(move);
    const promo = movePromo(move);
    const flags = moveFlags(move);

    const piece = this.board[from];
    const captured = this.board[to];
    const us = this.turn;

    if (this.undoPly >= this.undoCapacity) {
      this.growUndoCapacity();
    }
    const idx = this.undoPly++;
    this.undoMoveArr[idx] = move;
    this.undoCaptured[idx] = captured;
    this.undoCastling[idx] = this.castling;
    this.undoEpSquare[idx] = this.epSquare;
    this.undoHalfmove[idx] = this.halfmove;
    this.undoWhiteKingSq[idx] = this.whiteKingSq;
    this.undoBlackKingSq[idx] = this.blackKingSq;
    this.undoHashLo[idx] = this.hashLo;
    this.undoHashHi[idx] = this.hashHi;

    let lo = this.hashLo;
    let hi = this.hashHi;

    if (this.epSquare !== -1) {
      const oldEpFile = this.epSquare & 7;
      lo ^= ZOBRIST_EP_LO[oldEpFile];
      hi ^= ZOBRIST_EP_HI[oldEpFile];
    }
    lo ^= ZOBRIST_CASTLE_LO[this.castling];
    hi ^= ZOBRIST_CASTLE_HI[this.castling];

    // Remove moving piece from `from`
    const fromIdx = (piece + 6) * 128 + from;
    lo ^= ZOBRIST_PIECE_LO[fromIdx];
    hi ^= ZOBRIST_PIECE_HI[fromIdx];

    // Remove captured piece at `to`
    if (captured !== EMPTY) {
      const capIdx = (captured + 6) * 128 + to;
      lo ^= ZOBRIST_PIECE_LO[capIdx];
      hi ^= ZOBRIST_PIECE_HI[capIdx];
    }

    const placedPiece = promo ? us * promo : piece;
    this.board[from] = EMPTY;
    this.board[to] = placedPiece;

    // Place moving/promoted piece at `to`
    const toIdx = (placedPiece + 6) * 128 + to;
    lo ^= ZOBRIST_PIECE_LO[toIdx];
    hi ^= ZOBRIST_PIECE_HI[toIdx];

    if (piece === KING) this.whiteKingSq = to;
    else if (piece === -KING) this.blackKingSq = to;

    // En passant capture removes the pawn behind the target square
    if (flags & FLAG_EP) {
      const capSq = us === WHITE ? to + 16 : to - 16;
      const epPawn = this.board[capSq];
      if (epPawn !== EMPTY) {
        const epIdx = (epPawn + 6) * 128 + capSq;
        lo ^= ZOBRIST_PIECE_LO[epIdx];
        hi ^= ZOBRIST_PIECE_HI[epIdx];
      }
      this.board[capSq] = EMPTY;
    }

    // Castling moves the rook
    if (flags & FLAG_CASTLE) {
      let rFrom = -1;
      let rTo = -1;
      let rPiece = EMPTY;
      if (to === 0x76) {
        rFrom = 0x77; rTo = 0x75; rPiece = ROOK;
      } else if (to === 0x72) {
        rFrom = 0x70; rTo = 0x73; rPiece = ROOK;
      } else if (to === 0x06) {
        rFrom = 0x07; rTo = 0x05; rPiece = -ROOK;
      } else if (to === 0x02) {
        rFrom = 0x00; rTo = 0x03; rPiece = -ROOK;
      }
      if (rFrom !== -1) {
        this.board[rFrom] = EMPTY;
        this.board[rTo] = rPiece;
        const rfIdx = (rPiece + 6) * 128 + rFrom;
        const rtIdx = (rPiece + 6) * 128 + rTo;
        lo ^= ZOBRIST_PIECE_LO[rfIdx] ^ ZOBRIST_PIECE_LO[rtIdx];
        hi ^= ZOBRIST_PIECE_HI[rfIdx] ^ ZOBRIST_PIECE_HI[rtIdx];
      }
    }

    // Update castling rights
    this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
    lo ^= ZOBRIST_CASTLE_LO[this.castling];
    hi ^= ZOBRIST_CASTLE_HI[this.castling];

    // Update en passant square
    if (Math.abs(piece) === PAWN && Math.abs(to - from) === 32) {
      this.epSquare = (from + to) >> 1;
      const newEpFile = this.epSquare & 7;
      lo ^= ZOBRIST_EP_LO[newEpFile];
      hi ^= ZOBRIST_EP_HI[newEpFile];
    } else {
      this.epSquare = -1;
    }

    if (Math.abs(piece) === PAWN || captured !== EMPTY) {
      this.halfmove = 0;
    } else {
      this.halfmove++;
    }

    this.turn = -us;
    lo ^= ZOBRIST_TURN_LO;
    hi ^= ZOBRIST_TURN_HI;

    this.hashLo = lo >>> 0;
    this.hashHi = hi >>> 0;

    // Reject illegal move leaving own king in check
    if (this.inCheck(us)) {
      this.unmakeMove();
      return false;
    }
    return true;
  }

  unmakeMove(): void {
    if (this.undoPly <= 0) return;
    const idx = --this.undoPly;

    const move = this.undoMoveArr[idx];
    const from = moveFrom(move);
    const to = moveTo(move);
    const promo = movePromo(move);
    const flags = moveFlags(move);

    this.turn = -this.turn;
    const us = this.turn;

    const movedPiece = promo ? us * PAWN : this.board[to];
    this.board[from] = movedPiece;
    this.board[to] = this.undoCaptured[idx];

    if (flags & FLAG_EP) {
      const capSq = us === WHITE ? to + 16 : to - 16;
      this.board[capSq] = -us * PAWN;
    }

    if (flags & FLAG_CASTLE) {
      if (to === 0x76) {
        this.board[0x75] = EMPTY;
        this.board[0x77] = ROOK;
      } else if (to === 0x72) {
        this.board[0x73] = EMPTY;
        this.board[0x70] = ROOK;
      } else if (to === 0x06) {
        this.board[0x05] = EMPTY;
        this.board[0x07] = -ROOK;
      } else if (to === 0x02) {
        this.board[0x03] = EMPTY;
        this.board[0x00] = -ROOK;
      }
    }

    this.castling = this.undoCastling[idx];
    this.epSquare = this.undoEpSquare[idx];
    this.halfmove = this.undoHalfmove[idx];
    this.whiteKingSq = this.undoWhiteKingSq[idx];
    this.blackKingSq = this.undoBlackKingSq[idx];
    this.hashLo = this.undoHashLo[idx];
    this.hashHi = this.undoHashHi[idx];
  }

  /**
   * Returns true if the current position appeared earlier in the search undo stack.
   */
  isRepetition(): boolean {
    const curLo = this.hashLo;
    const curHi = this.hashHi;
    const len = this.undoPly;
    const limit = Math.max(0, len - this.halfmove);
    for (let i = len - 2; i >= limit; i -= 2) {
      if (this.undoHashLo[i] === curLo && this.undoHashHi[i] === curHi) return true;
    }
    return false;
  }

  /**
   * Checks draw by insufficient material: K vs K, K+B vs K, K+N vs K, K+B vs K+B (same-color bishops).
   */
  isInsufficientMaterial(): boolean {
    const board = this.board;
    let wN = 0;
    let wB = 0;
    let bN = 0;
    let bB = 0;
    let wBishopColor = -1;
    let bBishopColor = -1;

    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f++) {
        const p = board[rowBase | f];
        if (p === EMPTY) continue;
        const type = p > 0 ? p : -p;
        if (type === PAWN || type === ROOK || type === QUEEN) return false;
        if (type === KNIGHT) {
          if (p > 0) wN++;
          else bN++;
        } else if (type === BISHOP) {
          if (p > 0) {
            wB++;
            wBishopColor = (r + f) & 1;
          } else {
            bB++;
            bBishopColor = (r + f) & 1;
          }
        }
      }
    }

    const wMinor = wN + wB;
    const bMinor = bN + bB;
    if (wMinor === 0 && bMinor === 0) return true;
    if ((wMinor === 1 && bMinor === 0) || (wMinor === 0 && bMinor === 1)) return true;
    if (wB === 1 && bB === 1 && wN === 0 && bN === 0 && wBishopColor === bBishopColor) return true;
    return false;
  }

  /**
   * Zero-allocation pseudo-legal move generator writing into `out` starting at `offset`.
   * Returns the new end index (`offset + count`).
   */
  generatePseudoLegalMovesInto(out: Int32Array, offset: number, capturesOnly = false): number {
    let idx = offset;
    const board = this.board;
    const us = this.turn;
    const pawnDir = us === WHITE ? -16 : 16;
    const startRank = us === WHITE ? 6 : 1;
    const promoRank = us === WHITE ? 0 : 7;
    const capOff0 = us === WHITE ? -17 : 15;
    const capOff1 = us === WHITE ? -15 : 17;

    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f++) {
        const sq = rowBase | f;
        const p = board[sq];
        if (p === EMPTY || (us === WHITE ? p < 0 : p > 0)) continue;

        const type = p > 0 ? p : -p;

        if (type === PAWN) {
          const oneStep = sq + pawnDir;
          if ((oneStep & 0x88) === 0 && board[oneStep] === EMPTY) {
            const targetRank = oneStep >> 4;
            if (targetRank === promoRank) {
              out[idx++] = encodeMove(sq, oneStep, QUEEN, 0);
              out[idx++] = encodeMove(sq, oneStep, KNIGHT, 0);
              out[idx++] = encodeMove(sq, oneStep, ROOK, 0);
              out[idx++] = encodeMove(sq, oneStep, BISHOP, 0);
            } else if (!capturesOnly) {
              out[idx++] = encodeMove(sq, oneStep, 0, 0);
              if (r === startRank) {
                const twoStep = oneStep + pawnDir;
                if (board[twoStep] === EMPTY) {
                  out[idx++] = encodeMove(sq, twoStep, 0, 0);
                }
              }
            }
          }

          // Pawn captures & en passant
          let t = sq + capOff0;
          if ((t & 0x88) === 0) {
            const target = board[t];
            if (target !== EMPTY && (us === WHITE ? target < 0 : target > 0)) {
              if ((t >> 4) === promoRank) {
                out[idx++] = encodeMove(sq, t, QUEEN, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, KNIGHT, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, ROOK, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, BISHOP, FLAG_CAPTURE);
              } else {
                out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE);
              }
            } else if (t === this.epSquare) {
              out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE | FLAG_EP);
            }
          }
          t = sq + capOff1;
          if ((t & 0x88) === 0) {
            const target = board[t];
            if (target !== EMPTY && (us === WHITE ? target < 0 : target > 0)) {
              if ((t >> 4) === promoRank) {
                out[idx++] = encodeMove(sq, t, QUEEN, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, KNIGHT, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, ROOK, FLAG_CAPTURE);
                out[idx++] = encodeMove(sq, t, BISHOP, FLAG_CAPTURE);
              } else {
                out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE);
              }
            } else if (t === this.epSquare) {
              out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE | FLAG_EP);
            }
          }
        } else if (type === KNIGHT) {
          for (let i = 0; i < 8; i++) {
            const t = sq + KNIGHT_OFFSETS[i];
            if ((t & 0x88) !== 0) continue;
            const target = board[t];
            if (target === EMPTY) {
              if (!capturesOnly) out[idx++] = encodeMove(sq, t, 0, 0);
            } else if (us === WHITE ? target < 0 : target > 0) {
              out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE);
            }
          }
        } else if (type === KING) {
          for (let i = 0; i < 8; i++) {
            const t = sq + QUEEN_OFFSETS[i];
            if ((t & 0x88) !== 0) continue;
            const target = board[t];
            if (target === EMPTY) {
              if (!capturesOnly) out[idx++] = encodeMove(sq, t, 0, 0);
            } else if (us === WHITE ? target < 0 : target > 0) {
              out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE);
            }
          }

          if (!capturesOnly) {
            if (us === WHITE && sq === 0x74) {
              if (
                (this.castling & 1) &&
                board[0x75] === EMPTY &&
                board[0x76] === EMPTY &&
                board[0x77] === ROOK &&
                !this.isSquareAttacked(0x74, BLACK) &&
                !this.isSquareAttacked(0x75, BLACK) &&
                !this.isSquareAttacked(0x76, BLACK)
              ) {
                out[idx++] = encodeMove(0x74, 0x76, 0, FLAG_CASTLE);
              }
              if (
                (this.castling & 2) &&
                board[0x73] === EMPTY &&
                board[0x72] === EMPTY &&
                board[0x71] === EMPTY &&
                board[0x70] === ROOK &&
                !this.isSquareAttacked(0x74, BLACK) &&
                !this.isSquareAttacked(0x73, BLACK) &&
                !this.isSquareAttacked(0x72, BLACK)
              ) {
                out[idx++] = encodeMove(0x74, 0x72, 0, FLAG_CASTLE);
              }
            } else if (us === BLACK && sq === 0x04) {
              if (
                (this.castling & 4) &&
                board[0x05] === EMPTY &&
                board[0x06] === EMPTY &&
                board[0x07] === -ROOK &&
                !this.isSquareAttacked(0x04, WHITE) &&
                !this.isSquareAttacked(0x05, WHITE) &&
                !this.isSquareAttacked(0x06, WHITE)
              ) {
                out[idx++] = encodeMove(0x04, 0x06, 0, FLAG_CASTLE);
              }
              if (
                (this.castling & 8) &&
                board[0x03] === EMPTY &&
                board[0x02] === EMPTY &&
                board[0x01] === EMPTY &&
                board[0x00] === -ROOK &&
                !this.isSquareAttacked(0x04, WHITE) &&
                !this.isSquareAttacked(0x03, WHITE) &&
                !this.isSquareAttacked(0x02, WHITE)
              ) {
                out[idx++] = encodeMove(0x04, 0x02, 0, FLAG_CASTLE);
              }
            }
          }
        } else {
          // Sliding pieces: Bishop, Rook, Queen
          const offsets =
            type === BISHOP ? BISHOP_OFFSETS : type === ROOK ? ROOK_OFFSETS : QUEEN_OFFSETS;
          for (let i = 0; i < offsets.length; i++) {
            const off = offsets[i];
            let t = sq + off;
            while ((t & 0x88) === 0) {
              const target = board[t];
              if (target === EMPTY) {
                if (!capturesOnly) out[idx++] = encodeMove(sq, t, 0, 0);
              } else {
                if (us === WHITE ? target < 0 : target > 0) {
                  out[idx++] = encodeMove(sq, t, 0, FLAG_CAPTURE);
                }
                break;
              }
              t += off;
            }
          }
        }
      }
    }

    return idx;
  }

  generatePseudoLegalMoves(capturesOnly = false): number[] {
    const buf = new Int32Array(256);
    const end = this.generatePseudoLegalMovesInto(buf, 0, capturesOnly);
    const moves: number[] = new Array(end);
    for (let i = 0; i < end; i++) {
      moves[i] = buf[i];
    }
    return moves;
  }

  hasAnyLegalMove(): boolean {
    const board = this.board;
    const us = this.turn;
    const pawnDir = us === WHITE ? -16 : 16;
    const startRank = us === WHITE ? 6 : 1;
    const promoRank = us === WHITE ? 0 : 7;
    const capOff0 = us === WHITE ? -17 : 15;
    const capOff1 = us === WHITE ? -15 : 17;

    const tryMove = (m: number): boolean => {
      if (this.makeMove(m)) {
        this.unmakeMove();
        return true;
      }
      return false;
    };

    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f++) {
        const sq = rowBase | f;
        const p = board[sq];
        if (p === EMPTY || (us === WHITE ? p < 0 : p > 0)) continue;

        const type = p > 0 ? p : -p;

        if (type === PAWN) {
          const oneStep = sq + pawnDir;
          if ((oneStep & 0x88) === 0 && board[oneStep] === EMPTY) {
            const promo = (oneStep >> 4) === promoRank ? QUEEN : 0;
            if (tryMove(encodeMove(sq, oneStep, promo, 0))) return true;
            if (promo === 0 && r === startRank) {
              const twoStep = oneStep + pawnDir;
              if (board[twoStep] === EMPTY && tryMove(encodeMove(sq, twoStep, 0, 0))) {
                return true;
              }
            }
          }
          for (let c = 0; c < 2; c++) {
            const t = sq + (c === 0 ? capOff0 : capOff1);
            if ((t & 0x88) !== 0) continue;
            const target = board[t];
            if (target !== EMPTY && (us === WHITE ? target < 0 : target > 0)) {
              const promo = (t >> 4) === promoRank ? QUEEN : 0;
              if (tryMove(encodeMove(sq, t, promo, FLAG_CAPTURE))) return true;
            } else if (t === this.epSquare) {
              if (tryMove(encodeMove(sq, t, 0, FLAG_CAPTURE | FLAG_EP))) return true;
            }
          }
        } else if (type === KNIGHT) {
          for (let i = 0; i < 8; i++) {
            const t = sq + KNIGHT_OFFSETS[i];
            if ((t & 0x88) !== 0) continue;
            const target = board[t];
            if (target === EMPTY) {
              if (tryMove(encodeMove(sq, t, 0, 0))) return true;
            } else if (us === WHITE ? target < 0 : target > 0) {
              if (tryMove(encodeMove(sq, t, 0, FLAG_CAPTURE))) return true;
            }
          }
        } else if (type === KING) {
          for (let i = 0; i < 8; i++) {
            const t = sq + QUEEN_OFFSETS[i];
            if ((t & 0x88) !== 0) continue;
            const target = board[t];
            if (target === EMPTY) {
              if (tryMove(encodeMove(sq, t, 0, 0))) return true;
            } else if (us === WHITE ? target < 0 : target > 0) {
              if (tryMove(encodeMove(sq, t, 0, FLAG_CAPTURE))) return true;
            }
          }
        } else {
          const offsets =
            type === BISHOP ? BISHOP_OFFSETS : type === ROOK ? ROOK_OFFSETS : QUEEN_OFFSETS;
          for (let i = 0; i < offsets.length; i++) {
            const off = offsets[i];
            let t = sq + off;
            while ((t & 0x88) === 0) {
              const target = board[t];
              if (target === EMPTY) {
                if (tryMove(encodeMove(sq, t, 0, 0))) return true;
              } else {
                if (us === WHITE ? target < 0 : target > 0) {
                  if (tryMove(encodeMove(sq, t, 0, FLAG_CAPTURE))) return true;
                }
                break;
              }
              t += off;
            }
          }
        }
      }
    }
    return false;
  }

  generateLegalMoves(): number[] {
    const pseudo = this.generatePseudoLegalMoves(false);
    const legal: number[] = [];
    for (let i = 0; i < pseudo.length; i++) {
      if (this.makeMove(pseudo[i])) {
        legal.push(pseudo[i]);
        this.unmakeMove();
      }
    }
    return legal;
  }

  /**
   * Static evaluation from the perspective of the side to move (centipawns).
   * Single 64-square pass accumulating nonPawnMaterial and non-king PSTs, then
   * scoring cached whiteKingSq / blackKingSq at the end.
   */
  evaluate(): number {
    const board = this.board;
    let whiteScore = 0;
    let blackScore = 0;
    let nonPawnMaterial = 0;

    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      const wRowIdx = r * 8;
      const bRowIdx = (7 - r) * 8;
      for (let f = 0; f < 8; f++) {
        const p = board[rowBase | f];
        if (p === EMPTY) continue;

        const isWhite = p > 0;
        const type = isWhite ? p : -p;
        if (type === KING) continue;

        const idx = isWhite ? wRowIdx + f : bRowIdx + f;
        const mat = PIECE_VALUES[type];
        let val = mat;

        if (type === PAWN) {
          val += PST_PAWN[idx];
        } else {
          nonPawnMaterial += mat;
          if (type === KNIGHT) val += PST_KNIGHT[idx];
          else if (type === BISHOP) val += PST_BISHOP[idx];
          else if (type === ROOK) val += PST_ROOK[idx];
          else val += PST_QUEEN[idx];
        }

        if (isWhite) whiteScore += val;
        else blackScore += val;
      }
    }

    const isEndgame = nonPawnMaterial <= 2200;
    const wk = this.whiteKingSq;
    if (wk !== -1) {
      const wIdx = (wk >> 4) * 8 + (wk & 7);
      whiteScore += PIECE_VALUES[KING] + (isEndgame ? PST_KING_END[wIdx] : PST_KING_MID[wIdx]);
    }
    const bk = this.blackKingSq;
    if (bk !== -1) {
      const bIdx = (7 - (bk >> 4)) * 8 + (bk & 7);
      blackScore += PIECE_VALUES[KING] + (isEndgame ? PST_KING_END[bIdx] : PST_KING_MID[bIdx]);
    }

    const diff = whiteScore - blackScore;
    return this.turn === WHITE ? diff : -diff;
  }

  /**
   * Pure material difference from side-to-move's perspective (for sacrifice detection).
   */
  materialBalance(): number {
    let diff = 0;
    const board = this.board;
    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f++) {
        const p = board[rowBase | f];
        if (p === EMPTY) continue;
        const type = Math.abs(p);
        if (type === KING) continue;
        diff += p > 0 ? PIECE_VALUES[type] : -PIECE_VALUES[type];
      }
    }
    return this.turn === WHITE ? diff : -diff;
  }

  countPieces(): number {
    let count = 0;
    const board = this.board;
    for (let r = 0; r < 8; r++) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f++) {
        if (board[rowBase | f] !== EMPTY) count++;
      }
    }
    return count;
  }
}

function charToPiece(ch: string): number {
  switch (ch) {
    case 'P': return PAWN;
    case 'N': return KNIGHT;
    case 'B': return BISHOP;
    case 'R': return ROOK;
    case 'Q': return QUEEN;
    case 'K': return KING;
    case 'p': return -PAWN;
    case 'n': return -KNIGHT;
    case 'b': return -BISHOP;
    case 'r': return -ROOK;
    case 'q': return -QUEEN;
    case 'k': return -KING;
    default: return EMPTY;
  }
}

function pieceToChar(p: number): string {
  switch (p) {
    case PAWN: return 'P';
    case KNIGHT: return 'N';
    case BISHOP: return 'B';
    case ROOK: return 'R';
    case QUEEN: return 'Q';
    case KING: return 'K';
    case -PAWN: return 'p';
    case -KNIGHT: return 'n';
    case -BISHOP: return 'b';
    case -ROOK: return 'r';
    case -QUEEN: return 'q';
    case -KING: return 'k';
    default: return '';
  }
}
