export { formatPvWithNumbers, computeMaterialDiff } from '../../utils/fenHelpers';

export function getMoveLabelMeta(fenBefore: string): { moveNum: number; isWhite: boolean } {
  const parts = fenBefore.split(' ');
  const isWhite = parts[1] !== 'b';
  const moveNum = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
  return { moveNum, isWhite };
}
