import { Difficulty } from '../src/types/chess';
import { getActiveMotifsByDifficulty } from '../src/engine/generator';
import { validateAndBuildPuzzle } from '../src/engine/validator';
import { runDebugPuzzleValidation } from '../src/engine/debugVerify';

const TRIALS_PER_MOTIF = 4;
const MIN_PASS_RATE = 0.25;
const PUZZLES_PER_TIER = 30;

function pct(part: number, whole: number): string {
  if (whole === 0) return '0%';
  return `${Math.round((part / whole) * 100)}%`;
}

function main(): void {
  const activeByDiff = getActiveMotifsByDifficulty();
  const tiers: Difficulty[] = ['easy', 'medium', 'hard'];
  const totalActive = tiers.reduce((sum, t) => sum + activeByDiff[t].length, 0);

  console.log(`\n=== ACTIVE MOTIF AUDIT (${totalActive} active motifs) ===`);
  let deadOrWeak = 0;

  for (const tier of tiers) {
    console.log(`\n--- ${tier.toUpperCase()} (${activeByDiff[tier].length} motifs) ---`);
    for (const m of activeByDiff[tier]) {
      let passed = 0;
      let withSetup = 0;
      const gotDiff: Record<string, number> = {};
      for (let i = 0; i < TRIALS_PER_MOTIF; i++) {
        const cand = m.generate();
        const puzzle = validateAndBuildPuzzle({
          fen: cand.fen,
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
      const status = rate >= MIN_PASS_RATE ? 'PASS' : 'FAIL';
      if (status === 'FAIL') deadOrWeak++;
      console.log(
        `  [${status}] ${m.key.padEnd(28)} ${String(ratePct).padStart(3)}% (${passed}/${TRIALS_PER_MOTIF}) setup=${withSetup}/${passed} ${diffStr}`
      );
    }
  }

  console.log(
    `\n=== END-TO-END INVARIANT SUITE (${PUZZLES_PER_TIER * 3} puzzles: ${PUZZLES_PER_TIER} Easy, ${PUZZLES_PER_TIER} Medium, ${PUZZLES_PER_TIER} Hard) ===`
  );
  const summary = runDebugPuzzleValidation(PUZZLES_PER_TIER);
  for (const tier of tiers) {
    const s = summary.byDifficulty[tier];
    console.log(
      `  ${tier.toUpperCase().padEnd(7)} pass=${s.passed}/${s.generated} fail=${s.failed} | mates=${s.mates}(${pct(s.mates, s.generated)}) nonMates=${s.nonMates}(${pct(s.nonMates, s.generated)}) saves=${s.drawSaves} selfPlay=${s.selfPlay}(${pct(s.selfPlay, s.generated)}) setup=${s.withSetupMove}(${pct(s.withSetupMove, s.generated)})`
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

  if (deadOrWeak > 0 || summary.failed > 0 || totalActive < 120) {
    console.error(
      `\nAudit FAILED: totalActive=${totalActive}, weakMotifs=${deadOrWeak}, invariantFailures=${summary.failed}`
    );
    process.exit(1);
  }

  console.log(`\nAudit PASSED: ${totalActive} active motifs (all >= 25% pass rate), 0/${summary.total} invariant failures.`);
}

main();
