import { Chess } from 'chess.js';
import {
  ALL_LESSONS,
  ALL_OPENINGS,
  VISION_HANGING_POSITIONS,
} from '../src/data/learnCurriculum';
import { getActiveMotifsByDifficulty } from '../src/engine/generator';
import { lookupOpeningBook } from '../src/utils/openingBook';

const SQUARE_RE = /^[a-h][1-8]$/;

function isValidSquare(sq: string): boolean {
  return SQUARE_RE.test(sq);
}

function validateFenLegality(fen: string, context: string, errors: string[]): Chess | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch (err) {
    errors.push(`[${context}] Invalid FEN "${fen}": ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }

  const board = chess.board();
  let whiteKings = 0;
  let blackKings = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p?.type === 'k') {
        if (p.color === 'w') whiteKings++;
        else blackKings++;
      }
    }
  }
  if (whiteKings !== 1 || blackKings !== 1) {
    errors.push(`[${context}] Illegal king count (w=${whiteKings}, b=${blackKings}) in FEN "${fen}"`);
    return null;
  }

  // Ensure opponent (non-moving side) is NOT already in check
  const parts = fen.split(' ');
  const turn = parts[1];
  if (turn !== 'w' && turn !== 'b') {
    errors.push(`[${context}] Invalid side to move "${turn}" in FEN "${fen}"`);
    return null;
  }
  const oppTurn = turn === 'w' ? 'b' : 'w';
  const flipped = [...parts];
  flipped[1] = oppTurn;
  flipped[3] = '-';
  try {
    const test = new Chess(flipped.join(' '));
    if (test.inCheck()) {
      errors.push(`[${context}] Side NOT to move (${oppTurn}) is already in check in FEN "${fen}"`);
      return null;
    }
  } catch {
    // chess.js already rejects most illegal checks
  }

  return chess;
}

function tryMove(chess: Chess, moveStr: string): ReturnType<Chess['move']> | null {
  try {
    // Support both UCI ("e2e4", "e7e8q") and SAN ("Nf7#", "O-O")
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(moveStr)) {
      const from = moveStr.slice(0, 2);
      const to = moveStr.slice(2, 4);
      const promotion = moveStr.length === 5 ? moveStr[4] : undefined;
      return chess.move({ from, to, promotion });
    }
    return chess.move(moveStr);
  } catch {
    return null;
  }
}

function checkAnnotations(
  context: string,
  arrows: Array<{ from: string; to: string }> | undefined,
  squares: Array<{ square: string }> | undefined,
  errors: string[]
) {
  for (const a of arrows ?? []) {
    if (!isValidSquare(a.from) || !isValidSquare(a.to)) {
      errors.push(`[${context}] Invalid arrow square(s): ${a.from} -> ${a.to}`);
    }
  }
  for (const s of squares ?? []) {
    if (!isValidSquare(s.square)) {
      errors.push(`[${context}] Invalid highlight square: ${s.square}`);
    }
  }
}

function normalizeBoardFen(fen: string): string {
  const [placement, turn] = fen.trim().split(/\s+/);
  return `${placement} ${turn}`;
}

function mirrorPlacementHorizontally(placement: string): string {
  return placement
    .split('/')
    .map((rank) => {
      let expanded = '';
      for (const ch of rank) {
        if (ch >= '1' && ch <= '8') expanded += '.'.repeat(Number(ch));
        else expanded += ch;
      }
      return expanded
        .split('')
        .reverse()
        .join('')
        .replace(/\.+/g, (m) => String(m.length));
    })
    .join('/');
}

function flipFenColor(placement: string, turn: string): string {
  const flippedPlacement = placement
    .split('/')
    .reverse()
    .map((rank) =>
      rank
        .split('')
        .map((ch) => {
          if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase();
          if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
          return ch;
        })
        .join('')
    )
    .join('/');
  const flippedTurn = turn === 'w' ? 'b' : 'w';
  return `${flippedPlacement} ${flippedTurn}`;
}

function getFenEquivalents(fen: string): string[] {
  const [placement, turn] = fen.trim().split(/\s+/);
  const orig = `${placement} ${turn}`;
  const mirrored = `${mirrorPlacementHorizontally(placement)} ${turn}`;
  const colorFlipped = flipFenColor(placement, turn);
  const [cfPlacement, cfTurn] = colorFlipped.split(' ');
  const colorFlippedMirrored = `${mirrorPlacementHorizontally(cfPlacement)} ${cfTurn}`;
  return [orig, mirrored, colorFlipped, colorFlippedMirrored];
}

function main() {
  const errors: string[] = [];
  const activeByDiff = getActiveMotifsByDifficulty();
  const activeMotifKeys = new Set<string>();
  for (const d of ['easy', 'medium', 'hard'] as const) {
    for (const m of activeByDiff[d]) {
      activeMotifKeys.add(m.key);
    }
  }

  let stepCount = 0;
  let drillCount = 0;
  let sparCount = 0;
  let openingMovesCount = 0;

  for (const lesson of ALL_LESSONS) {
    if (lesson.linkedMotifKey && !activeMotifKeys.has(lesson.linkedMotifKey)) {
      errors.push(
        `[lesson:${lesson.id}] linkedMotifKey "${lesson.linkedMotifKey}" not found in ACTIVE_MOTIFS_BY_DIFFICULTY`
      );
    }

    const explainSteps = lesson.steps.filter((s) => s.type === 'explain');
    const drillSteps = lesson.steps.filter((s) => s.type === 'drill');
    for (const exp of explainSteps) {
      const expKeys = new Set(getFenEquivalents(exp.fen));
      for (const drill of drillSteps) {
        const drillKey = normalizeBoardFen(drill.fen);
        if (expKeys.has(drillKey)) {
          errors.push(
            `[lesson:${lesson.id}] explain step "${exp.id}" overlaps (exact/mirrored/color-flipped) with drill step "${drill.id}" (${drillKey})`
          );
        }
      }
    }

    for (const step of lesson.steps) {
      stepCount++;
      const ctx = `${lesson.id}/${step.id}`;
      const chess = validateFenLegality(step.fen, ctx, errors);
      if (!chess) continue;

      if (step.type === 'explain') {
        checkAnnotations(ctx, step.arrows, step.squareHighlights, errors);
        if (step.demoLine) {
          const demo = new Chess(step.fen);
          for (const mv of step.demoLine) {
            const res = tryMove(demo, mv);
            if (!res) {
              errors.push(`[${ctx}] Illegal demoLine move "${mv}" at FEN "${demo.fen()}"`);
              break;
            }
          }
        }
      } else if (step.type === 'drill') {
        drillCount++;
        checkAnnotations(ctx, step.arrows, step.squareHighlights, errors);

        if (!Array.isArray(step.solution) || step.solution.length === 0) {
          errors.push(`[${ctx}] Drill solution must contain at least one move`);
          continue;
        }

        if (step.acceptedFirstMoves) {
          for (const alt of step.acceptedFirstMoves) {
            const test = new Chess(step.fen);
            const res = tryMove(test, alt);
            if (!res) {
              errors.push(`[${ctx}] Illegal acceptedFirstMoves entry "${alt}" at starting FEN "${step.fen}"`);
            }
          }
        }

        if (step.mistakeHints) {
          for (const key of Object.keys(step.mistakeHints)) {
            const test = new Chess(step.fen);
            const res = tryMove(test, key);
            if (!res) {
              errors.push(`[${ctx}] Illegal mistakeHints key "${key}" at starting FEN "${step.fen}"`);
            }
          }
        }

        const sim = new Chess(step.fen);
        let ok = true;
        for (const mv of step.solution) {
          const res = tryMove(sim, mv);
          if (!res) {
            errors.push(`[${ctx}] Illegal solution move "${mv}" at FEN "${sim.fen()}"`);
            ok = false;
            break;
          }
        }
        if (ok && step.isCheckmate && !sim.isCheckmate()) {
          errors.push(
            `[${ctx}] Drill marked isCheckmate=true but final position is NOT checkmate (solution: ${step.solution.join(' ')})`
          );
        }
      } else if (step.type === 'spar') {
        sparCount++;
        const parts = step.fen.split(' ');
        if (parts[1] !== step.playerSide) {
          errors.push(
            `[${ctx}] Spar starting turn "${parts[1]}" should match playerSide "${step.playerSide}"`
          );
        }
      }
    }
  }

  for (const opening of ALL_OPENINGS) {
    const ctx = `opening:${opening.id}`;
    const chess = new Chess();
    for (let i = 0; i < opening.moves.length; i++) {
      const m = opening.moves[i];
      checkAnnotations(`${ctx}#${i + 1}`, m.arrows, m.squareHighlights, errors);
      const res = tryMove(chess, m.san);
      if (!res) {
        errors.push(`[${ctx}] Illegal opening move #${i + 1} "${m.san}" at FEN "${chess.fen()}"`);
        break;
      }
      openingMovesCount++;
    }
  }

  for (const vp of VISION_HANGING_POSITIONS) {
    validateFenLegality(vp.fen, `vision:${vp.id}`, errors);
  }

  // Opening-book prefix collision sanity checks
  const bookChecks: Array<{ moves: string[]; expected: string }> = [
    { moves: ['d4', 'Nf6'], expected: 'Indian Defense' },
    { moves: ['d4', 'Nf6', 'c4'], expected: 'Indian Defense' },
    { moves: ['e4', 'e5', 'Nf3'], expected: "King's Knight Opening" },
    { moves: ['e4', 'c5', 'Nf3'], expected: 'Sicilian Defense' },
    { moves: ['d4', 'd5'], expected: "Queen's Pawn Game" },
    { moves: ['e4', 'e5'], expected: "King's Pawn Opening" },
  ];
  for (const check of bookChecks) {
    const c = new Chess();
    for (const mv of check.moves) c.move(mv);
    const got = lookupOpeningBook(c.fen(), check.moves.length);
    if (got !== check.expected) {
      errors.push(
        `[openingBook] Expected "${check.expected}" after ${check.moves.join(' ')}, got "${got}"`
      );
    }
  }

  console.log(
    `Checked ${ALL_LESSONS.length} lessons (${stepCount} steps: ${drillCount} drills, ${sparCount} spars), ${ALL_OPENINGS.length} openings (${openingMovesCount} moves), ${VISION_HANGING_POSITIONS.length} vision positions, ${bookChecks.length} book prefix checks.`
  );

  if (errors.length > 0) {
    console.error(`\nFOUND ${errors.length} CURRICULUM ERROR(S):`);
    for (const e of errors) console.error('  ✗ ' + e);
    process.exit(1);
  }

  console.log('✓ 100% of Tactica Learn curriculum passed validation!');
}

main();
