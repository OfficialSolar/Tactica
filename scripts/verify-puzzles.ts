import { Chess } from 'chess.js';
import { Difficulty } from '../src/types/chess';
import { getActiveMotifsByDifficulty, getThemeFamily } from '../src/engine/generator';
import { normalizeFenHash, validateAndBuildPuzzle } from '../src/engine/validator';
import { auditPuzzleInvariants, runDebugPuzzleValidation } from '../src/engine/debugVerify';

function parseNumFlag(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (!hit) return fallback;
  const n = Number(hit.slice(prefix.length));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

const TRIALS_PER_MOTIF = parseNumFlag('trials', 20);
const MIN_PASS_RATE = 0.3;
const PUZZLES_PER_TIER = parseNumFlag('per-tier', 40);
const ONLY_FILTER = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '';
const SKIP_SUITE = process.argv.includes('--skip-suite');

function pct(part: number, whole: number): string {
  if (whole === 0) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}

function mirrorRows(rows: string[]): string[] {
  return rows.map((row) => {
    const expanded: string[] = [];
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        for (let i = 0; i < Number(ch); i++) expanded.push('.');
      } else {
        expanded.push(ch);
      }
    }
    expanded.reverse();
    let out = '';
    let empty = 0;
    for (const cell of expanded) {
      if (cell === '.') {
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
  });
}

function flipRows(rows: string[]): string[] {
  return rows
    .slice()
    .reverse()
    .map((row) =>
      row
        .split('')
        .map((ch) => {
          if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
          if (ch >= 'A' && ch <= 'Z') return ch.toLowerCase();
          return ch;
        })
        .join('')
    );
}

/** Canonicalizes a FEN by normalizing turn to White and taking the lexicographically smaller mirror. */
function canonicalBoardKey(fen: string): string {
  const parts = fen.trim().split(/\s+/);
  const rawRows = parts[0].split('/');
  const normalized = parts[1] === 'b' ? flipRows(rawRows) : rawRows;
  const a = normalized.join('/');
  const b = mirrorRows(normalized).join('/');
  return a < b ? a : b;
}

function verifySetupTransition(preSetupFen: string, setupMove: { from: string; to: string; promotion?: string }, targetFen: string): string | null {
  try {
    const chess = new Chess(preSetupFen);
    const applied = chess.move({
      from: setupMove.from,
      to: setupMove.to,
      promotion: setupMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    });
    if (!applied) return `setup move ${setupMove.from}${setupMove.to} illegal on ${preSetupFen}`;
    if (normalizeFenHash(chess.fen()) !== normalizeFenHash(targetFen)) {
      return `setup move ${setupMove.from}${setupMove.to} leads to ${chess.fen()}, expected ${targetFen}`;
    }
    return null;
  } catch (err) {
    return `setup move threw: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function main(): void {
  const activeByDiff = getActiveMotifsByDifficulty();
  const tiers: Difficulty[] = ['easy', 'medium', 'hard'];
  const totalActive = tiers.reduce((sum, t) => sum + activeByDiff[t].length, 0);

  console.log(
    `\n=== ACTIVE MOTIF AUDIT (${totalActive} active motifs, ${TRIALS_PER_MOTIF} trials/key, min ${Math.round(MIN_PASS_RATE * 100)}%) ===`
  );
  let deadOrWeak = 0;
  let trialInvariantFailures = 0;
  let setupTransitionFailures = 0;
  const canonicalSamples = new Map<string, Set<string>>();

  for (const tier of tiers) {
    const list = ONLY_FILTER
      ? activeByDiff[tier].filter((m) => m.key.includes(ONLY_FILTER))
      : activeByDiff[tier];
    if (list.length === 0) continue;

    const uniqueFamilies = new Set(list.map((m) => m.family ?? getThemeFamily(m.key)));
    console.log(
      `\n--- ${tier.toUpperCase()} (${list.length} motifs, ${uniqueFamilies.size} families) ---`
    );
    for (const m of list) {
      let passed = 0;
      let withSetup = 0;
      let invFail = 0;
      let setupFail = 0;
      const gotDiff: Record<string, number> = {};
      for (let i = 0; i < TRIALS_PER_MOTIF; i++) {
        const cand = m.generate();
        const cKey = canonicalBoardKey(cand.fen);
        let owners = canonicalSamples.get(cKey);
        if (!owners) {
          owners = new Set<string>();
          canonicalSamples.set(cKey, owners);
        }
        owners.add(`${tier}:${m.key}`);

        const puzzle = validateAndBuildPuzzle({
          fen: cand.fen,
          preSetupFen: cand.preSetupFen,
          setupUci: cand.setupUci,
          motifHint: cand.motifHint,
          motifKey: cand.motifKey,
          source: 'synthesizer',
          searchDepth: cand.searchDepth,
          maxPlayerMoves: cand.maxPlayerMoves,
          preferredDifficulty: tier,
          expectedFirstMoveUcis: cand.expectedFirstMoveUcis,
          allowStartingDeficit: cand.allowStartingDeficit,
          goal: cand.goal,
        });
        if (puzzle) {
          if (puzzle.preSetupFen && puzzle.setupMove) {
            const sErr = verifySetupTransition(puzzle.preSetupFen, puzzle.setupMove, puzzle.fen);
            if (sErr) {
              setupFail++;
              setupTransitionFailures++;
              console.error(`    [SETUP] ${m.key}: ${sErr}`);
            }
          }
          const errs = auditPuzzleInvariants(puzzle);
          if (errs.length > 0) {
            invFail++;
            trialInvariantFailures++;
            console.error(`    [INVARIANT] ${m.key}: ${errs.join('; ')}`);
          }
          passed++;
          if (puzzle.preSetupFen && puzzle.setupMove) withSetup++;
          gotDiff[puzzle.difficulty] = (gotDiff[puzzle.difficulty] || 0) + 1;
        }
      }
      const rate = passed / TRIALS_PER_MOTIF;
      const ratePct = Math.round(rate * 100);
      const diffStr = Object.entries(gotDiff)
        .map(([k, v]) => `${k}:${v}`)
        .join(' ');
      const status = rate >= MIN_PASS_RATE && invFail === 0 && setupFail === 0 ? 'PASS' : 'FAIL';
      if (status === 'FAIL') deadOrWeak++;
      console.log(
        `  [${status}] ${m.key.padEnd(30)} ${String(ratePct).padStart(3)}% (${passed}/${TRIALS_PER_MOTIF}) setup=${withSetup}/${passed}${invFail ? ` invFail=${invFail}` : ''}${setupFail ? ` setupFail=${setupFail}` : ''} ${diffStr}`
      );
    }
  }

  // Report canonical-FEN duplicates across distinct active motif keys
  const dupGroups: Array<{ key: string; owners: string[] }> = [];
  for (const [key, owners] of canonicalSamples) {
    if (owners.size > 1) {
      dupGroups.push({ key, owners: Array.from(owners).sort() });
    }
  }
  console.log(`\n=== CANONICAL-FEN DUPLICATE CHECK ===`);
  if (dupGroups.length === 0) {
    console.log('  No canonical-FEN duplicates detected across active motif trials.');
  } else {
    console.log(`  Found ${dupGroups.length} canonical-FEN collision(s):`);
    for (const g of dupGroups) {
      console.log(`    ${g.owners.join(' == ')} | ${g.key}`);
    }
  }

  if (SKIP_SUITE) {
    if (deadOrWeak > 0 || trialInvariantFailures > 0 || setupTransitionFailures > 0) {
      process.exit(1);
    }
    return;
  }

  console.log(
    `\n=== END-TO-END INVARIANT SUITE (${PUZZLES_PER_TIER * 3} puzzles: ${PUZZLES_PER_TIER} Easy, ${PUZZLES_PER_TIER} Medium, ${PUZZLES_PER_TIER} Hard) ===`
  );
  const summary = runDebugPuzzleValidation(PUZZLES_PER_TIER);
  let diversityFailures = 0;
  for (const tier of tiers) {
    const s = summary.byDifficulty[tier];
    const motifEntries = Object.entries(s.motifCounts).filter(([k]) => k !== 'self_play');
    const uniqueMotifs = motifEntries.length + (s.motifCounts.self_play ? 1 : 0);
    const uniqueFamilies = Object.keys(s.familyCounts).length;
    const topMotif = motifEntries.sort((a, b) => b[1] - a[1])[0];
    const maxAllowedSingle = Math.max(4, Math.floor(s.generated * 0.2));
    if (topMotif && topMotif[1] > maxAllowedSingle) {
      diversityFailures++;
      console.error(
        `  [DIVERSITY] ${tier}: motif '${topMotif[0]}' appeared ${topMotif[1]}/${s.generated} times (max ${maxAllowedSingle})`
      );
    }
    console.log(
      `  ${tier.toUpperCase().padEnd(7)} pass=${s.passed}/${s.generated} fail=${s.failed} | mates=${s.mates}(${pct(s.mates, s.generated)}) nonMates=${s.nonMates}(${pct(s.nonMates, s.generated)}) saves=${s.drawSaves} selfPlay=${s.selfPlay}(${pct(s.selfPlay, s.generated)}) setup=${s.withSetupMove}(${pct(s.withSetupMove, s.generated)}) | uniqMotifs=${uniqueMotifs} uniqFamilies=${uniqueFamilies}${topMotif ? ` top=${topMotif[0]}:${topMotif[1]}` : ''}`
    );
  }
  console.log(
    `  TOTAL   pass=${summary.passed}/${summary.total} fail=${summary.failed} | mates=${summary.mates}(${pct(summary.mates, summary.total)}) nonMates=${summary.nonMates}(${pct(summary.nonMates, summary.total)}) saves=${summary.drawSaves} selfPlay=${summary.selfPlay}(${pct(summary.selfPlay, summary.total)}) setup=${summary.withSetupMove}(${pct(summary.withSetupMove, summary.total)})`
  );

  if (summary.issues.length > 0) {
    console.log('\nInvariant Issues:');
    for (const issue of summary.issues.slice(0, 20)) {
      console.log(`  [${issue.difficulty}] ${issue.motifKey}: ${issue.reason}`);
    }
  }

  const totalInvariantFailures =
    summary.failed + trialInvariantFailures + setupTransitionFailures + diversityFailures;
  if (deadOrWeak > 0 || totalInvariantFailures > 0 || totalActive < 120) {
    console.error(
      `\nAudit FAILED: totalActive=${totalActive}, weakMotifs=${deadOrWeak}, trialInvariantFailures=${trialInvariantFailures}, setupTransitionFailures=${setupTransitionFailures}, diversityFailures=${diversityFailures}, suiteInvariantFailures=${summary.failed}`
    );
    process.exit(1);
  }

  console.log(
    `\nAudit PASSED: ${totalActive} active motifs (all >= ${Math.round(MIN_PASS_RATE * 100)}% pass rate), ${dupGroups.length} canonical duplicate(s), 0/${summary.total} invariant failures, 0 setup transition failures, 0 diversity failures.`
  );
}

main();
