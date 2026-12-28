import { Side } from '../../types/chess';

export function formatPvWithNumbers(fen: string, pvSan: string[], maxMoves = 8): string {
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

export function getMoveLabelMeta(fenBefore: string): { moveNum: number; isWhite: boolean } {
  const parts = fenBefore.split(' ');
  const isWhite = parts[1] !== 'b';
  const moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  return { moveNum, isWhite };
}
