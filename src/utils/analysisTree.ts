import { Chess } from 'chess.js';
import {
  AnalysisNode,
  MoveClassification,
  PgnHeaders,
  PromotionPiece,
  PuzzleMove,
  Side,
} from '../types/chess';

export interface AnalysisTree {
  rootId: string;
  nodes: Record<string, AnalysisNode>;
  headers: PgnHeaders;
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

let nodeSeq = 1;
function nextNodeId(): string {
  return `n-${Date.now().toString(36)}-${(nodeSeq++).toString(36)}`;
}

export function createTreeFromFen(fen = START_FEN, headers: PgnHeaders = {}): AnalysisTree {
  const rootId = 'root';
  return {
    rootId,
    headers,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        fen,
        ply: 0,
        move: null,
        children: [],
      },
    },
  };
}

export function addMoveToTree(
  tree: AnalysisTree,
  parentId: string,
  from: string,
  to: string,
  promotion?: PromotionPiece
): { tree: AnalysisTree; nodeId: string; move: PuzzleMove } | null {
  const parent = tree.nodes[parentId];
  if (!parent) return null;

  const chess = new Chess(parent.fen);
  let applied;
  try {
    applied = chess.move({ from, to, promotion });
  } catch {
    return null;
  }
  if (!applied) return null;

  const promo = applied.promotion as PromotionPiece | undefined;
  const uci = applied.from + applied.to + (promo ?? '');

  // If this exact move already exists as a child of parent, jump to it without duplicating
  for (const childId of parent.children) {
    const child = tree.nodes[childId];
    if (child?.move?.uci === uci) {
      return { tree, nodeId: childId, move: child.move };
    }
  }

  const move: PuzzleMove = {
    uci,
    from: applied.from,
    to: applied.to,
    promotion: promo,
    san: applied.san,
  };

  const newId = nextNodeId();
  const newNode: AnalysisNode = {
    id: newId,
    parentId,
    fen: chess.fen(),
    ply: parent.ply + 1,
    move,
    children: [],
  };

  const updatedParent: AnalysisNode = {
    ...parent,
    children: [...parent.children, newId],
  };

  return {
    tree: {
      ...tree,
      nodes: {
        ...tree.nodes,
        [parentId]: updatedParent,
        [newId]: newNode,
      },
    },
    nodeId: newId,
    move,
  };
}

export function deleteNodeSubtree(
  tree: AnalysisTree,
  nodeId: string
): { tree: AnalysisTree; fallbackNodeId: string } {
  const target = tree.nodes[nodeId];
  if (!target || !target.parentId) {
    return { tree, fallbackNodeId: tree.rootId };
  }

  const parentId = target.parentId;
  const parent = tree.nodes[parentId];
  if (!parent) return { tree, fallbackNodeId: tree.rootId };

  const toDelete = new Set<string>();
  const collect = (id: string) => {
    toDelete.add(id);
    const n = tree.nodes[id];
    if (n) {
      for (const c of n.children) collect(c);
    }
  };
  collect(nodeId);

  const nextNodes: Record<string, AnalysisNode> = {};
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (!toDelete.has(id)) {
      nextNodes[id] = n;
    }
  }

  nextNodes[parentId] = {
    ...parent,
    children: parent.children.filter((c) => c !== nodeId),
  };

  return {
    tree: { ...tree, nodes: nextNodes },
    fallbackNodeId: parentId,
  };
}

export function promoteVariation(tree: AnalysisTree, nodeId: string): AnalysisTree {
  const node = tree.nodes[nodeId];
  if (!node || !node.parentId) return tree;
  const parent = tree.nodes[node.parentId];
  if (!parent || parent.children[0] === nodeId) return tree;

  const reordered = [nodeId, ...parent.children.filter((id) => id !== nodeId)];
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [parent.id]: { ...parent, children: reordered },
    },
  };
}

export function getMainLineNodeIds(tree: AnalysisTree): string[] {
  const ids: string[] = [tree.rootId];
  let cur = tree.nodes[tree.rootId];
  const guard = new Set<string>([tree.rootId]);
  while (cur && cur.children.length > 0) {
    const nextId = cur.children[0];
    if (guard.has(nextId)) break;
    guard.add(nextId);
    ids.push(nextId);
    cur = tree.nodes[nextId];
  }
  return ids;
}

export function getPathToNode(tree: AnalysisTree, nodeId: string): AnalysisNode[] {
  const path: AnalysisNode[] = [];
  let cur: AnalysisNode | undefined = tree.nodes[nodeId];
  let safety = 0;
  while (cur && safety < 600) {
    path.push(cur);
    cur = cur.parentId ? tree.nodes[cur.parentId] : undefined;
    safety++;
  }
  return path.reverse();
}

export function getEndNodeFrom(tree: AnalysisTree, startId: string): string {
  let curId = startId;
  let safety = 0;
  while (safety < 600) {
    const n = tree.nodes[curId];
    if (!n || n.children.length === 0) break;
    curId = n.children[0];
    safety++;
  }
  return curId;
}

export function parsePgnToTree(
  rawPgn: string
): { tree: AnalysisTree; endNodeId: string } | { error: string } {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    return { error: 'Please paste PGN text or choose a .pgn file.' };
  }

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
  } catch {
    return { error: 'Could not parse PGN. Check that the move notation is valid.' };
  }

  const rawHeaders = chess.getHeaders();
  const headers: PgnHeaders = {
    White: rawHeaders.White || undefined,
    Black: rawHeaders.Black || undefined,
    Event: rawHeaders.Event || undefined,
    Date: rawHeaders.Date || undefined,
    Result: rawHeaders.Result || undefined,
  };

  const startFen = rawHeaders.FEN || START_FEN;
  const history = chess.history({ verbose: true });

  let tree = createTreeFromFen(startFen, headers);
  let curId = tree.rootId;

  for (const m of history) {
    const added = addMoveToTree(
      tree,
      curId,
      m.from,
      m.to,
      m.promotion as PromotionPiece | undefined
    );
    if (!added) break;
    tree = added.tree;
    curId = added.nodeId;
  }

  return { tree, endNodeId: curId };
}

export function exportMainLinePgn(tree: AnalysisTree): string {
  const root = tree.nodes[tree.rootId];
  const lines: string[] = [];
  if (tree.headers.Event) lines.push(`[Event "${tree.headers.Event}"]`);
  if (tree.headers.White) lines.push(`[White "${tree.headers.White}"]`);
  if (tree.headers.Black) lines.push(`[Black "${tree.headers.Black}"]`);
  if (tree.headers.Result) lines.push(`[Result "${tree.headers.Result}"]`);
  if (root && root.fen !== START_FEN) {
    lines.push(`[SetUp "1"]`);
    lines.push(`[FEN "${root.fen}"]`);
  }

  const mainIds = getMainLineNodeIds(tree).slice(1);
  const startTurn = root ? (root.fen.split(' ')[1] as Side) : 'w';
  const startFullMove = root ? Math.max(1, parseInt(root.fen.split(' ')[5] || '1', 10) || 1) : 1;

  const tokens: string[] = [];
  let moveNum = startFullMove;
  let isWhiteMove = startTurn === 'w';

  for (let i = 0; i < mainIds.length; i++) {
    const n = tree.nodes[mainIds[i]];
    if (!n?.move) continue;
    if (isWhiteMove) {
      tokens.push(`${moveNum}. ${n.move.san}`);
    } else {
      if (i === 0) tokens.push(`${moveNum}... ${n.move.san}`);
      else tokens.push(n.move.san);
      moveNum++;
    }
    isWhiteMove = !isWhiteMove;
  }

  if (lines.length > 0) {
    return `${lines.join('\n')}\n\n${tokens.join(' ')}`.trim();
  }
  return tokens.join(' ').trim();
}

/**
 * Convert White-perspective centipawns or mate into White's win probability (0..100).
 * Uses the standard Lichess/Chess.com logistic model so eval bar & move classification feel natural.
 */
export function evalToWhiteWinProb(scoreCp: number, mateIn: number | null): number {
  if (mateIn !== null) {
    if (mateIn === 0) return scoreCp >= 0 ? 100 : 0;
    return mateIn > 0 ? 100 : 0;
  }
  const clamped = Math.max(-2000, Math.min(2000, scoreCp));
  const prob = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(2, Math.min(98, prob));
}

export function evalToWhiteBarPercent(scoreCp: number, mateIn: number | null): number {
  if (mateIn !== null) {
    if (mateIn === 0) return scoreCp >= 0 ? 100 : 0;
    return mateIn > 0 ? 100 : 0;
  }
  const prob = evalToWhiteWinProb(scoreCp, null);
  return Math.max(5, Math.min(95, prob));
}

export function formatEvalScore(scoreCp: number, mateIn: number | null): string {
  if (mateIn !== null) {
    if (mateIn === 0) return '#';
    const abs = Math.abs(mateIn);
    return mateIn > 0 ? `M${abs}` : `−M${abs}`;
  }
  const pawns = scoreCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}

export function classifyMoveFromEval(
  scoreBeforeCp: number,
  mateBefore: number | null,
  scoreAfterCp: number,
  mateAfter: number | null,
  moverSide: Side,
  playedUci: string,
  bestUci: string | null
): MoveClassification {
  if (bestUci && playedUci === bestUci) return 'best';

  const whiteProbBefore = evalToWhiteWinProb(scoreBeforeCp, mateBefore);
  const whiteProbAfter = evalToWhiteWinProb(scoreAfterCp, mateAfter);

  const moverProbBefore = moverSide === 'w' ? whiteProbBefore : 100 - whiteProbBefore;
  const moverProbAfter = moverSide === 'w' ? whiteProbAfter : 100 - whiteProbAfter;
  const winLoss = Math.max(0, moverProbBefore - moverProbAfter);

  if (winLoss <= 2.2) return 'best';
  if (winLoss <= 6.5) return 'good';
  if (winLoss <= 13) return 'inaccuracy';
  if (winLoss <= 23) return 'mistake';
  return 'blunder';
}
