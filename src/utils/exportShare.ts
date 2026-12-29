import { Chess } from 'chess.js';
import { BoardStyle, PieceSet, Side } from '../types/chess';
import { assetUrl, getPieceSprites } from '../components/ChessPieces';
import { loadPieceSet } from './stats';

export interface BoardSnapshotOptions {
  fen: string;
  orientation: Side;
  boardStyle: BoardStyle;
  pieceSet?: PieceSet;
  lastMove?: { from: string; to: string } | null;
  size?: number;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const BOARD_PALETTE: Record<
  BoardStyle,
  { light: string; dark: string; coordLight: string; coordDark: string }
> = {
  green: {
    light: '#EEEED2',
    dark: '#769656',
    coordLight: '#769656',
    coordDark: 'rgba(238, 238, 210, 0.95)',
  },
  blue: {
    light: '#DEE8F2',
    dark: '#4D7EA8',
    coordLight: '#396184',
    coordDark: 'rgba(238, 244, 250, 0.95)',
  },
  brown: {
    light: '#E8D0AC',
    dark: '#AD7B52',
    coordLight: '#8C5D38',
    coordDark: 'rgba(245, 228, 202, 0.95)',
  },
};

const UNICODE_PIECES: Record<'w' | 'b', Record<'p' | 'n' | 'b' | 'r' | 'q' | 'k', string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const BROWN_TILESET_URL = assetUrl('assets/board/brown_tileset.svg');
const BLUE_TILESET_URL = assetUrl('assets/board/blue_tileset.svg');

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function buildShareUrl(params: {
  fen?: string;
  pgn?: string;
  orientation?: Side;
}): string {
  if (typeof window === 'undefined') return '';
  const search = new URLSearchParams();
  if (params.pgn && params.pgn.trim().length > 0 && params.pgn.trim().length <= 2500) {
    search.set('pgn', params.pgn.trim());
  } else if (params.fen && params.fen.trim().length > 0) {
    search.set('fen', params.fen.trim());
  }
  if (params.orientation === 'b') {
    search.set('side', 'b');
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  const query = search.toString();
  return query ? `${base}#analyze?${query}` : base;
}

export function parseShareUrl(
  href?: string
): { fen?: string; pgn?: string; orientation?: Side } | null {
  try {
    const rawHref = href ?? (typeof window !== 'undefined' ? window.location.href : '');
    if (!rawHref) return null;
    const url = new URL(rawHref);

    let params: URLSearchParams | null = null;
    if (url.hash.startsWith('#analyze?')) {
      params = new URLSearchParams(url.hash.slice('#analyze?'.length));
    } else if (url.searchParams.has('fen') || url.searchParams.has('pgn')) {
      params = url.searchParams;
    }
    if (!params) return null;

    const pgnRaw = params.get('pgn')?.trim();
    const fenRaw = params.get('fen')?.trim();
    const sideRaw = params.get('side');
    const orientation: Side | undefined =
      sideRaw === 'w' || sideRaw === 'b' ? sideRaw : undefined;

    if (pgnRaw && pgnRaw.length <= 10_000) {
      const test = new Chess();
      try {
        test.loadPgn(pgnRaw);
        return { pgn: pgnRaw, orientation };
      } catch {
        // Fall through to FEN if PGN is invalid
      }
    }

    if (fenRaw && fenRaw.length <= 200) {
      try {
        new Chess(fenRaw);
        return { fen: fenRaw, orientation };
      } catch {
        return null;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function downloadPgnFile(pgn: string, filename = 'tactica-game.pgn'): void {
  const safeName = filename.endsWith('.pgn') ? filename : `${filename}.pgn`;
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders a crisp clean-board PNG snapshot (squares, coordinates, last-move highlight, pieces;
 * no eval bar or caption footer).
 */
export async function renderCleanBoardSnapshot(options: BoardSnapshotOptions): Promise<Blob> {
  const size = options.size ?? 1024;
  const sq = size / 8;
  const radius = Math.round(size * 0.02);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas 2D context.');

  const palette = BOARD_PALETTE[options.boardStyle] ?? BOARD_PALETTE.green;
  const tileset =
    options.boardStyle === 'brown'
      ? await loadImage(BROWN_TILESET_URL)
      : options.boardStyle === 'blue'
      ? await loadImage(BLUE_TILESET_URL)
      : null;

  ctx.save();
  drawRoundedRect(ctx, 0, 0, size, size, radius);
  ctx.clip();

  const chess = new Chess(options.fen);
  const board = chess.board();
  const displayFiles = options.orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = options.orientation === 'w' ? RANKS : [...RANKS].reverse();

  // Preload only pieces present on the board
  const needed = new Set<string>();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p) needed.add(`${p.color}:${p.type}`);
    }
  }
  const sprites = getPieceSprites(options.pieceSet ?? loadPieceSet());
  const spriteMap = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(needed).map(async (key) => {
      const [c, t] = key.split(':') as ['w' | 'b', 'p' | 'n' | 'b' | 'r' | 'q' | 'k'];
      const img = await loadImage(sprites[c][t]);
      if (img) spriteMap.set(key, img);
    })
  );

  // Draw squares, highlights, coordinates, and pieces
  const coordFontSize = Math.round(sq * 0.17);
  ctx.font = `600 ${coordFontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;

  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const fileChar = displayFiles[colIdx];
      const rankChar = displayRanks[rowIdx];
      const sqName = `${fileChar}${rankChar}`;
      const isLight = (rowIdx + colIdx) % 2 === 0;
      const x = colIdx * sq;
      const y = rowIdx * sq;

      if (tileset) {
        const tilesetW = tileset.naturalWidth || 200;
        const tilesetH = tileset.naturalHeight || 100;
        const halfW = tilesetW / 2;
        ctx.drawImage(
          tileset,
          isLight ? 0 : halfW,
          0,
          halfW,
          tilesetH,
          x,
          y,
          sq,
          sq
        );
      } else {
        ctx.fillStyle = isLight ? palette.light : palette.dark;
        ctx.fillRect(x, y, sq, sq);
      }

      if (options.lastMove && (options.lastMove.from === sqName || options.lastMove.to === sqName)) {
        ctx.fillStyle = 'rgba(230, 210, 92, 0.45)';
        ctx.fillRect(x, y, sq, sq);
      }

      if (colIdx === 0) {
        ctx.fillStyle = isLight ? palette.coordLight : palette.coordDark;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(rankChar, x + sq * 0.06, y + sq * 0.05);
      }
      if (rowIdx === 7) {
        ctx.fillStyle = isLight ? palette.coordLight : palette.coordDark;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(fileChar, x + sq * 0.94, y + sq * 0.95);
      }

      // Map displayed square back to chess.board() coordinates (row 0 = rank 8, col 0 = file a)
      const boardRow = 8 - Number(rankChar);
      const boardCol = fileChar.charCodeAt(0) - 97;
      const piece = board[boardRow]?.[boardCol];
      if (piece) {
        const img = spriteMap.get(`${piece.color}:${piece.type}`);
        const pad = sq * 0.06;
        const drawSize = sq - pad * 2;
        if (img) {
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
          ctx.shadowBlur = Math.max(2, sq * 0.03);
          ctx.shadowOffsetY = Math.max(1, sq * 0.02);
          ctx.drawImage(img, x + pad, y + pad, drawSize, drawSize);
          ctx.restore();
        } else {
          ctx.save();
          ctx.font = `${Math.round(sq * 0.78)}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = piece.color === 'w' ? '#FFFFFF' : '#1E242B';
          ctx.fillText(UNICODE_PIECES[piece.color][piece.type], x + sq / 2, y + sq / 2 + sq * 0.04);
          ctx.restore();
          ctx.font = `600 ${coordFontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
        }
      }
    }
  }

  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode board snapshot PNG.'));
    }, 'image/png');
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadBoardSnapshot(
  options: BoardSnapshotOptions,
  filename = 'tactica-board.png'
): Promise<void> {
  const blob = await renderCleanBoardSnapshot(options);
  triggerBlobDownload(blob, filename);
}

export async function copyOrDownloadBoardSnapshot(
  options: BoardSnapshotOptions,
  filename = 'tactica-board.png'
): Promise<'copied' | 'downloaded'> {
  const blob = await renderCleanBoardSnapshot(options);
  if (
    typeof navigator !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    navigator.clipboard?.write
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    } catch {
      // Fallback to direct download
    }
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}
